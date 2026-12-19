import { formatLocalIsoWithOffset } from './desktop.js'

// Only strip the old, machine-generated line header. Preserve dates in prose,
// reminders, Markdown links and anything the user wrote. No database rewrite.
const stamp =
  /^[ \t]*[\[【]\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?[+-]\d\d:\d\d[ \t]+周[日一二三四五六][（(][A-Za-z0-9_/+.-]+[）)][\]】][ \t]*(?:\r?\n)?/gm
export function cleanReply(text) {
  if (typeof text !== 'string') return text
  // Never replay private renderer scaffolding, including from earlier releases.
  // Preserve ordinary JSON/code examples and user messages.
  const clean = text
    .replace(stamp, '')
    .replace(/\s*口头提到过“[^”\n]{1,300}”(?:，当时讲到[^。\n]{1,70})?。?/gu, '')
    .replace(/\s*[\[【](?:同一条回复展示的内容|本轮语音讲解)[\]】][\s\S]*/u, '')
  if (
    /^\s*(?:\x60\x60\x60(?:json)?\s*)?(?:\[\s*\{\s*"type"\s*:\s*"(?:bars|stats|list|path|photos|choices|table)"|\{\s*"lead"\s*:\s*"[^"]*"\s*,\s*"blocks"\s*:)/.test(
      clean
    )
  )
    return '这次图文没有正常生成。'
  return clean || (text.includes('同一条回复展示的内容') ? '这次图文没有正常生成。' : '')
}

// Compatibility with unstructured voice output. A label must occupy its
// own trailing line. Never split quoted examples, prose, code or user input.
export function voiceParts(value) {
  const text = cleanReply(value || '').trim()
  if (!text || text.includes('```')) return { text }
  const match =
    /(?:^|\r?\n)[ \t]*(?:\*\*)?(?:口述(?:稿)?|语音(?:讲解|回复|播报|稿)?|say)[ \t]*(?:\*\*)?[：:][ \t]*(?:\*\*)?([^\r\n]{1,500})$/iu.exec(
      text
    )
  if (!match) return { text }
  const cue = match[1].trim()
  const screen = text
    .slice(0, match.index)
    .trim()
    .replace(/^(?:屏幕(?:内容|文字)?|文字回复)[：:]\s*/u, '')
  return cue ? { text: screen || cue, cue } : { text }
}

// Old speech synthesis collapsed line breaks into spaces. Restore the
// boundary only in speech fields, never in ordinary screen text.
export function spokenText(value) {
  const parts = voiceParts(value?.replace(/([。！？!?])[ \t]+(?=口述(?:稿)?[：:])/u, '$1\n'))
  return parts.cue || parts.text
}

export function visibleRow(row) {
  if (row?.role === 'bot' && row.content)
    row.content = row.speech || row.narrated ? voiceParts(row.content).text : cleanReply(row.content)
  return row
}

// Keep clock metadata in the system context, separate from dialogue examples.
// Date boundaries retain "yesterday" vs "today" across resumed conversations.
export function clockContext(messages, now = Date.now()) {
  const time = formatLocalIsoWithOffset(now, false)
  const day = time.slice(0, 10)
  let prev = ''
  const changes = []
  for (const [i, item] of messages.entries()) {
    const d = formatLocalIsoWithOffset(item.timestamp, false).slice(0, 10)
    if (d !== prev) changes.push('第' + (i + 1) + '条起 ' + d)
    prev = d
  }
  const days =
    changes.length > 1 || (prev && prev !== day) ? '历史日期分界（按先后顺序）' + changes.join('，') : ''
  return [
    '内部时钟仅用来理解相对时间和安排提醒。当前当地时间 ' +
      day +
      ' ' +
      time.slice(11, 16) +
      ' 周' +
      '日一二三四五六'[new Date(now).getDay()] +
      '，时区 ' +
      Intl.DateTimeFormat().resolvedOptions().timeZone +
      '。',
    days,
    '直接说正文，禁止在回复前后加时钟、时区、日期标签或消息编号。闲聊无需报时。用户询问时间、日程、历史或需要核对日期时，正常给出所需的时间。',
  ]
    .filter(Boolean)
    .join('\n')
}
