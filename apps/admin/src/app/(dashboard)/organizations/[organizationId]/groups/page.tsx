import { LayoutGridIcon } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { ChoiceField, GroupMembersField, TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deleteDeviceGroup, saveDeviceGroup } from '@/lib/actions';
import { allPages, choices } from '@/lib/all-pages';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Groups' };

export default async function GroupsPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/groups'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const api = await getSessionApi();
  const [groups, playlists, allDevices] = await orNotFound(
    Promise.all([
      api.deviceGroups.list(organizationId, { page }),
      manage ? choices((query) => api.playlists.list(organizationId, query)) : [],
      manage ? allPages((query) => api.devices.list(organizationId, query)) : [],
    ]),
  );
  // Only what the form needs, because this is sent to the browser.
  const devices = allDevices.map(({ id, name, groupId, groupName }) => ({ id, name, groupId, groupName }));

  return (
    <>
      <PageHeader
        title="Groups"
        description="TVs that show the same thing. Give the group a playlist and all of them play it, unless a device has its own."
      >
        {manage && (
          <FormDialog
            primary
            trigger="Add group"
            title="Add group"
            description="Devices in a group play its playlist, unless they have one of their own."
            submitLabel="Add"
            action={saveDeviceGroup.bind(null, organizationId, null)}
          >
            <TextField label="Name" name="name" maxLength={100} placeholder="Window displays" />
            <ChoiceField label="Playlist" name="playlistId" choices={playlists} emptyLabel="None" />
            <GroupMembersField devices={devices} groupId={null} />
          </FormDialog>
        )}
      </PageHeader>
      {groups.total === 0 ? (
        <EmptyState icon={LayoutGridIcon} title="No groups yet">
          Groups are optional. They save time when several TVs show the same playlist.
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Playlist</TableHead>
              <TableHead>Devices</TableHead>
              {manage && <TableHead><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.items.map((group) => (
              <TableRow key={group.id}>
                <TableCell className="font-medium">{group.name}</TableCell>
                <TableCell>
                  {group.playlistId ? (
                    <Link
                      href={`/organizations/${organizationId}/playlists/${group.playlistId}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {group.playlistName}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">Nothing assigned</span>
                  )}
                </TableCell>
                <TableCell>{group.deviceCount}</TableCell>
                {manage && (
                  <TableCell>
                    <div className="flex justify-end">
                      <RowActions
                        name={group.name}
                        actions={[
                          {
                            label: 'Edit',
                            title: 'Edit group',
                            submitLabel: 'Save',
                            action: saveDeviceGroup.bind(null, organizationId, group.id),
                            children: (
                              <>
                                <TextField label="Name" name="name" maxLength={100} defaultValue={group.name} />
                                <ChoiceField
                                  label="Playlist"
                                  name="playlistId"
                                  choices={playlists}
                                  defaultValue={group.playlistId}
                                  emptyLabel="None"
                                />
                                <GroupMembersField devices={devices} groupId={group.id} />
                              </>
                            ),
                          },
                          {
                            label: 'Delete',
                            title: `Delete ${group.name}?`,
                            description:
                              'Its devices are kept, but stop playing the playlist of this group. This cannot be undone.',
                            submitLabel: 'Delete',
                            destructive: true,
                            action: deleteDeviceGroup.bind(null, organizationId, group.id),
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
      <Pagination {...groups} />
    </>
  );
}
