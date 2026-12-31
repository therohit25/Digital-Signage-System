import type { DeviceManifest, ManifestPlaylist, ScheduleWindow } from '@signage/shared-types';

/** Date and time as a clock on the wall shows them. Both compare correctly as text. */
interface LocalTime {
  date: string;
  time: string;
}

/**
 * The first schedule that applies wins, else the default playlist. Schedules with an empty
 * playlist are passed over, so that they do not blank the screen.
 */
export function activePlaylist(manifest: DeviceManifest, now: Date): ManifestPlaylist | null {
  const byId = (id: string | null) => manifest.playlists.find((playlist) => playlist.id === id);
  const local = localTime(now, manifest.timezone);
  for (const schedule of manifest.schedules) {
    const playlist = byId(schedule.playlistId);
    if (playlist?.items.length && applies(schedule, local)) return playlist;
  }
  return byId(manifest.defaultPlaylistId) ?? null;
}

function applies(schedule: ScheduleWindow, { date, time }: LocalTime): boolean {
  const { startDate, endDate, days, startTime, endTime } = schedule;
  const startsOn = (day: string) =>
    day >= startDate && (endDate === null || day <= endDate) && days.includes(weekday(day));
  if (startTime < endTime) return startsOn(date) && time >= startTime && time < endTime;
  // Runs past midnight, so the early hours belong to the day before.
  return (startsOn(date) && time >= startTime) || (startsOn(dayBefore(date)) && time < endTime);
}

function localTime(now: Date, timezone: string): LocalTime {
  const parts = formatter(timezone).formatToParts(now);
  const part = (name: Intl.DateTimeFormatPartTypes) =>
    parts.find(({ type }) => type === name)?.value ?? '';
  // Older browsers write midnight as 24.
  const hour = part('hour') === '24' ? '00' : part('hour');
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${hour}:${part('minute')}`,
  };
}

function formatter(timeZone: string | undefined): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (error) {
    if (timeZone === undefined) throw error;
    // An old browser may not know the zone. The TV's own setting is the best guess left.
    console.error(`Unknown time zone ${timeZone}:`, error);
    return formatter(undefined);
  }
}

/** 1 is Monday, 7 is Sunday. */
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

function dayBefore(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}
