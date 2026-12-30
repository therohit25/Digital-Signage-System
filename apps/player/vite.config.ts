import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  // Fail the build rather than ship a player that cannot find its API.
  if (command === 'build' && !loadEnv(mode, process.cwd()).VITE_API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not set. See apps/player/.env.example.');
  }

  return {
    plugins: [react()],
    server: { port: 5173, strictPort: true },
    // Smart TVs ship old Chromium builds. This lowers syntax only; it adds no polyfills.
    build: { target: 'chrome69' },
  };
});
