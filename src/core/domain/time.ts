export const APP_TIMEZONE = 'Asia/Shanghai';

export function nowIso() {
  return new Date().toISOString();
}

export function dateKeyInTimeZone(
  input: Date | string | number,
  timeZone = APP_TIMEZONE
): string {
  const date = input instanceof Date ? input : new Date(input);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function todayKey(timeZone = APP_TIMEZONE) {
  return dateKeyInTimeZone(new Date(), timeZone);
}

export function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function dateFromKeyAtNoon(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00+08:00`);
}

export function isValidDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

/** 不依赖设备语言包，Android Hermes 上也固定显示中文日期。 */
export function formatDateLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const [, month, day] = dateKey.split('-').map(Number);
  if (!Number.isFinite(date.getTime()) || !Number.isFinite(month)) return dateKey;
  return `${month}月${day}日${WEEKDAY_LABELS[date.getUTCDay()]}`;
}

export function formatDateShort(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  if (!month || !day) return dateKey;
  return `${Number(month)}月${Number(day)}日`;
}

export function formatTimeOfDay(iso: string, timeZone = APP_TIMEZONE): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function formatTimeWithSeconds(iso: string, timeZone = APP_TIMEZONE): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function secondsBetween(startIso: string, endIso: string): number {
  const diff = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(diff)) return 0;
  return Math.max(0, Math.floor(diff / 1000));
}

/** 计时时钟用：1:02:03 或 02:03 */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** 汇总展示用：1 小时 5 分 / 23 分 / 45 秒 */
export function formatDurationSummary(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours} 小时 ${minutes} 分`;
  if (minutes > 0) return `${minutes} 分`;
  return `${safe} 秒`;
}

export function formatTimerRange(startIso: string, endIso: string): string {
  return `${formatTimeOfDay(startIso)}–${formatTimeOfDay(endIso)}`;
}
