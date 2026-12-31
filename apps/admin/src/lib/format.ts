export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** For example `0:05` or `1:02:30`. */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const parts = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const [first, ...rest] = parts[0] === 0 ? parts.slice(1) : parts;
  return [first, ...rest.map((part) => String(part).padStart(2, '0'))].join(':');
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** For example `Mon to Fri` or `Sat, Sun`. Expects days in ascending order. */
export function formatWeekdays(days: number[]): string {
  const names = days.map((day) => WEEKDAYS[day - 1]);
  if (days.length === 7) return 'Every day';
  const consecutive = days.every((day, index) => day === days[0]! + index);
  return consecutive && days.length > 2 ? `${names[0]} to ${names.at(-1)}` : names.join(', ');
}

/** For example `3 d 4 h`, `2 h 5 min` or `under 1 min`. */
export function formatTimeSpan(milliseconds: number): string {
  const minutes = Math.floor(milliseconds / 60_000);
  const [days, hours] = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24];
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes % 60} min`;
  return minutes > 0 ? `${minutes} min` : 'under 1 min';
}

/** `2026-12-24` as `24 Dec 2026`. */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
