import type { DeviceResponse } from '@signage/shared-types';
import { MonitorIcon } from 'lucide-react';
import Link from 'next/link';
import { AutoRefresh } from '@/components/auto-refresh';
import { DevicePlaylist, DeviceStatusBadge } from '@/components/device-status';
import { EmptyState } from '@/components/empty-state';
import { ChoiceField, PairingCodeField, TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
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
      <PageHeader
        title="Devices"
        description="Each device is one TV. It plays its own playlist or that of its group, unless a schedule is running."
      >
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
      </PageHeader>
      {devices.total === 0 ? (
        <EmptyState icon={MonitorIcon} title="No devices yet">
          {manage && locations.length === 0 ? (
            <>
              Devices belong to a location.{' '}
              <Link
                href={`/organizations/${organizationId}/locations`}
                className="text-foreground underline underline-offset-4"
              >
                Add a location first
              </Link>
              .
            </>
          ) : (
            'Open the player on a TV. It shows a code to enter here. A browser window works too, for trying it out.'
          )}
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Playlist</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Last seen</TableHead>
              {manage && <TableHead><span className="sr-only">Actions</span></TableHead>}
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
                  <DeviceStatusBadge status={device.status} />
                </TableCell>
                <TableCell>
                  <DevicePlaylist device={device} />
                </TableCell>
                <TableCell>
                  <div>{device.locationName}</div>
                  <div className="text-muted-foreground">{device.groupName}</div>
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
    <div className="flex justify-end">
      <RowActions
        name={device.name}
        actions={[
          {
            label: 'Edit',
            title: 'Edit device',
            submitLabel: 'Save',
            action: updateDevice.bind(null, organizationId, device.id),
            children: (
              <>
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
              </>
            ),
          },
          device.status !== 'online' && {
            label: 'Pair again',
            title: `Pair ${device.name} again`,
            description:
              'Connects a TV to this device, for example a replacement. A TV paired with it before stops working.',
            submitLabel: 'Pair',
            action: repairDevice.bind(null, organizationId, device.id),
            children: <PairingCodeField />,
          },
          device.status !== 'disconnected' && {
            label: 'Disconnect',
            title: `Disconnect ${device.name}?`,
            description:
              'The TV loses access and shows a pairing code within a minute if it is online. The device stays in this list.',
            submitLabel: 'Disconnect',
            destructive: true,
            action: disconnectDevice.bind(null, organizationId, device.id),
          },
          {
            label: 'Remove',
            title: `Remove ${device.name}?`,
            description: 'The TV loses access and the device is deleted. This cannot be undone.',
            submitLabel: 'Remove',
            destructive: true,
            action: removeDevice.bind(null, organizationId, device.id),
          },
        ]}
      />
    </div>
  );
}
