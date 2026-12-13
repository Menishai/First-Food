import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ToastProvider';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { prepareEmailLinkLanding } from './cloud/api';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <PwaUpdatePrompt />
        <App />
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>
);
