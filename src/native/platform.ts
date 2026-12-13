/**
 * Where the app is running. The same build runs on the web and inside the
 * iOS/Android apps (Capacitor); native-only code is loaded on demand.
 */
import { Capacitor } from '@capacitor/core';

export const isNativeApp = (): boolean => Capacitor.isNativePlatform();
export const nativePlatform = (): 'ios' | 'android' | 'web' => {
  const p = Capacitor.getPlatform();
  return p === 'ios' || p === 'android' ? p : 'web';
};
