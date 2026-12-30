import Link from 'next/link';
import { TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createOrganization } from '@/lib/actions';
import { pageNumber } from '@/lib/pagination';
import { getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Organizations' };

export default async function OrganizationsPage({ searchParams }: PageProps<'/organizations'>) {
  await requireUser();
  const page = pageNumber((await searchParams).page);
  const organizations = await orNotFound((await getSessionApi()).organizations.list({ page }));

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Organizations</h1>
        <FormDialog
          primary
          trigger="Add organization"
          title="Add organization"
          submitLabel="Add"
          action={createOrganization}
        >
          <TextField label="Name" name="name" maxLength={100} />
        </FormDialog>
      </div>
      {organizations.total === 0 ? (
        <p className="text-muted-foreground">No organizations yet. Add the first one to get started.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {organizations.items.map((organization) => (
              <TableRow key={organization.id}>
                <TableCell>
                  <Link
                    href={`/organizations/${organization.id}/locations`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {organization.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant={organization.status === 'active' ? 'secondary' : 'destructive'}>
                    {organization.status === 'active' ? 'Active' : 'Suspended'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <LocalTime value={organization.createdAt} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...organizations} />
    </>
  );
}
