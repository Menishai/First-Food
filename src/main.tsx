import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ToastProvider';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { prepareEmailLinkLanding } from './cloud/api';
import { initNativeShell } from './native/shell';
import { isNativeApp } from './native/platform';
// Self-hosted fonts (no request to Google): works offline and keeps visitors' IPs private.
import '@fontsource/assistant/400.css';
import '@fontsource/assistant/500.css';
import '@fontsource/assistant/600.css';
import '@fontsource/assistant/700.css';
import '@fontsource/assistant/800.css';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import './index.css';

// Opened from a sign-in email: land on the account screen.
prepareEmailLinkLanding();
// iOS/Android app: status bar and back button. No-op on the web.
void initNativeShell();
// Purge legacy runtime image caches so replaced studio photos appear immediately.
if (typeof window !== 'undefined' && 'caches' in window) {
  void caches.delete('food-images').catch(() => undefined);
  void caches.delete('food-images-v2').catch(() => undefined);
  void caches.delete('food-images-v3').catch(() => undefined);
}

// If a browser tab without a Service Worker stays open across a deploy, a lazy-loaded
// chunk URL can return 404. Reload ONCE (guarded by a 60s window to avoid offline loops).
const PRELOAD_RELOAD_KEY = 'teimaliChunkReloadAt';
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || '0');
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  } catch {
    // Ignore storage failures in restricted modes
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        {/* The phone apps update through the stores, not a service worker. */}
        {!isNativeApp() && <PwaUpdatePrompt />}
        <App />
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>
);
