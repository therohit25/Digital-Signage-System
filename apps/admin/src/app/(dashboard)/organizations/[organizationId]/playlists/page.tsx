import { ListVideoIcon } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createPlaylist, deletePlaylist, renamePlaylist } from '@/lib/actions';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Playlists' };

export default async function PlaylistsPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/playlists'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const playlists = await orNotFound((await getSessionApi()).playlists.list(organizationId, { page }));

  return (
    <>
      <PageHeader
        title="Playlists"
        description="Files in a fixed order, repeated from the start. Give one to a device or a group to play it."
      >
        {manage && (
          <FormDialog
            primary
            trigger="Add playlist"
            title="Add playlist"
            submitLabel="Add"
            action={createPlaylist.bind(null, organizationId)}
          >
            <TextField label="Name" name="name" maxLength={100} />
          </FormDialog>
        )}
      </PageHeader>
      {playlists.total === 0 ? (
        <EmptyState icon={ListVideoIcon} title="No playlists yet">
          Add one, then fill it with images and videos from Media.
        </EmptyState>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Items</TableHead>
              <TableHead>Last changed</TableHead>
              {manage && <TableHead><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {playlists.items.map((playlist) => (
              <TableRow key={playlist.id}>
                <TableCell>
                  <Link
                    href={`/organizations/${organizationId}/playlists/${playlist.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {playlist.name}
                  </Link>
                </TableCell>
                <TableCell>{playlist.itemCount || <span className="text-warning">Empty</span>}</TableCell>
                <TableCell>
                  <LocalTime value={playlist.updatedAt} />
                </TableCell>
                {manage && (
                  <TableCell>
                    <div className="flex justify-end">
                      <RowActions
                        name={playlist.name}
                        actions={[
                          {
                            label: 'Rename',
                            title: 'Rename playlist',
                            submitLabel: 'Save',
                            action: renamePlaylist.bind(null, organizationId, playlist.id),
                            children: (
                              <TextField label="Name" name="name" maxLength={100} defaultValue={playlist.name} />
                            ),
                          },
                          {
                            label: 'Delete',
                            title: `Delete ${playlist.name}?`,
                            description: 'The media files are kept. This cannot be undone.',
                            submitLabel: 'Delete',
                            destructive: true,
                            action: deletePlaylist.bind(null, organizationId, playlist.id),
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
      <Pagination {...playlists} />
    </>
  );
}
