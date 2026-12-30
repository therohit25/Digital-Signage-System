import type { LocationResponse } from '@signage/shared-types';
import { TextField, TimezoneField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { Pagination } from '@/components/pagination';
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
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Locations</h2>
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
      </div>
      {locations.total === 0 ? (
        <p className="text-muted-foreground">No locations yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Time zone</TableHead>
              {manage && <TableHead className="text-right">Actions</TableHead>}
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
                    <div className="flex justify-end gap-2">
                      <FormDialog
                        trigger="Edit"
                        triggerLabel={`Edit ${location.name}`}
                        title="Edit location"
                        submitLabel="Save"
                        action={saveLocation.bind(null, organizationId, location.id)}
                      >
                        <LocationFields location={location} />
                      </FormDialog>
                      <FormDialog
                        trigger="Delete"
                        triggerLabel={`Delete ${location.name}`}
                        title={`Delete ${location.name}?`}
                        description="This cannot be undone."
                        submitLabel="Delete"
                        destructive
                        action={deleteLocation.bind(null, organizationId, location.id)}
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
