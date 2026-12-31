import type { DeviceCommandStatus, DeviceCommandType, OnlinePeriod } from '@signage/shared-types';
import Link from 'next/link';
import { AutoRefresh } from '@/components/auto-refresh';
import { DevicePlaylist, DeviceStatusBadge, PROBLEMS } from '@/components/device-status';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
import { Stat } from '@/components/stat';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { sendDeviceCommand } from '@/lib/actions';
import { deviceDetails } from '@/lib/device-details';
import { formatTimeSpan } from '@/lib/format';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Device' };

const COMMANDS: { type: DeviceCommandType; label: string; description: string; destructive?: boolean }[] = [
  {
    type: 'sync',
    label: 'Sync now',
    description: 'The TV fetches its playlists and schedules again and downloads missing files.',
  },
  {
    type: 'restart',
    label: 'Restart player',
    description:
      'The TV loads the player again, which interrupts playback for a few seconds. Browsers also leave full screen, unless the TV runs in kiosk mode.',
  },
  {
    type: 'clear_files',
    label: 'Clear files',
    description:
      'The TV deletes all stored files and downloads them again. It shows no content until that is done. Use this only if stored files seem to be damaged.',
    destructive: true,
  },
];
const COMMAND_LABELS = Object.fromEntries(COMMANDS.map(({ type, label }) => [type, label]));

const COMMAND_STATUS: Record<DeviceCommandStatus, string> = {
  pending: 'Waiting for the TV',
  done: 'Received by the TV',
  failed: 'The TV could not do this',
  expired: 'Expired, the TV was offline',
};

export default async function DevicePage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/devices/[deviceId]'>) {
  const manage = canManage(await requireUser());
  const { organizationId, deviceId } = await params;
  const page = pageNumber((await searchParams).page);
  const api = await getSessionApi();
  const [device, uptime, history, commands] = await orNotFound(
    Promise.all([
      api.devices.get(organizationId, deviceId),
      api.devices.uptime(organizationId, deviceId),
      api.devices.history(organizationId, deviceId, { page }),
      manage ? api.devices.commands(organizationId, deviceId, { limit: 5 }) : null,
    ]),
  );

  return (
    <>
      <AutoRefresh seconds={15} />
      <div>
        <Link
          href={`/organizations/${organizationId}/devices`}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          All devices
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-medium">{device.name}</h2>
          <DeviceStatusBadge status={device.status} />
          {manage && device.status !== 'disconnected' && (
            <div className="ml-auto flex gap-2">
              {COMMANDS.map(({ type, label, description, destructive }) => (
                <FormDialog
                  key={type}
                  trigger={label}
                  title={`${label}: ${device.name}`}
                  description={`${description} An online TV reacts within about a minute.`}
                  submitLabel={label}
                  destructive={destructive}
                  action={sendDeviceCommand.bind(null, organizationId, device.id, type)}
                />
              ))}
            </div>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {[device.locationName, device.groupName, deviceDetails(device)].filter(Boolean).join(', ')}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Online, last 24 hours" value={percent(uptime.day)} />
        <Stat label="Online, last 7 days" value={percent(uptime.week)} />
        <div className="col-span-2 rounded-xl border p-4">
          <dt className="mb-1 text-sm text-muted-foreground">
            {device.status === 'online' ? 'Playing' : 'Playlist'}
          </dt>
          <dd>
            <DevicePlaylist device={device} />
          </dd>
        </div>
      </dl>
      {commands && commands.total > 0 && (
        <>
          <h3 className="font-medium">Latest commands</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Command</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {commands.items.map((command) => (
                <TableRow key={command.id}>
                  <TableCell>{COMMAND_LABELS[command.type]}</TableCell>
                  <TableCell>
                    <LocalTime value={command.createdAt} />
                  </TableCell>
                  <TableCell>{command.requestedBy}</TableCell>
                  <TableCell>{COMMAND_STATUS[command.status]}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
      <h3 className="font-medium">Times online</h3>
      {history.total === 0 ? (
        <p className="text-muted-foreground">Not online yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead>Until</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Playback</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.items.map((period) => (
              <TableRow key={period.startedAt}>
                <TableCell>
                  <LocalTime value={period.startedAt} />
                </TableCell>
                <TableCell>{period.endedAt ? <LocalTime value={period.endedAt} /> : 'Now'}</TableCell>
                <TableCell>{formatTimeSpan(lengthOf(period))}</TableCell>
                <TableCell>{period.playbackProblem ? PROBLEMS[period.playbackProblem] : 'Normal'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...history} />
    </>
  );
}

const lengthOf = ({ startedAt, endedAt }: OnlinePeriod) =>
  (endedAt ? Date.parse(endedAt) : Date.now()) - Date.parse(startedAt);

/** Rounded down, so that 100% means there was no interruption. */
const percent = (share: number | null) => (share === null ? '–' : `${Math.floor(share * 1000) / 10}%`);
