import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { useToast } from './ToastProvider';

let registered = false;

/** Registers the service worker and offers a refresh when a new version is ready. */
export const PwaUpdatePrompt = () => {
  const { showToast } = useToast();

  useEffect(() => {
    if (registered || !('serviceWorker' in navigator)) return;
    registered = true;
    const updateServiceWorker = registerSW({
      immediate: true,
      onNeedRefresh() {
        showToast('גרסה חדשה של טעימלי מוכנה', {
          type: 'info',
          actionLabel: 'רענון',
          onAction: () => void updateServiceWorker(true),
          duration: 60_000,
        });
      },
    });
  }, [showToast]);

  return null;
};
