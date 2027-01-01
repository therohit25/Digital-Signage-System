import type { PlaybackProblem } from '@signage/shared-types';
import { useSyncExternalStore } from 'react';
import type { ContentState, ContentSync } from './content/content-sync';
import type { DeviceSession, SessionState } from './device/device-session';
import type { PlaybackEngine } from './playback/playback-engine';
import { Stage } from './playback/Stage';

type PairedState = Extract<SessionState, { phase: 'paired' }>;

const PROBLEM_TEXT: Record<PlaybackProblem, string> = {
  storage_full: 'This TV does not have enough free storage for its playlist.',
  download_failed: 'Could not download the playlist. Retrying…',
  playback_failed: 'This TV cannot play the files in its playlist. Retrying…',
};

interface AppProps {
  session: DeviceSession;
  content: ContentSync;
  engine: PlaybackEngine;
}

export function App({ session, content, engine }: AppProps) {
  const sessionState = useSyncExternalStore(session.subscribe, session.getState);
  const contentState = useSyncExternalStore(content.subscribe, content.getState);
  const playback = useSyncExternalStore(engine.subscribe, engine.getState);

  // Nothing may cover the content, whatever the connection does.
  if (playback.current) return <Stage engine={engine} state={playback} />;

  return (
    <main className="screen">
      {sessionState.phase === 'pairing' && <Pairing code={sessionState.code} />}
      {sessionState.phase === 'paired' && (
        <>
          <h1>{sessionState.device.name}</h1>
          <p className="hint">{sessionState.device.locationName}</p>
          <p className="hint" role="status">
            <span className={`dot dot-${sessionState.connection}`} aria-hidden="true" />
            {statusText(sessionState, contentState, playback.failed)}
          </p>
          {isIdle(sessionState, contentState, playback.failed) && (
            <p className="hint">In the dashboard, open Devices, edit this one and choose a playlist.</p>
          )}
        </>
      )}
    </main>
  );
}

function Pairing({ code }: { code: string | null }) {
  if (!code) return <p className="hint">Connecting to the server…</p>;
  return (
    <>
      <h1>Pair this screen</h1>
      <p className="code">
        {code.slice(0, 3)}-{code.slice(3)}
      </p>
      <ol className="steps">
        <li>Open the dashboard on your computer or phone</li>
        <li>Go to Devices and choose Add device</li>
        <li>Enter this code</li>
      </ol>
    </>
  );
}

/** Connected, but without anything to show. */
const isIdle = (
  { connection }: PairedState,
  { download, problem }: ContentState,
  playbackFailed: boolean,
): boolean => connection === 'online' && !download && !problem && !playbackFailed;

function statusText(
  { connection }: PairedState,
  { download, problem }: ContentState,
  playbackFailed: boolean,
): string {
  if (connection === 'suspended') return 'This account is suspended. Contact your administrator.';
  if (connection === 'offline') return 'Server unreachable. Retrying…';
  if (download) return `Downloading file ${download.done + 1} of ${download.total}…`;
  if (problem) return PROBLEM_TEXT[problem];
  if (playbackFailed) return PROBLEM_TEXT.playback_failed;
  return connection === 'online' ? 'Connected. Nothing to play yet.' : 'Connecting…';
}
