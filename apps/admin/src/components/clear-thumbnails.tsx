'use client';

import { useEffect } from 'react';
import { clearThumbnails } from '@/lib/thumbnails';

/** Shown on the sign-in page, which every session ends on. */
export function ClearThumbnails() {
  useEffect(() => void clearThumbnails(), []);
  return null;
}
