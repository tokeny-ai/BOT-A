import { screenContext, heardContext, illustrationGuide } from './canvas.js'
import { getSetting } from './bot-store.js'

const usage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
}

// Generate the capability summary from the same registered tools that Pi can
// actually call. Keep it independent of user phrasing, previous turns and notes.
export function capabilityContext(tools, voice = false) {
  const available = tools.map(({ name, description }) => name + ' — ' + description.split('。')[0])
  return [
    '本轮实际可调用的工具（每轮重新加载）',
    ...available,
    '判断能否完成请求时，以上述工具和本轮调用结果为准。历史回答中的能力承诺、拒绝、旧限制与失败原因都可能已过期。不要沿用过去的自我描述。',
    '先核对整套工具的能力。只在用户追问矛盾时简短纠正，不反复道歉。用户已明确委托且有匹配的工具时直接做。无关紧要的参数可以合理选择，确实缺少必要信息才问。仅询问能力时据实解释。',
    '工具可调用不代表本次已成功。外部服务失败时如实说明这一次的结果，不要推断为永久限制或编造原因。不要向用户复述工具名或文件编号。搜图、展示图表和创作全新图片是不同能力，不要混为一谈。',
    tools.some((t) => t.name === 'show_canvas') &&
      tools.some((t) => t.name === 'search_photos') &&
      illustrationGuide,
    voice &&
      '当前在语音通话中。用投递工具时，屏幕正文和语音 say 分开填，正文禁止附带口述稿。直接回复时只写一份自然回答。讲解和建议要让人只听声音也能理解，先说结论，再用具体例子解释依据或区别。简单应答自然简短。',
    tools.some((t) => t.name === 'show_canvas') &&
      '每轮都要设计屏幕上的回答。除了简单闲聊、追问和明确指定纯文字，优先通过工具投递。要让用户看懂形象、差别、路线或关系，直接用 show_canvas 图文混排、路径、对比或表格。可视化的公开事物给具体名称和 query。工具返回了可展示的 ref 时用 show_result 复用真实图表。口头只讲最有用的结论，不把声音当成唯一输出。',
    '只回应紧接着的这条用户消息。历史里已答过的问题不再作答。追问、指代、补充或修改需要接续前文时，沿用相关的对象和约束。单纯打招呼、确认你在不在或关心你的近况时，一句自然回应就够了，不续讲上一题，不汇报任务，不主动提及旧人旧事或地名，也不虚构自己的经历。',
  ]
    .filter(Boolean)
    .join('\n')
}

// Include only visible choice labels, never callback payloads, hidden values or URLs.
function choices(raw) {
  if (!raw) return ''
  const surface = JSON.parse(raw)
  const names =
    surface.blocks?.filter((x) => x.type === 'choices').flatMap((b) => b.items.map((i) => i.name)) || []
  if (Array.isArray(surface)) {
    const nodes = surface.flatMap((s) => s.updateComponents?.components || [])
    for (const button of nodes.filter((n) => n.component === 'Button' && n.action?.event?.name === 'draft')) {
      const text = nodes.find((n) => n.id === button.child)?.text
      if (text) names.push(text)
    }
  }
  return names.length ? '\n当时展示的选项 ' + JSON.stringify(names).slice(0, 700) : ''
}

// Use one ordered window across modalities. Omit slash commands, unaccepted
// drafts and orphan notifications. Never discard a turn based on its wording.
export function dialogue(store, job, model, skip) {
  if (job.background) return []
  const rows = store.all(
    `
    SELECT m.id,m.replyTo,m.role,m.state,m.content,m.surface,m.speech,m.created,f.name,f.id AS fileId
    FROM messages m LEFT JOIN files f ON m.fileId=f.id
    WHERE m.id<? AND m.role IN ('bot','user')
      AND (m.state IS NULL OR m.state IN ('done','desktop','draft'))
      AND (m.role='user' OR m.replyTo IS NOT NULL OR m.state='desktop')
      AND NOT (m.role='user' AND substr(m.content,1,1)='/')
      AND (?=1 OR (m.content NOT LIKE '本地联调 · %' AND NOT EXISTS
        (SELECT 1 FROM messages demo WHERE demo.replyTo=m.id AND demo.content LIKE '本地联调 · %')))
    ORDER BY m.id DESC LIMIT 64`,
    job.id,
    Number(model.id === 'fixture')
  )
  const turns = new Map()
  for (const row of rows) {
    const id = row.replyTo ?? row.id
    if (skip?.has(id)) continue
    if (!turns.has(id)) turns.set(id, [])
    turns.get(id).push(row)
  }
  const selected = []
  let budget = 24000
  for (const items of turns.values()) {
    if (!items.some((r) => r.role === 'user' || r.state === 'desktop')) continue
    if (budget < 300) break
    // Bound each group, keeping both the question and the answer.
    const allowance = Math.min(9000, budget)
    for (const row of items.reverse()) {
      const visible =
        row.content +
        screenContext(row.surface) +
        choices(row.surface) +
        (row.name ? '\n[原件 ' + JSON.stringify({ name: row.name, fileId: row.fileId }) + ']' : '')
      const max = Math.floor(allowance / items.length)
      const text =
        visible.length <= max
          ? visible
          : visible.slice(0, Math.floor(max * 0.7)) + '…' + visible.slice(-Math.floor(max * 0.3))
      budget -= text.length
      selected.push({
        id: row.id,
        value:
          row.role === 'user'
            ? { role: 'user', content: text, timestamp: row.created }
            : {
                role: 'assistant',
                heard: heardContext(row.surface, row.speech),
                content: [{ type: 'text', text }],
                timestamp: row.created,
                usage,
                api: model.api,
                provider: model.provider,
                model: model.id,
                stopReason: 'stop',
              },
      })
    }
  }
  return selected.sort((a, b) => a.id - b.id).map((i) => i.value)
}

// Optional model-authored working notes are separate from personal memory.
// A prior note is context, never permission to take an action.
export function workingContext(store, job) {
  if (job.background) return ''
  const notes = store.all(
    `SELECT w.topic,w.summary FROM working_notes w
    JOIN messages m ON m.id=w.turnId WHERE w.turnId<? AND m.state='done'
    ORDER BY w.turnId DESC LIMIT 4`,
    job.id
  )
  const work = store.all(`SELECT id AS taskId,title,state,revision,priorTask,artifactId,statusNote
    FROM tasks WHERE kind='work' ORDER BY updated DESC,id DESC LIMIT 8`)
  const files = store.all('SELECT id AS fileId,name FROM files ORDER BY rowid DESC LIMIT 6')
  const recent = store.all(
    `SELECT turnId,tool,outcome,resource FROM tool_events
    WHERE turnId<? AND tool NOT IN ('send_message','show_card','show_canvas','show_form','show_result','ask_options','ignore_audio')
    ORDER BY id DESC LIMIT 6`,
    job.id
  )
  const name = getSetting(store, 'description')
  return [
    name,
    job.suggestion && '有一份尚未采用的临时草稿，标题为 ' + JSON.stringify(job.suggestion.title),
    job.interrupted ? '上轮口播被打断，不能假设内容已听完。' : '',
    notes.length && '近期事项，最近在前，用户新要求优先 ' + JSON.stringify(notes),
    recent.length && '过去工具调用记录，仅供回顾，不能证明本轮已执行或结果仍有效 ' + JSON.stringify(recent),
    work.length && '后台委托快照，状态以工具最新查询为准 ' + JSON.stringify(work),
    files.length && '文件库最近原件，按编号取用 ' + JSON.stringify(files),
  ]
    .filter(Boolean)
    .join('\n')
}

export function saveNote(store, job, note) {
  if (job.background || !note?.topic?.trim() || !note.summary?.trim()) return
  store.run(
    'INSERT INTO working_notes(topic,summary,turnId) VALUES(?,?,?) ON CONFLICT(topic) DO UPDATE SET summary=excluded.summary,turnId=excluded.turnId',
    note.topic.trim(),
    note.summary.trim(),
    job.id
  )
  store.run(
    'DELETE FROM working_notes WHERE turnId NOT IN (SELECT turnId FROM working_notes ORDER BY turnId DESC LIMIT 12)'
  )
}
