import { getSupabase } from '@/lib/supabase';
import { detectPlatform, isIOS, isStandalonePWA, type PlatformKind } from '@/platform/adapter';

const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();

export type PushSupportState =
  | 'supported'
  | 'needs-ios-install'
  | 'ios-version-too-old'
  | 'missing-vapid'
  | 'permission-denied'
  | 'sw-unavailable'
  | 'unsupported';

export interface PushDiagnostics {
  platform: PlatformKind;
  isIOS: boolean;
  isAndroid: boolean;
  isStandalone: boolean;
  iosVersion: string | null;
  supportState: PushSupportState;
  permission: NotificationPermission | 'unsupported';
  swReady: boolean;
  vapidConfigured: boolean;
  hasLocalSubscription: boolean;
  backendSynced: boolean;
  endpoint: string | null;
  guidanceVi: string;
}

export function parseIOSVersion(userAgent: string): number | null {
  const m = userAgent.match(/OS (\d+)[_.](\d+)/i);
  if (!m) return null;
  return Number(`${m[1]}.${m[2]}`);
}

export function getIOSVersionString(userAgent: string): string | null {
  const m = userAgent.match(/OS (\d+)[_.](\d+)/i);
  if (!m) return null;
  return `${m[1]}.${m[2]}`;
}

export function isAndroidUA(userAgent: string): boolean {
  return /android/i.test(userAgent);
}

export function getPushSupportState(override?: {
  vapidKey?: string;
  ios?: boolean;
  standalone?: boolean;
  userAgent?: string;
  hasSW?: boolean;
  hasPushManager?: boolean;
  hasNotification?: boolean;
  permission?: NotificationPermission;
}): PushSupportState {
  const ua = override?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const ios = override?.ios ?? isIOS();
  const standalone = override?.standalone ?? isStandalonePWA();
  const key = (override?.vapidKey ?? vapidPublicKey).trim();
  const hasSW = override?.hasSW ?? (typeof navigator !== 'undefined' && 'serviceWorker' in navigator);
  const hasPushManager = override?.hasPushManager ?? (typeof window !== 'undefined' && 'PushManager' in window);
  const hasNotification = override?.hasNotification ?? (typeof window !== 'undefined' && 'Notification' in window);

  if (ios) {
    const iosVer = parseIOSVersion(ua);
    if (iosVer !== null && iosVer < 16.4) {
      return 'ios-version-too-old';
    }
    if (!standalone) {
      return 'needs-ios-install';
    }
  }

  if (!hasSW) return 'sw-unavailable';
  if (!hasPushManager || !hasNotification) return 'unsupported';

  const permission = override?.permission ?? Notification.permission;
  if (permission === 'denied') return 'permission-denied';
  if (!key) return 'missing-vapid';
  return 'supported';
}

export function getPushGuidanceVi(state: PushSupportState, isIosDevice: boolean): string {
  switch (state) {
    case 'needs-ios-install':
      return 'Trên iPhone/iPad (iOS 16.4+), hãy mở bằng Safari → bấm Chia sẻ → Thêm vào Màn hình chính, sau đó mở app từ biểu tượng ngoài màn hình chính để bật thông báo.';
    case 'ios-version-too-old':
      return 'Thiết bị iOS đang dưới phiên bản 16.4 nên chưa hỗ trợ Web Push cho ứng dụng web. Hãy cập nhật iOS hoặc sử dụng thông báo trực tuyến trong app.';
    case 'missing-vapid':
      return 'Máy chủ chưa cấu hình khóa công khai VAPID (VITE_VAPID_PUBLIC_KEY). Thông báo trong ứng dụng vẫn hoạt động bình thường.';
    case 'permission-denied':
      return isIosDevice
        ? 'Quyền thông báo đang bị tắt. Vào Cài đặt iPhone → Thông báo → TogetherGarden → bật Cho phép thông báo, rồi quay lại bấm đồng bộ.'
        : 'Quyền thông báo đang bị chặn. Vào biểu tượng khóa/cài đặt trên thanh địa chỉ Chrome hoặc Cài đặt Android → Ứng dụng → TogetherGarden → Thông báo để bật lại.';
    case 'sw-unavailable':
      return 'Trình duyệt chưa hỗ trợ Service Worker (cần HTTPS và trình duyệt hiện đại).';
    case 'unsupported':
      return 'Thiết bị hoặc trình duyệt này chưa hỗ trợ Web Push nền. Bạn vẫn nhận đầy đủ thông báo khi mở app.';
    case 'supported':
      return 'Nhận thông báo đẩy ngay cả khi đóng hoàn toàn app (thư tình, thú cưng đói/bẩn/buồn ngủ, cây chín, chuồng trại, nhà máy).';
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function getPushDiagnostics(userId?: string): Promise<PushDiagnostics> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const ios = isIOS();
  const android = isAndroidUA(ua);
  const standalone = isStandalonePWA();
  const platform = detectPlatform();
  const iosVersion = ios ? getIOSVersionString(ua) : null;
  const permission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
  const supportState = getPushSupportState();
  const vapidConfigured = Boolean(vapidPublicKey);

  let swReady = false;
  let hasLocalSubscription = false;
  let endpoint: string | null = null;
  let backendSynced = false;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      swReady = Boolean(reg?.active);
      if (reg?.pushManager) {
        const sub = await reg.pushManager.getSubscription();
        if (sub?.endpoint) {
          hasLocalSubscription = true;
          endpoint = sub.endpoint;
        }
      }
    } catch {
      swReady = false;
    }
  }

  if (endpoint && userId) {
    const sb = getSupabase();
    if (sb) {
      try {
        const { data, error } = await sb
          .from('push_subscriptions')
          .select('id, active')
          .eq('user_id', userId)
          .eq('endpoint', endpoint)
          .maybeSingle();
        if (!error && data?.active === true) {
          backendSynced = true;
        }
      } catch {
        backendSynced = false;
      }
    }
  }

  return {
    platform,
    isIOS: ios,
    isAndroid: android,
    isStandalone: standalone,
    iosVersion,
    supportState,
    permission,
    swReady,
    vapidConfigured,
    hasLocalSubscription,
    backendSynced,
    endpoint,
    guidanceVi: getPushGuidanceVi(supportState, ios),
  };
}

function sameApplicationServerKey(
  existingKey: ArrayBuffer | null | undefined,
  targetKey: Uint8Array
): boolean {
  if (!existingKey) return false;
  const a = new Uint8Array(existingKey);
  if (a.length !== targetKey.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== targetKey[i]) return false;
  }
  return true;
}

export async function subscribeWebPush(
  userId: string,
  coupleId: string
): Promise<{ ok: boolean; message: string; endpoint?: string; backendSynced: boolean }> {
  const ios = isIOS();
  const state = getPushSupportState();
  if (state !== 'supported') {
    return { ok: false, message: getPushGuidanceVi(state, ios), backendSynced: false };
  }

  // CRITICAL (iOS Safari): requestPermission must execute directly from the user gesture.
  let perm: NotificationPermission = Notification.permission;
  if (perm === 'default') {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      message: getPushGuidanceVi('permission-denied', ios),
      backendSynced: false,
    };
  }

  let reg: ServiceWorkerRegistration;
  try {
    reg = await navigator.serviceWorker.ready;
  } catch {
    return {
      ok: false,
      message: 'Service Worker chưa sẵn sàng. Hãy tải lại ứng dụng rồi thử lại.',
      backendSynced: false,
    };
  }

  let sub: PushSubscription;
  try {
    const targetKey = urlBase64ToUint8Array(vapidPublicKey);
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      const keyMatches = sameApplicationServerKey(existing.options?.applicationServerKey, targetKey);
      if (keyMatches) {
        // Reuse existing subscription only when its VAPID public key matches
        sub = existing;
      } else {
        // VAPID key rotated: drop stale mismatched subscription and create a fresh one
        await existing.unsubscribe().catch(() => {});
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: targetKey,
        });
      }
    } else {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: targetKey,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Không thể đăng ký kênh Web Push trên trình duyệt (${msg.slice(0, 80)}).`,
      backendSynced: false,
    };
  }

  const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
  const authKey = arrayBufferToBase64Url(sub.getKey('auth'));
  if (!sub.endpoint || !p256dh || !authKey) {
    return {
      ok: false,
      message: 'Trình duyệt trả về khóa đăng ký Push không hợp lệ.',
      backendSynced: false,
    };
  }

  const sb = getSupabase();
  if (!sb) {
    return {
      ok: false,
      message: 'Chưa kết nối Supabase nên chưa lưu được đăng ký thông báo.',
      backendSynced: false,
    };
  }

  if (!userId || !coupleId) {
    return {
      ok: false,
      message: 'Thiếu thông tin tài khoản hoặc cặp đôi để lưu đăng ký thông báo.',
      backendSynced: false,
    };
  }

  const { error } = await sb.rpc('register_push_subscription', {
    p_couple_id: coupleId,
    p_endpoint: sub.endpoint,
    p_p256dh: p256dh,
    p_auth_key: authKey,
    p_platform: detectPlatform(),
    p_user_agent: navigator.userAgent.slice(0, 180),
  });

  // NEVER report success unless backend actually persisted the subscription!
  if (error) {
    if (error.message.includes('PUSH_ENDPOINT_KEY_MISMATCH')) {
      return {
        ok: false,
        message: 'Khóa đăng ký thông báo trên trình duyệt không khớp với máy chủ. Hãy đặt lại quyền thông báo của trang web rồi bật lại.',
        backendSynced: false,
      };
    }
    return {
      ok: false,
      message: `Không thể lưu đăng ký thông báo lên máy chủ (${error.message.slice(0, 140)}).`,
      backendSynced: false,
    };
  }

  return {
    ok: true,
    message: 'Đã bật & lưu đăng ký thông báo đẩy thành công!',
    endpoint: sub.endpoint,
    backendSynced: true,
  };
}

/**
 * Mark the current browser's push subscription inactive for the outgoing user
 * without revoking browser PushManager permission so switching accounts on a
 * shared device stays private and re-enables in one tap.
 */
export async function deactivateWebPushOnSignOut(userId: string): Promise<void> {
  if (!userId || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const sb = getSupabase();
  if (!sb) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub?.endpoint) return;
    await sb
      .from('push_subscriptions')
      .update({
        active: false,
        disabled_at: new Date().toISOString(),
        disabled_reason: 'user_signed_out',
      })
      .eq('user_id', userId)
      .eq('endpoint', sub.endpoint);
  } catch {
    // Never block sign-out on push cleanup errors.
  }
}

export async function unsubscribeWebPush(userId: string): Promise<{ ok: boolean; message: string }> {
  let endpoint: string | null = null;
  let browserUnsubscribed = false;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        endpoint = sub.endpoint;
        browserUnsubscribed = await sub.unsubscribe();
      }
    } catch {
      browserUnsubscribed = false;
    }
  }

  const sb = getSupabase();
  let backendUpdated = false;
  if (sb && endpoint) {
    const { error } = await sb
      .from('push_subscriptions')
      .update({
        active: false,
        disabled_at: new Date().toISOString(),
        disabled_reason: 'user_disabled',
      })
      .eq('user_id', userId)
      .eq('endpoint', endpoint);
    backendUpdated = !error;
  }

  if (!endpoint) {
    return { ok: true, message: 'Thiết bị này hiện không có đăng ký thông báo đẩy nào.' };
  }
  if (backendUpdated && browserUnsubscribed) {
    return { ok: true, message: 'Đã tắt thông báo đẩy trên thiết bị này.' };
  }
  if (backendUpdated) {
    return { ok: true, message: 'Đã vô hiệu hóa thiết bị trên máy chủ (có thể còn cache trên trình duyệt).' };
  }
  return {
    ok: false,
    message: 'Không thể cập nhật trạng thái tắt thông báo trên máy chủ. Hãy kiểm tra mạng và thử lại.',
  };
}

export async function sendTestPushToSelf(
  endpoint?: string | null
): Promise<{ ok: boolean; message: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };

  try {
    const { data, error } = await sb.functions.invoke('send-push', {
      body: { action: 'test_self', endpoint: endpoint ?? undefined },
    });
    if (error) {
      let detail = error.message;
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        try {
          const body = (await ctx.json()) as { error?: string; detail?: string; reason?: string };
          detail = body?.error || body?.detail || body?.reason || detail;
        } catch {
          // keep fallback error.message
        }
      }
      return {
        ok: false,
        message: `Chưa gửi được Push thử (${detail.slice(0, 180)}).`,
      };
    }
    const res = data as { ok?: boolean; sent?: number; reason?: string; error?: string } | null;
    if (res?.ok && (res.sent ?? 0) > 0) {
      return {
        ok: true,
        message: `Đã gửi thông báo thử tới ${res.sent} thiết bị của bạn! Kiểm tra thanh thông báo nhé.`,
      };
    }
    if (res?.reason === 'no_active_subscription') {
      return {
        ok: false,
        message: 'Chưa tìm thấy đăng ký Push đang hoạt động của bạn trên máy chủ. Hãy bấm bật thông báo trước.',
      };
    }
    return {
      ok: false,
      message: res?.error || 'Không thể gửi thông báo thử. Kiểm tra cấu hình VAPID trên server.',
    };
  } catch (err) {
    return {
      ok: false,
      message: `Lỗi kết nối send-push: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
