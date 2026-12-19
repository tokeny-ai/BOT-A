import { subjectScore } from '../src/photo-search.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'
import { putSetting } from '../src/bot-store.js'
import { botTools } from '../src/bot-tools.js'
import { cleanReply } from '../src/dialogue.js'
import { canvasContext } from '../src/canvas.js'
import { dateFor, stationIndex, readRows, query12306, queryTrains } from '../src/rail.js'

const roster = stationIndex(
  '@bj|北京|BJP|||||北京|@bjn|北京南|VNP|||||北京|@tj|天津|TJP|||||天津|@tjn|天津南|TIP|||||天津|@sh|上海|SHH|||||上海|'
)
const now = Date.parse('2026-12-19T16:44:00+08:00')
const signal = new AbortController().signal
const route = { from: roster.names.get('北京'), to: roster.names.get('天津'), date: '2026-12-19' }
function train(name, departure, arrival, to = 'TJP', count = '有', duration = '00:30') {
  const row = Array(40).fill('')
  Object.assign(row, {
    0: 'private-field',
    3: name,
    6: 'VNP',
    7: to,
    8: departure,
    9: arrival,
    10: duration,
    11: 'Y',
    12: 'do-not-copy',
    30: count,
  })
  return row.join('|')
}
const services = [
  train('C1', '11:37', '12:07'),
  train('G2', '17:08', '17:38', 'TIP', '无'),
  train('C3', '17:12', '17:42', 'TJP', '2'),
  train('C4', '23:50', '00:20'),
]
function fixture(t) {
  const db = openStore(':memory:')
  t.after(() => db.db.close())
  const job = { id: db.message('user', '请看这份行程', null, 'running') }
  const bot = botTools({
    store: db,
    job,
    signal,
    onChange() {},
    services: { rail: { roster, now, query: async () => services } },
  })
  t.after(() => bot.close())
  const invoke = async (name, a) =>
    (await bot.tools.find((t) => t.name === name).execute('id', a)).content[0].text
  return { db, job, invoke }
}

test('实时车次按本地出发日、车站、时间和席位过滤，次日到达单独标注', () => {
  const rows = readRows(services, roster, route, now, '查火车列表')
  assert.deepEqual(
    rows.map((r) => r.name),
    ['G2', 'C3', 'C4']
  )
  assert.equal(rows[0].available, false)
  assert.equal(rows[1].status, '二等余2张')
  assert.equal(rows[2].days, 1)
  assert.deepEqual(
    readRows(services, roster, { ...route, to: { ...route.to, exact: true } }, now, '').map((v) => v.name),
    ['C3', 'C4']
  )
  assert.deepEqual(
    readRows(services, roster, route, now, '今晚只看有票').map((v) => v.name),
    ['C4']
  )
  assert.deepEqual(
    readRows(services, roster, route, now, '下午五点').map((v) => v.name),
    ['G2', 'C3']
  )
  assert.doesNotMatch(JSON.stringify(rows), /private-field|do-not-copy/)
  assert.throws(() => readRows(['bad'], roster, route, now, ''))
  assert.throws(() => readRows([train('G11', '17:30', '17:10')], roster, route, now, ''))
  assert.equal(dateFor('明天', now), '2026-12-20')
  assert.equal(dateFor('下周一', now), '2026-12-21')
  assert.equal(dateFor('2027-02-31', now), null)
  assert.equal(dateFor('今天', Date.parse('2026-12-19T16:01:00Z')), '2026-12-20')
})
test('12306 只收公开站码和日期，非 JSON 或未确认的查询不展示', async () => {
  const calls = []
  const request = async (url, opt) => {
    calls.push({ url, opt })
    if (calls.length === 1)
      return new Response("var CLeftTicketUrl = 'leftTicket/queryG';", {
        headers: { 'Set-Cookie': 'session=temp; Path=/' },
      })
    return Response.json({ status: true, data: { result: services } })
  }
  assert.deepEqual(await query12306(route, signal, request), services)
  assert.equal(calls.length, 2)
  assert.equal(new URL(calls[1].url).hostname, 'kyfw.12306.cn')
  assert.deepEqual([...new URL(calls[1].url).searchParams.values()], ['2026-12-19', 'BJP', 'TJP', 'ADULT'])
  assert.equal(calls[1].opt.headers.Cookie, 'session=temp')
  await assert.rejects(() =>
    query12306(route, signal, async () => new Response("var CLeftTicketUrl='https://invalid.example';"))
  )
})
test('查询只返回数据，模型明确选择后才展示带验证时间的车次表', async (t) => {
  const { db, invoke } = fixture(t)
  const { ref, data } = JSON.parse(
    await invoke('query_trains', { from: '北京南站', to: '天津', date: '2026-12-19' })
  )
  assert.equal(data.items[1].name, 'C3')
  assert.equal(db.page().items.length, 1)
  await assert.rejects(invoke('show_result', { ref: 'missing', lead: '过期' }))
  await invoke('show_result', { ref, lead: '核实过的结果', choices: ['只看有票', '明天呢'] })
  const msg = db.page().items.at(-1)
  assert.equal(msg.canvas[0].layout, 'departures')
  assert.match(msg.canvas[0].checkedAt, /16:44/)
  assert.equal(msg.canvas[1].items[0].name, '只看有票')
  assert.match(canvasContext(JSON.stringify({ kind: 'canvas', blocks: msg.canvas })), /北京南/)
})
test('查票开关、无班次和故障均不返回旧车次', async (t) => {
  const { db, job } = fixture(t)
  putSetting(db, 'search', 'off')
  const tool = botTools({ store: db, job, signal, onChange() {} })
  assert.ok(!tool.tools.some((t) => t.name === 'query_trains'))
  const params = { from: '北京', to: '天津', date: '2026-12-19' }
  const lookup = (query) => queryTrains(params, signal, { roster, now, query })
  assert.equal((await lookup(async () => [])).total, 0)
  await assert.rejects(
    lookup(async () => {
      throw Error('offline')
    }),
    /offline/
  )
  await tool.close()
})
test('尊重模型给出的块顺序、布局和按钮，不自动拼接查车按钮', async (t) => {
  const { db, invoke } = fixture(t)
  await invoke('show_canvas', {
    lead: '分两天走',
    blocks: [
      { type: 'list', layout: 'grid', items: [{ name: '高铁' }] },
      { type: 'path', title: '第一天', layout: 'timeline', items: [{ name: '外滩', query: '上海外滩' }] },
      { type: 'path', title: '第二天', items: [{ name: '豫园' }] },
    ],
  })
  const b = db.page().items.at(-1).canvas
  assert.deepEqual(
    b.map((x) => x.layout),
    ['grid', 'timeline', undefined]
  )
  assert.equal(b[1].items[0].query, '上海外滩')
  assert.equal(cleanReply('沿江漫步。 口头提到过“傍晚去”。'), '沿江漫步。')
})
test('配图由模型选择并遵守照片开关', async (t) => {
  const { db, invoke } = fixture(t)
  putSetting(db, 'photos', 'off')
  await invoke('show_canvas', {
    lead: '本地小吃',
    blocks: [{ type: 'photos', items: [{ name: '生煎包' }] }],
  })
  assert.equal(db.page().items.at(-1).canvas[0].type, 'list')
})
test('精确站点、时段、车种和可售条件由工具参数提供', async () => {
  const ask = (opts) =>
    queryTrains({ from: '北京', to: '天津站', date: '2026-12-19', ...opts }, signal, {
      roster,
      now,
      query: async () => [...services, train('K40', '20:00', '20:30')],
    })
  assert.deepEqual(
    (await ask({ period: '今晚', kind: '高铁', availableOnly: true })).items.map((x) => x.name),
    ['C4']
  )
  assert.deepEqual(
    (await ask({ kind: '普速' })).items.map((x) => x.name),
    ['K40']
  )
  await assert.rejects(ask({ from: '北京大学' }), /站/)
  await assert.rejects(ask({ date: '2026-12-01' }), /日期/)
})
test('配图优先单一主题，不优先多个菜品的汇总页', () => {
  const term = '上海 生煎包 小吃'
  assert.ok(subjectScore(term, '生煎包的脆底') > subjectScore(term, '上海有小笼包、生煎包等特色小吃'))
})

test('没有代订购票工具', (t) => {
  const { db, job } = fixture(t)
  const names = botTools({ store: db, job, signal, onChange() {} }).tools.map((t) => t.name)
  assert.deepEqual(
    names.filter((n) => /train|book|pay/.test(n)),
    ['query_trains']
  )
})
