/** Where media files live. Implement this to replace Supabase. */
export abstract class ObjectStorage {
  /** A URL that accepts one PUT of a new file at `path`. */
  abstract createUploadUrl(path: string): Promise<string>;

  /** A URL that anyone can read the file from until it expires. */
  abstract createDownloadUrl(path: string, expiresInSeconds: number): Promise<string>;

  /** Throws `ObjectNotFoundError` when there is no such file. */
  abstract read(path: string): Promise<AsyncIterable<Uint8Array>>;

  /** Succeeds when the file is already gone. */
  abstract remove(path: string): Promise<void>;
}

export class ObjectNotFoundError extends Error {
  override readonly name = 'ObjectNotFoundError';
}
