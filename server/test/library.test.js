import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'
import { filePage } from '../src/file-library.js'
import { scripted } from '../support/model.mjs'
import { createAssistant } from '../src/assistant.js'
import { randomUUID } from 'node:crypto'
import { setImmediate as flush } from 'node:timers/promises'

function setup(t) {
  const db = openStore(':memory:')
  db.run('CREATE TABLE sessions(expires INTEGER)')
  const origin = db.message('user', '做一个演示', null, 'done')
  const fileId = db.addFile(
    '青岛城市推广提案.pptx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    Buffer.from('original')
  )
  db.message('bot', '已完成', fileId, null, origin)
  t.after(() => db.db.close())
  return { db, fileId, origin }
}
test('检索、取回和历史卡片共用原件，重发不触发制作', async (t) => {
  const { db, fileId } = setup(t)
  const q = db.message('user', '进度呢', null, 'done')
  db.message('bot', '已经做好《青岛城市推广提案.pptx》。', null, null, q)
  assert.equal(db.page().items.at(-1).fileId, fileId)
  assert.equal(db.get('select fileId from messages where replyTo=?', q).fileId, null)
  const reply = () => ['deliver_file', { fileId }]
  const { run, requests } = scripted(
    t,
    ...Array.from({ length: 6 }, () => (body) => {
      assert.ok(JSON.stringify(body.messages).includes(fileId))
      return reply()
    })
  )
  const bot = createAssistant(db, run)
  try {
    for (const content of [
      '发我一下。',
      '重新发我一下。',
      '那个PPT为什么拿不到啊？',
      '我的PPT找不到了',
      '把青岛那份 PPT 再发给我',
      '预览上次做的PPT',
    ]) {
      const { id } = bot.send({ requestId: randomUUID(), content }, true)
      for (let n = 0; n < 100 && !db.get('select id from messages where replyTo=?', id); n++) await flush()
      const m = db.page().items.at(-1)
      assert.equal(m.fileId, fileId, content + ' ' + m.content)
      assert.equal(m.replyTo, id)
      assert.equal(m.name, '青岛城市推广提案.pptx')
      assert.equal(db.get('select count(*) n from tasks').n, 0)
    }
    assert.equal(filePage(db).items.length, 1)
    bot.send({ requestId: randomUUID(), content: '/clear' })
    assert.equal(filePage(db).items[0].fileId, fileId)
    assert.equal(requests.length, 6)
    assert.equal(filePage(db, undefined, '青岛').items[0].fileId, fileId)
    const { id } = bot.send({ requestId: randomUUID(), content: '/文件' })
    assert.equal(db.page().items.at(-1).replyTo, id)
  } finally {
    bot.close()
  }
})
test('文件夹搜索和翻页，重名不补错，其他话题、拒绝或不同文件不触发重发', (t) => {
  const { db, fileId } = setup(t)
  for (let i = 0; i < 36; i++) db.addFile('记录' + i + '.txt', 'text/plain', Buffer.from('hi'))
  const a = filePage(db)
  const b = filePage(db, a.items.at(-1).id)
  assert.ok(a.more && !b.more)
  assert.equal(new Set([...a.items, ...b.items].map((f) => f.fileId)).size, 37)
  assert.equal(filePage(db, undefined, 'PPTX').items[0].fileId, fileId)
  assert.equal(filePage(db, undefined, '青岛').items[0].data, undefined)
  assert.equal(filePage(db, undefined, '上海').items.length, 0)
  const copy = db.addFile('青岛城市推广提案.pptx', 'text/plain', Buffer.from('different'))
  db.message('bot', '第二版', copy, null, 1)
  const id = db.message('user', '旧稿', null, 'done')
  db.message('bot', '青岛城市推广提案.pptx', null, null, id)
  assert.equal(db.page().items.at(-1).fileId, null)
})
test('重发必须指定存在的原件，不能把最近的任意文件当成匹配', async (t) => {
  const { db } = setup(t)
  const { botTools } = await import('../src/bot-tools.js')
  const b = botTools({ store: db, job: { id: 99 }, onChange() {}, signal: AbortSignal.timeout(3000) })
  await assert.rejects(
    b.tools.find((x) => x.name === 'deliver_file').execute('a', { fileId: 'missing' }),
    /不存在/
  )
  assert.equal(db.get('select count(*) n from messages where replyTo=99').n, 0)
  await b.close()
})
