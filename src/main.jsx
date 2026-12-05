import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import './index.css';
import App from './App.jsx';
import { announceUpdate } from './pwaUpdate.js';

// A new version is never applied silently (that would reload the page and could wipe a half-typed entry).
// The app shows an "Update available" banner and the user chooses when.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    announceUpdate(updateSW);
  },
  onRegisteredSW(_url, registration) {
    // Long-open installed apps look for a new version once an hour.
    if (registration) setInterval(() => registration.update().catch(() => {}), 60 * 60 * 1000);
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
