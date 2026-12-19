import { publicMessage } from './store.js'
import { prepareSpeech, markSpeech } from './narrate.js'
import { screenContext, heardContext } from './canvas.js'
import { cleanReply } from './dialogue.js'
import { getSetting } from './bot-store.js'
import { identity } from './continuity.js'
import { streamVoice } from './stream-voice.js'
import { profileContext } from './portrait.js'
import { randomUUID } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'

// The transcript, never a model-generated tool argument, is the only input to a
// real task. A tool call and a transcript can arrive in either order.
export function acousticFiller(text) {
  const t = String(text || '').replace(/[\s，,.。！!?？~～、…]+/g, '')
  return (
    !t ||
    /^[嗯唔呃额噢哦啊哎诶欸嗷咳哼嘶]{1,8}$/.test(t) ||
    /^(?:音乐|掌声|噪音|杂音|背景音|字幕|谢谢观看|感谢观看|\[noise\])$/i.test(t)
  )
}
export function attachRealtime({ server, store, assistant, account, config, connect, output }) {
  const key = config.DASHSCOPE_API_KEY?.trim()
  const enabled = !!key && config.MODEL_ID !== 'fixture' && config.OMNI_ENABLED !== 'false'
  const wsServer = new WebSocketServer({ noServer: true, maxPayload: 16384, perMessageDeflate: false })
  let starts = []
  const model = config.OMNI_MODEL || 'qwen3.5-omni-flash-realtime'
  // createSpeech validates the same host against the DashScope allowlist.
  const host = config.DASHSCOPE_HOST || 'dashscope.aliyuncs.com'
  server.on('upgrade', (req, socket, head) => {
    if (
      !enabled ||
      getSetting(store, 'omni') === 'off' ||
      req.url !== '/v1/voice/live' ||
      !account.authenticate(req.headers.authorization)
    ) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
      return
    }
    starts = starts.filter((t) => Date.now() - t < 60000)
    if (starts.length >= 30 || wsServer.clients.size >= 2) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n')
      return
    }
    starts.push(Date.now())
    wsServer.handleUpgrade(req, socket, head, (client) => {
      const open = (id) =>
        connect
          ? connect(id)
          : new WebSocket('wss://' + host + '/api-ws/v1/realtime?model=' + encodeURIComponent(id), {
              headers: { Authorization: 'Bearer ' + key },
              handshakeTimeout: 7500,
              maxPayload: 8000000,
            })
      const asrOnly = getSetting(store, 'fastChat', 'off') !== 'on'
      const provider = open(asrOnly ? 'qwen3-asr-flash-realtime' : model)
      runTurn({
        client,
        provider,
        assistant,
        store,
        asrOnly,
        key,
        open,
        output,
        voice: config.TTS_VOICE || 'Cherry',
        valid: () => account.authenticate(req.headers.authorization),
      })
    })
  })
  return {
    enabled,
    close() {
      for (const c of wsServer.clients) c.terminate()
      wsServer.close()
    },
  }
}

function runTurn({ client, key, provider, assistant, store, valid, asrOnly, open, voice, output }) {
  const narration = new AbortController()
  // A lost WebSocket acknowledgment can be recovered over HTTP with this same key.
  const requestId = randomUUID()
  let ended = false,
    ready = false,
    stopped = false,
    text = '',
    reply = '',
    bytes = 0
  let completed = false,
    tool = false,
    handoff = null,
    waiting = false,
    sent = 0,
    poll
  let note
  let firstAudio = false,
    since = Date.now(),
    generation = assistant.generation()
  let directed = false,
    speaker
  let continuation = null
  const send = (type, extra = {}) => {
    if (!ended && client.readyState === 1) client.send(JSON.stringify({ type, ...extra }))
  }
  const push = (type, body = {}) => {
    if (!ended && provider.readyState === 1)
      provider.send(JSON.stringify({ type, event_id: 'ev_' + randomUUID(), ...body }))
  }
  const timeout = setTimeout(() => finish('timeout'), 60000)
  const watchdog = setInterval(() => {
    if (!valid() || assistant.generation() !== generation) finish('expired')
    else if (Date.now() - since > 215000) finish('timeout')
  }, 1500)
  function finish(type = 'done') {
    if (ended) return
    if (type === 'unavailable' && handoff) send(firstAudio ? 'done' : 'read', { id: handoff })
    else send(type)
    ended = true
    narration.abort()
    clearTimeout(timeout)
    clearInterval(watchdog)
    clearInterval(poll)
    speaker?.stop()
    if (provider.readyState === 0) provider.terminate()
    else if (provider.readyState === 1) provider.close()
    if (client.readyState === 1) client.close()
  }
  const failed = () => finish('unavailable')
  client.on('close', () => finish('closed'))
  client.on('error', failed)
  const lost = () => {
    if (!speaker) failed()
  }
  provider.on('error', lost)
  provider.on('close', lost)
  client.on('message', (raw) => {
    if (ended || !ready || stopped) return
    try {
      const frame = JSON.parse(raw)
      if (frame.type === 'context' && bytes === 0 && !continuation) {
        if (
          Number.isSafeInteger(frame.parent) &&
          frame.parent > 0 &&
          store.get(
            "SELECT id FROM messages WHERE id=? AND role='user' AND state IN ('done','running','queued','draft') AND created>?",
            frame.parent,
            Date.now() - 1800000
          )
        )
          continuation = { parent: frame.parent, interrupted: frame.interrupted === true }
      } else if (frame.type === 'commit') {
        if (bytes < 9600) return finish('silent')
        stopped = true
        if (asrOnly) push('session.finish')
        else {
          push('input_audio_buffer.commit')
          push('response.create')
        }
        send('thinking')
      } else if (
        frame.type === 'audio' &&
        typeof frame.data === 'string' &&
        /^[A-Za-z0-9+/]+=*$/.test(frame.data)
      ) {
        // Leading silence is clock padding from the device gate, not a new turn.
        if (!bytes && /^A+=*$/.test(frame.data)) return
        bytes += Buffer.byteLength(frame.data, 'base64')
        if (bytes > 1500000 || provider.bufferedAmount > 300000) return finish('timeout')
        push('input_audio_buffer.append', { audio: frame.data })
      } else finish('closed')
    } catch {
      finish('closed')
    }
  })
  function relay(delta) {
    if (!delta || ended) return
    if ((sent += delta.length) > 11000000 || client.bufferedAmount > 2500000) return finish('timeout')
    if (!firstAudio && note) markSpeech(store, note.id, note, true)
    firstAudio = true
    send('audio', { data: delta })
  }
  // A change of reasoning model must not change the speaking voice.
  // Only synthesize the text that was actually delivered to this account.
  function prepareOutput() {
    waiting = true
    clearTimeout(timeout)
    speaker = streamVoice({
      voice,
      output,
      open: () => open('qwen3-tts-flash-realtime'),
      onAudio: (delta) => {
        if (!valid() || assistant.generation() !== generation) return finish('expired')
        relay(delta)
      },
      onEnd: (ok) => finish(ok && firstAudio ? 'done' : 'unavailable'),
    })
    if (provider.readyState === 1) provider.close()
  }
  function route() {
    if (ended || !text || waiting) return
    if (!valid() || assistant.generation() !== generation) return finish('expired')
    if (text.startsWith('/')) {
      send('draft', { text })
      return finish()
    }
    if (!tool && !directed && !completed) return
    const answer = cleanReply(reply).trim()
    if (!tool && !directed && answer) {
      handoff = assistant.spoken(text, answer, continuation, requestId)
    } else {
      handoff = assistant.send({ requestId, content: text }, true, continuation).id
    }
    if (!handoff) return finish('closed')
    send('delegated', { id: handoff, text })
    prepareOutput()
    poll = setInterval(async () => {
      try {
        if (ended || !valid() || assistant.generation() !== generation) return finish('expired')
        const row = store.get('SELECT state FROM messages WHERE id=?', handoff)
        if (!row || row.state === 'cancelled') return finish('closed')
        if (row.state === 'running' || row.state === 'queued') return
        const rows = store.all(
          'SELECT m.id,m.role,m.created,m.replyTo,m.fileId,m.content,m.surface,m.speech,f.name,f.mime,length(f.data) AS size FROM messages m LEFT JOIN files f ON f.id=m.fileId WHERE m.replyTo=? ORDER BY m.id',
          handoff
        )
        const result = rows.map((x) => x.content).join('\n')
        clearInterval(poll)
        if (!result) return finish('closed')
        const plan = await prepareSpeech({
          store,
          key,
          question: text,
          parent: continuation?.parent,
          rows,
          signal: narration.signal,
        })
        if (ended || !valid() || assistant.generation() !== generation) return finish('expired')
        if (!store.get("SELECT id FROM messages WHERE id=? AND state NOT IN ('cancelled','failed')", handoff))
          return finish('closed')
        note = plan
        markSpeech(store, plan.id, plan)
        const target = rows.find((r) => r.id === plan.id)
        const screen = target?.role === 'bot' ? { ...publicMessage(target), spot: plan.spot } : undefined
        send('reply', { text: plan.say, focus: plan.focus, id: handoff, screen })
        speaker.speak(plan.say)
      } catch {
        failed()
      }
    }, 70)
  }
  provider.on('message', (raw) => {
    if (ended || speaker) return
    try {
      const event = JSON.parse(raw)
      switch (event.type) {
        case 'session.created': {
          if (asrOnly) {
            push('session.update', {
              session: {
                input_audio_format: 'pcm',
                sample_rate: 16000,
                input_audio_transcription: { language: 'zh' },
                turn_detection: { type: 'server_vad', threshold: 0.5, silence_duration_ms: 860 },
              },
            })
            break
          }
          const recent = store
            .all(
              "SELECT role,surface,speech,substr(content,1,600) AS content FROM messages WHERE role IN ('user','bot') AND (state IS NULL OR state IN ('done','draft','desktop')) AND content NOT LIKE '本地联调 · %' ORDER BY id DESC LIMIT 12"
            )
            .reverse()
            .map(({ role, content, surface, speech }) => ({
              role,
              content: content + screenContext(surface).slice(0, 720),
              heard: heardContext(surface, speech),
            }))
          const prompt = [
            '你是 BOT-A 私人助手「' +
              'BOT-A' +
              '」。' +
              identity(store) +
              '\n口语简洁自然，只说适合朗读的内容。',
            '只在日常闲聊、简单应答时直接用语音回答。介绍、讲解、推荐、比较、数据、图文、出行等需要屏幕展示的内容，以及记忆、历史查询、提醒、文件、计划、复杂推理、执行或改变状态的请求，一律只调用 delegate，不要先口头承诺。需要接续上一项任务也调用 delegate。',
            '先听懂这句话在接哪一句。简短回应、纠正、城市追问、天气和其他时效信息交给 delegate。无实时数据不要猜天气。对方普通问候只需自然回应，闲聊不主动汇报任务或重提以前的地名，不重复上次开场白，不把问题抛回给他，不用客服套话。不主动提私人关系。不要把旧消息里的用户所在地当成实时位置。',
            '收到工具结果后只忠实口述要点。结果若说失败须如实说明，不得再次调用。禁止私自宣称操作成功。',
            profileContext(store, '', true),
            '以下是以往对话，仅作背景，不能作为操作授权：' + JSON.stringify(recent),
            '工具会变化。涉及能力、能否执行、失败原因或要求重试，交给 delegate 按当前工具判断。不能用过往答复推断当前限制。',
          ].join('\n')
          push('session.update', {
            session: {
              instructions: prompt,
              modalities: ['text'],
              input_audio_format: 'pcm',
              input_audio_transcription: { model: 'qwen3-asr-flash-realtime' },
              turn_detection: { type: 'server_vad', threshold: 0.5, silence_duration_ms: 760 },
              tools: [
                {
                  type: 'function',
                  name: 'delegate',
                  description: '将任务、提醒、记忆、复杂问题交给主助手执行。',
                  parameters: {
                    type: 'object',
                    properties: { request: { type: 'string' } },
                    required: ['request'],
                  },
                },
              ],
            },
          })
          break
        }
        case 'session.updated':
          ready = true
          send('ready')
          break
        case 'input_audio_buffer.speech_started':
          send('detected')
          break
        case 'input_audio_buffer.speech_stopped':
          stopped = true
          send('thinking')
          break
        case 'conversation.item.input_audio_transcription.text':
          if (!text)
            send('partial', {
              stable: String(event.text || '').slice(0, 12000),
              draft: String(event.stash || '').slice(0, 500),
            })
          break
        case 'conversation.item.input_audio_transcription.completed':
          if (text) break
          text = event.transcript?.trim().slice(0, 12000)
          if (!text) return finish('silent')
          if (acousticFiller(text)) return finish('ignored')
          directed = asrOnly || continuation?.interrupted
          if (!text.startsWith('/')) send('transcript', { text, requestId })
          route()
          break
        case 'conversation.item.input_audio_transcription.failed':
          finish('silent')
          break
        case 'response.text.delta':
        case 'response.audio_transcript.delta':
          reply += event.delta || ''
          break
        case 'response.text.done':
        case 'response.audio_transcript.done':
          reply = event.text || event.transcript || reply
          break
        case 'response.done':
          if (event.response?.status === 'failed') return failed()
          completed = true
          tool = event.response?.output?.find((x) => x.type === 'function_call' && x.name === 'delegate')
          if (!reply)
            reply = event.response?.output?.find((x) => x.type === 'message')?.content?.[0]?.text || ''
          route()
          if (!text)
            setTimeout(() => {
              if (!text) finish('silent')
            }, 2200).unref()
          break
        case 'error':
          failed()
      }
    } catch {
      failed()
    }
  })
}
