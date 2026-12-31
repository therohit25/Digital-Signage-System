import type { DeviceManifest, ManifestPlaylist } from '@signage/shared-types';
import { activePlaylist } from './active-playlist';

const MINUTE_MS = 60_000;

/** Picks the playlist for the current moment, and reports when that becomes another one. */
export class Scheduler {
  private manifest: DeviceManifest | null = null;
  private current: ManifestPlaylist | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly now: () => Date,
    private readonly onChange: (playlist: ManifestPlaylist | null) => void,
  ) {}

  readonly getCurrent = (): ManifestPlaylist | null => this.current;

  setManifest(manifest: DeviceManifest | null): void {
    this.manifest = manifest;
    this.refresh();
  }

  /** Also call when the clock has been corrected. */
  readonly refresh = (): void => {
    clearTimeout(this.timer);
    const next = this.manifest && activePlaylist(this.manifest, this.now());
    if (this.manifest?.schedules.length) {
      // Schedules start and end on full minutes.
      this.timer = setTimeout(this.refresh, MINUTE_MS - (this.now().getTime() % MINUTE_MS));
    }
    // A change elsewhere in the manifest must not restart what is playing.
    if (JSON.stringify(next) === JSON.stringify(this.current)) return;
    this.current = next;
    this.onChange(next);
  };
}
