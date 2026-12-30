import { createApiClient, type ApiClient } from '@signage/api-client';

export function getApi(): ApiClient {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!baseUrl) {
    throw new Error('NEXT_PUBLIC_API_BASE_URL is not set. See apps/admin/.env.example.');
  }
  return createApiClient({ baseUrl, timeoutMs: 5_000 });
}
