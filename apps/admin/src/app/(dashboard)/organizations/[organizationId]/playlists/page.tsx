import Link from 'next/link';
import { TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { Pagination } from '@/components/pagination';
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
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Playlists</h2>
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
      </div>
      {playlists.total === 0 ? (
        <p className="text-muted-foreground">No playlists yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Items</TableHead>
              <TableHead>Last changed</TableHead>
              {manage && <TableHead className="text-right">Actions</TableHead>}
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
                <TableCell>{playlist.itemCount}</TableCell>
                <TableCell>
                  <LocalTime value={playlist.updatedAt} />
                </TableCell>
                {manage && (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <FormDialog
                        trigger="Rename"
                        triggerLabel={`Rename ${playlist.name}`}
                        title="Rename playlist"
                        submitLabel="Save"
                        action={renamePlaylist.bind(null, organizationId, playlist.id)}
                      >
                        <TextField label="Name" name="name" maxLength={100} defaultValue={playlist.name} />
                      </FormDialog>
                      <FormDialog
                        trigger="Delete"
                        triggerLabel={`Delete ${playlist.name}`}
                        title={`Delete ${playlist.name}?`}
                        description="The media files are kept. This cannot be undone."
                        submitLabel="Delete"
                        destructive
                        action={deletePlaylist.bind(null, organizationId, playlist.id)}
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
