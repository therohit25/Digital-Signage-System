import { createApiClient, type ApiClient } from '@signage/api-client';

/** For server code only: the token must not reach the browser. */
export function getApi(token?: string): ApiClient {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!baseUrl) {
    throw new Error('NEXT_PUBLIC_API_BASE_URL is not set. See apps/admin/.env.example.');
  }
  return createApiClient({ baseUrl, token, timeoutMs: 10_000 });
}
