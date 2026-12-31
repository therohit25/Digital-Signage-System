import type { ScheduleResponse } from '@signage/shared-types';
import { ScheduleFields } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { Pagination } from '@/components/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deleteSchedule, saveSchedule } from '@/lib/actions';
import { choices } from '@/lib/all-pages';
import { formatDay, formatWeekdays } from '@/lib/format';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Schedules' };

export default async function SchedulesPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/schedules'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const api = await getSessionApi();
  const [schedules, playlists, groups, devices] = await orNotFound(
    Promise.all([
      api.schedules.list(organizationId, { page }),
      manage ? choices((query) => api.playlists.list(organizationId, query)) : [],
      manage ? choices((query) => api.deviceGroups.list(organizationId, query)) : [],
      manage ? choices((query) => api.devices.list(organizationId, query)) : [],
    ]),
  );
  const options = { playlists, groups, devices };
  const possible = playlists.length > 0 && devices.length + groups.length > 0;

  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Schedules</h2>
        {manage && possible && (
          <FormDialog
            primary
            trigger="Add schedule"
            title="Add schedule"
            submitLabel="Add"
            action={saveSchedule.bind(null, organizationId, null)}
          >
            <ScheduleFields {...options} />
          </FormDialog>
        )}
      </div>
      <p className="text-muted-foreground">
        A schedule replaces the usual playlist at certain times. Outside them, each TV plays its usual one.
      </p>
      {manage && !possible && <p>Add a playlist and a device first.</p>}
      {schedules.total === 0 ? (
        <p className="text-muted-foreground">No schedules yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Playlist</TableHead>
              <TableHead>Shown on</TableHead>
              <TableHead>When</TableHead>
              <TableHead>Priority</TableHead>
              {manage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {schedules.items.map((schedule) => (
              <TableRow key={schedule.id}>
                <TableCell className="font-medium">{schedule.name}</TableCell>
                <TableCell>{schedule.playlistName}</TableCell>
                <TableCell>
                  <div>{schedule.target.name}</div>
                  <div className="text-muted-foreground">
                    {schedule.target.type === 'group' ? 'Group' : 'Device'}
                  </div>
                </TableCell>
                <TableCell>
                  <div>
                    {formatWeekdays(schedule.days)}, {timesText(schedule)}
                  </div>
                  <div className="text-muted-foreground">{datesText(schedule)}</div>
                </TableCell>
                <TableCell>{schedule.priority}</TableCell>
                {manage && (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <FormDialog
                        trigger="Edit"
                        triggerLabel={`Edit ${schedule.name}`}
                        title="Edit schedule"
                        submitLabel="Save"
                        action={saveSchedule.bind(null, organizationId, schedule.id)}
                      >
                        <ScheduleFields schedule={schedule} {...options} />
                      </FormDialog>
                      <FormDialog
                        trigger="Delete"
                        triggerLabel={`Delete ${schedule.name}`}
                        title={`Delete ${schedule.name}?`}
                        description="The TVs go back to their usual playlist. This cannot be undone."
                        submitLabel="Delete"
                        destructive
                        action={deleteSchedule.bind(null, organizationId, schedule.id)}
                      />
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...schedules} />
    </>
  );
}

function timesText({ startTime, endTime }: ScheduleResponse): string {
  if (startTime === endTime) return startTime === '00:00' ? 'all day' : `24 hours from ${startTime}`;
  return `${startTime} to ${endTime}${endTime < startTime ? ' (next day)' : ''}`;
}

function datesText({ startDate, endDate }: ScheduleResponse): string {
  if (endDate === startDate) return formatDay(startDate);
  return endDate ? `${formatDay(startDate)} to ${formatDay(endDate)}` : `From ${formatDay(startDate)}`;
}
