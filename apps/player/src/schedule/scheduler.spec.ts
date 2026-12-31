import type { DeviceManifest } from '@signage/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from './clock';
import { Scheduler } from './scheduler';

const playlist = (id: string, sha256 = id) => ({
  id,
  items: [
    { mediaId: id, kind: 'image', contentType: 'image/png', sizeBytes: 1, sha256, durationSeconds: 5 } as const,
  ],
});
const manifest = (change: Partial<DeviceManifest> = {}): DeviceManifest => ({
  revision: 'r',
  timezone: 'UTC',
  defaultPlaylistId: 'day',
  schedules: [
    { playlistId: 'lunch', startDate: '2026-06-10', endDate: null, days: [3], startTime: '12:00', endTime: '13:00' },
  ],
  playlists: [playlist('day'), playlist('lunch')],
  ...change,
});

function setup() {
  const played: (string | undefined)[] = [];
  const clock = new Clock();
  const scheduler = new Scheduler(clock.now, (next) => played.push(next?.id));
  return { played, clock, scheduler };
}

describe('Scheduler', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    vi.useFakeTimers({ now: new Date('2026-06-10T11:58:30Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('switches on the minute and back again', () => {
    const { played, scheduler } = setup();
    scheduler.setManifest(manifest());
    vi.advanceTimersByTime(89_999);
    expect(played).toEqual(['day']);
    vi.advanceTimersByTime(1);
    expect(played).toEqual(['day', 'lunch']);
    vi.advanceTimersByTime(60 * 60_000);
    expect(played).toEqual(['day', 'lunch', 'day']);
  });

  it('does not restart the playlist when something else changes', () => {
    const { played, scheduler } = setup();
    scheduler.setManifest(manifest());
    scheduler.setManifest(manifest({ revision: 's', playlists: [playlist('day'), playlist('lunch', 'new')] }));
    expect(played).toEqual(['day']);
    scheduler.setManifest(manifest({ revision: 't', playlists: [playlist('day', 'new'), playlist('lunch')] }));
    expect(played).toEqual(['day', 'day']);
  });

  it('stops when the manifest is gone', () => {
    const { played, scheduler } = setup();
    scheduler.setManifest(manifest());
    scheduler.setManifest(null);
    vi.advanceTimersByTime(10 * 60_000);
    expect(played).toEqual(['day', undefined]);
  });

  it('follows the server when the clock of the TV is wrong, also after a restart', () => {
    const { played, clock, scheduler } = setup();
    scheduler.setManifest(manifest());
    expect(clock.sync('2026-06-10T11:58:33Z')).toBe(false);
    expect(clock.sync('')).toBe(false);
    expect(clock.sync('2026-06-10T12:30:00Z')).toBe(true);
    scheduler.refresh();
    expect(played).toEqual(['day', 'lunch']);

    const restarted = setup();
    restarted.scheduler.setManifest(manifest());
    expect(restarted.played).toEqual(['lunch']);
  });
});
