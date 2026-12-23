// ============================================================================
// Pure helpers for the `send-push` Supabase Edge Function.
// Shared between Deno runtime and Vitest unit tests (zero Deno-only imports).
// ============================================================================

export interface NotificationMetadataInput {
  route?: string;
  tag?: string;
  pet_id?: string;
  care_action?: string;
  plot_id?: string;
  plot_index?: number;
  crop_id?: string;
  animal_id?: string;
  pen_id?: string;
  factory_id?: string;
  job_id?: string;
  message_id?: string;
  [key: string]: unknown;
}

export interface ClaimedDelivery {
  delivery_id: string;
  notification_id: string;
  couple_id: string;
  recipient_id: string;
  dedupe_key: string;
  attempts: number;
  max_attempts: number;
  kind: string;
  title_vi: string;
  body_vi: string;
  metadata?: NotificationMetadataInput;
  created_at: string;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i]! ^ bb[i]!;
  return diff === 0;
}

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => /^https?:\/\//i.test(s));
}

export function buildCorsHeaders(
  originHeader: string | null,
  allowedOrigins: string[]
): { headers: Record<string, string>; originAllowed: boolean } {
  const baseHeaders: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-webhook-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };

  if (!originHeader) {
    // Server-to-server requests have no Origin header
    return { headers: baseHeaders, originAllowed: true };
  }

  const normalized = originHeader.trim().replace(/\/+$/, '');
  const isDevLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);
  const exactMatch = allowedOrigins.includes(normalized);
  const originAllowed = exactMatch || (allowedOrigins.length === 0 ? isDevLocalhost : false);

  if (originAllowed) {
    return {
      headers: { ...baseHeaders, 'Access-Control-Allow-Origin': normalized },
      originAllowed: true,
    };
  }

  return { headers: baseHeaders, originAllowed: false };
}

export function computeRetryBackoffSeconds(attempt: number): number {
  const a = Math.max(1, Math.floor(attempt));
  if (a === 1) return 30;
  if (a === 2) return 120;
  if (a === 3) return 600;
  if (a === 4) return 1800;
  return 7200;
}

export function classifyPushError(err: unknown): { statusCode: number | null; isExpired: boolean; isRetryable: boolean; message: string } {
  const e = err as { statusCode?: number; body?: string; message?: string } | null;
  const statusCode = typeof e?.statusCode === 'number' ? e.statusCode : null;
  const detail = (e?.body || e?.message || String(err || 'unknown_error')).replace(/\s+/g, ' ').trim();
  const message = (statusCode !== null ? `http_${statusCode}: ${detail}` : detail).slice(0, 240);

  if (statusCode === 404 || statusCode === 410) {
    return { statusCode, isExpired: true, isRetryable: false, message };
  }
  if (statusCode === 400 || statusCode === 401 || statusCode === 403 || statusCode === 413) {
    return { statusCode, isExpired: false, isRetryable: false, message };
  }
  return { statusCode, isExpired: false, isRetryable: true, message };
}

export function buildPushUrlFromMetadata(kind: string, metadata?: NotificationMetadataInput): string {
  const meta = metadata ?? {};
  const params = new URLSearchParams();
  const route =
    typeof meta.route === 'string' && meta.route
      ? meta.route
      : kind === 'message_sent'
        ? 'mailbox'
        : kind === 'crop_ready' || kind === 'coop_water'
          ? 'farm_plot'
          : kind === 'animal_ready'
            ? 'animal_pen'
            : kind === 'factory_ready'
              ? 'factory'
              : kind === 'pet_care' || kind === 'pet_adopted' || kind.startsWith('pet_')
                ? 'pet'
                : kind === 'order_completed'
                  ? 'orders'
                  : 'world';

  params.set('notif_route', route);
  if (typeof meta.pet_id === 'string' && meta.pet_id) params.set('pet_id', meta.pet_id);
  if (typeof meta.care_action === 'string' && meta.care_action) params.set('care_action', meta.care_action);
  if (typeof meta.plot_id === 'string' && meta.plot_id) params.set('plot_id', meta.plot_id);
  if (typeof meta.plot_index === 'number' && Number.isFinite(meta.plot_index)) {
    params.set('plot_index', String(meta.plot_index));
  }
  if (typeof meta.pen_id === 'string' && meta.pen_id) params.set('pen_id', meta.pen_id);
  if (typeof meta.animal_id === 'string' && meta.animal_id) params.set('animal_id', meta.animal_id);
  if (typeof meta.factory_id === 'string' && meta.factory_id) params.set('factory_id', meta.factory_id);
  if (typeof meta.job_id === 'string' && meta.job_id) params.set('job_id', meta.job_id);
  if (typeof meta.message_id === 'string' && meta.message_id) params.set('message_id', meta.message_id);
  return `./?${params.toString()}`;
}

export function buildPushNotificationPayload(delivery: ClaimedDelivery): {
  title: string;
  body: string;
  url: string;
  tag: string;
  notification_id: string;
  kind: string;
  route: string;
  metadata: NotificationMetadataInput;
  timestamp: number;
} {
  const meta = delivery.metadata ?? {};
  const url = buildPushUrlFromMetadata(delivery.kind, meta);
  const route = new URLSearchParams(url.slice(2)).get('notif_route') ?? 'world';
  const tag =
    typeof meta.tag === 'string' && meta.tag.trim()
      ? meta.tag.trim().slice(0, 80)
      : `${delivery.kind}:${delivery.couple_id}`.slice(0, 80);

  return {
    title: (delivery.title_vi || 'Together Garden').slice(0, 80),
    body: (delivery.body_vi || 'Có hoạt động mới trong khu vườn của hai đứa!').slice(0, 180),
    url,
    tag,
    notification_id: delivery.notification_id,
    kind: delivery.kind,
    route,
    metadata: meta,
    timestamp: Date.parse(delivery.created_at) || Date.now(),
  };
}
