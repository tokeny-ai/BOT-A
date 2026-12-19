import { historicalLinks } from './file-library.js'
import { readSurface } from './canvas.js'
import { upgradeBot } from './bot-store.js'
import { cleanReply, visibleRow } from './dialogue.js'
import { upgradePortrait, initializeProfile } from './portrait.js'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

export function publicMessage(row) {
  const { id, role, content, created, replyTo, fileId, name, mime, size } = row
  return { id, role, content, created, replyTo, fileId, name, mime, size, ...readSurface(row.surface) }
}
export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;')
  db.exec(
    [
      'CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT, content TEXT, created INTEGER, fileId TEXT, state TEXT)',
      'CREATE TABLE IF NOT EXISTS receipts (key TEXT PRIMARY KEY, messageId INTEGER)',
      'CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, name TEXT, mime TEXT, data BLOB)',
      'CREATE TABLE IF NOT EXISTS memory (id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT UNIQUE)',
      'CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT, due INTEGER, sent INTEGER DEFAULT 0)',
      'CREATE INDEX IF NOT EXISTS state_idx ON messages(state, id)',
      'CREATE INDEX IF NOT EXISTS due_idx ON reminders(sent, due)',
    ].join(';')
  )
  if (
    !db
      .prepare('PRAGMA table_info(messages)')
      .all()
      .some((column) => column.name === 'replyTo')
  ) {
    db.exec('ALTER TABLE messages ADD COLUMN replyTo INTEGER')
  }
  upgradeBot(db)
  upgradePortrait(db)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const get = (sql, ...args) => visibleRow(db.prepare(sql).get(...args))
  const all = (sql, ...args) =>
    db
      .prepare(sql)
      .all(...args)
      .map(visibleRow)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function message(role, text, fileId = null, state = null, replyTo = null, surface = null, speech = null) {
    if (role === 'bot') text = cleanReply(text)
    return run(
      'INSERT INTO messages(role,content,created,fileId,state,replyTo,surface,speech) VALUES(?,?,?,?,?,?,?,?)',
      role,
      text,
      Date.now(),
      fileId,
      state,
      replyTo,
      surface ? JSON.stringify(surface) : null,
      speech ? JSON.stringify(speech) : null
    ).lastInsertRowid
  }
  function addFile(name, mime, bytes) {
    const id = randomUUID()
    run('INSERT INTO files VALUES(?,?,?,?)', id, name, mime, bytes)
    return id
  }
  function page(before = Number.MAX_SAFE_INTEGER, after = 0) {
    const forward = after > 0
    const rows = all(
      "SELECT m.id, role, content, created, fileId, replyTo, surface, m.speech IS NOT NULL AS narrated, f.name, f.mime, length(f.data) AS size FROM messages m LEFT JOIN files f ON f.id=m.fileId WHERE m.id<? AND m.id>? AND m.state IS NOT 'ignored' ORDER BY m.id " +
        (forward ? 'ASC' : 'DESC') +
        ' LIMIT 51',
      before,
      after
    )
    const items = rows.slice(0, 50).map(publicMessage)
    historicalLinks(store, items)
    if (!forward) items.reverse()
    return { items, more: rows.length > 50 }
  }
  function deliverDue(now = Date.now()) {
    return transaction(() => {
      const reminders = all('SELECT * FROM reminders WHERE sent=0 AND due<=? ORDER BY due', now)
      for (const reminder of reminders) {
        message('bot', '⏰ 提醒你\n\n' + reminder.content)
        run('UPDATE reminders SET sent=1 WHERE id=?', reminder.id)
      }
      return reminders.length
    })
  }
  const store = { db, run, get, all, transaction, message, addFile, page, deliverDue }
  initializeProfile(store)
  return store
}
