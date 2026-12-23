-- ============================================================================
-- TOGETHER GARDEN — Migration 0015: Background Notification Engine & Push Outbox
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Do NOT run automatically on Supabase Production without backup & review.
--
-- Features added:
--   1. `public.push_deliveries` server-only outbox table with retry, backoff,
--      dedupe (unique notification_id), status tracking & RLS lockdown.
--   2. Additive health/platform columns on `public.push_subscriptions`.
--   3. Additive `metadata` column check on `public.notifications`, column-level
--      update guard trigger (clients may only toggle `is_read`), and metadata
--      enrichment trigger for legacy & new events (mailbox, pet, farm, factory).
--   4. Hardened `push_subscriptions` RLS ensuring `couple_id` belongs to caller.
--   5. `AFTER INSERT ON public.notifications` trigger enqueuing push outbox
--      rows automatically server-side and dispatching via `pg_net` + Vault when
--      configured (never fails notification insert if extension/secrets absent).
--   6. Background Notification Engine (UTC server-time, advisory locks,
--      `FOR UPDATE SKIP LOCKED`, zero `auth.uid()` dependency):
--        - `_sync_pet_care_alerts_internal(p_couple_id default null)` (cycle counter)
--        - `sync_pet_care_alerts(p_couple_id)` authenticated wrapper
--        - `_sync_ready_farm_and_factory_alerts_internal(p_couple_id default null)`
--          (ripe crops, ready animal products, finished factory jobs)
--        - `run_background_notification_engine()`
--   7. Outbox claim/complete/subscription-result internal helpers for the
--      hardened `send-push` Edge Function.
--   8. Conditional `pg_cron` schedules (safe when `pg_cron` is not yet enabled).
--   9. Performance indexes for background scans & unread notification lists.
--  10. Strict REVOKE/GRANT permissions (no anon/authenticated EXECUTE on
--      internal functions; conditional GRANT to `service_role`).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS (Non-destructive, idempotent)
-- ----------------------------------------------------------------------------
alter table public.notifications
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.push_subscriptions
  add column if not exists platform text not null default 'unknown',
  add column if not exists failure_count integer not null default 0 check (failure_count >= 0),
  add column if not exists last_error text,
  add column if not exists disabled_at timestamptz,
  add column if not exists disabled_reason text;

-- ----------------------------------------------------------------------------
-- 2. SERVER-ONLY PUSH DELIVERY OUTBOX TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.notifications(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  dedupe_key text not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'skipped', 'failed', 'dead')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts >= 1),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  delivered_count integer not null default 0 check (delivered_count >= 0),
  expired_count integer not null default 0 check (expired_count >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists tr_push_deliveries_updated_at on public.push_deliveries;
create trigger tr_push_deliveries_updated_at
  before update on public.push_deliveries
  for each row execute function public.tg_set_updated_at();

alter table public.push_deliveries enable row level security;

-- Explicitly revoke all client access: push_deliveries is strictly server-only.
revoke all on table public.push_deliveries from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.push_deliveries to service_role;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. INDEXES FOR BACKGROUND ENGINE & NOTIFICATION CENTER
-- ----------------------------------------------------------------------------
create index if not exists idx_notifications_recipient_unread
  on public.notifications (recipient_id, is_read, created_at desc);

create index if not exists idx_push_subs_user_couple_active
  on public.push_subscriptions (user_id, couple_id)
  where active = true;

create index if not exists idx_push_deliveries_due
  on public.push_deliveries (next_attempt_at)
  where status in ('pending', 'failed');

create index if not exists idx_push_deliveries_stale_lock
  on public.push_deliveries (locked_at)
  where status = 'processing';

create index if not exists idx_farm_plots_ready_active
  on public.farm_plots (ready_at)
  where crop_id is not null and ready_at is not null;

create index if not exists idx_farm_animals_ready_active
  on public.farm_animals (product_ready_at)
  where product_ready_at is not null;

create index if not exists idx_factory_jobs_ready_queued
  on public.factory_jobs (ready_at)
  where status = 'queued';

create index if not exists idx_pets_alert_sync
  on public.pets (couple_id, last_stat_sync_at);

-- Ensure public.notifications is included in Supabase Realtime publication
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then
      null;
    end;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 4. RLS & COLUMN GUARD HARDENING
-- ----------------------------------------------------------------------------
drop policy if exists "push_subs_manage_self" on public.push_subscriptions;
create policy "push_subs_manage_self" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (couple_id is null or public.is_active_couple_member(couple_id))
  );

create or replace function public.tg_notifications_guard_update()
returns trigger
language plpgsql
as $$
begin
  -- Authenticated callers may ONLY mark their own notifications as read/unread.
  -- Content, recipient, couple, kind, dedupe_key, and metadata are immutable.
  if current_user in ('authenticated', 'anon') or auth.uid() is not null then
    if new.id is distinct from old.id
      or new.couple_id is distinct from old.couple_id
      or new.recipient_id is distinct from old.recipient_id
      or new.kind is distinct from old.kind
      or new.title_vi is distinct from old.title_vi
      or new.body_vi is distinct from old.body_vi
      or new.dedupe_key is distinct from old.dedupe_key
      or new.metadata is distinct from old.metadata
      or new.created_at is distinct from old.created_at
    then
      raise exception 'NOTIFICATION_IMMUTABLE: Chỉ được cập nhật trạng thái đã đọc.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_notifications_guard_update on public.notifications;
create trigger tr_notifications_guard_update
  before update on public.notifications
  for each row execute function public.tg_notifications_guard_update();

-- ----------------------------------------------------------------------------
-- 5. METADATA ENRICHMENT TRIGGER (Uniform deep-link metadata for ALL kinds)
-- ----------------------------------------------------------------------------
create or replace function public.tg_notifications_enrich_metadata()
returns trigger
language plpgsql
as $$
declare
  v_meta jsonb := coalesce(new.metadata, '{}'::jsonb);
  v_pet_id text := nullif(v_meta ->> 'pet_id', '');
begin
  if not (v_meta ? 'route') then
    case
      when new.kind = 'message_sent' then
        v_meta := v_meta || jsonb_build_object(
          'route', 'mailbox',
          'tag', coalesce(nullif(v_meta ->> 'tag', ''), 'mailbox:' || new.couple_id::text)
        );
      when new.kind = 'pet_care' or new.kind = 'pet_adopted' or new.kind like 'pet_%' then
        v_meta := v_meta || jsonb_build_object(
          'route', 'pet',
          'tag', coalesce(
            nullif(v_meta ->> 'tag', ''),
            case when v_pet_id is not null then 'pet:' || v_pet_id else 'pet:' || new.couple_id::text end
          )
        );
      when new.kind = 'crop_ready' or new.kind = 'coop_water' then
        v_meta := v_meta || jsonb_build_object(
          'route', 'farm_plot',
          'tag', coalesce(nullif(v_meta ->> 'tag', ''), 'farm_ready:' || new.couple_id::text)
        );
      when new.kind = 'animal_ready' then
        v_meta := v_meta || jsonb_build_object(
          'route', 'animal_pen',
          'tag', coalesce(nullif(v_meta ->> 'tag', ''), 'animal_ready:' || coalesce(nullif(v_meta ->> 'pen_id', ''), new.couple_id::text))
        );
      when new.kind = 'factory_ready' then
        v_meta := v_meta || jsonb_build_object(
          'route', 'factory',
          'tag', coalesce(nullif(v_meta ->> 'tag', ''), 'factory_ready:' || coalesce(nullif(v_meta ->> 'factory_id', ''), new.couple_id::text))
        );
      when new.kind = 'order_completed' then
        v_meta := v_meta || jsonb_build_object(
          'route', 'orders',
          'tag', coalesce(nullif(v_meta ->> 'tag', ''), 'orders:' || new.couple_id::text)
        );
      else
        v_meta := v_meta || jsonb_build_object(
          'route', 'world',
          'tag', coalesce(nullif(v_meta ->> 'tag', ''), new.kind || ':' || new.couple_id::text)
        );
    end case;
  end if;

  if not (v_meta ? 'tag') then
    v_meta := v_meta || jsonb_build_object('tag', new.kind || ':' || new.couple_id::text);
  end if;

  new.metadata := v_meta;
  return new;
end;
$$;

drop trigger if exists tr_notifications_enrich_metadata on public.notifications;
create trigger tr_notifications_enrich_metadata
  before insert on public.notifications
  for each row execute function public.tg_notifications_enrich_metadata();

-- Keep love-message trigger emitting structured metadata directly (idempotent)
create or replace function public.tg_after_message_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_partner uuid;
begin
  perform public._progress_mission(new.couple_id, 'send_love_note', 1);

  insert into public.game_events (couple_id, actor_id, event_type, payload)
  values (
    new.couple_id,
    new.sender_id,
    'message_sent',
    jsonb_build_object('message_id', new.id, 'stamp', new.stamp)
  );

  v_partner := public._get_partner_id(new.couple_id, new.sender_id);
  if v_partner is not null and v_partner <> new.sender_id then
    insert into public.notifications (
      couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata
    ) values (
      new.couple_id,
      v_partner,
      'message_sent',
      'Bạn có thư tình mới 💌',
      left(new.body, 120),
      'msg:' || new.id::text,
      jsonb_build_object(
        'route', 'mailbox',
        'message_id', new.id,
        'sender_id', new.sender_id,
        'stamp', new.stamp,
        'tag', 'mailbox:' || new.couple_id::text
      )
    )
    on conflict (recipient_id, dedupe_key) do nothing;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. SERVER-SIDE PUSH DISPATCHER (pg_net + Vault, fully optional/safe)
-- ----------------------------------------------------------------------------
create or replace function public._notify_push_dispatcher(p_notification_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
  v_endpoint text;
  v_body jsonb;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    return false;
  end if;
  if not exists (select 1 from pg_namespace where nspname = 'vault') then
    return false;
  end if;

  execute $q$
    select decrypted_secret
    from vault.decrypted_secrets
    where name = 'tg_supabase_url'
    limit 1
  $q$ into v_url;

  execute $q$
    select decrypted_secret
    from vault.decrypted_secrets
    where name = 'tg_push_webhook_secret'
    limit 1
  $q$ into v_secret;

  v_url := rtrim(coalesce(trim(v_url), ''), '/');
  v_secret := trim(coalesce(v_secret, ''));

  if v_url = '' or v_secret = '' then
    return false;
  end if;

  v_endpoint := v_url || '/functions/v1/send-push';
  v_body := case
    when p_notification_id is not null then
      jsonb_build_object('mode', 'dispatch_outbox', 'notification_id', p_notification_id)
    else
      jsonb_build_object('mode', 'dispatch_outbox', 'batch_size', 25)
  end;

  execute $q$
    select net.http_post(
      url := $1,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-webhook-secret', $2
      ),
      body := $3,
      timeout_milliseconds := 10000
    )
  $q$ using v_endpoint, v_secret, v_body;

  return true;
exception when others then
  -- Never fail a game transaction or notification insert if pg_net/vault is unavailable
  return false;
end;
$$;

create or replace function public.tg_enqueue_push_delivery()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_sub boolean := false;
  v_status text;
  v_reason text := null;
  v_inserted uuid;
begin
  select exists (
    select 1
    from public.push_subscriptions ps
    where ps.user_id = new.recipient_id
      and ps.active = true
      and (ps.couple_id is null or ps.couple_id = new.couple_id)
  ) into v_has_sub;

  if v_has_sub then
    v_status := 'pending';
  else
    v_status := 'skipped';
    v_reason := 'no_active_subscription';
  end if;

  insert into public.push_deliveries (
    notification_id, couple_id, recipient_id, dedupe_key, status, last_error
  ) values (
    new.id, new.couple_id, new.recipient_id, new.dedupe_key, v_status, v_reason
  )
  on conflict (notification_id) do nothing
  returning id into v_inserted;

  if v_inserted is not null and v_status = 'pending' then
    perform public._notify_push_dispatcher(new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists tr_notifications_enqueue_push on public.notifications;
create trigger tr_notifications_enqueue_push
  after insert on public.notifications
  for each row execute function public.tg_enqueue_push_delivery();

-- ----------------------------------------------------------------------------
-- 7. INTERNAL OUTBOX CLAIM / COMPLETE / SUBSCRIPTION RESULT HELPERS
-- ----------------------------------------------------------------------------
create or replace function public._claim_push_deliveries(
  p_batch_size integer default 25,
  p_notification_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_limit integer := greatest(1, least(coalesce(p_batch_size, 25), 100));
  v_result jsonb := '[]'::jsonb;
begin
  -- Reclaim stale processing locks (e.g. crashed worker) after 5 minutes
  update public.push_deliveries
  set status = 'failed',
      locked_at = null,
      last_error = coalesce(last_error, 'stale_processing_lock'),
      next_attempt_at = v_now
  where status = 'processing'
    and locked_at is not null
    and locked_at < v_now - interval '5 minutes';

  -- Claim due rows atomically with SKIP LOCKED
  with candidates as (
    select pd.id
    from public.push_deliveries pd
    where pd.status in ('pending', 'failed')
      and pd.attempts < pd.max_attempts
      and (
        (p_notification_id is not null and pd.notification_id = p_notification_id)
        or (p_notification_id is null and pd.next_attempt_at <= v_now)
      )
    order by pd.next_attempt_at asc, pd.created_at asc
    limit v_limit
    for update of pd skip locked
  ),
  claimed as (
    update public.push_deliveries pd
    set status = 'processing',
        attempts = pd.attempts + 1,
        locked_at = v_now
    from candidates c
    where pd.id = c.id
    returning pd.*
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'delivery_id', cl.id,
        'notification_id', cl.notification_id,
        'couple_id', cl.couple_id,
        'recipient_id', cl.recipient_id,
        'dedupe_key', cl.dedupe_key,
        'attempts', cl.attempts,
        'max_attempts', cl.max_attempts,
        'kind', n.kind,
        'title_vi', n.title_vi,
        'body_vi', n.body_vi,
        'metadata', coalesce(n.metadata, '{}'::jsonb),
        'created_at', n.created_at
      )
      order by cl.created_at asc
    ),
    '[]'::jsonb
  )
  into v_result
  from claimed cl
  join public.notifications n on n.id = cl.notification_id;

  return v_result;
end;
$$;

create or replace function public._complete_push_delivery(
  p_delivery_id uuid,
  p_status text,
  p_delivered integer default 0,
  p_expired integer default 0,
  p_error text default null,
  p_retry_after_seconds integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_row public.push_deliveries;
  v_final_status text;
  v_next timestamptz;
  v_delay integer;
begin
  select * into v_row from public.push_deliveries where id = p_delivery_id for update;
  if not found then
    return;
  end if;

  if p_status not in ('sent', 'skipped', 'failed', 'dead') then
    raise exception 'INVALID_DELIVERY_STATUS' using errcode = 'P0001';
  end if;

  if p_status = 'failed' and v_row.attempts >= v_row.max_attempts then
    v_final_status := 'dead';
    v_next := v_now;
  elsif p_status = 'failed' then
    v_final_status := 'failed';
    -- Exponential backoff: 30s, 2m, 10m, 30m, 2h
    v_delay := coalesce(
      p_retry_after_seconds,
      case v_row.attempts
        when 1 then 30
        when 2 then 120
        when 3 then 600
        when 4 then 1800
        else 7200
      end
    );
    v_next := v_now + make_interval(secs => greatest(15, least(v_delay, 86400)));
  else
    v_final_status := p_status;
    v_next := v_now;
  end if;

  update public.push_deliveries
  set status = v_final_status,
      delivered_count = greatest(0, coalesce(p_delivered, 0)),
      expired_count = greatest(0, coalesce(p_expired, 0)),
      last_error = case when p_error is null then null else left(p_error, 300) end,
      sent_at = case when v_final_status = 'sent' then v_now else sent_at end,
      next_attempt_at = v_next,
      locked_at = null
  where id = p_delivery_id;
end;
$$;

create or replace function public._record_push_subscription_result(
  p_subscription_id uuid,
  p_ok boolean,
  p_status_code integer default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  if p_ok then
    update public.push_subscriptions
    set last_used_at = v_now,
        failure_count = 0,
        last_error = null
    where id = p_subscription_id;
  elsif p_status_code in (404, 410) then
    update public.push_subscriptions
    set active = false,
        disabled_at = v_now,
        disabled_reason = 'http_' || p_status_code::text,
        last_error = left(coalesce(p_error, 'subscription_expired'), 240),
        failure_count = failure_count + 1
    where id = p_subscription_id;
  else
    update public.push_subscriptions
    set failure_count = failure_count + 1,
        last_error = left(coalesce(p_error, 'push_send_failed'), 240)
    where id = p_subscription_id;
  end if;
end;
$$;

create or replace function public._cleanup_old_push_deliveries(p_retention_days integer default 30)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
  v_days integer := greatest(7, least(coalesce(p_retention_days, 30), 180));
begin
  delete from public.push_deliveries
  where status in ('sent', 'skipped')
    and created_at < now() - make_interval(days => v_days);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. BACKGROUND PET CARE ALERT ENGINE (no auth.uid() dependency)
-- ----------------------------------------------------------------------------
create or replace function public._sync_pet_care_alerts_internal(p_couple_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock_key bigint := hashtextextended('tg:bg_pet_alerts:' || coalesce(p_couple_id::text, 'ALL'), 0);
  v_pet public.pets;
  v_member record;
  v_now timestamptz := now();
  v_state jsonb;
  v_hunger_alert boolean;
  v_hygiene_alert boolean;
  v_energy_alert boolean;
  v_hunger_cycle integer;
  v_hygiene_cycle integer;
  v_energy_cycle integer;
  v_created integer := 0;
  v_scanned integer := 0;
begin
  if not pg_try_advisory_xact_lock(v_lock_key) then
    return jsonb_build_object('ok', true, 'skipped', true, 'reason', 'lock_busy', 'server_time', v_now);
  end if;

  for v_pet in
    select p.*
    from public.pets p
    where (p_couple_id is null or p.couple_id = p_couple_id)
      and exists (
        select 1 from public.couple_members cm
        where cm.couple_id = p.couple_id and cm.status = 'active'
      )
    order by p.last_stat_sync_at asc
    for update of p skip locked
  loop
    v_scanned := v_scanned + 1;
    perform public._sync_pet_stats_row(v_pet);
    select * into v_pet from public.pets where id = v_pet.id;

    v_state := coalesce(v_pet.alert_state, '{}'::jsonb);
    v_hunger_alert := coalesce((v_state ->> 'hunger_alerted')::boolean, false);
    v_hygiene_alert := coalesce((v_state ->> 'hygiene_alerted')::boolean, false);
    v_energy_alert := coalesce((v_state ->> 'energy_alerted')::boolean, false);
    v_hunger_cycle := greatest(1, coalesce((v_state ->> 'hunger_cycle')::integer, 1));
    v_hygiene_cycle := greatest(1, coalesce((v_state ->> 'hygiene_cycle')::integer, 1));
    v_energy_cycle := greatest(1, coalesce((v_state ->> 'energy_cycle')::integer, 1));

    -- HUNGER <= 25 (reset when > 35, increment cycle so next hunger event alerts cleanly)
    if v_pet.hunger <= 25 and not v_hunger_alert then
      for v_member in
        select user_id from public.couple_members
        where couple_id = v_pet.couple_id and status = 'active'
      loop
        insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
        values (
          v_pet.couple_id,
          v_member.user_id,
          'pet_care',
          v_pet.name || ' đang đói!',
          v_pet.name || ' đang đói, hãy cho bé ăn ngay nhé!',
          'pet_hunger:' || v_pet.id::text || ':c' || v_hunger_cycle::text,
          jsonb_build_object(
            'route', 'pet',
            'pet_id', v_pet.id,
            'pet_name', v_pet.name,
            'care_action', 'feed',
            'tag', 'pet_hunger:' || v_pet.id::text
          )
        )
        on conflict (recipient_id, dedupe_key) do nothing;
        if found then v_created := v_created + 1; end if;
      end loop;
      v_hunger_alert := true;
    elsif v_pet.hunger > 35 and v_hunger_alert then
      v_hunger_alert := false;
      v_hunger_cycle := v_hunger_cycle + 1;
    end if;

    -- HYGIENE <= 25 (reset when > 35)
    if v_pet.hygiene <= 25 and not v_hygiene_alert then
      for v_member in
        select user_id from public.couple_members
        where couple_id = v_pet.couple_id and status = 'active'
      loop
        insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
        values (
          v_pet.couple_id,
          v_member.user_id,
          'pet_care',
          v_pet.name || ' cần tắm rửa!',
          v_pet.name || ' cần được tắm rửa cho thơm tho nhé!',
          'pet_hygiene:' || v_pet.id::text || ':c' || v_hygiene_cycle::text,
          jsonb_build_object(
            'route', 'pet',
            'pet_id', v_pet.id,
            'pet_name', v_pet.name,
            'care_action', 'bathe',
            'tag', 'pet_hygiene:' || v_pet.id::text
          )
        )
        on conflict (recipient_id, dedupe_key) do nothing;
        if found then v_created := v_created + 1; end if;
      end loop;
      v_hygiene_alert := true;
    elsif v_pet.hygiene > 35 and v_hygiene_alert then
      v_hygiene_alert := false;
      v_hygiene_cycle := v_hygiene_cycle + 1;
    end if;

    -- ENERGY <= 20 and not sleeping (reset when > 30 or sleeping)
    if v_pet.energy <= 20 and not v_energy_alert and not v_pet.is_sleeping then
      for v_member in
        select user_id from public.couple_members
        where couple_id = v_pet.couple_id and status = 'active'
      loop
        insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
        values (
          v_pet.couple_id,
          v_member.user_id,
          'pet_care',
          v_pet.name || ' đang buồn ngủ!',
          v_pet.name || ' đang buồn ngủ, hãy đưa bé đi nghỉ ngơi nhé!',
          'pet_energy:' || v_pet.id::text || ':c' || v_energy_cycle::text,
          jsonb_build_object(
            'route', 'pet',
            'pet_id', v_pet.id,
            'pet_name', v_pet.name,
            'care_action', 'sleep',
            'tag', 'pet_energy:' || v_pet.id::text
          )
        )
        on conflict (recipient_id, dedupe_key) do nothing;
        if found then v_created := v_created + 1; end if;
      end loop;
      v_energy_alert := true;
    elsif (v_pet.energy > 30 or v_pet.is_sleeping) and v_energy_alert then
      v_energy_alert := false;
      v_energy_cycle := v_energy_cycle + 1;
    end if;

    update public.pets
    set alert_state = jsonb_build_object(
      'hunger_alerted', v_hunger_alert,
      'hygiene_alerted', v_hygiene_alert,
      'energy_alerted', v_energy_alert,
      'hunger_cycle', v_hunger_cycle,
      'hygiene_cycle', v_hygiene_cycle,
      'energy_cycle', v_energy_cycle
    )
    where id = v_pet.id;
  end loop;

  return jsonb_build_object('ok', true, 'scanned', v_scanned, 'created', v_created, 'server_time', v_now);
end;
$$;

-- Authenticated wrapper kept backward-compatible for foreground callers
create or replace function public.sync_pet_care_alerts(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._assert_active_couple_member(p_couple_id);
  return public._sync_pet_care_alerts_internal(p_couple_id);
end;
$$;

-- ----------------------------------------------------------------------------
-- 9. BACKGROUND FARM & FACTORY READY NOTIFICATION ENGINE
-- ----------------------------------------------------------------------------
create or replace function public._sync_ready_farm_and_factory_alerts_internal(p_couple_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock_key bigint := hashtextextended('tg:bg_ready_alerts:' || coalesce(p_couple_id::text, 'ALL'), 0);
  v_now timestamptz := now();
  v_rec record;
  v_member record;
  v_pen_id text;
  v_factory_name text;
  v_dedupe text;
  v_crops_created integer := 0;
  v_animals_created integer := 0;
  v_factories_created integer := 0;
begin
  if not pg_try_advisory_xact_lock(v_lock_key) then
    return jsonb_build_object('ok', true, 'skipped', true, 'reason', 'lock_busy', 'server_time', v_now);
  end if;

  -- A. Ripe Crops (only plots still planted and ready right now)
  for v_rec in
    select
      fp.id,
      fp.couple_id,
      fp.plot_index,
      fp.crop_id,
      fp.ready_at,
      coalesce(c.name_vi, fp.crop_id) as crop_name
    from public.farm_plots fp
    left join public.crops c on c.id = fp.crop_id
    where fp.crop_id is not null
      and fp.ready_at is not null
      and fp.ready_at <= v_now
      and (p_couple_id is null or fp.couple_id = p_couple_id)
      and exists (
        select 1 from public.couple_members cm
        where cm.couple_id = fp.couple_id and cm.status = 'active'
      )
    order by fp.ready_at asc
    limit 250
    for update of fp skip locked
  loop
    v_dedupe := 'crop_ready:' || v_rec.id::text || ':' || to_char(v_rec.ready_at at time zone 'UTC', 'YYYYMMDDHH24MISS');
    for v_member in
      select user_id from public.couple_members
      where couple_id = v_rec.couple_id and status = 'active'
    loop
      insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
      values (
        v_rec.couple_id,
        v_member.user_id,
        'crop_ready',
        'Cây trồng đã chín! 🌾',
        v_rec.crop_name || ' ở ô đất số ' || (v_rec.plot_index + 1)::text || ' đã sẵn sàng thu hoạch!',
        v_dedupe,
        jsonb_build_object(
          'route', 'farm_plot',
          'plot_id', v_rec.id,
          'plot_index', v_rec.plot_index,
          'crop_id', v_rec.crop_id,
          'crop_name', v_rec.crop_name,
          'ready_at', v_rec.ready_at,
          'tag', 'crop_ready:' || v_rec.couple_id::text
        )
      )
      on conflict (recipient_id, dedupe_key) do nothing;
      if found then v_crops_created := v_crops_created + 1; end if;
    end loop;
  end loop;

  -- B. Ready Animal Products (only animals with uncollected ready product)
  for v_rec in
    select
      fa.id,
      fa.couple_id,
      fa.species,
      fa.name,
      fa.product_item_id,
      fa.product_ready_at,
      coalesce(it.name_vi, 'nông sản') as product_name
    from public.farm_animals fa
    left join public.items it on it.id = fa.product_item_id
    where fa.product_ready_at is not null
      and fa.product_ready_at <= v_now
      and (p_couple_id is null or fa.couple_id = p_couple_id)
      and exists (
        select 1 from public.couple_members cm
        where cm.couple_id = fa.couple_id and cm.status = 'active'
      )
    order by fa.product_ready_at asc
    limit 250
    for update of fa skip locked
  loop
    v_pen_id := case
      when v_rec.species in ('chicken', 'duck') then 'chicken_coop'
      when v_rec.species = 'cow' then 'cow_pasture'
      when v_rec.species in ('sheep', 'goat') then 'sheep_pasture'
      when v_rec.species = 'pig' then 'pig_pasture'
      else 'chicken_coop'
    end;
    v_dedupe := 'animal_ready:' || v_rec.id::text || ':' || to_char(v_rec.product_ready_at at time zone 'UTC', 'YYYYMMDDHH24MISS');

    for v_member in
      select user_id from public.couple_members
      where couple_id = v_rec.couple_id and status = 'active'
    loop
      insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
      values (
        v_rec.couple_id,
        v_member.user_id,
        'animal_ready',
        'Có nông sản chuồng trại! 🧺',
        v_rec.name || ' đã cho ra ' || v_rec.product_name || ' — vào thu hoạch ngay nhé!',
        v_dedupe,
        jsonb_build_object(
          'route', 'animal_pen',
          'animal_id', v_rec.id,
          'pen_id', v_pen_id,
          'species', v_rec.species,
          'product_item_id', v_rec.product_item_id,
          'ready_at', v_rec.product_ready_at,
          'tag', 'animal_ready:' || v_pen_id
        )
      )
      on conflict (recipient_id, dedupe_key) do nothing;
      if found then v_animals_created := v_animals_created + 1; end if;
    end loop;
  end loop;

  -- C. Completed Factory Jobs (only jobs still queued & past ready_at)
  for v_rec in
    select
      fj.id,
      fj.couple_id,
      fj.factory_id,
      fj.output_item_id,
      fj.output_qty,
      fj.ready_at,
      coalesce(it.name_vi, fj.output_item_id) as output_name
    from public.factory_jobs fj
    left join public.items it on it.id = fj.output_item_id
    where fj.status = 'queued'
      and fj.ready_at <= v_now
      and (p_couple_id is null or fj.couple_id = p_couple_id)
      and exists (
        select 1 from public.couple_members cm
        where cm.couple_id = fj.couple_id and cm.status = 'active'
      )
    order by fj.ready_at asc
    limit 250
    for update of fj skip locked
  loop
    v_factory_name := case v_rec.factory_id
      when 'feed_mill' then 'Máy Xay Cám'
      when 'bakery' then 'Lò Bánh Mì'
      when 'dairy' then 'Xưởng Bơ Sữa'
      when 'jam' then 'Xưởng Mứt & Nước Ép'
      else 'Nhà máy'
    end;
    v_dedupe := 'factory_ready:' || v_rec.id::text || ':' || to_char(v_rec.ready_at at time zone 'UTC', 'YYYYMMDDHH24MISS');

    for v_member in
      select user_id from public.couple_members
      where couple_id = v_rec.couple_id and status = 'active'
    loop
      insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
      values (
        v_rec.couple_id,
        v_member.user_id,
        'factory_ready',
        v_factory_name || ' đã hoàn thành! 🏭',
        'Đã xong ' || v_rec.output_qty::text || ' ' || v_rec.output_name || ' — ghé thu hoạch nhé!',
        v_dedupe,
        jsonb_build_object(
          'route', 'factory',
          'factory_id', v_rec.factory_id,
          'job_id', v_rec.id,
          'output_item_id', v_rec.output_item_id,
          'ready_at', v_rec.ready_at,
          'tag', 'factory_ready:' || v_rec.factory_id
        )
      )
      on conflict (recipient_id, dedupe_key) do nothing;
      if found then v_factories_created := v_factories_created + 1; end if;
    end loop;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'crops_created', v_crops_created,
    'animals_created', v_animals_created,
    'factories_created', v_factories_created,
    'server_time', v_now
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 10. TOP-LEVEL BACKGROUND ORCHESTRATOR (called by pg_cron every minute)
-- ----------------------------------------------------------------------------
create or replace function public.run_background_notification_engine()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_pet_res jsonb;
  v_ready_res jsonb;
  v_due_count integer := 0;
  v_dispatched boolean := false;
begin
  v_pet_res := public._sync_pet_care_alerts_internal(null);
  v_ready_res := public._sync_ready_farm_and_factory_alerts_internal(null);

  select count(*) into v_due_count
  from public.push_deliveries
  where (
    status in ('pending', 'failed')
    and attempts < max_attempts
    and next_attempt_at <= v_now
  ) or (
    status = 'processing'
    and locked_at < v_now - interval '5 minutes'
  );

  if v_due_count > 0 then
    v_dispatched := public._notify_push_dispatcher(null);
  end if;

  return jsonb_build_object(
    'ok', true,
    'pets', v_pet_res,
    'ready', v_ready_res,
    'due_deliveries', v_due_count,
    'dispatcher_triggered', v_dispatched,
    'server_time', v_now
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 11. CONDITIONAL pg_cron SCHEDULES (Safe when pg_cron is not yet installed)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'tg-notification-engine') then
      perform cron.unschedule('tg-notification-engine');
    end if;
    perform cron.schedule(
      'tg-notification-engine',
      '* * * * *',
      $job$select public.run_background_notification_engine();$job$
    );

    if exists (select 1 from cron.job where jobname = 'tg-push-outbox-cleanup') then
      perform cron.unschedule('tg-push-outbox-cleanup');
    end if;
    perform cron.schedule(
      'tg-push-outbox-cleanup',
      '17 3 * * *',
      $job$select public._cleanup_old_push_deliveries(30);$job$
    );
  end if;
exception when others then
  -- Do not fail migration if cron schema permissions differ in a local/test DB
  raise notice 'Skipping pg_cron scheduling: %', sqlerrm;
end $$;

-- ----------------------------------------------------------------------------
-- 12. STRICT EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
revoke all on function public.tg_notifications_guard_update() from public, anon, authenticated;
revoke all on function public.tg_notifications_enrich_metadata() from public, anon, authenticated;
revoke all on function public.tg_after_message_insert() from public, anon, authenticated;
revoke all on function public.tg_enqueue_push_delivery() from public, anon, authenticated;
revoke all on function public._notify_push_dispatcher(uuid) from public, anon, authenticated;
revoke all on function public._claim_push_deliveries(integer, uuid) from public, anon, authenticated;
revoke all on function public._complete_push_delivery(uuid, text, integer, integer, text, integer) from public, anon, authenticated;
revoke all on function public._record_push_subscription_result(uuid, boolean, integer, text) from public, anon, authenticated;
revoke all on function public._cleanup_old_push_deliveries(integer) from public, anon, authenticated;
revoke all on function public._sync_pet_care_alerts_internal(uuid) from public, anon, authenticated;
revoke all on function public._sync_ready_farm_and_factory_alerts_internal(uuid) from public, anon, authenticated;
revoke all on function public.run_background_notification_engine() from public, anon, authenticated;
revoke all on function public.sync_pet_care_alerts(uuid) from public, anon, authenticated;

-- Only foreground wrapper is executable by authenticated users
grant execute on function public.sync_pet_care_alerts(uuid) to authenticated;

-- Server-only helpers granted conditionally to service_role
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public._claim_push_deliveries(integer, uuid) to service_role;
    grant execute on function public._complete_push_delivery(uuid, text, integer, integer, text, integer) to service_role;
    grant execute on function public._record_push_subscription_result(uuid, boolean, integer, text) to service_role;
    grant execute on function public._cleanup_old_push_deliveries(integer) to service_role;
    grant execute on function public._sync_pet_care_alerts_internal(uuid) to service_role;
    grant execute on function public._sync_ready_farm_and_factory_alerts_internal(uuid) to service_role;
    grant execute on function public.run_background_notification_engine() to service_role;
    grant execute on function public._notify_push_dispatcher(uuid) to service_role;
  end if;
end $$;
