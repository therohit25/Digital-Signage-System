import { Building2Icon } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { PageHeader } from '@/components/page-header';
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
    <main className="flex flex-col gap-6 py-6 lg:py-8">
      <PageHeader
        title="Organizations"
        description="Each one has its own screens, content and users, hidden from the others."
      >
        <FormDialog
          primary
          trigger="Add organization"
          title="Add organization"
          submitLabel="Add"
          action={createOrganization}
        >
          <TextField label="Name" name="name" maxLength={100} />
        </FormDialog>
      </PageHeader>
      {organizations.total === 0 ? (
        <EmptyState icon={Building2Icon} title="No organizations yet">
          Add the first one to get started.
        </EmptyState>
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
                    href={`/organizations/${organization.id}/overview`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {organization.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant={organization.status === 'active' ? 'success' : 'destructive'}>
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
    </main>
  );
}
