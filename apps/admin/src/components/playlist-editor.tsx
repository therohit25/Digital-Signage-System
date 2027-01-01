'use client';

import type { MediaKind, PlaylistItem, PlaylistResponse } from '@signage/shared-types';
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, ListVideoIcon, PlusIcon, XIcon } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { EmptyState } from '@/components/empty-state';
import { MediaThumbnail } from '@/components/media-thumbnail';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Failure } from '@/lib/action-result';
import { savePlaylistItems } from '@/lib/actions';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';

const DEFAULT_IMAGE_SECONDS = 10;
const MAX_ITEMS = 200;

interface MediaChoice {
  id: string;
  name: string;
  kind: MediaKind;
  durationSeconds: number | null;
}

/** The same file may appear several times, so every row needs a key of its own. */
type Row = PlaylistItem & { key: number };

interface PlaylistEditorProps {
  organizationId: string;
  playlist: PlaylistResponse;
  media: MediaChoice[];
  readOnly: boolean;
}

export function PlaylistEditor({ organizationId, playlist, media, readOnly }: PlaylistEditorProps) {
  const nextKey = useRef(playlist.items.length);
  const [rows, setRows] = useState<Row[]>(() => playlist.items.map((item, key) => ({ ...item, key })));
  // The version these rows are based on. Kept here, so that a refresh of the page cannot
  // make us overwrite a change that this editor has not shown.
  const [version, setVersion] = useState(playlist.version);
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, startSaving] = useTransition();
  const [dragged, setDragged] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(next: Row[]) {
    setRows(next);
    setDirty(true);
  }

  function move(index: number, offset: number) {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    if (row) next.splice(index + offset, 0, row);
    change(next);
  }

  function endDrag() {
    setDragged(null);
    setDropAt(null);
  }

  function add({ id, name, kind, durationSeconds }: MediaChoice) {
    const row = { mediaId: id, name, kind, durationSeconds: durationSeconds ?? DEFAULT_IMAGE_SECONDS };
    change([...rows, { ...row, key: nextKey.current++ }]);
  }

  function save() {
    startSaving(async () => {
      const result = await savePlaylistItems(organizationId, playlist.id, {
        version,
        items: rows.map(({ mediaId, kind, durationSeconds }) =>
          kind === 'image' ? { mediaId, durationSeconds } : { mediaId },
        ),
      });
      if (!result.ok) return setFailure(result);
      setFailure(null);
      setVersion(result.data.version);
      setDirty(false);
    });
  }

  const invalid = rows.some(
    ({ kind, durationSeconds }) =>
      kind === 'image' &&
      !(Number.isInteger(durationSeconds) && durationSeconds >= 1 && durationSeconds <= 86_400),
  );
  const total = rows.reduce((sum, { durationSeconds }) => sum + (durationSeconds || 0), 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Stays in view, so that saving a long playlist needs no scrolling. */}
      <div className="sticky top-14 z-10 flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{formatDuration(total)}</span> in total, {rows.length}{' '}
            {rows.length === 1 ? 'item' : 'items'}, then repeats
          </p>
          {!readOnly && (
            <>
              <span role="status" className="text-sm text-warning">
                {dirty ? 'Unsaved changes' : ''}
              </span>
              <MediaPicker
                organizationId={organizationId}
                media={media}
                rows={rows}
                onPick={add}
                disabled={saving || rows.length >= MAX_ITEMS}
              />
              <Button onClick={save} disabled={!dirty || invalid || saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </>
          )}
        </div>
        {rows.length > 0 && <Timeline rows={rows} />}
        {invalid && (
          <p role="alert" className="text-sm text-destructive">
            Enter a whole number of seconds, from 1 to 86400, for every image.
          </p>
        )}
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure.details?.join('. ') ?? failure.message}
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={ListVideoIcon} title="This playlist is empty">
          {!readOnly && 'Choose Add media, pick your files, then save.'}
        </EmptyState>
      ) : (
        <ol className="divide-y overflow-hidden rounded-xl border bg-card">
          {rows.map((row, index) => (
            <li
              key={row.key}
              onDragOver={(event) => {
                if (dragged === null) return;
                event.preventDefault();
                setDropAt(index);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragged !== null && dragged !== index) move(dragged, index - dragged);
                endDrag();
              }}
              className={cn(
                'flex flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm sm:flex-nowrap',
                dragged === index && 'opacity-40',
                dropAt === index && dragged !== index && 'bg-accent',
              )}
            >
              {!readOnly && (
                // For the mouse. The arrow buttons do the same for everyone else.
                <span
                  draggable={!saving}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    // Firefox only drags when there is data.
                    event.dataTransfer.setData('text/plain', row.name);
                    const item = event.currentTarget.closest('li');
                    if (item) event.dataTransfer.setDragImage(item, 16, 24);
                    setDragged(index);
                  }}
                  onDragEnd={endDrag}
                  aria-hidden="true"
                  title="Drag to move"
                  className="cursor-grab text-muted-foreground max-sm:hidden"
                >
                  <GripVerticalIcon className="size-4" />
                </span>
              )}
              <span className="w-5 text-right text-muted-foreground tabular-nums">{index + 1}</span>
              <MediaThumbnail
                organizationId={organizationId}
                mediaId={row.mediaId}
                kind={row.kind}
                className="w-20 shrink-0 rounded-md"
              />
              <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
              <div className="flex items-center justify-end gap-3 max-sm:w-full">
                {row.kind === 'image' && !readOnly ? (
                  <label className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={86_400}
                      className="w-20"
                      aria-label={`Seconds to show ${row.name}, item ${index + 1}`}
                      value={Number.isNaN(row.durationSeconds) ? '' : row.durationSeconds}
                      disabled={saving}
                      onChange={({ target }) =>
                        change(
                          rows.map((other) =>
                            other === row ? { ...row, durationSeconds: target.valueAsNumber } : other,
                          ),
                        )
                      }
                    />
                    seconds
                  </label>
                ) : (
                  <span className="text-muted-foreground">
                    {row.kind === 'video' ? 'Video' : 'Image'}, {formatDuration(row.durationSeconds)}
                  </span>
                )}
                {!readOnly && (
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move item ${index + 1} up`}
                      disabled={saving || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move item ${index + 1} down`}
                      disabled={saving || index === rows.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDownIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove item ${index + 1}`}
                      disabled={saving}
                      onClick={() => change(rows.filter((other) => other !== row))}
                    >
                      <XIcon />
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Every item as wide as the time it takes. */
function Timeline({ rows }: { rows: Row[] }) {
  return (
    <div className="flex h-2 gap-px overflow-hidden rounded-full" aria-hidden="true">
      {rows.map((row, index) => (
        <span
          key={row.key}
          title={`${index + 1}. ${row.name}, ${formatDuration(row.durationSeconds || 0)}`}
          className={row.kind === 'video' ? 'bg-primary' : 'bg-primary/45'}
          style={{ flexGrow: row.durationSeconds || 0 }}
        />
      ))}
    </div>
  );
}

function MediaPicker({
  organizationId,
  media,
  rows,
  onPick,
  disabled,
}: {
  organizationId: string;
  media: MediaChoice[];
  rows: Row[];
  onPick: (media: MediaChoice) => void;
  disabled: boolean;
}) {
  const [filter, setFilter] = useState('');
  const matches = media.filter(({ name }) => name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <Dialog onOpenChange={() => setFilter('')}>
      <DialogTrigger render={<Button variant="outline" disabled={disabled} />}>
        <PlusIcon />
        Add media
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add media</DialogTitle>
          <DialogDescription>Click a file to add it to the end. You can add it more than once.</DialogDescription>
        </DialogHeader>
        {media.length === 0 ? (
          <p>Upload files in Media first.</p>
        ) : (
          <>
            <Input
              type="search"
              placeholder="Search by name"
              aria-label="Search media by name"
              value={filter}
              onChange={({ target }) => setFilter(target.value)}
            />
            <ul className="-m-1 grid max-h-[55dvh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-4">
              {matches.map((item) => {
                const used = rows.filter(({ mediaId }) => mediaId === item.id).length;
                return (
                  <li key={item.id} className="min-w-0">
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`Add ${item.name}`}
                      onClick={() => onPick(item)}
                      className="group flex w-full cursor-pointer flex-col gap-1.5 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="relative block w-full overflow-hidden rounded-lg group-hover:ring-3 group-hover:ring-primary">
                        <MediaThumbnail
                          organizationId={organizationId}
                          mediaId={item.id}
                          kind={item.kind}
                          className="w-full"
                        />
                        {used > 0 && (
                          <span className="absolute top-1.5 right-1.5 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                            {used === 1 ? 'Added' : `Added ${used} times`}
                          </span>
                        )}
                      </span>
                      <span className="w-full truncate">{item.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.kind === 'video' ? `Video, ${formatDuration(item.durationSeconds ?? 0)}` : 'Image'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {matches.length === 0 && <p className="text-muted-foreground">Nothing found.</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
