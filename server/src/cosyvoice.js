import { randomUUID } from 'node:crypto'
import { WebSocket } from 'ws'

const model = 'cosyvoice-v3-flash'

// All live and buffered turns share the same immutable speaker settings.
// A connection is reusable only after task-finished. Interrupting a task
// destroys its connection, since binary PCM frames carry no task ID.
export function createCosyVoice(config, connect) {
  const voice = config.COSYVOICE_VOICE?.trim()
  if (!voice) return
  const host = config.DASHSCOPE_HOST || 'dashscope.aliyuncs.com'
  const parameters = Object.freeze({
    text_type: 'PlainText',
    voice,
    format: 'pcm',
    sample_rate: 24000,
    volume: 50,
    rate: 1,
    pitch: 1,
  })
  const open = () =>
    connect
      ? connect(model)
      : new WebSocket('wss://' + host + '/api-ws/v1/inference', {
          headers: { Authorization: 'Bearer ' + config.DASHSCOPE_API_KEY.trim() },
          handshakeTimeout: 5000,
          maxPayload: 2000000,
          perMessageDeflate: false,
        })
  let idle,
    expiry,
    closed = false
  const active = new Set()
  function discard(ws) {
    if (ws?.readyState === 0) ws.terminate()
    else if (ws?.readyState === 1) ws.close()
  }
  function park(ws) {
    if (closed || idle || ws.readyState !== 1) return discard(ws)
    idle = ws
    expiry = setTimeout(() => {
      idle = undefined
      discard(ws)
    }, 30000)
    expiry.unref()
  }
  function start({ onAudio, onEnd, route = 'live' }) {
    let socket,
      text,
      task,
      timer,
      first = 0,
      bytes = 0,
      retries = 0,
      began,
      done = false,
      detach
    function release(reuse) {
      const ws = socket
      socket = null
      detach?.()
      detach = null
      if (reuse && ws) park(ws)
      else discard(ws)
    }
    function end(ok, notify = true) {
      if (done) return
      done = true
      clearTimeout(timer)
      active.delete(stop)
      release(ok)
      // No audio, prompts, transcripts or account identifiers in diagnostics.
      if (text)
        console.info(
          'speech-output',
          JSON.stringify({
            model,
            voice,
            route,
            result: ok ? 'ok' : notify ? 'failed' : 'interrupted',
            firstMs: first,
            audioMs: Math.round(bytes / 48),
            retries,
          })
        )
      if (notify) onEnd(ok)
    }
    function stop() {
      end(false, false)
    }
    function lost(retry = true) {
      if (done || !socket) return
      release(false)
      if (!text) return
      if (retry && !bytes && !retries && !closed) {
        retries++
        return attach()
      }
      end(false)
    }
    function send(action, payload) {
      socket.send(JSON.stringify({ header: { action, task_id: task, streaming: 'duplex' }, payload }))
    }
    function run() {
      if (done || task || !text || socket?.readyState !== 1) return
      task = randomUUID().replaceAll('-', '')
      try {
        send('run-task', {
          task_group: 'audio',
          task: 'tts',
          function: 'SpeechSynthesizer',
          model,
          parameters,
          input: {},
        })
      } catch {
        lost()
      }
    }
    function attach() {
      if (done || closed) return end(false)
      clearTimeout(expiry)
      let ws = idle
      idle = undefined
      if (ws?.readyState !== 1) {
        try {
          ws = open()
        } catch {
          return end(false)
        }
        // Protect the short idle interval between leases, including teardown.
        ws.on('error', () => {
          if (idle === ws) {
            idle = undefined
            discard(ws)
          }
        })
      }
      socket = ws
      task = null
      let started = false
      const fail = () => {
        if (socket === ws) lost()
      }
      function receive(data, binary) {
        if (done || socket !== ws || !task) return
        try {
          if (binary) {
            if (!started || !data.length) return
            if (data.length % 2 || (bytes += data.length) > 7680000) return lost(false)
            if (!first) first = Date.now() - began
            onAudio(data.toString('base64'))
            return
          }
          const { header } = JSON.parse(data)
          if (header.task_id !== task) return
          if (header.event === 'task-started' && !started) {
            started = true
            send('continue-task', { input: { text } })
            send('finish-task', { input: {} })
          } else if (header.event === 'task-finished') {
            end(started && bytes > 0)
          } else if (header.event === 'task-failed') lost(false)
        } catch {
          lost(false)
        }
      }
      detach = () => {
        ws.off('open', run)
        ws.off('message', receive)
        ws.off('close', fail)
        ws.off('error', fail)
      }
      ws.on('close', fail)
      ws.on('error', fail)
      ws.on('message', receive)
      if (ws.readyState === 1) run()
      else ws.once('open', run)
    }
    active.add(stop)
    attach()
    return {
      stop,
      speak(value) {
        if (done || text) return
        text = value.trim()
        if (!text) return end(false)
        began = Date.now()
        timer = setTimeout(() => end(false), 28000)
        if (!socket || socket.readyState > 1) {
          release(false)
          attach()
        } else run()
      },
    }
  }
  function render(text, signal) {
    return new Promise((resolve, reject) => {
      const parts = []
      let speaker
      const cancel = () => {
        speaker?.stop()
        reject(Error('synthesis cancelled'))
      }
      if (signal.aborted || closed) return cancel()
      signal.addEventListener('abort', cancel, { once: true })
      speaker = start({
        route: 'buffered',
        onAudio: (delta) => parts.push(Buffer.from(delta, 'base64')),
        onEnd(ok) {
          signal.removeEventListener('abort', cancel)
          if (ok) resolve(Buffer.concat(parts))
          else reject(Error('synthesis failed'))
        },
      })
      speaker.speak(text)
    })
  }
  return {
    start,
    render,
    close() {
      closed = true
      clearTimeout(expiry)
      for (const stop of active) stop()
      discard(idle)
      idle = undefined
    },
  }
}
