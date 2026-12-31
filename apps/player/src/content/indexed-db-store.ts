import type { DeviceManifest } from '@signage/shared-types';
import { type ContentStore, StorageFullError } from './content-store';

const FILES = 'files';
const STATE = 'state';
/** Change the name when the format changes: TVs then download the manifest again. */
const MANIFEST = 'manifest-2';

export class IndexedDbStore implements ContentStore {
  private database: Promise<IDBDatabase> | null = null;

  async loadManifest(): Promise<DeviceManifest | null> {
    const manifest = await this.run<DeviceManifest | undefined>(STATE, 'readonly', (store) =>
      store.get(MANIFEST),
    );
    return manifest ?? null;
  }

  async saveManifest(manifest: DeviceManifest): Promise<void> {
    await this.run(STATE, 'readwrite', (store) => store.put(manifest, MANIFEST));
  }

  async fileHashes(): Promise<Set<string>> {
    return new Set((await this.run(FILES, 'readonly', (store) => store.getAllKeys())) as string[]);
  }

  async getFile(sha256: string): Promise<Blob | null> {
    return (await this.run<Blob | undefined>(FILES, 'readonly', (store) => store.get(sha256))) ?? null;
  }

  async putFile(sha256: string, file: Blob): Promise<void> {
    await this.run(FILES, 'readwrite', (store) => store.put(file, sha256));
  }

  async deleteFilesExcept(keep: Set<string>): Promise<void> {
    for (const sha256 of await this.fileHashes()) {
      if (!keep.has(sha256)) await this.run(FILES, 'readwrite', (store) => store.delete(sha256));
    }
  }

  async clear(): Promise<void> {
    await this.run(STATE, 'readwrite', (store) => store.clear());
    await this.run(FILES, 'readwrite', (store) => store.clear());
  }

  /** Resolves when the transaction is complete, so that the data is really stored. */
  private async run<T>(
    storeName: string,
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => {
        const error = transaction.error ?? request.error;
        reject(error?.name === 'QuotaExceededError' ? new StorageFullError() : error);
      };
    });
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('signage', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(FILES);
        request.result.createObjectStore(STATE);
      };
      request.onsuccess = () => {
        // The browser may close the database, for example when its storage is cleared.
        request.result.onclose = () => (this.database = null);
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    }).catch((error: unknown) => {
      this.database = null;
      throw error;
    });
    return this.database;
  }
}
