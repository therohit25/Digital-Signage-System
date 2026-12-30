import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client.js';

const clientReturning = (body: string, status: number) => {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(body, { status }));
  return { fetchMock, client: createApiClient({ baseUrl: 'http://api.test/api/v1/', fetch: fetchMock }) };
};

describe('createApiClient', () => {
  it('joins the base URL and path without a double slash', async () => {
    const { client, fetchMock } = clientReturning('{"status":"ok"}', 200);
    await client.health.live();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/api/v1/health/live');
  });

  it('returns a 503 readiness report instead of throwing', async () => {
    const { client } = clientReturning('{"status":"error","checks":{"database":"down"}}', 503);
    await expect(client.health.ready()).resolves.toMatchObject({ checks: { database: 'down' } });
  });

  it('turns an API error body into an ApiError', async () => {
    const { client } = clientReturning('{"message":"Too many requests","code":"TOO_MANY_REQUESTS"}', 429);
    await expect(client.health.live()).rejects.toMatchObject({
      name: 'ApiError',
      status: 429,
      message: 'Too many requests',
    });
  });

  it('reports a non-JSON 503 from a proxy as an error', async () => {
    const { client } = clientReturning('<html>Bad gateway</html>', 503);
    await expect(client.health.ready()).rejects.toMatchObject({ name: 'ApiError', status: 503 });
  });

  it('reports a network failure with status 0', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });
    await expect(client.health.live()).rejects.toMatchObject({ status: 0 });
  });

  it('aborts a request that exceeds the timeout', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      timeoutMs: 10,
      fetch: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    });
    await expect(client.health.live()).rejects.toThrow('did not respond within 10 ms');
  });

  it('sends the token and JSON body, and accepts an empty 204', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    const client = createApiClient({ baseUrl: 'http://api.test', token: 'abc', fetch: fetchMock });
    await client.users.resetPassword('org', 'user', { temporaryPassword: 'secret' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/organizations/org/users/user/reset-password',
      expect.objectContaining({
        method: 'POST',
        body: '{"temporaryPassword":"secret"}',
        headers: expect.objectContaining({ Authorization: 'Bearer abc' }),
      }),
    );
  });

  it('encodes IDs so they cannot change the path', async () => {
    const { client, fetchMock } = clientReturning('{}', 200);
    await client.locations.get('org', '../users?x');
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/organizations/org/locations/..%2Fusers%3Fx');
  });
});
