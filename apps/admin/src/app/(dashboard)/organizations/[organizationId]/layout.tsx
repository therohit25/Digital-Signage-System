import { TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { NavLink } from '@/components/nav-link';
import { Badge } from '@/components/ui/badge';
import { renameOrganization, setOrganizationStatus } from '@/lib/actions';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export default async function OrganizationLayout({
  children,
  params,
}: LayoutProps<'/organizations/[organizationId]'>) {
  const user = await requireUser();
  const { organizationId } = await params;
  const organization = await orNotFound((await getSessionApi()).organizations.get(organizationId));
  const suspended = organization.status === 'suspended';
  const base = `/organizations/${organization.id}`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{organization.name}</h1>
        {suspended && <Badge variant="destructive">Suspended</Badge>}
        {user.role === 'super_admin' && (
          <div className="ml-auto flex gap-2">
            <FormDialog
              trigger="Rename"
              title="Rename organization"
              submitLabel="Save"
              action={renameOrganization.bind(null, organization.id)}
            >
              <TextField label="Name" name="name" maxLength={100} defaultValue={organization.name} />
            </FormDialog>
            <FormDialog
              trigger={suspended ? 'Reactivate' : 'Suspend'}
              title={`${suspended ? 'Reactivate' : 'Suspend'} ${organization.name}?`}
              description={
                suspended
                  ? 'Its users will be able to sign in again.'
                  : 'Its users will lose access immediately. Nothing is deleted.'
              }
              submitLabel={suspended ? 'Reactivate' : 'Suspend'}
              destructive={!suspended}
              action={setOrganizationStatus.bind(null, organization.id, suspended ? 'active' : 'suspended')}
            />
          </div>
        )}
      </div>
      <nav aria-label="Organization" className="flex flex-wrap gap-x-6 border-b">
        <NavLink href={`${base}/overview`}>Overview</NavLink>
        <NavLink href={`${base}/devices`}>Devices</NavLink>
        <NavLink href={`${base}/groups`}>Groups</NavLink>
        <NavLink href={`${base}/schedules`}>Schedules</NavLink>
        <NavLink href={`${base}/playlists`}>Playlists</NavLink>
        <NavLink href={`${base}/media`}>Media</NavLink>
        <NavLink href={`${base}/locations`}>Locations</NavLink>
        {canManage(user) && <NavLink href={`${base}/users`}>Users</NavLink>}
        {canManage(user) && <NavLink href={`${base}/activity`}>Activity</NavLink>}
      </nav>
      {children}
    </>
  );
}
