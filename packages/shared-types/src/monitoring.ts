import type { DeviceStatus, PlaybackProblem } from './devices.js';

export interface MonitoringSummary {
  devices: Record<DeviceStatus, number>;
  /** Online devices that report a playback problem. */
  problems: number;
}

/** A time during which a TV was connected without a break, in one state. */
export interface OnlinePeriod {
  startedAt: string;
  /** Null while it continues. */
  endedAt: string | null;
  playbackProblem: PlaybackProblem | null;
}

/** Share of the time online, from 0 to 1. Null before the TV first connects. */
export interface DeviceUptime {
  day: number | null;
  week: number | null;
}
