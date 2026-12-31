import { readFileSync } from 'node:fs';
import type { DeviceManifest, DeviceResponse, MediaResponse, PlaylistResponse } from '@signage/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const TEMPORARY = 'temporary-password';
const PASSWORD = 'a-much-better-password';
const REPORT = { playerVersion: '0.1.0', screenSize: '1920x1080' };
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

describe('playlists and synchronization', () => {
  let testApp: TestApp;
  let superAdmin: string;
  let viewer: string;
  let org: string;
  let base: string;
  let otherBase: string;
  let image: MediaResponse;
  let video: MediaResponse;
  let foreignImage: MediaResponse;
  let device: { id: string; token: string };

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

  const upload = async (organization: string, name: string, contentType: string): Promise<MediaResponse> => {
    const file = fixture(name);
    const path = `${organization}/media`;
    const { body } = await call('post', path, superAdmin, { name, contentType, sizeBytes: file.length });
    await fetch(body.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: new Uint8Array(file),
    });
    await call('post', `${path}/${body.media.id}/complete`, superAdmin).expect(202);
    return vi.waitFor(
      async () => {
        const { items } = (await call('get', path, superAdmin)).body as { items: MediaResponse[] };
        const media = items.find((item) => item.id === body.media.id);
        if (media?.status !== 'ready') throw new Error('not ready');
        return media;
      },
      { timeout: 10_000, interval: 25 },
    );
  };

  const createPlaylist = async (name: string, items: object[] = []): Promise<PlaylistResponse> => {
    const { body } = await call('post', `${base}/playlists`, superAdmin, { name }).expect(201);
    if (items.length === 0) return body;
    return (await setItems(body, items).expect(200)).body;
  };
  const setItems = (playlist: { id: string; version: number }, items: object[]) =>
    call('put', `${base}/playlists/${playlist.id}/items`, superAdmin, { version: playlist.version, items });
  const assign = (playlistId: string | null) =>
    call('patch', `${base}/devices/${device.id}`, superAdmin, { playlistId });
  const heartbeat = async (report: object = {}) =>
    (await call('post', '/device/heartbeat', device.token, { ...REPORT, ...report }).expect(200)).body;
  const manifest = async () =>
    (await call('get', '/device/manifest', device.token).expect(200)).body as DeviceManifest;
  const deviceInfo = async () =>
    (await call('get', `${base}/devices`, superAdmin)).body.items[0] as DeviceResponse;

  beforeAll(async () => {
    testApp = await createTestApp();
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', TEMPORARY);
    superAdmin = await activate('root@example.com');
    org = (await call('post', '/organizations', superAdmin, { name: 'Acme' })).body.id;
    base = `/organizations/${org}`;
    otherBase = `/organizations/${(await call('post', '/organizations', superAdmin, { name: 'Globex' })).body.id}`;
    await call('post', `${base}/users`, superAdmin, {
      email: 'viewer@acme.test',
      name: 'V',
      role: 'viewer',
      temporaryPassword: TEMPORARY,
    }).expect(201);
    viewer = await activate('viewer@acme.test');
    [image, video, foreignImage] = await Promise.all([
      upload(base, 'image.png', 'image/png'),
      upload(base, 'moov-last.mp4', 'video/mp4'),
      upload(otherBase, 'image.jpg', 'image/jpeg'),
    ]);

    const location = await call('post', `${base}/locations`, superAdmin, { name: 'Lobby', timezone: 'UTC' });
    const pairing = (await call('post', '/device-pairings', '')).body;
    const paired = await call('post', `${base}/devices`, superAdmin, {
      code: pairing.code,
      name: 'Entrance TV',
      locationId: location.body.id,
    }).expect(201);
    const { token } = (await call('post', '/device-pairings/status', '', { secret: pairing.secret })).body;
    device = { id: paired.body.id, token };
  });

  afterAll(() => testApp?.close());

  describe('editing', () => {
    it('keeps order, repeats and durations, using the real length of videos', async () => {
      const playlist = await createPlaylist('Order', [
        { mediaId: image.id, durationSeconds: 7 },
        { mediaId: video.id, durationSeconds: 99 },
        { mediaId: image.id },
      ]);
      expect(playlist.items).toEqual([
        { mediaId: image.id, name: 'image.png', kind: 'image', durationSeconds: 7 },
        { mediaId: video.id, name: 'moov-last.mp4', kind: 'video', durationSeconds: 2 },
        { mediaId: image.id, name: 'image.png', kind: 'image', durationSeconds: 10 },
      ]);
    });

    it('raises the version for content changes only', async () => {
      const created = await createPlaylist('Versions');
      expect(created.version).toBe(1);
      const items = [{ mediaId: image.id, durationSeconds: 5 }];
      const changed = (await setItems(created, items).expect(200)).body;
      expect(changed.version).toBe(2);
      expect((await setItems(changed, items).expect(200)).body.version).toBe(2);
      const renamed = await call('patch', `${base}/playlists/${created.id}`, superAdmin, { name: 'Renamed' });
      expect(renamed.body).toMatchObject({ name: 'Renamed', version: 2 });
      expect((await setItems(changed, [{ mediaId: image.id, durationSeconds: 6 }])).body.version).toBe(3);
    });

    it('refuses to overwrite a change made by someone else', async () => {
      const playlist = await createPlaylist('Conflict');
      const statuses = await Promise.all([
        setItems(playlist, [{ mediaId: image.id }]),
        setItems(playlist, [{ mediaId: video.id }]),
      ]);
      expect(statuses.map(({ status }) => status).sort()).toEqual([200, 409]);
    });

    it('validates items and rejects media of other tenants', async () => {
      const playlist = await createPlaylist('Invalid');
      await setItems(playlist, [{ mediaId: foreignImage.id }]).expect(400);
      await setItems(playlist, [{ mediaId: 'nope' }]).expect(400);
      await setItems(playlist, [{ mediaId: image.id, durationSeconds: 0 }]).expect(400);
      await setItems(playlist, [{ mediaId: image.id, extra: 1 }]).expect(400);
      await setItems(playlist, Array(201).fill({ mediaId: image.id })).expect(400);
    });

    it('is closed to other tenants and read-only for viewers', async () => {
      const playlist = await createPlaylist('Private');
      const path = `playlists/${playlist.id}`;
      await call('get', `${otherBase}/${path}`, superAdmin).expect(404);
      await call('put', `${otherBase}/${path}/items`, superAdmin, { version: 1, items: [] }).expect(404);
      await call('delete', `${otherBase}/${path}`, superAdmin).expect(404);
      await call('get', `${otherBase}/playlists`, viewer).expect(404);

      await call('get', `${base}/${path}`, viewer).expect(200);
      await call('post', `${base}/playlists`, viewer, { name: 'X' }).expect(403);
      await call('put', `${base}/${path}/items`, viewer, { version: 1, items: [] }).expect(403);
      await call('delete', `${base}/${path}`, viewer).expect(403);
    });
  });

  describe('on a TV', () => {
    it('is empty until a playlist is assigned', async () => {
      await assign(null).expect(200);
      expect((await heartbeat()).playlistRevision).toBeNull();
      expect(await manifest()).toEqual({
        revision: null,
        timezone: 'UTC',
        defaultPlaylistId: null,
        schedules: [],
        playlists: [],
      });
      expect((await deviceInfo()).playlistUpToDate).toBeNull();
    });

    it('delivers the assigned playlist and follows its changes', async () => {
      const playlist = await createPlaylist('Lobby loop', [{ mediaId: image.id, durationSeconds: 5 }]);
      await assign(playlist.id).expect(200);

      const first = await manifest();
      expect((await heartbeat()).playlistRevision).toBe(first.revision);
      expect(first.defaultPlaylistId).toBe(playlist.id);
      expect(first.playlists[0]?.items).toEqual([
        {
          mediaId: image.id,
          kind: 'image',
          contentType: 'image/png',
          sizeBytes: image.sizeBytes,
          sha256: image.sha256,
          durationSeconds: 5,
        },
      ]);

      await setItems(playlist, [{ mediaId: video.id }]).expect(200);
      const second = await manifest();
      expect(second.revision).not.toBe(first.revision);
      expect((await heartbeat()).playlistRevision).toBe(second.revision);
      expect(second.playlists[0]?.items).toMatchObject([{ mediaId: video.id, durationSeconds: 2 }]);
    });

    it('gives download links for the assigned playlist only', async () => {
      const playlist = await createPlaylist('Only video', [{ mediaId: video.id }]);
      await assign(playlist.id).expect(200);
      const { body } = await call('get', `/device/media/${video.id}/url`, device.token).expect(200);
      const file = Buffer.from(await (await fetch(body.url)).arrayBuffer());
      expect(file.equals(fixture('moov-last.mp4'))).toBe(true);

      await call('get', `/device/media/${image.id}/url`, device.token).expect(404);
      await call('get', `/device/media/${foreignImage.id}/url`, device.token).expect(404);
      await call('get', `/device/media/${video.id}/url`, superAdmin).expect(401);
      await call('get', '/device/manifest', superAdmin).expect(401);
    });

    it('also gives links for the playlists of its schedules', async () => {
      const [main, scheduled] = await Promise.all([
        createPlaylist('Main', [{ mediaId: video.id }]),
        createPlaylist('Scheduled', [{ mediaId: image.id }]),
      ]);
      await assign(main.id).expect(200);
      const schedule = await call('post', `${base}/schedules`, superAdmin, {
        name: 'Always',
        playlistId: scheduled.id,
        target: { type: 'device', id: device.id },
        startDate: '2026-01-01',
        endDate: null,
        days: [1, 2, 3, 4, 5, 6, 7],
        startTime: '00:00',
        endTime: '00:00',
        priority: 5,
      }).expect(201);
      expect((await manifest()).playlists.map(({ id }) => id).sort()).toEqual([main.id, scheduled.id].sort());
      await call('get', `/device/media/${image.id}/url`, device.token).expect(200);

      await call('delete', `${base}/schedules/${schedule.body.id}`, superAdmin).expect(204);
      await call('get', `/device/media/${image.id}/url`, device.token).expect(404);
    });

    it('shows in the dashboard whether the TV has caught up', async () => {
      const playlist = await createPlaylist('Progress', [{ mediaId: image.id }]);
      await assign(playlist.id).expect(200);
      expect(await deviceInfo()).toMatchObject({ playlistName: 'Progress', playlistUpToDate: false });

      const { revision } = await manifest();
      await heartbeat({ playlistRevision: revision, activePlaylistId: playlist.id, playbackProblem: null });
      expect(await deviceInfo()).toMatchObject({
        playlistUpToDate: true,
        activePlaylistName: 'Progress',
        playbackProblem: null,
      });

      await setItems(playlist, []).expect(200);
      await heartbeat({ playlistRevision: revision, playbackProblem: 'storage_full' });
      expect(await deviceInfo()).toMatchObject({ playlistUpToDate: false, playbackProblem: 'storage_full' });
    });

    it('cannot be given a playlist of another tenant', async () => {
      const foreign = await call('post', `${otherBase}/playlists`, superAdmin, { name: 'Foreign' });
      await assign(foreign.body.id).expect(400);
    });
  });

  it('protects media and playlists that are in use', async () => {
    const file = await upload(base, 'image.webp', 'image/webp');
    const playlist = await createPlaylist('In use', [{ mediaId: file.id }]);
    await assign(playlist.id).expect(200);

    const media = await call('delete', `${base}/media/${file.id}`, superAdmin).expect(409);
    expect(media.body.message).toMatch(/In use/);
    const blocked = await call('delete', `${base}/playlists/${playlist.id}`, superAdmin).expect(409);
    expect(blocked.body.message).toMatch(/Entrance TV/);

    await assign(null).expect(200);
    await call('delete', `${base}/playlists/${playlist.id}`, superAdmin).expect(204);
    await call('delete', `${base}/media/${file.id}`, superAdmin).expect(204);
  });
});
