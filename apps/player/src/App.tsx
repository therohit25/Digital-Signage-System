import type { ApiClient } from '@signage/api-client';
import { type ConnectionState, useApiConnection } from './useApiConnection';

const STATUS_TEXT: Record<ConnectionState, string> = {
  checking: 'Connecting to the server…',
  online: 'Connected to the server',
  offline: 'Server unreachable. Retrying…',
};

export function App({ api }: { api: ApiClient }) {
  const connection = useApiConnection(api);

  return (
    <main className="screen">
      <h1>Signage Player</h1>
      <p className="status" role="status">
        <span className={`dot dot-${connection}`} aria-hidden="true" />
        {STATUS_TEXT[connection]}
      </p>
    </main>
  );
}
