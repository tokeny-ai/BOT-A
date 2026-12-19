import { randomUUID } from 'node:crypto'
import { phrases } from './speech.js'

// Warm up the speaker while the main assistant works. Only committed,
// user-visible text reaches the synthesizer, never tool calls or draft text.
export function streamVoice({ open, voice, onAudio, onEnd, output }) {
  if (output) {
    const channel = output.start({ onAudio, onEnd })
    return {
      stop: channel.stop,
      speak(text) {
        channel.speak(spokenText(text))
      },
    }
  }
  let socket,
    ready = false,
    committed = false,
    closed = false,
    value = '',
    timer
  const push = (type, body = {}) =>
    socket.send(JSON.stringify({ event_id: 'ev_' + randomUUID(), type, ...body }))
  function stop() {
    if (closed) return
    closed = true
    clearTimeout(timer)
    if (socket.readyState === 0) socket.terminate()
    else if (socket.readyState === 1) socket.close()
  }
  function complete(ok) {
    if (closed) return
    stop()
    onEnd(ok)
  }
  function send() {
    if (closed || !ready || committed || !value) return
    committed = true
    push('input_text_buffer.append', { text: value })
    push('input_text_buffer.commit')
  }
  function connect() {
    ready = false
    const ws = (socket = open())
    ws.on('error', () => {
      if (ws === socket && value) complete(false)
    })
    ws.on('close', () => {
      if (ws === socket && value) complete(false)
    })
    ws.on('message', (raw) => {
      if (closed || ws !== socket) return
      try {
        const e = JSON.parse(raw)
        if (e.type === 'session.created') {
          push('session.update', {
            session: { voice, mode: 'commit', response_format: 'pcm', sample_rate: 24000 },
          })
        } else if (e.type === 'session.updated') {
          ready = true
          send()
        } else if (e.type === 'response.audio.delta' && committed) {
          onAudio(e.delta)
        } else if (e.type === 'response.audio.done' || e.type === 'response.done') {
          complete(true)
        } else if (e.type === 'error') complete(false)
      } catch {
        complete(false)
      }
    })
  }
  connect()
  return {
    stop,
    speak(text) {
      if (closed || value) return
      value = spokenText(text)
      if (!value) return complete(false)
      timer = setTimeout(() => complete(false), 28000)
      if (socket.readyState > 1) connect()
      send()
    },
  }
}
function spokenText(text) {
  const pieces = phrases(text)
  return pieces.slice(0, 3).join('') + (pieces.length > 3 ? '，其余内容在聊天里。' : '')
}
