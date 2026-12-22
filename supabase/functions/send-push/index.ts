// ============================================================================
// TOGETHER GARDEN — Supabase Edge Function: send-push
// Sends Web Push notifications (VAPID) to a partner's active PWA subscriptions.
// Cleans up expired (404 / 410) subscriptions automatically.
//
// Required server secrets (set via `supabase secrets set`):
//   - SUPABASE_URL
//   - SUPABASE_SERVICE_ROLE_KEY
//   - VAPID_PUBLIC_KEY
//   - VAPID_PRIVATE_KEY
//   - VAPID_SUBJECT (e.g. mailto:you@example.com)
//
// Deploy: supabase functions deploy send-push
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PushRequestBody {
  couple_id: string;
  title: string;
  body: string;
  url?: string;
  dedupe_key?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@togethergarden.app';

    if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate) {
      return new Response(
        JSON.stringify({ error: 'VAPID or Supabase server secrets not configured.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? serviceKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userRes, error: authErr } = await userClient.auth.getUser();
    if (authErr || !userRes.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = (await req.json()) as PushRequestBody;
    if (!payload.couple_id || !payload.title) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // Verify caller belongs to this couple space
    const { data: members } = await admin
      .from('couple_members')
      .select('user_id, status')
      .eq('couple_id', payload.couple_id)
      .in('status', ['pending_confirm', 'active']);

    const isMember = members?.some((m) => m.user_id === userRes.user.id);
    if (!isMember) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const partnerIds = (members ?? [])
      .map((m) => m.user_id)
      .filter((id) => id !== userRes.user.id);

    if (partnerIds.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: 'no_partner' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth_key')
      .in('user_id', partnerIds)
      .eq('active', true);

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    let sent = 0;
    const expiredIds: string[] = [];

    for (const sub of subs ?? []) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth_key },
          },
          JSON.stringify({
            title: payload.title.slice(0, 80),
            body: (payload.body ?? '').slice(0, 160),
            url: payload.url ?? './',
            tag: payload.dedupe_key ?? 'together-garden',
          }),
          { TTL: 3600 }
        );
        sent++;
        await admin
          .from('push_subscriptions')
          .update({ last_used_at: new Date().toISOString() })
          .eq('id', sub.id);
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }

    if (expiredIds.length > 0) {
      await admin.from('push_subscriptions').update({ active: false }).in('id', expiredIds);
    }

    return new Response(JSON.stringify({ sent, expired_cleaned: expiredIds.length }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
