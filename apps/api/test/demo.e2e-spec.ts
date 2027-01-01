import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO } from '../src/demo/demo-data.js';
import { loadDemo } from '../src/demo/load-demo.js';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, type TestApp } from './create-test-app.js';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

describe('demo data', () => {
  let testApp: TestApp;
  let folder: string;

  const load = async () => {
    const lines: string[] = [];
    const logins = await loadDemo(testApp.app, folder, (line) => lines.push(line));
    return { logins, lines };
  };
  const counts = async () => {
    const entries = Object.values(testApp.connection.models).map(
      async (model) => [model.collection.name, await model.countDocuments()] as const,
    );
    return Object.fromEntries(await Promise.all(entries));
  };
  const find = (model: string, filter: object) =>
    testApp.connection.model(model).findOne(filter).lean<Record<string, unknown>>();

  beforeAll(async () => {
    testApp = await createTestApp();
    folder = await mkdtemp(join(tmpdir(), 'signage-demo-'));
    for (const { file, contentType } of DEMO.media) {
      await mkdir(dirname(join(folder, file)), { recursive: true });
      await cp(fixture(contentType === 'video/mp4' ? 'moov-first.mp4' : 'image.jpg'), join(folder, file));
    }
  });

  afterAll(async () => {
    await testApp.close();
    await rm(folder, { recursive: true });
  });

  it('needs a super admin', async () => {
    await expect(load()).rejects.toThrow('Create a super admin first');
    await testApp.app.get(UsersService).createSuperAdmin('root@example.com', 'Root', 'temporary-password');
  });

  it('changes nothing when a file is missing', async () => {
    const before = await counts();
    await expect(loadDemo(testApp.app, join(folder, 'images'), () => {})).rejects.toThrow('01-welcome.jpg');
    expect(await counts()).toEqual(before);
  });

  it('continues after storage failed halfway', async () => {
    testApp.storage.down = true;
    await expect(load()).rejects.toThrow('Media storage is not responding');
    testApp.storage.down = false;

    const { logins, lines } = await load();
    expect(lines).toContain('exists  Organization Aurevia Jewels');
    expect(lines).toContain('added   Media 01-welcome');
    expect(logins.map(({ email }) => email)).toEqual(['ananya@example.com', 'kabir@example.com']);
    expect(await counts()).toMatchObject({
      organizations: 1,
      locations: 3,
      media_assets: 16,
      playlists: 4,
      device_groups: 2,
      schedules: 3,
      users: 3,
    });
    expect(testApp.storage.objects.size).toBe(16);
  });

  it('connects playlists, groups and schedules', async () => {
    const welcome = await find('MediaAsset', { name: '01-welcome' });
    const film = await find('MediaAsset', { name: 'brand-film' });
    const showcase = await find('Playlist', { name: 'Everyday Showcase' });
    expect(welcome!.status).toBe('ready');
    expect(showcase!.items).toHaveLength(8);
    expect(showcase!.items).toMatchObject({
      0: { mediaId: welcome!._id, durationSeconds: 8 },
      1: { mediaId: film!._id, durationSeconds: null },
    });

    const group = await find('DeviceGroup', { name: 'Showroom Screens' });
    expect(group!.playlistId).toEqual(showcase!._id);
    const festive = await find('Playlist', { name: 'Festive Offers' });
    expect(await find('Schedule', { name: 'Festive Evenings' })).toMatchObject({
      playlistId: festive!._id,
      targetId: group!._id,
      days: [5, 6, 7],
    });
  });

  it('adds nothing twice and keeps changes made since', async () => {
    const playlists = testApp.connection.model('Playlist');
    await playlists.updateOne({ name: 'Bridal Collection' }, { $set: { items: [] }, $inc: { version: 1 } });
    const before = await counts();
    const { logins, lines } = await load();
    expect(logins).toEqual([]);
    expect(lines.filter((line) => /^(added|skipped)/.test(line))).toEqual([]);
    expect(await counts()).toEqual(before);
    expect((await find('Playlist', { name: 'Bridal Collection' }))!.items).toEqual([]);
  });

  it('replaces an upload that never arrived', async () => {
    const media = testApp.connection.model('MediaAsset');
    const organization = await find('Organization', { name: 'Aurevia Jewels' });
    // This file is in no playlist that exists, as after a run that stopped halfway.
    await testApp.connection.model('Schedule').deleteMany({});
    await testApp.connection.model('Playlist').deleteMany({});
    await media.updateOne({ name: '04-bridal-collection' }, { $set: { status: 'uploading' } });

    const { lines } = await load();
    expect(lines).toContain('added   Media 04-bridal-collection');
    expect(await media.countDocuments({ organizationId: organization!._id, status: 'ready' })).toBe(16);
  });
});
