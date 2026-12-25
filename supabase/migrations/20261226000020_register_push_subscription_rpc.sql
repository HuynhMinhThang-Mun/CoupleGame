-- ============================================================================
-- TOGETHER GARDEN — Migration 0020: Safe Push Subscription Registration RPC
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Fixes BUG-DB-01: On shared browsers/devices where Account A logged out
-- (or its session expired) without disabling Web Push first, Account B calling
-- direct upsert(..., { onConflict: 'endpoint' }) hit push_subscriptions RLS
-- (USING expression) because the conflicting row belonged to Account A.
--
-- Security model:
--   - Does NOT weaken push_subscriptions RLS policies.
--   - Requires authenticated caller (auth.uid() IS NOT NULL).
--   - Enforces active couple membership when p_couple_id IS NOT NULL.
--   - Validates HTTPS endpoint and non-empty Web Push keys with length caps.
--   - Reassigning an existing endpoint owned by a different user requires
--     matching (p256dh, auth_key) from the browser's PushSubscription so an
--     endpoint URL alone cannot hijack another user's row.
--   - Returns only { ok: true, id } — never exposes prior owner metadata.
-- ============================================================================

create or replace function public.register_push_subscription(
  p_couple_id uuid default null,
  p_endpoint text default '',
  p_p256dh text default '',
  p_auth_key text default '',
  p_platform text default 'unknown',
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_endpoint text := trim(coalesce(p_endpoint, ''));
  v_p256dh text := trim(coalesce(p_p256dh, ''));
  v_auth_key text := trim(coalesce(p_auth_key, ''));
  v_platform text := left(coalesce(nullif(trim(p_platform), ''), 'unknown'), 40);
  v_ua text := left(coalesce(p_user_agent, ''), 180);
  v_existing public.push_subscriptions;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_couple_id is not null and not public.is_active_couple_member(p_couple_id) then
    raise exception 'NOT_COUPLE_MEMBER' using errcode = '42501';
  end if;

  if v_endpoint = '' or length(v_endpoint) > 2048 or v_endpoint !~ '^https://' then
    raise exception 'INVALID_PUSH_ENDPOINT' using errcode = '22023';
  end if;

  if v_p256dh = '' or length(v_p256dh) > 512 or v_auth_key = '' or length(v_auth_key) > 512 then
    raise exception 'INVALID_PUSH_KEYS' using errcode = '22023';
  end if;

  select * into v_existing
  from public.push_subscriptions
  where endpoint = v_endpoint
  for update;

  if found then
    if v_existing.user_id <> v_uid
       and (v_existing.p256dh <> v_p256dh or v_existing.auth_key <> v_auth_key)
    then
      raise exception 'PUSH_ENDPOINT_KEY_MISMATCH' using errcode = '42501';
    end if;

    update public.push_subscriptions
    set user_id = v_uid,
        couple_id = p_couple_id,
        p256dh = v_p256dh,
        auth_key = v_auth_key,
        platform = v_platform,
        user_agent = v_ua,
        active = true,
        failure_count = 0,
        last_error = null,
        disabled_at = null,
        disabled_reason = null
    where id = v_existing.id
    returning id into v_id;
  else
    insert into public.push_subscriptions (
      user_id, couple_id, endpoint, p256dh, auth_key,
      platform, user_agent, active, failure_count,
      last_error, disabled_at, disabled_reason
    ) values (
      v_uid, p_couple_id, v_endpoint, v_p256dh, v_auth_key,
      v_platform, v_ua, true, 0,
      null, null, null
    )
    on conflict (endpoint) do update
      set user_id = v_uid,
          couple_id = excluded.couple_id,
          p256dh = excluded.p256dh,
          auth_key = excluded.auth_key,
          platform = excluded.platform,
          user_agent = excluded.user_agent,
          active = true,
          failure_count = 0,
          last_error = null,
          disabled_at = null,
          disabled_reason = null
      where public.push_subscriptions.user_id = v_uid
         or (
           public.push_subscriptions.p256dh = excluded.p256dh
           and public.push_subscriptions.auth_key = excluded.auth_key
         )
    returning id into v_id;

    if v_id is null then
      raise exception 'PUSH_ENDPOINT_KEY_MISMATCH' using errcode = '42501';
    end if;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.register_push_subscription(uuid, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.register_push_subscription(uuid, text, text, text, text, text)
  to authenticated;
