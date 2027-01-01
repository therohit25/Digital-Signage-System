import type { LocationResponse } from '@signage/shared-types';
import { MapPinIcon } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { TextField, TimezoneField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deleteLocation, saveLocation } from '@/lib/actions';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Locations' };

export default async function LocationsPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/locations'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const locations = await orNotFound((await getSessionApi()).locations.list(organizationId, { page }));

  return (
    <>
      <PageHeader
        title="Locations"
        description="The places where your TVs are. Schedules follow the time zone of each location."
      >
        {manage && (
          <FormDialog
            primary
            trigger="Add location"
            title="Add location"
            submitLabel="Add"
            action={saveLocation.bind(null, organizationId, null)}
          >
            <LocationFields />
          </FormDialog>
        )}
      </PageHeader>
      {locations.total === 0 ? (
        <EmptyState icon={MapPinIcon} title="No locations yet">
          Add the first shop or office. You can pair TVs once there is one.
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Time zone</TableHead>
              {manage && <TableHead><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {locations.items.map((location) => (
              <TableRow key={location.id}>
                <TableCell className="font-medium">{location.name}</TableCell>
                <TableCell className="whitespace-normal">{location.address || '–'}</TableCell>
                <TableCell>{location.timezone.replaceAll('_', ' ')}</TableCell>
                {manage && (
                  <TableCell>
                    <div className="flex justify-end">
                      <RowActions
                        name={location.name}
                        actions={[
                          {
                            label: 'Edit',
                            title: 'Edit location',
                            submitLabel: 'Save',
                            action: saveLocation.bind(null, organizationId, location.id),
                            children: <LocationFields location={location} />,
                          },
                          {
                            label: 'Delete',
                            title: `Delete ${location.name}?`,
                            description: 'This cannot be undone.',
                            submitLabel: 'Delete',
                            destructive: true,
                            action: deleteLocation.bind(null, organizationId, location.id),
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
      <Pagination {...locations} />
    </>
  );
}

function LocationFields({ location }: { location?: LocationResponse }) {
  return (
    <>
      <TextField label="Name" name="name" maxLength={100} defaultValue={location?.name} />
      <TextField
        label="Address (optional)"
        name="address"
        maxLength={300}
        required={false}
        defaultValue={location?.address}
      />
      <TimezoneField defaultValue={location?.timezone} />
    </>
  );
}
