export type ScheduleTargetType = 'device' | 'group';

/**
 * When a schedule applies: on the chosen weekdays from `startDate` to `endDate`, between two times.
 * Dates and times are local to the TV, in the time zone of its location.
 */
export interface ScheduleWindow {
  /** For example `2026-12-24`. */
  startDate: string;
  /** Inclusive. Null means it never ends. */
  endDate: string | null;
  /** 1 is Monday, 7 is Sunday. A time past midnight belongs to the day it started. */
  days: number[];
  /** For example `09:00`. */
  startTime: string;
  /** Exclusive. Not later than `startTime` means it ends on the next day. */
  endTime: string;
}

export interface SaveScheduleRequest extends ScheduleWindow {
  name: string;
  playlistId: string;
  target: { type: ScheduleTargetType; id: string };
  /** 1 to 10. The highest wins when schedules overlap. */
  priority: number;
}

export interface ScheduleResponse extends ScheduleWindow {
  id: string;
  name: string;
  playlistId: string;
  playlistName: string;
  target: { type: ScheduleTargetType; id: string; name: string };
  priority: number;
  createdAt: string;
  updatedAt: string;
}
