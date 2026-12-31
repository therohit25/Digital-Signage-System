import type {
  DevicePairingResponse,
  DevicePairingStatusResponse,
  DeviceResponse,
} from '@signage/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const TEMPORARY = 'temporary-password';
const PASSWORD = 'a-much-better-password';
const REPORT = { playerVersion: '0.1.0', screenSize: '1920x1080' };

describe('devices', () => {
  let testApp: TestApp;
  let superAdmin: string;
  let viewer: string;
  let otherAdmin: string;
  let org: string;
  let otherOrg: string;
  let locationId: string;
  let otherLocationId: string;

  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token?: string, body?: object) => {
    const pending = request(testApp.app.getHttpServer())[method](`/api/v1${path}`);
    if (token) pending.set('Authorization', `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  };

  const activate = async (email: string): Promise<string> => {
    const { body } = await call('post', '/auth/login', undefined, { email, password: TEMPORARY }).expect(200);
    await call('post', '/auth/change-password', body.token, {
      currentPassword: TEMPORARY,
      newPassword: PASSWORD,
    }).expect(204);
    return body.token;
  };

  const addUser = async (organizationId: string, email: string, role: string): Promise<string> => {
    await call('post', `/organizations/${organizationId}/users`, superAdmin, {
      email,
      name: email,
      role,
      temporaryPassword: TEMPORARY,
    }).expect(201);
    return activate(email);
  };

  const addOrganization = async (name: string) => {
    const { body } = await call('post', '/organizations', superAdmin, { name }).expect(201);
    const location = await call('post', `/organizations/${body.id}/locations`, superAdmin, {
      name: 'Lobby',
      timezone: 'UTC',
    }).expect(201);
    return [body.id as string, location.body.id as string] as const;
  };

  const startPairing = async () =>
    (await call('post', '/device-pairings').expect(201)).body as DevicePairingResponse;
  const poll = (secret: string) => call('post', '/device-pairings/status', undefined, { secret });
  const heartbeat = (token: string) => call('post', '/device/heartbeat', token, REPORT);
  const find = async (id: string) =>
    ((await call('get', `/organizations/${org}/devices?limit=100`, superAdmin)).body.items as DeviceResponse[]).find(
      (device) => device.id === id,
    );

  /** Collects credentials the way a TV does. */
  const collect = async (secret: string): Promise<string> => {
    const body = (await poll(secret).expect(200)).body as DevicePairingStatusResponse;
    if (body.status !== 'paired') throw new Error('not paired');
    return body.token;
  };

  const pairDevice = async (name: string) => {
    const pairing = await startPairing();
    const { body } = await call('post', `/organizations/${org}/devices`, superAdmin, {
      code: pairing.code,
      name,
      locationId,
    }).expect(201);
    return { id: body.id as string, token: await collect(pairing.secret), pairing };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', TEMPORARY);
    superAdmin = await activate('root@example.com');
    [org, locationId] = await addOrganization('Acme');
    [otherOrg, otherLocationId] = await addOrganization('Globex');
    viewer = await addUser(org, 'viewer@acme.test', 'viewer');
    otherAdmin = await addUser(otherOrg, 'admin@globex.test', 'org_admin');
  });

  afterAll(() => testApp?.close());

  describe('pairing', () => {
    it('goes from code to working credentials', async () => {
      const { code, secret } = await startPairing();
      expect(code).toMatch(/^[34679ACDEFGHJKMNPQRTUVWXY]{6}$/);
      expect((await poll(secret).expect(200)).body).toEqual({ status: 'pending' });

      const typed = `${code.slice(0, 3)}-${code.slice(3)} `.toLowerCase();
      const { body: device } = await call('post', `/organizations/${org}/devices`, superAdmin, {
        code: typed,
        name: 'Entrance TV',
        locationId,
      }).expect(201);
      expect(device).toMatchObject({ status: 'connecting', locationName: 'Lobby' });

      const token = await collect(secret);
      expect((await heartbeat(token).expect(200)).body).toEqual({
        device: { id: device.id, name: 'Entrance TV', locationName: 'Lobby' },
        rotateCredentials: false,
        playlistRevision: null,
        commands: [],
        serverTime: expect.any(String),
      });
      expect(await find(device.id)).toMatchObject({ status: 'online', ...REPORT });
    });

    it('lets the TV collect credentials again until it has used them', async () => {
      const pairing = await startPairing();
      await call('post', `/organizations/${org}/devices`, superAdmin, {
        code: pairing.code,
        name: 'Flaky Wi-Fi TV',
        locationId,
      }).expect(201);
      const lost = await collect(pairing.secret);
      const received = await collect(pairing.secret);
      await heartbeat(lost).expect(401);
      await heartbeat(received).expect(200);
      await poll(pairing.secret).expect(404);
      await heartbeat(received).expect(200);
    });

    it('accepts each code only once', async () => {
      const { pairing } = await pairDevice('Once');
      await call('post', `/organizations/${otherOrg}/devices`, otherAdmin, {
        code: pairing.code,
        name: 'Stolen',
        locationId: otherLocationId,
      }).expect(404);
    });

    it('gives a code to only one of two simultaneous requests', async () => {
      const { code } = await startPairing();
      const attempt = (name: string) =>
        call('post', `/organizations/${org}/devices`, superAdmin, { code, name, locationId });
      const statuses = (await Promise.all([attempt('Race A'), attempt('Race B')])).map((r) => r.status);
      expect(statuses.sort()).toEqual([201, 404]);
      const { items } = (await call('get', `/organizations/${org}/devices?limit=100`, superAdmin)).body;
      expect(items.filter((device: DeviceResponse) => device.name.startsWith('Race'))).toHaveLength(1);
    });

    it('rejects expired and unknown codes', async () => {
      const { code, secret } = await startPairing();
      await testApp.connection
        .collection('device_pairings')
        .updateOne({ code }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      for (const candidate of [code, 'AAAAAA']) {
        await call('post', `/organizations/${org}/devices`, superAdmin, {
          code: candidate,
          name: 'Late',
          locationId,
        }).expect(404);
      }
      await poll(secret).expect(404);
    });

    it('keeps the code usable when the name is taken or the location is wrong', async () => {
      await pairDevice('Taken');
      const { code } = await startPairing();
      const attempt = (body: object) =>
        call('post', `/organizations/${org}/devices`, superAdmin, { code, name: 'Free', locationId, ...body });
      await attempt({ name: 'TAKEN' }).expect(409);
      await attempt({ locationId: otherLocationId }).expect(400);
      await attempt({}).expect(201);
    });

    it('stores neither secrets nor tokens in readable form', async () => {
      const { token, pairing } = await pairDevice('Secretive');
      const stored = JSON.stringify([
        await testApp.connection.collection('devices').find().toArray(),
        await testApp.connection.collection('device_pairings').find().toArray(),
      ]);
      expect(stored).not.toContain(token);
      expect(stored).not.toContain(pairing.secret);
    });
  });

  describe('credentials', () => {
    it('rotates without a moment when neither token works', async () => {
      const { token } = await pairDevice('Rotating');
      await heartbeat(token).expect(200);
      const next = (await call('post', '/device/credentials/rotate', token).expect(200)).body.token;
      await heartbeat(token).expect(200);
      await heartbeat(next).expect(200);
      await heartbeat(token).expect(401);
      await heartbeat(next).expect(200);
    });

    it('asks for rotation after 30 days', async () => {
      const { id, token } = await pairDevice('Old');
      await heartbeat(token).expect(200);
      await testApp.connection
        .collection('devices')
        .updateOne({ name: 'Old' }, { $set: { tokenIssuedAt: new Date(Date.now() - 31 * 86_400_000) } });
      const { body } = await heartbeat(token).expect(200);
      expect(body).toMatchObject({ device: { id }, rotateCredentials: true });
    });

    it('stop working on disconnect, and return only through a new pairing', async () => {
      const { id, token, pairing } = await pairDevice('Lost');
      await heartbeat(token).expect(200);
      const rotated = (await call('post', '/device/credentials/rotate', token)).body.token;
      await call('post', `/organizations/${org}/devices/${id}/disconnect`, superAdmin).expect(204);
      await heartbeat(token).expect(401);
      await heartbeat(rotated).expect(401);
      await poll(pairing.secret).expect(404);
      expect(await find(id)).toMatchObject({ status: 'disconnected' });

      const next = await startPairing();
      await call('post', `/organizations/${org}/devices/${id}/pair`, superAdmin, { code: next.code }).expect(200);
      // The first TV still knows its old secret.
      await poll(pairing.secret).expect(404);
      await heartbeat(await collect(next.secret)).expect(200);
      expect(await find(id)).toMatchObject({ status: 'online', name: 'Lost' });
    });

    it('stop working when the device is removed', async () => {
      const { id, token } = await pairDevice('Removed');
      await call('delete', `/organizations/${org}/devices/${id}`, superAdmin).expect(204);
      await heartbeat(token).expect(401);
    });

    it('answer 403, not 401, while the organization is suspended', async () => {
      const { token } = await pairDevice('Suspended');
      await call('patch', `/organizations/${org}`, superAdmin, { status: 'suspended' }).expect(200);
      await heartbeat(token).expect(403);
      await call('patch', `/organizations/${org}`, superAdmin, { status: 'active' }).expect(200);
      await heartbeat(token).expect(200);
    });

    it('do not mix with user sessions', async () => {
      const { token } = await pairDevice('Not a user');
      await call('get', '/auth/me', token).expect(401);
      await call('get', `/organizations/${org}/devices`, token).expect(401);
      await heartbeat(superAdmin).expect(401);
      await call('post', '/device/heartbeat', undefined, REPORT).expect(401);
    });
  });

  describe('management', () => {
    it('shows a silent device as offline', async () => {
      const { id, token } = await pairDevice('Silent');
      await heartbeat(token).expect(200);
      await testApp.connection
        .collection('devices')
        .updateOne({ name: 'Silent' }, { $set: { lastSeenAt: new Date(Date.now() - 200_000) } });
      expect(await find(id)).toMatchObject({ status: 'offline' });
    });

    it('renames and moves a device, but not to another tenant', async () => {
      const { id } = await pairDevice('Movable');
      const { body: cafe } = await call('post', `/organizations/${org}/locations`, superAdmin, {
        name: 'Cafe',
        timezone: 'UTC',
      });
      const path = `/organizations/${org}/devices/${id}`;
      const { body } = await call('patch', path, superAdmin, { name: 'Moved', locationId: cafe.id }).expect(200);
      expect(body).toMatchObject({ name: 'Moved', locationName: 'Cafe' });
      await call('patch', path, superAdmin, { locationId: otherLocationId }).expect(400);

      await call('delete', `/organizations/${org}/locations/${cafe.id}`, superAdmin).expect(409);
      await call('delete', path, superAdmin).expect(204);
      await call('delete', `/organizations/${org}/locations/${cafe.id}`, superAdmin).expect(204);
    });

    it('is closed to other tenants', async () => {
      const { id, token } = await pairDevice('Private');
      const { code } = await startPairing();
      for (const organizationId of [org, otherOrg]) {
        const path = `/organizations/${organizationId}/devices/${id}`;
        await call('patch', path, otherAdmin, { name: 'X' }).expect(404);
        await call('post', `${path}/disconnect`, otherAdmin).expect(404);
        await call('post', `${path}/pair`, otherAdmin, { code }).expect(404);
        await call('delete', path, otherAdmin).expect(404);
      }
      await call('get', `/organizations/${org}/devices`, otherAdmin).expect(404);
      await heartbeat(token).expect(200);
    });

    it('is read-only for viewers', async () => {
      const { id } = await pairDevice('Watched');
      const { code } = await startPairing();
      const base = `/organizations/${org}/devices`;
      await call('get', base, viewer).expect(200);
      await call('post', base, viewer, { code, name: 'X', locationId }).expect(403);
      await call('patch', `${base}/${id}`, viewer, { name: 'X' }).expect(403);
      await call('post', `${base}/${id}/disconnect`, viewer).expect(403);
      await call('delete', `${base}/${id}`, viewer).expect(403);
    });
  });
});
