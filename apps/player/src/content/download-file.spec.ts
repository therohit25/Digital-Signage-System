import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadFile } from './download-file';

/** Independent of the implementation being tested. */
async function sha256(bytes: BufferSource): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const data = new Uint8Array(20 * 1024 * 1024).map((_, index) => (index * 31) % 251);
const expected = {
  sizeBytes: data.length,
  sha256: await sha256(data),
  contentType: 'video/mp4' as const,
};

const serve = (body: Uint8Array<ArrayBuffer>, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      let offset = 0;
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (offset >= body.length) return controller.close();
          controller.enqueue(body.slice(offset, (offset += 1_000_003)));
        },
      });
      return new Response(stream, { status });
    }),
  );

describe('downloadFile', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('returns the verified file with its type', async () => {
    serve(data);
    const file = await downloadFile('http://x', expected);
    expect(file.type).toBe('video/mp4');
    expect(await sha256(await file.arrayBuffer())).toBe(expected.sha256);
  });

  it('rejects changed, truncated, oversized and failed downloads', async () => {
    const changed = data.slice();
    changed[12_345_678]! ^= 1;
    serve(changed);
    await expect(downloadFile('http://x', expected)).rejects.toThrow('damaged');
    serve(data.slice(0, -1));
    await expect(downloadFile('http://x', expected)).rejects.toThrow('damaged');
    serve(data);
    await expect(downloadFile('http://x', { ...expected, sizeBytes: 10 })).rejects.toThrow('larger');
    serve(data, 403);
    await expect(downloadFile('http://x', expected)).rejects.toThrow('403');
  });

  describe('timeouts', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('gives up on a stalled download', async () => {
      vi.stubGlobal('fetch', (_url: string, { signal }: RequestInit) =>
        Promise.resolve(
          new Response(
            new ReadableStream({
              start: (controller) =>
                signal!.addEventListener('abort', () => controller.error(new Error('aborted'))),
            }),
          ),
        ),
      );
      const result = expect(downloadFile('http://x', expected)).rejects.toThrow('aborted');
      await vi.advanceTimersByTimeAsync(30_000);
      await result;
    });
  });
});
