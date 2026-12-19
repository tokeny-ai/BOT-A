import { spokenText } from './dialogue.js'
import { obj, str, opt, arr, oneOf } from '@earendil-works/pi-schema'

export const speechLimit = 160
export const spokenReply = opt(
  str({
    minLength: 1,
    maxLength: speechLimit,
    description: '自然口述，听众只听声音也能得到完整答案。复杂问题给结论、具体例子和理由，不照读正文。',
  })
)
const field = (maxLength) => str({ minLength: 1, maxLength })
const strings = (n, width) => arr(field(width), { maxItems: n })
const item = obj({
  name: field(54),
  note: opt(field(220)),
  time: opt(field(30)),
  value: opt(field(48)),
  query: opt(
    str({
      minLength: 2,
      maxLength: 36,
      description:
        '给这个条目配实景图的公开检索词，具体主体加视觉特征。只填中英文、数字、空格、间隔号或短横线。',
    })
  ),
  place: opt(field(40)),
})
export const noteSchema = opt(obj({ topic: field(50), summary: field(500) }))
export const canvasParameters = obj({
  lead: field(220),
  note: noteSchema,
  say: spokenReply,
  focus: opt(field(54)),
  blocks: arr(
    obj({
      type: oneOf(['photos', 'list', 'path', 'stats', 'bars', 'table', 'text', 'choices']),
      title: opt(field(46)),
      layout: opt(oneOf(['timeline', 'tiles', 'gallery', 'grid'])),
      mood: opt(oneOf(['sea', 'forest', 'sun', 'dusk', 'iris', 'rose'])),
      unit: opt(field(16)),
      text: opt(field(1200)),
      items: opt(arr(item, { maxItems: 8 })),
      headers: opt(strings(5, 26)),
      rows: opt(arr(strings(5, 100), { maxItems: 10 })),
    }),
    { minItems: 1, maxItems: 6 }
  ),
})
export const canvasGuide =
  '用 show_canvas 可以让用户边看边听。你决定内容、顺序、布局和留白。lead 给出主旨，blocks 自由组合。list 可用 grid，path 可用 timeline，photos 可用 tiles 或 gallery，mood 是可选氛围色。items 各有 name 和可选 note、time、value。stats 必须有 value，bars 用非负数值字符串和 unit。table 用 headers 和 rows。text 用 text。choices 用 name 给出可直接发送的选项。place 和 query 只填公开地标或实体，不填私人信息。避免重复。'
export const illustrationGuide =
  '用户喜欢图文并茂。先考虑怎样让人看懂，再选择投递工具。对可视化的推荐、介绍或比较，例如挑选目的地、认识建筑、鉴别事物、了解风格，首选 show_canvas 交错呈现文字和真实图片。用户不必特意说要图片，文字提问和语音提问一样。可把一两个 photos 块插在相关 text 之间，或在 list、path 的具体条目上给 query。photos 配 tiles 是逐项图文，gallery 是大图。每项 name 写名称、note 写有用的细节或取舍、query 写能搜到该主体的简短公开词。例 {"type":"photos","layout":"tiles","items":[{"name":"花窗","note":"隔着镂空的窗格看，院子里的景色像一幅画。","query":"苏州园林 花窗"}]}。图文通常配两三处就够。客户端按 query 异步取图，不必先搜图或发送附件，不假装已看过图片。图文各有信息，图片未加载也能读懂。不为装饰配图，尊重纯文字要求。用户要照片文件本身时才用原图交付工具。'
const publicLabel = (s) =>
  typeof s === 'string' &&
  s.trim().length >= 2 &&
  s.length <= 40 &&
  !/地址|住址|小区|我家|公司|私宅|公寓|单元|家里|宿舍|我在|我住|手机号|身份证|[0-9]{6}|[0-9]+号|[<>{}@:/?]/.test(
    s
  )
export function makeCanvas(blocks, search = true) {
  const usable = []
  let illustrations = 0
  for (const b of blocks) {
    const block = { type: b.type, title: b.title?.trim() }
    if (['sea', 'forest', 'sun', 'dusk', 'iris', 'rose'].includes(b.mood)) block.mood = b.mood
    if (b.type === 'path' && b.layout === 'timeline') block.layout = 'timeline'
    if (b.type === 'list' && b.layout === 'grid') block.layout = 'grid'
    if (b.type === 'photos' && search && ['tiles', 'gallery'].includes(b.layout)) block.layout = b.layout
    if (b.type === 'table') {
      const width = b.headers?.length
      const rows = b.rows?.filter((row) => row.length === width)
      if (width >= 2 && rows?.length) usable.push({ ...block, headers: b.headers, rows })
    } else if (b.type === 'text') {
      if (b.text?.trim()) usable.push({ ...block, text: b.text.trim() })
    } else {
      const items = []
      for (const { name, note, time, value, query, place } of b.items || []) {
        if (!name?.trim()) continue
        if (b.type === 'stats' && !value?.trim()) continue
        if (b.type === 'bars' && !/^\d{1,12}(?:\.\d{1,6})?$/.test(value)) continue
        const line = { name: name.trim(), note: note?.trim(), time: time?.trim(), value: value?.trim() }
        if (publicLabel(place) && !['choices', 'bars', 'stats'].includes(b.type)) line.place = place.trim()
        // Only the model selects which items get photos. A plain list never initiates a search.
        const term = (query || (b.type === 'photos' ? name : ''))?.trim()
        if (
          search &&
          illustrations < 6 &&
          ['photos', 'list', 'path'].includes(b.type) &&
          publicLabel(term) &&
          /^[\p{L}\p{N} ·-]{2,36}$/u.test(term)
        ) {
          line.query = term
          illustrations++
        }
        items.push(line)
        if (b.type === 'photos' && items.length === 3) break
      }
      if (items.length)
        usable.push({
          ...block,
          type: b.type === 'photos' && (!search || items.some((i) => !i.query)) ? 'list' : b.type,
          unit: b.unit,
          items,
        })
    }
  }
  if (!usable.length) throw Error('画布缺少可展示的内容，请修正或用 send_message 直接回答')
  if (JSON.stringify(usable).length > 9000) throw Error('请精简画布')
  return { kind: 'canvas', blocks: usable }
}
export function readSurface(raw) {
  if (!raw) return {}
  const obj = JSON.parse(raw)
  if (obj.kind === 'work') return { workTitle: obj.title, ...(obj.url ? { photoSource: obj.url } : {}) }
  if (obj.kind === 'photo') return { photoSource: obj.url }
  if (obj.kind === 'canvas') return { canvas: obj.blocks, surface: obj.sources }
  return { surface: obj }
}

// Only visible facts cross from the renderer to history or narration.
// Buttons, URL targets, form inputs, search terms and wire keys stay out.
export function displayFacts(raw) {
  const { canvas, surface } = readSurface(raw)
  if (canvas?.length)
    return canvas
      .filter((b) => b.type !== 'choices')
      .map(({ items, type, title, unit, text, headers, rows }) => ({
        type,
        title,
        unit,
        text,
        headers,
        rows,
        items: items?.map(({ name, note, time, value }) => ({ name, note, time, value })),
      }))
  if (!Array.isArray(surface)) return []
  const nodes = surface.flatMap((v) => v?.updateComponents?.components || [])
  const children = new Set(nodes.filter((n) => n.component === 'Button').map((n) => n.child))
  const lines = nodes
    .filter((n) => n.component === 'Text' && !children.has(n.id) && typeof n.text === 'string')
    .map((n) => n.text)
  return lines.length ? [{ type: 'text', title: lines[0], text: lines.slice(1).join('\n') }] : []
}
export function plainFacts(blocks) {
  return blocks
    .map((b) =>
      [
        b.title,
        b.text,
        ...(b.items || []).map((i) =>
          [i.time, i.name, i.value && i.value + (b.unit || ''), i.note].filter(Boolean).join(' ')
        ),
        b.headers?.join(' / '),
        ...(b.rows || []).map((r) => r.join(' / ')),
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n')
}
export function heardContext(raw, speech) {
  const delivery = speech && JSON.parse(speech)
  const spoken = delivery?.sent ? delivery.say : raw && JSON.parse(raw).spoken
  if (!spoken) return
  return { say: spokenText(spoken), ...(delivery?.focus ? { focus: delivery.focus } : {}) }
}
export function screenContext(raw) {
  const shown = plainFacts(displayFacts(raw))
  return shown ? '\n' + shown.slice(0, 1800) : ''
}
export function canvasContext(raw, speech) {
  const heard = heardContext(raw, speech)
  return (
    (heard
      ? '\n口头提到过“' + heard.say + '”' + (heard.focus ? '，当时讲到' + heard.focus : '') + '。'
      : '') + screenContext(raw)
  )
}
export function forecastView(d, hourly, question = '') {
  const c = d.current
  const unit = '°C'
  const series = d.next.filter(
    (x) => Number.isFinite(x.probability) && x.probability >= 0 && x.probability <= 100
  )
  const ask = question.match(
    /(明天晚上|明天早上|明天下午|明天|明早|今晚|今天|傍晚|下午|晚上|早上|上午)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:点|时(?!间)|:00)/
  )
  const numeral = (s) => (s === '两' ? 2 : '零一二三四五六七八九十'.indexOf(s))
  let hour = ask
    ? /^\d+$/.test(ask[2])
      ? Number(ask[2])
      : ask[2].includes('十')
      ? 10 * (numeral(ask[2].split('十')[0]) || 1) + Math.max(0, numeral(ask[2].split('十')[1]))
      : numeral(ask[2])
    : null
  if (hour !== null && hour < 12 && /晚|下午|傍晚/.test(ask[1] || '')) hour += 12
  const period = question.match(/(?:未来|接下来|后面)(\d{1,2}|[一二两三四五六七八九十])个?小时/)
  const hours = period && (/^\d+$/.test(period[1]) ? Number(period[1]) : numeral(period[1]))
  const range = hours
    ? series.filter((v) => Date.parse(v.time + '+08:00') <= Date.parse(c.time + '+08:00') + hours * 3600000)
    : series
  const peak = ask
    ? range.find(
        (v) =>
          Number(v.time.slice(11, 13)) === hour &&
          (!ask[1] ||
            (/^明/.test(ask[1])
              ? v.time.slice(0, 10) !== c.time.slice(0, 10)
              : v.time.slice(0, 10) === c.time.slice(0, 10)))
      )
    : range.reduce((a, b) => (!a || a.probability < b.probability ? b : a), null)
  const name = (x) => (x.time.slice(0, 10) === c.time.slice(0, 10) ? '' : '明天 ') + x.time.slice(11, 16)
  const rain = {
    type: 'bars',
    title: d.city + ' · 逐小时降水概率',
    unit: '%',
    items: range.map((x) => ({ name: name(x), value: String(x.probability) })),
  }
  const now = {
    type: 'stats',
    title: d.city + ' · ' + c.time.slice(11, 16),
    items: [
      { name: '气温', value: c.temperature_2m + unit },
      { name: '体感', value: c.apparent_temperature + unit },
      { name: '风速', value: c.wind_speed_10m + ' km/h' },
    ],
  }
  const days = {
    type: 'table',
    title: '接下来三天',
    headers: ['日期', '气温', '降水量'],
    rows: d.daily.time.map((day, i) => [
      day.slice(5),
      d.daily.temperature_2m_min[i] + '–' + d.daily.temperature_2m_max[i] + '°',
      d.daily.precipitation_sum[i] + ' mm',
    ]),
  }
  const ui = { kind: 'canvas', blocks: hourly ? [rain] : [now, rain, days] }
  ui.blocks = ui.blocks.filter((b) => b.type !== 'bars' || b.items.length)
  if (!ui.blocks.length) ui.blocks.push({ type: 'text', text: '暂无逐小时降水数据。' })
  const code = c.weather_code
  ui.blocks[0].weather = [71, 73, 75, 77, 85, 86].includes(code)
    ? 'snow'
    : c.precipitation > 0 || (code >= 51 && code !== null)
    ? 'rain'
    : c.is_day === 0
    ? 'night'
    : code === 0 || code === 1
    ? 'sun'
    : 'cloud'
  const specific = !!(ask || period) && /降水|雨/.test(question)
  const lead = ask
    ? peak
      ? name(peak) + ' 的降水概率是 ' + peak.probability + '%。'
      : '当前预报没有覆盖所问时段。'
    : peak
    ? peak.probability === 0
      ? '预报时段内降水概率均为零。'
      : name(peak) + ' 降水概率最高，达到 ' + peak.probability + '%。'
    : '目前没有逐小时降水概率。'
  return { ui, lead, specific, peak: peak && name(peak) }
}
