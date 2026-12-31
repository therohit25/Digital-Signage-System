import type { ManifestItem, MediaKind } from '@signage/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaybackEngine } from './playback-engine';

const make = (kind: MediaKind) => (name: string, durationSeconds = 10): ManifestItem => ({
  mediaId: name,
  kind,
  contentType: kind === 'video' ? 'video/mp4' : 'image/png',
  sizeBytes: 1,
  sha256: name,
  durationSeconds,
});
const image = make('image');
const video = make('video');

function setup() {
  const missing = new Set<string>();
  const open = new Set<string>();
  let count = 0;
  const onMissingFile = vi.fn();
  const engine = new PlaybackEngine({
    openFile: async ({ sha256 }) => {
      if (missing.has(sha256)) return null;
      const url = `${sha256}#${++count}`;
      open.add(url);
      return url;
    },
    closeFile: (url) => void open.delete(url),
    onMissingFile,
  });
  const showing = () => engine.getState().current?.item.mediaId ?? null;
  const id = () => engine.getState().current!.id;
  return { engine, missing, open, onMissingFile, showing, id };
}

const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('PlaybackEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows images for their duration, videos until they end, and loops', async () => {
    const { engine, showing, id } = setup();
    engine.play([image('a', 5), video('v'), image('b', 3)]);
    await advance(0);
    expect(showing()).toBe('a');
    await advance(4_999);
    expect(showing()).toBe('a');
    await advance(1);
    expect(showing()).toBe('v');
    for (let i = 0; i < 10; i += 1) {
      await advance(10_000);
      engine.progressed(id());
    }
    expect(showing()).toBe('v');
    engine.ended(id());
    await advance(0);
    expect(showing()).toBe('b');
    await advance(3_000);
    expect(showing()).toBe('a');
  });

  it('loads the next image in advance, but never a second video', async () => {
    const { engine, id } = setup();
    engine.play([video('v'), image('a'), video('w')]);
    await advance(0);
    const preloaded = engine.getState().next;
    expect(preloaded?.item.mediaId).toBe('a');
    engine.ended(id());
    await advance(0);
    expect(engine.getState().current).toBe(preloaded);
    expect(engine.getState().next).toBeNull();
  });

  it('keeps an image underneath the next item, but not a video', async () => {
    const { engine, id } = setup();
    engine.play([image('a', 1), video('v')]);
    await advance(1_000);
    expect(engine.getState().previous?.item.mediaId).toBe('a');
    engine.ended(id());
    await advance(0);
    expect(engine.getState()).toMatchObject({ previous: null, current: { item: { mediaId: 'a' } } });
  });

  it('restarts a single video, and leaves a single image alone', async () => {
    const { engine, id, showing } = setup();
    engine.play([video('v')]);
    await advance(0);
    const first = id();
    engine.ended(first);
    await advance(0);
    expect(showing()).toBe('v');
    expect(id()).not.toBe(first);

    engine.play([image('a', 1)]);
    await advance(0);
    const only = id();
    await advance(60_000);
    expect(id()).toBe(only);
  });

  it('skips a video that fails or stops making progress', async () => {
    const { engine, id, showing } = setup();
    engine.play([video('broken'), video('stuck'), image('a')]);
    await advance(0);
    engine.failedToPlay(id());
    await advance(0);
    expect(showing()).toBe('stuck');
    engine.progressed(id());
    await advance(14_999);
    expect(showing()).toBe('stuck');
    await advance(1);
    expect(showing()).toBe('a');
  });

  it('skips a missing file and reports it', async () => {
    const { engine, missing, onMissingFile, showing } = setup();
    missing.add('gone');
    engine.play([image('gone'), image('a')]);
    await advance(0);
    expect(showing()).toBe('a');
    expect(onMissingFile).toHaveBeenCalled();
  });

  it('ignores a preloaded image that turns out to be broken until its turn', async () => {
    const { engine, showing } = setup();
    engine.play([image('a', 1), image('broken', 1), image('b', 1)]);
    await advance(0);
    engine.failedToPlay(engine.getState().next!.id);
    expect(showing()).toBe('a');
    expect(engine.getState().next).toBeNull();
  });

  it('shows a fallback when nothing plays, and tries again later', async () => {
    const { engine, missing, showing } = setup();
    missing.add('a').add('b');
    engine.play([image('a'), image('b')]);
    await advance(0);
    expect(engine.getState()).toMatchObject({ current: null, failed: true });
    missing.clear();
    await advance(30_000);
    expect(showing()).not.toBeNull();
    expect(engine.getState().failed).toBe(false);
  });

  it('switches to a new playlist at once and ignores late events of the old one', async () => {
    const { engine, id, showing } = setup();
    engine.play([video('old')]);
    await advance(0);
    const old = id();
    engine.play([image('new', 5), image('second', 5)]);
    expect(showing()).toBe('old');
    await advance(0);
    expect(showing()).toBe('new');
    engine.ended(old);
    engine.failedToPlay(old);
    await advance(0);
    expect(showing()).toBe('new');
  });

  it('releases every file it no longer shows', async () => {
    const { engine, open } = setup();
    engine.play([image('a', 1), image('b', 1), image('c', 1)]);
    await advance(100_000);
    expect(open.size).toBeLessThanOrEqual(3);
    // Replaced while the first file is still loading.
    engine.play([image('x')]);
    engine.play([image('y')]);
    await advance(0);
    engine.play([]);
    await advance(0);
    expect(open.size).toBe(0);
    expect(engine.getState().current).toBeNull();
  });
});
