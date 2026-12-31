import type { ApiClient } from '@signage/api-client';
import type { DeviceManifest, ManifestItem, PlaybackProblem } from '@signage/shared-types';
import { type ContentStore, StorageFullError } from './content-store';

export type DownloadFile = (url: string, expected: ManifestItem) => Promise<Blob>;

type DeviceApi = Pick<ApiClient['device'], 'manifest' | 'mediaUrl'>;

export interface ContentState {
  /** What the TV may play now: every file in it is stored. */
  manifest: DeviceManifest | null;
  /** Files of the next manifest, while they are being downloaded. */
  download: { done: number; total: number } | null;
  problem: PlaybackProblem | null;
}

export interface ContentSyncOptions {
  store: ContentStore;
  download: DownloadFile;
  /** Free space in bytes, or null when the browser does not say. */
  freeSpace: () => Promise<number | null>;
}

const NOTHING: DeviceManifest = {
  revision: null,
  timezone: 'UTC',
  defaultPlaylistId: null,
  schedules: [],
  playlists: [],
};
const EMPTY: ContentState = { manifest: null, download: null, problem: null };

/**
 * Brings the TV's content up to date. The current manifest stays in use until every
 * file of the next one is stored and verified.
 */
export class ContentSync {
  private state = EMPTY;
  private readonly listeners = new Set<() => void>();
  private api: DeviceApi | null = null;
  /** The revision to synchronize to next. Undefined when there is nothing to do. */
  private wanted: string | null | undefined;
  /** True when files of the active manifest may be missing. */
  private incomplete = false;
  /** True when the manifest has to be fetched even if its revision is the same. */
  private refetch = false;
  /** Goes up when everything is cleared, which makes work in progress worthless. */
  private epoch = 0;
  /** Work runs strictly one after the other. */
  private work: Promise<void> = Promise.resolve();

  constructor(private readonly options: ContentSyncOptions) {}

  readonly getState = (): ContentState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Resumes the stored manifest, without needing a network. */
  restore(): Promise<void> {
    return this.enqueue(async (isCurrent) => {
      const manifest = await this.options.store.loadManifest();
      if (!manifest || !isCurrent()) return;
      this.incomplete = (await this.missingFiles(manifest)).length > 0;
      this.setState({ manifest });
    });
  }

  /** Called with every answer to a heartbeat, which also makes it the retry timer. */
  request(api: DeviceApi, revision: string | null): void {
    this.api = api;
    this.wanted = revision;
    void this.enqueue(async (isCurrent) => {
      // Already handled by an earlier entry in the queue.
      if (this.wanted === undefined) return;
      const target = this.wanted;
      this.wanted = undefined;
      await this.synchronize(target, isCurrent);
    });
  }

  /** The browser has thrown away a stored file. The next request downloads it again. */
  readonly reportMissingFile = (): void => {
    this.incomplete = true;
  };

  /** Makes the next request fetch the manifest and check the files again. */
  readonly recheck = (): void => {
    this.refetch = true;
    this.incomplete = true;
  };

  /** Forgets everything, for example when the TV is unpaired. */
  clear(): Promise<void> {
    this.epoch += 1;
    this.wanted = undefined;
    this.setState(EMPTY);
    return this.enqueue(() => this.options.store.clear());
  }

  private async synchronize(target: string | null, isCurrent: () => boolean): Promise<void> {
    const active = this.state.manifest;
    const upToDate = target === (active?.revision ?? null);
    if (upToDate && !this.incomplete && !this.state.problem) return;

    try {
      const next =
        target === null
          ? NOTHING
          : upToDate && active && !this.refetch
            ? active
            : await this.api!.manifest();
      if (!isCurrent()) return;

      const completed = await this.downloadMissing(next, active, isCurrent);
      if (!completed || !isCurrent()) return;

      if (next !== active) await this.options.store.saveManifest(next);
      if (!isCurrent()) return;
      this.incomplete = false;
      this.refetch = false;
      this.setState({ manifest: next, download: null, problem: null });
      await this.options.store.deleteFilesExcept(hashes(next));
    } catch (error) {
      if (!isCurrent()) return;
      console.error('Synchronization failed:', error);
      const problem = error instanceof StorageFullError ? 'storage_full' : 'download_failed';
      this.setState({ download: null, problem });
    }
  }

  /** False when a newer manifest makes the rest unnecessary. */
  private async downloadMissing(
    next: DeviceManifest,
    active: DeviceManifest | null,
    isCurrent: () => boolean,
  ): Promise<boolean> {
    const missing = await this.missingFiles(next);
    if (missing.length === 0) return true;

    // Leftovers of a manifest that was replaced before it was complete.
    await this.options.store.deleteFilesExcept(new Set([...hashes(next), ...hashes(active)]));
    const free = await this.options.freeSpace();
    if (free !== null && free < missing.reduce((sum, item) => sum + item.sizeBytes, 0)) {
      throw new StorageFullError();
    }

    const total = hashes(next).size;
    for (const [index, item] of missing.entries()) {
      if (!isCurrent()) return false;
      if (this.wanted !== undefined && this.wanted !== next.revision) {
        this.setState({ download: null });
        return false;
      }
      this.setState({ download: { done: total - missing.length + index, total } });
      const { url } = await this.api!.mediaUrl(item.mediaId);
      const file = await this.options.download(url, item);
      if (!isCurrent()) return false;
      await this.options.store.putFile(item.sha256, file);
    }
    return true;
  }

  /** Each file once, even if playlists repeat it. */
  private async missingFiles(manifest: DeviceManifest): Promise<ManifestItem[]> {
    const known = await this.options.store.fileHashes();
    return itemsOf(manifest).filter(({ sha256 }) => !known.has(sha256) && known.add(sha256));
  }

  private enqueue(action: (isCurrent: () => boolean) => Promise<void>): Promise<void> {
    const { epoch } = this;
    this.work = this.work
      .then(() => action(() => this.epoch === epoch))
      .catch((error: unknown) => console.error('Stored content is not accessible:', error));
    return this.work;
  }

  private setState(change: Partial<ContentState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

const itemsOf = (manifest: DeviceManifest) => manifest.playlists.flatMap(({ items }) => items);

const hashes = (manifest: DeviceManifest | null) =>
  new Set(manifest && itemsOf(manifest).map(({ sha256 }) => sha256));
