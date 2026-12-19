import type { Message } from './api';

export const isPhoto = (m: Message) =>
  m.role === 'bot' &&
  !!m.fileId &&
  m.content !== '会话文件' &&
  ['image/jpeg', 'image/png', 'image/webp'].includes(m.mime || '');

export function photoSource(m: Message) {
  const action = m.surface
    ?.flatMap(s => s.updateComponents?.components || [])
    .find(n => n.action?.event?.name === 'source')?.action?.event;
  const url = m.photoSource ?? action?.context?.value;
  return url && /^https:\/\/[^/?#\s]+(?:[/?#]|$)/i.test(url) ? url : undefined;
}

function caption(m: Message) {
  if (!m.name) return m.content;
  if (m.content === '附件 · ' + m.name || m.content === m.name) return '';
  // Early deliveries appended a filename to the partial-download notice.
  return m.content.endsWith('。' + m.name)
    ? m.content.slice(0, -m.name.length)
    : m.content;
}

export type AlbumPhoto = { message: Message; data?: string };
export type OpenFile = (
  message: Message,
  data?: string,
  album?: AlbumPhoto[],
) => void;

export type Row = { message: Message; photos?: Message[] };
// Group only adjacent pictures in a single answer. Preserve independent captions,
// non-source controls, documents and the file library.
export function presentation(messages: Message[]) {
  const rows: Row[] = [];
  for (const m of messages) {
    const nodes = m.surface?.flatMap(s => s.updateComponents?.components || []);
    const sourceOnly =
      !nodes ||
      (nodes.some(n => n.text === '图片来源') &&
        nodes.every(
          n =>
            ['Card', 'Column', 'Text'].includes(n.component) ||
            n.action?.event?.name === 'source',
        ));
    if (!isPhoto(m) || m.options || m.canvas || !sourceOnly) {
      rows.push({ message: m });
      continue;
    }
    const text = caption(m);
    const prev = rows[rows.length - 1];
    if (
      !text &&
      prev?.photos &&
      prev.photos.length < 3 &&
      prev.message.replyTo === m.replyTo
    ) {
      prev.photos.push(m);
    } else
      rows.push({
        message: { ...m, content: text, surface: undefined },
        photos: [m],
      });
  }
  return rows;
}
