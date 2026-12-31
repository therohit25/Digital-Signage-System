import type { DeviceManifest, ManifestItem } from '@signage/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type ContentStore, StorageFullError } from './content-store';
import { ContentSync } from './content-sync';

const item = (name: string): ManifestItem => ({
  mediaId: `media-${name}`,
  kind: 'image',
  contentType: 'image/png',
  sizeBytes: 100,
  sha256: name,
  durationSeconds: 5,
});
const manifest = (revision: string, ...files: string[]): DeviceManifest => ({
  revision,
  timezone: 'UTC',
  defaultPlaylistId: 'p',
  schedules: [],
  // One playlist per file, because files of every playlist have to be stored.
  playlists: files.map((file) => ({ id: file, items: [item(file)] })),
});

class MemoryStore implements ContentStore {
  manifest: DeviceManifest | null = null;
  files = new Map<string, Blob>();
  loadManifest = async () => this.manifest;
  saveManifest = async (value: DeviceManifest) => void (this.manifest = value);
  fileHashes = async () => new Set(this.files.keys());
  getFile = async (sha256: string) => this.files.get(sha256) ?? null;
  putFile = async (sha256: string, file: Blob) => void this.files.set(sha256, file);
  deleteFilesExcept = async (keep: Set<string>) => {
    [...this.files.keys()].filter((key) => !keep.has(key)).forEach((key) => this.files.delete(key));
  };
  clear = async () => {
    this.manifest = null;
    this.files.clear();
  };
}

function setup(store = new MemoryStore()) {
  const server = { manifest: manifest('p:1', 'a', 'b') };
  const api = {
    manifest: vi.fn(async () => server.manifest),
    mediaUrl: vi.fn(async (mediaId: string) => ({ url: mediaId, expiresAt: '' })),
  };
  const download = vi.fn(async (_url: string, _item: ManifestItem) => new Blob(['x']));
  const freeSpace = vi.fn<() => Promise<number | null>>(async () => null);
  const sync = new ContentSync({ store, download, freeSpace });
  /** Sends a request and waits until the work is done. */
  const request = async (revision: string | null) => {
    sync.request(api, revision);
    await settle();
  };
  return { store, server, api, download, freeSpace, sync, request };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const downloaded = (download: ReturnType<typeof setup>['download']) => download.mock.calls.map(([url]) => url);

describe('ContentSync', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('activates a playlist only after every file is stored', async () => {
    const { sync, download, request, store } = setup();
    let release = (_file: Blob) => {};
    download.mockResolvedValueOnce(new Blob(['x']));
    download.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await request('p:1');
    expect(sync.getState()).toEqual({ manifest: null, download: { done: 1, total: 2 }, problem: null });
    expect(store.manifest).toBeNull();

    release(new Blob(['x']));
    await settle();
    expect(sync.getState()).toMatchObject({ manifest: { revision: 'p:1' }, download: null });
    expect(store.manifest?.revision).toBe('p:1');
  });

  it('does nothing while the revision stays the same', async () => {
    const { api, download, request } = setup();
    await request('p:1');
    await request('p:1');
    expect(api.manifest).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(2);
  });

  it('downloads only new files, each once, and then deletes old ones', async () => {
    const { server, download, request, store } = setup();
    await request('p:1');
    download.mockClear();
    server.manifest = manifest('p:2', 'b', 'c', 'c');
    await request('p:2');
    expect(downloaded(download)).toEqual(['media-c']);
    expect([...store.files.keys()].sort()).toEqual(['b', 'c']);
  });

  it('keeps the old playlist and its files when a download fails, then resumes', async () => {
    const { sync, server, download, request, store } = setup();
    await request('p:1');
    server.manifest = manifest('p:2', 'c', 'd');
    download.mockResolvedValueOnce(new Blob(['x'])).mockRejectedValueOnce(new Error('damaged'));
    await request('p:2');
    expect(sync.getState()).toMatchObject({ manifest: { revision: 'p:1' }, problem: 'download_failed' });
    expect([...store.files.keys()].sort()).toEqual(['a', 'b', 'c']);

    download.mockClear();
    await request('p:2');
    expect(downloaded(download)).toEqual(['media-d']);
    expect(sync.getState()).toMatchObject({ manifest: { revision: 'p:2' }, problem: null });
    expect([...store.files.keys()].sort()).toEqual(['c', 'd']);
  });

  it('reports a lack of space before and during downloads, and keeps playing', async () => {
    const { sync, server, download, freeSpace, request, store } = setup();
    await request('p:1');
    server.manifest = manifest('p:2', 'c');
    freeSpace.mockResolvedValueOnce(99);
    download.mockClear();
    await request('p:2');
    expect(download).not.toHaveBeenCalled();
    expect(sync.getState()).toMatchObject({ manifest: { revision: 'p:1' }, problem: 'storage_full' });

    vi.spyOn(store, 'putFile').mockRejectedValueOnce(new StorageFullError());
    await request('p:2');
    expect(sync.getState()).toMatchObject({ manifest: { revision: 'p:1' }, problem: 'storage_full' });
  });

  it('clears a problem when the old playlist is assigned again', async () => {
    const { sync, server, download, request } = setup();
    await request('p:1');
    server.manifest = manifest('p:2', 'c');
    download.mockRejectedValueOnce(new Error('damaged'));
    await request('p:2');
    await request('p:1');
    expect(sync.getState()).toMatchObject({ manifest: { revision: 'p:1' }, problem: null });
  });

  it('abandons a download that a newer playlist has replaced', async () => {
    const { sync, server, api, download, request, store } = setup();
    let release = (_file: Blob) => {};
    download.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await request('p:1');
    server.manifest = manifest('p:2', 'c');
    sync.request(api, 'p:2');
    release(new Blob(['x']));
    await settle();
    expect(downloaded(download)).toEqual(['media-a', 'media-c']);
    expect(sync.getState().manifest?.revision).toBe('p:2');
    expect([...store.files.keys()]).toEqual(['c']);
  });

  it('resumes the stored playlist without a network', async () => {
    const { store, request } = setup();
    await request('p:1');
    const restarted = setup(store);
    await restarted.sync.restore();
    expect(restarted.sync.getState().manifest?.revision).toBe('p:1');
    expect(restarted.api.manifest).not.toHaveBeenCalled();
  });

  it('downloads files again that the browser has thrown away', async () => {
    const { store, request } = setup();
    await request('p:1');
    store.files.delete('a');
    const restarted = setup(store);
    await restarted.sync.restore();
    await restarted.request('p:1');
    expect(downloaded(restarted.download)).toEqual(['media-a']);

    store.files.delete('b');
    restarted.sync.reportMissingFile();
    await restarted.request('p:1');
    expect(downloaded(restarted.download)).toEqual(['media-a', 'media-b']);
  });

  it('fetches the manifest and missing files again when told to', async () => {
    const { sync, api, store, download, request } = setup();
    await request('p:1');
    store.files.delete('b');
    download.mockClear();
    sync.recheck();
    await request('p:1');
    expect(api.manifest).toHaveBeenCalledTimes(2);
    expect(downloaded(download)).toEqual(['media-b']);
    await request('p:1');
    expect(api.manifest).toHaveBeenCalledTimes(2);
  });

  it('downloads everything again after clearing', async () => {
    const { sync, download, request } = setup();
    await request('p:1');
    download.mockClear();
    void sync.clear();
    await request('p:1');
    expect(downloaded(download)).toEqual(['media-a', 'media-b']);
    expect(sync.getState().manifest?.revision).toBe('p:1');
  });

  it('empties the TV when no playlist is assigned', async () => {
    const { sync, api, request, store } = setup();
    await request('p:1');
    await request(null);
    expect(sync.getState().manifest).toMatchObject({ revision: null, playlists: [] });
    expect(store.files.size).toBe(0);
    expect(api.manifest).toHaveBeenCalledTimes(1);
  });

  it('forgets everything on unpairing, even in the middle of a download', async () => {
    const { sync, download, request, store } = setup();
    let release = (_file: Blob) => {};
    download.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await request('p:1');
    void sync.clear();
    release(new Blob(['x']));
    await settle();
    expect(sync.getState()).toEqual({ manifest: null, download: null, problem: null });
    expect(store.manifest).toBeNull();
    expect(store.files.size).toBe(0);
  });
});
