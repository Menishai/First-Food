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

  try {
    const { App } = await import('@capacitor/app');
    // Notify the web layer whenever the native app returns to the foreground
    // so rolling local notifications refresh cleanly on both iOS and Android.
    await App.addListener('resume', () => {
      window.dispatchEvent(new Event('teimali:app-resume'));
    });

    if (nativePlatform() === 'android') {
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
  } catch (err) {
    console.warn('Native app lifecycle setup failed', err);
  }
};

/** A light tap on supported phones when something is saved. No-op on the web. */
export const tapFeedback = (): void => {
  if (!isNativeApp()) return;
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
    .catch(() => undefined);
};
