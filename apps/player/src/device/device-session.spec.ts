import { type ApiClient, ApiError } from '@signage/api-client';
import type { DeviceIdentity } from '@signage/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CredentialStore, StoredCredentials } from './credential-store';
import { DeviceSession } from './device-session';

const device: DeviceIdentity = { id: '1', name: 'Entrance TV', locationName: 'Lobby' };
const heartbeatAnswer = {
  device,
  rotateCredentials: false,
  playlistRevision: 'p:1',
  commands: [],
  serverTime: '',
};
const offline = new ApiError('The API could not be reached', 0);
const answer = (status: number, code: string) => new ApiError(code, status, { code });

function setup(stored: StoredCredentials | null = null) {
  const api = {
    create: vi.fn(async () => ({ code: 'ABC234', secret: 's1', expiresAt: '' })),
    status: vi.fn<ApiClient['devicePairings']['status']>(async () => ({ status: 'pending' })),
    heartbeat: vi.fn(async (_token?: string) => heartbeatAnswer),
    rotate: vi.fn(async () => ({ token: 'rotated' })),
  };
  let saved = stored;
  const store: CredentialStore = {
    load: async () => saved,
    save: vi.fn(async (credentials) => {
      saved = credentials;
    }),
    clear: vi.fn(async () => {
      saved = null;
    }),
  };
  const events = { onPaired: vi.fn(), onHeartbeat: vi.fn(), onUnpaired: vi.fn() };
  const session = new DeviceSession({
    ...events,
    createApi: (token) =>
      ({
        devicePairings: { create: api.create, status: api.status },
        device: { heartbeat: () => api.heartbeat(token), rotateCredentials: api.rotate },
      }) as unknown as ApiClient,
    store,
    report: () => ({ playerVersion: 'test', screenSize: '1x1' }),
  });
  running.push(session);
  void session.run();
  return { api, store, session, events, saved: () => saved };
}

const running: DeviceSession[] = [];
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('DeviceSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    running.splice(0).forEach((session) => session.stop());
    vi.useRealTimers();
  });

  it('shows a code, then stores the credentials and connects', async () => {
    const { api, session, saved } = setup();
    await advance(0);
    expect(session.getState()).toEqual({ phase: 'pairing', code: 'ABC234' });

    api.status.mockResolvedValueOnce({ status: 'paired', token: 't1', device });
    await advance(5_000);
    expect(saved()).toEqual({ token: 't1', device });
    expect(api.heartbeat).toHaveBeenLastCalledWith('t1');
    expect(session.getState()).toEqual({ phase: 'paired', device, connection: 'online' });
  });

  it('replaces an expired code', async () => {
    const { api, session } = setup();
    await advance(0);
    api.create.mockResolvedValueOnce({ code: 'NEW234', secret: 's2', expiresAt: '' });
    api.status.mockRejectedValueOnce(answer(404, 'NOT_FOUND'));
    await advance(5_000);
    expect(session.getState()).toEqual({ phase: 'pairing', code: 'NEW234' });
  });

  it('keeps showing the code through a short network failure', async () => {
    const { api, session } = setup();
    await advance(0);
    api.status.mockRejectedValueOnce(offline);
    await advance(5_000);
    expect(session.getState()).toEqual({ phase: 'pairing', code: 'ABC234' });
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('retries when it starts without a network', async () => {
    const { session } = setup();
    // Applies to the request made after the stored credentials have loaded.
    const { api, session: offlineSession } = setup();
    api.create.mockRejectedValueOnce(offline);
    await advance(0);
    expect(session.getState()).toMatchObject({ code: 'ABC234' });
    expect(offlineSession.getState()).toEqual({ phase: 'pairing', code: null });
    await advance(15_000);
    expect(offlineSession.getState()).toMatchObject({ code: 'ABC234' });
  });

  it.each([
    ['no network', offline],
    ['a 401 page from the Wi-Fi network', new ApiError('Login required', 401)],
    ['a server error', answer(500, 'INTERNAL_SERVER_ERROR')],
  ])('keeps its credentials after %s', async (_name, error) => {
    const { api, session, store, events } = setup({ token: 't1', device });
    api.heartbeat.mockRejectedValueOnce(error);
    await advance(0);
    expect(events.onPaired).toHaveBeenCalledTimes(1);
    expect(events.onUnpaired).not.toHaveBeenCalled();
    expect(session.getState()).toEqual({ phase: 'paired', device, connection: 'offline' });
    expect(store.clear).not.toHaveBeenCalled();
    await advance(15_000);
    expect(session.getState()).toMatchObject({ connection: 'online' });
  });

  it('keeps its credentials while the organization is suspended', async () => {
    const { api, session, store } = setup({ token: 't1', device });
    api.heartbeat.mockRejectedValueOnce(answer(403, 'FORBIDDEN'));
    await advance(0);
    expect(session.getState()).toMatchObject({ connection: 'suspended' });
    expect(store.clear).not.toHaveBeenCalled();
  });

  it('returns to pairing when its credentials are revoked', async () => {
    const { api, session, saved, events } = setup({ token: 't1', device });
    await advance(0);
    expect(events.onHeartbeat).toHaveBeenCalledWith(expect.anything(), heartbeatAnswer);
    api.heartbeat.mockRejectedValueOnce(answer(401, 'UNAUTHORIZED'));
    await advance(60_000);
    expect(session.getState()).toEqual({ phase: 'pairing', code: 'ABC234' });
    expect(saved()).toBeNull();
    expect(events.onUnpaired).toHaveBeenCalledTimes(1);
  });

  it('stores a rotated token before using it', async () => {
    const { api, saved } = setup({ token: 't1', device });
    api.heartbeat.mockResolvedValueOnce({ ...heartbeatAnswer, rotateCredentials: true });
    await advance(0);
    expect(saved()?.token).toBe('rotated');
    expect(api.heartbeat).toHaveBeenCalledTimes(1);
    await advance(60_000);
    expect(api.heartbeat).toHaveBeenLastCalledWith('rotated');
  });

  it('keeps the old token when rotation fails', async () => {
    const { api, saved } = setup({ token: 't1', device });
    api.heartbeat.mockResolvedValueOnce({ ...heartbeatAnswer, rotateCredentials: true });
    api.rotate.mockRejectedValueOnce(offline);
    await advance(0);
    expect(saved()?.token).toBe('t1');
    await advance(15_000);
    expect(api.heartbeat).toHaveBeenLastCalledWith('t1');
  });

  it('reconnects at once when told the network is back', async () => {
    const { api, session } = setup({ token: 't1', device });
    api.heartbeat.mockRejectedValueOnce(offline);
    await advance(0);
    session.syncNow();
    await advance(0);
    expect(session.getState()).toMatchObject({ connection: 'online' });
  });

  it('works without storage', async () => {
    const { api, session, store } = setup();
    vi.mocked(store.save).mockRejectedValue(new Error('storage is full'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.status.mockResolvedValue({ status: 'paired', token: 't1', device });
    await advance(5_000);
    expect(session.getState()).toMatchObject({ connection: 'online' });
  });
});
