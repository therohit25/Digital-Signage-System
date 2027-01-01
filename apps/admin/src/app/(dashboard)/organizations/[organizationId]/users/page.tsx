import type { UserResponse } from '@signage/shared-types';
import { UsersIcon } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { NewPasswordField, RoleField, TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createUser, resetPassword, setUserActive, updateUser } from '@/lib/actions';
import { pageNumber } from '@/lib/pagination';
import { getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Users' };

const TEMPORARY_PASSWORD_HINT =
  'At least 12 characters. Share it privately; they must replace it when they sign in.';

export default async function UsersPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/users'>) {
  const currentUser = await requireUser();
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const users = await orNotFound((await getSessionApi()).users.list(organizationId, { page }));

  return (
    <>
      <PageHeader
        title="Users"
        description="Admins can change everything in this organization. Viewers can only look."
      >
        <FormDialog
          primary
          trigger="Add user"
          title="Add user"
          submitLabel="Add"
          action={createUser.bind(null, organizationId)}
        >
          <TextField label="Name" name="name" maxLength={100} autoComplete="off" />
          <TextField label="Email" name="email" type="email" autoComplete="off" />
          <RoleField />
          <NewPasswordField
            label="Temporary password"
            name="temporaryPassword"
            hint={TEMPORARY_PASSWORD_HINT}
          />
        </FormDialog>
      </PageHeader>
      {users.total === 0 ? (
        <EmptyState icon={UsersIcon} title="No users yet">
          Add the people who look after this organization&apos;s screens.
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.items.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="font-medium">{user.name}</div>
                  <div className="text-muted-foreground">{user.email}</div>
                </TableCell>
                <TableCell>{user.role === 'org_admin' ? 'Admin' : 'Viewer'}</TableCell>
                <TableCell>
                  <Badge variant={user.active ? 'success' : 'destructive'}>
                    {user.active ? 'Active' : 'Deactivated'}
                  </Badge>
                </TableCell>
                <TableCell>{user.lastLoginAt ? <LocalTime value={user.lastLoginAt} /> : 'Never'}</TableCell>
                <TableCell>
                  <UserActions
                    organizationId={organizationId}
                    user={user}
                    isSelf={user.id === currentUser.id}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...users} />
    </>
  );
}

function UserActions({
  organizationId,
  user,
  isSelf,
}: {
  organizationId: string;
  user: UserResponse;
  isSelf: boolean;
}) {
  const verb = user.active ? 'Deactivate' : 'Reactivate';
  return (
    <div className="flex justify-end">
      <RowActions
        name={user.name}
        actions={[
          {
            label: 'Edit',
            title: 'Edit user',
            submitLabel: 'Save',
            action: updateUser.bind(null, organizationId, user.id),
            children: (
              <>
                <TextField label="Name" name="name" maxLength={100} defaultValue={user.name} />
                {!isSelf && <RoleField defaultValue={user.role === 'org_admin' ? 'org_admin' : 'viewer'} />}
              </>
            ),
          },
          !isSelf && {
            label: 'Reset password',
            title: `Reset password for ${user.name}`,
            description: 'This signs them out everywhere.',
            submitLabel: 'Reset password',
            action: resetPassword.bind(null, organizationId, user.id),
            children: (
              <NewPasswordField
                label="Temporary password"
                name="temporaryPassword"
                hint={TEMPORARY_PASSWORD_HINT}
              />
            ),
          },
          !isSelf && {
            label: verb,
            title: `${verb} ${user.name}?`,
            description: user.active
              ? 'They will be signed out and unable to sign in.'
              : 'They will be able to sign in again.',
            submitLabel: verb,
            destructive: user.active,
            action: setUserActive.bind(null, organizationId, user.id, !user.active),
          },
        ]}
      />
    </div>
  );
}
