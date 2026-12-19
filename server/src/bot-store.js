import { randomUUID } from 'node:crypto'

export function upgradeBot(db) {
  function column(table, name, def) {
    if (
      !db
        .prepare('pragma table_info(' + table + ')')
        .all()
        .some((c) => c.name === name)
    )
      db.exec('alter table ' + table + ' add column ' + name + ' ' + def)
  }
  column('messages', 'surface', 'TEXT')
  column('messages', 'speech', 'TEXT')
  column('messages', 'voice', 'INTEGER NOT NULL DEFAULT 0')
  column('messages', 'voiceParent', 'INTEGER')
  column('messages', 'interrupted', 'INTEGER NOT NULL DEFAULT 0')
  column('memory', 'version', 'INTEGER NOT NULL DEFAULT 1')
  column('memory', 'source', 'TEXT')
  column('memory', 'importance', 'INTEGER DEFAULT 3')
  column('memory', 'description', "TEXT DEFAULT ''")
  column('memory', 'category', "TEXT DEFAULT ''")
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS archive(id TEXT PRIMARY KEY,role TEXT,content TEXT,created INTEGER);
    CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT NOT NULL, prompt TEXT NOT NULL,
      due INTEGER, intervalMs INTEGER DEFAULT 0,remaining INTEGER DEFAULT 1,state TEXT DEFAULT 'ready',
      result TEXT DEFAULT '', created INTEGER, updated INTEGER);
    CREATE INDEX IF NOT EXISTS task_due ON tasks(state,due);
    CREATE TABLE IF NOT EXISTS memory_history(
      memoryId INTEGER NOT NULL REFERENCES memory(id) ON DELETE CASCADE,
      revision TEXT NOT NULL, content TEXT NOT NULL, created INTEGER NOT NULL,
      PRIMARY KEY(memoryId,revision)
    );
    CREATE TRIGGER IF NOT EXISTS memory_replaced AFTER UPDATE OF content ON memory
    WHEN old.content<>new.content BEGIN
      DELETE FROM memory_history WHERE memoryId=old.id;
      UPDATE memory SET description='' WHERE id=old.id;
    END;
  `)
  column('tasks', 'sourceKey', 'TEXT')
  column('tasks', 'profile', "TEXT DEFAULT ''")
  column('tasks', 'checkpoint', "TEXT DEFAULT ''")
  column('tasks', 'runCount', 'INTEGER DEFAULT 0')
  column('tasks', 'lastRun', 'INTEGER')
  column('tasks', 'statusNote', "TEXT DEFAULT ''")
  column('tasks', 'origin', 'INTEGER')
  column('tasks', 'priorTask', 'INTEGER')
  column('tasks', 'revision', 'INTEGER DEFAULT 1')
  column('tasks', 'artifactId', 'TEXT')
  column('tasks', 'progress', 'INTEGER NOT NULL DEFAULT 0')
  column('tasks', 'deliveryId', 'INTEGER')
  db.exec(`
    CREATE TABLE IF NOT EXISTS working_notes(
      topic TEXT PRIMARY KEY,summary TEXT NOT NULL,turnId INTEGER REFERENCES messages(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS tool_events(
      id INTEGER PRIMARY KEY,turnId INTEGER,taskId INTEGER,tool TEXT NOT NULL,
      started INTEGER NOT NULL,finished INTEGER,outcome TEXT NOT NULL,resource TEXT);
    CREATE INDEX IF NOT EXISTS tool_events_turn ON tool_events(turnId);
    UPDATE tasks SET origin=json_extract(prompt,'$.origin')
      WHERE profile='office' AND origin IS NULL AND json_valid(prompt)
        AND json_type(prompt,'$.origin')='integer';
    UPDATE tasks SET artifactId=(SELECT fileId FROM messages
      WHERE replyTo=tasks.origin AND role='bot' AND fileId IS NOT NULL ORDER BY id LIMIT 1)
      WHERE profile='office' AND state='done' AND origin IS NOT NULL AND artifactId IS NULL;
  `)
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS task_source ON tasks(sourceKey)')
}
export function getSetting(store, key, defaultValue = '') {
  return store.get('SELECT value FROM settings WHERE key=?', key)?.value ?? defaultValue
}
export function putSetting(store, key, value) {
  store.run(
    'INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    key,
    String(value)
  )
}
export function card(title, lines = [], buttons = [], fields = []) {
  const surfaceId = randomUUID(),
    nodes = [],
    children = []
  function add(component, attrs) {
    const id = 'c' + nodes.length
    nodes.push({ id, component, ...attrs })
    return id
  }
  children.push(add('Text', { text: title.slice(0, 120), variant: 'h3' }))
  for (const text of lines.filter(Boolean).slice(0, 6))
    children.push(add('Text', { text: String(text).slice(0, 320) }))
  for (const f of fields.slice(0, 8)) {
    if (!f.label || /密码|密钥|验证码|身份证|银行卡|口令/i.test(f.label))
      throw Error('请勿在表单收集敏感凭据')
    const options = f.options?.filter(Boolean).slice(0, 8)
    children.push(
      add(options?.length ? 'ChoicePicker' : f.type === 'yesNo' ? 'CheckBox' : 'TextField', {
        label: f.label.slice(0, 45),
        required: !!f.required,
        placeholder: f.placeholder?.slice(0, 70),
        variant: f.type === 'longText' ? 'longText' : 'shortText',
        options: options?.length ? options : undefined,
      })
    )
  }
  if (fields.length)
    children.push(
      add('Button', {
        child: add('Text', { text: '填入消息' }),
        action: { event: { name: 'form', context: { value: title } } },
      })
    )
  for (const { label, hint, url, value } of buttons.slice(0, 8)) {
    if (!label || (url && !/^https:\/\//i.test(url))) continue
    const child = add('Text', { text: label.slice(0, 130) + (hint ? '\n' + hint.slice(0, 110) : '') })
    children.push(
      add('Button', {
        child,
        action: { event: { name: url ? 'source' : 'draft', context: { value: url || value || label } } },
      })
    )
  }
  const child = add('Column', { children })
  nodes.unshift({ id: 'root', component: 'Card', child })
  return [
    {
      version: 'v0.9.1',
      createSurface: { surfaceId, catalogId: 'https://a2ui.org/specification/v0_9/basic_catalog.json' },
    },
    { version: 'v0.9.1', updateComponents: { surfaceId, components: nodes } },
  ]
}
