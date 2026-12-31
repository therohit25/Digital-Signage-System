'use server';

import { ApiError, type ApiClient } from '@signage/api-client';
import type {
  CreateMediaRequest,
  CreateMediaResponse,
  DeviceCommandType,
  MediaUrlResponse,
  OrganizationRole,
  OrganizationStatus,
  PlaylistResponse,
  ScheduleTargetType,
  SetPlaylistItemsRequest,
} from '@signage/shared-types';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ActionResult, DataResult, Failure } from './action-result';
import { getApi } from './api';
import { clearSession, getSessionApi, homePath, saveSession } from './session';

// The API checks permissions and validates every value; these only pass requests on.

export async function login(form: FormData): Promise<ActionResult> {
  let destination: string;
  try {
    const session = await getApi().auth.login({
      email: text(form, 'email'),
      password: text(form, 'password'),
    });
    await saveSession(session);
    destination = session.user.mustChangePassword ? '/change-password' : homePath(session.user);
  } catch (error) {
    return failure(error);
  }
  redirect(destination);
}

export async function logout(): Promise<void> {
  try {
    await (await getSessionApi()).auth.logout();
  } catch (error) {
    // Still sign out of this browser when the API is down or the session is gone.
    if (!(error instanceof ApiError)) throw error;
  }
  await clearSession();
  redirect('/login');
}

export async function changePassword(form: FormData): Promise<ActionResult> {
  if (text(form, 'newPassword') !== text(form, 'confirmPassword')) {
    return { ok: false, message: 'The new passwords do not match' };
  }
  const result = await run((api) =>
    api.auth.changePassword({
      currentPassword: text(form, 'currentPassword'),
      newPassword: text(form, 'newPassword'),
    }),
  );
  if (!result.ok) return result;
  redirect('/');
}

export async function createOrganization(form: FormData): Promise<ActionResult> {
  return run((api) => api.organizations.create({ name: text(form, 'name') }));
}

export async function renameOrganization(id: string, form: FormData): Promise<ActionResult> {
  return run((api) => api.organizations.update(id, { name: text(form, 'name') }));
}

export async function setOrganizationStatus(
  id: string,
  status: OrganizationStatus,
): Promise<ActionResult> {
  return run((api) => api.organizations.update(id, { status }));
}

export async function saveLocation(
  organizationId: string,
  locationId: string | null,
  form: FormData,
): Promise<ActionResult> {
  const body = {
    name: text(form, 'name'),
    address: text(form, 'address'),
    timezone: text(form, 'timezone'),
  };
  return run((api) =>
    locationId === null
      ? api.locations.create(organizationId, body)
      : api.locations.update(organizationId, locationId, body),
  );
}

export async function deleteLocation(organizationId: string, locationId: string): Promise<ActionResult> {
  return run((api) => api.locations.delete(organizationId, locationId));
}

export async function pairDevice(organizationId: string, form: FormData): Promise<ActionResult> {
  return run((api) =>
    api.devices.pair(organizationId, {
      code: text(form, 'code'),
      name: text(form, 'name'),
      locationId: text(form, 'locationId'),
    }),
  );
}

export async function repairDevice(
  organizationId: string,
  deviceId: string,
  form: FormData,
): Promise<ActionResult> {
  return run((api) => api.devices.repair(organizationId, deviceId, { code: text(form, 'code') }));
}

export async function updateDevice(
  organizationId: string,
  deviceId: string,
  form: FormData,
): Promise<ActionResult> {
  return run((api) =>
    api.devices.update(organizationId, deviceId, {
      name: text(form, 'name'),
      locationId: text(form, 'locationId'),
      groupId: text(form, 'groupId') || null,
      playlistId: text(form, 'playlistId') || null,
    }),
  );
}

export async function saveDeviceGroup(
  organizationId: string,
  groupId: string | null,
  form: FormData,
): Promise<ActionResult> {
  const body = {
    name: text(form, 'name'),
    playlistId: text(form, 'playlistId') || null,
    deviceIds: form.getAll('deviceIds').map(String),
  };
  return run((api) =>
    groupId === null
      ? api.deviceGroups.create(organizationId, body)
      : api.deviceGroups.update(organizationId, groupId, body),
  );
}

export async function deleteDeviceGroup(organizationId: string, groupId: string): Promise<ActionResult> {
  return run((api) => api.deviceGroups.delete(organizationId, groupId));
}

export async function saveSchedule(
  organizationId: string,
  scheduleId: string | null,
  form: FormData,
): Promise<ActionResult> {
  const [type = '', id = ''] = text(form, 'target').split(':');
  const body = {
    name: text(form, 'name'),
    playlistId: text(form, 'playlistId'),
    target: { type: type as ScheduleTargetType, id },
    startDate: text(form, 'startDate'),
    endDate: text(form, 'endDate') || null,
    days: form.getAll('days').map(Number),
    startTime: text(form, 'startTime'),
    endTime: text(form, 'endTime'),
    priority: Number(text(form, 'priority')),
  };
  return run((api) =>
    scheduleId === null
      ? api.schedules.create(organizationId, body)
      : api.schedules.update(organizationId, scheduleId, body),
  );
}

export async function deleteSchedule(organizationId: string, scheduleId: string): Promise<ActionResult> {
  return run((api) => api.schedules.delete(organizationId, scheduleId));
}

export async function disconnectDevice(organizationId: string, deviceId: string): Promise<ActionResult> {
  return run((api) => api.devices.disconnect(organizationId, deviceId));
}

export async function sendDeviceCommand(
  organizationId: string,
  deviceId: string,
  type: DeviceCommandType,
): Promise<ActionResult> {
  return run((api) => api.devices.sendCommand(organizationId, deviceId, { type }));
}

export async function removeDevice(organizationId: string, deviceId: string): Promise<ActionResult> {
  return run((api) => api.devices.remove(organizationId, deviceId));
}

export async function createPlaylist(organizationId: string, form: FormData): Promise<ActionResult> {
  const result = await load((api) =>
    api.playlists.create(organizationId, { name: text(form, 'name') }),
  );
  if (!result.ok) return result;
  redirect(`/organizations/${organizationId}/playlists/${result.data.id}`);
}

export async function renamePlaylist(
  organizationId: string,
  playlistId: string,
  form: FormData,
): Promise<ActionResult> {
  return run((api) => api.playlists.update(organizationId, playlistId, { name: text(form, 'name') }));
}

export async function savePlaylistItems(
  organizationId: string,
  playlistId: string,
  body: SetPlaylistItemsRequest,
): Promise<DataResult<PlaylistResponse>> {
  const result = await load((api) => api.playlists.setItems(organizationId, playlistId, body));
  if (result.ok) revalidatePath('/organizations', 'layout');
  return result;
}

export async function deletePlaylist(organizationId: string, playlistId: string): Promise<ActionResult> {
  return run((api) => api.playlists.delete(organizationId, playlistId));
}

/** Returns the address the browser uploads the file to. */
export async function startUpload(
  organizationId: string,
  file: CreateMediaRequest,
): Promise<DataResult<CreateMediaResponse>> {
  return load((api) => api.media.create(organizationId, file));
}

export async function completeUpload(organizationId: string, mediaId: string): Promise<ActionResult> {
  return run((api) => api.media.complete(organizationId, mediaId));
}

export async function getPreviewUrl(
  organizationId: string,
  mediaId: string,
): Promise<DataResult<MediaUrlResponse>> {
  return load((api) => api.media.previewUrl(organizationId, mediaId));
}

export async function renameMedia(
  organizationId: string,
  mediaId: string,
  form: FormData,
): Promise<ActionResult> {
  return run((api) => api.media.update(organizationId, mediaId, { name: text(form, 'name') }));
}

export async function deleteMedia(organizationId: string, mediaId: string): Promise<ActionResult> {
  return run((api) => api.media.delete(organizationId, mediaId));
}

export async function createUser(organizationId: string, form: FormData): Promise<ActionResult> {
  return run((api) =>
    api.users.create(organizationId, {
      email: text(form, 'email'),
      name: text(form, 'name'),
      role: text(form, 'role') as OrganizationRole,
      temporaryPassword: text(form, 'temporaryPassword'),
    }),
  );
}

export async function updateUser(
  organizationId: string,
  userId: string,
  form: FormData,
): Promise<ActionResult> {
  return run((api) =>
    api.users.update(organizationId, userId, {
      name: text(form, 'name'),
      // Absent when editing yourself.
      ...(form.has('role') && { role: text(form, 'role') as OrganizationRole }),
    }),
  );
}

export async function setUserActive(
  organizationId: string,
  userId: string,
  active: boolean,
): Promise<ActionResult> {
  return run((api) => api.users.update(organizationId, userId, { active }));
}

export async function resetPassword(
  organizationId: string,
  userId: string,
  form: FormData,
): Promise<ActionResult> {
  return run((api) =>
    api.users.resetPassword(organizationId, userId, {
      temporaryPassword: text(form, 'temporaryPassword'),
    }),
  );
}

/** Makes a change, then refreshes the pages that show it. */
async function run(request: (api: ApiClient) => Promise<unknown>): Promise<ActionResult> {
  const result = await load(request);
  if (!result.ok) return result;
  revalidatePath('/organizations', 'layout');
  return { ok: true };
}

async function load<T>(request: (api: ApiClient) => Promise<T>): Promise<DataResult<T>> {
  try {
    return { ok: true, data: await request(await getSessionApi()) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect('/login');
    return failure(error);
  }
}

function failure(error: unknown): Failure {
  if (!(error instanceof ApiError)) throw error;
  return { ok: false, message: error.message, details: error.body?.details };
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
