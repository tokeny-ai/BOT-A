/** 与 PC src/components/bot/botChatTime.ts 一致：相邻消息间隔 ≥ 5 分钟或跨天才显示时间分隔。 */
const TIME_SEPARATOR_GAP = 5 * 60_000;

const sameLocalDay = (first: Date, second: Date) =>
  first.getFullYear() === second.getFullYear() &&
  first.getMonth() === second.getMonth() &&
  first.getDate() === second.getDate();

export function shouldShowBotChatTime(
  timestamp: number,
  previousTimestamp?: number,
): boolean {
  return (
    previousTimestamp === undefined ||
    timestamp - previousTimestamp >= TIME_SEPARATOR_GAP ||
    !sameLocalDay(new Date(timestamp), new Date(previousTimestamp))
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatBotChatTime(timestamp: number, now = Date.now()): string {
  const date = new Date(timestamp);
  const today = new Date(now);
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (sameLocalDay(date, today)) return time;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameLocalDay(date, yesterday)) return `昨天 ${time}`;
  const day = `${date.getMonth() + 1}月${date.getDate()}日`;
  return `${
    date.getFullYear() !== today.getFullYear() ? `${date.getFullYear()}年` : ''
  }${day} ${time}`;
}
