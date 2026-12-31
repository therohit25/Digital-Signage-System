'use client';

import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { uploadFile } from '@/lib/upload-file';

interface Upload {
  id: number;
  name: string;
  progress: number;
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  error?: string;
}

export function MediaUploader({ organizationId }: { organizationId: string }) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const busy = uploads.some(({ status }) => status === 'waiting' || status === 'uploading');

  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  async function start(event: ChangeEvent<HTMLInputElement>) {
    const batch = Array.from(event.target.files ?? [], (file) => ({ file, id: nextId.current++ }));
    // Lets the same file be chosen again.
    event.target.value = '';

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

  // Finished files appear in the table below.
  const visible = uploads.filter(({ status }) => status !== 'done');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Media</h2>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,video/mp4"
          onChange={start}
          aria-label="Files to upload"
          className="hidden"
        />
        <Button onClick={() => input.current?.click()} disabled={busy}>
          {busy ? 'Uploading…' : 'Upload files'}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        JPEG, PNG and WebP images, and MP4 videos in H.264 format.
      </p>
      {visible.length > 0 && (
        <ul className="flex flex-col gap-2 rounded-lg border p-3 text-sm" aria-live="polite">
          {visible.map(({ id, name, progress, status, error }) => (
            <li key={id} className="flex items-center justify-between gap-4">
              <span className="min-w-0 truncate">{name}</span>
              {status === 'failed' ? (
                <span className="text-destructive">{error}</span>
              ) : status === 'waiting' ? (
                <span className="text-muted-foreground">Waiting</span>
              ) : (
                <progress value={progress} aria-label={`Uploading ${name}`} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
