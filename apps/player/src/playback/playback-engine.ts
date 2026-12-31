import type { ManifestItem } from '@signage/shared-types';

/** One item on screen, or about to be. */
export interface Layer {
  /** Unique for every showing, so that repeating an item restarts it. */
  id: number;
  item: ManifestItem;
  url: string;
}

export interface PlaybackState {
  /** Stays underneath until the next showing, which hides the start of a video. Images only. */
  previous: Layer | null;
  current: Layer | null;
  /** Loaded in advance. Images only, because many TVs can decode just one video at a time. */
  next: Layer | null;
  /** True when nothing in the playlist can be played. */
  failed: boolean;
}

export interface PlaybackEngineOptions {
  /** Null when the file is not stored. */
  openFile: (item: ManifestItem) => Promise<string | null>;
  closeFile: (url: string) => void;
  onMissingFile: () => void;
}

/** A video that makes no progress for this long is skipped. */
const STALL_MS = 15_000;
const RETRY_MS = 30_000;
const IDLE: PlaybackState = { previous: null, current: null, next: null, failed: false };

/**
 * Decides what is on screen and when it changes. Knows nothing about React: the screen
 * shows the layers and reports what happens to them.
 */
export class PlaybackEngine {
  private state = IDLE;
  private readonly listeners = new Set<() => void>();
  private items: ManifestItem[] = [];
  private index = 0;
  private lastId = 0;
  /** Items in a row that could not be shown. */
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Goes up whenever something else is shown, which makes pending loads worthless. */
  private turn = 0;

  constructor(private readonly options: PlaybackEngineOptions) {}

  readonly getState = (): PlaybackState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Starts from the first item. The old content stays visible until that has loaded. */
  play(items: ManifestItem[]): void {
    this.items = items;
    this.failures = 0;
    if (items.length > 0) return void this.show(0);
    this.turn += 1;
    clearTimeout(this.timer);
    this.setState(IDLE);
  }

  /** The video has moved forward. */
  readonly progressed = (id: number): void => {
    if (id !== this.state.current?.id) return;
    this.failures = 0;
    this.schedule(STALL_MS, () => this.failedToPlay(id));
  };

  readonly ended = (id: number): void => {
    if (id === this.state.current?.id) this.advance();
  };

  readonly failedToPlay = (id: number): void => {
    if (id === this.state.next?.id) return this.setState({ ...this.state, next: null });
    if (id === this.state.current?.id) this.skip();
  };

  private advance(): void {
    void this.show((this.index + 1) % this.items.length);
  }

  private skip(): void {
    this.failures += 1;
    if (this.failures < this.items.length) return this.advance();
    // Everything failed. Start over later, in case the cause was temporary.
    this.turn += 1;
    this.setState({ ...IDLE, failed: true });
    this.schedule(RETRY_MS, () => {
      this.failures = 0;
      this.advance();
    });
  }

  private async show(index: number): Promise<void> {
    const turn = ++this.turn;
    clearTimeout(this.timer);
    this.index = index;
    const item = this.items[index]!;

    const { current, next } = this.state;
    const layer = next?.item === item ? next : await this.open(item);
    if (turn !== this.turn) {
      if (layer && layer !== next) this.options.closeFile(layer.url);
      return;
    }
    if (!layer) return this.skip();

    const previous = current?.item.kind === 'image' ? current : null;
    this.setState({ previous, current: layer, next: null, failed: false });

    if (item.kind === 'video') {
      this.schedule(STALL_MS, () => this.failedToPlay(layer.id));
    } else if (this.items.length > 1) {
      this.schedule(item.durationSeconds * 1000, () => {
        this.failures = 0;
        this.ended(layer.id);
      });
    }
    await this.preload(turn);
  }

  private async preload(turn: number): Promise<void> {
    const item = this.items[(this.index + 1) % this.items.length];
    if (this.items.length < 2 || item?.kind !== 'image') return;
    const layer = await this.open(item);
    if (!layer) return;
    if (turn === this.turn) this.setState({ ...this.state, next: layer });
    else this.options.closeFile(layer.url);
  }

  private async open(item: ManifestItem): Promise<Layer | null> {
    try {
      const url = await this.options.openFile(item);
      if (url) return { id: ++this.lastId, item, url };
      this.options.onMissingFile();
    } catch (error) {
      console.error('Could not open a stored file:', error);
    }
    return null;
  }

  private schedule(ms: number, action: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(action, ms);
  }

  /** Also releases the files that are no longer on any layer. */
  private setState(state: PlaybackState): void {
    const kept = new Set(layersOf(state));
    const dropped = layersOf(this.state).filter((layer) => !kept.has(layer));
    this.state = state;
    this.listeners.forEach((listener) => listener());
    dropped.forEach((layer) => this.options.closeFile(layer.url));
  }
}

/** Bottom to top. */
export const layersOf = ({ previous, current, next }: PlaybackState): Layer[] =>
  [previous, current, next].filter((layer): layer is Layer => layer !== null);
