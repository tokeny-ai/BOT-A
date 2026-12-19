import { anticipation } from './ahead.js'
import { tasks } from './tasks.js'
import { currentTasks } from './continuity.js'
import { card, putSetting, getSetting } from './bot-store.js'
import { observeLocation, profileCommand } from './portrait.js'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

const incoming = z
  .object({
    requestId: z.uuid(),
    content: z.string().trim().max(12000),
    file: z
      .object({
        name: z.string().regex(/^[^/\\:\x00-\x1f]{1,120}$/),
        data: z
          .base64()
          .min(4)
          .max(4 * 1024 * 1024),
      })
      .strict()
      .optional(),
  })
  .strict()

function attachment(file) {
  const data = Buffer.from(file.data, 'base64')
  const ext = file.name.split('.').at(-1).toLowerCase()
  const signatures = { png: '89504e470d0a1a0a', jpg: 'ffd8ff', jpeg: 'ffd8ff', webp: '52494646' }
  if (Object.hasOwn(signatures, ext)) {
    if (ext === 'webp' && data.toString('ascii', 8, 12) !== 'WEBP') throw new Error('图片格式不正确')
    if (!data.subarray(0, 8).toString('hex').startsWith(signatures[ext])) throw new Error('图片格式不正确')
    return { mime: 'image/' + (ext === 'jpg' ? 'jpeg' : ext), data }
  }
  if (ext === 'pdf') {
    if (!data.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw Error('PDF 格式不正确')
    return { mime: 'application/pdf', data }
  }
  const office = {
    docx: ['word/document.xml', 'wordprocessingml.document'],
    xlsx: ['xl/workbook.xml', 'spreadsheetml.sheet'],
    pptx: ['ppt/presentation.xml', 'presentationml.presentation'],
  }
  if (Object.hasOwn(office, ext)) {
    const [part, mime] = office[ext]
    if (
      data.subarray(0, 4).toString('hex') !== '504b0304' ||
      !data.includes('[Content_Types].xml') ||
      !data.includes(part)
    )
      throw Error('Office 文件格式不正确')
    return { mime: 'application/vnd.openxmlformats-officedocument.' + mime, data }
  }
  if (!['txt', 'md', 'csv', 'json', 'log', 'tsv'].includes(ext)) throw new Error('不支持此文件格式')
  if (data.length > 64000 || data.includes(0)) throw new Error('文本附件请控制在 64 KB 内')
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data)
    if (text.length > 20000) throw new Error()
  } catch {
    throw new Error('请选择不超过 2 万字的 UTF-8 文本')
  }
  return { mime: 'text/plain', data }
}

export class InputError extends Error {}

export function createAssistant(store, runner, vision = false) {
  const { message, run, get, all, transaction } = store
  let active = null
  let closed = false
  let version = randomUUID()
  let generation = randomUUID()
  let viewId = generation
  const suggestions = new Map()
  const listeners = new Set()
  const change = () => {
    version = randomUUID()
    for (const wake of listeners) wake()
  }
  const ahead = anticipation(store, runner.prepareNext, change)
  const background = tasks(store, runner, change)
  function wait(previous, response) {
    if (previous !== version || listeners.size >= 6 || closed) return
    return new Promise((resolve) => {
      const wake = () => {
        clearTimeout(timeout)
        response.off('close', wake)
        listeners.delete(wake)
        resolve()
      }
      const timeout = setTimeout(wake, 18000)
      response.once('close', wake)
      listeners.add(wake)
    })
  }
  function snapshot(after, previousGeneration) {
    const reset = previousGeneration !== viewId
    return {
      ...store.page(undefined, reset ? 0 : after),
      reset,
      version,
      generation: viewId,
      ahead: ahead.read(),
      work: background.visible(),
      working: !!active,
      activeId: active?.job.id,
      partial: active?.partial || '',
      vision,
    }
  }
  transaction(() => {
    if (run("UPDATE messages SET state='failed' WHERE state='running'").changes) {
      message('system', '服务重启中断了上次回复。为避免重复操作，未自动重试。')
    }
  })

  async function next() {
    if (closed || active) return
    const job = get("SELECT * FROM messages WHERE state='queued' ORDER BY id LIMIT 1")
    if (!job) return
    job.suggestion = suggestions.get(job.id)
    suggestions.delete(job.id)
    run("UPDATE messages SET state='running' WHERE id=?", job.id)
    const task = { controller: new AbortController(), partial: '', job }
    active = task
    change()
    const deadline = setTimeout(() => task.controller.abort(), 180000)
    task.controller.signal.addEventListener('abort', () => clearTimeout(deadline), { once: true })
    let notify
    try {
      const reply = await runner({
        store,
        job,
        signal: task.controller.signal,
        onChange: change,
        manage: background.manage,
        onText(text) {
          if (active !== task) return
          if (task.partial === text) return
          task.partial = text
          if (!notify)
            notify = setTimeout(() => {
              notify = null
              change()
            }, 130)
        },
      })
      if (active !== task) return
      task.controller.signal.throwIfAborted()
      transaction(() => {
        if (job.voice && !job.fileId) observeLocation(store, job.id, job.content)
        run("UPDATE messages SET state='done' WHERE id=?", job.id)
        if (reply) message('bot', reply, null, null, job.id)
        else if (!get('SELECT id FROM messages WHERE replyTo=?', job.id))
          message('system', '这次没有收到可显示的结果。', null, null, job.id)
      })
      if (!job.openedDraft) void ahead.plan(job)
    } catch {
      if (active === task) {
        transaction(() => {
          run("UPDATE messages SET state='failed' WHERE id=?", job.id)
          message(
            'system',
            task.controller.signal.aborted
              ? '等待回复超时，请稍后再试。'
              : '模型暂时无法回复，请稍后重试或检查云端模型配置。',
            null,
            null,
            job.id
          )
        })
      }
    } finally {
      clearTimeout(deadline)
      clearTimeout(notify)
      if (active === task) {
        active = null
        if (!closed) background.tick()
        change()
        void next()
      }
    }
  }
  function cancel() {
    suggestions.clear()
    ahead.clear()
    active?.controller.abort()
    active = null
    return run("UPDATE messages SET state='cancelled' WHERE state IN ('queued','running')").changes
  }
  function command(text) {
    if (/^\/预判(?:\s*[开关])?$/.test(text)) {
      if (text.endsWith('开') || text.endsWith('关'))
        putSetting(store, 'ahead', text.endsWith('开') ? 'on' : 'off')
      return getSetting(store, 'ahead', 'on') === 'on'
        ? '预判已开启。有合适的下一步时，我会提前准备一份临时草稿。发送 /预判 关 可关闭。'
        : '预判已关闭。发送 /预判 开 可恢复。'
    }
    const profile = profileCommand(store, text)
    if (profile) return profile
    if (text === '/任务') return currentTasks(store).join('\n\n') || '暂无进行中的任务。'
    if (text === '/记忆历史') {
      return (
        all('SELECT content,created FROM memory_history ORDER BY created DESC LIMIT 10')
          .map(
            (r) =>
              '旧版 · ' +
              new Date(r.created).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) +
              '\n' +
              r.content
          )
          .join('\n\n') || '暂无旧版记忆。'
      )
    }
    if (text === '/技能')
      return '我能做网络调研、深度研究、数据分析、小说和图文报告写作，也有 PDF 处理参考。PPT、Word 和 Excel 可以交给后台制作。用 /任务 看进度，完成后用 /文件 查看。'
    if (text === '/记忆') {
      const current =
        all('SELECT * FROM memory ORDER BY id')
          .map((row) => row.id + '. ' + row.content)
          .join('\n\n') || '还没有保存长期记忆。'
      const n = get('SELECT count(*) n FROM memory_history').n
      return current + (n ? '\n\n另有 ' + n + ' 版历史整理稿，发 /记忆历史 可查看。' : '')
    }
    if (text === '/提醒') {
      return (
        all('SELECT * FROM reminders WHERE sent=0 ORDER BY due')
          .map(
            (row) =>
              '#' +
              row.id +
              ' · ' +
              new Date(row.due).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) +
              ' ' +
              row.content
          )
          .join('\n\n') || '目前没有待办提醒。'
      )
    }
    const match = /^\/(取消|忘记)\s+(\d+)$/.exec(text)
    if (match) {
      const result =
        match[1] === '取消'
          ? run('DELETE FROM reminders WHERE sent=0 AND id=?', match[2])
          : run('DELETE FROM memory WHERE id=?', match[2])
      return result.changes ? '已' + match[1] + ' #' + match[2] : '未找到这个编号。'
    }
    if (text === '/帮助')
      return '说「记住……」或「明天 9 点提醒我……」。提醒只会发到这里。\n\n/预判　查看开关，使用 /预判 开 或 /预判 关\n\n/画像　查看个人画像与关联，可暂停或更正\n\n/目标　查看活跃目标和进展\n\n/记录 关键词　查找日常记录和依据\n\n说「画一个表单」可直接填写。\n\n/记忆　查看偏好\n\n/忘记 编号　删除偏好\n\n/提醒　查看提醒\n\n/取消 编号　取消提醒\n\n/文件　找回最近的文件\n\n/clear　清空聊天，保留记忆、文件和提醒'
  }
  function send(payload, voice = false, continuation = null) {
    const parsed = incoming.safeParse(payload)
    if (!parsed.success) throw new InputError('请检查消息长度或附件格式')
    const { requestId, file, content } = parsed.data
    if (!content && !file) throw new InputError('请输入消息')
    const previous = get('SELECT messageId FROM receipts WHERE key=?', requestId)
    if (previous) return { accepted: true, id: previous.messageId }
    if (get("SELECT count(*) AS n FROM messages WHERE state='queued'").n >= 10 && content !== '/clear')
      throw new InputError('等待处理的消息过多，请稍后再发')
    let upload
    if (file) {
      try {
        upload = attachment(file)
      } catch (error) {
        throw new InputError(error.message)
      }
    }
    const submitted = transaction(() => {
      let id = null
      if (!file && content === '/clear') {
        cancel()
        run("DELETE FROM settings WHERE key='deliveryBrief'")
        run('DELETE FROM tool_events')
        run('DELETE FROM working_notes')
        run('DELETE FROM messages')
        viewId = generation = randomUUID()
      } else {
        const fileId = upload ? store.addFile(file.name, upload.mime, upload.data) : null
        const answer = !file && command(content)
        const listFiles = !file && content === '/文件'
        const previewOnly =
          upload && !upload.mime.startsWith('text/') && !(vision && upload.mime.startsWith('image/'))
        id = message(
          'user',
          content || (previewOnly ? '' : '请帮我看看这份附件。'),
          fileId,
          answer || listFiles || previewOnly ? 'local' : 'queued'
        )
        if (!voice && !file && !answer && !listFiles) observeLocation(store, id, content)
        if (!answer && store.get("SELECT value FROM settings WHERE key='portrait'")?.value === 'off')
          run('INSERT OR IGNORE INTO portrait_seen VALUES(?)', 'message:' + id)
        if (voice)
          run(
            'UPDATE messages SET voice=1,voiceParent=?,interrupted=? WHERE id=?',
            continuation?.parent ?? null,
            continuation?.interrupted ? 1 : 0,
            id
          )
        if (previewOnly && content)
          message('bot', '这份附件可直接在应用内预览，当前模型不能读取其内容。', null, 'local', id)
        else if (listFiles) {
          const files = all('SELECT id FROM files ORDER BY rowid DESC LIMIT 20')
          if (!files.length) message('bot', '还没有文件。', null, 'local', id)
          for (const row of files.reverse()) message('bot', '会话文件', row.id, 'local', id)
        } else if (answer)
          message(
            'bot',
            answer,
            null,
            'local',
            id,
            content === '/画像'
              ? card(
                  '个人记录',
                  [],
                  [
                    { label: '查看目标', value: '/目标' },
                    { label: '查看记录', value: '/记录' },
                  ]
                )
              : null
          )
      }
      run('INSERT INTO receipts VALUES(?,?)', requestId, id)
      return id
    })
    const suggestion = ahead.read()
    if (
      suggestion &&
      !file &&
      !content.startsWith('/') &&
      (!continuation?.parent || continuation.parent === suggestion.turnId)
    )
      suggestions.set(submitted, { ...suggestion, speech: ahead.speech() })
    ahead.clear()
    change()
    void next()
    return { accepted: true, id: submitted }
  }
  function stop() {
    transaction(() => {
      if (cancel()) message('system', '已停止回复，并取消等待中的消息。')
    })
    change()
  }
  function tick() {
    if (store.deliverDue()) change()
    background.tick()
  }
  tick()
  const timer = setInterval(tick, 5000)
  timer.unref()
  void next()
  return {
    send,
    stop,
    wait,
    snapshot,
    seen: background.seen,
    generation: () => generation,
    spoken(text, reply, continuation, requestId = randomUUID()) {
      if (closed) return
      const previous = get('SELECT messageId FROM receipts WHERE key=?', requestId)
      if (previous) return previous.messageId
      ahead.clear()
      const saved = transaction(() => {
        const id = message('user', text, null, 'done')
        run(
          'UPDATE messages SET voice=1,voiceParent=?,interrupted=? WHERE id=?',
          continuation?.parent ?? null,
          continuation?.interrupted ? 1 : 0,
          id
        )
        observeLocation(store, id, text)
        if (store.get("SELECT value FROM settings WHERE key='portrait'")?.value === 'off')
          run('INSERT OR IGNORE INTO portrait_seen VALUES(?)', 'message:' + id)
        message('bot', reply, null, null, id)
        run('INSERT INTO receipts VALUES(?,?)', requestId, id)
        return id
      })
      change()
      return saved
    },
    close() {
      closed = true
      ahead.clear()
      clearInterval(timer)
      background.close()
      active?.controller.abort()
      active = null
      change()
    },
  }
}
