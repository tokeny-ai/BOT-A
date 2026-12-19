import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { scripted } from '../support/model.mjs'
import { openStore } from '../src/store.js'
import { tasks } from '../src/tasks.js'
import { botTools } from '../src/bot-tools.js'
import { enrichAnswer } from '../src/visual-editor.js'
import { wordDraft } from '../src/word.js'
import engine from '../src/office-core.cjs'

const design = { direction: '出行指南', outline: [{ subject: '总览' }, { subject: '交通' }] }
const essay = {
  title: '出行指南',
  sections: [
    { title: '总览', table: { headers: ['日期', '片区'], rows: [['首日', '滨江']] } },
    { title: '交通', paragraphs: ['步行出发。'], newPage: true },
  ],
}
function office(t, run) {
  const store = openStore(':memory:')
  store.run('CREATE TABLE sessions(expires INTEGER)')
  const origin = store.message('user', '做一份出行指南', null, 'done')
  const prompt = JSON.stringify({ kind: 'docx', brief: '出行指南', origin })
  const worker = tasks(store, run, () => {})
  const { id } = worker.manage({ action: 'start', origin, prompt, title: '出行指南' }, true)
  store.run("update tasks set profile='office' where id=?", id)
  const row = () => store.get('select * from tasks where id=?', id)
  async function fire(state) {
    worker.tick()
    for (let i = 0; i < 500 && row().state !== state; i++) await sleep(10)
    assert.equal(row().state, state)
  }
  t.after(() => {
    worker.close()
    store.db.close()
  })
  return { store, worker, row, fire, id }
}
test('Word 收到两次任务计划后自动纠正，保留可编辑表格，交付一次', async (t) => {
  const plan = JSON.stringify({ kind: 'docx', pages: 6, status: 'ready', content_plan: [] })
  const { run, requests } = scripted(t, ['prepare_document', design], plan, plan, JSON.stringify(essay))
  const { store, row, fire } = office(t, run)
  await fire('done')
  assert.equal(requests.length, 4)
  assert.match(requests.at(-1).messages[1].content, /正文分节/)
  assert.doesNotMatch(requests[1].messages[0].content, /modify_file|docxp/)
  assert.equal(row().checkpoint, '')
  assert.equal(store.get('select count(*) n from messages where fileId is not null').n, 1)
  const data = store.get('select data from files').data
  const xml = engine.strFromU8(engine.unzipSync(data)['word/document.xml'])
  assert.match(xml, /<w:tbl>/)
  assert.match(xml, /滨江/)
  assert.match(xml, /w:pageBreakBefore/)
  assert.match(xml, /步行出发/)
  assert.throws(() =>
    wordDraft({ title: 'x', sections: [{ title: 'y', table: { headers: ['a', 'b'], rows: [['a']] } }] })
  )
})
test('写作失败后保留大纲和安全的原因，继续时从编写开始，不向对话暴露草稿', async (t) => {
  const { run, requests } = scripted(
    t,
    ['prepare_document', design],
    'not-json',
    '{}',
    '{"private":"invalid"}',
    JSON.stringify(essay)
  )
  const { worker, row, fire, id } = office(t, run)
  await fire('paused')
  assert.equal(row().progress, 30)
  assert.deepEqual(JSON.parse(row().checkpoint).plan.outline, design.outline)
  assert.equal(worker.manage({ action: 'status', taskId: id }, true).checkpoint, undefined)
  assert.match(worker.visible()[0].delivery.content, /正文分节/)
  assert.doesNotMatch(row().result, /private|invalid/)
  worker.manage({ action: 'resume', taskId: id }, true)
  await fire('done')
  assert.equal(requests.filter((r) => r.stream).length, 1)
  assert.equal(row().checkpoint, '')
})
test('恢复已保存的正文不再调用模型，补充要求后旧稿失效', async (t) => {
  const { run, requests } = scripted(t)
  const { store, worker, id, fire, row } = office(t, run)
  const mark = () =>
    store.run(
      "update tasks set state='paused',checkpoint=? where id=?",
      JSON.stringify({ version: 1, plan: design, draft: wordDraft(essay) }),
      id
    )
  mark()
  worker.manage({ taskId: id, action: 'message', prompt: '调整结构' }, true)
  assert.equal(row().checkpoint, '')
  mark()
  worker.manage({ taskId: id, action: 'resume' }, true)
  await fire('done')
  assert.equal(requests.length, 0)
  assert.ok(row().artifactId)
})
test('语音和文字的直接答复都可被模型编成图文，正文顺序和口述不混淆', async (t) => {
  const store = openStore(':memory:')
  t.after(() => store.db.close())
  const text =
    '沿河的山城，走到山脚能看见布达拉宫。\n\n沿着八廓街散步，除了建筑和石板，还能看到街区里的日常生活。'
  for (const voice of [0, 1]) {
    const content = '介绍一下这个地方'
    const id = store.message('user', content, null, 'done')
    const d = botTools({
      store,
      job: { id, voice, content },
      onChange() {},
      signal: new AbortController().signal,
      services: {
        edit: async ({ paragraphs }) => {
          assert.deepEqual(paragraphs, text.split('\n\n'))
          return {
            mode: 'photos',
            items: [
              { name: '布达拉宫', query: '布达拉宫 全景', after: 1 },
              { name: '八廓街', query: '八廓街', after: 2 },
            ],
          }
        },
      },
    })
    if (voice)
      await d.tools.find((x) => x.name === 'send_message').execute('test', { text, say: '从山脚走向街区。' })
    else await d.finish(text)
    const item = store.page().items.at(-1)
    assert.deepEqual(
      item.canvas.map((b) => b.type),
      ['photos', 'text', 'photos']
    )
    assert.equal(item.content + '\n\n' + item.canvas[1].text, text)
    if (voice)
      assert.equal(
        JSON.parse(store.get('select speech from messages where replyTo=?', id).speech).cue,
        '从山脚走向街区。'
      )
    await d.close()
  }
})
test('只允许使用本轮图表或答复中的公开主体，超时和拒绝图片时保留正文', async () => {
  const ui = { kind: 'canvas', blocks: [{ type: 'stats', title: '实况' }] }
  const boards = new Map([['result-1', { ui }]])
  const edit = (plan, photos = true) =>
    enrichAnswer(async () => plan, new AbortController().signal, '测试', '大气温度', boards, photos)
  assert.equal((await edit({ mode: 'result', ref: 'result-1' })).ui, ui)
  assert.equal(await edit({ mode: 'result', ref: 'result-4' }), undefined)
  assert.equal(await edit({ mode: 'photos', items: [{ name: '大气', query: '大气 住址' }] }), undefined)
  assert.equal(await edit({ mode: 'photos', items: [{ name: '大气', query: '大气' }] }, false), undefined)
  assert.equal(await edit({ mode: 'stats', items: [{ name: '温度', value: '100' }] }), undefined)
  assert.equal(await edit({ mode: 'text' }), undefined)
  assert.equal(await edit(Promise.reject(Error('timeout'))), undefined)
})
