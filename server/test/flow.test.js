import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setImmediate as flush } from 'node:timers/promises'
import { narrate, shortFallback, prepareSpeech } from '../src/narrate.js'
import { visibleTurn, checkedDraft, prepareDraft } from '../src/ahead.js'
import { createAssistant } from '../src/assistant.js'
import { openStore } from '../src/store.js'
const signal = new AbortController().signal
const question = '你觉得她哪首歌最好？'
const lead =
  '如果只能挑一首，我选《天黑黑》。它是她所有歌里最不用靠嗓子证明自己的那一首：钢琴一进来，讲的是小时候和外婆、长大后的失去，那种顿悟比另一首更沉一点。\n\n第二名我留《我怀念的》，情绪铺得更狠，但更挑人。'
test('问首选时屏幕和口述一致，二次模型也不能改成第二名', async (t) => {
  const wrong = '我偏爱《我怀念的》，情绪更痛快。'
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify({ say: wrong }) } }] })
  )
  const { say } = await narrate('test', question, lead, [], signal, { cue: wrong })
  assert.match(say, /天黑黑/)
  assert.match(say, /钢琴|外婆/)
  assert.doesNotMatch(say, /第二名|我怀念的/)
  const cue = '我选《天黑黑》，那段钢琴让人一下想起小时候和外婆坐在一起的感觉。'
  assert.equal((await narrate(null, question, lead, [], signal, { cue })).say, cue)
})
test('长句降级保留结论、条件和相邻原因，不跳到追问或旁枝', async () => {
  const first =
    '活动需要改到室内，原来的场地还在装修，入口和等候区目前也无法使用，原本给小朋友准备的户外游戏可以先在大厅用模型替代，等场地开放之后再安排到户外。'
  const say = shortFallback(first + '第二名更便宜。要不要我展开？')
  assert.match(say, /活动需要改到室内，原来的场地还在装修/)
  assert.doesNotMatch(say, /第二名|展开/)
  assert.match(
    (
      await narrate(null, '能去吗？', '不建议去。因为道路还在维修。', [], signal, {
        cue: '建议去走走，看看道路。',
      })
    ).say,
    /不建议去/
  )
})
const draft = {
  title: '会议开场稿',
  preview:
    '今天先把事实放在一起，再看看哪些环节能做得更好。请大家各自带来一个具体问题，最后一起确认下一步怎么改。',
}
const input = {
  question: '请说明会议怎么组织',
  answer:
    '在会上先约定大家讨论遇到的事情，避免给人贴标签。让每个人从各自的角度还原过程，提出有用的建议。最后，明确改进动作负责人。',
}
test('预判只传当轮可见内容，拒绝隐私、重复、捏造和执行承诺', async (t) => {
  const rows = [
    {
      role: 'bot',
      content: input.answer,
      speech: 'PRIVATE',
      surface: JSON.stringify({
        blocks: [{ type: 'photos', items: [{ name: '照片', query: 'PRIVATE' }] }],
      }),
    },
  ]
  const shown = visibleTurn({ content: input.question }, rows)
  assert.ok(shown)
  assert.doesNotMatch(JSON.stringify(shown), /PRIVATE/)
  for (const content of ['我的密码发给你', '我现在在某地', '只回答这个问题', '我的位置', '/画像'])
    assert.equal(visibleTurn({ content }, rows), undefined)
  assert.equal(visibleTurn({ content: input.question, fileId: 'f' }, rows), undefined)
  for (const preview of [input.answer, draft.preview + '已发给所有人。', draft.preview + '定在12点。'])
    assert.equal(checkedDraft({ ...draft, preview }, input), undefined)
  assert.deepEqual(checkedDraft(draft, input), draft)

  t.mock.method(globalThis, 'fetch', async (_url, req) => {
    const payload = JSON.parse(req.body)
    assert.ok(!payload.tools)
    assert.deepEqual(JSON.parse(payload.messages[1].content), shown)
    return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] })
  })
  assert.deepEqual(
    await prepareDraft(
      { baseUrl: 'https://model.invalid', model: 'fixture', key: 'fixture' },
      shown,
      signal
    ),
    draft
  )
})
function setup(t) {
  const db = openStore(':memory:')
  db.run('CREATE TABLE sessions(expires INTEGER)')
  const waiting = []
  const runner = async ({ job, store, signal, onChange }) => {
    if (!job.suggestion) return input.answer
    const { botTools } = await import('../src/bot-tools.js')
    const bridge = botTools({ job, store, signal, onChange })
    try {
      await bridge.tools.find((t) => t.name === 'open_draft').execute('draft', { action: 'show' })
      return bridge.finish('')
    } finally {
      await bridge.close()
    }
  }
  runner.prepareNext = (_store, _input, signal) =>
    new Promise((resolve) => waiting.push({ signal, resolve }))
  const bot = createAssistant(db, runner)
  t.after(() => {
    bot.close()
    db.db.close()
  })
  return {
    bot,
    waiting,
    db,
    send: (content, voice = false) => bot.send({ requestId: randomUUID(), content }, voice).id,
  }
}
test('主答不等预判，换题撤销、迟到丢弃，草稿只在明确索取后进入对话', async (t) => {
  const { bot, waiting, send, db } = setup(t)
  send(input.question)
  await flush()
  assert.equal(bot.snapshot(0).working, false)
  assert.equal(waiting.length, 1)
  const id = send('怎样让参与者更积极？')
  await flush()
  assert.ok(waiting[0].signal.aborted)
  waiting[0].resolve(draft)
  await flush()
  assert.equal(bot.snapshot(0).ahead, undefined)
  const prior = bot.snapshot(0)
  const cue = '开场先让大家带着问题还原事实，这样更容易一起想办法。'
  waiting[1].resolve({ ...draft, say: cue })
  await flush()
  const current = bot.snapshot(0)
  assert.deepEqual(current.ahead, { turnId: id, ...draft })
  assert.notEqual(current.version, prior.version)
  assert.deepEqual(current.items, prior.items)
  const picked = send('看看你准备的。', true)
  for (let i = 0; i < 50 && bot.snapshot(0).working; i++) await flush()
  assert.equal(db.get('select content from messages where replyTo=?', picked).content, draft.preview)
  const rows = db.all('select * from messages where replyTo=?', picked)
  assert.equal(
    (await prepareSpeech({ store: db, rows, key: null, signal, question: '看看你准备的。' })).say,
    cue
  )
  assert.equal(bot.snapshot(0).ahead, undefined)
  assert.equal(waiting.length, 2)
})
test('停止、关闭预判、清空聊天全部撤销草稿，开关持久化', async (t) => {
  const { bot, waiting, send } = setup(t)
  send(input.question)
  await flush()
  bot.stop()
  assert.ok(waiting[0].signal.aborted)
  send('/预判 关')
  send(input.question)
  await flush()
  assert.equal(waiting.length, 1)
  send('/预判 开')
  send(input.question)
  await flush()
  assert.equal(waiting.length, 2)
  send('/clear')
  waiting.at(-1).resolve(draft)
  await flush()
  assert.equal(bot.snapshot(0).ahead, undefined)
  assert.equal(bot.snapshot(0).items.length, 0)
})

test('临时草稿过期后不再展示和命中', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { bot, send, waiting } = setup(t)
  send(input.question)
  await flush()
  waiting[0].resolve(draft)
  await flush()
  assert.ok(bot.snapshot(0).ahead)
  t.mock.timers.tick(600001)
  assert.equal(bot.snapshot(0).ahead, undefined)
})
