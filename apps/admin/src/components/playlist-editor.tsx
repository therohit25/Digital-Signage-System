'use client';

import type { MediaKind, PlaylistItem, PlaylistResponse } from '@signage/shared-types';
import { ArrowDownIcon, ArrowUpIcon, XIcon } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Failure } from '@/lib/action-result';
import { savePlaylistItems } from '@/lib/actions';
import { formatDuration } from '@/lib/format';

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
      {rows.length === 0 ? (
        <p className="text-muted-foreground">This playlist is empty.</p>
      ) : (
        <ol className="divide-y rounded-lg border">
          {rows.map((row, index) => (
            <li key={row.key} className="flex items-center gap-3 p-3 text-sm">
              <span className="w-6 text-right text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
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
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm text-muted-foreground">
          {rows.length} {rows.length === 1 ? 'item' : 'items'}, {formatDuration(total)} in total. Repeats
          from the start.
        </p>
        {!readOnly && (
          <>
            <span role="status" className="text-sm text-muted-foreground">
              {dirty ? 'Unsaved changes' : ''}
            </span>
            <MediaPicker media={media} onPick={add} disabled={saving || rows.length >= MAX_ITEMS} />
            <Button onClick={save} disabled={!dirty || invalid || saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </>
        )}
      </div>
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
  );
}

function MediaPicker({
  media,
  onPick,
  disabled,
}: {
  media: MediaChoice[];
  onPick: (media: MediaChoice) => void;
  disabled: boolean;
}) {
  const [filter, setFilter] = useState('');
  const matches = media.filter(({ name }) => name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <Dialog onOpenChange={() => setFilter('')}>
      <DialogTrigger render={<Button variant="outline" disabled={disabled} />}>Add media</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add media</DialogTitle>
        </DialogHeader>
        {media.length === 0 ? (
          <p>Upload files in the Media tab first.</p>
        ) : (
          <>
            <Input
              type="search"
              placeholder="Search by name"
              aria-label="Search media by name"
              value={filter}
              onChange={({ target }) => setFilter(target.value)}
            />
            <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
              {matches.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <span className="text-muted-foreground">
                    {item.kind === 'video' ? formatDuration(item.durationSeconds ?? 0) : 'Image'}
                  </span>
                  <Button size="sm" variant="outline" aria-label={`Add ${item.name}`} onClick={() => onPick(item)}>
                    Add
                  </Button>
                </li>
              ))}
              {matches.length === 0 && <li className="text-muted-foreground">Nothing found.</li>}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
