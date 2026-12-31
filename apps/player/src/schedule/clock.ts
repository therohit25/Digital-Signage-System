const KEY = 'signage.clock-offset';
/** Smaller differences are network delay. Following them could switch playlists back and forth. */
const TOLERANCE_MS = 5_000;

/** The server's time, because the clocks of TVs are often wrong. Also works offline. */
export class Clock {
  private offsetMs = load();

  readonly now = (): Date => new Date(Date.now() + this.offsetMs);

  /** True when the time has changed. */
  sync(serverTime: string): boolean {
    const offsetMs = Date.parse(serverTime) - Date.now();
    if (Number.isNaN(offsetMs) || Math.abs(offsetMs - this.offsetMs) < TOLERANCE_MS) return false;
    this.offsetMs = offsetMs;
    try {
      localStorage.setItem(KEY, String(offsetMs));
    } catch (error) {
      console.error('Could not store the clock correction:', error);
    }
    return true;
  }
}

function load(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}
