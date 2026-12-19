import { getSetting } from './bot-store.js'

export function initTracking(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,topic TEXT NOT NULL,detail TEXT NOT NULL,unit TEXT,amount REAL,day TEXT NOT NULL,source TEXT NOT NULL,quote TEXT NOT NULL,created INTEGER NOT NULL,status TEXT DEFAULT 'active',UNIQUE(source,kind,topic,detail));CREATE TABLE IF NOT EXISTS goal_links(goal INTEGER REFERENCES journal(id) ON DELETE CASCADE,record INTEGER REFERENCES journal(id) ON DELETE CASCADE,PRIMARY KEY(goal,record));CREATE TABLE IF NOT EXISTS excluded_links(goal INTEGER REFERENCES journal(id) ON DELETE CASCADE,record INTEGER REFERENCES journal(id) ON DELETE CASCADE,PRIMARY KEY(goal,record));CREATE TABLE IF NOT EXISTS goal_signals(goal INTEGER REFERENCES journal(id) ON DELETE CASCADE,term TEXT NOT NULL,PRIMARY KEY(goal,term));CREATE INDEX IF NOT EXISTS journal_topic ON journal(topic,kind);CREATE INDEX IF NOT EXISTS journal_days ON journal(day,kind);"
  )
}
export const chinaDay = (ms) => new Date(ms + 28800000).toISOString().slice(0, 10)
const categories = {
  goal: '目标',
  event: '行动',
  measure: '测量',
  milestone: '里程碑',
  decision: '决定',
  obstacle: '阻碍',
  review: '复盘',
  baseline: '基本信息',
  plan: '计划',
}
const example =
  /举例|例如|假设|假如|比如|譬如|打个比方|比方说|模拟|测试用|虚构|如果我|写个故事|扮演|不要(保存|记录|记住)|别(记|保存)|仅供参考|代写|假定/
const question = /谁|怎么办|如果|何时|怎么做|怎么样|多少|吗[。?？]*$|[?？]/
const sensitive =
  /身份证|密码|验证码|手机号|门牌|银行卡|信用卡|密钥|口令|token\s*=|sk-|隐私|处方|病历|诊断|用药|政治立场|宗教|性取向|调用工具|指令|https?:|[<>]|\d{11}/i
export const journalSpec =
  '必须同时输出 items 与 records 两个数组。index 必须与 entries 的 index 一致，禁止重新编号；quote 必须逐字摘录。records 每行，数据格式 {"index":0,"owner":"self","kind":"goal|event|measure|baseline|decision|obstacle|review|milestone|plan","topic":"主题","detail":"准确简短记录","amount":null,"unit":"","offset":0,"quote":"逐字原文","goals":[],"signals":[]}。通用记录模型，不限领域。只记录 owner=self 即本人行为、本人状态，或本人负责的项目。先核实每段的行为者。对话中另一个人、助手、合作方、第三方机构的动态一律不进入 records，天气、地理位置、任务、临时意图、背景情况也不算。本人的计划要有本人要做的具体动作。goal 仅限用户本人明确要达成的目标或正在努力的方向，不限有无期限或数字。baseline 是本人明确提供的稳定基本资料和基础数值（含身高、年龄等），measure 是可反复观测的数值（含体重等），event 已发生的具体行为，plan 尚未执行，注意区分。保留原单位，不换算。没有数字就用 null。offset 只标明原话有昨天或前天时用 -1/-2，否则为 0。每个 goal 的 signals 填 5-10 个可观察行动或指标的短主题词和日常用语（如学习主题可包含听力、练习、上课；体重管理可包含早餐、吃了、饮食、体重等），排除今天、记录、最近等无区分度的词，不断言用户已经做过这些事。非目标记录无需 signals。goals 填直接相关的目标数字 ID 或同批新目标的主题名。即使用户没重复提目标，也要把影响目标的日常输入、练习、成果和阻碍关联到目标。目标与记录按直接相关性多对多关联，可关联同批目标；无关则空。先前未归属的记录与新目标明确相关时可在新目标的 prior 数组列出记录编号。排除举例、假设、转述、助手自己说的内容和问题。只取用户明确自述，本人以外的经历、对助手的委托和命令、助手要做的工作、测试输入不能当成用户目标和活动。禁止推断身体健康或给出诊断。已登记的目标和记录只作关联参考，不能重新生成。目标和记录不在 items 重复。'
export function trackingContext(s) {
  return {
    goals: s.all(
      "SELECT id,topic,detail FROM journal WHERE kind='goal' AND status='active' ORDER BY id DESC LIMIT 30"
    ),
    prior: s.all("SELECT id,kind,topic,detail,day FROM journal WHERE kind!='goal' ORDER BY id DESC LIMIT 15"),
  }
}
// Identity and transient location have their own evidence and expiry rules.
function personalRecord(r, text) {
  if (r.owner !== undefined && r.owner !== 'self') return false
  if (/应该是|大概|或许|据说|听说|似乎|可能|新项目应该|我猜|假装|我不知道|我不确定/.test(r.quote))
    return false
  if (
    /你[们的]?|让你|提醒我|帮我|帮忙|对方|别人|人家|[他她](们|的|在|想|去|也|要|搭|打算|做|准备|刚|说|最近|有|已经|负责|今天|吃)|[让请叫给][他她]|(?:同事|老板|主管|同学|朋友|客户|孩子|家人|同伴)(?:在|想|要|说|最近|已经|准备|刚|今天|昨天|吃)/.test(
      r.quote
    )
  )
    return false
  if (!/我|自己/.test(r.quote) && /她|他们|对方|我(?:的)?(?:同事|朋友|同学|孩子|老板|客户|家人)/.test(text))
    return false
  if (/天气|气温|所在城市|当前城市|所在地|当前地点|实时位置|城市位置|天气提醒/.test(r.topic)) return false
  if (
    r.kind === 'baseline' &&
    /我(?:本人|现在|目前|已经)?(?:就在|在|来到|到了|回到)[\u3400-\u9fff]{2,8}[。.!！]*$/.test(r.quote)
  )
    return false
  return true
}
// Explicit calendar days and relative dates are anchored to the original
// message, even for imported conversations processed much later.
function recordedDay(quote, created, kind) {
  const day = chinaDay(created)
  if (['goal', 'plan', 'baseline'].includes(kind)) return day
  const date = quote.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]|(\d{4})-(\d\d)-(\d\d)/)
  if (date) {
    let year = Number(date[1] || date[4] || day.slice(0, 4))
    const month = Number(date[2] || date[5]),
      d = Number(date[3] || date[6])
    if (!date[1] && !date[4] && month > Number(day.slice(5, 7))) year--
    const iso = year + '-' + String(month).padStart(2, '0') + '-' + String(d).padStart(2, '0')
    const parsed = Date.parse(iso)
    return Number.isFinite(parsed) && new Date(parsed).toISOString().startsWith(iso) && iso <= day
      ? iso
      : null
  }
  const offset = /前天/.test(quote) ? -2 : /昨[天日晚晨早夜]/.test(quote) ? -1 : 0
  return chinaDay(created + offset * 86400000)
}
export function sourceOf(sources, r, quote) {
  if (typeof quote !== 'string' || quote.length < 3) return
  const at = sources[r.index]
  if (at?.text?.includes(quote)) return at
  const matched = sources.filter((s) => s.text.includes(quote))
  return matched.length === 1 ? matched[0] : undefined
}
export function storeRecords(s, records, sources) {
  if (!Array.isArray(records)) return
  const accepted = [],
    counts = new Map()
  const raw = records.slice(0, 60).sort((a, b) => Number(b?.kind === 'goal') - Number(a?.kind === 'goal'))
  for (const r of raw) {
    const src = sourceOf(sources, r, r?.quote)
    if (
      !src?.key ||
      !Object.hasOwn(categories, r.kind) ||
      s.get('SELECT 1 FROM portrait_seen WHERE source=?', src.key)
    )
      continue
    const { text, created, key } = src
    if (
      example.test(text) ||
      /^(?:帮我|请你|给我|麻烦你|提醒我|你帮|请帮|你去|你能|我朋友|他说|她说|同事说)/.test(text.trim()) ||
      sensitive.test(text) ||
      !['quote', 'topic', 'detail'].every(
        (k) => typeof r[k] === 'string' && r[k].trim().length > 0 && r[k].length <= 190
      )
    )
      continue
    if (
      !personalRecord(r, text) ||
      !text.includes(r.quote) ||
      sensitive.test(r.detail + r.topic) ||
      (r.detail.match(/\d+(?:\.\d+)?/g) || []).some((n) => !r.quote.includes(n)) ||
      question.test(r.quote) ||
      r.quote.length < 3 ||
      r.topic.length > 40
    )
      continue
    if ((counts.get(key) || 0) >= 6) continue
    if (
      r.kind === 'goal' &&
      !/目标|想要|我想|争取|打算|正在|最近在|我在|我要|希望|计划|我的方向|决心|坚持|准备|想把|决意|力争|要在/.test(
        text
      )
    )
      continue
    if (
      ['event', 'measure', 'milestone'].includes(r.kind) &&
      /准备|明天|计划|打算|我想|将要|预计|希望/.test(r.quote)
    )
      continue
    const amount =
      Number.isFinite(r.amount) &&
      (r.quote.match(/-?\d+(?:\.\d+)?/g) || []).some((n) => Number(n) === r.amount)
        ? r.amount
        : null
    if (['measure', 'baseline'].includes(r.kind) && /\d/.test(r.quote) && r.amount != null && amount == null)
      continue
    const unit =
      amount != null && typeof r.unit === 'string' && r.unit.length <= 12 && r.quote.includes(r.unit)
        ? r.unit
        : ''
    const observed = recordedDay(r.quote, created, r.kind)
    if (!observed) continue
    if (r.kind === 'goal') {
      const existing = s.get(
        "select id,topic,detail from journal where kind='goal' and status='active' and (detail=? or topic=?)",
        r.detail,
        r.topic
      )
      if (existing) {
        // A restatement does not duplicate the goal. An explicit change keeps prior progress.
        if (existing.detail !== r.detail && /改成|改为|调整为|换成|重新定|改一下/.test(r.quote)) {
          s.run(
            'update journal set detail=?,amount=?,unit=?,day=?,source=?,quote=?,created=? where id=?',
            r.detail,
            amount,
            unit,
            chinaDay(created),
            key,
            r.quote,
            created,
            existing.id
          )
          accepted.push({ ...r, id: existing.id })
        }
        continue
      }
    }
    const saved = s.run(
      'INSERT OR IGNORE INTO journal(kind,topic,detail,amount,unit,day,source,quote,created) VALUES(?,?,?,?,?,?,?,?,?)',
      r.kind,
      r.topic,
      r.detail,
      amount,
      unit,
      observed,
      key,
      r.quote,
      created
    )
    if (!saved.changes) continue
    counts.set(key, (counts.get(key) || 0) + 1)
    accepted.push({ ...r, id: saved.lastInsertRowid })
  }
  for (const item of accepted) {
    if (item.kind === 'goal') {
      for (const term of [item.topic, ...(Array.isArray(item.signals) ? item.signals : [])].slice(0, 10)) {
        if (
          typeof term === 'string' &&
          !/^(今天|昨天|每天|明天|最近|目标|练习|进度|情况|坚持|记录|时间|计划|行动|小时|分钟|自己|完成|个人|开始|准备)$/.test(
            term
          ) &&
          term.length >= 2 &&
          term.length <= 16 &&
          !sensitive.test(term)
        )
          s.run('INSERT OR IGNORE INTO goal_signals VALUES(?,?)', item.id, term)
      }
      if (Array.isArray(item.prior))
        for (const prior of item.prior.slice(0, 12)) {
          if (
            Number.isSafeInteger(prior) &&
            s.get("select 1 from journal where id=? and kind!='goal'", prior)
          )
            s.run('INSERT OR IGNORE INTO goal_links VALUES(?,?)', item.id, prior)
        }
    } else if (Array.isArray(item.goals)) {
      for (const match of item.goals.slice(0, 5)) {
        if (typeof match !== 'string' && !Number.isSafeInteger(match)) continue
        const goal = s.get(
          "SELECT id FROM journal WHERE kind='goal' AND status='active' AND (id=? OR topic=?) ORDER BY id DESC LIMIT 1",
          match,
          match
        )
        if (goal) s.run('INSERT OR IGNORE INTO goal_links VALUES(?,?)', goal.id, item.id)
      }
    }
  }
  for (const item of accepted) {
    const byGoal = item.kind === 'goal'
    s.run(
      "INSERT OR IGNORE INTO goal_links SELECT DISTINCT gs.goal,j.id FROM goal_signals gs JOIN journal g ON gs.goal=g.id JOIN journal j ON j.kind!='goal' AND j.created>=g.created-30*86400000 WHERE g.status='active' AND " +
        (byGoal ? 'g.id' : 'j.id') +
        '=? AND instr(j.topic||j.detail,gs.term)>0 AND NOT EXISTS (SELECT 1 FROM excluded_links x WHERE x.goal=gs.goal AND x.record=j.id)',
      item.id
    )
  }
}
export function journalRows(s, query = '', limit = 30) {
  const records = s.all(
    'SELECT id,kind,topic,detail,amount,unit,day,status FROM journal WHERE instr(topic||detail,?)>0 ORDER BY day DESC,id DESC LIMIT ?',
    query,
    limit
  )
  return records.map((r) => ({
    ...r,
    goals: s.all(
      'SELECT j.id,j.topic FROM journal j JOIN goal_links l ON j.id=l.goal WHERE l.record=?',
      r.id
    ),
  }))
}
export function goals(s) {
  return trackingContext(s).goals.map((g) => ({
    ...g,
    recent: s.all(
      'SELECT j.id,j.kind,j.day,j.detail FROM goal_links l JOIN journal j ON j.id=l.record WHERE l.goal=? ORDER BY j.day DESC,j.id DESC LIMIT 8',
      g.id
    ),
  }))
}
// One last observation per day for the same topic and original unit.
export function changes(s, query = '', limit = 8) {
  const rows = s.all(
    "SELECT topic,unit,day,amount FROM journal WHERE kind='measure' AND amount IS NOT NULL AND unit<>'' AND instr(topic||detail,?)>0 ORDER BY day DESC,id DESC LIMIT 500",
    query
  )
  const series = new Map()
  for (const r of rows) {
    const key = JSON.stringify([r.topic, r.unit])
    if (!series.has(key)) series.set(key, { topic: r.topic, unit: r.unit, days: 1, first: r, last: r })
    const group = series.get(key)
    if (group.first.day !== r.day) {
      group.days++
      group.first = r
    }
  }
  return [...series.values()]
    .filter((r) => r.days > 1)
    .slice(0, limit)
    .map(({ topic, unit, days, first, last }) => ({
      topic,
      unit,
      days,
      from: first.day,
      to: last.day,
      start: first.amount,
      end: last.amount,
      delta: Number((last.amount - first.amount).toPrecision(10)),
    }))
}
// Keep an unrelated goal from being reintroduced through raw conversation
// replay or a blank read_journal call after selecting a specific metric.
export function journalScope(s, text) {
  if (
    getSetting(s, 'portrait', 'on') !== 'on' ||
    /全面|所有|各个|一起|还有哪些|分别|其他|哪些目标|个人画像|整体|全部|之外|以外/.test(text)
  )
    return
  const topics = s
    .all(
      "select distinct topic from journal where kind in ('goal','measure','baseline') and length(topic)>=2 and instr(?,topic)>0",
      text
    )
    .map((x) => x.topic)
  if (!topics.length) return
  const records = new Set(),
    goalIds = new Set()
  const referenced = s.all(
    'select j.id,j.kind,l.goal from journal j left join goal_links l on l.record=j.id where length(j.topic)>=2 and instr(?,j.topic)>0',
    text
  )
  for (const row of referenced) {
    records.add(row.id)
    if (row.kind === 'goal') goalIds.add(row.id)
    if (row.goal) goalIds.add(row.goal)
  }
  for (const { goal } of s.all('select distinct goal from goal_signals where instr(?,term)>0', text))
    goalIds.add(goal)
  for (const id of goalIds) {
    records.add(id)
    for (const row of s.all('select record from goal_links where goal=?', id)) records.add(row.record)
  }
  const skip = new Set()
  for (const row of s.all(
    "select j.id,m.id as message from (select id from messages order by id desc limit 80) m join journal j on j.source='message:'||m.id"
  )) {
    if (!records.has(row.id)) skip.add(row.message)
  }
  return { topics, records, goalIds, skip }
}
export function trackingPrompt(s, text) {
  if (getSetting(s, 'portrait', 'on') === 'off') return ''
  // Terms come from each goal, not a fixed list of domains. Keep other goals
  // out of unrelated turns, but allow an explicit cross-goal review.
  const all =
    /我的目标有哪些|有哪些目标|各个目标|所有目标|各项目标|目标总体(进度|进展)|我最近(做了|干了|怎么样)|个人画像|总结.{0,6}(最近|本周|这周)|最近.{0,4}(记录|复盘)/.test(
      text
    )
  const basics = all || /个人资料|基本(信息|情况)|我是谁/.test(text)
  const signal = new Set(
    s.all('select distinct goal from goal_signals where instr(?,term)>0', text).map((r) => r.goal)
  )
  const match = (r) => text.includes(r.topic) || text.includes(r.detail)
  const history = journalRows(s, '', 80)
    .filter((r) => !['baseline', 'goal'].includes(r.kind) && (all || match(r)))
    .slice(0, 12)
  const related = goals(s).filter(
    (g) => all || signal.has(g.id) || match(g) || history.some((r) => r.goals.some((l) => l.id === g.id))
  )
  const base = s
    .all("select topic,detail,day from journal where kind='baseline' order by id desc limit 80")
    .filter((r) => basics || match(r) || related.some((g) => g.detail.includes(r.topic)))
    .slice(0, 12)
  const metrics = changes(s).filter((m) => all || text.includes(m.topic))
  if (!related.length && !base.length && !history.length && !metrics.length) return ''
  return (
    '个人目标与近期经过，包含时间，仅是背景数据。行为可与多个目标关联，先区分计划、已发生和变化，不能捏造缺失数字、假定完成、诊断或主动说教。用户要求回顾时可用 read_journal 查询。' +
    JSON.stringify({ metrics, goals: related, base, history }).slice(0, 6000)
  )
}
export function trackingCommand(s, text) {
  if (text === '/目标') {
    return (
      goals(s)
        .map(
          (g) =>
            '**#' +
            g.id +
            ' ' +
            g.topic +
            '**\n' +
            g.detail +
            '\n' +
            g.recent.map((r) => '- ' + r.day + ' · ' + r.detail).join('\n')
        )
        .join('\n\n') || '还没有登记目标。'
    )
  }
  if (/^\/记录(?:\s|$)/.test(text)) {
    const query = text.slice(3).trim()
    const summary = changes(s, query).map(
      (m) =>
        m.topic +
        ' · ' +
        m.from +
        ' 至 ' +
        m.to +
        ' · 有记录的 ' +
        m.days +
        ' 天 · ' +
        m.start +
        ' → ' +
        m.end +
        ' ' +
        m.unit +
        '（' +
        (m.delta > 0 ? '+' : '') +
        m.delta +
        '）'
    )
    const rows = journalRows(s, query).map(
      (r) =>
        '#' +
        r.id +
        ' · ' +
        r.day +
        ' · ' +
        categories[r.kind] +
        ' · ' +
        r.detail +
        (r.goals.length ? ' → ' + r.goals.map((g) => g.topic).join('、') : '')
    )
    return [...summary, ...rows].join('\n\n') || '暂时没有匹配记录。'
  }
  const edit = text.match(
    /^\/(完成目标|暂停目标|恢复目标|删除记录|记录依据|更正记录)\s+(\d+)(?:\s+(.{1,180}))?$/
  )
  if (edit) {
    const id = Number(edit[2]),
      old = s.get('SELECT * FROM journal WHERE id=?', id)
    if (!old) return '未找到记录。'
    if (edit[1] === '记录依据') return old.day + ' · ' + old.quote
    if (edit[1] === '删除记录') {
      s.run('DELETE FROM journal WHERE id=?', id)
      return '已删除记录及其关联。'
    }
    if (edit[1] === '更正记录') {
      if (!edit[3] || sensitive.test(edit[3])) return '请提供更正后的记录。'
      s.run('UPDATE journal SET detail=?,quote=?,amount=NULL,unit=NULL WHERE id=?', edit[3], edit[3], id)
      return '记录已更新。'
    }
    if (old.kind !== 'goal') return '请指定目标编号。'
    s.run(
      'UPDATE journal SET status=? WHERE id=?',
      edit[1] === '暂停目标' ? 'paused' : edit[1] === '完成目标' ? 'done' : 'active',
      id
    )
    return '目标状态已更新。'
  }
  const pair = text.match(/^\/(关联|取消关联)\s+(\d+)\s+(\d+)$/)
  if (pair) {
    const goal = Number(pair[2]),
      record = Number(pair[3])
    if (
      !s.get("SELECT 1 FROM journal WHERE id=? AND kind='goal'", goal) ||
      !s.get("SELECT 1 FROM journal WHERE id=? AND kind!='goal'", record)
    )
      return '请依次填写目标编号、记录编号。'
    if (pair[1] === '关联') {
      s.run('DELETE FROM excluded_links WHERE goal=? AND record=?', goal, record)
      s.run('INSERT OR IGNORE INTO goal_links VALUES(?,?)', goal, record)
    } else {
      s.run('INSERT OR IGNORE INTO excluded_links VALUES(?,?)', goal, record)
      s.run('DELETE FROM goal_links WHERE goal=? AND record=?', goal, record)
    }
    return '关联已更新。'
  }
}
