/**
 * Capacitor-ready platform adapter.
 * All browser-specific APIs (storage, online detection, haptics, lifecycle,
 * PWA install hints) flow through here so future Android APK / iOS IPA builds
 * only swap implementations without rewriting game screens.
 */

export type PlatformKind = 'web' | 'ios-pwa' | 'android-pwa' | 'capacitor';

export function detectPlatform(): PlatformKind {
  if (typeof window === 'undefined') return 'web';
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (w.Capacitor?.isNativePlatform?.()) return 'capacitor';

  const ua = navigator.userAgent.toLowerCase();
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;

  if (isStandalone && /iphone|ipad|ipod/.test(ua)) return 'ios-pwa';
  if (isStandalone && /android/.test(ua)) return 'android-pwa';
  return 'web';
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function triggerHaptic(pattern: number | number[] = 14): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Gracefully ignore on unsupported devices (iOS Safari)
  }
}

export function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors without throwing
  }
}

export function safeStorageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
