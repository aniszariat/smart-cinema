import './i18n';
import './styles/index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';

/** Development only: the mock API answers the areas listed in VITE_MOCK_AREAS (docs/02 §8.3). */
async function startMockApi(): Promise<void> {
  if (!import.meta.env.DEV) return;
  const mocks = await import('./mocks/browser');
  await mocks.startMockApi(import.meta.env.VITE_MOCK_AREAS);
}

async function start(): Promise<void> {
  await startMockApi();
  const container = document.getElementById('root');
  if (!container) throw new Error('Missing #root element');
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
