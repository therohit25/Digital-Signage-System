import type { ApiClient } from '@signage/api-client';
import type { DeviceResponse, PlaylistItem } from '@signage/shared-types';
import Link from 'next/link';
import { AutoRefresh } from '@/components/auto-refresh';
import { ContentFlow, SetupSteps } from '@/components/content-flow';
import { DevicePlaylist, DeviceStatusBadge } from '@/components/device-status';
import { LocalTime } from '@/components/local-time';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { ScreenTile } from '@/components/screen-tile';
import { Stat } from '@/components/stat';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Overview' };

const WALL_SIZE = 12;

export default async function OverviewPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/overview'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const api = await getSessionApi();
  const one = { limit: 1 };
  const [{ devices: counts, problems }, attention, devices, locations, media, playlists] = await orNotFound(
    Promise.all([
      api.monitoring.summary(organizationId),
      api.monitoring.attention(organizationId, { page }),
      api.devices.list(organizationId, { limit: WALL_SIZE }),
      api.locations.list(organizationId, one),
      api.media.list(organizationId, one),
      api.playlists.list(organizationId, one),
    ]),
  );
  const covers = await playlistCovers(api, organizationId, devices.items);
  const setup = {
    location: locations.total > 0,
    media: media.total > 0,
    playlist: playlists.total > 0,
    device: devices.total > 0,
    assigned: devices.items.some(({ playlistName }) => playlistName !== null),
  };
  const ready = Object.values(setup).every(Boolean);
  const base = `/organizations/${organizationId}`;

  return (
    <>
      <AutoRefresh seconds={15} />
      <PageHeader title="Overview" />
      {manage && !ready && <SetupSteps base={base} done={setup} />}
      {devices.total > 0 && (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4">
            <Stat label="Online" value={counts.online} tone={counts.online > 0 ? 'good' : 'plain'} />
            <Stat label="Offline" value={counts.offline} tone={counts.offline > 0 ? 'bad' : 'plain'} />
            <Stat label="Playback problems" value={problems} tone={problems > 0 ? 'warning' : 'plain'} />
            <Stat label="Not connected yet" value={counts.connecting + counts.disconnected} />
          </dl>
          <section aria-labelledby="screens" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <h2 id="screens" className="text-lg font-semibold">
                Your screens
              </h2>
              {devices.total > WALL_SIZE && (
                <Link href={`${base}/devices`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  All {devices.total} devices
                </Link>
              )}
            </div>
            <ul className="grid grid-cols-1 gap-x-6 gap-y-7 p-1 sm:grid-cols-2 xl:grid-cols-3">
              {devices.items.map((device) => (
                <li key={device.id} className="min-w-0">
                  <ScreenTile
                    organizationId={organizationId}
                    device={device}
                    cover={covers.get(device.activePlaylistId ?? '')}
                  />
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="attention" className="flex flex-col gap-3">
            <h2 id="attention" className="text-lg font-semibold">
              Needs attention
            </h2>
            {attention.total === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing. Every connected TV is online and playing normally.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Device</TableHead>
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
                          href={`${base}/devices/${device.id}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {device.name}
                        </Link>
                        <div className="text-muted-foreground">{device.locationName}</div>
                      </TableCell>
                      <TableCell>
                        <DeviceStatusBadge status={device.status} />
                      </TableCell>
                      <TableCell>
                        <DevicePlaylist device={device} />
                      </TableCell>
                      <TableCell>
                        {device.lastSeenAt ? <LocalTime value={device.lastSeenAt} /> : 'Never'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <Pagination {...attention} />
          </section>
        </>
      )}
      {devices.total === 0 && !manage && <p className="text-muted-foreground">No devices yet.</p>}
      <ContentFlow />
    </>
  );
}

/** The first file of each playlist on screen, by playlist ID. */
async function playlistCovers(
  api: ApiClient,
  organizationId: string,
  devices: DeviceResponse[],
): Promise<Map<string, PlaylistItem>> {
  const ids = devices.flatMap(({ status, activePlaylistId }) =>
    status === 'online' && activePlaylistId ? [activePlaylistId] : [],
  );
  const covers = await Promise.all(
    [...new Set(ids)].map(async (id) => {
      // A picture is not worth failing the page for: the playlist may just have been deleted.
      const playlist = await api.playlists.get(organizationId, id).catch(() => null);
      return [id, playlist?.items[0]] as const;
    }),
  );
  return new Map(covers.flatMap(([id, item]) => (item ? [[id, item] as const] : [])));
}
