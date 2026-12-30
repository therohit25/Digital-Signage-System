import type { ApiClient } from '@signage/api-client';
import { useEffect, useState } from 'react';

export type ConnectionState = 'checking' | 'online' | 'offline';

const CHECK_INTERVAL_MS = 30_000;

/** Polls the API's liveness endpoint, one request at a time. */
export function useApiConnection(api: ApiClient): ConnectionState {
  const [state, setState] = useState<ConnectionState>('checking');

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function check() {
      let next: ConnectionState = 'online';
      try {
        await api.health.live();
      } catch {
        next = 'offline';
      }
      if (cancelled) return;
      setState(next);
      timer = window.setTimeout(check, CHECK_INTERVAL_MS);
    }

    void check();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [api]);

  return state;
}
