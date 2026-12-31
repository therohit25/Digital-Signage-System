import { useSyncExternalStore } from 'react';
import type { DeviceSession, SessionState } from './device/device-session';

type Connection = Extract<SessionState, { phase: 'paired' }>['connection'];

const CONNECTION_TEXT: Record<Connection, string> = {
  connecting: 'Connecting…',
  online: 'Connected. Nothing to play yet.',
  offline: 'Server unreachable. Retrying…',
  suspended: 'This account is suspended. Contact your administrator.',
};

export function App({ session }: { session: DeviceSession }) {
  const state = useSyncExternalStore(session.subscribe, session.getState);

  return <main className="screen">{renderState(state)}</main>;
}

function renderState(state: SessionState) {
  if (state.phase === 'starting') return null;

  if (state.phase === 'pairing') {
    if (!state.code) return <p className="hint">Connecting to the server…</p>;
    return (
      <>
        <h1>Pair this screen</h1>
        <p className="code">
          {state.code.slice(0, 3)}-{state.code.slice(3)}
        </p>
        <p className="hint">In the dashboard, open Devices, choose Add device and enter this code.</p>
      </>
    );
  }

  return (
    <>
      <h1>{state.device.name}</h1>
      <p className="hint">{state.device.locationName}</p>
      <p className="hint" role="status">
        <span className={`dot dot-${state.connection}`} aria-hidden="true" />
        {CONNECTION_TEXT[state.connection]}
      </p>
    </>
  );
}
