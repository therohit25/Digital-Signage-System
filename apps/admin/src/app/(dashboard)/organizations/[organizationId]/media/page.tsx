import type { MediaResponse } from '@signage/shared-types';
import { AutoRefresh } from '@/components/auto-refresh';
import { TextField } from '@/components/fields';
import { FormDialog } from '@/components/form-dialog';
import { LocalTime } from '@/components/local-time';
import { MediaPreview } from '@/components/media-preview';
import { MediaUploader } from '@/components/media-uploader';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { deleteMedia, renameMedia } from '@/lib/actions';
import { formatBytes, formatDuration } from '@/lib/format';
import { pageNumber } from '@/lib/pagination';
import { canManage, getSessionApi, orNotFound, requireUser } from '@/lib/session';

export const metadata = { title: 'Media' };

export default async function MediaPage({
  params,
  searchParams,
}: PageProps<'/organizations/[organizationId]/media'>) {
  const manage = canManage(await requireUser());
  const { organizationId } = await params;
  const page = pageNumber((await searchParams).page);
  const media = await orNotFound((await getSessionApi()).media.list(organizationId, { page }));

  return (
    <>
      {media.items.some(({ status }) => status === 'processing') && <AutoRefresh seconds={2} />}
      {manage ? (
        <MediaUploader organizationId={organizationId} />
      ) : (
        <h2 className="text-lg font-medium">Media</h2>
      )}
      {media.total === 0 ? (
        <p className="text-muted-foreground">No media yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {media.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="whitespace-normal">
                  <div className="font-medium break-all">{item.name}</div>
                  <div className="text-muted-foreground">{details(item)}</div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <MediaStatusBadge media={item} />
                </TableCell>
                <TableCell>
                  <LocalTime value={item.createdAt} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    {item.status === 'ready' && (
                      <MediaPreview
                        organizationId={organizationId}
                        mediaId={item.id}
                        name={item.name}
                        kind={item.kind}
                      />
                    )}
                    {manage && item.status === 'ready' && (
                      <FormDialog
                        trigger="Rename"
                        triggerLabel={`Rename ${item.name}`}
                        title="Rename media"
                        submitLabel="Save"
                        action={renameMedia.bind(null, organizationId, item.id)}
                      >
                        <TextField label="Name" name="name" maxLength={255} defaultValue={item.name} />
                      </FormDialog>
                    )}
                    {manage && (
                      <FormDialog
                        trigger="Delete"
                        triggerLabel={`Delete ${item.name}`}
                        title="Delete media?"
                        description={`${item.name} will be deleted from storage. This cannot be undone.`}
                        submitLabel="Delete"
                        destructive
                        action={deleteMedia.bind(null, organizationId, item.id)}
                      />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination {...media} />
    </>
  );
}

function MediaStatusBadge({ media }: { media: MediaResponse }) {
  switch (media.status) {
    case 'ready':
      return <Badge variant="secondary">Ready</Badge>;
    case 'processing':
      return <Badge variant="outline">Checking</Badge>;
    case 'uploading':
      return <Badge variant="outline">Upload not finished</Badge>;
    case 'failed':
      return (
        <div className="flex flex-col items-start gap-1">
          <Badge variant="destructive">Rejected</Badge>
          <span>{media.failureReason}</span>
        </div>
      );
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
