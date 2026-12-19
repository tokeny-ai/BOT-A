import { prepareSpeech, markSpeech } from './narrate.js'
import { z } from 'zod'
import { InputError } from './assistant.js'
import { createCosyVoice } from './cosyvoice.js'
import { cleanReply } from './dialogue.js'

const speechInput = z.object({ audio: z.string().min(32).max(1600000).pipe(z.base64()) }).strict()
const readInput = z
  .object({ id: z.number().int().positive(), index: z.number().int().min(0).max(399).default(0) })
  .strict()

export class SpeechError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
  }
}

// Keep short phrases together and do not speak code, Markdown syntax or long URLs.
export function phrases(text) {
  const clean = cleanReply(text)
    .replace(/```\w*[\s\S]*?```/g, '，代码请查看文字。')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/[^\s，。！？]+/g, '')
    .replace(/^[#> -]+/gm, '')
    .replace(/[*_~`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const chars = Array.from(clean),
    result = []
  while (chars.length) {
    let size = Math.min(chars.length, result.length ? 152 : 82)
    if (chars.length > size) {
      for (let end = size; end > size / 3; end--) {
        if (/[。！？；，.!?,; ]/.test(chars[end - 1])) {
          size = end
          break
        }
      }
    }
    result.push(chars.splice(0, size).join(''))
  }
  return result
}

function wav(chunks) {
  const bytes = Buffer.concat(chunks)
  if (
    bytes.length < 48 ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 12) !== 'WAVE' ||
    bytes.toString('ascii', 36, 40) !== 'data' ||
    bytes.readUInt16LE(20) !== 1 ||
    bytes.readUInt16LE(22) !== 1 ||
    bytes.readUInt32LE(24) !== 24000 ||
    bytes.readUInt16LE(34) !== 16
  ) {
    throw new SpeechError('合成音频格式异常，请重试')
  }
  // The streamed WAV starts with sentinel lengths. Android and iOS require exact sizes.
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.writeUInt32LE(bytes.length - 44, 40)
  return bytes.toString('base64')
}

async function audioStream(response) {
  let pending = '',
    bytes = 0
  const parts = []
  const decoder = new TextDecoder()
  function readLine(line) {
    if (!line.startsWith('data:')) return
    const raw = line.slice(5).trim()
    if (!raw || raw === '[DONE]') return
    const event = JSON.parse(raw)
    if (event.code) throw new SpeechError('语音合成失败，请检查服务端语音配置')
    const data = event.output?.audio?.data
    if (data) parts.push(Buffer.from(data, 'base64'))
  }
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 6400000) throw new SpeechError('朗读片段过长')
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n')
    pending = lines.pop()
    for (const line of lines) readLine(line)
  }
  readLine(pending + decoder.decode())
  return wav(parts)
}

function pcmWave(data) {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(24000, 24)
  header.writeUInt32LE(48000, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  return wav([header, data])
}
export function createSpeech(config, store, transport = fetch, connect) {
  const key = (config.DASHSCOPE_API_KEY || '').trim()
  const host = config.DASHSCOPE_HOST || 'dashscope.aliyuncs.com'
  if (
    !/^(?:dashscope(?:-intl)?\.aliyuncs\.com|[a-z0-9-]+\.(?:cn-beijing|ap-southeast-1)\.maas\.aliyuncs\.com)$/.test(
      host
    )
  ) {
    throw new Error('请使用阿里云百炼语音服务域名')
  }
  const voice = config.TTS_VOICE || 'Cherry'
  const output = createCosyVoice(config, connect)
  const running = new Set()
  let attempts = []
  async function processAudio(kind, payload, clientSignal) {
    if (!key) throw new SpeechError('服务端还没有配置语音，请先使用文字聊天。', 503)
    const now = Date.now()
    attempts = attempts.filter((t) => t > now - 60000)
    if (running.size >= 3 || attempts.length >= 36) throw new SpeechError('语音请求过于频繁，请稍后重试', 429)
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, clientSignal, AbortSignal.timeout(35000)])
    running.add(controller)
    const call = async (path, body, stream = false) => {
      attempts.push(now)
      const response = await transport('https://' + host + path, {
        method: 'POST',
        signal,
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
          ...(stream ? { 'X-DashScope-SSE': 'enable' } : {}),
        },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        await response.body?.cancel()
        throw new SpeechError(
          response.status === 429
            ? '阿里云语音繁忙，请稍后重试'
            : '语音服务不可用，请检查百炼地域、密钥和模型权限。'
        )
      }
      return response
    }
    try {
      if (kind === 'transcribe') {
        const { audio } = speechInput.parse(payload)
        if (Buffer.from(audio.slice(0, 16), 'base64').toString('ascii', 4, 8) !== 'ftyp')
          throw new InputError('无效的 M4A 录音')
        const response = await call('/compatible-mode/v1/chat/completions', {
          model: 'qwen3-asr-flash',
          stream: false,
          asr_options: { enable_itn: true },
          messages: [
            {
              role: 'user',
              content: [{ type: 'input_audio', input_audio: { data: 'data:audio/m4a;base64,' + audio } }],
            },
          ],
        })
        const text = (await response.json()).choices?.[0]?.message?.content?.trim()
        if (!text) throw new SpeechError('没听清，请再说一次。', 422)
        return { text }
      }
      const { id, index } = readInput.parse(payload)
      const item = store.get(
        "SELECT id,role,replyTo,speech,surface,fileId,content FROM messages WHERE id=? AND role='bot'",
        id
      )
      if (!item) throw new InputError('这条回复已不存在')
      const parent =
        item.replyTo &&
        store.get("SELECT content,voiceParent,voice FROM messages WHERE role='user' AND id=?", item.replyTo)
      const plan = parent?.voice
        ? await prepareSpeech({
            store,
            key,
            question: parent.content,
            parent: parent.voiceParent,
            rows: [item],
            signal,
          })
        : null
      if (plan) markSpeech(store, id, plan)
      const pieces = phrases(plan?.say || item.content)
      function deliver(audio) {
        signal.throwIfAborted()
        if (plan) markSpeech(store, id, plan, true)
        return {
          audio,
          more: index + 1 < pieces.length,
          ...(plan ? { say: plan.say, focus: plan.focus, spot: plan.spot } : {}),
        }
      }
      if (!pieces[index]) throw new InputError('这条消息没有可朗读的内容')
      if (output) {
        attempts.push(now)
        const pcm = await output.render(pieces[index], signal)
        return deliver(pcmWave(pcm))
      }
      const response = await call(
        '/api/v1/services/aigc/multimodal-generation/generation',
        {
          model: 'qwen3-tts-flash',
          input: { text: pieces[index], voice, language_type: 'Auto' },
        },
        true
      )
      return deliver(await audioStream(response))
    } catch (error) {
      if (error instanceof InputError || error instanceof z.ZodError || error instanceof SpeechError)
        throw error
      throw new SpeechError(signal.aborted ? '语音请求已停止或超时' : '语音服务连接失败，请重试。')
    } finally {
      running.delete(controller)
    }
  }
  return {
    enabled: !!key,
    processAudio,
    output,
    close() {
      for (const item of running) item.abort()
      output?.close()
    },
  }
}
