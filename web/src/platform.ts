import { Haptics, ImpactStyle } from '@capacitor/haptics';

export function isStandaloneApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return true;
  }
  return import.meta.env?.VITE_STANDALONE === '1';
}

export function hapticTap() {
  if (!isStandaloneApp()) return;
  void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

export const DEFAULT_GUILD_SERVER = import.meta.env?.VITE_GUILD_SERVER || 'http://140.210.9.105:8080';
