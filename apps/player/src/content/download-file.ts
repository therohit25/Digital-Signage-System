import type { ManifestItem } from '@signage/shared-types';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

/** Gives up when no data arrives for this long. Slow downloads may take as long as they need. */
const STALL_MS = 30_000;
/** Turning received data into blobs lets the browser move it from memory to disk. */
const FOLD_BYTES = 8 * 1024 * 1024;

type ExpectedFile = Pick<ManifestItem, 'sizeBytes' | 'sha256' | 'contentType'>;

/**
 * Downloads a file and verifies its size and SHA-256.
 *
 * The hash is computed in JavaScript, because the browser's own crypto.subtle needs HTTPS
 * and the whole file in memory at once.
 */
export async function downloadFile(url: string, expected: ExpectedFile): Promise<Blob> {
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), STALL_MS);
  const keepAlive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), STALL_MS);
  };

  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok || !response.body) throw new Error(`Download answered ${response.status}`);

    const reader = response.body.getReader();
    const hash = sha256.create();
    let folded = new Blob([]);
    let chunks: Uint8Array<ArrayBuffer>[] = [];
    let chunkBytes = 0;
    let size = 0;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      keepAlive();
      size += value.byteLength;
      if (size > expected.sizeBytes) throw new Error('The download is larger than expected');
      hash.update(value);
      chunks.push(value);
      chunkBytes += value.byteLength;
      if (chunkBytes >= FOLD_BYTES) {
        folded = new Blob([folded, ...chunks]);
        chunks = [];
        chunkBytes = 0;
      }
    }

    if (size !== expected.sizeBytes || bytesToHex(hash.digest()) !== expected.sha256) {
      throw new Error('The download is damaged');
    }
    return new Blob([folded, ...chunks], { type: expected.contentType });
  } finally {
    clearTimeout(timer);
    // Stops the transfer after an error. Has no effect on a finished one.
    controller.abort();
  }
}
