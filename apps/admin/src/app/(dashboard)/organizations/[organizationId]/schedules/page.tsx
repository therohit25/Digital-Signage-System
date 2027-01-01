import type { ScheduleResponse } from '@signage/shared-types';
import { CalendarClockIcon } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { ScheduleFields } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
import { ScheduleTime } from '@/components/schedule-time';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deleteSchedule, saveSchedule } from '@/lib/actions';
import { choices } from '@/lib/all-pages';
import { formatDay } from '@/lib/format';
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
      <PageHeader
        title="Schedules"
        description="Replace the usual playlist at certain times. Outside them, each TV plays its usual one."
      >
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
      </PageHeader>
      {manage && !possible && <p className="text-sm">Add a playlist and a device first.</p>}
      {schedules.total === 0 ? (
        <EmptyState icon={CalendarClockIcon} title="No schedules yet">
          Use one for a lunch menu, a weekend offer or a festive campaign.
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>When</TableHead>
              <TableHead>Playlist</TableHead>
              <TableHead>Shown on</TableHead>
              <TableHead>Priority</TableHead>
              {manage && <TableHead><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {schedules.items.map((schedule) => (
              <TableRow key={schedule.id}>
                <TableCell>
                  <div className="font-medium">{schedule.name}</div>
                  <div className="text-muted-foreground">{datesText(schedule)}</div>
                </TableCell>
                <TableCell>
                  <ScheduleTime schedule={schedule} />
                </TableCell>
                <TableCell>{schedule.playlistName}</TableCell>
                <TableCell>
                  <div>{schedule.target.name}</div>
                  <div className="text-muted-foreground">
                    {schedule.target.type === 'group' ? 'Group' : 'Device'}
                  </div>
                </TableCell>
                <TableCell>{schedule.priority}</TableCell>
                {manage && (
                  <TableCell>
                    <div className="flex justify-end">
                      <RowActions
                        name={schedule.name}
                        actions={[
                          {
                            label: 'Edit',
                            title: 'Edit schedule',
                            submitLabel: 'Save',
                            action: saveSchedule.bind(null, organizationId, schedule.id),
                            children: <ScheduleFields schedule={schedule} {...options} />,
                          },
                          {
                            label: 'Delete',
                            title: `Delete ${schedule.name}?`,
                            description: 'The TVs go back to their usual playlist. This cannot be undone.',
                            submitLabel: 'Delete',
                            destructive: true,
                            action: deleteSchedule.bind(null, organizationId, schedule.id),
                          },
                        ]}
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

function datesText({ startDate, endDate }: ScheduleResponse): string {
  if (endDate === startDate) return formatDay(startDate);
  return endDate ? `${formatDay(startDate)} to ${formatDay(endDate)}` : `From ${formatDay(startDate)}`;
}
