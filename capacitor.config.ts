import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native app shell (Capacitor) for the App Store and Google Play.
 * The same React build in dist/ runs in both stores and on the web.
 * appId is permanent once the app is published.
 */
const config: CapacitorConfig = {
  appId: 'com.teimali.app',
  appName: 'טעימלי',
  webDir: 'dist',
  backgroundColor: '#FBF9F6',
  plugins: {
    SplashScreen: {
      launchShowDuration: 700,
      launchAutoHide: true,
      launchFadeOutDuration: 200,
      backgroundColor: '#FBF9F6',
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_teimali',
      iconColor: '#475B4C',
    },
  },
};

export default config;
