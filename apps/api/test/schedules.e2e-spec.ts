import type { DeviceManifest, DeviceResponse, ScheduleResponse } from '@signage/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const TEMPORARY = 'temporary-password';
const PASSWORD = 'a-much-better-password';
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const UNKNOWN_ID = '0123456789abcdef01234567';
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('device groups and schedules', () => {
  let testApp: TestApp;
  let superAdmin: string;
  let viewer: string;
  let base: string;
  let otherBase: string;
  let location: string;
  let devices: { id: string; token: string }[];
  let menu: string;
  let offer: string;
  let foreign: { playlist: string; group: string; device: string };
  let count = 0;

  const call = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, token: string, body?: object) => {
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
  const pair = async (organization: string, name: string, locationId: string) => {
    const pairing = (await call('post', '/device-pairings', '')).body;
    const id = await created(`${organization}/devices`, { code: pairing.code, name, locationId });
    const { token } = (await call('post', '/device-pairings/status', '', { secret: pairing.secret })).body;
    return { id, token: token as string };
  };

  const createGroup = (fields: object = {}) =>
    created(`${base}/device-groups`, { name: `Group ${++count}`, ...fields });
  const schedule = (fields: object = {}) => ({
    name: `Schedule ${++count}`,
    playlistId: offer,
    target: { type: 'device', id: devices[0]!.id },
    startDate: day(-1),
    endDate: null,
    days: EVERY_DAY,
    startTime: '09:00',
    endTime: '17:00',
    priority: 5,
    ...fields,
  });
  const createSchedule = (fields: object = {}) => created(`${base}/schedules`, schedule(fields));
  const updateDevice = (index: number, fields: object) =>
    call('patch', `${base}/devices/${devices[index]!.id}`, superAdmin, fields);
  const manifest = async (index = 0) =>
    (await call('get', '/device/manifest', devices[index]!.token).expect(200)).body as DeviceManifest;
  const heartbeat = async (index = 0) =>
    (
      await call('post', '/device/heartbeat', devices[index]!.token, {
        playerVersion: '0.1.0',
        screenSize: '1920x1080',
      }).expect(200)
    ).body;
  const deviceInfo = async (index = 0) =>
    ((await call('get', `${base}/devices`, superAdmin)).body.items as DeviceResponse[]).find(
      ({ id }) => id === devices[index]!.id,
    )!;

  beforeAll(async () => {
    testApp = await createTestApp();
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', TEMPORARY);
    superAdmin = await activate('root@example.com');
    base = `/organizations/${await created('/organizations', { name: 'Acme' })}`;
    otherBase = `/organizations/${await created('/organizations', { name: 'Globex' })}`;
    await created(`${base}/users`, {
      email: 'viewer@acme.test',
      name: 'V',
      role: 'viewer',
      temporaryPassword: TEMPORARY,
    });
    viewer = await activate('viewer@acme.test');
    location = await created(`${base}/locations`, { name: 'Pune', timezone: 'Asia/Kolkata' });
    devices = [await pair(base, 'TV 1', location), await pair(base, 'TV 2', location)];
    menu = await created(`${base}/playlists`, { name: 'Menu' });
    offer = await created(`${base}/playlists`, { name: 'Offer' });
    const otherLocation = await created(`${otherBase}/locations`, { name: 'Elsewhere', timezone: 'UTC' });
    foreign = {
      playlist: await created(`${otherBase}/playlists`, { name: 'Foreign' }),
      group: await created(`${otherBase}/device-groups`, { name: 'Foreign' }),
      device: (await pair(otherBase, 'Foreign TV', otherLocation)).id,
    };
  });

  afterAll(() => testApp?.close());

  beforeEach(async () => {
    await testApp.connection.collection('schedules').deleteMany({});
    await testApp.connection.collection('device_groups').deleteMany({ name: { $ne: 'Foreign' } });
    for (const index of [0, 1]) await updateDevice(index, { groupId: null, playlistId: null }).expect(200);
  });

  describe('groups', () => {
    it('gives its playlist to every member that has none of its own', async () => {
      await createGroup({ playlistId: menu, deviceIds: devices.map(({ id }) => id) });
      await updateDevice(1, { playlistId: offer }).expect(200);
      expect((await manifest(0)).defaultPlaylistId).toBe(menu);
      expect((await manifest(1)).defaultPlaylistId).toBe(offer);
      expect(await deviceInfo(0)).toMatchObject({ playlistId: null, playlistName: 'Menu' });
      expect(await deviceInfo(1)).toMatchObject({ playlistId: offer, playlistName: 'Offer' });

      await updateDevice(1, { playlistId: null }).expect(200);
      expect((await manifest(1)).defaultPlaylistId).toBe(menu);
    });

    it('replaces its members and moves devices from other groups', async () => {
      const [first, second] = devices.map(({ id }) => id);
      const a = await createGroup({ deviceIds: [first] });
      const b = await createGroup({ deviceIds: [first, second] });
      const counts = async () => {
        const { items } = (await call('get', `${base}/device-groups`, viewer).expect(200)).body;
        return [a, b].map((id) => items.find((item: { id: string }) => item.id === id).deviceCount);
      };
      expect(await counts()).toEqual([0, 2]);
      await call('patch', `${base}/device-groups/${b}`, superAdmin, { deviceIds: [second] }).expect(200);
      expect(await counts()).toEqual([0, 1]);
      await updateDevice(0, { groupId: a }).expect(200);
      expect(await counts()).toEqual([1, 1]);
    });

    it('releases its devices when deleted', async () => {
      const group = await createGroup({ playlistId: menu, deviceIds: [devices[0]!.id] });
      await call('delete', `${base}/device-groups/${group}`, superAdmin).expect(204);
      expect(await deviceInfo()).toMatchObject({ groupId: null, playlistName: null });
      expect((await heartbeat()).playlistRevision).toBeNull();
    });
  });

  describe('schedules on a TV', () => {
    it('arrive with the time zone of the location and the server time', async () => {
      await updateDevice(0, { playlistId: menu }).expect(200);
      await createSchedule({ endDate: day(3) });
      expect(await manifest()).toMatchObject({
        timezone: 'Asia/Kolkata',
        defaultPlaylistId: menu,
        schedules: [
          { playlistId: offer, startDate: day(-1), endDate: day(3), days: EVERY_DAY, startTime: '09:00', endTime: '17:00' },
        ],
      });
      const { serverTime } = await heartbeat();
      expect(Math.abs(Date.parse(serverTime) - Date.now())).toBeLessThan(5_000);
    });

    it('are ordered by priority, then device before group, then newest', async () => {
      const group = await createGroup({ deviceIds: [devices[0]!.id] });
      const target = { type: 'group', id: group };
      await createSchedule({ startTime: '01:00', priority: 5 });
      await createSchedule({ startTime: '02:00', priority: 5, target });
      await createSchedule({ startTime: '03:00', priority: 9, target });
      await createSchedule({ startTime: '04:00', priority: 5 });
      const order = (await manifest()).schedules.map(({ startTime }) => startTime);
      expect(order).toEqual(['03:00', '04:00', '01:00', '02:00']);
      expect((await manifest(1)).schedules).toEqual([]);
    });

    it('leaves out schedules that are over or far away', async () => {
      await createSchedule({ startDate: day(-9), endDate: day(-4) });
      await createSchedule({ startDate: day(30) });
      expect((await heartbeat()).playlistRevision).toBeNull();
      await createSchedule({ startDate: day(7) });
      expect((await manifest()).schedules).toHaveLength(1);
    });

    it('get a new revision for every relevant change, and only then', async () => {
      const id = await createSchedule();
      const seen = [(await heartbeat()).playlistRevision];
      const expectChange = async (changed: boolean) => {
        const { playlistRevision } = await heartbeat();
        expect(playlistRevision !== seen.at(-1)).toBe(changed);
        expect((await manifest()).revision).toBe(playlistRevision);
        seen.push(playlistRevision);
      };
      await expectChange(false);
      const same = { name: 'Renamed' };
      await call('put', `${base}/schedules/${id}`, superAdmin, schedule(same)).expect(200);
      await expectChange(false);
      await call('put', `${base}/schedules/${id}`, superAdmin, schedule({ endTime: '18:00' })).expect(200);
      await expectChange(true);
      await updateDevice(0, { playlistId: menu }).expect(200);
      await expectChange(true);
      await call('patch', `${base}/locations/${location}`, superAdmin, { timezone: 'UTC' }).expect(200);
      await expectChange(true);
      await call('patch', `${base}/locations/${location}`, superAdmin, { timezone: 'Asia/Kolkata' });
      await createSchedule({ target: { type: 'device', id: devices[1]!.id } });
      expect((await heartbeat()).playlistRevision).toBe(seen.at(-2));
    });
  });

  it('stores weekdays in order, and treats older schedules as daily', async () => {
    const id = await createSchedule({ days: [5, 1, 3] });
    const before = await manifest();
    expect(before.schedules[0]?.days).toEqual([1, 3, 5]);
    await call('put', `${base}/schedules/${id}`, superAdmin, schedule({ days: [1, 3] })).expect(200);
    expect((await manifest()).revision).not.toBe(before.revision);

    await testApp.connection.collection('schedules').updateMany({}, { $unset: { days: 1 } });
    expect((await manifest()).schedules[0]?.days).toEqual(EVERY_DAY);
  });

  it('rejects impossible schedules', async () => {
    const invalid = [
      { startDate: '2026-02-30' },
      { startDate: '2026-1-5' },
      { startDate: day(2), endDate: day(1) },
      { endDate: undefined },
      { days: undefined },
      { days: [] },
      { days: [0] },
      { days: [8] },
      { days: [1, 1] },
      { startTime: '24:00' },
      { endTime: '9:00' },
      { priority: 0 },
      { priority: 11 },
      { target: undefined },
      { target: { type: 'location', id: UNKNOWN_ID } },
      { target: { type: 'device', id: UNKNOWN_ID } },
      { playlistId: UNKNOWN_ID },
      { extra: 1 },
    ];
    for (const fields of invalid) {
      const { status } = await call('post', `${base}/schedules`, superAdmin, schedule(fields));
      expect([fields, status]).toEqual([fields, 400]);
    }
    await createSchedule({ startDate: day(1), endDate: day(1), startTime: '22:00', endTime: '02:00' });
  });

  it('keeps tenants apart', async () => {
    const group = await createGroup();
    const id = await createSchedule();
    const refused = [
      call('post', `${base}/schedules`, superAdmin, schedule({ playlistId: foreign.playlist })),
      call('post', `${base}/schedules`, superAdmin, schedule({ target: { type: 'group', id: foreign.group } })),
      call('post', `${base}/schedules`, superAdmin, schedule({ target: { type: 'device', id: foreign.device } })),
      call('post', `${base}/device-groups`, superAdmin, { name: 'X', playlistId: foreign.playlist }),
      call('post', `${base}/device-groups`, superAdmin, { name: 'X', deviceIds: [foreign.device] }),
      updateDevice(0, { groupId: foreign.group }),
    ];
    for (const response of refused) expect((await response).status).toBe(400);

    await call('put', `${otherBase}/schedules/${id}`, superAdmin, schedule()).expect(400);
    await call('delete', `${otherBase}/schedules/${id}`, superAdmin).expect(404);
    await call('patch', `${otherBase}/device-groups/${group}`, superAdmin, { name: 'X' }).expect(404);
    await call('delete', `${otherBase}/device-groups/${group}`, superAdmin).expect(404);
    await call('get', `${otherBase}/schedules`, viewer).expect(404);
    await call('get', `${otherBase}/device-groups`, viewer).expect(404);
  });

  it('is read-only for viewers', async () => {
    const id = await createSchedule();
    const { body } = await call('get', `${base}/schedules`, viewer).expect(200);
    const [item] = body.items as ScheduleResponse[];
    expect(item).toMatchObject({ id, playlistName: 'Offer', target: { type: 'device', name: 'TV 1' } });
    await call('post', `${base}/schedules`, viewer, schedule()).expect(403);
    await call('put', `${base}/schedules/${id}`, viewer, schedule()).expect(403);
    await call('delete', `${base}/schedules/${id}`, viewer).expect(403);
    await call('post', `${base}/device-groups`, viewer, { name: 'X' }).expect(403);
  });

  it('protects playlists, groups and devices that are in use', async () => {
    const group = await createGroup({ playlistId: menu });
    const name = 'Happy hour';
    const id = await createSchedule({ name, target: { type: 'group', id: group } });
    await call('delete', `${base}/playlists/${menu}`, superAdmin).expect(409);
    for (const path of [`playlists/${offer}`, `device-groups/${group}`]) {
      const { body } = await call('delete', `${base}/${path}`, superAdmin).expect(409);
      expect(body.message).toContain(name);
    }
    await call('put', `${base}/schedules/${id}`, superAdmin, schedule({ name })).expect(200);
    await call('delete', `${base}/devices/${devices[0]!.id}`, superAdmin).expect(409);
    await call('delete', `${base}/device-groups/${group}`, superAdmin).expect(204);
  });
});
