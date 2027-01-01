import type { MediaResponse, MediaStatus } from '@signage/shared-types';
import { ImagesIcon } from 'lucide-react';
import { AutoRefresh } from '@/components/auto-refresh';
import { EmptyState } from '@/components/empty-state';
import { TextField } from '@/components/fields';
import { MediaPreview } from '@/components/media-preview';
import { MediaUploader } from '@/components/media-uploader';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { RowActions } from '@/components/row-actions';
import { Badge } from '@/components/ui/badge';
import { deleteMedia, renameMedia } from '@/lib/actions';
import { formatBytes, formatDuration } from '@/lib/format';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Media' };

/** Fills rows of two and of three. */
const PAGE_SIZE = 24;

export default async function MediaPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/media'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const media = await orNotFound((await getSessionApi()).media.list(organizationId, { page, limit: PAGE_SIZE }));

  return (
    <>
      {media.items.some(({ status }) => status === 'processing') && <AutoRefresh seconds={2} />}
      <PageHeader
        title="Media"
        description="Images and videos for your playlists. JPEG, PNG and WebP images, and MP4 videos in H.264 format."
      />
      {manage && <MediaUploader organizationId={organizationId} />}
      {media.total === 0 ? (
        !manage && <EmptyState icon={ImagesIcon} title="No media yet" />
      ) : (
        <ul className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
          {media.items.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-col gap-2">
              {item.status === 'ready' ? (
                <MediaPreview
                  organizationId={organizationId}
                  mediaId={item.id}
                  name={item.name}
                  kind={item.kind}
                />
              ) : (
                <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-input bg-muted">
                  <MediaStatusBadge status={item.status} />
                </div>
              )}
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 text-sm">
                  <div className="truncate font-medium" title={item.name}>
                    {item.name}
                  </div>
                  <div className="text-muted-foreground">{details(item)}</div>
                  {item.failureReason && <div className="text-destructive">{item.failureReason}</div>}
                </div>
                {manage && (
                  <RowActions
                    name={item.name}
                    actions={[
                      item.status === 'ready' && {
                        label: 'Rename',
                        title: 'Rename media',
                        submitLabel: 'Save',
                        action: renameMedia.bind(null, organizationId, item.id),
                        children: (
                          <TextField label="Name" name="name" maxLength={255} defaultValue={item.name} />
                        ),
                      },
                      {
                        label: 'Delete',
                        title: 'Delete media?',
                        description: `${item.name} will be deleted from storage. This cannot be undone.`,
                        submitLabel: 'Delete',
                        destructive: true,
                        action: deleteMedia.bind(null, organizationId, item.id),
                      },
                    ]}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination {...media} />
    </>
  );
}

function MediaStatusBadge({ status }: { status: Exclude<MediaStatus, 'ready'> }) {
  switch (status) {
    case 'processing':
      return <Badge variant="warning">Checking…</Badge>;
    case 'uploading':
      return <Badge variant="outline">Upload not finished</Badge>;
    case 'failed':
      return <Badge variant="destructive">Rejected</Badge>;
  }
}

function details({ kind, width, height, durationSeconds, sizeBytes }: MediaResponse): string {
  return [
    kind === 'video' ? 'Video' : 'Image',
    width && height && `${width} × ${height}`,
    durationSeconds && formatDuration(durationSeconds),
    formatBytes(sizeBytes),
  ]
    .filter(Boolean)
    .join(', ');
}
