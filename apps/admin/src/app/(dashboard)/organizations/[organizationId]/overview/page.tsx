import Link from 'next/link';
import { AutoRefresh } from '@/components/auto-refresh';
import { DevicePlaylist, DeviceStatusBadge } from '@/components/device-status';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
import { Stat } from '@/components/stat';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { pageNumber } from '@/lib/pagination';
import { getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Overview' };

export default async function OverviewPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/overview'>) {
  await requireUser();
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const { monitoring } = await getSessionApi();
  const [{ devices, problems }, attention] = await orNotFound(
    Promise.all([monitoring.summary(organizationId), monitoring.attention(organizationId, { page })]),
  );
  const total = Object.values(devices).reduce((sum, count) => sum + count, 0);

  return (
    <>
      <AutoRefresh seconds={15} />
      <h2 className="text-lg font-medium">Overview</h2>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Online" value={devices.online} />
        <Stat label="Offline" value={devices.offline} />
        <Stat label="Playback problems" value={problems} />
        <Stat label="Not connected yet" value={devices.connecting + devices.disconnected} />
      </dl>
      <h3 className="font-medium">Needs attention</h3>
      {attention.total === 0 ? (
        <p className="text-muted-foreground">
          {total === 0 ? 'No devices yet.' : 'Nothing. Every connected TV is online and playing normally.'}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Playlist</TableHead>
              <TableHead>Last seen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {attention.items.map((device) => (
              <TableRow key={device.id}>
                <TableCell>
                  <Link
                    href={`/organizations/${organizationId}/devices/${device.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {device.name}
                  </Link>
                </TableCell>
                <TableCell>{device.locationName}</TableCell>
                <TableCell>
                  <DeviceStatusBadge status={device.status} />
                </TableCell>
                <TableCell>
                  <DevicePlaylist device={device} />
                </TableCell>
                <TableCell>{device.lastSeenAt ? <LocalTime value={device.lastSeenAt} /> : 'Never'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...attention} />
    </>
  );
}
