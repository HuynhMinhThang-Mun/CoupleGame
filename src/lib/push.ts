import { getSupabase } from '@/lib/supabase';
import { isIOS, isStandalonePWA } from '@/platform/adapter';

const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();

export type PushSupportState =
  | 'supported'
  | 'needs-ios-install'
  | 'missing-vapid'
  | 'unsupported';

export function getPushSupportState(): PushSupportState {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    if (isIOS() && !isStandalonePWA()) return 'needs-ios-install';
    return 'unsupported';
  }
  if (isIOS() && !isStandalonePWA()) return 'needs-ios-install';
  if (!vapidPublicKey) return 'missing-vapid';
  return 'supported';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function subscribeWebPush(
  userId: string,
  coupleId: string
): Promise<{ ok: boolean; message: string }> {
  const state = getPushSupportState();
  if (state === 'needs-ios-install') {
    return {
      ok: false,
      message: 'Trên iPhone, hãy chọn Chia sẻ → Thêm vào Màn hình chính trước để bật thông báo.',
    };
  }
  if (state === 'missing-vapid') {
    return {
      ok: false,
      message: 'Chưa cấu hình VITE_VAPID_PUBLIC_KEY cho Web Push (xem hướng dẫn triển khai).',
    };
  }
  if (state !== 'supported') {
    return { ok: false, message: 'Trình duyệt này chưa hỗ trợ thông báo đẩy.' };
  }

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    return { ok: false, message: 'Bạn đã từ chối quyền thông báo. Có thể bật lại trong cài đặt máy.' };
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const sb = getSupabase();
  if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };

  const { error } = await sb.from('push_subscriptions').upsert(
    {
      user_id: userId,
      couple_id: coupleId,
      endpoint: sub.endpoint,
      p256dh: arrayBufferToBase64Url(sub.getKey('p256dh')),
      auth_key: arrayBufferToBase64Url(sub.getKey('auth')),
      user_agent: navigator.userAgent.slice(0, 180),
      active: true,
    },
    { onConflict: 'endpoint' }
  );

  if (error) return { ok: false, message: 'Không thể lưu đăng ký thông báo. Hãy thử lại sau.' };
  return { ok: true, message: 'Đã bật thông báo đẩy thành công!' };
}

export async function notifyPartnerPush(
  coupleId: string,
  title: string,
  body: string,
  dedupeKey?: string
): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  try {
    await sb.functions.invoke('send-push', {
      body: { couple_id: coupleId, title, body, url: './', dedupe_key: dedupeKey },
    });
  } catch {
    // Non-blocking: push edge function may not be deployed yet
  }
}
