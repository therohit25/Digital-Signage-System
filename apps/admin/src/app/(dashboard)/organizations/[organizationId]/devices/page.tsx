import type { DeviceResponse, DeviceStatus, PlaybackProblem } from '@signage/shared-types';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { AutoRefresh } from '@/components/auto-refresh';
import { ChoiceField, PairingCodeField, TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { disconnectDevice, pairDevice, removeDevice, repairDevice, updateDevice } from '@/lib/actions';
import { type Choice, choices } from '@/lib/all-pages';
import { deviceDetails } from '@/lib/device-details';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Devices' };

const STATUS: Record<DeviceStatus, { label: string; variant: ComponentProps<typeof Badge>['variant'] }> = {
  online: { label: 'Online', variant: 'default' },
  connecting: { label: 'Connecting', variant: 'secondary' },
  offline: { label: 'Offline', variant: 'destructive' },
  disconnected: { label: 'Not paired', variant: 'outline' },
};

const PROBLEMS: Record<PlaybackProblem, string> = {
  storage_full: 'Not enough storage on the TV',
  download_failed: 'Download failed, retrying',
  playback_failed: 'The TV cannot play these files',
};

export default async function DevicesPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/devices'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const api = await getSessionApi();
  const [devices, locations, groups, playlists] = await orNotFound(
    Promise.all([
      api.devices.list(organizationId, { page }),
      manage ? choices((query) => api.locations.list(organizationId, query)) : [],
      manage ? choices((query) => api.deviceGroups.list(organizationId, query)) : [],
      manage ? choices((query) => api.playlists.list(organizationId, query)) : [],
    ]),
  );

  return (
    <>
      <AutoRefresh seconds={15} />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Devices</h2>
        {manage && locations.length > 0 && (
          <FormDialog
            primary
            trigger="Add device"
            title="Add device"
            submitLabel="Pair"
            action={pairDevice.bind(null, organizationId)}
          >
            <PairingCodeField />
            <TextField label="Name" name="name" maxLength={100} placeholder="Entrance TV" />
            <ChoiceField label="Location" name="locationId" choices={locations} />
          </FormDialog>
        )}
      </div>
      {manage && locations.length === 0 && (
        <p>
          Devices belong to a location.{' '}
          <Link href={`/organizations/${organizationId}/locations`} className="underline underline-offset-4">
            Add a location first
          </Link>
          .
        </p>
      )}
      {devices.total === 0 ? (
        <p className="text-muted-foreground">No devices yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Playlist</TableHead>
              <TableHead>Last seen</TableHead>
              {manage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {devices.items.map((device) => (
              <TableRow key={device.id}>
                <TableCell>
                  <div className="font-medium">{device.name}</div>
                  <div className="text-muted-foreground">{deviceDetails(device)}</div>
                </TableCell>
                <TableCell>
                  <div>{device.locationName}</div>
                  <div className="text-muted-foreground">{device.groupName}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS[device.status].variant}>{STATUS[device.status].label}</Badge>
                </TableCell>
                <TableCell>
                  <div>{playlistText(device)}</div>
                  <div className="text-muted-foreground">{playbackText(device)}</div>
                </TableCell>
                <TableCell>{device.lastSeenAt ? <LocalTime value={device.lastSeenAt} /> : 'Never'}</TableCell>
                {manage && (
                  <TableCell>
                    <DeviceActions
                      organizationId={organizationId}
                      device={device}
                      locations={locations}
                      groups={groups}
                      playlists={playlists}
                    />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...devices} />
    </>
  );
}

function DeviceActions({
  organizationId,
  device,
  locations,
  groups,
  playlists,
}: {
  organizationId: string;
  device: DeviceResponse;
  locations: Choice[];
  groups: Choice[];
  playlists: Choice[];
}) {
  return (
    <div className="flex justify-end gap-2">
      <FormDialog
        trigger="Edit"
        triggerLabel={`Edit ${device.name}`}
        title="Edit device"
        submitLabel="Save"
        action={updateDevice.bind(null, organizationId, device.id)}
      >
        <TextField label="Name" name="name" maxLength={100} defaultValue={device.name} />
        <ChoiceField
          label="Location"
          name="locationId"
          choices={locations}
          defaultValue={device.locationId}
        />
        <ChoiceField
          label="Group"
          name="groupId"
          choices={groups}
          defaultValue={device.groupId}
          emptyLabel="None"
        />
        <ChoiceField
          label="Playlist"
          name="playlistId"
          choices={playlists}
          defaultValue={device.playlistId}
          emptyLabel="Same as its group"
        />
      </FormDialog>
      {device.status !== 'online' && (
        <FormDialog
          trigger="Pair again"
          triggerLabel={`Pair ${device.name} again`}
          title={`Pair ${device.name} again`}
          description="Connects a TV to this device, for example a replacement. A TV paired with it before stops working."
          submitLabel="Pair"
          action={repairDevice.bind(null, organizationId, device.id)}
        >
          <PairingCodeField />
        </FormDialog>
      )}
      {device.status !== 'disconnected' && (
        <FormDialog
          trigger="Disconnect"
          triggerLabel={`Disconnect ${device.name}`}
          title={`Disconnect ${device.name}?`}
          description="The TV loses access and shows a pairing code within a minute if it is online. The device stays in this list."
          submitLabel="Disconnect"
          destructive
          action={disconnectDevice.bind(null, organizationId, device.id)}
        />
      )}
      <FormDialog
        trigger="Remove"
        triggerLabel={`Remove ${device.name}`}
        title={`Remove ${device.name}?`}
        description="The TV loses access and the device is deleted. This cannot be undone."
        submitLabel="Remove"
        destructive
        action={removeDevice.bind(null, organizationId, device.id)}
      />
    </div>
  );
}

/** What is on screen now if the TV is connected, else what it plays by default. */
function playlistText({ status, activePlaylistName, playlistName }: DeviceResponse): string {
  return (status === 'online' ? activePlaylistName : null) ?? playlistName ?? 'None';
}

function playbackText({ status, playlistUpToDate, playbackProblem }: DeviceResponse): string {
  // Reports from a TV that is not connected say nothing about now.
  if (playlistUpToDate === null || status !== 'online') return '';
  if (playbackProblem) return PROBLEMS[playbackProblem];
  return playlistUpToDate ? 'Up to date' : 'Updating';
}
