'use client';

import type { MediaKind } from '@signage/shared-types';
import { FilmIcon, ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadThumbnail } from '@/lib/thumbnails';
import { cn } from '@/lib/utils';

interface MediaThumbnailProps {
  organizationId: string;
  mediaId: string;
  kind: MediaKind;
  className?: string;
}

/** A 16:9 picture of a file, loaded once it scrolls into view. The name must be shown next to it. */
export function MediaThumbnail({ organizationId, mediaId, kind, className }: MediaThumbnailProps) {
  const box = useRef<HTMLSpanElement>(null);
  const [picture, setPicture] = useState<{ mediaId: string; url: string } | null>(null);

  useEffect(() => {
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        loadThumbnail(organizationId, mediaId, kind).then(
          (url) => active && setPicture({ mediaId, url }),
          // The icon stays.
          () => undefined,
        );
      },
      { rootMargin: '200px' },
    );
    if (box.current) observer.observe(box.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [organizationId, mediaId, kind]);

  const Icon = kind === 'video' ? FilmIcon : ImageIcon;
  return (
    <span
      ref={box}
      className={cn('flex aspect-video items-center justify-center overflow-hidden bg-black text-white/50', className)}
    >
      {picture?.mediaId === mediaId ? (
        // An object URL, which next/image cannot load.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picture.url} alt="" className="size-full object-contain" />
      ) : (
        <Icon className="size-6 max-h-1/2" strokeWidth={1.5} aria-hidden="true" />
      )}
    </span>
  );
}
