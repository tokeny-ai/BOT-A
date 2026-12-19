import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/store.js'
import { botTools } from '../src/bot-tools.js'
import { canvasContext, makeCanvas } from '../src/canvas.js'
import { validateNarration, narrate } from '../src/narrate.js'
import { photos } from '../src/photo-search.js'
import { putSetting } from '../src/bot-store.js'
test('画布先投递可读结论，追问可以解析第二个地点，检索词不进入历史', async (t) => {
  const store = openStore(':memory:')
  t.after(() => store.db.close())
  const id = store.message('user', '去哪里看海')
  const actions = botTools({ store, job: { id }, signal: new AbortController().signal, onChange() {} })
  const send = actions.tools.find((v) => v.name === 'show_canvas')
  assert.ok(send)
  await send.execute('x', {
    lead: '可以去青岛看海。',
    blocks: [
      {
        type: 'photos',
        items: [
          { name: '环岛路', query: '海滩全景' },
          { name: '鼓浪屿', query: '鼓浪屿全景' },
        ],
      },
    ],
  })
  assert.equal(await actions.finish('重复的答案'), null)
  const [, reply] = store.page().items
  assert.equal(reply.content, '可以去青岛看海。')
  assert.equal(reply.replyTo, id)
  assert.equal(reply.surface, undefined)
  assert.equal(reply.canvas[0].items[1].name, '鼓浪屿')
  const raw = store.get('SELECT surface FROM messages WHERE id=?', reply.id).surface
  const context = canvasContext(raw)
  assert.match(context, /鼓浪屿/)
  assert.doesNotMatch(context, /全景/)
  assert.match(canvasContext(JSON.stringify({ ...JSON.parse(raw), spoken: '第二个岛' })), /第二个岛/)
  putSetting(store, 'canvas', 'off')
  assert.equal(
    botTools({ store, job: { id } }).tools.some((v) => v.name === 'show_canvas'),
    false
  )
})
test('错误维度和负数不绘制，关闭搜索保留说明，图片查询拒绝私人地址', async () => {
  assert.throws(() =>
    makeCanvas([
      { type: 'table', headers: ['a', 'b'], rows: [['a']] },
      { type: 'bars', items: [{ name: 'a', value: '-5' }] },
    ])
  )
  const surface = makeCanvas([{ type: 'photos', items: [{ name: '山', query: '风景' }] }], false)
  assert.equal(surface.blocks[0].type, 'list')
  assert.ok(!surface.blocks[0].items[0].query)
  assert.deepEqual(await photos('住址123456789'), [])
})
test('讲解不接受编造的数字和错位焦点，无外部服务时只根据同一项给建议', async () => {
  const facts = [{ type: 'list', items: [{ name: '北岸', note: '适合骑行' }] }]
  assert.equal(validateNarration({ say: '北岸有3家店', focus: '北岸' }, '看海', facts, ['北岸']), undefined)
  assert.equal(validateNarration({ say: '北岸适合骑行', focus: '南岸' }, '看海', facts, ['北岸']), undefined)
  assert.deepEqual(await narrate(null, '去哪里', '看海', facts, new AbortController().signal), {
    say: '想骑行的话，可以去北岸。',
    focus: '北岸',
  })
})
