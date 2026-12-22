-- Migration 000006: Fix pgcrypto schema resolution in invite RPCs
-- Root cause on Supabase Cloud:
--   `pgcrypto` is installed in the `extensions` schema (not `public`).
--   With `SET search_path = public`, calling `gen_random_bytes` or `digest`
--   fails with PostgreSQL error 42883 ("function gen_random_bytes(integer) does not exist").
-- Fix:
--   Include `extensions` in `search_path` for both `generate_couple_invite`
--   and `join_couple_invite`, and call `gen_random_bytes(4)` once per code.
-- Safe & idempotent: uses CREATE OR REPLACE FUNCTION, preserves all RLS & logic.

create extension if not exists "pgcrypto";

create or replace function public.generate_couple_invite(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid;
  v_count integer;
  v_bytes bytea;
  v_num bigint;
  v_code text;
  v_expires timestamptz := timezone('utc', now()) + interval '15 minutes';
begin
  v_uid := public._assert_couple_member(p_couple_id);

  select count(*) into v_count
  from public.couple_members
  where couple_id = p_couple_id and status in ('pending_confirm', 'active');

  if v_count >= 2 then
    raise exception 'COUPLE_FULL: Không gian đã đủ hai người.' using errcode = 'P0001';
  end if;

  -- Revoke previous unused invites
  update public.couple_invites
  set revoked = true
  where couple_id = p_couple_id and used_at is null and revoked = false;

  -- Generate cryptographically strong 6-digit code using a single 4-byte sample
  v_bytes := gen_random_bytes(4);
  v_num := (
    (get_byte(v_bytes, 0)::bigint << 24) |
    (get_byte(v_bytes, 1)::bigint << 16) |
    (get_byte(v_bytes, 2)::bigint << 8) |
    get_byte(v_bytes, 3)::bigint
  ) & 2147483647;
  v_code := lpad((v_num % 1000000)::text, 6, '0');

  insert into public.couple_invites (couple_id, code_hash, created_by, expires_at)
  values (p_couple_id, encode(digest(v_code, 'sha256'), 'hex'), v_uid, v_expires);

  return jsonb_build_object(
    'code', v_code,
    'expires_at', v_expires
  );
end;
$$;

create or replace function public.join_couple_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  v_hash text;
  v_rl public.invite_rate_limits;
  v_invite public.couple_invites;
  v_couple public.couples;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.couple_members
    where user_id = v_uid and status in ('pending_confirm', 'active')
  ) then
    raise exception 'ALREADY_IN_COUPLE: Bạn đang thuộc một không gian khác.' using errcode = 'P0001';
  end if;

  -- Rate limit: max 8 attempts per 10 minutes
  insert into public.invite_rate_limits (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_rl from public.invite_rate_limits where user_id = v_uid for update;

  if v_rl.blocked_until is not null and v_rl.blocked_until > timezone('utc', now()) then
    raise exception 'RATE_LIMITED: Bạn nhập sai quá nhiều lần. Vui lòng thử lại sau vài phút.' using errcode = 'P0001';
  end if;

  if v_rl.window_started_at < timezone('utc', now()) - interval '10 minutes' then
    update public.invite_rate_limits
    set attempt_count = 1, window_started_at = timezone('utc', now()), blocked_until = null
    where user_id = v_uid;
  else
    update public.invite_rate_limits
    set attempt_count = attempt_count + 1,
        blocked_until = case when attempt_count + 1 >= 8 then timezone('utc', now()) + interval '10 minutes' else null end
    where user_id = v_uid;
  end if;

  if char_length(v_clean) <> 6 then
    raise exception 'INVALID_CODE: Mã ghép đôi phải gồm đúng 6 chữ số.' using errcode = 'P0001';
  end if;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');

  select * into v_invite
  from public.couple_invites
  where code_hash = v_hash
    and revoked = false
    and used_at is null
    and expires_at > timezone('utc', now())
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND: Mã mời không đúng hoặc đã hết hạn.' using errcode = 'P0001';
  end if;

  select * into v_couple from public.couples where id = v_invite.couple_id for update;
  select count(*) into v_count
  from public.couple_members
  where couple_id = v_couple.id and status in ('pending_confirm', 'active');

  if v_count >= 2 then
    raise exception 'COUPLE_FULL: Không gian này đã đủ 2 thành viên.' using errcode = 'P0001';
  end if;

  -- Mark invite consumed and create pending_confirm member awaiting two-sided confirmation
  update public.couple_invites
  set used_by = v_uid, used_at = timezone('utc', now())
  where id = v_invite.id;

  insert into public.couple_members (couple_id, user_id, role, status, owner_confirmed, partner_confirmed)
  values (v_couple.id, v_uid, 'partner', 'pending_confirm', false, true);

  perform public._emit_event(
    v_couple.id,
    v_uid,
    'partner_join_requested',
    jsonb_build_object('user_id', v_uid),
    'Có người muốn ghép đôi!',
    'Hãy mở app và xác nhận ghép đôi nhé 💕',
    'join:' || v_invite.id::text
  );

  return jsonb_build_object(
    'couple_id', v_couple.id,
    'couple_name', v_couple.name,
    'status', 'pending_confirm'
  );
end;
$$;

revoke all on function public.generate_couple_invite(uuid) from public;
grant execute on function public.generate_couple_invite(uuid) to authenticated;

revoke all on function public.join_couple_invite(text) from public;
grant execute on function public.join_couple_invite(text) to authenticated;
