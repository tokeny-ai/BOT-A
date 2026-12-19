import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'
import { dialogue } from '../src/turn-context.js'
import { cleanReply, clockContext, voiceParts } from '../src/dialogue.js'
import { speechData } from '../src/narrate.js'
import { heardContext } from '../src/canvas.js'
import { phrases, createSpeech } from '../src/speech.js'
import { streamVoice } from '../src/stream-voice.js'
import { createCosyVoice } from '../src/cosyvoice.js'
import { botTools } from '../src/bot-tools.js'

const stamp = '[2026-12-19T13:43+08:00 周六（Asia/Shanghai）]\n'
const config = { COSYVOICE_VOICE: 'longxiaochun_v3', DASHSCOPE_API_KEY: 'test' }

test('清理旧时钟行，不影响正文日期、用户消息、原数据库或日程', async (t) => {
  const s = openStore(':memory:')
  t.after(() => s.db.close())
  const question = s.message('user', '我也挺好。', null, 'done')
  const id = s.run(
    "insert into messages(role,content,created,replyTo) values('bot',?,?,?)",
    stamp + '那就好。',
    Date.now(),
    question
  ).lastInsertRowid
  assert.equal(s.page().items.at(-1).content, '那就好。')
  assert.match(s.db.prepare('select content from messages where id=?').get(id).content, /Asia/)
  assert.doesNotMatch(JSON.stringify(dialogue(s, { id: id + 1 }, {})), /Asia/)
  const text = '12月19日周六，预约在 14:30。日期原文 [2026-12-19]。'
  assert.equal(cleanReply(stamp + stamp + text), text)
  assert.deepEqual(phrases(stamp + text), [text])
  assert.equal(cleanReply('[2026-12-19](https://example.com)'), '[2026-12-19](https://example.com)')
  const user = s.message('user', stamp + '这是我的原文', null, 'done')
  assert.ok(s.page().items.at(-1).content.startsWith(stamp))
  const tools = botTools({
    store: s,
    job: { id: user },
    signal: new AbortController().signal,
    onChange() {},
  })
  try {
    await tools.tools.find((x) => x.name === 'send_message').execute('1', { text: stamp + text })
    assert.equal(s.page().items.at(-1).content, text)
  } finally {
    await tools.close()
  }
  const clock = clockContext(
    [{ timestamp: Date.UTC(2026, 11, 18, 10) }, { timestamp: Date.UTC(2026, 11, 19, 10) }],
    Date.UTC(2026, 11, 19, 11)
  )
  assert.match(clock, /2026-12-18/)
  assert.match(clock, /2026-12-19/)
  assert.doesNotMatch(clock, /T\d\d:\d\d/)
})

test('恢复的桌面记录可见，检索只命中一次，清屏保留原始存档', async (t) => {
  const store = openStore(':memory:')
  t.after(() => store.db.close())
  const when = Date.now() - 3600000
  store.run("insert into archive values('orig','user','复原前的问题',?)", when)
  store.run(
    "insert into messages(role,content,created,state) values('user','复原前的问题',?,'desktop')",
    when
  )
  assert.equal(store.page().items[0].created, when)
  assert.match(JSON.stringify(dialogue(store, { id: 3 }, {})), /复原前的问题/)
  const tools = botTools({ store, job: { id: 3 }, signal: new AbortController().signal, onChange() {} })
  try {
    const results = await tools.tools
      .find((x) => x.name === 'search_conversation_history')
      .execute('1', { query: '复原前' })
    assert.deepEqual(
      JSON.parse(results.content[0].text).map((m) => m.source),
      ['desktop']
    )
    store.run('delete from messages')
    assert.equal(store.page().items.length, 0)
    assert.equal(store.get('select count(*) n from archive').n, 1)
  } finally {
    await tools.close()
  }
})
function provider() {
  const sockets = []
  const factory = (model) => {
    assert.equal(model, 'cosyvoice-v3-flash')
    const ws = new EventEmitter()
    ws.readyState = 1
    ws.sent = []
    ws.close = () => {
      ws.readyState = 3
      ws.emit('close')
    }
    ws.send = (data) => ws.sent.push(JSON.parse(data))
    ws.event = (event, task = ws.sent.at(-1).header.task_id) =>
      ws.emit('message', JSON.stringify({ header: { task_id: task, event } }), false)
    ws.audio = (data) => ws.emit('message', Buffer.from(data), true)
    sockets.push(ws)
    return ws
  }
  return { sockets, factory }
}

test('连续播报复用连接，断线补播的 PCM 和实时音频使用一致的引擎及参数', async (t) => {
  const { sockets, factory } = provider()
  const s = openStore(':memory:')
  const id = s.message('bot', '那就好。')
  const speech = createSpeech(config, s, () => assert.fail('禁止换播报引擎'), factory)
  t.after(() => {
    speech.close()
    s.db.close()
  })
  const played = []
  const channel = streamVoice({
    output: speech.output,
    onAudio: (raw) => played.push(raw),
    onEnd: (ok) => assert.ok(ok),
  })
  channel.speak('那就好。')
  const [ws] = sockets
  ws.event('task-started')
  assert.equal(ws.sent[1].payload.input.text, '那就好。')
  const samples = Buffer.from([0, 0, 12, 2, 13, 3, 4, 6])
  ws.audio(samples)
  ws.event('task-finished')
  assert.equal(played.length, 1)
  channel.stop()
  const part = speech.processAudio('tts', { id }, new AbortController().signal)
  assert.equal(sockets.length, 1)
  assert.deepEqual(ws.sent[0].payload, ws.sent[3].payload)
  assert.notEqual(ws.sent[0].header.task_id, ws.sent[3].header.task_id)
  assert.equal(ws.sent[0].payload.parameters.voice, config.COSYVOICE_VOICE)
  ws.event('task-started')
  ws.audio(samples)
  ws.event('task-finished')
  const data = Buffer.from((await part).audio, 'base64')
  assert.equal(data.readUInt32LE(24), 24000)
  assert.deepEqual(data.subarray(44), Buffer.from(played[0], 'base64'))
})

test('插话后丢弃旧音频，连接中断仅在首帧前重试，已发声不重读', (t) => {
  const { sockets, factory } = provider()
  const voice = createCosyVoice(config, factory)
  t.after(() => voice.close())
  const results = [],
    audio = []
  const callbacks = { onAudio: (x) => audio.push(x), onEnd: (ok) => results.push(ok) }
  const a = voice.start(callbacks)
  a.speak('上一轮')
  const old = sockets[0]
  old.event('task-started')
  a.stop()
  assert.equal(old.readyState, 3)
  const b = voice.start(callbacks)
  b.speak('新一轮')
  sockets[1].close()
  assert.equal(sockets.length, 3)
  const live = sockets[2]
  assert.deepEqual(live.sent[0].payload, sockets[0].sent[0].payload)
  live.event('task-started')
  old.audio([3, 4])
  live.audio([1, 2])
  live.close()
  assert.deepEqual(results, [false])
  assert.deepEqual(audio, ['AQI='])
  assert.equal(sockets.length, 3)
})

test('闲置连接关闭后自动新建，任务失败不能切换音色或串入下一轮', async (t) => {
  const { sockets, factory } = provider()
  const voice = createCosyVoice(config, factory)
  t.after(() => voice.close())
  const controller = new AbortController()
  const render = () => voice.render('你好', controller.signal)
  const part = render()
  sockets[0].event('task-started')
  sockets[0].audio([1, 2, 3, 4])
  sockets[0].event('task-finished')
  await part
  sockets[0].close()
  const next = render()
  sockets[1].event('task-failed')
  await assert.rejects(next, /synthesis failed/)
  const final = render()
  controller.abort()
  await assert.rejects(final, /cancelled/)
  assert.equal(sockets[2].readyState, 3)
})

test('旧播报稿折叠了换行时，重播与上下文只用口头回答，普通正文保持原样', () => {
  const flat = '在，随时说。 口述：在的，你说。'
  const speech = JSON.stringify({ say: flat, sent: true })
  assert.equal(speechData({ speech }).say, '在的，你说。')
  assert.equal(heardContext(null, speech).say, '在的，你说。')
  assert.equal(voiceParts(flat).text, flat)
  assert.equal(heardContext(null, JSON.stringify({ say: flat, sent: false })), undefined)
})

test('语音的普通文本回退和工具投递均分离讲解，旧记录不再暴露口述标签', async (t) => {
  const s = openStore(':memory:')
  t.after(() => s.db.close())
  const raw = '挺好的。\n口述：我挺好的，你今天呢？'
  const voice = '我挺好的，你今天呢？'
  for (const withTool of [false, true]) {
    const id = s.message('user', '你今天过得怎么样？', null, 'done')
    const delivery = botTools({
      store: s,
      job: { voice: 1, id },
      signal: new AbortController().signal,
      onChange() {},
    })
    if (withTool) await delivery.tools.find((x) => x.name === 'send_message').execute('a', { text: raw })
    else assert.equal(await delivery.finish(raw), null)
    await delivery.close()
    const saved = s.get('select content,speech from messages where replyTo=?', id)
    assert.equal(saved.content, '挺好的。')
    assert.equal(JSON.parse(saved.speech).cue, voice)
  }
  const user = s.message('user', raw, null, 'done')
  const id = s.run(
    "insert into messages(role,content,speech,created,replyTo) values('bot',?,?,?,?)",
    raw,
    JSON.stringify({ say: raw, sent: true }),
    Date.now(),
    user
  ).lastInsertRowid
  assert.equal(s.page().items.at(-1).content, '挺好的。')
  assert.equal(s.page().items.at(-2).content, raw)
  assert.equal(s.db.prepare('select content from messages where id=?').get(id).content, raw)
  const history = dialogue(s, { id: id + 1, voice: 1 }, {})
  assert.equal(history.at(-1).content[0].text, '挺好的。')
  assert.equal(history.at(-1).heard.say, voice)
  for (const text of [
    '可以让孩子口述：画里有什么？',
    '示例\n```\n口述：练习\n```',
    '表达示例\n口述：对话\n书面：报告',
  ])
    assert.equal(voiceParts(text).text, text)
})
