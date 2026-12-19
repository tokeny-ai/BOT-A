import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'
import { dialogue } from '../src/turn-context.js'
import { scripted } from '../support/model.mjs'
import { card } from '../src/bot-store.js'
import { makeCanvas, canvasContext, forecastView, displayFacts, plainFacts } from '../src/canvas.js'
import { cleanReply } from '../src/dialogue.js'
import { narrate, prepareSpeech, markSpeech, validateNarration, locate, echoes } from '../src/narrate.js'

function fixture(t) {
  const db = openStore(':memory:')
  t.after(() => db.db.close())
  return db
}
const signal = new AbortController().signal

test('普通闲聊、澄清和换题都不会被本地脚本提前回答，旧通知不充当用户问题', async (t) => {
  const s = fixture(t)
  const old = s.message('user', '我想去海边', null, 'done')
  s.message('bot', '旧任务提醒')
  const turns = ['嗯，好吧。', '换了什么？', '我听不懂你在说什么', '我最近关心哪几件事？']
  const { run, requests } = scripted(t, ...turns.map((_, i) => '由模型选择' + i))
  for (const [i, content] of turns.entries()) {
    const id = s.message('user', content, null, 'running')
    const out = await run({
      store: s,
      job: { id, content, voice: 1, voiceParent: old },
      onChange() {},
      signal: AbortSignal.timeout(3000),
    })
    assert.equal(out, '由模型选择' + i)
    assert.doesNotMatch(JSON.stringify(requests[i].messages), /旧任务提醒/)
  }
})

test('同一句问题允许不同展示决策，画布、文本都不强制重试', async (t) => {
  const s = fixture(t)
  const { run, requests } = scripted(t, '不用配图。', [
    'show_canvas',
    { lead: '两个地方', blocks: [{ type: 'list', items: [{ name: '鼓浪屿' }, { name: '环岛路' }] }] },
  ])
  const content = '青岛有什么好玩的？'
  for (let i = 0; i < 2; i++) {
    const id = s.message('user', content, null, 'running')
    const out = await run({
      store: s,
      job: { id, content },
      signal: AbortSignal.timeout(4000),
      onChange() {},
    })
    if (!i) assert.equal(out, '不用配图。')
    else assert.equal(s.page().items.at(-1).canvas[0].type, 'list')
  }
  assert.equal(requests.length, 2)
})

test('已发送的口述作为一份历史事实提供给模型，未发送草案不进入对话', (t) => {
  const s = fixture(t)
  const id = s.message('user', '递归和循环？', null, 'done')
  const bot = s.message('bot', '递归会调用自身', null, null, id)
  const say = '循环像一张一张地数牌。'
  const history = () => JSON.stringify(dialogue(s, { id: bot + 1, voice: 1, voiceParent: id }, {}))
  markSpeech(s, bot, { say }, false)
  assert.ok(!history().includes(say))
  markSpeech(s, bot, { say }, true)
  assert.equal(history().split(say).length, 2)
  assert.equal(s.page().items.at(-1).speech, undefined)
})

test('A2UI、历史和口述只传可见事实，保留正常 JSON', () => {
  const legacy = card(
    '天气',
    ['体感 19 度'],
    [{ label: '查看来源', url: 'https://example.com/?token=private' }]
  )
  const facts = plainFacts(displayFacts(JSON.stringify(legacy)))
  assert.match(facts, /体感 19/)
  assert.doesNotMatch(facts, /查看来源|private|https|component/)
  const raw = JSON.stringify({
    kind: 'canvas',
    blocks: [
      { type: 'photos', items: [{ name: '北岸', query: '检索原串' }] },
      { type: 'choices', items: [{ name: '继续搜索' }] },
    ],
  })
  assert.equal(canvasContext(raw, JSON.stringify({ say: '未发送', sent: false })), '\n北岸')
  assert.match(canvasContext(raw, JSON.stringify({ say: '去北岸', sent: true })), /去北岸/)
  assert.equal(cleanReply('雨会小一些。\n[同一条回复展示的内容] [{"type":"bars"}]'), '雨会小一些。')
  assert.equal(cleanReply('{"name":"example","value":1}'), '{"name":"example","value":1}')
})

test('同一次生成的讲解优先，保留准确的展示项，断线无需再生成', async (t) => {
  const s = fixture(t)
  const content = '去哪里骑车'
  const parent = s.message('user', content, null, 'done')
  const blocks = [
    { type: 'choices', items: [{ name: '北岸' }] },
    {
      type: 'photos',
      items: [
        { name: '西岸', note: '适合看日落' },
        { name: '北岸', note: '独立自行车道' },
      ],
    },
  ]
  const cue = '我会选北岸，骑车有单独的车道。'
  const id = s.message(
    'bot',
    '沿湖两个去处',
    null,
    null,
    parent,
    { kind: 'canvas', blocks },
    { cue, focus: '北岸' }
  )
  const play = () =>
    prepareSpeech({
      store: s,
      question: content,
      rows: s.all('SELECT * FROM messages WHERE replyTo=?', parent),
      signal,
    })
  const plan = await play()
  assert.equal(plan.say, cue)
  assert.deepEqual(plan.spot, { block: 1, item: 1 })
  assert.deepEqual(locate(blocks, cue, '北岸'), plan.spot)
  markSpeech(s, id, plan, true)
  assert.deepEqual(await play(), plan)
})

test('拒绝照读、挪用数字、天气绝对化和虚构完成动作', () => {
  const facts = [
    {
      type: 'list',
      items: [
        { name: '基础版', note: '每月12元' },
        { name: '专业版', note: '每月30元' },
      ],
    },
  ]
  const check = (say, focus = '') =>
    validateNarration({ say, focus }, '基础版能覆盖目前用量。', facts, ['基础版', '专业版'])
  for (const bad of [
    '基础版能覆盖目前用量！',
    '基础版每月只要30元',
    '我已经帮你买好基础版。',
    '昨天青岛有暴雨。',
    '基础版每月99元',
  ])
    assert.equal(check(bad), undefined, bad)
  assert.ok(check('基础版一个月只花12 元。', '基础版'))
  assert.equal(validateNarration({ say: '肯定不会下雨了' }, '降雨概率为20%', [], []), undefined)
  assert.ok(echoes('出门要带伞，今晚可能会下雨！', '出门要带伞。今晚可能会下雨。'))
})

test('逐小时数据按问题取时段，图与讲解同一数据，缺数据不补零', async () => {
  const d = {
    city: '青岛',
    current: { time: '2026-12-18T20:00', temperature_2m: 18, apparent_temperature: 17, wind_speed_10m: 12 },
    daily: { time: [] },
    next: [
      { time: '2026-12-18T20:00', probability: null },
      { time: '2026-12-18T21:00', probability: 64 },
      { time: '2026-12-18T22:00', probability: 105 },
      { time: '2026-12-19T00:00', probability: 86 },
    ],
  }
  const view = forecastView(d, true, '查看逐小时降雨')
  assert.equal(view.peak, '明天 00:00')
  assert.deepEqual(
    view.ui.blocks[0].items.map((i) => i.value),
    ['64', '86']
  )
  const q = '晚上九点下雨吗？'
  const at = forecastView(d, false, q)
  assert.equal(at.peak, '21:00')
  assert.match(at.lead, /64%/)
  const p = await narrate(null, q, at.lead, at.ui.blocks, signal)
  assert.equal(p.focus, '21:00')
  assert.match(p.say, /伞/)
  assert.equal(forecastView(d, true, '未来两小时降雨').peak, '21:00')
  assert.match(forecastView(d, true, '明天晚上九点下雨吗').lead, /没有覆盖/)
})

test('相同数字不能改成另一个单位，表格也不能使用邻行价格', () => {
  const lead = '每月只用 5G，基础版 8G 足够，还剩 3G 余量。'
  assert.equal(
    validateNarration({ say: '基础版更划算，省下的钱够多买3个月流量了。' }, lead, [], []),
    undefined
  )
  assert.equal(validateNarration({ say: '基础版能省下3元。' }, lead, [], []), undefined)
  assert.ok(validateNarration({ say: '用基础版的话，每个月还能剩3 GB。' }, lead, [], []))
  const table = [
    {
      type: 'table',
      headers: ['版本', '月费'],
      rows: [
        ['基础版', '12元'],
        ['专业版', '30元'],
      ],
    },
  ]
  assert.equal(validateNarration({ say: '基础版每月交30元。' }, '两个版本', table, []), undefined)
  assert.ok(validateNarration({ say: '选基础版，每月只花12块钱。' }, '两个版本', table, []))
})
test('不合格的二次讲解不能覆盖屏幕结论，降级优先说实际理由', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      choices: [
        { message: { content: JSON.stringify({ say: '基础版更划算，省下的钱够多买3个月流量了。' }) } },
      ],
    })
  )
  const result = await narrate(
    'mock',
    '你刚才为什么推荐这个？',
    '基础版够用，因为每月只用5G，还有3G余量。',
    [],
    signal
  )
  assert.match(result.say, /3G/)
  assert.doesNotMatch(result.say, /3个月/)
})

test('当前话题和上个话题保持原始顺序，指代由模型决策', (t) => {
  const s = fixture(t)
  const a = s.message('user', '两个套餐，基础版12元专业版30元，怎么选？', null, 'done')
  s.message('bot', '基础版就够用。', null, null, a)
  const content = '用一个简单例子讲讲机会成本。'
  const b = s.message('user', content, null, 'done')
  s.run('UPDATE messages SET voiceParent=? WHERE id=?', a, b)
  s.message('bot', '看电影就没法同时去兼职。', null, null, b)
  const job = { content: '没听懂，换个说法。', voice: 1, id: b + 2, voiceParent: b }
  const history = dialogue(s, job, {})
  assert.equal(history.length, 4)
  assert.match(history[0].content, /套餐/)
  assert.equal(history[2].content, content)
  assert.match(history[3].content[0].text, /看电影/)
})

test('补充讲解时上一轮口述仅用于本地去重，不交给模型混写', async (t) => {
  let payload
  t.mock.method(globalThis, 'fetch', async (_url, req) => {
    payload = JSON.parse(req.body)
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ say: '去看电影的话，你就错过那笔兼职收入了。' }) } }],
    })
  })
  const result = await narrate(
    'mock',
    '再讲讲',
    '机会成本就是放弃的最优选择。比如去看电影，就没有兼职收入。',
    [],
    signal,
    { previous: '基础版用不完。' }
  )
  assert.ok(payload)
  assert.doesNotMatch(JSON.stringify(payload), /基础版/)
  assert.match(result.say, /电影/)
})

test('表格中的已覆盖是用量判断，主模型讲解直接采纳，没讲解也不念表头', async () => {
  const lead = '你每月用 5G，基础版就够，每月省 18 元'
  const table = [
    {
      type: 'table',
      headers: ['版本', '月费', '含流量', '每月余量（按5G用）'],
      rows: [
        ['基础版', '12 元', '8G', '剩余 3G'],
        ['专业版', '30 元', '35G', '剩余 30G'],
      ],
    },
  ]
  const cue = '基础版 8G 已经覆盖你的 5G，每月省下 18 块。'
  assert.equal((await narrate(null, '怎么选？', lead, table, signal, { cue })).say, cue)
  assert.equal((await narrate(null, '怎么选？', lead, table, signal)).say, '基础版还能剩3G。')
  assert.equal(validateNarration({ say: '基础版已经帮你下单了。' }, lead, table, []), undefined)
})

test('只有模型选中的条目才有图，允许段落、列表、图片和路径交错，检索词不进语音', () => {
  const blocks = [
    { type: 'text', text: '先看建筑细节' },
    {
      type: 'list',
      items: [{ name: '花窗', query: '园林 花窗' }, { name: '看轮廓' }, { name: '家', query: '我家小区' }],
    },
    { type: 'photos', layout: 'tiles', items: [{ name: '石桥', query: '水乡 石桥' }] },
    { type: 'path', layout: 'timeline', items: [{ name: '南门' }, { name: '北门', query: '园林 北门' }] },
  ]
  const surface = makeCanvas(blocks)
  assert.deepEqual(
    surface.blocks.map((b) => b.type),
    ['text', 'list', 'photos', 'path']
  )
  assert.deepEqual(
    surface.blocks
      .flatMap((b) => b.items || [])
      .map((i) => i.query)
      .filter(Boolean),
    ['园林 花窗', '水乡 石桥', '园林 北门']
  )
  assert.doesNotMatch(JSON.stringify(displayFacts(JSON.stringify(surface))), /query|园林|水乡/)
  assert.doesNotMatch(JSON.stringify(makeCanvas(blocks, false)), /query|园林|水乡/)
})

test('图文讲解可比较两个对象且超过旧上限，直接采用同轮口述', async (t) => {
  const cue =
    '如果想沿着水边散步，我建议从北岸出发，那里有独立步道，一路上不用跟自行车混在一起。等到傍晚再慢慢走到西岸，坐下来看看湖面上的落日。这样既能避开车流，也能把最开阔的一段留在光线最柔和的时候，走累了就停一停。'
  assert.ok(cue.length > 96)
  const facts = [
    {
      type: 'photos',
      items: [
        { name: '北岸', note: '沿水有独立步道，步行和自行车分开，走累可以休息。' },
        { name: '西岸', note: '傍晚在湖边看日落，视野开阔，晚霞柔和。' },
      ],
    },
  ]
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('avoid extra inference')
  })
  const plan = await narrate('mock', '湖边怎么走？', '顺着湖岸散步，傍晚看日落。', facts, signal, {
    cue,
    focus: '北岸',
  })
  assert.equal(plan.say, cue)
  assert.equal(fetch.mock.callCount(), 0)
})

test('无讲解模型可用时也不能只读开场白或章节名', async () => {
  const lead =
    '这个周末可以选个轻松的去处，我给你几个方向：\n\n**适合放空的**\n- **湖滨公园**：沿着水边慢慢走，傍晚还能看日落。\n- 南岸：适合骑行。'
  const plan = await narrate(null, '周末去哪儿？', lead, [], signal, { cue: '我给你几个方向：' })
  assert.match(plan.say, /湖滨公园/)
  assert.doesNotMatch(plan.say, /适合放空的|南岸/)
})
