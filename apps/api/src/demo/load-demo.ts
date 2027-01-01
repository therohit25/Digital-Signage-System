import { randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { AuthenticatedUser, MediaResponse, Page } from '@signage/shared-types';
import { type Model, mongo, Types } from 'mongoose';
import { DeviceGroupsService } from '../devices/device-groups.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { MediaService } from '../media/media.service.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { PlaylistsService } from '../playlists/playlists.service.js';
import { SchedulesService } from '../schedules/schedules.service.js';
import { User } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import { DEMO } from './demo-data.js';

const CHECK_TIMEOUT_MS = 5 * 60_000;
const CHECK_INTERVAL_MS = 500;
const PAGE_SIZE = 100;

export interface DemoLogin {
  email: string;
  temporaryPassword: string;
}

/**
 * Adds the demo organization and everything in it. Whatever already exists, by name, is left
 * as it is, so running this again only adds what is missing.
 *
 * @param folder Contains `images` and `videos`.
 * @returns The sign-ins it created. Their passwords cannot be read again later.
 */
export async function loadDemo(
  app: INestApplicationContext,
  folder: string,
  log: (message: string) => void,
): Promise<DemoLogin[]> {
  // Checked first, so that a wrong folder changes nothing.
  await assertFilesExist(folder);
  const actor = await findSuperAdmin(app);

  const organizations = app.get(OrganizationsService);
  const organization = await ensure(
    `Organization ${DEMO.organization}`,
    (await all((query) => organizations.list(query))).find(named(DEMO.organization)),
    () => organizations.create({ name: DEMO.organization }, actor),
    log,
  );
  const organizationId = new Types.ObjectId(organization.id);

  const locations = app.get(LocationsService);
  const existingLocations = await all((query) => locations.list(organizationId, query));
  for (const location of DEMO.locations) {
    await ensure(
      `Location ${location.name}`,
      existingLocations.find(named(location.name)),
      () => locations.create(organizationId, location, actor),
      log,
    );
  }

  const mediaIds = await loadMedia(app.get(MediaService), organizationId, folder, actor, log);

  const playlists = app.get(PlaylistsService);
  const existingPlaylists = await all((query) => playlists.list(organizationId, query));
  const playlistIds = new Map<string, string>();
  for (const { name, items } of DEMO.playlists) {
    const existing = existingPlaylists.find(named(name));
    const playlist = await ensure(
      `Playlist ${name}`,
      existing,
      () => playlists.create(organizationId, { name }, actor),
      log,
    );
    playlistIds.set(name, playlist.id);
    // Version 1 has never had items: it is new, or an earlier run stopped here.
    if (playlist.version === 1) {
      await playlists.setItems(
        organizationId,
        new Types.ObjectId(playlist.id),
        {
          version: 1,
          items: items.map(([media, durationSeconds]) => ({
            mediaId: lookUp(mediaIds, media),
            durationSeconds,
          })),
        },
        actor,
      );
    }
  }

  const groups = app.get(DeviceGroupsService);
  const existingGroups = await all((query) => groups.list(organizationId, query));
  const groupIds = new Map<string, string>();
  for (const { name, playlist } of DEMO.groups) {
    const playlistId = lookUp(playlistIds, playlist);
    const group = await ensure(
      `Group ${name}`,
      existingGroups.find(named(name)),
      () => groups.create(organizationId, { name, playlistId }, actor),
      log,
    );
    groupIds.set(name, group.id);
  }

  const schedules = app.get(SchedulesService);
  const existingSchedules = await all((query) => schedules.list(organizationId, query));
  for (const { playlist, group, ...schedule } of DEMO.schedules) {
    await ensure(
      `Schedule ${schedule.name}`,
      existingSchedules.find(named(schedule.name)),
      () =>
        schedules.create(
          organizationId,
          {
            ...schedule,
            playlistId: lookUp(playlistIds, playlist),
            target: { type: 'group', id: lookUp(groupIds, group) },
          },
          actor,
        ),
      log,
    );
  }

  return loadUsers(app.get(UsersService), organizationId, actor, log);
}

async function loadMedia(
  service: MediaService,
  organizationId: Types.ObjectId,
  folder: string,
  actor: AuthenticatedUser,
  log: (message: string) => void,
): Promise<Map<string, string>> {
  const existing = await all((query) => service.list(organizationId, query));
  const ids = new Map<string, string>();
  for (const { name, file, contentType } of DEMO.media) {
    // A file uploaded by hand may still have its extension in the name.
    const matches = existing.filter((item) => named(name)(item) || named(name + extname(file))(item));
    const usable = matches.find(({ status }) => status === 'ready' || status === 'processing');
    if (!usable) {
      // Left behind by a run that stopped halfway.
      for (const { id } of matches) await service.delete(organizationId, new Types.ObjectId(id), actor);
    }
    const media = await ensure(
      `Media ${name}`,
      usable,
      () => upload(service, organizationId, { name, contentType, path: join(folder, file) }, actor),
      log,
    );
    ids.set(name, media.id);
  }
  log('checking files');
  await waitUntilReady(service, organizationId, new Set(ids.values()));
  return ids;
}

/** The same steps as the dashboard, so the file passes the same checks. */
async function upload(
  service: MediaService,
  organizationId: Types.ObjectId,
  { name, contentType, path }: Pick<MediaResponse, 'name' | 'contentType'> & { path: string },
  actor: AuthenticatedUser,
): Promise<MediaResponse> {
  const contents = await readFile(path);
  const { media, uploadUrl } = await service.create(organizationId, {
    name,
    contentType,
    sizeBytes: contents.length,
  });
  const response = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: new Uint8Array(contents),
  });
  if (!response.ok) {
    throw new Error(`Storage refused ${name}: ${response.status} ${await response.text()}`);
  }
  return service.complete(organizationId, new Types.ObjectId(media.id), actor);
}

async function waitUntilReady(
  service: MediaService,
  organizationId: Types.ObjectId,
  ids: Set<string>,
): Promise<void> {
  const deadline = Date.now() + CHECK_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const media = (await all((query) => service.list(organizationId, query))).filter(({ id }) => ids.has(id));
    const failed = media.find(({ status }) => status === 'failed');
    if (failed) throw new Error(`${failed.name} was not accepted: ${failed.failureReason}`);
    if (media.length < ids.size) throw new Error('A file was deleted meanwhile');
    if (media.every(({ status }) => status === 'ready')) return;
    await new Promise((resolve) => setTimeout(resolve, CHECK_INTERVAL_MS));
  }
  throw new Error('Checking the files took too long. Run this again to continue');
}

async function loadUsers(
  service: UsersService,
  organizationId: Types.ObjectId,
  actor: AuthenticatedUser,
  log: (message: string) => void,
): Promise<DemoLogin[]> {
  const existing = await all((query) => service.list(organizationId, query));
  const created: DemoLogin[] = [];
  for (const user of DEMO.users) {
    if (existing.some(({ email }) => email === user.email)) {
      log(`exists  User ${user.email}`);
      continue;
    }
    const temporaryPassword = randomBytes(12).toString('base64url');
    try {
      await service.create(organizationId, { ...user, temporaryPassword }, actor);
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError && error.code === 11000)) throw error;
      log(`skipped User ${user.email}: another organization uses this email`);
      continue;
    }
    log(`added   User ${user.email}`);
    created.push({ email: user.email, temporaryPassword });
  }
  return created;
}

async function assertFilesExist(folder: string): Promise<void> {
  const missing: string[] = [];
  for (const { file } of DEMO.media) {
    const found = await stat(join(folder, file)).catch(() => null);
    if (!found?.isFile()) missing.push(file);
  }
  if (missing.length > 0) throw new Error(`Missing in ${folder}: ${missing.join(', ')}`);
}

/** The activity log needs to name someone. */
async function findSuperAdmin(app: INestApplicationContext): Promise<AuthenticatedUser> {
  const user = await app
    .get<Model<User>>(getModelToken(User.name))
    .findOne({ role: 'super_admin', active: true })
    .sort({ createdAt: 1 });
  if (!user) throw new Error('Create a super admin first, with: pnpm create-super-admin');
  const { email, name, role, mustChangePassword } = user;
  return { id: user._id.toString(), email, name, role, mustChangePassword, organizationId: null };
}

async function ensure<T>(
  label: string,
  existing: T | undefined,
  create: () => Promise<T>,
  log: (message: string) => void,
): Promise<T> {
  if (existing) {
    log(`exists  ${label}`);
    return existing;
  }
  const created = await create();
  log(`added   ${label}`);
  return created;
}

async function all<T>(list: (query: { page: number; limit: number }) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page += 1) {
    const result = await list({ page, limit: PAGE_SIZE });
    items.push(...result.items);
    if (result.items.length === 0 || items.length >= result.total) return items;
  }
}

const named =
  (name: string) =>
  (item: { name: string }): boolean =>
    item.name.toLowerCase() === name.toLowerCase();

function lookUp(ids: Map<string, string>, name: string): string {
  const id = ids.get(name);
  if (!id) throw new Error(`The demo data refers to ${name}, which it does not contain`);
  return id;
}
