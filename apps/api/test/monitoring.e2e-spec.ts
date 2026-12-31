import type { DeviceCommandResponse, DeviceResponse, OnlinePeriod } from '@signage/shared-types';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const TEMPORARY = 'temporary-password';
const PASSWORD = 'a-much-better-password';
const HOUR = 3_600_000;

describe('commands and monitoring', () => {
  let testApp: TestApp;
  let superAdmin: string;
  let viewer: string;
  let org: string;
  let base: string;
  let otherBase: string;
  let tv: { id: string; token: string };
  let otherTv: { id: string; token: string };

  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token: string, body?: object) => {
    const pending = request(testApp.app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  };
  const activate = async (email: string): Promise<string> => {
    const { body } = await call('post', '/auth/login', '', { email, password: TEMPORARY }).expect(200);
    await call('post', '/auth/change-password', body.token, {
      currentPassword: TEMPORARY,
      newPassword: PASSWORD,
    }).expect(204);
    return body.token;
  };
  const created = async (path: string, body: object): Promise<string> =>
    (await call('post', path, superAdmin, body).expect(201)).body.id;
  const pair = async (organization: string, name: string) => {
    const locationId = await created(`${organization}/locations`, { name: `${name} place`, timezone: 'UTC' });
    const pairing = (await call('post', '/device-pairings', '')).body;
    const id = await created(`${organization}/devices`, { code: pairing.code, name, locationId });
    const { token } = (await call('post', '/device-pairings/status', '', { secret: pairing.secret })).body;
    return { id, token: token as string };
  };
  const heartbeat = async (device = tv, report: object = {}) =>
    (
      await call('post', '/device/heartbeat', device.token, {
        playerVersion: '0.1.0',
        screenSize: '1920x1080',
        ...report,
      }).expect(200)
    ).body;
  const send = (type: string, token = superAdmin) =>
    call('post', `${base}/devices/${tv.id}/commands`, token, { type });
  const commands = async () =>
    (await call('get', `${base}/devices/${tv.id}/commands`, superAdmin).expect(200)).body
      .items as DeviceCommandResponse[];
  const finish = (id: string, ok: unknown, device = tv) =>
    call('post', `/device/commands/${id}/result`, device.token, { ok } as object);
  const collection = (name: string) => testApp.connection.collection(name);
  const history = async () =>
    (await call('get', `${base}/devices/${tv.id}/history`, viewer).expect(200)).body.items as OnlinePeriod[];
  /** Stores a period, given in hours before now. */
  const addPeriod = (start: number, end: number) =>
    collection('device_heartbeats').insertOne({
      organizationId: new Types.ObjectId(org),
      deviceId: new Types.ObjectId(tv.id),
      startedAt: new Date(Date.now() - start * HOUR),
      endedAt: new Date(Date.now() - end * HOUR),
      playbackProblem: null,
    });

  beforeAll(async () => {
    testApp = await createTestApp();
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', TEMPORARY);
    superAdmin = await activate('root@example.com');
    org = await created('/organizations', { name: 'Acme' });
    base = `/organizations/${org}`;
    otherBase = `/organizations/${await created('/organizations', { name: 'Globex' })}`;
    await created(`${base}/users`, {
      email: 'viewer@acme.test',
      name: 'V',
      role: 'viewer',
      temporaryPassword: TEMPORARY,
    });
    viewer = await activate('viewer@acme.test');
    tv = await pair(base, 'TV 1');
    otherTv = await pair(otherBase, 'Foreign TV');
  });

  afterAll(() => testApp?.close());

  beforeEach(async () => {
    await collection('device_commands').deleteMany({});
    await collection('device_heartbeats').deleteMany({});
  });

  describe('commands', () => {
    it('reach the TV until it reports a result', async () => {
      const { body } = await send('restart').expect(201);
      expect(body).toMatchObject({ type: 'restart', status: 'pending', requestedBy: 'root@example.com' });
      expect((await heartbeat()).commands).toEqual([{ id: body.id, type: 'restart' }]);
      expect((await heartbeat()).commands).toHaveLength(1);

      await finish(body.id, true).expect(204);
      await finish(body.id, false).expect(204);
      expect((await heartbeat()).commands).toEqual([]);
      const [command] = await commands();
      expect(command).toMatchObject({ status: 'done', completedAt: expect.any(String) });
    });

    it('are not queued twice, and keep their order', async () => {
      const first = await send('sync').expect(201);
      expect((await send('sync').expect(201)).body.id).toBe(first.body.id);
      await send('clear_files').expect(201);
      const delivered = (await heartbeat()).commands.map(({ type }: { type: string }) => type);
      expect(delivered).toEqual(['sync', 'clear_files']);
      await finish(first.body.id, false).expect(204);
      expect((await commands()).map(({ status }) => status)).toEqual(['pending', 'failed']);
    });

    it('expire when the TV stays away', async () => {
      await send('restart').expect(201);
      await collection('device_commands').updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
      expect((await heartbeat()).commands).toEqual([]);
      expect((await commands())[0]).toMatchObject({ status: 'expired' });
    });

    it('are validated, limited to admins and closed to other tenants', async () => {
      await send('format_disk').expect(400);
      await send('restart', viewer).expect(403);
      const path = `devices/${tv.id}/commands`;
      await call('get', `${base}/${path}`, viewer).expect(403);
      await call('post', `${otherBase}/${path}`, superAdmin, { type: 'restart' }).expect(404);
      await call('get', `${otherBase}/${path}`, superAdmin).expect(404);

      const { body } = await send('restart').expect(201);
      expect((await heartbeat(otherTv)).commands).toEqual([]);
      await finish(body.id, true, otherTv).expect(204);
      expect((await commands())[0]).toMatchObject({ status: 'pending' });
      await finish(body.id, 'yes').expect(400);
      await call('post', `/device/commands/${body.id}/result`, superAdmin, { ok: true }).expect(401);
    });
  });

  describe('history', () => {
    it('joins heartbeats, and starts anew when the state changes', async () => {
      await heartbeat();
      await heartbeat();
      expect(await history()).toEqual([
        { startedAt: expect.any(String), endedAt: null, playbackProblem: null },
      ]);
      for (let count = 0; count < 5; count += 1) await heartbeat(tv, { playbackProblem: 'storage_full' });
      const [now, before, ...others] = await history();
      expect(others).toEqual([]);
      expect(now).toMatchObject({ endedAt: null, playbackProblem: 'storage_full' });
      expect(before).toMatchObject({ endedAt: now!.startedAt, playbackProblem: null });
    });

    it('starts anew after a break', async () => {
      await addPeriod(2, 1);
      await heartbeat();
      const periods = await history();
      expect(periods).toHaveLength(2);
      expect(periods.map(({ endedAt }) => endedAt === null)).toEqual([true, false]);
    });

    it('gives the share of time online since the first connection', async () => {
      const uptime = async () =>
        (await call('get', `${base}/devices/${tv.id}/uptime`, viewer).expect(200)).body;
      expect(await uptime()).toEqual({ day: null, week: null });
      await addPeriod(48, 30);
      await addPeriod(18, 6);
      const { day, week } = await uptime();
      expect(day).toBeCloseTo(12 / 24, 3);
      expect(week).toBeCloseTo(30 / 48, 3);
    });

    it('is closed to other tenants', async () => {
      for (const path of [`devices/${tv.id}`, `devices/${tv.id}/history`, `devices/${tv.id}/uptime`]) {
        await call('get', `${base}/${path}`, viewer).expect(200);
        await call('get', `${otherBase}/${path}`, superAdmin).expect(404);
      }
      await call('get', `${otherBase}/monitoring/summary`, viewer).expect(404);
      await call('get', `${otherBase}/monitoring/attention`, viewer).expect(404);
    });
  });

  it('sums up the devices and lists those that need attention', async () => {
    const quiet = await pair(base, 'Quiet TV');
    const broken = await pair(base, 'Broken TV');
    const gone = await pair(base, 'Gone TV');
    await pair(base, 'New TV');
    await Promise.all([heartbeat(), heartbeat(quiet), heartbeat(gone)]);
    await heartbeat(broken, { playbackProblem: 'download_failed' });
    await call('post', `${base}/devices/${gone.id}/disconnect`, superAdmin).expect(204);
    await collection('devices').updateOne(
      { _id: new Types.ObjectId(quiet.id) },
      { $set: { lastSeenAt: new Date(Date.now() - HOUR) } },
    );

    const { body } = await call('get', `${base}/monitoring/summary`, viewer).expect(200);
    expect(body).toEqual({
      devices: { online: 2, offline: 1, connecting: 1, disconnected: 1 },
      problems: 1,
    });
    const attention = (await call('get', `${base}/monitoring/attention`, viewer).expect(200)).body;
    expect(attention.items.map(({ name, status }: DeviceResponse) => [name, status])).toEqual([
      ['Broken TV', 'online'],
      ['Quiet TV', 'offline'],
    ]);
    await call('post', `${base}/devices/${gone.id}/commands`, superAdmin, { type: 'sync' }).expect(409);
  });
});
