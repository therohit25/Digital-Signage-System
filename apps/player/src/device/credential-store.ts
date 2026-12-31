import type { DeviceIdentity } from '@signage/shared-types';

export interface StoredCredentials {
  token: string;
  /** Kept so the player can show its name when it starts without a network. */
  device: DeviceIdentity;
}

/** Asynchronous, so that TV platforms can later supply their own secure storage. */
export interface CredentialStore {
  load(): Promise<StoredCredentials | null>;
  save(credentials: StoredCredentials): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'signage.credentials';

/**
 * Browsers offer nothing safer to a web page than storage private to its origin.
 * A stolen token gives access to one device only and can be revoked in the dashboard.
 */
export class BrowserCredentialStore implements CredentialStore {
  async load(): Promise<StoredCredentials | null> {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) ?? 'null') as StoredCredentials | null;
      return value?.token && value.device ? value : null;
    } catch {
      return null;
    }
  }

  async save(credentials: StoredCredentials): Promise<void> {
    localStorage.setItem(KEY, JSON.stringify(credentials));
  }

  async clear(): Promise<void> {
    localStorage.removeItem(KEY);
  }
}
