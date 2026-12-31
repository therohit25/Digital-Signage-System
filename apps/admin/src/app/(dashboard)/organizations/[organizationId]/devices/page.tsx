import type { ApiClient } from '@signage/api-client';
import type { DeviceResponse, DeviceStatus, LocationResponse } from '@signage/shared-types';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { AutoRefresh } from '@/components/auto-refresh';
import { LocationField, PairingCodeField, TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { disconnectDevice, pairDevice, removeDevice, repairDevice, updateDevice } from '@/lib/actions';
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

export default async function DevicesPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/devices'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const api = await getSessionApi();
  const [devices, locations] = await orNotFound(
    Promise.all([
      api.devices.list(organizationId, { page }),
      manage ? allLocations(api, organizationId) : [],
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
            <LocationField locations={locations} />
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
                <TableCell>{device.locationName}</TableCell>
                <TableCell>
                  <Badge variant={STATUS[device.status].variant}>{STATUS[device.status].label}</Badge>
                </TableCell>
                <TableCell>{device.lastSeenAt ? <LocalTime value={device.lastSeenAt} /> : 'Never'}</TableCell>
                {manage && (
                  <TableCell>
                    <DeviceActions organizationId={organizationId} device={device} locations={locations} />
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
}: {
  organizationId: string;
  device: DeviceResponse;
  locations: { id: string; name: string }[];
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
        <LocationField locations={locations} defaultValue={device.locationId} />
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

/** For the location picker, which needs every location rather than one page. */
async function allLocations(
  api: ApiClient,
  organizationId: string,
): Promise<Pick<LocationResponse, 'id' | 'name'>[]> {
  const limit = 100;
  const first = await api.locations.list(organizationId, { limit });
  const rest = await Promise.all(
    Array.from({ length: Math.ceil(first.total / limit) - 1 }, (_, index) =>
      api.locations.list(organizationId, { page: index + 2, limit }),
    ),
  );
  return [first, ...rest].flatMap(({ items }) => items.map(({ id, name }) => ({ id, name })));
}
