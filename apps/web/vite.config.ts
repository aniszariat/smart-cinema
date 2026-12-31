import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { defineConfig } from 'vitest/config';

/** The API runs here from phase B1; until then the mock API answers in the browser. */
const API_URL = 'http://localhost:3000';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Serves MSW's worker script on the dev server only: never emitted into the production build.
    { ...msw({ mode: 'worker-only' }), apply: 'serve' },
  ],
  // One .env at the repository root for every setting (docs/02 §4.4); only VITE_* reach the browser.
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  server: {
    port: 5173,
    strictPort: true,
    // Same origin for the web app, the API and Socket.IO (docs/02 §9).
    proxy: {
      '/api': API_URL,
      // Posters, backdrops and photos are served by the API host (docs/02 §4.6).
      '/media': API_URL,
      '/socket.io': { target: API_URL, ws: true },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    // Page tests click through several screens; alone they take 1-2 s, but with every test file
    // running at once on a laptop they can pass 5 s, Vitest's default.
    testTimeout: 15_000,
  },
});
