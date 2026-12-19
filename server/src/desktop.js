// Standalone snapshot of Tokeny single-assistant utilities.
export function nextBotScheduledRunAt(anchor, intervalMs, now) {
    return anchor > now ? anchor : anchor + (Math.floor((now - anchor) / intervalMs) + 1) * intervalMs;
}
const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
/** Format a timestamp as RFC 3339 local ISO-8601 with numeric offset (e.g. 2026-12-18T00:05:09+08:00). */
export function formatLocalIsoWithOffset(ms, includeSeconds = true) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    const offsetMinutes = -d.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absOffset = Math.abs(offsetMinutes);
    const offset = `${sign}${pad(Math.floor(absOffset / 60))}:${pad(absOffset % 60)}`;
    const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const timePart = includeSeconds
        ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
        : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return `${datePart}T${timePart}${offset}`;
}
export function formatLocalTriggerTime(ms) {
    const d = new Date(ms);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return `${formatLocalIsoWithOffset(ms, false)} ${WEEKDAYS_ZH[d.getDay()]}（${timeZone}）`;
}
const active = new Set();
/** Prevent duplicate admission of the same automatic execution. */
export function acquireBotAutomaticSlot(id) {
    if (active.has(id))
        return null;
    active.add(id);
    return () => { active.delete(id); };
}
export const escapedLike = (value) => value.replace(/[\\%_]/g, '\\$&');
