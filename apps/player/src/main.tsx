import { createApiClient } from '@signage/api-client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { BrowserCredentialStore } from './device/credential-store';
import { DeviceSession } from './device/device-session';
import './index.css';

const baseUrl = import.meta.env.VITE_API_BASE_URL;
if (!baseUrl) throw new Error('VITE_API_BASE_URL is not set. See apps/player/.env.example.');

const root = document.getElementById('root');
if (!root) throw new Error('The #root element is missing from index.html.');

const session = new DeviceSession({
  createApi: (token) => createApiClient({ baseUrl, token }),
  store: new BrowserCredentialStore(),
  report: () => ({
    playerVersion: __PLAYER_VERSION__,
    screenSize: `${window.screen.width}x${window.screen.height}`,
  }),
});
window.addEventListener('online', session.syncNow);
void session.run();

createRoot(root).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
