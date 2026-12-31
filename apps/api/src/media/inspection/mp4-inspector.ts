import { InvalidMediaError } from './invalid-media.error.js';

export interface VideoInfo {
  width: number;
  height: number;
  durationSeconds: number;
}

/** Real files stay far below this, even videos of several hours. */
const MAX_MOOV_BYTES = 32 * 1024 * 1024;
const MAX_FTYP_BYTES = 4096;

/**
 * Reads an MP4 as it streams past, keeping only its index (the "moov" box) in memory.
 * An MP4 is a list of boxes: a 4-byte size, a 4-byte type, then the contents. "moov"
 * may come before or after the video data.
 */
export class Mp4Inspector {
  private header = Buffer.alloc(0);
  private box: { type: string; remaining: number; chunks: Buffer[] | null } | null = null;
  private sawFtyp = false;
  private moov: Buffer | null = null;

  push(chunk: Uint8Array): void {
    let data = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    while (data.length > 0) {
      data = this.box ? this.readContents(data) : this.readHeader(data);
    }
  }

  finish(): VideoInfo {
    // A last box may declare its size as "until the end of the file".
    if (this.box?.remaining === Infinity) this.closeBox();
    // A few stray bytes after the last box are harmless.
    if (this.box) throw new InvalidMediaError('The video file is incomplete');
    if (!this.sawFtyp || !this.moov) throw new InvalidMediaError('This is not a valid MP4 video');
    try {
      return readMoov(this.moov);
    } catch (error) {
      // Reading past the end of a damaged box.
      if (error instanceof RangeError) throw new InvalidMediaError('The video file is damaged');
      throw error;
    }
  }

  private readHeader(data: Buffer): Buffer {
    const wanted = this.header.length >= 8 && this.header.readUInt32BE(0) === 1 ? 16 : 8;
    const taken = data.subarray(0, wanted - this.header.length);
    this.header = Buffer.concat([this.header, taken]);
    const rest = data.subarray(taken.length);
    if (this.header.length < wanted) return rest;

    const shortSize = this.header.readUInt32BE(0);
    // 1 means that a 64-bit size follows, so another 8 bytes are needed.
    if (shortSize === 1 && wanted === 8) return rest;

    const type = this.header.toString('latin1', 4, 8);
    const size =
      shortSize === 0 ? Infinity : shortSize === 1 ? Number(this.header.readBigUInt64BE(8)) : shortSize;
    const remaining = size - wanted;
    if (remaining < 0) throw new InvalidMediaError('This is not a valid MP4 video');
    if (!this.sawFtyp && type !== 'ftyp') throw new InvalidMediaError('This is not a valid MP4 video');
    if (type === 'moov' && remaining !== Infinity && remaining > MAX_MOOV_BYTES) {
      throw new InvalidMediaError('The video has too much index data');
    }

    const keep = type === 'moov' || (type === 'ftyp' && remaining <= MAX_FTYP_BYTES);
    this.header = Buffer.alloc(0);
    this.box = { type, remaining, chunks: keep ? [] : null };
    if (remaining === 0) this.closeBox();
    return rest;
  }

  private readContents(data: Buffer): Buffer {
    const box = this.box!;
    const taken = data.subarray(0, Math.min(data.length, box.remaining));
    box.remaining -= taken.length;
    // Copied, because the stream may reuse its buffers.
    box.chunks?.push(Buffer.from(taken));
    if (box.remaining === 0) this.closeBox();
    return data.subarray(taken.length);
  }

  private closeBox(): void {
    const { type, chunks } = this.box!;
    this.box = null;
    if (type === 'ftyp') {
      this.sawFtyp = true;
      if (chunks && Buffer.concat(chunks).toString('latin1', 0, 4) === 'qt  ') {
        throw new InvalidMediaError('This is a QuickTime video. Export it as MP4 (H.264)');
      }
    }
    if (type === 'moov' && chunks) this.moov = Buffer.concat(chunks);
  }
}

function readMoov(moov: Buffer): VideoInfo {
  const video = children(moov, 'trak').find((track) => {
    const handler = descend(track, 'mdia', 'hdlr');
    return handler?.toString('latin1', 8, 12) === 'vide';
  });
  const trackHeader = video && child(video, 'tkhd');
  const descriptions = video && descend(video, 'mdia', 'minf', 'stbl', 'stsd');
  if (!trackHeader || !descriptions) throw new InvalidMediaError('The file contains no video');

  // Skips version, flags and entry count; the first entry is a box named after the codec.
  const codec = descriptions.toString('latin1', 12, 16);
  if (codec !== 'avc1' && codec !== 'avc3') {
    throw new InvalidMediaError(
      `The video uses ${codecName(codec)}, which many TVs cannot play. Convert it to MP4 with H.264`,
    );
  }

  const durationSeconds = readDuration(moov);
  if (!(durationSeconds > 0)) {
    throw new InvalidMediaError('The video does not state its duration. Export it again as a standard MP4');
  }
  return { ...readDimensions(trackHeader), durationSeconds };
}

function readDuration(moov: Buffer): number {
  const header = child(moov, 'mvhd');
  if (!header) return 0;
  const version = header.readUInt8(0);
  const timescale = header.readUInt32BE(version === 1 ? 20 : 12);
  const duration = version === 1 ? Number(header.readBigUInt64BE(24)) : header.readUInt32BE(16);
  // All ones means "unknown".
  const unknown = version === 1 ? duration >= Number.MAX_SAFE_INTEGER : duration === 0xffffffff;
  return unknown || timescale === 0 ? 0 : Math.round((duration / timescale) * 1000) / 1000;
}

function readDimensions(trackHeader: Buffer): { width: number; height: number } {
  const matrix = trackHeader.readUInt8(0) === 1 ? 52 : 40;
  // 16.16 fixed-point numbers after the 36-byte matrix.
  const width = Math.round(trackHeader.readUInt32BE(matrix + 36) / 65536);
  const height = Math.round(trackHeader.readUInt32BE(matrix + 40) / 65536);
  if (width === 0 || height === 0) throw new InvalidMediaError('The video has no picture size');
  // Phones record sideways and store a 90 degree turn: the matrix then starts with 0.
  const turned = trackHeader.readInt32BE(matrix) === 0 && trackHeader.readInt32BE(matrix + 4) !== 0;
  return turned ? { width: height, height: width } : { width, height };
}

function codecName(codec: string): string {
  if (codec === 'hvc1' || codec === 'hev1') return 'H.265 (HEVC)';
  if (codec === 'av01') return 'AV1';
  if (codec === 'vp09') return 'VP9';
  return 'an unsupported format';
}

function descend(box: Buffer, ...path: string[]): Buffer | undefined {
  return path.reduce<Buffer | undefined>((parent, type) => parent && child(parent, type), box);
}

const child = (box: Buffer, type: string): Buffer | undefined => children(box, type)[0];

function children(box: Buffer, type: string): Buffer[] {
  const found: Buffer[] = [];
  let offset = 0;
  while (offset + 8 <= box.length) {
    const size = box.readUInt32BE(offset) || box.length - offset;
    if (size < 8 || offset + size > box.length) throw new InvalidMediaError('The video file is damaged');
    if (box.toString('latin1', offset + 4, offset + 8) === type) {
      found.push(box.subarray(offset + 8, offset + size));
    }
    offset += size;
  }
  return found;
}
