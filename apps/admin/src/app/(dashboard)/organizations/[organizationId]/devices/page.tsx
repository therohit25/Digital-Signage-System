import type { DeviceResponse } from '@signage/shared-types';
import Link from 'next/link';
import { AutoRefresh } from '@/components/auto-refresh';
import { DevicePlaylist, DeviceStatusBadge } from '@/components/device-status';
import { ChoiceField, PairingCodeField, TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { disconnectDevice, pairDevice, removeDevice, repairDevice, updateDevice } from '@/lib/actions';
import { type Choice, choices } from '@/lib/all-pages';
import { deviceDetails } from '@/lib/device-details';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Devices' };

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
                  <Link
                    href={`/organizations/${organizationId}/devices/${device.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {device.name}
                  </Link>
                  <div className="text-muted-foreground">{deviceDetails(device)}</div>
                </TableCell>
                <TableCell>
                  <div>{device.locationName}</div>
                  <div className="text-muted-foreground">{device.groupName}</div>
                </TableCell>
                <TableCell>
                  <DeviceStatusBadge status={device.status} />
                </TableCell>
                <TableCell>
                  <DevicePlaylist device={device} />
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
