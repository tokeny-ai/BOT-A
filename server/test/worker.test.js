import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { openStore } from '../src/store.js'
import { createAssistant } from '../src/assistant.js'
import { tasks } from '../src/tasks.js'
import { scripted } from '../support/model.mjs'
import { acousticFiller } from '../src/realtime.js'
import { makeCanvas, displayFacts, forecastView } from '../src/canvas.js'
import { botTools } from '../src/bot-tools.js'
import engine from '../src/office-core.cjs'
import { renderOffice } from '../src/office.js'
import { randomUUID } from 'node:crypto'
const page = { title: '一粒种子', key: '种子遇水', points: ['吸水', '萌发'], notes: '这是讲稿' }
const deck = { title: '萌芽', subtitle: '由种子到幼苗', pages: [page, { ...page, title: '成长' }] }
const fresh = () => {
  const store = openStore(':memory:')
  store.run('CREATE TABLE sessions(expires INTEGER)')
  return store
}
test('离线交付为三个可编辑的 OOXML 文件，含逐页讲稿及数值单元格', async () => {
  const read = async (kind, raw) => {
    const f = await renderOffice(kind, raw)
    assert.ok(f.name.endsWith('.' + kind))
    const z = engine.unzipSync(f.data)
    assert.ok(z['[Content_Types].xml'])
    return (key) => engine.strFromU8(z[key])
  }
  const p = await read('pptx', deck)
  assert.match(p('ppt/slides/slide2.xml'), /<a:t>成长<\/a:t>/)
  assert.match(p('ppt/notesSlides/notesSlide2.xml'), /这是讲稿/)
  assert.match((await read('docx', deck))('word/document.xml'), /吸水/)
  assert.match(
    (
      await read('xlsx', {
        title: '数据',
        rows: [
          ['项', '值'],
          ['数量', 88],
        ],
      })
    )('xl/worksheets/sheet1.xml'),
    /<v>88<\/v>/
  )
})
test('跨语音轮保留文件任务，制作时前台可继续，文件回到发起轮且只交付一次', async (t) => {
  const store = fresh()
  let release, jobSeen
  const wait = new Promise((resolve) => {
    release = resolve
  })
  const { run } = scripted(
    t,
    '需要什么主题？',
    '科普还是分享？',
    [
      'manage_bot_work',
      {
        action: 'start',
        title: '种子',
        format: 'pptx',
        prompt: '种子科普',
        ack: '我在后台做一份种子科普演示，做好就发来。',
        say: '种子科普交给我。',
      },
    ],
    '继续保留原需求。',
    '保留。',
    '新回复',
    '新回复',
    '新回复'
  )
  const bot = createAssistant(store, async (input) => {
    const { job } = input
    if (!job.background) return run(input)
    jobSeen = JSON.parse(job.content)
    await wait
    job.schedule.file = await renderOffice('pptx', deck)
    return '做好了，萌芽.pptx'
  })
  try {
    let parent
    const send = async (content) => {
      const { id } = bot.send({ content, requestId: randomUUID() }, true, { parent, interrupted: false })
      parent = id
      for (let n = 0; n < 200; n++) {
        const m = store.get('select content from messages where replyTo=?', id)
        if (m) return m.content
        await sleep(5)
      }
      assert.fail('foreground blocked')
    }
    assert.match(await send('那你帮我做一个P P T吧。'), /主题/)
    assert.match(await send('种子'), /科普/)
    assert.match(await send('嗯，就一个科普的吧。'), /后台/)
    const start = parent
    assert.equal(
      JSON.parse(store.get('select speech from messages where replyTo=?', start).speech).cue,
      '种子科普交给我。'
    )
    assert.match(await send('随便嘛，只是展示一下你的能力。'), /保留/)
    assert.match(await send('我说让你随便做一个P P T。'), /保留/)
    assert.equal(await send('9加6是多少？'), '新回复')
    assert.equal(await send('北京的天气怎么样了？'), '新回复')
    assert.equal(await send('打开科普网页'), '新回复')
    assert.equal(store.get('select count(*) n from tasks').n, 1)
    const pending = bot.snapshot().work[0]
    assert.equal(pending.state, 'running')
    assert.equal(bot.snapshot().working, false)
    assert.ok(pending.progress > 0 && pending.progress < 100)
    assert.equal(jobSeen.topic, '种子')
    assert.match(jobSeen.brief, /科普/)
    release()
    for (let i = 0; i < 100 && !store.get('select id from files'); i++) await sleep(10)
    assert.equal(store.get('select replyTo from messages where fileId is not null').replyTo, start)
    assert.equal(store.page().items.find((m) => m.fileId).workTitle, '种子')
    assert.equal(store.get('select count(*) n from files').n, 1)
    assert.equal(store.get('select state from tasks').state, 'done')
    const [row] = bot.snapshot().work
    assert.equal(row.progress, 100)
    assert.equal(row.delivery.name, '萌芽.pptx')
    assert.equal(row.delivery.replyTo, start)
    assert.equal(row.delivery.fileId, store.get('select id from files').id)
    bot.seen(row.delivery.id)
    assert.deepEqual(bot.snapshot().work, [])
    assert.equal(store.get('select count(*) n from files').n, 1)
    assert.equal(store.page().items.find((m) => m.fileId).workTitle, '种子')
  } finally {
    release()
    bot.close()
    store.db.close()
  }
})
test('后台取消、更新页数、重启恢复及说明性话语不会另起任务', async () => {
  const store = fresh(),
    worker = tasks(
      store,
      async () => {},
      () => {}
    )
  const bridge = botTools({
    store,
    job: { id: 3 },
    manage: worker.manage,
    signal: new AbortController().signal,
    onChange() {},
  })
  const work = bridge.tools.find((t) => t.name === 'manage_bot_work')
  const call = (a) => work.execute(randomUUID(), a)
  await call({ action: 'start', format: 'pptx', prompt: '12页飞机科普', title: '飞机科普', pages: 12 })
  const taskId = String(store.get('select id from tasks').id)
  assert.equal(JSON.parse(store.get('select prompt from tasks').prompt).pages, 12)
  await call({ action: 'message', taskId, prompt: '改成六页', pages: 6 })
  assert.equal(JSON.parse(store.get("select prompt from tasks where state='ready'").prompt).pages, 6)
  await bridge.close()
  store.run("update tasks set state='running' where state='ready'")
  worker.close()
  const resumed = tasks(
    store,
    async () => {},
    () => {}
  )
  assert.equal(store.get("select count(*) n from tasks where state='ready'").n, 1)
  resumed.manage({ action: 'cancel', taskId }, true)
  assert.equal(store.get("select count(*) n from tasks where state!='cancelled'").n, 0)
  resumed.close()
  store.db.close()
})
test('拦截孤立噪音，短指令与真实关键词继续处理', () => {
  for (const s of ['嗯', '嗯嗯嗯。', '噪音', '谢谢观看', '啊，呃。']) assert.equal(acousticFiller(s), true)
  for (const s of ['停', '好', '不', '飞机', '对', '北京', '继续', '嗯，就科普吧'])
    assert.equal(acousticFiller(s), false)
})
test('画布按关系渲染，私有检索词不下发，视觉样式不进记忆和播报', () => {
  const ui = makeCanvas([
    { type: 'list', layout: 'grid', mood: 'forest', items: [{ name: '植物馆', place: '北京国家植物园' }] },
    { type: 'path', layout: 'timeline', items: [{ name: '出发', query: '我家小区', place: '我家小区' }] },
  ])
  assert.equal(ui.blocks[0].items[0].place, '北京国家植物园')
  assert.equal(ui.blocks[1].layout, 'timeline')
  assert.equal(ui.blocks[1].items[0].place, undefined)
  assert.equal(ui.blocks[1].items[0].query, undefined)
  assert.doesNotMatch(JSON.stringify(displayFacts(JSON.stringify(ui))), /北京国家植物园|forest|grid|timeline/)
  const forecast = forecastView(
    {
      city: '测试',
      current: { weather_code: 73, time: '2026-01-01T20:00' },
      next: [],
      daily: { time: [] },
    },
    false
  )
  assert.equal(forecast.ui.blocks[0].weather, 'snow')
})
test('实时工具失败留证，不能谎称完成了本轮检索', async (t) => {
  const store = fresh()
  t.after(() => store.db.close())
  let observed
  const bot = botTools({
    store,
    job: { id: 5, content: '查一下天气' },
    signal: new AbortController().signal,
    onChange() {},
    services: {
      reviewer: {
        complete: async ({ messages }) => {
          observed = JSON.parse(messages[1].content)
          return { message: { content: '{"verdict":"unbacked","confidence":1}' } }
        },
      },
      weather: async () => {
        throw Error('offline')
      },
    },
  })
  await assert.rejects(bot.tools.find((t) => t.name === 'weather_forecast').execute('1', { city: '上海' }))
  assert.equal(store.get('select outcome from tool_events').outcome, 'failed')
  await assert.rejects(bot.finish('我已经联网搜索了'), /completion_unbacked/)
  assert.equal(observed.toolCalls.length, 1)
  assert.equal(observed.toolCalls[0].outcome, 'failure')
  assert.equal(observed.toolCalls[0].tool, 'weather_forecast')
  await bot.close()
})

test('通用工作工具可为其他明确委托安排文档或后台研究，每次只确认一次', async () => {
  const store = fresh(),
    worker = tasks(
      store,
      async () => {},
      () => {}
    )
  for (const [id, params] of [
    [11, { format: 'docx', title: '读书会邀请函', prompt: '编写读书会邀请函' }],
    [12, { title: '风筝沿革', prompt: '研究不同流派的风筝发展史' }],
  ]) {
    const bot = botTools({
      store,
      job: { id, content: params.prompt },
      signal: new AbortController().signal,
      onChange() {},
      manage: worker.manage,
    })
    const start = () =>
      bot.tools.find((t) => t.name === 'manage_bot_work').execute('task', { action: 'start', ...params })
    assert.equal((await start()).terminate, true)
    assert.match(store.get('select content from messages where replyTo=?', id).content, /后台/)
    assert.equal(await bot.finish('无需额外消息'), null)
    await start()
    assert.equal(bot.sent, true)
    assert.equal(store.get('select count(*) n from messages where replyTo=?', id).n, 1)
    await bot.close()
  }
  assert.equal(store.get("select count(*) n from tasks where kind='work'").n, 2)
  assert.equal(store.get("select count(*) n from tasks where profile='office'").n, 1)
  worker.close()
  store.db.close()
})

test('Pi 文档委托走独立策划、写作、审校和导出，修订进入真实文件', async (t) => {
  const store = fresh()
  t.after(() => store.db.close())
  const content = JSON.stringify({ kind: 'pptx', pages: 2, brief: '种子到萌芽', topic: '生长' })
  const { run, requests } = scripted(
    t,
    [
      'prepare_document',
      {
        direction: '给儿童看',
        visual: 'text',
        palette: 'pine',
        outline: [
          { subject: '封面', photo: '' },
          { subject: '发芽', photo: '' },
        ],
      },
    ],
    JSON.stringify(deck),
    JSON.stringify({ edits: [{ page: 2, title: '第一片嫩芽' }] })
  )
  const stages = []
  const schedule = { progress: (n, note) => stages.push([n, note]) }
  await run({
    store,
    job: {
      id: -1,
      background: { kind: 'work', id: 1, profile: 'office', prompt: content, result: '' },
      content,
      schedule,
    },
    signal: new AbortController().signal,
    onChange() {},
  })
  assert.ok(requests[0].tools.some((t) => t.function.name === 'prepare_document'))
  assert.ok(!requests[0].tools.some((t) => t.function.name === 'manage_bot_work'))
  assert.ok(stages.some(([, note]) => note.includes('审校')))
  const zip = engine.unzipSync(schedule.file.data)
  assert.match(engine.strFromU8(zip['ppt/slides/slide2.xml']), /第一片嫩芽/)
})
test('交付前按图像字节去重，照片随页面嵌入，来源放讲稿', async () => {
  const { default: sharp } = await import('sharp')
  const { supplyPhotos } = await import('../src/office.js')
  const bytes = await sharp({ create: { width: 800, height: 510, channels: 3, background: '#13504a' } })
    .jpeg()
    .toBuffer()
  const photos = await supplyPhotos(
    [{ photo: '种子' }, { photo: '新芽' }],
    new AbortController().signal,
    () => {},
    async () => [{ bytes, source: 'https://example.org/a' }]
  )
  assert.equal(Object.keys(photos).length, 1)
  const f = await renderOffice('pptx', deck, photos)
  const zip = engine.unzipSync(f.data)
  const id = 1 + Number(Object.keys(photos)[0])
  assert.match(engine.strFromU8(zip['ppt/slides/slide' + id + '.xml']), /<p:pic>/)
  assert.match(engine.strFromU8(zip['ppt/notesSlides/notesSlide' + id + '.xml']), /example.org/)
  assert.equal(Object.keys(zip).filter((k) => k.startsWith('ppt/media/')).length, 1)
})

test('独立研究任务保留指定文本格式，摘要或错误扩展名不能代替文件', async (t) => {
  const store = fresh()
  t.after(() => store.db.close())
  const { run } = scripted(
    t,
    ['manage_bot_work', { action: 'start', title: '调研', prompt: '给出分析表', format: 'md' }],
    [
      'report_bot_work',
      { status: 'completed', summary: '结果', file: { name: '报告.txt', content: '错误格式' } },
    ],
    [
      'report_bot_work',
      { status: 'completed', summary: '报告已完成', file: { name: '报告.md', content: '# 报告正文' } },
    ]
  )
  const worker = tasks(store, run, () => {})
  t.after(() => worker.close())
  const signal = new AbortController().signal
  const origin = store.message('user', '帮我研究，交付 Markdown 文件')
  const params = { store, signal, onChange() {}, manage: worker.manage }
  await run({ ...params, job: { id: origin, content: '帮我研究，交付 Markdown 文件' } })
  const task = store.get("select * from tasks where kind='work'")
  assert.equal(task.profile, 'text_file')
  const schedule = {}
  await run({ ...params, job: { id: -task.id, content: task.prompt, background: task, schedule } })
  assert.equal(schedule.file.name, '报告.md')
  assert.equal(schedule.file.data.toString(), '# 报告正文')
})
