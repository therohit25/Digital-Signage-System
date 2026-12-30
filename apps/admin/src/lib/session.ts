import { ApiError, type ApiClient } from '@signage/api-client';
import type { AuthenticatedUser, LoginResponse } from '@signage/shared-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { getApi } from './api';

const COOKIE = 'session';

export async function saveSession({ token, expiresAt }: LoginResponse): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: new Date(expiresAt),
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** An API client acting as the signed-in user. */
export async function getSessionApi(): Promise<ApiClient> {
  return getApi((await cookies()).get(COOKIE)?.value);
}

/** The signed-in user, or null. Asks the API once per request. */
export const getUser = cache(async (): Promise<AuthenticatedUser | null> => {
  if (!(await cookies()).has(COOKIE)) return null;
  try {
    return await (await getSessionApi()).auth.me();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

/** Call in every page, not only in layouts, which do not run again on each navigation. */
export async function requireUser(): Promise<AuthenticatedUser> {
  const user = await getUser();
  if (!user) redirect('/login');
  if (user.mustChangePassword) redirect('/change-password');
  return user;
}

export const canManage = (user: AuthenticatedUser) => user.role !== 'viewer';

export const homePath = (user: AuthenticatedUser) =>
  user.organizationId ? `/organizations/${user.organizationId}/locations` : '/organizations';

/** Shows the "not found" page when the API denies access or has no such record. */
export async function orNotFound<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) notFound();
    throw error;
  }
}
