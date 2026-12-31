import type { DeviceManifest } from '@signage/shared-types';

/** Keeps the active manifest and its files on the TV. Files are identified by their SHA-256. */
export interface ContentStore {
  loadManifest(): Promise<DeviceManifest | null>;
  saveManifest(manifest: DeviceManifest): Promise<void>;
  fileHashes(): Promise<Set<string>>;
  /** Null when the browser has thrown the file away. */
  getFile(sha256: string): Promise<Blob | null>;
  /** Throws `StorageFullError` when there is no room. */
  putFile(sha256: string, file: Blob): Promise<void>;
  deleteFilesExcept(keep: Set<string>): Promise<void>;
  clear(): Promise<void>;
}

export class StorageFullError extends Error {
  override readonly name = 'StorageFullError';
}
