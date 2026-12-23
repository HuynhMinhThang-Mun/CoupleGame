import { useEffect, useState } from 'react';

export interface ViewportLayout {
  width: number;
  height: number;
  isLandscape: boolean;
  isCompactLandscape: boolean;
  isCompactPortrait: boolean;
  isShortViewport: boolean;
  isNarrow: boolean;
  canLockOrientation: boolean;
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 390, height: 844 };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv?.width || window.innerWidth || document.documentElement.clientWidth || 390);
  const height = Math.round(vv?.height || window.innerHeight || document.documentElement.clientHeight || 844);
  return {
    width: Math.max(240, width),
    height: Math.max(240, height),
  };
}

function hasOrientationLockApi(): boolean {
  if (typeof screen === 'undefined' || !screen.orientation) return false;
  return typeof (screen.orientation as ScreenOrientation & { lock?: unknown }).lock === 'function';
}

function computeLayout(): ViewportLayout {
  const { width, height } = readViewportSize();
  const isLandscape = width > height;
  return {
    width,
    height,
    isLandscape,
    isCompactLandscape: isLandscape && height <= 520,
    isCompactPortrait: !isLandscape && width <= 430,
    isShortViewport: height <= 460,
    isNarrow: width <= 385,
    canLockOrientation: hasOrientationLockApi(),
  };
}

export function useViewportLayout(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(computeLayout);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;
    let settleTimer = 0;

    const update = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const next = computeLayout();
        setLayout((prev) =>
          prev.width === next.width &&
          prev.height === next.height &&
          prev.isLandscape === next.isLandscape &&
          prev.isCompactLandscape === next.isCompactLandscape &&
          prev.isCompactPortrait === next.isCompactPortrait &&
          prev.isShortViewport === next.isShortViewport &&
          prev.isNarrow === next.isNarrow &&
          prev.canLockOrientation === next.canLockOrientation
            ? prev
            : next
        );
      });
    };

    const onOrientationChange = () => {
      update();
      // iOS Safari / Android Chrome sometimes finish updating visualViewport slightly after orientationchange
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(update, 180);
    };

    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', onOrientationChange, { passive: true });
    window.visualViewport?.addEventListener('resize', update, { passive: true });
    window.visualViewport?.addEventListener('scroll', update, { passive: true });

    update();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (settleTimer) window.clearTimeout(settleTimer);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientationChange);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, []);

  return layout;
}

/**
 * Optional Screen Orientation API helper with safe fallback.
 * Never throws or forces locking when unsupported by browser/iOS Safari.
 */
export async function trySetOrientationLock(
  mode: 'portrait' | 'landscape' | 'unlock'
): Promise<{ ok: boolean; reason?: string }> {
  if (typeof screen === 'undefined' || !screen.orientation) {
    return { ok: false, reason: 'Trình duyệt không hỗ trợ Screen Orientation API.' };
  }
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'portrait' | 'landscape' | 'any') => Promise<void>;
    unlock?: () => void;
  };
  try {
    if (mode === 'unlock') {
      orientation.unlock?.();
      return { ok: true };
    }
    if (typeof orientation.lock !== 'function') {
      return { ok: false, reason: 'Thiết bị không hỗ trợ khóa hướng màn hình.' };
    }
    await orientation.lock(mode);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Hãy xoay thiết bị trực tiếp (chế độ khóa cần PWA toàn màn hình).' };
  }
}
