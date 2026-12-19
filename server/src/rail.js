// Public, read-only 12306 queries. No account, order, personal transcript or
// credentials. The anonymous page session stays local to this one request.
const root = 'https://kyfw.12306.cn/otn/'
const page = root + 'leftTicket/init'
const local = (ms) => new Date(ms + 28800000).toISOString()
const day = 86400000
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const hours = /^(?:[01]\d|2[0-3]):[0-5]\d$/
let index
export function stationIndex(data) {
  const names = new Map(),
    codes = new Map()
  for (const part of data.split('@').slice(1)) {
    const [, name, code, , , , , city] = part.split('|')
    if (!/^[A-Z]{3}$/.test(code) || !/^[\p{Script=Han}A-Za-z]{2,12}$/u.test(name)) continue
    const node = { name, code, city: city || name }
    names.set(name, node)
    codes.set(code, node)
  }
  return { names, codes }
}
async function getRoster(signal) {
  if (index && Date.now() - index.at < 6 * 3600000) return index.data
  const res = await fetch(root + 'resources/js/framework/station_name.js', { signal, redirect: 'error' })
  if (!res.ok) throw Error('station list unavailable')
  const data = stationIndex(await res.text())
  if (data.codes.size < 1000) throw Error('station list incomplete')
  index = { at: Date.now(), data }
  return data
}
export async function query12306({ from, to, date }, signal, request = fetch) {
  const init = await request(page, { signal, redirect: 'error' })
  if (!init.ok) throw Error('page unavailable')
  const path = (await init.text()).match(/CLeftTicketUrl\s*=\s*['"](leftTicket\/query[A-Za-z]?)['"]/)?.[1]
  if (!path) throw Error('query unavailable')
  const cookie = init.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ')
  const ps = new URLSearchParams({
    'leftTicketDTO.train_date': date,
    'leftTicketDTO.from_station': from.code,
    'leftTicketDTO.to_station': to.code,
    purpose_codes: 'ADULT',
  })
  const response = await request(root + path + '?' + ps, {
    signal,
    redirect: 'error',
    headers: { Cookie: cookie, Referer: page, Accept: 'application/json' },
  })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
    throw Error('schedule unavailable')
  const obj = await response.json()
  if (obj.status !== true || !Array.isArray(obj.data?.result)) throw Error('no verified response')
  return obj.data.result
}

export function dateFor(text, now) {
  const today = local(now).slice(0, 10)
  const add = (n) => local(now + n * day).slice(0, 10)
  const date = text.match(/(?:(\d{4})[-年])?(\d{1,2})[-月/](\d{1,2})(?:日|号)?/)
  if (date) {
    const d = [date[1] || today.slice(0, 4), date[2].padStart(2, '0'), date[3].padStart(2, '0')].join('-')
    return Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d) ? d : null
  }
  const week = text.match(/(下|本|这)?(?:周|星期|礼拜)([一二三四五六日天])/)
  if (week) {
    const n = (new Date(today).getUTCDay() + 6) % 7
    let diff = '一二三四五六日'.indexOf(week[2].replace('天', '日')) - n
    if (week[1] === '下' || (!week[1] && diff < 0)) diff += 7
    return add(diff)
  }
  const monthDay = text.match(/(?:^|[^\d])(\d{1,2})(号|日)/)
  if (monthDay) {
    const target = monthDay[1].padStart(2, '0')
    return Array.from({ length: 15 }, (_, i) => add(i)).find((v) => v.endsWith('-' + target)) || null
  }
  if (/大后天/.test(text)) return add(3)
  if (/后天/.test(text)) return add(2)
  if (/明天|明[早晚日晨]/.test(text)) return add(1)
  if (
    /昨天|前天|周末|[一二三四五六七八九十\d]+[号日]|下周|下个月|下月|[一二三四五六七八九十\d]+天后/.test(
      text
    )
  )
    return null
  if (/今天|现在|今[早晚日晨]|最近一班/.test(text)) return today
  return undefined
}
function range(text) {
  const segment = /下午/.test(text)
    ? [12, 18]
    : /早上|上午|明早|清晨/.test(text)
    ? [0, 12]
    : /晚上|今晚|明晚|傍晚/.test(text)
    ? [18, 24]
    : /中午/.test(text)
    ? [11, 14]
    : [0, 24]
  const fix = text.replace(/([一二两三四五六七八九十]{1,3})点/g, (_, s) => {
    const digit = (k) => '零一二三四五六七八九'.indexOf(k.replace('两', '二'))
    return (
      (s.includes('十')
        ? (digit(s.split('十')[0]) || 1) * 10 + Math.max(0, digit(s.split('十')[1]))
        : digit(s)) + '点'
    )
  })
  const at = fix.match(/(\d{1,2})(?:点|:|：)(半|\d{1,2})?(?:分)?((?:以|之)?[前后])?/)
  if (!at) return segment.map((n) => n * 60)
  let h = Number(at[1])
  if (segment[0] >= 11 && h < 12) h += 12
  const m = at[2] === '半' ? 30 : Number(at[2] || 0)
  if (h > 23 || m > 59) return [0, 0]
  const t = h * 60 + m
  return at[3]?.endsWith('前') ? [0, t] : [t, at[3]?.endsWith('后') ? 1440 : Math.min(t + 60, 1440)]
}

const seats = [
  [30, '二等'],
  [31, '一等'],
  [32, '商务'],
  [29, '硬座'],
  [28, '硬卧'],
  [23, '软卧'],
  [26, '无座'],
]
export function readRows(rows, roster, q, now, text) {
  const same = q.date === local(now).slice(0, 10)
  const [start, end] = range(q.period || text)
  const gate = Math.max(start, same ? mins(local(now).slice(11, 16)) + 1 : 0)
  const matches = (a, need) =>
    a && (need.exact ? a.code === need.code : a.city === need.city || a.name === need.name)
  const kind = q.kind || text.match(/高铁|动车|城际|普速/)?.[0] || ''
  const types = { 高铁: /^[GCD]/, 城际: /^C/, 动车: /^[DG]/, 普速: /^[^GCD]/ }[kind]
  const train = text.match(/\b([GCDZTK]\d{1,5})次?/i)?.[1]?.toUpperCase()
  const result = []
  let parsed = 0
  for (const line of rows) {
    const a = String(line).split('|')
    const f = roster.codes.get(a[6]),
      t = roster.codes.get(a[7])
    if (
      !f ||
      !t ||
      !hours.test(a[8]) ||
      !hours.test(a[9]) ||
      !/^\d{2,3}:[0-5]\d$/.test(a[10]) ||
      !/^[A-Z]?\d{1,6}$/.test(a[3]) ||
      a.length < 33
    )
      continue
    const dep = mins(a[8]),
      duration = Number(a[10].split(':')[0]) * 60 + Number(a[10].slice(-2))
    if ((dep + duration) % 1440 !== mins(a[9]) || !duration) continue
    parsed++
    if (
      !matches(f, q.from) ||
      !matches(t, q.to) ||
      dep < gate ||
      dep >= end ||
      (types && !types.test(a[3])) ||
      (train && a[3] !== train)
    )
      continue
    const inventory = seats
      .filter(([i]) => a[i] === '有' || /^[1-9]\d{0,3}$/.test(a[i]))
      .map(([i, k]) => k + (a[i] === '有' ? '有票' : '余' + a[i] + '张'))
    const available = a[11] === 'Y' && inventory.length > 0
    if ((q.availableOnly || /只看有票|只要有票/.test(text)) && !available) continue
    const status = available
      ? inventory.slice(0, 2).join(' · ')
      : a[11] !== 'Y'
      ? '暂不可售'
      : '未见可售席位'
    const plus = Math.floor((dep + duration) / 1440)
    const length =
      (duration >= 60 ? Math.floor(duration / 60) + '小时' : '') +
      (duration % 60 ? (duration % 60) + '分' : '')
    result.push({
      name: a[3],
      time: a[8],
      arrival: a[9],
      from: f.name,
      to: t.name,
      days: plus,
      duration: length,
      available,
      status,
      note:
        f.name +
        ' → ' +
        t.name +
        ' ' +
        a[9] +
        (plus ? '（+' + plus + '天）' : '') +
        '到，' +
        length +
        '，' +
        status,
      minutes: duration,
    })
  }
  if (rows.length && !parsed) throw Error('unreadable timetable')
  const late = /最晚|最迟|末班/.test(text)
  return result.sort((a, b) =>
    /最快|快吗/.test(text)
      ? a.minutes - b.minutes || mins(a.time) - mins(b.time)
      : (late ? -1 : 1) * (mins(a.time) - mins(b.time))
  )
}

/** Consume model-supplied parameters, never the user's transcript or conversation. */
export async function queryTrains(params, signal, options = {}) {
  const limit = AbortSignal.any([signal, AbortSignal.timeout(11500)])
  const now = options.now ?? Date.now()
  const date = dateFor(params.date, now)
  if (!date || date < local(now).slice(0, 10) || date > local(now + 14 * day).slice(0, 10))
    throw Error('需要未来两周内的有效乘车日期')
  const roster = options.roster || (await getRoster(limit))
  function station(label) {
    const name = label.trim().replace(/站$/, '')
    const node = roster.names.get(name)
    if (!node) throw Error('没有匹配的车站，请核实城市或站名')
    return { ...node, exact: label.endsWith('站') || node.city !== name }
  }
  const from = station(params.from),
    to = station(params.to)
  if (from.code === to.code) throw Error('起终站重复')
  const query = {
    from,
    to,
    date,
    kind: params.kind,
    period: params.period,
    availableOnly: params.availableOnly,
  }
  const raw = await (options.query || query12306)(query, limit)
  limit.throwIfAborted()
  const checked = options.now ?? Date.now()
  if (local(checked).slice(0, 10) > date) throw Error('日期已过')
  const visible = readRows(
    raw,
    roster,
    query,
    checked,
    [params.order, params.number].filter(Boolean).join(' ')
  )
  return {
    type: 'list',
    layout: 'departures',
    title: from.name + ' → ' + to.name + ' · ' + date,
    checkedAt: local(checked).slice(0, 16).replace('T', ' '),
    rideDate: date,
    total: visible.length,
    items: visible.slice(0, 10),
    text: '12306 · 余票随时变化，未核实票价',
  }
}
