// Files persist independently of tasks and of the 50-message chat window.
// Return metadata only. The authenticated /file endpoint supplies original bytes.
const columns =
  "f.rowid AS id,'bot' AS role,'' AS content,f.id AS fileId,f.name,f.mime,length(f.data) AS size,coalesce((SELECT min(created) FROM messages WHERE fileId=f.id),0) AS created"
export function filePage(store, before = Number.MAX_SAFE_INTEGER, query = '') {
  const rows = store.all(
    'SELECT ' +
      columns +
      ' FROM files f WHERE f.rowid<? AND instr(lower(f.name),lower(?))>0 ORDER BY f.rowid DESC LIMIT 31',
    before,
    query
  )
  return { items: rows.slice(0, 30), more: rows.length > 30 }
}
// Recover a link for a historical reference only if the original filename
// identifies a single existing file already delivered before that message.
export function historicalLinks(store, items) {
  const candidates = items.filter(
    (m) => m.role === 'bot' && !m.fileId && /\.(?:pptx|xlsx|docx|pdf|md|txt|csv)\b/i.test(m.content)
  )
  if (!candidates.length) return
  const files = store.all(
    "SELECT f.id AS fileId,f.name,f.mime,length(f.data) AS size,min(m.id) AS firstId FROM files f JOIN messages m ON m.fileId=f.id AND m.role='bot' GROUP BY f.rowid"
  )
  for (const m of candidates) {
    const matches = files.filter((f) => f.firstId < m.id && m.content.includes(f.name))
    if (matches.length !== 1) continue
    const { fileId, name, mime, size } = matches[0]
    if (!items.some((x) => x.replyTo === m.replyTo && x.fileId === fileId))
      Object.assign(m, { fileId, name, mime, size })
  }
}
