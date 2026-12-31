import { createApiClient } from '@signage/api-client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import {
  enableFullScreenOnInput,
  freeSpace,
  installOfflineStart,
  requestPersistentStorage,
} from './browser';
import { ContentSync } from './content/content-sync';
import { downloadFile } from './content/download-file';
import { IndexedDbStore } from './content/indexed-db-store';
import { BrowserCredentialStore } from './device/credential-store';
import { DeviceSession } from './device/device-session';
import { PlaybackEngine } from './playback/playback-engine';
import { Clock } from './schedule/clock';
import { Scheduler } from './schedule/scheduler';
import './index.css';

const baseUrl = import.meta.env.VITE_API_BASE_URL;
if (!baseUrl) throw new Error('VITE_API_BASE_URL is not set. See apps/player/.env.example.');

const root = document.getElementById('root');
if (!root) throw new Error('The #root element is missing from index.html.');

const store = new IndexedDbStore();
const content = new ContentSync({ store, download: downloadFile, freeSpace });
const engine = new PlaybackEngine({
  openFile: async ({ sha256 }) => {
    const file = await store.getFile(sha256);
    return file && URL.createObjectURL(file);
  },
  closeFile: (url) => URL.revokeObjectURL(url),
  onMissingFile: content.reportMissingFile,
});

const clock = new Clock();
const scheduler = new Scheduler(clock.now, (playlist) => {
  engine.play(playlist?.items ?? []);
  // Tells the dashboard right away instead of with the next heartbeat.
  session.syncNow();
});

const problem = () =>
  content.getState().problem ?? (engine.getState().failed ? ('playback_failed' as const) : null);

const session = new DeviceSession({
  createApi: (token) => createApiClient({ baseUrl, token }),
  store: new BrowserCredentialStore(),
  report: () => ({
    playerVersion: __PLAYER_VERSION__,
    screenSize: `${window.screen.width}x${window.screen.height}`,
    playlistRevision: content.getState().manifest?.revision ?? null,
    activePlaylistId: scheduler.getCurrent()?.id ?? null,
    playbackProblem: problem(),
  }),
  onPaired: () => void content.restore(),
  onHeartbeat: ({ device }, { playlistRevision, serverTime }) => {
    if (clock.sync(serverTime)) scheduler.refresh();
    content.request(device, playlistRevision);
  },
  onUnpaired: () => void content.clear(),
});

let manifest = content.getState().manifest;
content.subscribe(() => {
  const next = content.getState().manifest;
  if (next === manifest) return;
  manifest = next;
  scheduler.setManifest(next);
  // Also needed when the playlist on screen stays the same.
  session.syncNow();
});

requestPersistentStorage();
installOfflineStart();
enableFullScreenOnInput();
window.addEventListener('online', session.syncNow);
void session.run();

createRoot(root).render(
  <StrictMode>
    <App session={session} content={content} engine={engine} />
  </StrictMode>,
);
