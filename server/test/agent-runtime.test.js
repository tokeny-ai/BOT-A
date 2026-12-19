import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { openStore } from '../src/store.js'
import { tasks } from '../src/tasks.js'
import { upgradeBot, putSetting } from '../src/bot-store.js'
import { createAssistant } from '../src/assistant.js'
import { botTools } from '../src/bot-tools.js'
import { scripted } from '../support/model.mjs'
import { dialogue } from '../src/turn-context.js'
import { prepareSpeech } from '../src/narrate.js'

function fixture(t) {
  const s = openStore(':memory:')
  s.run('CREATE TABLE sessions(expires INTEGER)')
  t.after(() => s.db.close())
  return s
}

test('Pi 自选候选顺序，跳过重复原件，拒绝伪造和跨轮编号，第二张可在后轮按原件编号重发', async (t) => {
  const s = fixture(t)
  const signal = AbortSignal.timeout(5000)
  const services = {
    photos: async () =>
      ['A', 'B', 'C', 'D'].map((url) => ({ url, title: '标题' + url, source: 'https://example.com/' + url })),
    download: async (url) => Buffer.from('ffd8ff' + (url === 'B' ? '01' : '02') + '00ffd9', 'hex'),
  }
  const start = (content) => {
    const id = s.message('user', content, null, 'running')
    const bridge = botTools({ store: s, job: { id, voice: 1, content }, signal, services, onChange() {} })
    t.after(() => bridge.close())
    const invoke = (name, args) => bridge.tools.find((x) => x.name === name).execute('test', args)
    return { id, invoke }
  }
  const first = start('找两张照片')
  const search = await first.invoke('search_photos', { query: '落日' })
  const refs = JSON.parse(search.content[0].text)
  assert.equal(refs[0].title, '标题A')
  assert.doesNotMatch(search.content[0].text, /https:/)
  assert.equal(s.get('select count(*) n from files').n, 0)
  await assert.rejects(first.invoke('send_web_photos', { refs: ['https://invalid/'] }), /候选编号/)
  await first.invoke('send_web_photos', {
    refs: [refs[2].ref, refs[3].ref, refs[1].ref],
    count: 2,
    say: '选了两张落日，你更喜欢哪张？',
  })
  const rows = s.all(
    'select m.*,f.mime from messages m join files f on f.id=m.fileId where replyTo=? order by m.id',
    first.id
  )
  assert.equal(rows.length, 2)
  assert.deepEqual(
    rows.map((x) => JSON.parse(x.surface).url),
    ['https://example.com/C', 'https://example.com/B']
  )
  const speech = await prepareSpeech({ store: s, key: null, rows, question: '找两张照片', signal })
  assert.equal(speech.say, '选了两张落日，你更喜欢哪张？')
  assert.ok(rows.every((x) => !x.content.includes('.jpg')))
  s.run("update messages set state='done' where id=?", first.id)
  const next = start('第二张再发我')
  const context = JSON.stringify(dialogue(s, { id: next.id }, {}))
  assert.ok(
    context.indexOf(rows[0].fileId) >= 0 && context.indexOf(rows[1].fileId) > context.indexOf(rows[0].fileId)
  )
  await assert.rejects(next.invoke('send_web_photos', { refs: [refs[0].ref] }), /候选编号/)
  await next.invoke('deliver_file', { fileId: rows[1].fileId })
  assert.equal(s.get('select fileId from messages where replyTo=?', next.id).fileId, rows[1].fileId)
  assert.equal(s.get('select count(*) n from files').n, 2)
})

test('历史拒答不定义能力。本轮工具在旧回答之后，随开关更新且不打断工具回执', async (t) => {
  const store = fixture(t)
  const past = store.message('user', '帮我找张图片。', null, 'done')
  store.message('bot', '我没法下载图片发给你。', null, null, past)
  const { run, requests } = scripted(
    t,
    ['list_files', {}],
    '文件库是空的。',
    '暂时没有这个工具。',
    '现在可以。'
  )
  for (const [toggle, voice] of [
    ['on', 1],
    ['off', 0],
    ['on', 0],
  ]) {
    putSetting(store, 'photos', toggle)
    const content = '为什么不能？'
    const id = store.message('user', content, null, 'running')
    await run({ store, job: { id, content, voice }, signal: AbortSignal.timeout(5000), onChange() {} })
    store.run("update messages set state='done' where id=?", id)
  }
  assert.equal(requests.length, 4)
  for (const [i, { messages, tools }] of requests.entries()) {
    const index = messages.findLastIndex((m) => m.role === 'user')
    const status = messages[index - 1]
    assert.equal(status.role, 'system')
    assert.match(status.content, /本轮实际可调用/)
    assert.equal(
      messages.filter((m) => m.role === 'system' && m.content.includes('本轮实际可调用')).length,
      1
    )
    assert.ok(
      messages
        .slice(0, index - 1)
        .some((m) => m.role === 'assistant' && JSON.stringify(m.content).includes('没法下载图片'))
    )
    assert.equal(status.content.includes('send_web_photos'), i !== 2)
    assert.equal(
      tools.some((x) => x.function.name === 'send_web_photos'),
      i !== 2
    )
    if (i === 1) assert.equal(messages.at(-1).role, 'tool')
  }
  assert.equal(
    store.get('select content from messages where replyTo=?', past).content,
    '我没法下载图片发给你。'
  )
})

test('不指定张数只交付一张。关闭搜索后不再提供图片发送工具', async (t) => {
  const store = fixture(t)
  const job = { id: store.message('user', '搜张图', null, 'running') }
  const services = {
    photos: async () => ['a', 'b', 'c'].map((url) => ({ url, source: 'https://example.com', title: url })),
    download: async () => Buffer.from('ffd8ff000000ffd9', 'hex'),
  }
  const bridge = botTools({ store, job, signal: AbortSignal.timeout(2000), services, onChange() {} })
  await bridge.tools.find((t) => t.name === 'send_web_photos').execute('image', { query: '山林' })
  assert.equal(
    store.get('SELECT count(*) n FROM messages WHERE replyTo=? AND fileId IS NOT NULL', job.id).n,
    1
  )
  await bridge.close()
  putSetting(store, 'search', 'off')
  const off = botTools({ store, job })
  assert.ok(!off.tools.some((t) => t.name === 'send_web_photos'))
  await off.close()
})

test('老版本文档迁移两次仍绑定原消息与原件，修改另存，取消后不会复用旧文件', async (t) => {
  const s = fixture(t)
  const id = s.message('user', '做演示', null, 'done')
  const file = s.addFile('第一版.pptx', 'application/pptx', Buffer.from('old'))
  s.message('bot', '已完成', file, null, id)
  const old = s.run(
    "insert into tasks(kind,title,prompt,profile,state) values('work','第一版',?,'office','done')",
    JSON.stringify({ origin: id, kind: 'pptx' })
  ).lastInsertRowid
  upgradeBot(s.db)
  upgradeBot(s.db)
  const bg = tasks(
    s,
    async () => '',
    () => {}
  )
  try {
    const getTask = (id) => bg.manage({ action: 'status', taskId: id }, true)
    assert.equal(getTask(old).artifactId, file)
    const origin = s.message('user', '新版本', null, 'done')
    const a = { action: 'start', origin, prompt: '内容', priorTask: old }
    const task = bg.manage(a, true)
    assert.equal(bg.manage(a, true).id, task.id)
    bg.manage({ action: 'cancel', taskId: task.id }, true)
    assert.equal(getTask(task.id).revision, 2)
    assert.equal(getTask(task.id).artifactId, null)
    assert.equal(getTask(old).artifactId, file)
    assert.throws(() => bg.manage({ action: 'message', taskId: old, prompt: '覆盖' }, true))
    assert.equal(s.get('select count(*) n from files').n, 1)
  } finally {
    bg.close()
  }
})

test('后台调研结果回到原始请求，不成为新话题的回答', async (t) => {
  const s = fixture(t)
  const origin = s.message('user', '做个调研', null, 'done')
  const bg = tasks(
    s,
    async () => '独立的调研结果',
    () => {}
  )
  try {
    bg.manage({ action: 'start', prompt: '调研', origin }, true)
    s.message('user', '改聊别的', null, 'done')
    bg.tick()
    await wait(10)
    assert.equal(s.get("select replyTo from messages where role='bot'").replyTo, origin)
  } finally {
    bg.close()
  }
})

test('同一轮进度不结束执行，最终画布只投一次，选项与事项可以跨语音和文字追问', async (t) => {
  const s = fixture(t)
  const { run, requests } = scripted(
    t,
    ['send_message', { kind: 'progress', text: '我看看。' }],
    [
      'show_canvas',
      {
        lead: '两份提案',
        note: { topic: '展会', summary: '预算上限7319元' },
        blocks: [{ type: 'choices', items: [{ name: '彩色投影' }, { name: '电子墨水屏' }] }],
      },
    ],
    '第二个是电子墨水屏。'
  )
  const id = s.message('user', '准备两份提案', null, 'running')
  const progress = []
  const job = { id, content: '准备两份提案', voice: 1 }
  const input = {
    store: s,
    job,
    signal: AbortSignal.timeout(5000),
    onText: (x) => progress.push(x),
    onChange() {},
  }
  await run(input)
  assert.ok(progress.includes('我看看。'))
  assert.equal(s.get('select count(*) n from messages where replyTo=?', id).n, 1)
  s.run("update messages set state='done' where id=?", id)
  const follow = s.message('user', '第二种？', null, 'running')
  await run({ ...input, job: { id: follow, content: '第二种？' } })
  const body = JSON.stringify(requests.at(-1).messages)
  assert.match(body, /7319/)
  assert.match(body, /电子墨水屏/)
  const app = createAssistant(s, run)
  try {
    app.send({ requestId: randomUUID(), content: '/clear' })
    assert.equal(s.get('select count(*) n from working_notes').n, 0)
    assert.equal(s.get('select count(*) n from tool_events').n, 0)
  } finally {
    app.close()
  }
})

test('系统已接收的连续语音只入队一次，不能再被模型静默抹掉', async (t) => {
  const s = fixture(t)
  const { run, requests } = scripted(t, '你接着说。', '可以。', '这就继续。')
  const app = createAssistant(s, run)
  try {
    for (const content of ['你们。', '你能听到吗？', '继续。']) {
      const payload = { content, requestId: randomUUID() }
      const { id } = app.send(payload, true)
      assert.equal(app.send(payload, true).id, id)
      for (let n = 0; n < 200 && app.snapshot(0).working; n++) await wait(5)
      assert.equal(s.get('select state from messages where id=?', id).state, 'done')
      assert.equal(s.get('select content from messages where id=?', id).content, content)
      assert.equal(s.get('select count(*) n from messages where replyTo=?', id).n, 1)
    }
    assert.equal(app.snapshot(0).items.length, 6)
    assert.equal(requests.length, 3)
    assert.ok(requests.every((r) => !r.tools.some((t) => t.function.name === 'ignore_audio')))
    assert.ok(requests.at(-1).messages.some((m) => m.content === '你能听到吗？'))
  } finally {
    app.close()
  }
})

test('实时直答与断线补发共用回执，先到的一方只落一次', async (t) => {
  const s = fixture(t)
  const app = createAssistant(s, async () => '我在。')
  try {
    const requestId = randomUUID()
    const id = app.spoken('嗨', '你好', null, requestId)
    assert.equal(app.send({ requestId, content: '嗨' }, true).id, id)
    const key = randomUUID()
    const queued = app.send({ requestId: key, content: '好' }, true).id
    assert.equal(app.spoken('好', '晚到的重复回复', null, key), queued)
    for (let n = 0; n < 100 && app.snapshot(0).working; n++) await wait(5)
    assert.equal(app.snapshot(0).items.length, 4)
  } finally {
    app.close()
  }
})

test('按照片权限取回成组附件，文件唯一，事件不保存私聊内容', async (t) => {
  const s = fixture(t)
  const id = s.message('user', '我的私密信息', null, 'running')
  const services = {
    photos: async () =>
      ['甲', '乙', '丙'].map((name) => ({ url: name, source: 'https://example.com', title: name })),
    download: async (url) =>
      url === '甲'
        ? Buffer.from('not an image')
        : Buffer.from(url === '乙' ? 'ffd8ff010000ffd9' : 'ffd8ff020000ffd9', 'hex'),
  }
  const make = () =>
    botTools({ store: s, job: { id }, signal: AbortSignal.timeout(3000), services, onChange() {} })
  const b = make()
  const send = b.tools.find((t) => t.name === 'send_web_photos')
  const res = await send.execute('photos', { query: '风景', count: 2 })
  assert.equal(res.terminate, true)
  assert.equal(s.get('select count(distinct fileId) n from messages where replyTo=?', id).n, 2)
  assert.doesNotMatch(JSON.stringify(s.all('select * from tool_events')), /私密信息|风景/)
  await assert.rejects(send.execute('again', { query: '风景', count: 2 }))
  putSetting(s, 'photos', 'off')
  const disabled = make()
  assert.ok(!disabled.tools.some((t) => t.name === 'send_web_photos'))
  await disabled.close()
  await b.close()
})

test('搜图后跨到能力咨询。普通文本、口述、画布不因提到后台或提醒被替换，不创建任务', async (t) => {
  const store = fixture(t)
  const old = store.message('user', '找两张图片', null, 'done')
  store.message('bot', '两张照片', store.addFile('图.jpg', 'image/jpeg', Buffer.from('img')), null, old)
  const text = '我可以帮你设置提醒，也能把长任务交给后台处理。'
  const say = '也能帮你设置提醒，或者接着用刚才的照片做演示。'
  const { run, requests } = scripted(
    t,
    text,
    '{"verdict":"not_a_claim","confidence":1}',
    ['show_canvas', { lead: '挑一件感兴趣的试试', blocks: [{ type: 'text', text }], say }],
    '{"verdict":"not_a_claim","confidence":1}'
  )
  const content = '你还能做什么？'
  for (const voice of [0, 1]) {
    const id = store.message('user', content, null, 'running')
    const answer = await run({
      store,
      job: { id, voice, content },
      signal: AbortSignal.timeout(5000),
      onChange() {},
    })
    if (!voice) assert.equal(answer, text)
    else {
      const row = store.get('select * from messages where replyTo=?', id)
      assert.equal(JSON.parse(row.speech).cue, say)
      assert.equal(JSON.parse(row.surface).blocks[0].text, text)
    }
  }
  assert.ok(requests[0].messages[0].content.includes('情境感知与表达分寸'))
  assert.equal(requests[1].tools?.length || 0, 0)
  assert.equal(requests[1].messages[0].role, 'system')
  assert.match(requests[1].messages[0].content, /not_a_claim/)
  assert.deepEqual(JSON.parse(requests[1].messages.at(-1).content).toolCalls, [])
  assert.equal(store.get('select count(*) n from tasks').n, 0)
  assert.equal(store.get('select count(*) n from reminders').n, 0)
})
for (const tool of [false, true])
  test('缺少回执时由同一个 Pi 修正，保留原问题和工具结果 ' + (tool ? '工具' : '普通文本'), async (t) => {
    const store = fixture(t)
    const content = '能不能设置提醒？'
    const id = store.message('user', content, null, 'running')
    const text = '我已经帮你设置提醒了。'
    const fixed = '可以。你希望我什么时候提醒你？'
    const { run, requests } = scripted(
      t,
      ['list_files', {}],
      tool ? ['send_message', { text }] : text,
      '{"verdict":"unbacked","confidence":0.98}',
      ['send_message', { text: fixed }]
    )
    await run({ store, job: { id, voice: 1, content }, signal: AbortSignal.timeout(6000), onChange() {} })
    assert.deepEqual(
      store.all('select content from messages where replyTo=?', id).map((x) => x.content),
      [fixed]
    )
    const review = JSON.parse(requests[2].messages.at(-1).content)
    assert.equal(review.request, content)
    assert.deepEqual(
      review.toolCalls.map((t) => [t.tool, t.outcome]),
      [['list_files', 'success']]
    )
    assert.match(JSON.stringify(requests.at(-1).messages), /completion_unbacked/)
    assert.equal(store.get("select count(*) n from tool_events where tool='list_files'").n, 1)
  })
test('核对器返回无效内容保留原答，不能输出假失败', async (t) => {
  const store = fixture(t),
    content = '能做什么？',
    text = '可以把一份长报告交给后台。'
  const id = store.message('user', content, null, 'running')
  const { run } = scripted(t, text, 'invalid')
  assert.equal(
    await run({ store, job: { id, content }, signal: AbortSignal.timeout(5000), onChange() {} }),
    text
  )
})
