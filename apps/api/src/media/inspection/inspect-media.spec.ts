import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { MediaContentType } from '@signage/shared-types';
import { describe, expect, it } from 'vitest';
import { inspectMedia } from './inspect-media.js';

const fixture = (name: string) => readFileSync(new URL(`../../../test/fixtures/${name}`, import.meta.url));

async function* inChunks(file: Buffer, size: number) {
  for (let offset = 0; offset < file.length; offset += size) yield file.subarray(offset, offset + size);
}

const inspect = (file: Buffer, contentType: MediaContentType = 'video/mp4', chunkSize = 1000) =>
  inspectMedia(inChunks(file, chunkSize), { contentType, sizeBytes: file.length });

describe('inspectMedia', () => {
  // One byte at a time splits every header, as a slow network might.
  it.each([1, 7, 1000, 1_000_000])('reads MP4 files in chunks of %i bytes', async (chunkSize) => {
    for (const name of ['moov-first.mp4', 'moov-last.mp4']) {
      const file = fixture(name);
      expect(await inspect(file, 'video/mp4', chunkSize)).toEqual({
        sha256: createHash('sha256').update(file).digest('hex'),
        width: 128,
        height: 72,
        durationSeconds: 2,
      });
    }
  });

  it('swaps the sides of a video recorded sideways', async () => {
    expect(await inspect(fixture('rotated.mp4'))).toMatchObject({ width: 72, height: 128 });
  });

  it('understands 64-bit box sizes and a last box without a size', async () => {
    const file = fixture('moov-first.mp4');
    const mdat = file.indexOf('mdat') - 4;
    const contents = file.subarray(mdat + 8);
    const wide = Buffer.alloc(16);
    wide.writeUInt32BE(1, 0);
    wide.write('mdat', 4);
    wide.writeBigUInt64BE(BigInt(contents.length + 16), 8);
    const open = Buffer.from([0, 0, 0, 0, ...Buffer.from('mdat')]);
    for (const header of [wide, open]) {
      const changed = Buffer.concat([file.subarray(0, mdat), header, contents]);
      expect(await inspect(changed, 'video/mp4', 5)).toMatchObject({ durationSeconds: 2 });
    }
  });

  it.each([
    ['an H.265 video', 'hevc.mp4', /H\.265 \(HEVC\).*H\.264/],
    ['a video without a duration', 'fragmented.mp4', /duration/],
    ['an image renamed to .mp4', 'image.png', /not a valid MP4/],
  ])('rejects %s', async (_name, file, message) => {
    await expect(inspect(fixture(file))).rejects.toThrow(message);
  });

  it('rejects truncated and damaged videos with a readable message', async () => {
    const file = fixture('moov-last.mp4');
    await expect(inspect(file.subarray(0, file.length - 200))).rejects.toThrow(/incomplete/);

    // Whatever byte is damaged, the outcome is a result or a clear rejection, never a crash.
    const moov = file.indexOf('moov') - 4;
    for (let offset = moov; offset < file.length; offset += 1) {
      const damaged = Buffer.from(file);
      damaged[offset] = 0xff;
      const error: unknown = await inspect(damaged).then(
        () => null,
        (reason: unknown) => reason,
      );
      if (error) expect(error).toMatchObject({ name: 'InvalidMediaError' });
    }
  });

  it.each([
    ['image.png', 'image/png'],
    ['image.jpg', 'image/jpeg'],
    ['image.webp', 'image/webp'],
  ] as const)('reads the size of %s', async (name, contentType) => {
    expect(await inspect(fixture(name), contentType)).toMatchObject({
      width: 64,
      height: 48,
      durationSeconds: null,
    });
  });

  it('rejects images that are not what they claim', async () => {
    await expect(inspect(fixture('image.png'), 'image/jpeg')).rejects.toThrow(/do not match/);
    await expect(inspect(Buffer.from('<svg onload="alert(1)"/>'), 'image/png')).rejects.toThrow();
    await expect(inspect(fixture('image.jpg').subarray(0, 40), 'image/jpeg')).rejects.toThrow(/not a valid image/);
  });

  it('rejects images too large for a TV', async () => {
    const huge = Buffer.from(fixture('image.png'));
    huge.writeUInt32BE(20_000, 16);
    await expect(inspect(huge, 'image/png')).rejects.toThrow(/20000 × 48/);
  });

  it('stops reading a file that is larger than announced', async () => {
    let sent = 0;
    async function* endless() {
      for (;;) {
        sent += 1;
        yield Buffer.alloc(1000);
      }
    }
    await expect(
      inspectMedia(endless(), { contentType: 'image/png', sizeBytes: 5000 }),
    ).rejects.toThrow(/does not match/);
    expect(sent).toBe(6);
  });
});
