import {
  ActivityIcon,
  CalendarClockIcon,
  ImagesIcon,
  LayoutDashboardIcon,
  ListVideoIcon,
  MapPinIcon,
  MonitorIcon,
  LayoutGridIcon,
  UsersIcon,
} from 'lucide-react';
import { TextField } from '@/components/fields';
import { NavLink } from '@/components/nav-link';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { renameOrganization, setOrganizationStatus } from '@/lib/actions';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

const SECTIONS = [
  { title: null, items: [{ path: 'overview', label: 'Overview', icon: LayoutDashboardIcon }] },
  {
    title: 'Screens',
    items: [
      { path: 'devices', label: 'Devices', icon: MonitorIcon },
      { path: 'groups', label: 'Groups', icon: LayoutGridIcon },
      { path: 'locations', label: 'Locations', icon: MapPinIcon },
    ],
  },
  {
    title: 'Content',
    items: [
      { path: 'media', label: 'Media', icon: ImagesIcon },
      { path: 'playlists', label: 'Playlists', icon: ListVideoIcon },
      { path: 'schedules', label: 'Schedules', icon: CalendarClockIcon },
    ],
  },
  {
    title: 'Team',
    managersOnly: true,
    items: [
      { path: 'users', label: 'Users', icon: UsersIcon },
      { path: 'activity', label: 'Activity', icon: ActivityIcon },
    ],
  },
];

export default async function OrganizationLayout({
  children,
  params,
}: LayoutProps<'/organizations/[organizationId]'>) {
  const user = await requireUser();
  const { organizationId } = await params;
  const organization = await orNotFound((await getSessionApi()).organizations.get(organizationId));
  const suspended = organization.status === 'suspended';
  const sections = SECTIONS.filter(({ managersOnly }) => !managersOnly || canManage(user));

  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <aside className="pt-4 lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:self-start lg:overflow-y-auto lg:py-8">
        <div className="flex items-center gap-2 lg:pl-3">
          <p className="min-w-0 font-semibold break-words">{organization.name}</p>
          {suspended && <Badge variant="destructive">Suspended</Badge>}
          {user.role === 'super_admin' && (
            <div className="ml-auto">
              <RowActions
                name={organization.name}
                actions={[
                  {
                    label: 'Rename',
                    title: 'Rename organization',
                    submitLabel: 'Save',
                    action: renameOrganization.bind(null, organization.id),
                    children: (
                      <TextField label="Name" name="name" maxLength={100} defaultValue={organization.name} />
                    ),
                  },
                  {
                    label: suspended ? 'Reactivate' : 'Suspend',
                    title: `${suspended ? 'Reactivate' : 'Suspend'} ${organization.name}?`,
                    description: suspended
                      ? 'Its users will be able to sign in again.'
                      : 'Its users will lose access immediately. Nothing is deleted.',
                    submitLabel: suspended ? 'Reactivate' : 'Suspend',
                    destructive: !suspended,
                    action: setOrganizationStatus.bind(
                      null,
                      organization.id,
                      suspended ? 'active' : 'suspended',
                    ),
                  },
                ]}
              />
            </div>
          )}
        </div>
        <nav
          aria-label="Organization"
          className="-mx-4 mt-2 flex gap-1 overflow-x-auto border-b px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-4 lg:flex-col lg:gap-5 lg:border-0 lg:p-0"
        >
          {sections.map(({ title, items }) => (
            <div key={title} className="flex gap-1 lg:flex-col lg:gap-0.5">
              {title && <p className="hidden px-3 pb-1 text-xs text-muted-foreground lg:block">{title}</p>}
              {items.map(({ path, label, icon: Icon }) => (
                <NavLink key={path} variant="side" href={`/organizations/${organization.id}/${path}`}>
                  <Icon aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-col gap-6 py-6 lg:py-8">{children}</main>
    </div>
  );
}
