import type { ScheduleWindow } from '@signage/shared-types';
import { formatWeekdays, WEEKDAYS } from '@/lib/format';
import { cn } from '@/lib/utils';

const DAY_MINUTES = 24 * 60;

/** Weekdays as seven letters, and the hours as a bar from midnight to midnight. */
export function ScheduleTime({ schedule }: { schedule: ScheduleWindow }) {
  const { days } = schedule;
  return (
    <div className="flex w-56 flex-col gap-1.5">
      <div className="flex gap-1" role="img" aria-label={formatWeekdays(days)}>
        {WEEKDAYS.map((name, index) => (
          <span
            key={name}
            title={name}
            className={cn(
              'flex h-6 flex-1 items-center justify-center rounded-md text-xs',
              days.includes(index + 1)
                ? 'bg-primary font-medium text-primary-foreground'
                : 'bg-muted text-muted-foreground',
            )}
          >
            {name[0]}
          </span>
        ))}
      </div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {barParts(schedule).map(([from, until]) => (
          <span
            key={from}
            className="absolute inset-y-0 rounded-full bg-primary"
            style={{ left: percent(from), width: percent(until - from) }}
          />
        ))}
      </div>
      <div className="text-muted-foreground">{timesText(schedule)}</div>
    </div>
  );
}

const percent = (minutes: number) => `${(minutes / DAY_MINUTES) * 100}%`;

function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Two parts when it runs past midnight. */
function barParts({ startTime, endTime }: ScheduleWindow): [from: number, until: number][] {
  const [start, end] = [minutesOf(startTime), minutesOf(endTime)];
  if (start < end) return [[start, end]];
  return start === end
    ? [[0, DAY_MINUTES]]
    : [
        [0, end],
        [start, DAY_MINUTES],
      ];
}

function timesText({ startTime, endTime }: ScheduleWindow): string {
  if (startTime === endTime) return startTime === '00:00' ? 'All day' : `24 hours from ${startTime}`;
  return `${startTime} to ${endTime}${endTime < startTime ? ' (next day)' : ''}`;
}
