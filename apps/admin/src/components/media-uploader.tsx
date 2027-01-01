'use client';

import { UploadIcon } from 'lucide-react';
import { type DragEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { uploadFile } from '@/lib/upload-file';
import { cn } from '@/lib/utils';

interface Upload {
  id: number;
  name: string;
  progress: number;
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  error?: string;
}

export function MediaUploader({ organizationId }: { organizationId: string }) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const busy = uploads.some(({ status }) => status === 'waiting' || status === 'uploading');

  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  async function start(files: File[]) {
    if (busy || files.length === 0) return;
    const batch = files.map((file) => ({ file, id: nextId.current++ }));

    const update = (id: number, change: Partial<Upload>) =>
      setUploads((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));
    // Clears the results of the previous batch.
    setUploads(batch.map(({ file, id }) => ({ id, name: file.name, progress: 0, status: 'waiting' })));

    // One at a time, so a slow connection is not split between files.
    for (const { file, id } of batch) {
      update(id, { status: 'uploading' });
      try {
        const result = await uploadFile(organizationId, file, (progress) => update(id, { progress }));
        update(
          id,
          result.ok
            ? { status: 'done' }
            : { status: 'failed', error: result.details?.join('. ') ?? result.message },
        );
      } catch {
        update(id, { status: 'failed', error: 'Something went wrong. Try again' });
      }
    }
  }

  function onDragOver(event: DragEvent) {
    // Without this, the browser opens the file instead.
    event.preventDefault();
    setDragging(!busy);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void start(Array.from(event.dataTransfer.files));
  }

  // Finished files appear in the grid below.
  const visible = uploads.filter(({ status }) => status !== 'done');

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-wrap items-center justify-center gap-x-4 gap-y-3 rounded-xl border border-dashed border-input px-5 py-7 text-sm text-muted-foreground',
          dragging && 'border-primary bg-accent text-foreground',
        )}
      >
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,video/mp4"
          onChange={({ target }) => {
            const files = Array.from(target.files ?? []);
            // Lets the same file be chosen again.
            target.value = '';
            void start(files);
          }}
          aria-label="Files to upload"
          className="hidden"
        />
        <span className="max-sm:hidden">{dragging ? 'Drop to upload' : 'Drop files here, or'}</span>
        <Button onClick={() => input.current?.click()} disabled={busy}>
          <UploadIcon />
          {busy ? 'Uploading…' : 'Upload files'}
        </Button>
      </div>
      {visible.length > 0 && (
        <ul className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-sm" aria-live="polite">
          {visible.map(({ id, name, progress, status, error }) => (
            <li key={id} className="flex items-center justify-between gap-4">
              <span className="min-w-0 truncate">{name}</span>
              {status === 'failed' ? (
                <span className="text-destructive">{error}</span>
              ) : status === 'waiting' ? (
                <span className="text-muted-foreground">Waiting</span>
              ) : (
                <progress className="accent-primary" value={progress} aria-label={`Uploading ${name}`} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
