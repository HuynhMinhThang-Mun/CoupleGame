import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { safeStorageGet, safeStorageRemove, safeStorageSet } from '@/platform/adapter';

export function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const cleanedPath = parsed.pathname
      .replace(/\/+(rest|auth|storage|realtime|functions)\/v\d+\/?$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${cleanedPath}`;
  } catch {
    return trimmed
      .replace(/\/+(rest|auth|storage|realtime|functions)\/v\d+\/?$/i, '')
      .replace(/\/+$/, '');
  }
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL ?? '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured =
  supabaseUrl.length > 0 &&
  supabaseAnonKey.length > 0 &&
  !supabaseUrl.includes('your-project-id') &&
  !supabaseAnonKey.includes('your-anon-public-key');

/**
 * Resilient storage adapter for Supabase Auth.
 * Guarantees auth tokens persist across app restarts, device reboots,
 * and transient network failures without throwing exceptions.
 */
const persistentAuthStorage = {
  getItem: (key: string) => safeStorageGet(key),
  setItem: (key: string, value: string) => safeStorageSet(key, value),
  removeItem: (key: string) => safeStorageRemove(key),
};

let clientInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'together-garden-auth-v1',
        storage: persistentAuthStorage,
      },
      realtime: {
        params: {
          eventsPerSecond: 6,
        },
      },
    });
  }
  return clientInstance;
}

/**
 * Maps Supabase Auth / Postgres RPC errors to friendly Vietnamese messages.
 * Never logs out the user on network timeouts or offline errors.
 */
export function isNetworkError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('timeout') ||
    msg.includes('offline')
  );
}

export function isMissingRpcError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code ?? '').toUpperCase();
  const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

export function formatErrorVi(err: unknown): string {
  const raw = String((err as { message?: string })?.message ?? err ?? '');
  if (!raw) return 'Có lỗi xảy ra, vui lòng thử lại.';
  if (isNetworkError(err)) return 'Mất kết nối mạng tạm thời. Dữ liệu vẫn an toàn trên máy.';
  if (isMissingRpcError(err)) {
    return 'Máy chủ chưa có hàm RPC mới nhất. Hãy áp dụng đầy đủ migrations (20261223000010_audit_security_fixes.sql – 0018) trên Supabase.';
  }

  // Extract custom Vietnamese message after CODE: prefix
  const colonMatch = raw.match(/^[A-Z0-9_]+:\s*(.+)$/);
  if (colonMatch?.[1]) return colonMatch[1];

  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Email hoặc mật khẩu chưa chính xác.';
  if (lower.includes('user already registered')) return 'Email này đã được đăng ký rồi.';
  if (lower.includes('email not confirmed'))
    return 'Vui lòng xác nhận email trước khi đăng nhập (hoặc kiểm tra hộp thư spam).';
  if (lower.includes('password should be at least')) return 'Mật khẩu cần tối thiểu 6 ký tự.';
  if (lower.includes('email rate limit'))
    return 'Hệ thống gửi email đang tạm chạm giới hạn theo giờ của máy chủ. Vui lòng thử lại sau khoảng 1 giờ hoặc liên hệ quản trị viên cấu hình SMTP riêng.';
  const waitMatch = lower.match(/only request this after\s+(\d+)\s+seconds?/);
  if (waitMatch?.[1])
    return `Bạn vừa yêu cầu gửi email xong, vui lòng đợi ${waitMatch[1]} giây rồi thử lại.`;
  if (code === 'over_email_send_rate_limit')
    return 'Hệ thống gửi email đang tạm chạm giới hạn. Vui lòng thử lại sau khoảng 1 giờ hoặc liên hệ quản trị viên.';
  if (code === 'email_address_not_authorized' || lower.includes('email address not authorized'))
    return 'Máy chủ email mặc định của Supabase chưa cho phép gửi tới địa chỉ này. Vui lòng cấu hình SMTP riêng.';
  if (lower.includes('rate limit')) return 'Thao tác quá nhanh, vui lòng đợi một chút.';
  if (lower.includes('jwt expired')) return 'Phiên đăng nhập đang tự làm mới, vui lòng thử lại.';
  if (lower.includes('invalid path specified in request url'))
    return 'Địa chỉ Supabase URL đang bị cấu hình sai (kiểm tra bỏ hậu tố /rest/v1/).';
  return raw.length > 140 ? 'Thao tác chưa thể hoàn tất. Vui lòng thử lại sau.' : raw;
}
