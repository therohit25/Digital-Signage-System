import Link from 'next/link';
import { PlaylistEditor } from '@/components/playlist-editor';
import { allPages } from '@/lib/all-pages';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Playlist' };

export default async function PlaylistPage({
  params,
}: PageProps<'/organizations/[organizationId]/playlists/[playlistId]'>) {
  const manage = canManage(await requireUser());
  const { organizationId, playlistId } = await params;
  const api = await getSessionApi();
  const [playlist, media] = await orNotFound(
    Promise.all([
      api.playlists.get(organizationId, playlistId),
      manage ? allPages((query) => api.media.list(organizationId, query)) : [],
    ]),
  );
  const ready = media
    .filter(({ status }) => status === 'ready')
    .map(({ id, name, kind, durationSeconds }) => ({ id, name, kind, durationSeconds }));

  return (
    <>
      <div>
        <Link
          href={`/organizations/${organizationId}/playlists`}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          All playlists
        </Link>
        <h2 className="text-lg font-medium">{playlist.name}</h2>
      </div>
      <PlaylistEditor
        organizationId={organizationId}
        playlist={playlist}
        media={ready}
        readOnly={!manage}
      />
    </>
  );
}
