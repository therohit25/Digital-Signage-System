import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { CreateMediaResponse, MediaResponse } from '@signage/shared-types';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MediaProcessor } from '../src/media/media-processor.service.js';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const TEMPORARY = 'temporary-password';
const PASSWORD = 'a-much-better-password';
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

describe('media', () => {
  let testApp: TestApp;
  let superAdmin: string;
  let admin: string;
  let viewer: string;
  let otherAdmin: string;
  let org: string;
  let otherOrg: string;
  let base: string;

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
  const addUser = async (organizationId: string, email: string, role: string): Promise<string> => {
    await call('post', `/organizations/${organizationId}/users`, superAdmin, {
      email,
      name: email,
      role,
      temporaryPassword: TEMPORARY,
    }).expect(201);
    return activate(email);
  };

  const start = async (name: string, contentType: string, sizeBytes: number) =>
    (await call('post', base, admin, { name, contentType, sizeBytes }).expect(201)).body as CreateMediaResponse;
  const put = (url: string, file: Buffer, contentType: string) =>
    fetch(url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: new Uint8Array(file) });
  const find = async (id: string) =>
    ((await call('get', `${base}?limit=100`, admin)).body.items as MediaResponse[]).find((item) => item.id === id);
  const settled = (id: string) =>
    vi.waitFor(
      async () => {
        const media = await find(id);
        if (!media || media.status === 'processing') throw new Error('still processing');
        return media;
      },
      { timeout: 10_000, interval: 25 },
    );

  const upload = async (file: string, contentType: string): Promise<MediaResponse> => {
    const contents = fixture(file);
    const { media, uploadUrl } = await start(file, contentType, contents.length);
    expect((await put(uploadUrl, contents, contentType)).status).toBe(200);
    const { body } = await call('post', `${base}/${media.id}/complete`, admin).expect(202);
    expect(body.status).toBe('processing');
    return settled(media.id);
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', TEMPORARY);
    superAdmin = await activate('root@example.com');
    org = (await call('post', '/organizations', superAdmin, { name: 'Acme' })).body.id;
    otherOrg = (await call('post', '/organizations', superAdmin, { name: 'Globex' })).body.id;
    base = `/organizations/${org}/media`;
    admin = await addUser(org, 'admin@acme.test', 'org_admin');
    viewer = await addUser(org, 'viewer@acme.test', 'viewer');
    otherAdmin = await addUser(otherOrg, 'admin@globex.test', 'org_admin');
  });

  afterAll(() => testApp?.close());

  it('takes a video from upload to preview to deletion', async () => {
    const contents = fixture('moov-last.mp4');
    const media = await upload('moov-last.mp4', 'video/mp4');
    expect(media).toMatchObject({
      status: 'ready',
      kind: 'video',
      width: 128,
      height: 72,
      durationSeconds: 2,
      sha256: createHash('sha256').update(contents).digest('hex'),
    });

    const { body } = await call('get', `${base}/${media.id}/preview-url`, viewer).expect(200);
    const preview = await fetch(body.url);
    expect(preview.headers.get('content-type')).toBe('video/mp4');
    expect(Buffer.from(await preview.arrayBuffer()).equals(contents)).toBe(true);

    await call('delete', `${base}/${media.id}`, admin).expect(204);
    expect(await find(media.id)).toBeUndefined();
    expect([...testApp.storage.objects.keys()].filter((key) => key.includes(media.id))).toEqual([]);
  });

  it('accepts images', async () => {
    expect(await upload('image.webp', 'image/webp')).toMatchObject({
      status: 'ready',
      kind: 'image',
      width: 64,
      height: 48,
      durationSeconds: null,
    });
  });

  it('rejects an unsuitable file, explains why and deletes it', async () => {
    const media = await upload('hevc.mp4', 'video/mp4');
    expect(media.status).toBe('failed');
    expect(media.failureReason).toMatch(/H\.264/);
    await vi.waitFor(() =>
      expect([...testApp.storage.objects.keys()].some((key) => key.includes(media.id))).toBe(false),
    );
    await call('get', `${base}/${media.id}/preview-url`, admin).expect(409);
  });

  it('notices when the file never arrived', async () => {
    const { media } = await start('ghost.png', 'image/png', 10);
    await call('post', `${base}/${media.id}/complete`, admin).expect(202);
    expect((await settled(media.id)).failureReason).toMatch(/did not arrive/);
  });

  it('does not allow a checked file to be replaced', async () => {
    const contents = fixture('image.png');
    const { media, uploadUrl } = await start('a.png', 'image/png', contents.length);
    await put(uploadUrl, contents, 'image/png');
    await call('post', `${base}/${media.id}/complete`, admin).expect(202);
    await settled(media.id);
    expect((await put(uploadUrl, Buffer.from('other'), 'image/png')).status).toBe(400);
    // Repeating "complete" changes nothing.
    expect((await call('post', `${base}/${media.id}/complete`, admin).expect(202)).body.status).toBe('ready');
  });

  it('limits type and size before anything is uploaded', async () => {
    const attempt = (contentType: string, sizeBytes: number) =>
      call('post', base, admin, { name: 'x', contentType, sizeBytes });
    const MB = 1024 * 1024;
    await attempt('image/svg+xml', 10).expect(400);
    await attempt('video/quicktime', 10).expect(400);
    await attempt('image/png', 0).expect(400);
    expect((await attempt('image/png', 20 * MB + 1).expect(400)).body.message).toBe('Images can be up to 20 MB');
    expect((await attempt('video/mp4', 50 * MB + 1).expect(400)).body.message).toBe('Videos can be up to 50 MB');
    await attempt('video/mp4', 50 * MB).expect(201);
  });

  it('keeps the record when storage is down, so deletion can be repeated', async () => {
    const media = await upload('image.jpg', 'image/jpeg');
    testApp.storage.down = true;
    try {
      const { body } = await call('delete', `${base}/${media.id}`, admin).expect(502);
      expect(body.message).toMatch(/storage/);
      await call('post', base, admin, { name: 'x', contentType: 'image/png', sizeBytes: 10 }).expect(502);
    } finally {
      testApp.storage.down = false;
    }
    await call('delete', `${base}/${media.id}`, admin).expect(204);
  });

  it('resumes checks that a restart interrupted', async () => {
    const contents = fixture('image.png');
    const { media, uploadUrl } = await start('restart.png', 'image/png', contents.length);
    await put(uploadUrl, contents, 'image/png');
    // The state left behind when the process stops right after "complete".
    await testApp.connection
      .collection('media_assets')
      .updateOne({ name: 'restart.png' }, { $set: { status: 'processing' } });
    await testApp.app.get(MediaProcessor).onApplicationBootstrap();
    expect(await settled(media.id)).toMatchObject({ status: 'ready' });
  });

  it('clears abandoned uploads after a day, and only those', async () => {
    const old = await start('old.png', 'image/png', 10);
    const recent = await start('recent.png', 'image/png', 10);
    await put(old.uploadUrl, Buffer.alloc(10), 'image/png');
    await testApp.connection
      .collection('media_assets')
      .updateOne({ name: 'old.png' }, { $set: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    await testApp.app.get(MediaProcessor).removeAbandonedUploads();
    expect(await find(old.media.id)).toBeUndefined();
    expect(await find(recent.media.id)).toBeDefined();
    expect([...testApp.storage.objects.keys()].some((key) => key.includes(old.media.id))).toBe(false);
  });

  it('is closed to other tenants and read-only for viewers', async () => {
    const media = await upload('image.png', 'image/png');
    for (const organizationId of [org, otherOrg]) {
      const path = `/organizations/${organizationId}/media/${media.id}`;
      await call('get', `${path}/preview-url`, otherAdmin).expect(404);
      await call('patch', path, otherAdmin, { name: 'X' }).expect(404);
      await call('post', `${path}/complete`, otherAdmin).expect(404);
      await call('delete', path, otherAdmin).expect(404);
    }
    await call('get', base, otherAdmin).expect(404);

    await call('get', base, viewer).expect(200);
    await call('post', base, viewer, { name: 'x', contentType: 'image/png', sizeBytes: 1 }).expect(403);
    await call('patch', `${base}/${media.id}`, viewer, { name: 'X' }).expect(403);
    await call('delete', `${base}/${media.id}`, viewer).expect(403);

    const renamed = await call('patch', `${base}/${media.id}`, admin, { name: 'Menu' }).expect(200);
    expect(renamed.body.name).toBe('Menu');
  });

  it('does not reveal storage details', async () => {
    const { body } = await call('get', base, admin).expect(200);
    expect(JSON.stringify(body)).not.toMatch(/storagePath|token=/);
  });
});
