import { type ApiClient, ApiError } from '@signage/api-client';
import type { DeviceHeartbeatRequest, DeviceHeartbeatResponse, DeviceIdentity } from '@signage/shared-types';
import type { CredentialStore, StoredCredentials } from './credential-store';

export type SessionState =
  | { phase: 'starting' }
  /** `code` is null while the server cannot be reached to get one. */
  | { phase: 'pairing'; code: string | null }
  | { phase: 'paired'; device: DeviceIdentity; connection: 'connecting' | 'online' | 'offline' | 'suspended' };

export interface DeviceSessionOptions {
  createApi: (token?: string) => ApiClient;
  store: CredentialStore;
  report: () => DeviceHeartbeatRequest;
  /** Called on start when already paired, and after pairing. Works without a network. */
  onPaired: () => void;
  onHeartbeat: (api: ApiClient, response: DeviceHeartbeatResponse) => void;
  /** Called when the credentials were revoked. */
  onUnpaired: () => void;
}

const PAIRING_POLL_MS = 5_000;
const HEARTBEAT_MS = 60_000;
const RETRY_MS = 15_000;

/** Pairs the TV and keeps it connected. Knows nothing about React or the screen. */
export class DeviceSession {
  private state: SessionState = { phase: 'starting' };
  private readonly listeners = new Set<() => void>();
  private stopped = false;
  private wake: () => void = () => {};

  constructor(private readonly options: DeviceSessionOptions) {}

  readonly getState = (): SessionState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Skips the current wait, for example when the network returns. */
  readonly syncNow = (): void => this.wake();

  /** Runs until `stop`. Heartbeats never overlap. */
  async run(): Promise<void> {
    let credentials = await this.options.store.load();
    while (!this.stopped) {
      credentials = credentials ? await this.stayConnected(credentials) : await this.pair();
    }
  }

  stop(): void {
    this.stopped = true;
    this.wake();
  }

  /** Shows codes until an administrator enters one. */
  private async pair(): Promise<StoredCredentials | null> {
    const { devicePairings } = this.options.createApi();
    this.setState({ phase: 'pairing', code: null });

    while (!this.stopped) {
      try {
        const { code, secret } = await devicePairings.create();
        this.setState({ phase: 'pairing', code });
        const credentials = await this.waitForPairing(secret);
        if (credentials) {
          await this.save(credentials);
          return credentials;
        }
      } catch {
        this.setState({ phase: 'pairing', code: null });
        await this.sleep(RETRY_MS);
      }
    }
    return null;
  }

  /** Null when the code has expired and a new one is needed. */
  private async waitForPairing(secret: string): Promise<StoredCredentials | null> {
    const { devicePairings } = this.options.createApi();
    while (!this.stopped) {
      await this.sleep(PAIRING_POLL_MS);
      try {
        const result = await devicePairings.status({ secret });
        if (result.status === 'paired') return { token: result.token, device: result.device };
      } catch (error) {
        if (isApiAnswer(error, 404, 'NOT_FOUND')) return null;
        // Anything else is temporary, and the code on screen may still be valid.
      }
    }
    return null;
  }

  /** Reports to the API until the credentials are revoked, then returns null. */
  private async stayConnected(initial: StoredCredentials): Promise<StoredCredentials | null> {
    let credentials = initial;
    this.setState({ phase: 'paired', device: credentials.device, connection: 'connecting' });
    this.options.onPaired();

    while (!this.stopped) {
      let delay = HEARTBEAT_MS;
      try {
        const api = this.options.createApi(credentials.token);
        const response = await api.device.heartbeat(this.options.report());
        const { device, rotateCredentials } = response;
        this.setState({ phase: 'paired', device, connection: 'online' });
        const token = rotateCredentials
          ? (await api.device.rotateCredentials()).token
          : credentials.token;
        if (token !== credentials.token || !sameDevice(device, credentials.device)) {
          credentials = { token, device };
          await this.save(credentials);
        }
        this.options.onHeartbeat(this.options.createApi(token), response);
      } catch (error) {
        if (isApiAnswer(error, 401, 'UNAUTHORIZED')) {
          await this.options.store.clear().catch(() => {});
          this.options.onUnpaired();
          return null;
        }
        const suspended = isApiAnswer(error, 403, 'FORBIDDEN');
        this.setState({
          phase: 'paired',
          device: credentials.device,
          connection: suspended ? 'suspended' : 'offline',
        });
        delay = suspended ? HEARTBEAT_MS : RETRY_MS;
      }
      await this.sleep(delay);
    }
    return credentials;
  }

  /** A TV without working storage still runs, but has to be paired again after a restart. */
  private async save(credentials: StoredCredentials): Promise<void> {
    try {
      await this.options.store.save(credentials);
    } catch (error) {
      console.error('Could not store the device credentials:', error);
    }
  }

  private sleep(ms: number): Promise<void> {
    if (this.stopped) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  private setState(state: SessionState): void {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}

/**
 * True only for an error written by our API. Hotel and shop Wi-Fi often answers with
 * its own error pages, which must not make a TV drop its credentials.
 */
function isApiAnswer(error: unknown, status: number, code: string): boolean {
  return error instanceof ApiError && error.status === status && error.body?.code === code;
}

const sameDevice = (a: DeviceIdentity, b: DeviceIdentity) =>
  a.id === b.id && a.name === b.name && a.locationName === b.locationName;
