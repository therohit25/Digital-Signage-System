import type { DeviceManifest, ManifestSchedule } from '@signage/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { activePlaylist } from './active-playlist';

const item = {
  mediaId: 'm',
  kind: 'image',
  contentType: 'image/png',
  sizeBytes: 1,
  sha256: 'x',
  durationSeconds: 5,
} as const;

function playing(at: string, schedules: Partial<ManifestSchedule>[], timezone = 'UTC'): string | undefined {
  const manifest: DeviceManifest = {
    revision: 'r',
    timezone,
    defaultPlaylistId: 'default',
    schedules: schedules.map((schedule) => ({
      playlistId: 'a',
      startDate: '2026-06-10',
      endDate: '2026-06-12',
      days: [1, 2, 3, 4, 5, 6, 7],
      startTime: '09:00',
      endTime: '17:00',
      ...schedule,
    })),
    playlists: [
      { id: 'default', items: [item] },
      { id: 'a', items: [item] },
      { id: 'b', items: [item] },
      { id: 'empty', items: [] },
    ],
  };
  return activePlaylist(manifest, new Date(at))?.id;
}

describe('activePlaylist', () => {
  it.each([
    ['2026-06-09T12:00Z', 'default'],
    ['2026-06-10T08:59:59Z', 'default'],
    ['2026-06-10T09:00Z', 'a'],
    ['2026-06-11T12:00Z', 'a'],
    ['2026-06-12T16:59:59Z', 'a'],
    ['2026-06-12T17:00Z', 'default'],
    ['2026-06-13T12:00Z', 'default'],
  ])('applies daily between two times: %s', (at, expected) => {
    expect(playing(at, [{}])).toBe(expected);
  });

  it.each([
    ['2026-06-10T01:00Z', 'default'],
    ['2026-06-10T22:00Z', 'a'],
    ['2026-06-11T01:59Z', 'a'],
    ['2026-06-11T02:00Z', 'default'],
    ['2026-06-13T01:00Z', 'a'],
    ['2026-06-13T22:00Z', 'default'],
  ])('runs past midnight into the day after the last one: %s', (at, expected) => {
    expect(playing(at, [{ startTime: '22:00', endTime: '02:00' }])).toBe(expected);
  });

  // 5 June 2026 is a Friday.
  it.each([
    ['2026-06-05T12:00Z', 'a'],
    ['2026-06-06T12:00Z', 'default'],
    ['2026-06-07T12:00Z', 'a'],
    ['2026-06-08T12:00Z', 'default'],
  ])('applies on the chosen weekdays only: %s', (at, expected) => {
    expect(playing(at, [{ startDate: '2026-06-01', days: [5, 7] }])).toBe(expected);
  });

  it('counts the hours after midnight to the weekday before', () => {
    const night = [{ startDate: '2026-06-01', days: [5], startTime: '22:00', endTime: '02:00' }];
    expect(playing('2026-06-05T01:00Z', night)).toBe('default');
    expect(playing('2026-06-05T23:00Z', night)).toBe('a');
    expect(playing('2026-06-06T01:00Z', night)).toBe('a');
    expect(playing('2026-06-06T23:00Z', night)).toBe('default');
  });

  it('covers whole days when both times are the same', () => {
    const allDay = [{ startTime: '00:00', endTime: '00:00' }];
    expect(playing('2026-06-10T00:00Z', allDay)).toBe('a');
    expect(playing('2026-06-12T23:59Z', allDay)).toBe('a');
    expect(playing('2026-06-13T00:00Z', allDay)).toBe('default');
  });

  it('continues without an end date', () => {
    expect(playing('2030-01-01T12:00Z', [{ endDate: null }])).toBe('a');
  });

  it('uses the time zone of the location, also when the clocks change', () => {
    // 09:00 in India is 03:30 UTC.
    expect(playing('2026-06-10T03:29Z', [{}], 'Asia/Kolkata')).toBe('default');
    expect(playing('2026-06-10T03:30Z', [{}], 'Asia/Kolkata')).toBe('a');
    // New York moves its clocks on 8 March 2026: 09:00 is 14:00 UTC before and 13:00 UTC after.
    const march = [{ startDate: '2026-03-07', endDate: '2026-03-09' }];
    expect(playing('2026-03-07T13:30Z', march, 'America/New_York')).toBe('default');
    expect(playing('2026-03-08T13:30Z', march, 'America/New_York')).toBe('a');
  });

  it('prefers the first schedule that applies', () => {
    const at = '2026-06-10T12:00Z';
    expect(playing(at, [{ playlistId: 'b' }, {}])).toBe('b');
    expect(playing(at, [{ playlistId: 'b', startTime: '13:00' }, {}])).toBe('a');
  });

  it('passes over empty and unknown playlists', () => {
    expect(playing('2026-06-10T12:00Z', [{ playlistId: 'empty' }, { playlistId: 'gone' }, {}])).toBe('a');
  });

  it('falls back to the time zone of the TV when it does not know the one given', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const allDay = [{ startDate: '2026-01-01', endDate: null, startTime: '00:00', endTime: '00:00' }];
    expect(playing('2026-06-10T12:00Z', allDay, 'Mars/Base')).toBe('a');
  });
});
