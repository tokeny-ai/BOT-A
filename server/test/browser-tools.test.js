import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'
import { filePage } from '../src/file-library.js'
import { botTools } from '../src/bot-tools.js'
import { tasks } from '../src/tasks.js'

const bytes = Buffer.from('ffd8ff0102ffd9', 'hex').toString('base64')
const snapshot = { url: 'https://example.org/story?q=private#local', status: 200, full: false, bytes }
function setup(t, browser) {
  const store = openStore(':memory:')
  t.after(() => store.db.close())
  const id = store.message('user', '浏览器截图')
  const signal = new AbortController().signal
  const updates = []
  const props = {
    store,
    job: { id, content: '浏览器截图', voice: true },
    signal,
    onChange() {},
    onText: (text) => updates.push(text),
    services: { browser },
  }
  return { store, props, id, updates }
}
function call(bot, name, args = {}) {
  return bot.tools.find((t) => t.name === name).execute('test', args)
}

test('先通知进度，复用浏览器，截图仅存为一个附件，可以从历史和文件库取回', async (t) => {
  const calls = []
  let closed = 0
  const browser = {
    client: {
      async callTool({ name, arguments: args }) {
        calls.push([name, args])
        return {
          structuredContent: { status: 200, title: '示例', text: '文章', url: 'https://example.org/story' },
        }
      },
    },
    async capture(args) {
      calls.push(['capture', args])
      return snapshot
    },
    async close() {
      closed++
    },
  }
  const { store, props, id, updates } = setup(t, browser)
  const bot = botTools(props)
  await call(bot, 'browser_open', { url: 'https://example.org', progress: '我打开网页看一下。' })
  assert.deepEqual(updates, ['我打开网页看一下。'])
  assert.equal(store.page().items.length, 1)
  await call(bot, 'browser_action', { action: 'scroll', direction: 'down' })
  const out = await call(bot, 'browser_screenshot', {
    fullPage: true,
    lead: '这是当前页面。',
    say: '截图发来了。',
  })
  assert.equal(out.terminate, true)
  assert.equal(await bot.finish('重复结论'), null)
  assert.deepEqual(
    calls.map((c) => c[0]),
    ['browser_open', 'browser_action', 'capture']
  )
  assert.equal(calls[0][1].progress, undefined)
  assert.equal(calls[2][1].url, undefined)
  assert.equal(JSON.stringify([out, store.all('select * from tool_events')]).includes(bytes), false)
  const { items } = store.page()
  assert.equal(items.length, 2)
  const m = items[1]
  assert.equal(m.replyTo, id)
  assert.equal(m.mime, 'image/jpeg')
  assert.match(m.content, /可见部分/)
  assert.equal(m.photoSource, 'https://example.org/story')
  assert.equal(filePage(store).items[0].fileId, m.fileId)
  assert.equal(
    Buffer.from(store.get('select data from files where id=?', m.fileId).data).toString('base64'),
    bytes
  )
  await bot.close()
  assert.equal(closed, 1)
})

test('无效截图不生成消息或文件，后台入队和接单消息一起回滚', async (t) => {
  const { store, props } = setup(t, {
    async capture() {
      return { ...snapshot, bytes: 'invalid' }
    },
  })
  const bg = tasks(
    store,
    async () => '',
    () => {}
  )
  const bot = botTools({ ...props, manage: bg.manage })
  await assert.rejects(call(bot, 'browser_screenshot'), /有效截图/)
  store.run(
    "create trigger no_receipt before insert on messages begin select raise(abort,'write failed'); end"
  )
  await assert.rejects(
    call(bot, 'manage_bot_work', { action: 'start', title: '测试', prompt: '截图' }),
    /write failed/
  )
  assert.equal(bot.sent, false)
  assert.equal(store.get('select count(*) n from tasks').n, 0)
  assert.equal(store.page().items.length, 1)
  assert.deepEqual(filePage(store).items, [])
  await bot.close()
  bg.close()
})

test('后台截图在继续聊天后归到原来的提问，完成后可查看', async (t) => {
  const { store, props, id } = setup(t, {
    async capture() {
      return snapshot
    },
  })
  const complete = Promise.withResolvers()
  const bg = tasks(
    store,
    async (input) => {
      const b = botTools({ ...input, services: props.services })
      assert.equal((await call(b, 'browser_screenshot', { lead: '页面截图' })).terminate, true)
      await b.close()
      return b.finish('')
    },
    () => {
      if (store.get('select state from tasks').state !== 'running') complete.resolve()
    }
  )
  bg.manage({ action: 'start', title: '查网页', prompt: '截图', origin: id }, true)
  bg.tick()
  store.message('user', '接着聊另一件事')
  await complete.promise
  const m = store.page().items.at(-1)
  assert.equal(m.workTitle, '查网页')
  assert.equal(m.replyTo, id)
  assert.equal(m.photoSource, 'https://example.org/story')
  assert.equal(m.fileId, filePage(store).items[0].fileId)
  assert.equal(m.fileId, store.get('select artifactId from tasks').artifactId)
  bg.close()
})
