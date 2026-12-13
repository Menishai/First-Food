/**
 * Native app behaviour that the web version does not need: status bar,
 * Android back button. Called once from main.tsx; does nothing on the web.
 */
import { isNativeApp, nativePlatform } from './platform';

export const initNativeShell = async (): Promise<void> => {
  if (!isNativeApp()) return;
  document.documentElement.classList.add('native-app');

  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    // Dark text on the cream background.
    await StatusBar.setStyle({ style: Style.Light });
  } catch (err) {
    console.warn('Status bar setup failed', err);
  }

  if (nativePlatform() === 'android') {
    const { App } = await import('@capacitor/app');
    // Back closes the open sheet or goes to the previous tab (our screens live in the
    // browser history); on the home screen it sends the app to the background.
    await App.addListener('backButton', ({ canGoBack }) => {
      if (document.querySelector('[data-paywall-open]')) {
        window.dispatchEvent(new Event('teimali:close-paywall'));
        return;
      }
      const atHome = !window.location.hash || window.location.hash === '#/home';
      if (canGoBack && !atHome) window.history.back();
      else if (!atHome) window.location.hash = '#/home';
      else void App.minimizeApp();
    });
  }
};

/** A light tap on supported phones when something is saved. No-op on the web. */
export const tapFeedback = (): void => {
  if (!isNativeApp()) return;
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
    .catch(() => undefined);
};
