import { acquireBotAutomaticSlot, nextBotScheduledRunAt, formatLocalIsoWithOffset } from './desktop.js'
import { card, getSetting, putSetting } from './bot-store.js'
import { runRain } from './rain.js'

export function tasks(store, runner, change) {
  const { all, get, run, transaction, message } = store,
    active = new Map()
  let closed = false
  run("UPDATE tasks SET state='ready',progress=0 WHERE profile='office' AND kind='work' AND state='running'")
  run("UPDATE tasks SET state='paused',result='重启中断，请核对进度后恢复。' WHERE state='running'")
  // One durable, dismissible notification per delivery. Existing tasks predate
  // deliveryId and must not re-notify the user during an upgrade.
  function visible() {
    return all(`SELECT t.id,t.title,t.state,t.progress,t.statusNote,t.deliveryId,m.content,m.created,m.replyTo,
      m.fileId,f.name,f.mime,length(f.data) AS size
      FROM tasks t LEFT JOIN messages m ON m.id=t.deliveryId LEFT JOIN files f ON f.id=m.fileId
      WHERE t.kind='work' AND (t.state IN ('ready','running') OR m.id IS NOT NULL)
      ORDER BY (m.id IS NOT NULL) DESC,t.updated DESC,t.id DESC LIMIT 32`).map(
      ({ id, title, state, progress, statusNote, deliveryId, ...item }) => ({
        id,
        title,
        state,
        progress,
        note:
          state === 'ready'
            ? '排队中'
            : state === 'waiting'
            ? '需要补充信息'
            : state === 'paused'
            ? '已暂停 · 查看原因'
            : statusNote,
        ...(deliveryId ? { delivery: { ...item, role: 'bot', id: deliveryId, workTitle: title } } : {}),
      })
    )
  }
  function seen(messageId) {
    if (run("UPDATE tasks SET deliveryId=NULL WHERE kind='work' AND deliveryId=?", messageId).changes)
      change()
  }
  function manage(args, work = false) {
    const action = args.action,
      now = Date.now()
    const scope = work ? "kind='work'" : "kind!='work'"
    if (action === 'list')
      return all(
        "SELECT id,title,kind,origin,priorTask,revision,artifactId,substr(prompt,1,1300) prompt,due,state,intervalMs,remaining,runCount,lastRun,statusNote,substr(result,1,800) AS result,json_extract(CASE WHEN profile='rain' AND json_valid(checkpoint) THEN checkpoint END,'$.lastAlertAt') AS lastAlertAt FROM tasks WHERE " +
          scope +
          (work ? '' : " AND state!='cancelled'") +
          ' ORDER BY updated DESC,id DESC LIMIT 24'
      ).map((t) => ({
        ...t,
        taskId: String(t.id),
        due: t.state === 'ready' && t.due ? formatLocalIsoWithOffset(t.due) : null,
        lastRun: t.lastRun ? formatLocalIsoWithOffset(t.lastRun) : null,
        lastAlertAt: t.lastAlertAt ? formatLocalIsoWithOffset(Date.parse(t.lastAlertAt), false) : null,
      }))
    const old = args.taskId ? get('SELECT * FROM tasks WHERE id=? AND ' + scope, args.taskId) : null
    if (action === 'create' || action === 'start') {
      const kind = work ? 'work' : args.kind || 'scheduled'
      if (!args.prompt?.trim()) throw Error('缺少任务目标')
      const due = work ? now : Date.parse(args.nextRunAt || '')
      if (!work && (!Number.isFinite(due) || due <= now || !/(Z|[+-]\d\d:\d\d)$/.test(args.nextRunAt)))
        throw Error('请指定未来时间和时区')
      const interval = (args.intervalMinutes || 0) * 60000
      if (interval > 0 && interval < 60000) throw Error('最短间隔一分钟')
      if (get("select count(*) n from tasks where state in ('ready','running','paused')").n >= 60)
        throw Error('活动任务已满')
      const prior =
        work && args.priorTask ? get("SELECT * FROM tasks WHERE kind='work' AND id=?", args.priorTask) : null
      if (args.priorTask && (!prior || prior.state !== 'done')) throw Error('需要指定已完成的原任务')
      const found =
        work && args.origin
          ? get("SELECT id FROM tasks WHERE kind='work' AND origin=? AND prompt=?", args.origin, args.prompt)
          : get(
              "SELECT id FROM tasks WHERE kind=? AND prompt=? AND abs(due-?)<30000 AND state IN ('running','ready')",
              kind,
              args.prompt,
              due
            )
      if (found) return { id: found.id, exists: true }
      const id = run(
        'INSERT INTO tasks(kind,title,prompt,due,intervalMs,remaining,created,updated,origin,priorTask,revision) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        kind,
        args.title || args.prompt.slice(0, 55),
        args.prompt,
        due,
        interval,
        work ? 1 : args.maxRuns ?? (interval || kind === 'loop' ? 1000 : 1),
        now,
        now,
        work ? args.origin || null : null,
        prior?.id || null,
        prior ? Number(prior.revision) + 1 : 1
      ).lastInsertRowid
      return { id, kind, state: 'ready', nextRunAt: formatLocalIsoWithOffset(due) }
    }
    if (!old) throw Error('请先列出已有任务，核实编号')
    if (action === 'status' || action === 'collect') {
      const view = { ...old, result: old.result.slice(-11000) }
      if (old.profile === 'office') delete view.checkpoint
      return view
    }
    if (action === 'cancel' || action === 'pause') {
      if (['done', 'cancelled'].includes(old.state)) throw Error('任务已经结束')
      active.get(old.id)?.abort()
      if (action === 'cancel' && old.profile === 'office')
        run("UPDATE tasks SET checkpoint='' WHERE id=?", old.id)
      run(
        'update tasks set state=?,deliveryId=NULL,updated=? where id=?',
        action === 'cancel' ? 'cancelled' : 'paused',
        now,
        old.id
      )
    } else {
      if (
        old.state === 'cancelled' ||
        (work && old.state === 'done') ||
        (old.state === 'running' && action !== 'message')
      )
        throw Error('当前状态不允许变更')
      if (action === 'message' && !args.prompt) throw Error('需要补充内容')
      if (old.state === 'running') active.get(old.id)?.abort()
      if (action === 'resume' && !['paused', 'waiting'].includes(old.state))
        throw Error('只能恢复暂停或等待中的任务')
      const due = args.nextRunAt ? Date.parse(args.nextRunAt) : Math.max(now, old.due)
      if (!Number.isFinite(due) || (args.nextRunAt && !/(Z|[+-]\d\d:\d\d)$/.test(args.nextRunAt)))
        throw Error('无效时间')
      let prompt =
        action === 'message'
          ? (old.prompt + '\n补充要求：' + args.prompt).slice(-18000)
          : args.prompt || old.prompt
      if (['office', 'text_file'].includes(old.profile) && (action === 'message' || action === 'resume')) {
        const spec = JSON.parse(old.prompt)
        if (action === 'message')
          spec.brief = spec.brief.slice(0, 12500) + '\n补充要求：' + args.prompt.slice(0, 4000)
        if (args.pages) spec.pages = args.pages
        prompt = JSON.stringify(spec)
      } else if (prompt !== old.prompt && old.profile)
        run("UPDATE tasks SET profile='',statusNote='' WHERE id=?", old.id)
      if (old.profile === 'office') {
        run(
          "UPDATE tasks SET result='',statusNote='',checkpoint=CASE WHEN prompt=? THEN checkpoint ELSE '' END WHERE id=?",
          prompt,
          old.id
        )
      }
      run(
        "UPDATE tasks SET title=?,prompt=?,state='ready',deliveryId=NULL,progress=0,due=?,remaining=?,intervalMs=?,updated=? WHERE id=?",
        args.title || old.title,
        prompt,
        due,
        args.maxRuns ?? Math.max(1, old.remaining),
        args.intervalMinutes != null ? args.intervalMinutes * 60000 : old.intervalMs,
        now,
        old.id
      )
    }
    return { id: old.id, state: get('SELECT state FROM tasks WHERE id=?', old.id).state }
  }
  async function fire(t) {
    const release = acquireBotAutomaticSlot(String(t.id))
    if (!release) return
    const controller = new AbortController()
    active.set(t.id, controller)
    let timedOut = false
    const limit = setTimeout(
      () => {
        timedOut = true
        controller.abort()
      },
      t.kind === 'work' ? 600000 : 170000
    )
    try {
      run("UPDATE tasks SET state='running',updated=? WHERE id=?", Date.now(), t.id)
      const schedule = {}
      if (t.profile === 'office') {
        schedule.saveDraft = (parts) => {
          controller.signal.throwIfAborted()
          run(
            "UPDATE tasks SET checkpoint=?,updated=? WHERE id=? AND state='running'",
            JSON.stringify({ version: 1, ...parts }),
            Date.now(),
            t.id
          )
        }
      }
      if (t.kind === 'work') {
        schedule.progress = (percent, note) => {
          controller.signal.throwIfAborted()
          const updated = run(
            "UPDATE tasks SET progress=max(progress,?), statusNote=?, updated=? WHERE id=? AND state='running'",
            Math.min(99, Math.max(1, Math.round(percent))),
            note.slice(0, 80),
            Date.now(),
            t.id
          )
          if (updated.changes) change()
        }
        schedule.progress(5, '梳理需求')
      }
      let result = ''
      try {
        result =
          t.profile === 'rain'
            ? await runRain(t, schedule, controller.signal)
            : await runner({
                store,
                job: { id: -t.id, content: t.prompt, background: t, schedule },
                signal: controller.signal,
                onChange: change,
                onText() {},
                manage,
              })
        if (t.kind === 'work' && (!result?.trim() || result.trim() === '[silent]'))
          throw Error('后台任务未返回结果')
        if (t.profile === 'recruit' && !schedule.checkpoint) throw Error('未完成基线核对')
      } catch (error) {
        // The two imported monitors explicitly request silent retries.
        if (!t.profile || !t.intervalMs || (controller.signal.aborted && !timedOut)) throw error
        result = ''
        schedule.note = '本轮未能核实，下次按原计划重试'
        delete schedule.checkpoint
      }
      if (closed) return
      if (!timedOut || !t.profile || t.profile === 'office') controller.signal.throwIfAborted()
      transaction(() => {
        const now = Date.now()
        const next =
          t.kind === 'loop' && schedule.delay
            ? now + schedule.delay * 1000
            : t.intervalMs
            ? nextBotScheduledRunAt(t.due, t.intervalMs, now)
            : null
        const state = schedule.wait ? 'waiting' : !schedule.stop && t.remaining > 1 && next ? 'ready' : 'done'
        const saved = run(
          "UPDATE tasks SET state=?,due=?,result=?,updated=?,remaining=remaining-1,runCount=runCount+1,lastRun=?,checkpoint=?,statusNote=? WHERE id=? AND state='running'",
          state,
          next || t.due,
          result || '',
          now,
          now,
          t.profile === 'office' ? '' : schedule.checkpoint ?? t.checkpoint,
          schedule.note || '',
          t.id
        )
        let deliveryId
        if (saved.changes && schedule.file) {
          const file = schedule.file
          const key = store.addFile(file.name, file.mime, file.data)
          run('UPDATE tasks SET artifactId=? WHERE id=?', key, t.id)
          const origin = t.origin || (t.profile === 'office' ? JSON.parse(t.prompt).origin : null)
          const parent = origin && get("SELECT id FROM messages WHERE role='user' AND id=?", origin)
          deliveryId = message('bot', result, key, null, parent?.id || null, {
            kind: 'work',
            title: t.title,
            url: schedule.source,
          })
        } else if (
          saved.changes &&
          result &&
          (t.kind === 'work' || t.profile || result !== t.result) &&
          result !== '[silent]'
        )
          deliveryId = message(
            'bot',
            result,
            null,
            null,
            (t.origin && get("SELECT id FROM messages WHERE role='user' AND id=?", t.origin)?.id) || null,
            t.kind === 'work'
              ? { kind: 'work', title: t.title }
              : card(t.title, [
                  state === 'ready'
                    ? '下次运行 ' + formatLocalIsoWithOffset(next, false)
                    : state === 'waiting'
                    ? '等待补充信息'
                    : '已完成',
                ])
          )
        if (deliveryId && t.kind === 'work')
          run(
            'UPDATE tasks SET deliveryId=?,progress=? WHERE id=?',
            deliveryId,
            state === 'done' ? 100 : 0,
            t.id
          )
      })
    } catch (error) {
      if (closed || (controller.signal.aborted && !timedOut)) return
      // Never expose raw provider text, document content or credentials.
      const step = get(
        "SELECT statusNote,progress,checkpoint<>'' saved FROM tasks WHERE id=? AND state='running'",
        t.id
      )
      if (!step) return
      const reason = timedOut
        ? '处理超时'
        : t.profile === 'office'
        ? error?.name === 'DocumentError'
          ? error.reason
          : step.progress >= 89
          ? '文件排版或保存失败'
          : '文档处理未完成'
        : '执行中断'
      const report = t.profile === 'office' ? (step.statusNote || '准备文档') + '时，' + reason : reason
      if (t.profile === 'office')
        console.warn(
          'office-failed',
          JSON.stringify({ id: t.id, progress: step.progress, reason, saved: !!step.saved })
        )
      if (
        run(
          "UPDATE tasks SET state='paused',result=?,statusNote=?,updated=? WHERE id=? AND state='running'",
          report,
          t.profile === 'office' ? report : '可以恢复重试',
          Date.now(),
          t.id
        ).changes
      ) {
        const text =
          '「' +
          t.title +
          '」' +
          report +
          '，已暂停。' +
          (t.profile === 'office' && step.saved ? '已保留进度，说“继续”就能接着做。' : '可以让我继续。')
        if (t.kind === 'work') {
          const id = message('bot', text, null, null, t.origin, { kind: 'work', title: t.title })
          run('UPDATE tasks SET deliveryId=? WHERE id=?', id, t.id)
        } else message('system', text)
      }
    } finally {
      clearTimeout(limit)
      release()
      active.delete(t.id)
      if (!closed) change()
    }
  }
  function tick() {
    if (closed || getSetting(store, 'automation', 'on') === 'off') return
    const now = Date.now()
    const today = Math.floor((now + 28800000) / 86400000)
    if (getSetting(store, 'day') !== String(today)) {
      putSetting(store, 'day', today)
      putSetting(store, 'runs', 0)
    }
    let count = Number(getSetting(store, 'runs', '0'))
    for (const t of all(
      "SELECT * FROM tasks WHERE state='ready' AND due<=? ORDER BY profile='office' DESC,due LIMIT 4",
      now
    )) {
      if (active.size >= 2) break
      if (count >= 60 && t.profile !== 'office') continue
      if (active.has(t.id)) continue
      if (t.profile !== 'office') putSetting(store, 'runs', ++count)
      void fire(t)
    }
    // Silent upkeep never publishes messages or starts a paid model.
    if (!active.size && now - Number(getSetting(store, 'maintenance', '0')) > 3600000) {
      putSetting(store, 'maintenance', now)
      run('DELETE FROM sessions WHERE expires<=?', now)
      run("DELETE FROM tasks WHERE state='cancelled' AND updated<?", now - 30 * 86400000)
      run('DELETE FROM tool_events WHERE started<?', now - 30 * 86400000)
    }
  }
  return {
    manage,
    visible,
    seen,
    tick,
    close() {
      closed = true
      for (const c of active.values()) c.abort()
    },
  }
}
