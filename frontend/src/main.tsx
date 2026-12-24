/**
 * Entry point. Fonts are bundled, never fetched from a third party: the
 * page's policy allows fonts from its own origin only. Each weight's combined
 * file declares every subset (latin, latin-ext, cyrillic, cyrillic-ext, …)
 * with its unicode-range, so the browser downloads only the subsets a page's
 * text uses: latin-ext carries Azerbaijani "ə ş ç ğ" and "₼", cyrillic carries
 * Russian. The per-subset files carry no unicode-range and cannot be combined.
 */
import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist/700.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import '@fontsource/geist-mono/600.css';
import './styles/tokens.css';
import './styles/v25.css';
import './styles/base.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createQueryClient } from './api/queries';
import { App } from './app/App';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
