'use client';

import type { MediaKind } from '@signage/shared-types';
import { useState } from 'react';
import { PlayIcon } from 'lucide-react';
import { MediaThumbnail } from '@/components/media-thumbnail';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { DataResult } from '@/lib/action-result';
import { getPreviewUrl } from '@/lib/actions';

interface MediaPreviewProps {
  organizationId: string;
  mediaId: string;
  name: string;
  kind: MediaKind;
}

/** A thumbnail that opens the file. The full file loads only then, because each view counts towards storage traffic. */
export function MediaPreview({ organizationId, mediaId, name, kind }: MediaPreviewProps) {
  const [result, setResult] = useState<DataResult<{ url: string }> | null>(null);

  async function onOpenChange(open: boolean) {
    setResult(null);
    if (open) setResult(await getPreviewUrl(organizationId, mediaId));
  }

  return (
    <Dialog onOpenChange={onOpenChange}>
      <DialogTrigger
        aria-label={`Preview ${name}`}
        className="relative block w-full cursor-pointer overflow-hidden rounded-lg outline-none hover:ring-3 hover:ring-primary focus-visible:ring-3 focus-visible:ring-ring"
      >
        <MediaThumbnail organizationId={organizationId} mediaId={mediaId} kind={kind} className="w-full" />
        {kind === 'video' && (
          <span className="absolute bottom-2 left-2 flex size-8 items-center justify-center rounded-full bg-black/70 text-white">
            <PlayIcon className="size-4 fill-current" aria-hidden="true" />
          </span>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-8">{name}</DialogTitle>
        </DialogHeader>
        {!result && <p className="text-muted-foreground">Loading…</p>}
        {result && !result.ok && (
          <p role="alert" className="text-destructive">
            {result.message}
          </p>
        )}
        {result?.ok && kind === 'video' && (
          <video src={result.data.url} controls autoPlay muted className="max-h-[70vh] w-full bg-black" />
        )}
        {result?.ok && kind === 'image' && (
          // next/image would send private files through its own cache.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={result.data.url} alt={name} className="max-h-[70vh] w-full object-contain" />
        )}
      </DialogContent>
    </Dialog>
  );
}
