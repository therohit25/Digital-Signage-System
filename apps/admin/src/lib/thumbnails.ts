import type { MediaKind } from '@signage/shared-types';

const CACHE = 'thumbnails';
const WIDTH = 480;
const QUALITY = 0.8;
const MAX_PARALLEL = 3;
const TIMEOUT_MS = 15_000;
/** Films often fade in from black. */
const VIDEO_POSITION_SECONDS = 3;

const loaded = new Map<string, Promise<string>>();
const waiting: (() => void)[] = [];
let running = 0;

/**
 * An object URL of a small picture of a media file. The file is downloaded once per browser,
 * because downloads count towards storage traffic. A file never changes, so the picture stays valid.
 */
export function loadThumbnail(organizationId: string, mediaId: string, kind: MediaKind): Promise<string> {
  let result = loaded.get(mediaId);
  if (!result) {
    result = fromCacheOrFile(organizationId, mediaId, kind).then((blob) => URL.createObjectURL(blob));
    // Lets a later attempt try again.
    result.catch(() => loaded.delete(mediaId));
    loaded.set(mediaId, result);
  }
  return result;
}

/** For shared computers: the next person must not find pictures of private files. */
export async function clearThumbnails(): Promise<void> {
  loaded.clear();
  if ('caches' in window) await caches.delete(CACHE);
}

async function fromCacheOrFile(organizationId: string, mediaId: string, kind: MediaKind): Promise<Blob> {
  // Only available over HTTPS and on localhost.
  const cache = 'caches' in window ? await caches.open(CACHE) : null;
  const key = `/thumbnails/${mediaId}`;
  const cached = await cache?.match(key);
  if (cached) return cached.blob();

  const blob = await inTurn(async () => {
    const response = await fetch(`/api/organizations/${organizationId}/media/${mediaId}/preview-url`);
    if (!response.ok) throw new Error(`No preview: ${response.status}`);
    const { url } = (await response.json()) as { url: string };
    return kind === 'video' ? drawVideo(url) : drawImage(url);
  });
  // Without room to store it, the picture still shows.
  await cache?.put(key, new Response(blob)).catch(() => undefined);
  return blob;
}

async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function drawImage(url: string): Promise<Blob> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Storage answered ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    return await draw(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function drawVideo(url: string): Promise<Blob> {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('The video took too long')), TIMEOUT_MS);
      video.onloadedmetadata = () => {
        video.currentTime = Math.min(VIDEO_POSITION_SECONDS, video.duration / 2);
      };
      video.onseeked = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('The video cannot be shown'));
      };
      video.src = url;
    });
    return await draw(video, video.videoWidth, video.videoHeight);
  } finally {
    // Stops the download.
    video.removeAttribute('src');
    video.load();
  }
}

function draw(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(WIDTH, width);
  canvas.height = Math.max(1, Math.round((canvas.width * height) / width));
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not make a thumbnail'))),
      'image/jpeg',
      QUALITY,
    ),
  );
}
