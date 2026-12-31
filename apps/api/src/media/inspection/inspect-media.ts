import { createHash } from 'node:crypto';
import type { MediaContentType } from '@signage/shared-types';
import { imageSize } from 'image-size';
import { InvalidMediaError } from './invalid-media.error.js';
import { Mp4Inspector } from './mp4-inspector.js';

export interface MediaInfo {
  sha256: string;
  width: number;
  height: number;
  durationSeconds: number | null;
}

/** Larger images exhaust the memory of many TVs. */
const MAX_IMAGE_SIDE = 8192;

const IMAGE_FORMATS: Partial<Record<MediaContentType, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Checks what a file really contains, whatever its name and declared type claim. */
export async function inspectMedia(
  file: AsyncIterable<Uint8Array>,
  expected: { contentType: MediaContentType; sizeBytes: number },
): Promise<MediaInfo> {
  const hash = createHash('sha256');
  const video = expected.contentType === 'video/mp4' ? new Mp4Inspector() : null;
  // Only images are held in memory. Their size was limited when the upload was created.
  const imageChunks: Uint8Array[] = [];
  let size = 0;

  for await (const chunk of file) {
    size += chunk.byteLength;
    // Leaving the loop also stops the download.
    if (size > expected.sizeBytes) break;
    hash.update(chunk);
    if (video) video.push(chunk);
    else imageChunks.push(chunk);
  }
  if (size !== expected.sizeBytes) {
    throw new InvalidMediaError('The upload does not match the selected file. Upload it again');
  }

  const info = video
    ? video.finish()
    : { ...inspectImage(Buffer.concat(imageChunks), expected.contentType), durationSeconds: null };
  return { sha256: hash.digest('hex'), ...info };
}

function inspectImage(image: Buffer, contentType: MediaContentType): { width: number; height: number } {
  let result: ReturnType<typeof imageSize>;
  try {
    result = imageSize(image);
  } catch {
    throw new InvalidMediaError('This is not a valid image');
  }
  if (result.type !== IMAGE_FORMATS[contentType]) {
    throw new InvalidMediaError('The file contents do not match its type');
  }
  const { width, height } = result;
  if (!width || !height) throw new InvalidMediaError('This is not a valid image');
  if (Math.max(width, height) > MAX_IMAGE_SIDE) {
    throw new InvalidMediaError(
      `The image is ${width} × ${height} pixels. The limit is ${MAX_IMAGE_SIDE} on each side`,
    );
  }
  // EXIF orientations 5 to 8 are turned by 90 degrees.
  return (result.orientation ?? 1) >= 5 ? { width: height, height: width } : { width, height };
}
