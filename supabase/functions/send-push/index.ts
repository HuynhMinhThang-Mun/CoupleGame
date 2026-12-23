// ============================================================================
// TOGETHER GARDEN — Supabase Edge Function: send-push (Hardened v2)
//
// Two strictly separated, secure modes:
//   1. Internal server-to-server outbox dispatch (`mode: 'dispatch_outbox'`)
//      - Authenticated ONLY via `x-push-webhook-secret` matching PUSH_WEBHOOK_SECRET
//      - Reads authoritative notifications from `public.push_deliveries`
//      - Never trusts client-supplied recipient_id / couple_id / title / body
//      - Retries transient errors with exponential backoff (up to max_attempts)
//      - Automatically disables expired subscriptions (HTTP 404 / 410)
//
//   2. Authenticated self-device test push (`action: 'test_self'`)
//      - Authenticated via Supabase JWT using SUPABASE_ANON_KEY (NO fallback!)
//      - Sends ONLY to the caller's own active subscription(s)
//      - Never allows sending to partner or arbitrary recipients
//
// Required server secrets (`supabase secrets set`):
//   - SUPABASE_URL (auto-injected)
//   - SUPABASE_ANON_KEY (auto-injected)
//   - SUPABASE_SERVICE_ROLE_KEY (auto-injected)
//   - VAPID_PUBLIC_KEY
//   - VAPID_PRIVATE_KEY
//   - VAPID_SUBJECT (e.g. mailto:admin@example.com)
//   - PUSH_WEBHOOK_SECRET (random 32+ char secret matching Vault `tg_push_webhook_secret`)
//   - ALLOWED_ORIGINS (comma-separated, e.g. https://together-garden.pages.dev,http://localhost:5173)
//
// Deploy: supabase functions deploy send-push --no-verify-jwt
// (JWT is verified explicitly inside this function for `test_self`, while
//  server-to-server `dispatch_outbox` uses `x-push-webhook-secret`.)
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';
import { createECDH, createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import {
  buildCorsHeaders,
  buildPushNotificationPayload,
  classifyPushError,
  computeRetryBackoffSeconds,
  parseAllowedOrigins,
  timingSafeEqualStr,
  type ClaimedDelivery,
} from './helpers.ts';

interface RequestPayload {
  mode?: 'dispatch_outbox';
  action?: 'test_self';
  notification_id?: string;
  batch_size?: number;
  endpoint?: string;
}

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

function jsonResponse(body: Record<string, unknown>, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

function sha12(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

function inspectVapidKeyPair(vapidPublic: string, vapidPrivate: string, vapidSubject: string) {
  let derivedPub: string | null = null;
  let deriveError: string | null = null;
  try {
    const ecdh = createECDH('prime256v1');
    const pad = '='.repeat((4 - (vapidPrivate.length % 4)) % 4);
    const privBytes = Buffer.from((vapidPrivate + pad).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    ecdh.setPrivateKey(privBytes);
    derivedPub = ecdh
      .getPublicKey()
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  } catch (err) {
    deriveError = err instanceof Error ? err.message : String(err);
  }
  return {
    pub_len: vapidPublic.length,
    pub_head: vapidPublic.slice(0, 12),
    pub_tail: vapidPublic.slice(-8),
    pub_sha12: sha12(vapidPublic),
    priv_len: vapidPrivate.length,
    derived_pub_head: derivedPub ? derivedPub.slice(0, 12) : null,
    derived_pub_tail: derivedPub ? derivedPub.slice(-8) : null,
    derived_pub_sha12: derivedPub ? sha12(derivedPub) : null,
    pair_matches: derivedPub !== null && derivedPub === vapidPublic,
    derive_error: deriveError,
    subject_prefix: vapidSubject.slice(0, 10),
  };
}

Deno.serve(async (req) => {
  const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const { headers: corsHeaders, originAllowed } = buildCorsHeaders(req.headers.get('Origin'), allowedOrigins);

  if (req.method === 'OPTIONS') {
    return new Response(originAllowed ? 'ok' : 'forbidden', {
      status: originAllowed ? 200 : 403,
      headers: corsHeaders,
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const anonKey = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const vapidPublic = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim();
  const vapidPrivate = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim();
  const vapidSubject = (Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@togethergarden.app').trim();
  const webhookSecret = (Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '').trim();

  if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate) {
    return jsonResponse({ error: 'VAPID or Supabase server secrets not configured.' }, 503, corsHeaders);
  }

  let payload: RequestPayload = {};
  try {
    payload = (await req.json()) as RequestPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, corsHeaders);
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  } catch (err) {
    return jsonResponse(
      { error: 'Invalid VAPID configuration', detail: err instanceof Error ? err.message.slice(0, 120) : String(err) },
      503,
      corsHeaders
    );
  }
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // --------------------------------------------------------------------------
  // MODE A: Internal Server-to-Server Outbox Dispatcher
  // --------------------------------------------------------------------------
  const incomingSecret = (req.headers.get('x-push-webhook-secret') ?? '').trim();
  if (payload.mode === 'dispatch_outbox' || incomingSecret) {
    if (!webhookSecret || !timingSafeEqualStr(incomingSecret, webhookSecret)) {
      return jsonResponse({ error: 'Unauthorized webhook caller' }, 401, corsHeaders);
    }

    const { data: claimedRaw, error: claimErr } = await admin.rpc('_claim_push_deliveries', {
      p_batch_size: payload.batch_size ?? 25,
      p_notification_id: payload.notification_id ?? null,
    });

    if (claimErr) {
      return jsonResponse({ error: 'Failed to claim push deliveries', detail: claimErr.message }, 500, corsHeaders);
    }

    const deliveries = (Array.isArray(claimedRaw) ? claimedRaw : []) as ClaimedDelivery[];
    const summary = {
      claimed: deliveries.length,
      sent: 0,
      skipped: 0,
      failed: 0,
      expired_cleaned: 0,
    };

    for (const delivery of deliveries) {
      // Strictly query active subscriptions owned by the authoritative recipient_id
      const { data: subs, error: subErr } = await admin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth_key')
        .eq('user_id', delivery.recipient_id)
        .eq('active', true)
        .or(`couple_id.is.null,couple_id.eq.${delivery.couple_id}`);

      if (subErr) {
        await admin.rpc('_complete_push_delivery', {
          p_delivery_id: delivery.delivery_id,
          p_status: 'failed',
          p_delivered: 0,
          p_expired: 0,
          p_error: subErr.message,
          p_retry_after_seconds: computeRetryBackoffSeconds(delivery.attempts),
        });
        summary.failed++;
        continue;
      }

      const activeSubs = (subs ?? []) as SubRow[];
      if (activeSubs.length === 0) {
        await admin.rpc('_complete_push_delivery', {
          p_delivery_id: delivery.delivery_id,
          p_status: 'skipped',
          p_delivered: 0,
          p_expired: 0,
          p_error: 'no_active_subscription',
        });
        summary.skipped++;
        continue;
      }

      const pushPayload = JSON.stringify(buildPushNotificationPayload(delivery));
      const urgency = delivery.kind === 'message_sent' ? 'high' : 'normal';

      let delivered = 0;
      let expired = 0;
      let retryableErrors = 0;
      let lastError: string | null = null;

      for (const sub of activeSubs) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
            pushPayload,
            { TTL: 3600, urgency }
          );
          delivered++;
          await admin.rpc('_record_push_subscription_result', {
            p_subscription_id: sub.id,
            p_ok: true,
          });
        } catch (err: unknown) {
          const classified = classifyPushError(err);
          lastError = classified.message;
          if (classified.isExpired) expired++;
          else if (classified.isRetryable) retryableErrors++;

          await admin.rpc('_record_push_subscription_result', {
            p_subscription_id: sub.id,
            p_ok: false,
            p_status_code: classified.statusCode,
            p_error: classified.message,
          });
        }
      }

      summary.expired_cleaned += expired;

      if (delivered > 0) {
        await admin.rpc('_complete_push_delivery', {
          p_delivery_id: delivery.delivery_id,
          p_status: 'sent',
          p_delivered: delivered,
          p_expired: expired,
          p_error: lastError,
        });
        summary.sent++;
      } else if (expired === activeSubs.length) {
        await admin.rpc('_complete_push_delivery', {
          p_delivery_id: delivery.delivery_id,
          p_status: 'skipped',
          p_delivered: 0,
          p_expired: expired,
          p_error: 'all_subscriptions_expired',
        });
        summary.skipped++;
      } else if (retryableErrors > 0) {
        await admin.rpc('_complete_push_delivery', {
          p_delivery_id: delivery.delivery_id,
          p_status: 'failed',
          p_delivered: 0,
          p_expired: expired,
          p_error: lastError,
          p_retry_after_seconds: computeRetryBackoffSeconds(delivery.attempts),
        });
        summary.failed++;
      } else {
        await admin.rpc('_complete_push_delivery', {
          p_delivery_id: delivery.delivery_id,
          p_status: 'dead',
          p_delivered: 0,
          p_expired: expired,
          p_error: lastError ?? 'non_retryable_push_error',
        });
        summary.failed++;
      }
    }

    return jsonResponse({ ok: true, ...summary }, 200, corsHeaders);
  }

  // --------------------------------------------------------------------------
  // MODE B: Browser-Initiated Self-Device Test Push ONLY
  // --------------------------------------------------------------------------
  if (!originAllowed) {
    return jsonResponse({ error: 'Origin not allowed' }, 403, corsHeaders);
  }

  if (payload.action !== 'test_self') {
    return jsonResponse(
      { error: 'Direct partner push from client is disabled. Push notifications are dispatched server-side.' },
      403,
      corsHeaders
    );
  }

  // CRITICAL: NEVER fall back from SUPABASE_ANON_KEY to SUPABASE_SERVICE_ROLE_KEY!
  if (!anonKey) {
    return jsonResponse({ error: 'SUPABASE_ANON_KEY is not configured.' }, 503, corsHeaders);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userRes, error: authErr } = await userClient.auth.getUser();
  if (authErr || !userRes.user) {
    return jsonResponse({ error: 'Invalid session' }, 401, corsHeaders);
  }

  // Strictly query ONLY the authenticated caller's own active subscription(s)
  let query = admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth_key')
    .eq('user_id', userRes.user.id)
    .eq('active', true);

  if (typeof payload.endpoint === 'string' && payload.endpoint.trim()) {
    query = query.eq('endpoint', payload.endpoint.trim());
  }

  const { data: selfSubs, error: selfSubErr } = await query;
  if (selfSubErr) {
    return jsonResponse({ error: 'Failed to load subscription', detail: selfSubErr.message }, 500, corsHeaders);
  }

  const activeSubs = (selfSubs ?? []) as SubRow[];
  if (activeSubs.length === 0) {
    return jsonResponse({ ok: false, sent: 0, reason: 'no_active_subscription' }, 404, corsHeaders);
  }

  const testPayload = JSON.stringify({
    title: 'Together Garden — Kiểm thử thành công! 🔔',
    body: 'Thiết bị này đã sẵn sàng nhận thông báo khi đóng ứng dụng.',
    url: './?notif_route=world',
    tag: 'test_self',
    kind: 'test_self',
    route: 'world',
    metadata: { route: 'world', test: true },
    timestamp: Date.now(),
  });

  let sent = 0;
  let expired = 0;
  let lastError: string | null = null;

  for (const sub of activeSubs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
        testPayload,
        { TTL: 120, urgency: 'high' }
      );
      sent++;
      await admin.rpc('_record_push_subscription_result', {
        p_subscription_id: sub.id,
        p_ok: true,
      });
    } catch (err: unknown) {
      const classified = classifyPushError(err);
      lastError = classified.message;
      if (classified.statusCode === 401 || classified.statusCode === 403) {
        console.error(JSON.stringify({
          event: 'vapid_auth_error',
          mode: 'test_self',
          status_code: classified.statusCode,
          error: classified.message,
          vapid_diag: inspectVapidKeyPair(vapidPublic, vapidPrivate, vapidSubject),
        }));
      }
      if (classified.isExpired) expired++;
      await admin.rpc('_record_push_subscription_result', {
        p_subscription_id: sub.id,
        p_ok: false,
        p_status_code: classified.statusCode,
        p_error: classified.message,
      });
    }
  }

  return jsonResponse(
    { ok: sent > 0, sent, expired_cleaned: expired, error: sent > 0 ? null : lastError },
    sent > 0 ? 200 : 502,
    corsHeaders
  );
});
