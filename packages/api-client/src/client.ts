import type { ApiErrorResponse, LivenessResponse, ReadinessResponse } from '@signage/shared-types';

export interface ApiClientOptions {
  /** API root including the version prefix, for example `http://localhost:4000/api/v1`. */
  baseUrl: string;
  timeoutMs?: number;
  /** Replaces the global `fetch`, mainly for tests. */
  fetch?: typeof fetch;
}

export interface ApiClient {
  health: {
    live(): Promise<LivenessResponse>;
    /** Resolves for both 200 and 503; check `status` in the result. */
    ready(): Promise<ReadinessResponse>;
  };
}

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    message: string,
    /** HTTP status, or 0 when no response arrived. */
    readonly status: number,
    readonly body?: Partial<ApiErrorResponse>,
  ) {
    super(message);
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;

export function createApiClient(options: ApiClientOptions): ApiClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function get<T>(path: string, acceptedStatuses: number[] = []): Promise<T> {
    // AbortController rather than AbortSignal.timeout, which older TV browsers lack.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await (options.fetch ?? fetch)(`${baseUrl}${path}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      const body = await parseJson(response);

      if (response.ok || acceptedStatuses.includes(response.status)) {
        if (body === undefined) {
          throw new ApiError('The API returned a response that is not JSON', response.status);
        }
        return body as T;
      }

      const error = body as Partial<ApiErrorResponse> | undefined;
      throw new ApiError(
        error?.message ?? `Request failed with status ${response.status}`,
        response.status,
        error,
      );
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        controller.signal.aborted
          ? `The API did not respond within ${timeoutMs} ms`
          : 'The API could not be reached',
        0,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    health: {
      live: () => get('/health/live'),
      ready: () => get('/health/ready', [503]),
    },
  };
}

/** Undefined when the body is not a JSON object, such as a proxy's HTML error page. */
async function parseJson(response: Response): Promise<object | undefined> {
  const text = await response.text();
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : undefined;
  } catch {
    return undefined;
  }
}
