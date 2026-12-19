import { journalScope } from '../src/tracking.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { openStore } from '../src/store.js'
import { createAccount } from '../src/account.js'
import { createAssistant } from '../src/assistant.js'
import { observeLocation, profileCommand, profileContext, putFact } from '../src/portrait.js'
import {
  changes,
  trackingPrompt,
  goals,
  storeRecords,
  journalRows,
  trackingCommand,
} from '../src/tracking.js'
import { memoryContext } from '../src/continuity.js'
import { dialogue, workingContext } from '../src/turn-context.js'

function setup(t) {
  const s = openStore(':memory:')
  t.after(() => s.db.close())
  return s
}
test('只使用本人明确城市，区分关注地、人物和组织，城市更新与失效', (t) => {
  const s = setup(t)
  observeLocation(s, 1, '我就在杭州，明天会下雨吗？')
  observeLocation(s, 9, '我在青岛？')
  observeLocation(s, 10, '我在广州，别记我的位置。')
  observeLocation(s, 2, '青岛呢？')
  observeLocation(s, 3, '如果我在深圳。')
  observeLocation(s, 4, '我要去上海')
  s.run("insert into tasks (title,prompt,kind) values('降水情况','天气','loop')")
  s.run("insert into portrait_links values(1,'小林','青岛','工作地点')")
  const city = profileContext(s, '我这里')
  assert.match(city, /杭州/)
  assert.doesNotMatch(city, /青岛/)
  const other = profileContext(s, '她那边')
  assert.match(other, /小林/)
  assert.match(other, /青岛/)
  observeLocation(s, 5, '我回到成都了。')
  assert.match(profileContext(s, '我呢'), /成都/)
  assert.doesNotMatch(profileContext(s, '我呢'), /杭州/)
  observeLocation(s, 6, '我已经不在成都了')
  assert.doesNotMatch(profileContext(s, '我呢'), /成都/)
  profileCommand(s, '/暂停画像')
  observeLocation(s, 7, '我在青岛')
  assert.equal(profileContext(s, '我这边'), '')
})
test('有依据的开放维度画像可查、改、删，无证据和敏感内容不入库', (t) => {
  const s = setup(t)
  const source = { key: 'message:1', text: '我喜欢用蓝色做背景', created: Date.now() }
  const f = {
    subject: '我',
    facet: '审美',
    relation: '配色',
    value: '蓝色',
    certainty: 'explicit',
    evidence: source.text,
  }
  assert.equal(putFact(s, f, source), true)
  assert.equal(putFact(s, { ...f, evidence: '我爱粉色' }, source), false)
  assert.equal(putFact(s, { ...f, value: '密码是123' }, source), false)
  assert.match(profileCommand(s, '/画像依据 1'), /蓝色/)
  profileCommand(s, '/更正画像 1 靛蓝')
  assert.match(profileCommand(s, '/画像 审美'), /靛蓝/)
  profileCommand(s, '/忘记画像 1')
  assert.doesNotMatch(profileCommand(s, '/画像'), /靛蓝/)
})
test('不同领域目标与事件多对多关联，按原句修正索引，不把假设当成经历', (t) => {
  const s = setup(t)
  const sources = [
    '我想学会弹钢琴',
    '最近在练识谱，目标是独立视奏。',
    '今天弹了20分钟钢琴',
    '比如我想跑马拉松',
    '昨天计划明天跑十公里',
  ].map((text, i) => ({ text, key: 'm:' + i, created: Date.now() }))
  const entry = (i, kind, topic, extra = {}) => ({
    index: i,
    quote: sources[i].text,
    kind,
    topic,
    detail: sources[i].text,
    ...extra,
  })
  storeRecords(
    s,
    [
      entry(0, 'goal', '乐器', { signals: ['钢琴'] }),
      entry(1, 'goal', '视奏'),
      entry(2, 'event', '练习', { index: 1, amount: 20, unit: '分钟', goals: ['视奏'] }),
      entry(3, 'goal', '体育'),
      entry(4, 'event', '运动'),
    ],
    sources
  )
  assert.equal(goals(s).length, 2)
  assert.equal(goals(s)[0].recent.length, 1)
  assert.equal(journalRows(s, '练习')[0].goals.length, 2)
  assert.equal(journalRows(s, '练习')[0].amount, 20)
  assert.equal(journalRows(s).length, 3)
  assert.doesNotMatch(trackingPrompt(s, '我现在在杭州'), /钢琴/)
  assert.match(trackingPrompt(s, '今天又弹钢琴了'), /乐器/)
  trackingCommand(s, '/取消关联 1 3')
  sources.push({ text: '今天练了30分钟钢琴', key: 'm:6', created: Date.now() })
  storeRecords(s, [entry(5, 'event', '练习')], sources)
  assert.equal(journalRows(s, '20分钟')[0].goals.length, 1)
  trackingCommand(s, '/关联 1 3')
  assert.equal(journalRows(s, '20分钟')[0].goals.length, 2)
  trackingCommand(s, '/删除记录 3')
  assert.equal(goals(s)[0].recent.length, 0)
  trackingCommand(s, '/完成目标 1')
  assert.equal(goals(s).length, 1)
})
test('排除他人动态、助手委托与短期地点，区分变更目标和完成行动', (t) => {
  const s = setup(t)
  const add = (text, kind, topic, extra = {}) =>
    storeRecords(
      s,
      [{ kind, topic, quote: text, detail: text, index: 0, ...extra }],
      [{ key: randomUUID(), created: Date.now(), text }]
    )
  add('我朋友最近在练吉他', 'goal', '音乐')
  add('她今天练了三十分钟', 'event', '音乐')
  add('那以后下雨了你记得提醒我', 'plan', '提醒')
  add('我就在杭州。', 'baseline', '所在地')
  add('最近在准备考级', 'goal', '考试', { owner: 'other' })
  add('我想在年底读完12本书', 'goal', '读书', { signals: ['读完'] })
  add('昨晚读完了第一本', 'event', '阅读')
  add('我的目标改成读完20本书', 'goal', '读书')
  assert.equal(journalRows(s).length, 2)
  assert.match(goals(s)[0].detail, /20本/)
  assert.equal(goals(s)[0].recent.length, 1)
  assert.equal(
    goals(s)[0].recent[0].day,
    new Date(Date.now() + 28800000 - 86400000).toISOString().slice(0, 10)
  )
})
test('按不同单位分开比较最近测量，每天取最后一条，能在画像按主题查', (t) => {
  const s = setup(t)
  const day = Date.parse('2026-12-19T02:00:00Z')
  for (const [i, [amount, unit]] of [
    [3, '公里'],
    [4000, '米'],
    [4, '公里'],
    [5.5, '公里'],
  ].entries()) {
    const text = '今天跑步里程是' + amount + unit
    storeRecords(
      s,
      [{ index: 0, topic: '里程', kind: 'measure', detail: text, quote: text, amount, unit }],
      [{ key: 'm:' + i, created: i < 2 ? day - 86400000 : day, text }]
    )
  }
  assert.deepEqual(changes(s), [
    {
      topic: '里程',
      unit: '公里',
      days: 2,
      from: '2026-12-18',
      to: '2026-12-19',
      start: 3,
      end: 5.5,
      delta: 2.5,
    },
  ])
  assert.match(trackingCommand(s, '/记录 里程'), /\+2.5/)
  assert.match(profileCommand(s, '/画像 里程'), /5.5公里/)
  assert.doesNotMatch(trackingPrompt(s, '我的阅读进度'), /公里/)
})
test('补录精确日期并舍弃不存在的日期，不允许把一部分数字当成测量', (t) => {
  const s = setup(t)
  for (const [i, text] of ['11月12日读了172页', '11月31日读了172页', '12月1号读了172页'].entries()) {
    const amount = i === 2 ? 72 : 172
    storeRecords(
      s,
      [{ index: 0, topic: '读书', kind: 'measure', detail: text, quote: text, amount, unit: '页' }],
      [{ key: 'm:' + i, created: Date.parse('2026-12-19T02:00:00Z'), text }]
    )
  }
  assert.deepEqual(
    journalRows(s).map((r) => r.day),
    ['2026-11-12']
  )
})
test('按指标提问时，文字回放与连续语音都只带有关目标，全面回顾可看全部', (t) => {
  const s = setup(t)
  const rows = [
    ['我想多阅读', 'goal', '读书'],
    ['我想提高跑步速度', 'goal', '跑步'],
    ['今天配速是5分钟', 'measure', '配速'],
    ['今晚读了20页', 'event', '阅读'],
  ]
  for (const [i, [text, kind, topic]] of rows.entries()) {
    const id = s.message('user', text, null, 'done')
    storeRecords(
      s,
      [{ index: 0, topic, kind, detail: text, quote: text, goals: i === 2 ? [2] : i === 3 ? [1] : [] }],
      [{ key: 'message:' + id, created: Date.now(), text }]
    )
  }
  const scope = journalScope(s, '我这几天配速有没有进展？')
  assert.deepEqual([...scope.goalIds], [2])
  assert.deepEqual([...scope.skip].sort(), [1, 4])
  assert.equal(journalScope(s, '配速和其他目标的进度呢？'), undefined)
  assert.doesNotMatch(JSON.stringify(dialogue(s, { id: 5 }, {}, scope.skip)), /20页/)
})
test('历史不抢话，澄清继续原问题，跨轮明确被打断', (t) => {
  const s = setup(t)
  const q = s.message('user', '模型不使用BP会怎么样？', null, 'done')
  s.message('bot', '你指的是反向传播吗？', null, null, q)
  const next = s.message('user', '我说的是反向传播。', null, 'running')
  s.run("insert into tasks (title,prompt,kind) values('青岛天气','雨','loop')")
  const job = { voice: true, id: next, voiceParent: q, interrupted: true }
  assert.match(JSON.stringify(dialogue(s, job, {})), /模型不使用BP/)
  assert.match(workingContext(s, job), /被打断/)
  assert.doesNotMatch(memoryContext(s), /青岛/)
})
test('模型可选表单，预览型附件不会作为模型文本', async (t) => {
  const s = setup(t)
  createAccount(s.db, 'test', '0'.repeat(32) + ':' + '0'.repeat(128))
  const { scripted } = await import('../support/model.mjs')
  const { run } = scripted(t, ['show_form', { title: '信息', fields: [{ label: '称呼' }] }])
  const app = createAssistant(s, run)
  const send = (body) => app.send({ requestId: randomUUID(), ...body })
  try {
    send({ content: '画一个表单' })
    for (let i = 0; i < 100 && s.page().items.length < 2; i++) await new Promise((r) => setTimeout(r, 5))
    const ui = s.page().items.at(-1).surface[1].updateComponents.components
    assert.ok(ui.some((c) => c.component === 'TextField'))
    assert.ok(ui.some((c) => c.action?.event.name === 'form'))
    send({ content: '', file: { name: 'sample.pdf', data: Buffer.from('%PDF-1.7').toString('base64') } })
    assert.equal(s.page().items.at(-1).mime, 'application/pdf')
    assert.throws(() => send({ content: '', file: { name: 'invalid.xlsx', data: 'YQ==' } }))
  } finally {
    app.close()
  }
})
