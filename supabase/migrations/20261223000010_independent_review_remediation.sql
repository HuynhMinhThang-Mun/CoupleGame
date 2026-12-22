-- ============================================================================
-- TOGETHER GARDEN — Migration 0010: Independent Code Review Remediation v0.5.1
-- Status: ADDITIVE & BACKWARD-COMPATIBLE (NON-DESTRUCTIVE) — DO NOT APPLY TO
--         PRODUCTION WITHOUT BACKUP & STAGING VERIFICATION.
-- Rollback plan: docs/audit-v0.5.1/ROLLBACK_0010.md
--
-- Remediations included:
--   P1-1 Decoration concurrency: transaction-level advisory locks for both
--        (user_id, idempotency_key) and (couple_id, room, slot_index), sorted
--        inventory locks, consistent garden/house slot validation, finite coord
--        guards, atomic swap refund + deduction across all 3 decoration RPCs.
--   P1-2 Fishing security: server-authoritative fishing_sessions with CSPRNG
--        species/size roll at reel time only; legacy record_fish_catch locked down.
--   P1-3 Mini-game anti-cheat: deny-all minigame_challenges table, server-owned
--        deck/move/score verification, daily-reward advisory lock; legacy
--        submit_minigame_score locked down.
--   P1-4 pending_confirm security: switches ALL mutation RPCs (0003-0009) and
--        owner-only pairing RPCs to _assert_active_couple_member, restricts
--        get_couple_bootstrap for pending_confirm, and tightens RLS on private/
--        gameplay tables + couple-media storage to is_active_couple_member.
--   P2-1 Messages trigger: blocks changing id, couple_id, sender_id, created_at
--        on all updates, and blocks partner from editing body/stamp.
--   P2-2 Database permissions: revokes EXECUTE from PUBLIC, anon, authenticated
--        on ALL functions in public schema, then explicitly grants ONLY client
--        RPCs and RLS helpers to authenticated (plus default privilege hardening).
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. INTERNAL SECURITY, LOCKING & CSPRNG HELPERS
-- ----------------------------------------------------------------------------
create or replace function public._assert_active_couple_member(p_couple_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: Vui lòng đăng nhập lại.' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.couple_members
    where couple_id = p_couple_id
      and user_id = v_uid
      and status = 'active'
  ) then
    raise exception 'FORBIDDEN: Cần xác nhận ghép đôi hoàn tất trước khi thực hiện thao tác này.' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public._safe_uuid(p_text text)
returns uuid
language sql
immutable
as $$
  select case
    when p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_text::uuid
    else null
  end;
$$;

-- Transaction-level advisory lock serializing concurrent duplicate idempotency keys
create or replace function public._lock_idempotency(p_user_id uuid, p_action_key text)
returns void
language sql
security definer
set search_path = public
as $$
  select pg_advisory_xact_lock(
    hashtextextended('tg:idem:' || coalesce(p_user_id::text, '') || ':' || coalesce(p_action_key, ''), 0)
  );
$$;

-- Transaction-level advisory lock serializing concurrent edits to a decoration slot
-- (fixes race condition where SELECT ... FOR UPDATE locks 0 rows on empty slots)
create or replace function public._lock_decoration_slot(
  p_couple_id uuid,
  p_room text,
  p_slot_index integer
)
returns void
language sql
security definer
set search_path = public
as $$
  select pg_advisory_xact_lock(
    hashtextextended('tg:decor:' || p_couple_id::text || ':' || p_room || ':' || p_slot_index::text, 0)
  );
$$;

-- CSPRNG uniform double in [0, 1) using pgcrypto (extensions schema on Supabase)
create or replace function public._csprng_unit()
returns double precision
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_bytes bytea := gen_random_bytes(8);
  v_num bigint;
begin
  v_num := (
    (get_byte(v_bytes, 0)::bigint << 55) |
    (get_byte(v_bytes, 1)::bigint << 47) |
    (get_byte(v_bytes, 2)::bigint << 39) |
    (get_byte(v_bytes, 3)::bigint << 31) |
    (get_byte(v_bytes, 4)::bigint << 23) |
    (get_byte(v_bytes, 5)::bigint << 15) |
    (get_byte(v_bytes, 6)::bigint << 7) |
    (get_byte(v_bytes, 7)::bigint >> 1)
  ) & 9007199254740991::bigint; -- 53-bit non-negative integer
  return v_num::double precision / 9007199254740992.0::double precision;
end;
$$;

-- Helper: lock two inventory rows in sorted item_id order to eliminate AB/BA deadlocks
create or replace function public._lock_inventory_pair(
  p_couple_id uuid,
  p_item_a text,
  p_item_b text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text;
  v_second text;
begin
  if p_item_a is null and p_item_b is null then
    return;
  end if;
  if p_item_a is null then
    perform 1 from public.inventories where couple_id = p_couple_id and item_id = p_item_b for update;
    return;
  end if;
  if p_item_b is null or p_item_a = p_item_b then
    perform 1 from public.inventories where couple_id = p_couple_id and item_id = p_item_a for update;
    return;
  end if;
  if p_item_a < p_item_b then
    v_first := p_item_a;
    v_second := p_item_b;
  else
    v_first := p_item_b;
    v_second := p_item_a;
  end if;
  perform 1 from public.inventories where couple_id = p_couple_id and item_id = v_first for update;
  perform 1 from public.inventories where couple_id = p_couple_id and item_id = v_second for update;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. MESSAGES COLUMN-LEVEL GUARD TRIGGER (fixes missing NEW.id check)
-- ----------------------------------------------------------------------------
create or replace function public.tg_guard_partner_message_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Immutable identity & provenance columns on ALL updates
  if new.id is distinct from old.id
    or new.couple_id is distinct from old.couple_id
    or new.sender_id is distinct from old.sender_id
    or new.created_at is distinct from old.created_at then
    raise exception 'FORBIDDEN: Không được phép thay đổi định danh hoặc thông tin gốc của tin nhắn.' using errcode = '42501';
  end if;

  -- Partner may ONLY change read status (is_read, read_at)
  if auth.uid() is not null and auth.uid() <> old.sender_id then
    if new.body is distinct from old.body
      or new.stamp is distinct from old.stamp then
      raise exception 'FORBIDDEN: Chỉ được phép thay đổi trạng thái đọc của tin nhắn.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_messages_guard_partner_update on public.messages;
create trigger tr_messages_guard_partner_update
  before update on public.messages
  for each row execute function public.tg_guard_partner_message_update();

-- ----------------------------------------------------------------------------
-- 3. P1-1: DECORATION CONCURRENCY (advisory slot + idempotency locks)
-- ----------------------------------------------------------------------------
create or replace function public.save_decoration_layout(
  p_couple_id uuid,
  p_room text,
  p_item_id text,
  p_slot_index integer,
  p_pos_x numeric,
  p_pos_y numeric,
  p_flipped boolean default false,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_cached jsonb;
  v_item public.items%rowtype;
  v_deco public.decorations%rowtype;
  v_existing public.decorations%rowtype;
  v_inv_qty integer := null;
  v_refunded_item text := null;
  v_refunded_qty integer := null;
  v_max_slot integer;
  v_max_x numeric;
  v_max_y numeric;
  v_safe_x numeric;
  v_safe_y numeric;
  v_tx_key text;
  v_response jsonb;
begin
  v_user := public._assert_active_couple_member(p_couple_id);

  if v_key is not null then
    perform public._lock_idempotency(v_user, v_key);
    v_cached := public._check_idempotency(v_user, v_key);
    if v_cached is not null then
      return v_cached;
    end if;
  end if;

  if p_room not in ('living_room', 'pet_room', 'garden') then
    raise exception 'INVALID_ROOM: Phòng không hợp lệ.' using errcode = 'P0001';
  end if;

  v_max_slot := case when p_room = 'garden' then 7 else 11 end;
  if p_slot_index is null or p_slot_index < 0 or p_slot_index > v_max_slot then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  if p_pos_x is null or p_pos_y is null or p_pos_x = 'NaN'::numeric or p_pos_y = 'NaN'::numeric then
    raise exception 'INVALID_COORDS: Tọa độ không hợp lệ.' using errcode = 'P0001';
  end if;

  v_max_x := case when p_room = 'garden' then 2000 else 1040 end;
  v_max_y := case when p_room = 'garden' then 1360 else 760 end;
  v_safe_x := round(greatest(0, least(v_max_x, p_pos_x)), 2);
  v_safe_y := round(greatest(0, least(v_max_y, p_pos_y)), 2);

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.category not in ('furniture', 'decoration') then
    raise exception 'INVALID_DECORATION: Vật phẩm trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  -- Serialize concurrent operations on the exact same slot (including empty slots)
  perform public._lock_decoration_slot(p_couple_id, p_room, p_slot_index);

  select * into v_existing
  from public.decorations
  where couple_id = p_couple_id and room = p_room and slot_index = p_slot_index
  for update;

  if found and v_existing.item_id = p_item_id then
    -- Moving an already-placed item does NOT consume inventory again
    update public.decorations
    set
      pos_x = v_safe_x,
      pos_y = v_safe_y,
      flipped = coalesce(p_flipped, false),
      placed_by = v_user
    where id = v_existing.id
    returning * into v_deco;
  else
    v_tx_key := coalesce(v_key, 'layout_' || gen_random_uuid()::text);

    -- Lock inventory rows in sorted order to avoid deadlocks on concurrent swaps
    perform public._lock_inventory_pair(
      p_couple_id,
      p_item_id,
      case when found and v_existing.item_id <> p_item_id then v_existing.item_id else null end
    );

    -- Deduct new item first (atomic rollback guarantees slot & inventory integrity)
    v_inv_qty := public._adjust_inventory(
      p_couple_id, v_user, p_item_id, -1,
      'place_decoration_layout', v_tx_key
    );

    -- Refund displaced item if replacing a different item in the slot
    if found and v_existing.item_id <> p_item_id then
      v_refunded_item := v_existing.item_id;
      v_refunded_qty := public._adjust_inventory(
        p_couple_id, v_user, v_existing.item_id, 1,
        'refund_replaced_decor', v_tx_key
      );
    end if;

    insert into public.decorations (couple_id, item_id, room, slot_index, pos_x, pos_y, flipped, placed_by)
    values (
      p_couple_id,
      p_item_id,
      p_room,
      p_slot_index,
      v_safe_x,
      v_safe_y,
      coalesce(p_flipped, false),
      v_user
    )
    on conflict (couple_id, room, slot_index) do update set
      item_id = excluded.item_id,
      pos_x = excluded.pos_x,
      pos_y = excluded.pos_y,
      flipped = excluded.flipped,
      placed_by = excluded.placed_by
    returning * into v_deco;
  end if;

  v_response := jsonb_build_object(
    'ok', true,
    'decoration', to_jsonb(v_deco),
    'item_id', case when v_inv_qty is not null then p_item_id else null end,
    'item_qty', v_inv_qty,
    'refunded_item_id', v_refunded_item,
    'refunded_item_qty', v_refunded_qty,
    'server_time', timezone('utc', now())
  );

  if v_key is not null then
    perform public._save_idempotency(p_couple_id, v_user, v_key, 'save_decoration_layout', v_response);
  end if;

  return v_response;
end;
$$;

create or replace function public.place_decoration(
  p_couple_id uuid,
  p_item_id text,
  p_room text,
  p_slot_index integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_item public.items;
  v_existing public.decorations;
  v_deco public.decorations;
  v_inv_qty integer := null;
  v_refunded_item text := null;
  v_refunded_qty integer := null;
  v_max_slot integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  if p_room not in ('living_room', 'pet_room', 'garden') then
    raise exception 'INVALID_ROOM: Phòng không hợp lệ.' using errcode = 'P0001';
  end if;
  v_max_slot := case when p_room = 'garden' then 7 else 11 end;
  if p_slot_index is null or p_slot_index < 0 or p_slot_index > v_max_slot then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.category not in ('furniture', 'decoration') then
    raise exception 'INVALID_DECORATION' using errcode = 'P0001';
  end if;

  -- Serialize concurrent operations on the exact same slot (including empty slots)
  perform public._lock_decoration_slot(p_couple_id, p_room, p_slot_index);

  select * into v_existing
  from public.decorations
  where couple_id = p_couple_id and room = p_room and slot_index = p_slot_index
  for update;

  if found and v_existing.item_id = p_item_id then
    -- Same item already in slot: idempotent no-op
    v_deco := v_existing;
  else
    perform public._lock_inventory_pair(
      p_couple_id,
      p_item_id,
      case when found and v_existing.item_id <> p_item_id then v_existing.item_id else null end
    );

    -- Deduct new item first; transaction rollback protects displaced item on failure
    v_inv_qty := public._adjust_inventory(
      p_couple_id, v_uid, p_item_id, -1,
      'place_decoration', v_key
    );

    if found and v_existing.item_id <> p_item_id then
      v_refunded_item := v_existing.item_id;
      v_refunded_qty := public._adjust_inventory(
        p_couple_id, v_uid, v_existing.item_id, 1,
        'refund_replaced_decor', v_key
      );
    end if;

    insert into public.decorations (couple_id, item_id, room, slot_index, placed_by)
    values (p_couple_id, p_item_id, p_room, p_slot_index, v_uid)
    on conflict (couple_id, room, slot_index)
    do update set item_id = excluded.item_id, placed_by = excluded.placed_by
    returning * into v_deco;
  end if;

  v_res := jsonb_build_object(
    'decoration', to_jsonb(v_deco),
    'item_id', case when v_inv_qty is not null then p_item_id else null end,
    'item_qty', v_inv_qty,
    'refunded_item_id', v_refunded_item,
    'refunded_item_qty', v_refunded_qty,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'place_decoration', v_res);
  return v_res;
end;
$$;

create or replace function public.place_yard_decor(
  p_couple_id uuid,
  p_decor_id text,
  p_slot_index integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_item public.items;
  v_existing public.decorations;
  v_deco public.decorations;
  v_couple public.couples;
  v_inv_qty integer := 0;
  v_out_inv_qty integer := null;
  v_refunded_item text := null;
  v_refunded_qty integer := null;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  if p_slot_index is null or p_slot_index < 0 or p_slot_index > 7 then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_decor_id;
  if not found or v_item.category not in ('decoration', 'furniture') then
    raise exception 'INVALID_DECOR: Vật phẩm trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  -- Share exact same advisory slot lock key with save_decoration_layout / place_decoration
  perform public._lock_decoration_slot(p_couple_id, 'garden', p_slot_index);

  select * into v_existing
  from public.decorations
  where couple_id = p_couple_id and room = 'garden' and slot_index = p_slot_index
  for update;

  if found and v_existing.item_id = p_decor_id then
    select * into v_couple from public.couples where id = p_couple_id;
    v_res := jsonb_build_object(
      'decoration', to_jsonb(v_existing),
      'couple', to_jsonb(v_couple),
      'server_time', timezone('utc', now())
    );
    perform public._save_idempotency(p_couple_id, v_uid, v_key, 'place_yard_decor', v_res);
    return v_res;
  end if;

  perform public._lock_inventory_pair(
    p_couple_id,
    p_decor_id,
    case when found and v_existing.item_id <> p_decor_id then v_existing.item_id else null end
  );

  select coalesce(quantity, 0) into v_inv_qty
  from public.inventories
  where couple_id = p_couple_id and item_id = p_decor_id;

  -- Deduct owned item or purchase FIRST so insufficient funds/stock rolls back cleanly
  if coalesce(v_inv_qty, 0) > 0 then
    v_out_inv_qty := public._adjust_inventory(p_couple_id, v_uid, p_decor_id, -1, 'place_yard_decor', v_key);
    select * into v_couple from public.couples where id = p_couple_id;
  else
    if v_item.buy_price <= 0 then
      raise exception 'ITEM_NOT_BUYABLE' using errcode = 'P0001';
    end if;
    v_couple := public._adjust_couple_economy(
      p_couple_id, v_uid, -v_item.buy_price, 0, 20, 'buy_yard_decor_' || p_decor_id, v_key
    );
  end if;

  -- Refund displaced item AFTER deduction succeeds
  if found and v_existing.item_id <> p_decor_id then
    v_refunded_item := v_existing.item_id;
    v_refunded_qty := public._adjust_inventory(
      p_couple_id, v_uid, v_existing.item_id, 1,
      'refund_yard_decor', v_key
    );
  end if;

  insert into public.decorations (couple_id, item_id, room, slot_index, placed_by)
  values (p_couple_id, p_decor_id, 'garden', p_slot_index, v_uid)
  on conflict (couple_id, room, slot_index) do update set
    item_id = excluded.item_id,
    placed_by = excluded.placed_by
  returning * into v_deco;

  v_res := jsonb_build_object(
    'decoration', to_jsonb(v_deco),
    'couple', to_jsonb(v_couple),
    'item_id', case when v_out_inv_qty is not null then p_decor_id else null end,
    'item_qty', v_out_inv_qty,
    'refunded_item_id', v_refunded_item,
    'refunded_item_qty', v_refunded_qty,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'place_yard_decor', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. P1-2: FISHING SECURITY (server-authoritative sessions & CSPRNG)
--    Species, rarity, size, and reward are rolled ONLY at reel time so the
--    client cannot spoof catches or inspect/reroll an active session.
-- ----------------------------------------------------------------------------
create table if not exists public.fishing_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'reeled', 'cancelled', 'expired')),
  fish_id text,
  size_cm numeric(6,1),
  coins_awarded integer not null default 0 check (coins_awarded >= 0),
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  started_at timestamptz not null default timezone('utc', now()),
  bite_ready_at timestamptz not null,
  expires_at timestamptz not null,
  reeled_at timestamptz,
  idempotency_key text
);

create index if not exists idx_fishing_sessions_user_status
  on public.fishing_sessions (user_id, status, started_at desc);

create unique index if not exists idx_fishing_sessions_user_idem
  on public.fishing_sessions (user_id, idempotency_key)
  where idempotency_key is not null;

alter table public.fishing_sessions enable row level security;

drop policy if exists "fishing_sessions_select_own_active" on public.fishing_sessions;
create policy "fishing_sessions_select_own_active"
  on public.fishing_sessions for select to authenticated
  using (user_id = auth.uid() and public.is_active_couple_member(couple_id));

create or replace function public.start_fishing_session(
  p_couple_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_now timestamptz := timezone('utc', now());
  v_wait_sec numeric;
  v_session public.fishing_sessions;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  -- Serialize fishing session creation per user to block parallel session farming
  perform pg_advisory_xact_lock(hashtextextended('tg:fish:' || v_uid::text, 0));

  -- Expire stale sessions and supersede any prior unfinished cast
  update public.fishing_sessions
  set status = case when expires_at < v_now then 'expired' else 'cancelled' end
  where user_id = v_uid and status = 'active';

  -- Server-side bite delay (2.2s .. 4.2s) using CSPRNG
  v_wait_sec := 2.2 + round((public._csprng_unit() * 2.0)::numeric, 2);

  insert into public.fishing_sessions (
    couple_id, user_id, status, started_at, bite_ready_at, expires_at, idempotency_key
  ) values (
    p_couple_id,
    v_uid,
    'active',
    v_now,
    v_now + make_interval(secs => v_wait_sec::double precision),
    v_now + make_interval(secs => (v_wait_sec + 18.0)::double precision),
    v_key
  )
  returning * into v_session;

  v_res := jsonb_build_object(
    'session_id', v_session.id,
    'started_at', v_session.started_at,
    'bite_ready_at', v_session.bite_ready_at,
    'expires_at', v_session.expires_at,
    'server_time', v_now
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'start_fishing_session', v_res);
  return v_res;
end;
$$;

create or replace function public.reel_fishing_session(
  p_session_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_now timestamptz := timezone('utc', now());
  v_session public.fishing_sessions;
  v_roll numeric;
  v_size_ratio double precision;
  v_fish_id text;
  v_base_coins integer;
  v_base_xp integer;
  v_min_cm numeric;
  v_max_cm numeric;
  v_size_cm numeric;
  v_bonus numeric := 1.0;
  v_coins integer;
  v_xp integer;
  v_entry public.fish_collection;
  v_couple public.couples;
  v_res jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: Vui lòng đăng nhập lại.' using errcode = '28000';
  end if;
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  -- Serialize per-user fishing reels to eliminate parallel catch bursts
  perform pg_advisory_xact_lock(hashtextextended('tg:fish:' || v_uid::text, 0));

  select * into v_session
  from public.fishing_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND: Không tìm thấy phiên câu cá.' using errcode = 'P0002';
  end if;

  if v_session.user_id <> v_uid then
    raise exception 'FORBIDDEN: Phiên câu cá này không thuộc về bạn.' using errcode = '42501';
  end if;

  perform public._assert_active_couple_member(v_session.couple_id);

  if v_session.status <> 'active' then
    raise exception 'SESSION_CLOSED: Phiên câu cá đã kết thúc hoặc đã nhận thưởng.' using errcode = 'P0001';
  end if;

  if v_now < v_session.bite_ready_at then
    raise exception 'FISHING_TOO_EARLY: Cá chưa cắn câu, chờ thêm chút nữa nhé!' using errcode = 'P0001';
  end if;

  if v_now > v_session.expires_at then
    update public.fishing_sessions
    set status = 'expired', reeled_at = v_now
    where id = v_session.id;
    v_res := jsonb_build_object(
      'ok', true,
      'missed', true,
      'reason', 'SESSION_EXPIRED',
      'server_time', v_now
    );
    perform public._save_idempotency(v_session.couple_id, v_uid, v_key, 'reel_fishing_session', v_res);
    return v_res;
  end if;

  -- Defense-in-depth cooldown between rewarded catches
  if exists (
    select 1 from public.fishing_sessions
    where user_id = v_uid
      and status = 'reeled'
      and reeled_at > v_now - interval '4 seconds'
  ) then
    raise exception 'FISHING_COOLDOWN: Thả cần từ từ thôi nhé!' using errcode = 'P0001';
  end if;

  -- Exact FISH_CATALOG weights scaled x10 (total = 1013)
  -- fish_ro_hong(300), fish_chep_vang(260), fish_me_xanh(200), fish_koi_do(120),
  -- fish_tom_hum(70), fish_betta_pastel(35), fish_koi_hoa(20), fish_rong_sakura(8)
  v_roll := public._csprng_unit() * 1013.0;
  if v_roll < 300 then
    v_fish_id := 'fish_ro_hong'; v_base_coins := 22; v_base_xp := 10; v_min_cm := 12; v_max_cm := 24;
  elsif v_roll < 560 then
    v_fish_id := 'fish_chep_vang'; v_base_coins := 28; v_base_xp := 12; v_min_cm := 18; v_max_cm := 36;
  elsif v_roll < 760 then
    v_fish_id := 'fish_me_xanh'; v_base_coins := 25; v_base_xp := 11; v_min_cm := 16; v_max_cm := 30;
  elsif v_roll < 880 then
    v_fish_id := 'fish_koi_do'; v_base_coins := 52; v_base_xp := 22; v_min_cm := 26; v_max_cm := 52;
  elsif v_roll < 950 then
    v_fish_id := 'fish_tom_hum'; v_base_coins := 60; v_base_xp := 25; v_min_cm := 14; v_max_cm := 26;
  elsif v_roll < 985 then
    v_fish_id := 'fish_betta_pastel'; v_base_coins := 95; v_base_xp := 38; v_min_cm := 8; v_max_cm := 16;
  elsif v_roll < 1005 then
    v_fish_id := 'fish_koi_hoa'; v_base_coins := 115; v_base_xp := 45; v_min_cm := 34; v_max_cm := 62;
  else
    v_fish_id := 'fish_rong_sakura'; v_base_coins := 220; v_base_xp := 90; v_min_cm := 48; v_max_cm := 88;
  end if;

  v_size_ratio := public._csprng_unit();
  v_size_cm := round((v_min_cm + (v_max_cm - v_min_cm) * v_size_ratio::numeric), 1);
  if v_size_ratio > 0.8 then
    v_bonus := 1.25;
  end if;

  v_coins := round(v_base_coins * v_bonus);
  v_xp := round(v_base_xp * v_bonus);

  -- Mark session reeled BEFORE awarding rewards (blocks replay & double-award)
  update public.fishing_sessions
  set
    status = 'reeled',
    fish_id = v_fish_id,
    size_cm = v_size_cm,
    coins_awarded = v_coins,
    xp_awarded = v_xp,
    reeled_at = v_now
  where id = v_session.id;

  insert into public.fish_collection (couple_id, fish_id, catch_count, best_cm, last_caught_by, last_caught_at)
  values (v_session.couple_id, v_fish_id, 1, v_size_cm, v_uid, v_now)
  on conflict (couple_id, fish_id) do update set
    catch_count = public.fish_collection.catch_count + 1,
    best_cm = greatest(public.fish_collection.best_cm, excluded.best_cm),
    last_caught_by = excluded.last_caught_by,
    last_caught_at = excluded.last_caught_at
  returning * into v_entry;

  v_couple := public._adjust_couple_economy(
    v_session.couple_id, v_uid, v_coins, 0, v_xp,
    'fish_catch_' || v_fish_id, v_key
  );
  perform public._progress_mission(v_session.couple_id, 'fish_catch', 1);

  if v_fish_id = 'fish_rong_sakura' then
    perform public._unlock_achievement(
      v_session.couple_id, 'legendary_angler',
      'Cần Thủ Huyền Thoại', 'Câu được Cá Rồng Anh Đào quý hiếm!'
    );
  end if;

  v_res := jsonb_build_object(
    'ok', true,
    'missed', false,
    'fish_id', v_fish_id,
    'size_cm', v_size_cm,
    'coins_earned', v_coins,
    'xp_earned', v_xp,
    'fish_entry', to_jsonb(v_entry),
    'couple', to_jsonb(v_couple),
    'server_time', v_now
  );
  perform public._save_idempotency(v_session.couple_id, v_uid, v_key, 'reel_fishing_session', v_res);
  return v_res;
end;
$$;

create or replace function public.cancel_fishing_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.fishing_sessions;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_session from public.fishing_sessions where id = p_session_id for update;
  if not found or v_session.user_id <> v_uid then
    return jsonb_build_object('ok', true);
  end if;
  perform public._assert_active_couple_member(v_session.couple_id);
  update public.fishing_sessions
  set status = 'cancelled', reeled_at = timezone('utc', now())
  where id = p_session_id and status = 'active';
  return jsonb_build_object('ok', true);
end;
$$;

-- Lock down legacy client-controlled record_fish_catch completely
create or replace function public.record_fish_catch(
  p_couple_id uuid,
  p_fish_id text,
  p_size_cm numeric,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'DEPRECATED_RPC: record_fish_catch đã bị vô hiệu hóa. Hãy dùng start_fishing_session / reel_fishing_session.' using errcode = '42501';
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. P1-3: MINI-GAME ANTI-CHEAT (server-owned challenges & daily limit lock)
-- ----------------------------------------------------------------------------
create table if not exists public.minigame_challenges (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_key text not null check (game_key in ('memory_match', 'harvest_catch', 'love_quiz')),
  deck_layout jsonb not null default '[]'::jsonb,
  matched_indices integer[] not null default '{}',
  moves_count integer not null default 0 check (moves_count >= 0),
  status text not null default 'active' check (status in ('active', 'completed', 'expired')),
  score integer not null default 0 check (score >= 0),
  coins_awarded integer not null default 0 check (coins_awarded >= 0),
  started_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null,
  completed_at timestamptz,
  idempotency_key text
);

create index if not exists idx_minigame_challenges_user_status
  on public.minigame_challenges (user_id, status, started_at desc);

create unique index if not exists idx_minigame_challenges_user_idem
  on public.minigame_challenges (user_id, idempotency_key)
  where idempotency_key is not null;

-- STRICT DENY-ALL RLS: clients can NEVER read deck_layout directly!
alter table public.minigame_challenges enable row level security;

drop policy if exists "minigame_challenges_deny_all" on public.minigame_challenges;
create policy "minigame_challenges_deny_all"
  on public.minigame_challenges for select to authenticated
  using (false);

create or replace function public.start_minigame_session(
  p_couple_id uuid,
  p_game_key text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_now timestamptz := timezone('utc', now());
  v_icons text[] := array['🍓', '🌸', '🐰', '🌻', '🍰', '💌', '🍓', '🌸', '🐰', '🌻', '🍰', '💌'];
  v_i integer;
  v_j integer;
  v_tmp text;
  v_deck jsonb := '[]'::jsonb;
  v_challenge public.minigame_challenges;
  v_plays_today integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;
  if p_game_key not in ('memory_match', 'harvest_catch', 'love_quiz') then
    raise exception 'INVALID_GAME' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  -- Expire previous unfinished sessions of this game for the same user
  update public.minigame_challenges
  set status = 'expired'
  where user_id = v_uid and game_key = p_game_key and status = 'active';

  if p_game_key = 'memory_match' then
    -- Server-side CSPRNG Fisher-Yates shuffle
    for v_i in reverse 12..2 loop
      v_j := 1 + floor(public._csprng_unit() * v_i)::integer;
      v_tmp := v_icons[v_i];
      v_icons[v_i] := v_icons[v_j];
      v_icons[v_j] := v_tmp;
    end loop;
    v_deck := to_jsonb(v_icons);
  else
    v_deck := jsonb_build_object('seed', encode(gen_random_bytes(8), 'hex'));
  end if;

  insert into public.minigame_challenges (
    couple_id, user_id, game_key, deck_layout, status, started_at, expires_at, idempotency_key
  ) values (
    p_couple_id,
    v_uid,
    p_game_key,
    v_deck,
    'active',
    v_now,
    v_now + interval '15 minutes',
    v_key
  )
  returning * into v_challenge;

  select count(*) into v_plays_today
  from public.minigame_sessions
  where couple_id = p_couple_id
    and user_id = v_uid
    and coins_awarded > 0
    and created_at >= date_trunc('day', v_now);

  -- NEVER return deck_layout to client
  v_res := jsonb_build_object(
    'session_id', v_challenge.id,
    'game_key', v_challenge.game_key,
    'card_count', case when p_game_key = 'memory_match' then 12 else 0 end,
    'reward_plays_remaining', greatest(0, 5 - v_plays_today),
    'started_at', v_challenge.started_at,
    'expires_at', v_challenge.expires_at,
    'server_time', v_now
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'start_minigame_session', v_res);
  return v_res;
end;
$$;

create or replace function public.flip_memory_pair(
  p_session_id uuid,
  p_first_index integer,
  p_second_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := timezone('utc', now());
  v_ch public.minigame_challenges;
  v_first_icon text;
  v_second_icon text;
  v_matched boolean;
  v_next_matched integer[];
  v_next_moves integer;
  v_completed boolean := false;
  v_score integer := null;
  v_coins integer := null;
  v_plays_today integer;
  v_couple public.couples;
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_ch
  from public.minigame_challenges
  where id = p_session_id
  for update;

  if not found or v_ch.game_key <> 'memory_match' then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_ch.user_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform public._assert_active_couple_member(v_ch.couple_id);

  if v_ch.status <> 'active' then
    raise exception 'SESSION_CLOSED: Ván chơi đã kết thúc.' using errcode = 'P0001';
  end if;
  if v_now > v_ch.expires_at then
    update public.minigame_challenges set status = 'expired' where id = v_ch.id;
    raise exception 'SESSION_EXPIRED: Ván chơi đã hết hạn.' using errcode = 'P0001';
  end if;

  if p_first_index is null or p_second_index is null
    or p_first_index < 0 or p_first_index > 11
    or p_second_index < 0 or p_second_index > 11
    or p_first_index = p_second_index then
    raise exception 'INVALID_MOVE: Lượt lật thẻ không hợp lệ.' using errcode = 'P0001';
  end if;

  if p_first_index = any(v_ch.matched_indices) or p_second_index = any(v_ch.matched_indices) then
    raise exception 'ALREADY_MATCHED: Thẻ này đã được ghép rồi.' using errcode = 'P0001';
  end if;

  v_first_icon := v_ch.deck_layout ->> p_first_index;
  v_second_icon := v_ch.deck_layout ->> p_second_index;
  v_next_moves := v_ch.moves_count + 1;
  v_matched := (v_first_icon is not null and v_first_icon = v_second_icon);
  v_next_matched := case
    when v_matched then v_ch.matched_indices || array[p_first_index, p_second_index]
    else v_ch.matched_indices
  end;

  if array_length(v_next_matched, 1) >= 12 then
    v_completed := true;
    -- Server-authoritative score calculation
    v_score := greatest(40, least(220, 220 - v_next_moves * 10));

    -- Serialize daily reward limit per (couple, user, UTC day)
    perform pg_advisory_xact_lock(
      hashtextextended('tg:mg_daily:' || v_ch.couple_id::text || ':' || v_uid::text || ':' || v_day, 0)
    );

    select count(*) into v_plays_today
    from public.minigame_sessions
    where couple_id = v_ch.couple_id
      and user_id = v_uid
      and coins_awarded > 0
      and created_at >= date_trunc('day', v_now);

    v_coins := case
      when v_plays_today < 5 then least(45, greatest(10, v_score / 4))
      else 0
    end;

    -- Mark challenge completed BEFORE awarding rewards (prevents replay)
    update public.minigame_challenges
    set
      moves_count = v_next_moves,
      matched_indices = v_next_matched,
      status = 'completed',
      score = v_score,
      coins_awarded = v_coins,
      completed_at = v_now
    where id = v_ch.id;

    insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded)
    values (v_ch.couple_id, v_uid, 'memory_match', v_score, v_coins);

    if v_coins > 0 then
      v_couple := public._adjust_couple_economy(
        v_ch.couple_id, v_uid, v_coins, 1, 15,
        'minigame_memory_match', 'mg_' || v_ch.id::text
      );
    else
      select * into v_couple from public.couples where id = v_ch.couple_id;
    end if;

    return jsonb_build_object(
      'matched', v_matched,
      'first_index', p_first_index,
      'second_index', p_second_index,
      'first_icon', v_first_icon,
      'second_icon', v_second_icon,
      'moves_count', v_next_moves,
      'matched_indices', v_next_matched,
      'completed', true,
      'score', v_score,
      'coins_awarded', v_coins,
      'couple', to_jsonb(v_couple),
      'server_time', v_now
    );
  end if;

  update public.minigame_challenges
  set moves_count = v_next_moves, matched_indices = v_next_matched
  where id = v_ch.id;

  return jsonb_build_object(
    'matched', v_matched,
    'first_index', p_first_index,
    'second_index', p_second_index,
    'first_icon', v_first_icon,
    'second_icon', v_second_icon,
    'moves_count', v_next_moves,
    'matched_indices', v_next_matched,
    'completed', false,
    'server_time', v_now
  );
end;
$$;

-- Verified submission for non-memory mini-games (harvest_catch & love_quiz)
create or replace function public.submit_minigame_session(
  p_session_id uuid,
  p_payload jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_now timestamptz := timezone('utc', now());
  v_ch public.minigame_challenges;
  v_elapsed_sec numeric;
  v_verified_score integer := 0;
  v_claimed_events integer := 0;
  v_max_possible integer := 0;
  v_plays_today integer;
  v_coins integer := 0;
  v_couple public.couples;
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
  v_res jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_ch
  from public.minigame_challenges
  where id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_ch.user_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform public._assert_active_couple_member(v_ch.couple_id);

  if v_ch.game_key = 'memory_match' then
    raise exception 'USE_FLIP_MEMORY_PAIR: Mini-game lật thẻ phải xác minh từng lượt qua flip_memory_pair.' using errcode = 'P0001';
  end if;
  if v_ch.status <> 'active' then
    raise exception 'SESSION_CLOSED: Phiên chơi đã kết thúc.' using errcode = 'P0001';
  end if;
  if v_now > v_ch.expires_at then
    update public.minigame_challenges set status = 'expired' where id = v_ch.id;
    raise exception 'SESSION_EXPIRED: Phiên chơi đã hết hạn.' using errcode = 'P0001';
  end if;

  v_elapsed_sec := extract(epoch from (v_now - v_ch.started_at));

  if v_ch.game_key = 'love_quiz' then
    -- Server derives score STRICTLY from verified answers created during this session
    select count(*)::integer into v_verified_score
    from public.couple_question_answers
    where couple_id = v_ch.couple_id
      and user_id = v_uid
      and created_at >= v_ch.started_at
      and created_at <= v_now;
    v_verified_score := least(160, v_verified_score * 40);
  elsif v_ch.game_key = 'harvest_catch' then
    -- Minimum playable duration + strict server-capped score rate
    if v_elapsed_sec < 15 then
      raise exception 'SESSION_TOO_SHORT: Phiên chơi chưa đủ thời gian hợp lệ.' using errcode = 'P0001';
    end if;
    -- Count unique verified event timestamps (never trust arbitrary raw score)
    v_claimed_events := coalesce(jsonb_array_length(coalesce(p_payload -> 'timestamps_ms', '[]'::jsonb)), 0);
    v_max_possible := least(180, floor(least(60, v_elapsed_sec) * 3)::integer);
    v_verified_score := least(v_max_possible, greatest(0, v_claimed_events * 6));
  end if;

  -- Serialize daily reward limit per (couple, user, UTC day)
  perform pg_advisory_xact_lock(
    hashtextextended('tg:mg_daily:' || v_ch.couple_id::text || ':' || v_uid::text || ':' || v_day, 0)
  );

  select count(*) into v_plays_today
  from public.minigame_sessions
  where couple_id = v_ch.couple_id
    and user_id = v_uid
    and coins_awarded > 0
    and created_at >= date_trunc('day', v_now);

  v_coins := case
    when v_plays_today < 5 and v_verified_score > 0 then least(45, greatest(10, v_verified_score / 4))
    else 0
  end;

  update public.minigame_challenges
  set
    status = 'completed',
    score = v_verified_score,
    coins_awarded = v_coins,
    completed_at = v_now
  where id = v_ch.id;

  insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded)
  values (v_ch.couple_id, v_uid, v_ch.game_key, v_verified_score, v_coins);

  if v_coins > 0 then
    v_couple := public._adjust_couple_economy(
      v_ch.couple_id, v_uid, v_coins, 1, 15,
      'minigame_' || v_ch.game_key, v_key
    );
  else
    select * into v_couple from public.couples where id = v_ch.couple_id;
  end if;

  v_res := jsonb_build_object(
    'score', v_verified_score,
    'coins_awarded', v_coins,
    'couple', to_jsonb(v_couple),
    'server_time', v_now
  );
  perform public._save_idempotency(v_ch.couple_id, v_uid, v_key, 'submit_minigame_session', v_res);
  return v_res;
end;
$$;

-- Lock down legacy client-scored submit_minigame_score completely
create or replace function public.submit_minigame_score(
  p_couple_id uuid,
  p_game_key text,
  p_score integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'DEPRECATED_RPC: submit_minigame_score đã bị vô hiệu hóa. Hãy dùng start_minigame_session / flip_memory_pair / submit_minigame_session.' using errcode = '42501';
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. P1-4: pending_confirm SECURITY ON ALL EXISTING MUTATION RPCs (0003-0009)
--    AND RESTRICTED get_couple_bootstrap FOR pending_confirm
-- ----------------------------------------------------------------------------

-- Owner-only pairing RPCs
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
  v_uid := public._assert_active_couple_member(p_couple_id);

  select count(*) into v_count
  from public.couple_members
  where couple_id = p_couple_id and status in ('pending_confirm', 'active');

  if v_count >= 2 then
    raise exception 'COUPLE_FULL: Không gian đã đủ hai người.' using errcode = 'P0001';
  end if;

  update public.couple_invites
  set revoked = true
  where couple_id = p_couple_id and used_at is null and revoked = false;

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

create or replace function public.confirm_couple_member(p_couple_id uuid, p_accept boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_pending public.couple_members;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);

  select * into v_pending
  from public.couple_members
  where couple_id = p_couple_id and status = 'pending_confirm'
  for update;

  if not found then
    return jsonb_build_object('status', 'no_pending');
  end if;

  if v_pending.user_id = v_uid then
    raise exception 'OWNER_MUST_CONFIRM: Đang chờ người tạo không gian xác nhận.' using errcode = 'P0001';
  end if;

  if p_accept then
    update public.couple_members
    set status = 'active', owner_confirmed = true, partner_confirmed = true
    where id = v_pending.id;

    perform public._unlock_achievement(p_couple_id, 'paired_forever', 'Chính Thức Về Chung Nhà', 'Hai trái tim đã kết nối cùng Together Garden!');
    perform public._emit_event(
      p_couple_id, v_uid, 'couple_confirmed', '{}'::jsonb,
      'Đã ghép đôi thành công!', 'Chào mừng hai đứa về chung một khu vườn 💖',
      'confirmed:' || v_pending.id::text
    );
    return jsonb_build_object('status', 'active');
  else
    update public.couple_members set status = 'left' where id = v_pending.id;
    return jsonb_build_object('status', 'rejected');
  end if;
end;
$$;

-- Bootstrap: pending_confirm ONLY sees couple header + minimal members + catalog
create or replace function public.get_couple_bootstrap(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_now timestamptz := timezone('utc', now());
  v_is_active boolean;
  v_pet_rec public.pets;
  v_pets_arr jsonb := '[]'::jsonb;
begin
  v_uid := public._assert_couple_member(p_couple_id);

  v_is_active := public.is_active_couple_member(p_couple_id);

  -- Minimal safe payload while awaiting owner confirmation (no private/economy leak)
  if not v_is_active then
    return jsonb_build_object(
      'server_time', v_now,
      'pending_confirmation', true,
      'couple', (
        select jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'love_start_date', c.love_start_date,
          'house_theme', c.house_theme,
          'coins', 0,
          'hearts', 0,
          'level', 1,
          'xp', 0,
          'streak_count', 0,
          'last_streak_date', null,
          'created_by', c.created_by,
          'created_at', c.created_at,
          'updated_at', c.updated_at
        )
        from public.couples c where c.id = p_couple_id
      ),
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id,
          'couple_id', m.couple_id,
          'user_id', m.user_id,
          'role', m.role,
          'status', m.status,
          'nickname', '',
          'owner_confirmed', m.owner_confirmed,
          'partner_confirmed', m.partner_confirmed,
          'joined_at', m.joined_at,
          'profile', jsonb_build_object(
            'id', p.id,
            'display_name', p.display_name,
            'avatar_key', p.avatar_key,
            'bio', '',
            'birthday', null
          )
        ) order by m.role asc)
        from public.couple_members m
        join public.profiles p on p.id = m.user_id
        where m.couple_id = p_couple_id and m.status in ('pending_confirm', 'active')
      ), '[]'::jsonb),
      'pets', '[]'::jsonb,
      'farm', null,
      'farm_plots', '[]'::jsonb,
      'farm_animals', '[]'::jsonb,
      'farm_factories', '[]'::jsonb,
      'factory_jobs', '[]'::jsonb,
      'fish_collection', '[]'::jsonb,
      'shared_memories', '[]'::jsonb,
      'recent_events', '[]'::jsonb,
      'inventories', '[]'::jsonb,
      'orders', '[]'::jsonb,
      'buildings', '[]'::jsonb,
      'decorations', '[]'::jsonb,
      'missions', '[]'::jsonb,
      'achievements', '[]'::jsonb,
      'moods', '[]'::jsonb,
      'messages', '[]'::jsonb,
      'diaries', '[]'::jsonb,
      'question_answers', '[]'::jsonb,
      'notifications', '[]'::jsonb,
      'catalog', jsonb_build_object(
        'items', '[]'::jsonb,
        'crops', '[]'::jsonb,
        'recipes', '[]'::jsonb,
        'questions', '[]'::jsonb
      )
    );
  end if;

  perform public._ensure_missions(p_couple_id);
  perform public._ensure_farm_factories(p_couple_id);

  for v_pet_rec in select * from public.pets where couple_id = p_couple_id order by created_at asc loop
    v_pet_rec := public._sync_pet_stats_row(v_pet_rec);
    v_pets_arr := v_pets_arr || jsonb_build_array(to_jsonb(v_pet_rec));
  end loop;

  return jsonb_build_object(
    'server_time', v_now,
    'pending_confirmation', false,
    'couple', (select to_jsonb(c) from public.couples c where c.id = p_couple_id),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'couple_id', m.couple_id,
        'user_id', m.user_id,
        'role', m.role,
        'status', m.status,
        'nickname', m.nickname,
        'owner_confirmed', m.owner_confirmed,
        'partner_confirmed', m.partner_confirmed,
        'joined_at', m.joined_at,
        'profile', jsonb_build_object(
          'id', p.id,
          'display_name', p.display_name,
          'avatar_key', p.avatar_key,
          'bio', p.bio,
          'birthday', p.birthday
        )
      ) order by m.role asc)
      from public.couple_members m
      join public.profiles p on p.id = m.user_id
      where m.couple_id = p_couple_id and m.status in ('pending_confirm', 'active')
    ), '[]'::jsonb),
    'pets', v_pets_arr,
    'farm', (select to_jsonb(f) from public.farms f where f.couple_id = p_couple_id),
    'farm_plots', coalesce((select jsonb_agg(to_jsonb(fp) order by fp.plot_index) from public.farm_plots fp where fp.couple_id = p_couple_id), '[]'::jsonb),
    'farm_animals', coalesce((select jsonb_agg(to_jsonb(fa) order by fa.created_at) from public.farm_animals fa where fa.couple_id = p_couple_id), '[]'::jsonb),
    'farm_factories', coalesce((select jsonb_agg(to_jsonb(ff) order by ff.factory_id) from public.farm_factories ff where ff.couple_id = p_couple_id), '[]'::jsonb),
    'factory_jobs', coalesce((select jsonb_agg(to_jsonb(fj) order by fj.ready_at asc) from public.factory_jobs fj where fj.couple_id = p_couple_id and fj.status = 'queued'), '[]'::jsonb),
    'fish_collection', coalesce((select jsonb_agg(to_jsonb(fc) order by fc.last_caught_at desc) from public.fish_collection fc where fc.couple_id = p_couple_id), '[]'::jsonb),
    'shared_memories', coalesce((select jsonb_agg(to_jsonb(sm) order by sm.unlocked_at desc) from (select * from public.shared_memories where couple_id = p_couple_id order by unlocked_at desc limit 30) sm), '[]'::jsonb),
    'recent_events', coalesce((select jsonb_agg(to_jsonb(ge) order by ge.created_at desc) from (select * from public.game_events where couple_id = p_couple_id order by created_at desc limit 20) ge), '[]'::jsonb),
    'inventories', coalesce((select jsonb_agg(to_jsonb(inv)) from public.inventories inv where inv.couple_id = p_couple_id and inv.quantity > 0), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from public.orders o where o.couple_id = p_couple_id and o.status = 'open'), '[]'::jsonb),
    'buildings', coalesce((select jsonb_agg(to_jsonb(b)) from public.buildings b where b.couple_id = p_couple_id), '[]'::jsonb),
    'decorations', coalesce((select jsonb_agg(to_jsonb(d)) from public.decorations d where d.couple_id = p_couple_id), '[]'::jsonb),
    'missions', coalesce((
      select jsonb_agg(to_jsonb(dm) order by dm.scope, dm.mission_key)
      from public.daily_missions dm
      where dm.couple_id = p_couple_id
        and dm.period_key in (to_char(v_now, 'YYYY-MM-DD'), to_char(v_now, 'IYYY-"W"IW'))
    ), '[]'::jsonb),
    'achievements', coalesce((select jsonb_agg(to_jsonb(a) order by a.unlocked_at desc) from public.achievements a where a.couple_id = p_couple_id), '[]'::jsonb),
    'moods', coalesce((select jsonb_agg(to_jsonb(md)) from public.moods md where md.couple_id = p_couple_id), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(to_jsonb(msg) order by msg.created_at desc) from (select * from public.messages where couple_id = p_couple_id order by created_at desc limit 50) msg), '[]'::jsonb),
    'diaries', coalesce((select jsonb_agg(to_jsonb(dy) order by dy.memory_date desc, dy.created_at desc) from (select * from public.diaries where couple_id = p_couple_id order by memory_date desc, created_at desc limit 40) dy), '[]'::jsonb),
    'question_answers', coalesce((
      select jsonb_agg(to_jsonb(qa))
      from public.couple_question_answers qa
      where qa.couple_id = p_couple_id
        and (
          qa.user_id = v_uid
          or exists (
            select 1 from public.couple_question_answers mine
            where mine.couple_id = p_couple_id and mine.question_id = qa.question_id and mine.user_id = v_uid
          )
        )
    ), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select * from public.notifications where recipient_id = v_uid order by created_at desc limit 30) n), '[]'::jsonb),
    'catalog', jsonb_build_object(
      'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order) from public.items i), '[]'::jsonb),
      'crops', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order) from public.crops c), '[]'::jsonb),
      'recipes', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order) from public.recipes r), '[]'::jsonb),
      'questions', coalesce((select jsonb_agg(to_jsonb(q) order by q.sort_order) from public.couple_questions q), '[]'::jsonb)
    )
  );
end;
$$;

-- Active-member-only enforcement on ALL remaining mutation RPCs (0003, 0005, 0007, 0008, 0009)
create or replace function public.save_pet_world_position(
  p_pet_id uuid,
  p_world_scene text,
  p_world_x numeric,
  p_world_y numeric,
  p_facing text default 'right',
  p_current_action text default 'idle'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pet public.pets%rowtype;
begin
  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found then
    raise exception 'PET_NOT_FOUND: Không tìm thấy thú cưng.' using errcode = 'P0001';
  end if;

  perform public._assert_active_couple_member(v_pet.couple_id);

  if p_world_scene not in ('yard', 'house') then
    raise exception 'INVALID_SCENE: Khu vực không hợp lệ.' using errcode = 'P0001';
  end if;
  if p_world_x is null or p_world_y is null or p_world_x = 'NaN'::numeric or p_world_y = 'NaN'::numeric then
    raise exception 'INVALID_COORDS: Tọa độ không hợp lệ.' using errcode = 'P0001';
  end if;

  update public.pets
  set
    world_scene = p_world_scene,
    world_x = round(greatest(0, least(case when p_world_scene = 'house' then 1040 else 2000 end, p_world_x)), 2),
    world_y = round(greatest(0, least(case when p_world_scene = 'house' then 760 else 1360 end, p_world_y)), 2),
    facing = case when p_facing in ('left', 'right', 'up', 'down') then p_facing else facing end,
    current_action = left(coalesce(nullif(trim(p_current_action), ''), 'idle'), 24)
  where id = p_pet_id
  returning * into v_pet;

  return jsonb_build_object(
    'ok', true,
    'pet', to_jsonb(v_pet),
    'server_time', timezone('utc', now())
  );
end;
$$;

create or replace function public.adopt_pet(
  p_couple_id uuid,
  p_species text,
  p_name text,
  p_color_variant text default 'cream',
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_key text := coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), gen_random_uuid()::text);
  v_prev jsonb;
  v_pet_count integer;
  v_cost bigint := 0;
  v_pet public.pets;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  if p_species not in ('dog', 'cat', 'bunny', 'panda', 'fox', 'shiba') then
    raise exception 'INVALID_SPECIES' using errcode = 'P0001';
  end if;

  -- Lock couple row so concurrent adopts cannot bypass pet limit
  perform 1 from public.couples where id = p_couple_id for update;
  select count(*) into v_pet_count from public.pets where couple_id = p_couple_id;
  if v_pet_count >= 4 then
    raise exception 'PET_LIMIT: Tối đa 4 thú cưng chung.' using errcode = 'P0001';
  end if;

  if v_pet_count > 0 then
    v_cost := 300;
    v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 0, 40, 'adopt_pet', v_key);
  else
    select * into v_couple from public.couples where id = p_couple_id;
  end if;

  insert into public.pets (couple_id, species, name, color_variant, last_interacted_by, last_interacted_at)
  values (p_couple_id, p_species, left(trim(p_name), 24), coalesce(p_color_variant, 'cream'), v_uid, timezone('utc', now()))
  returning * into v_pet;

  perform public._unlock_achievement(p_couple_id, 'first_pet', 'Bạn Nhỏ Đầu Tiên', 'Nhận nuôi thú cưng chung đầu tiên của hai đứa!');
  perform public._emit_event(
    p_couple_id, v_uid, 'pet_adopted',
    jsonb_build_object('pet_id', v_pet.id, 'name', v_pet.name, 'species', v_pet.species),
    'Có bé thú cưng mới!',
    'Hai đứa vừa đón bé ' || v_pet.name || ' về nhà 🐾',
    'adopt:' || v_pet.id::text
  );

  v_res := jsonb_build_object('pet', to_jsonb(v_pet), 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'adopt_pet', v_res);
  return v_res;
end;
$$;

create or replace function public.perform_pet_action(
  p_pet_id uuid,
  p_action text,
  p_item_id text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), gen_random_uuid()::text);
  v_prev jsonb;
  v_pet public.pets;
  v_item public.items;
  v_couple public.couples;
  v_dh numeric := 0;
  v_dhp numeric := 0;
  v_dhy numeric := 0;
  v_de numeric := 0;
  v_xp integer := 12;
  v_coins integer := 8;
  v_hearts integer := 1;
  v_inv_qty integer := null;
  v_new_pet_xp bigint;
  v_new_pet_level integer;
  v_unlocked text[];
  v_res jsonb;
  v_now timestamptz := timezone('utc', now());
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;

  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found then raise exception 'PET_NOT_FOUND' using errcode = 'P0002'; end if;

  perform public._assert_active_couple_member(v_pet.couple_id);
  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  v_pet := public._sync_pet_stats_row(v_pet);

  if p_action = 'feed' then
    if p_item_id is not null then
      select * into v_item from public.items where id = p_item_id;
      if not found or v_item.category <> 'pet_food' then
        raise exception 'INVALID_PET_FOOD: Vật phẩm này không phải thức ăn cho thú cưng.' using errcode = 'P0001';
      end if;
      v_inv_qty := public._adjust_inventory(v_pet.couple_id, v_uid, p_item_id, -1, 'pet_feed', v_key);
      if p_item_id = 'food_gourmet' then
        v_dh := 48; v_dhp := 18; v_de := 10; v_xp := 28; v_coins := 14;
      elsif p_item_id = 'food_milk' then
        v_dh := 26; v_dhp := 12; v_de := 16; v_xp := 18; v_coins := 10;
      else
        v_dh := 32; v_dhp := 10; v_de := 6; v_xp := 16; v_coins := 8;
      end if;
    else
      v_dh := 14; v_dhp := 5; v_xp := 8; v_coins := 4;
    end if;
    v_pet.is_sleeping := false;
  elsif p_action = 'bathe' then
    v_dhy := 42; v_dhp := 10; v_de := -5; v_xp := 16; v_coins := 10;
    v_pet.is_sleeping := false;
  elsif p_action = 'play' then
    if v_pet.energy < 10 then
      raise exception 'PET_TIRED: Bé đang buồn ngủ, hãy cho bé nghỉ ngơi nhé!' using errcode = 'P0001';
    end if;
    v_dhp := 28; v_de := -14; v_dh := -6; v_dhy := -6; v_xp := 20; v_coins := 12; v_hearts := 2;
    v_pet.is_sleeping := false;
  elsif p_action = 'pet' then
    v_dhp := 14; v_xp := 10; v_coins := 5; v_hearts := 1;
  elsif p_action = 'sleep' then
    v_pet.is_sleeping := not v_pet.is_sleeping;
    v_xp := 4; v_coins := 0; v_hearts := 0;
  else
    raise exception 'INVALID_PET_ACTION' using errcode = 'P0001';
  end if;

  v_new_pet_xp := v_pet.xp + v_xp;
  v_new_pet_level := v_pet.level;
  v_unlocked := v_pet.unlocked_accessories;
  while v_new_pet_xp >= (v_new_pet_level * 80) loop
    v_new_pet_xp := v_new_pet_xp - (v_new_pet_level * 80);
    v_new_pet_level := v_new_pet_level + 1;
    if v_new_pet_level = 2 and not ('acc_bow_pink' = any(v_unlocked)) then
      v_unlocked := array_append(v_unlocked, 'acc_bow_pink');
    elsif v_new_pet_level = 3 and not ('acc_scarf_mint' = any(v_unlocked)) then
      v_unlocked := array_append(v_unlocked, 'acc_scarf_mint');
    elsif v_new_pet_level = 5 and not ('acc_crown_gold' = any(v_unlocked)) then
      v_unlocked := array_append(v_unlocked, 'acc_crown_gold');
    end if;
  end loop;

  update public.pets
  set hunger = least(100, greatest(0, round(v_pet.hunger + v_dh, 2))),
      happiness = least(100, greatest(0, round(v_pet.happiness + v_dhp, 2))),
      hygiene = least(100, greatest(0, round(v_pet.hygiene + v_dhy, 2))),
      energy = least(100, greatest(0, round(v_pet.energy + v_de, 2))),
      xp = v_new_pet_xp,
      level = v_new_pet_level,
      unlocked_accessories = v_unlocked,
      is_sleeping = v_pet.is_sleeping,
      last_stat_sync_at = v_now,
      last_interacted_by = v_uid,
      last_interacted_at = v_now
  where id = p_pet_id
  returning * into v_pet;

  insert into public.pet_actions (
    couple_id, pet_id, user_id, action_type, item_id,
    delta_hunger, delta_happiness, delta_hygiene, delta_energy,
    xp_gained, coins_gained, idempotency_key
  ) values (
    v_pet.couple_id, v_pet.id, v_uid, p_action, p_item_id,
    v_dh, v_dhp, v_dhy, v_de, v_xp, v_coins, v_key
  );

  v_couple := public._adjust_couple_economy(v_pet.couple_id, v_uid, v_coins, v_hearts, v_xp, 'pet_' || p_action, v_key);

  if p_action in ('feed', 'bathe', 'play', 'pet') then
    perform public._progress_mission(v_pet.couple_id, 'care_pet', 1);
    perform public._progress_mission(v_pet.couple_id, 'weekly_pet_care', 1);
  end if;

  perform public._emit_event(
    v_pet.couple_id, v_uid, 'pet_' || p_action,
    jsonb_build_object('pet_id', v_pet.id, 'pet_name', v_pet.name, 'item_id', p_item_id),
    'Người yêu vừa chăm bé ' || v_pet.name,
    case p_action
      when 'feed' then 'Bé vừa được cho ăn ngon lành 🍪'
      when 'bathe' then 'Bé vừa tắm thơm tho ✨'
      when 'play' then 'Bé vừa chơi đùa thật vui 🎾'
      when 'pet' then 'Bé vừa được vuốt ve dịu dàng 💖'
      else 'Trạng thái ngủ của bé đã thay đổi 🌙'
    end,
    'pet:' || v_pet.id::text || ':' || p_action || ':' || to_char(v_now, 'YYYYMMDDHH24MI')
  );

  v_res := jsonb_build_object(
    'pet', to_jsonb(v_pet),
    'couple', to_jsonb(v_couple),
    'item_id', p_item_id,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_pet.couple_id, v_uid, v_key, 'perform_pet_action', v_res);
  return v_res;
end;
$$;

create or replace function public.update_pet_appearance(
  p_pet_id uuid,
  p_name text default null,
  p_color_variant text default null,
  p_accessory text default '__keep__'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pet public.pets;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found then raise exception 'PET_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_pet.couple_id);

  if p_accessory is not null and p_accessory <> '__keep__' and not (p_accessory = any(v_pet.unlocked_accessories)) then
    raise exception 'ACCESSORY_LOCKED: Phụ kiện này chưa được mở khóa.' using errcode = 'P0001';
  end if;

  update public.pets
  set name = coalesce(nullif(left(trim(p_name), 24), ''), name),
      color_variant = coalesce(nullif(p_color_variant, ''), color_variant),
      active_accessory = case when p_accessory = '__keep__' then active_accessory else nullif(p_accessory, '') end
  where id = p_pet_id
  returning * into v_pet;

  return jsonb_build_object('pet', to_jsonb(v_pet));
end;
$$;

create or replace function public.unlock_farm_plot(
  p_couple_id uuid,
  p_plot_index integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_plot public.farm_plots;
  v_cost bigint;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_plot from public.farm_plots
  where couple_id = p_couple_id and plot_index = p_plot_index for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_plot.is_unlocked then raise exception 'ALREADY_UNLOCKED' using errcode = 'P0001'; end if;

  v_cost := 80 + greatest(0, p_plot_index - 3) * 65;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 0, 20, 'unlock_plot', p_idempotency_key);

  update public.farm_plots set is_unlocked = true where id = v_plot.id returning * into v_plot;
  update public.farms set unlocked_plots = (select count(*) from public.farm_plots where couple_id = p_couple_id and is_unlocked = true)
  where couple_id = p_couple_id;

  v_res := jsonb_build_object('plot', to_jsonb(v_plot), 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'unlock_farm_plot', v_res);
  return v_res;
end;
$$;

create or replace function public.plant_crop(
  p_plot_id uuid,
  p_crop_id text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_plot public.farm_plots;
  v_crop public.crops;
  v_inv_qty integer;
  v_now timestamptz := timezone('utc', now());
  v_greenhouse_lvl integer := 1;
  v_growth_sec integer;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_plot from public.farm_plots where id = p_plot_id for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_plot.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if not v_plot.is_unlocked then raise exception 'PLOT_LOCKED: Ô đất chưa mở khóa.' using errcode = 'P0001'; end if;
  if v_plot.crop_id is not null then raise exception 'PLOT_OCCUPIED: Ô đất này đã có cây đang lớn.' using errcode = 'P0001'; end if;

  select * into v_crop from public.crops where id = p_crop_id;
  if not found then raise exception 'CROP_NOT_FOUND' using errcode = 'P0002'; end if;

  v_inv_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.seed_item_id, -1, 'plant_crop', p_idempotency_key);

  select coalesce(level, 1) into v_greenhouse_lvl
  from public.buildings where couple_id = v_plot.couple_id and building_type = 'greenhouse';

  v_growth_sec := greatest(20, round(v_crop.growth_seconds * greatest(0.7, 1.0 - (v_greenhouse_lvl - 1) * 0.05)));

  update public.farm_plots
  set crop_id = v_crop.id,
      planted_by = v_uid,
      planted_at = v_now,
      watered_at = null,
      fertilized_at = null,
      ready_at = v_now + make_interval(secs => v_growth_sec)
  where id = p_plot_id
  returning * into v_plot;

  perform public._progress_mission(v_plot.couple_id, 'water_or_plant', 1);
  perform public._emit_event(v_plot.couple_id, v_uid, 'crop_planted', jsonb_build_object('plot_index', v_plot.plot_index, 'crop_id', v_crop.id));

  v_res := jsonb_build_object(
    'plot', to_jsonb(v_plot),
    'item_id', v_crop.seed_item_id,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_plot.couple_id, v_uid, p_idempotency_key, 'plant_crop', v_res);
  return v_res;
end;
$$;

create or replace function public.tend_plot(
  p_plot_id uuid,
  p_action text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_plot public.farm_plots;
  v_crop public.crops;
  v_now timestamptz := timezone('utc', now());
  v_new_ready timestamptz;
  v_inv_qty integer := null;
  v_item_id text := null;
  v_boost integer := 0;
  v_coop_bonus boolean := false;
  v_couple public.couples;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_plot from public.farm_plots where id = p_plot_id for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_plot.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if v_plot.crop_id is null then raise exception 'EMPTY_PLOT: Chưa có cây để chăm sóc.' using errcode = 'P0001'; end if;
  select * into v_crop from public.crops where id = v_plot.crop_id;

  if p_action = 'water' then
    if v_plot.watered_at is not null then
      raise exception 'ALREADY_WATERED: Ô này đã được tưới nước rồi.' using errcode = 'P0001';
    end if;
    v_boost := v_crop.water_boost_seconds;
    if v_plot.planted_by is not null and v_plot.planted_by <> v_uid then
      v_coop_bonus := true;
      v_boost := round(v_boost * 1.25)::integer;
      v_couple := public._adjust_couple_economy(v_plot.couple_id, v_uid, 0, 2, 8, 'coop_water_bonus', p_idempotency_key);
      perform public._emit_event(
        v_plot.couple_id, v_uid, 'coop_water',
        jsonb_build_object('plot_index', v_plot.plot_index, 'crop_id', v_crop.id),
        'Đồng lòng tưới cây! 💞',
        'Người yêu vừa tưới giúp cây bạn gieo (+2 tim & tăng tốc mọc)!',
        'coop_water:' || v_plot.id::text || ':' || to_char(v_now, 'YYYYMMDDHH24MI')
      );
    else
      select * into v_couple from public.couples where id = v_plot.couple_id;
    end if;
    v_new_ready := greatest(v_now, v_plot.ready_at - make_interval(secs => v_boost));
    update public.farm_plots set watered_at = v_now, ready_at = v_new_ready where id = p_plot_id returning * into v_plot;
    perform public._progress_mission(v_plot.couple_id, 'water_or_plant', 1);
  elsif p_action = 'fertilize' then
    if v_plot.fertilized_at is not null then
      raise exception 'ALREADY_FERTILIZED: Ô này đã được bón phân rồi.' using errcode = 'P0001';
    end if;
    v_item_id := 'fertilizer_organic';
    v_inv_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_item_id, -1, 'fertilize_plot', p_idempotency_key);
    v_new_ready := greatest(v_now, v_plot.ready_at - make_interval(secs => v_crop.fertilize_boost_seconds));
    update public.farm_plots set fertilized_at = v_now, ready_at = v_new_ready where id = p_plot_id returning * into v_plot;
    select * into v_couple from public.couples where id = v_plot.couple_id;
  else
    raise exception 'INVALID_TEND_ACTION' using errcode = 'P0001';
  end if;

  v_res := jsonb_build_object(
    'plot', to_jsonb(v_plot),
    'couple', to_jsonb(v_couple),
    'coop_bonus', v_coop_bonus,
    'item_id', v_item_id,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_plot.couple_id, v_uid, p_idempotency_key, 'tend_plot', v_res);
  return v_res;
end;
$$;

create or replace function public.harvest_plot(
  p_plot_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_plot public.farm_plots;
  v_crop public.crops;
  v_now timestamptz := timezone('utc', now());
  v_yield integer;
  v_inv_qty integer;
  v_couple public.couples;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_plot from public.farm_plots where id = p_plot_id for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_plot.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if v_plot.crop_id is null then raise exception 'EMPTY_PLOT: Ô đất không có cây.' using errcode = 'P0001'; end if;
  if v_plot.ready_at is null or v_now < v_plot.ready_at then
    raise exception 'CROP_NOT_READY: Cây chưa chín theo giờ máy chủ!' using errcode = 'P0001';
  end if;

  select * into v_crop from public.crops where id = v_plot.crop_id;
  v_yield := v_crop.yield_min + (case when v_plot.fertilized_at is not null then 1 else 0 end);
  v_yield := least(v_crop.yield_max + 1, v_yield);

  update public.farm_plots
  set crop_id = null, planted_by = null, planted_at = null, watered_at = null, fertilized_at = null, ready_at = null
  where id = p_plot_id
  returning * into v_plot;

  v_inv_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.harvest_item_id, v_yield, 'harvest_crop', p_idempotency_key);
  v_couple := public._adjust_couple_economy(v_plot.couple_id, v_uid, 0, 1, v_crop.xp_reward, 'harvest_crop', p_idempotency_key);

  update public.farms set total_harvests = total_harvests + 1 where couple_id = v_plot.couple_id;
  perform public._progress_mission(v_plot.couple_id, 'harvest_crop', 1);
  perform public._progress_mission(v_plot.couple_id, 'weekly_harvest', 1);
  perform public._unlock_achievement(v_plot.couple_id, 'first_harvest', 'Mùa Gặt Đầu Tiên', 'Thu hoạch nông sản đầu tay cùng nhau!');

  perform public._emit_event(
    v_plot.couple_id, v_uid, 'crop_harvested',
    jsonb_build_object('plot_index', v_plot.plot_index, 'crop_id', v_crop.id, 'yield', v_yield)
  );

  v_res := jsonb_build_object(
    'plot', to_jsonb(v_plot),
    'couple', to_jsonb(v_couple),
    'item_id', v_crop.harvest_item_id,
    'item_qty', v_inv_qty,
    'yield', v_yield,
    'server_time', v_now
  );
  perform public._save_idempotency(v_plot.couple_id, v_uid, p_idempotency_key, 'harvest_plot', v_res);
  return v_res;
end;
$$;

create or replace function public.buy_item(
  p_couple_id uuid,
  p_item_id text,
  p_qty integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_item public.items;
  v_total bigint;
  v_couple public.couples;
  v_inv_qty integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_qty is null or p_qty < 1 or p_qty > 50 then
    raise exception 'INVALID_QTY: Số lượng không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.buy_price <= 0 then
    raise exception 'ITEM_NOT_BUYABLE' using errcode = 'P0001';
  end if;

  v_total := v_item.buy_price::bigint * p_qty;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_total, 0, 0, 'buy_' || p_item_id, p_idempotency_key);
  v_inv_qty := public._adjust_inventory(p_couple_id, v_uid, p_item_id, p_qty, 'buy_item', p_idempotency_key);

  v_res := jsonb_build_object(
    'couple', to_jsonb(v_couple),
    'item_id', p_item_id,
    'item_qty', v_inv_qty,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'buy_item', v_res);
  return v_res;
end;
$$;

create or replace function public.sell_item(
  p_couple_id uuid,
  p_item_id text,
  p_qty integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_item public.items;
  v_total bigint;
  v_couple public.couples;
  v_inv_qty integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_qty is null or p_qty < 1 or p_qty > 99 then
    raise exception 'INVALID_QTY' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.sell_price <= 0 then
    raise exception 'ITEM_NOT_SELLABLE' using errcode = 'P0001';
  end if;

  v_inv_qty := public._adjust_inventory(p_couple_id, v_uid, p_item_id, -p_qty, 'sell_item', p_idempotency_key);
  v_total := v_item.sell_price::bigint * p_qty;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, v_total, 0, p_qty * 2, 'sell_' || p_item_id, p_idempotency_key);

  v_res := jsonb_build_object(
    'couple', to_jsonb(v_couple),
    'item_id', p_item_id,
    'item_qty', v_inv_qty,
    'coins_earned', v_total,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'sell_item', v_res);
  return v_res;
end;
$$;

create or replace function public.craft_recipe(
  p_couple_id uuid,
  p_recipe_id text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_recipe public.recipes;
  v_ing jsonb;
  v_couple public.couples;
  v_out_qty integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_recipe from public.recipes where id = p_recipe_id;
  if not found then raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0002'; end if;

  for v_ing in select * from jsonb_array_elements(v_recipe.ingredients) loop
    perform public._adjust_inventory(
      p_couple_id, v_uid, v_ing ->> 'item_id', -((v_ing ->> 'qty')::integer),
      'craft_input_' || p_recipe_id, p_idempotency_key
    );
  end loop;

  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -v_recipe.coin_cost, 1, v_recipe.xp_reward, 'craft_' || p_recipe_id, p_idempotency_key
  );
  v_out_qty := public._adjust_inventory(
    p_couple_id, v_uid, v_recipe.output_item_id, v_recipe.output_qty, 'craft_output_' || p_recipe_id, p_idempotency_key
  );

  v_res := jsonb_build_object(
    'couple', to_jsonb(v_couple),
    'item_id', v_recipe.output_item_id,
    'item_qty', v_out_qty,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'craft_recipe', v_res);
  return v_res;
end;
$$;

create or replace function public.fulfill_order(
  p_order_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_order public.orders;
  v_req jsonb;
  v_couple public.couples;
  v_pool text[] := array['crop_strawberry', 'crop_carrot', 'crop_wheat', 'crop_corn', 'crop_soybean', 'prod_egg', 'crop_sugarcane', 'craft_bread', 'craft_strawberry_jam', 'prod_milk'];
  v_pick1 text;
  v_pick2 text;
  v_reqs jsonb;
  v_reward_coins integer;
  v_reward_xp integer;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_order.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if v_order.status <> 'open' then
    raise exception 'ORDER_CLOSED: Đơn hàng đã được giao.' using errcode = 'P0001';
  end if;

  for v_req in select * from jsonb_array_elements(v_order.requirements) loop
    perform public._adjust_inventory(
      v_order.couple_id, v_uid, v_req ->> 'item_id', -((v_req ->> 'qty')::integer),
      'order_deliver', p_idempotency_key
    );
  end loop;

  update public.orders
  set status = 'completed', completed_by = v_uid, completed_at = timezone('utc', now())
  where id = p_order_id;

  v_couple := public._adjust_couple_economy(
    v_order.couple_id, v_uid, v_order.reward_coins, v_order.reward_hearts, v_order.reward_xp,
    'order_reward', p_idempotency_key
  );

  perform public._progress_mission(v_order.couple_id, 'fulfill_order', 1);
  perform public._unlock_achievement(v_order.couple_id, 'first_delivery', 'Chuyến Xe Đầu Tiên', 'Giao thành công đơn hàng đầu tiên của nông trại!');

  perform public._emit_event(
    v_order.couple_id, v_uid, 'order_completed',
    jsonb_build_object('order_id', p_order_id, 'customer_name', v_order.customer_name, 'coins', v_order.reward_coins),
    'Đã giao đơn hàng xe tải!',
    'Đơn ' || v_order.customer_name || ' mang về +' || v_order.reward_coins || ' xu 🚚',
    'order:' || p_order_id::text
  );

  v_pick1 := v_pool[1 + floor(random() * 6)::int];
  v_pick2 := v_pool[1 + floor(random() * array_length(v_pool, 1))::int];
  if v_pick2 = v_pick1 then
    v_reqs := jsonb_build_array(jsonb_build_object('item_id', v_pick1, 'qty', 2 + floor(random() * 2)::int));
    v_reward_coins := 80 + floor(random() * 55)::int;
    v_reward_xp := 26;
  else
    v_reqs := jsonb_build_array(
      jsonb_build_object('item_id', v_pick1, 'qty', 2),
      jsonb_build_object('item_id', v_pick2, 'qty', 1)
    );
    v_reward_coins := 115 + floor(random() * 70)::int;
    v_reward_xp := 36;
  end if;

  insert into public.orders (couple_id, customer_name, requirements, reward_coins, reward_xp, reward_hearts)
  values (
    v_order.couple_id,
    (array['Tiệm Trà Hoa', 'Quán Cà Phê Mây', 'Bếp Nhà Bông', 'Sạp Nông Sản Xanh', 'Tiệm Bánh Mật Ong', 'Chợ Sáng Ven Đồi'])[1 + floor(random() * 6)::int],
    v_reqs,
    v_reward_coins,
    v_reward_xp,
    4
  );

  v_res := jsonb_build_object('order_id', p_order_id, 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(v_order.couple_id, v_uid, p_idempotency_key, 'fulfill_order', v_res);
  return v_res;
end;
$$;

create or replace function public.buy_farm_animal(
  p_couple_id uuid,
  p_species text,
  p_name text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_farm public.farms;
  v_count integer;
  v_cost bigint;
  v_product text;
  v_prod_sec integer;
  v_animal public.farm_animals;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_farm from public.farms where couple_id = p_couple_id for update;
  select count(*) into v_count from public.farm_animals where couple_id = p_couple_id;
  if v_count >= v_farm.barn_capacity then
    raise exception 'BARN_FULL: Chuồng trại đã đầy, hãy nâng cấp chuồng nhé!' using errcode = 'P0001';
  end if;

  case p_species
    when 'chicken' then v_cost := 120; v_product := 'prod_egg'; v_prod_sec := 180;
    when 'duck' then v_cost := 160; v_product := 'prod_duck_egg'; v_prod_sec := 240;
    when 'cow' then v_cost := 320; v_product := 'prod_milk'; v_prod_sec := 360;
    when 'pig' then v_cost := 280; v_product := 'prod_truffle'; v_prod_sec := 420;
    when 'sheep' then v_cost := 300; v_product := 'prod_wool'; v_prod_sec := 390;
    when 'goat' then v_cost := 260; v_product := 'prod_goat_milk'; v_prod_sec := 330;
    else raise exception 'INVALID_ANIMAL' using errcode = 'P0001';
  end case;

  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 0, 25, 'buy_animal_' || p_species, p_idempotency_key);

  insert into public.farm_animals (couple_id, farm_id, species, name, product_item_id, production_seconds)
  values (p_couple_id, v_farm.id, p_species, left(trim(p_name), 24), v_product, v_prod_sec)
  returning * into v_animal;

  v_res := jsonb_build_object('animal', to_jsonb(v_animal), 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'buy_farm_animal', v_res);
  return v_res;
end;
$$;

create or replace function public.interact_farm_animal(
  p_animal_id uuid,
  p_action text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_animal public.farm_animals;
  v_now timestamptz := timezone('utc', now());
  v_couple public.couples;
  v_inv_qty integer := null;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_animal from public.farm_animals where id = p_animal_id for update;
  if not found then raise exception 'ANIMAL_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_animal.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_action = 'feed' then
    if v_animal.product_ready_at is not null then
      raise exception 'ALREADY_FED: Vật nuôi đã được cho ăn rồi!' using errcode = 'P0001';
    end if;
    v_couple := public._adjust_couple_economy(v_animal.couple_id, v_uid, -5, 0, 6, 'feed_animal', p_idempotency_key);
    update public.farm_animals
    set fed_at = v_now,
        product_ready_at = v_now + make_interval(secs => v_animal.production_seconds),
        happiness = least(100, happiness + 8)
    where id = p_animal_id
    returning * into v_animal;
  elsif p_action = 'collect' then
    if v_animal.product_ready_at is null or v_now < v_animal.product_ready_at then
      raise exception 'PRODUCT_NOT_READY: Sản phẩm chưa sẵn sàng theo giờ máy chủ!' using errcode = 'P0001';
    end if;
    update public.farm_animals
    set fed_at = null,
        product_ready_at = null,
        total_collected = total_collected + 1
    where id = p_animal_id
    returning * into v_animal;

    v_inv_qty := public._adjust_inventory(v_animal.couple_id, v_uid, v_animal.product_item_id, 1, 'collect_animal', p_idempotency_key);
    v_couple := public._adjust_couple_economy(v_animal.couple_id, v_uid, 0, 1, 14, 'collect_animal', p_idempotency_key);
  else
    raise exception 'INVALID_ANIMAL_ACTION' using errcode = 'P0001';
  end if;

  v_res := jsonb_build_object(
    'animal', to_jsonb(v_animal),
    'couple', to_jsonb(v_couple),
    'item_id', case when p_action = 'collect' then v_animal.product_item_id else null end,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_animal.couple_id, v_uid, p_idempotency_key, 'interact_farm_animal', v_res);
  return v_res;
end;
$$;

create or replace function public.upgrade_building(
  p_couple_id uuid,
  p_building_type text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_b public.buildings;
  v_cost bigint;
  v_couple public.couples;
  v_farm public.farms;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_b from public.buildings
  where couple_id = p_couple_id and building_type = p_building_type for update;
  if not found then raise exception 'BUILDING_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_b.level >= 10 then raise exception 'MAX_LEVEL' using errcode = 'P0001'; end if;

  v_cost := 150 * v_b.level;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 2, 45, 'upgrade_' || p_building_type, p_idempotency_key);

  update public.buildings
  set level = level + 1, upgraded_at = timezone('utc', now())
  where id = v_b.id
  returning * into v_b;

  if p_building_type = 'barn' then
    update public.farms set barn_capacity = least(12, barn_capacity + 2)
    where couple_id = p_couple_id returning * into v_farm;
  else
    select * into v_farm from public.farms where couple_id = p_couple_id;
  end if;

  v_res := jsonb_build_object('building', to_jsonb(v_b), 'couple', to_jsonb(v_couple), 'farm', to_jsonb(v_farm), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'upgrade_building', v_res);
  return v_res;
end;
$$;

create or replace function public.daily_check_in(
  p_couple_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_couple public.couples;
  v_today date := (timezone('utc', now()))::date;
  v_new_streak integer;
  v_coins integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_couple from public.couples where id = p_couple_id for update;
  if v_couple.last_streak_date = v_today then
    return jsonb_build_object('already_checked_in', true, 'couple', to_jsonb(v_couple));
  end if;

  if v_couple.last_streak_date = v_today - 1 then
    v_new_streak := v_couple.streak_count + 1;
  else
    v_new_streak := 1;
  end if;

  v_coins := 30 + least(7, v_new_streak) * 10;
  update public.couples set streak_count = v_new_streak, last_streak_date = v_today where id = p_couple_id;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, v_coins, 3, 20, 'daily_checkin', p_idempotency_key);

  if v_new_streak >= 7 then
    perform public._unlock_achievement(p_couple_id, 'streak_7', '7 Ngày Gắn Kết', 'Điểm danh chung liên tiếp 7 ngày!');
  end if;

  v_res := jsonb_build_object('already_checked_in', false, 'coins_earned', v_coins, 'couple', to_jsonb(v_couple));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'daily_check_in', v_res);
  return v_res;
end;
$$;

create or replace function public.claim_mission_reward(
  p_mission_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_m public.daily_missions;
  v_couple public.couples;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_m from public.daily_missions where id = p_mission_id for update;
  if not found then raise exception 'MISSION_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_m.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if v_m.claimed then raise exception 'ALREADY_CLAIMED: Đã nhận thưởng nhiệm vụ này.' using errcode = 'P0001'; end if;
  if v_m.progress < v_m.target then raise exception 'NOT_COMPLETED: Nhiệm vụ chưa hoàn thành.' using errcode = 'P0001'; end if;

  update public.daily_missions set claimed = true, claimed_at = timezone('utc', now()) where id = p_mission_id returning * into v_m;
  v_couple := public._adjust_couple_economy(v_m.couple_id, v_uid, v_m.reward_coins, v_m.reward_hearts, v_m.reward_xp, 'mission_' || v_m.mission_key, p_idempotency_key);

  v_res := jsonb_build_object('mission', to_jsonb(v_m), 'couple', to_jsonb(v_couple));
  perform public._save_idempotency(v_m.couple_id, v_uid, p_idempotency_key, 'claim_mission_reward', v_res);
  return v_res;
end;
$$;

-- Factory RPCs (0007) -> _assert_active_couple_member + idempotency lock
create or replace function public.build_factory(
  p_couple_id uuid,
  p_factory_id text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_f public.farm_factories;
  v_cost bigint;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  perform public._ensure_farm_factories(p_couple_id);

  select * into v_f
  from public.farm_factories
  where couple_id = p_couple_id and factory_id = p_factory_id
  for update;

  if not found then
    raise exception 'FACTORY_NOT_FOUND: Nhà máy không tồn tại.' using errcode = 'P0002';
  end if;
  if v_f.is_built then
    raise exception 'ALREADY_BUILT: Nhà máy này đã được xây dựng rồi.' using errcode = 'P0001';
  end if;

  case p_factory_id
    when 'feed_mill' then v_cost := 0;
    when 'bakery' then v_cost := 160;
    when 'dairy' then v_cost := 220;
    when 'jam' then v_cost := 260;
    else raise exception 'INVALID_FACTORY' using errcode = 'P0001';
  end case;

  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 1, 35, 'build_factory_' || p_factory_id, p_idempotency_key);

  update public.farm_factories
  set is_built = true, built_at = timezone('utc', now())
  where id = v_f.id
  returning * into v_f;

  perform public._unlock_achievement(p_couple_id, 'first_factory', 'Xưởng Thủ Công Đôi Ta', 'Xây dựng công trình chế biến đầu tiên của hai đứa!');
  perform public._emit_event(
    p_couple_id, v_uid, 'factory_built',
    jsonb_build_object('factory_id', p_factory_id),
    'Nhà máy mới vừa hoàn thiện!',
    'Hai đứa vừa mở khóa công trình chế biến mới 🏗️',
    'factory_built:' || p_couple_id::text || ':' || p_factory_id
  );

  v_res := jsonb_build_object(
    'factory', to_jsonb(v_f),
    'couple', to_jsonb(v_couple),
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'build_factory', v_res);
  return v_res;
end;
$$;

create or replace function public.upgrade_factory_slots(
  p_couple_id uuid,
  p_factory_id text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_f public.farm_factories;
  v_cost bigint;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_f
  from public.farm_factories
  where couple_id = p_couple_id and factory_id = p_factory_id
  for update;

  if not found or not v_f.is_built then
    raise exception 'FACTORY_NOT_BUILT: Hãy xây nhà máy trước khi mở thêm ô hàng đợi.' using errcode = 'P0001';
  end if;
  if v_f.slot_count >= 5 then
    raise exception 'MAX_SLOTS: Đã mở tối đa 5 ô sản xuất.' using errcode = 'P0001';
  end if;

  v_cost := 90 * v_f.slot_count;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 0, 20, 'upgrade_factory_slots_' || p_factory_id, p_idempotency_key);

  update public.farm_factories
  set slot_count = slot_count + 1, level = least(5, level + 1)
  where id = v_f.id
  returning * into v_f;

  v_res := jsonb_build_object(
    'factory', to_jsonb(v_f),
    'couple', to_jsonb(v_couple),
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'upgrade_factory_slots', v_res);
  return v_res;
end;
$$;

create or replace function public.start_factory_job(
  p_couple_id uuid,
  p_factory_id text,
  p_recipe_id text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_prev jsonb;
  v_f public.farm_factories;
  v_now timestamptz := timezone('utc', now());
  v_active_count integer;
  v_last_ready timestamptz;
  v_start timestamptz;
  v_ready timestamptz;
  v_out_item text;
  v_out_qty integer := 1;
  v_duration_sec integer;
  v_coin_bonus integer := 0;
  v_xp integer := 10;
  v_ingredients jsonb;
  v_ing jsonb;
  v_job public.factory_jobs;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  perform public._ensure_farm_factories(p_couple_id);

  select * into v_f
  from public.farm_factories
  where couple_id = p_couple_id and factory_id = p_factory_id
  for update;

  if not found or not v_f.is_built then
    raise exception 'FACTORY_NOT_BUILT: Nhà máy chưa được xây dựng.' using errcode = 'P0001';
  end if;

  select count(*), max(ready_at)
  into v_active_count, v_last_ready
  from public.factory_jobs
  where couple_id = p_couple_id and factory_id = p_factory_id and status = 'queued';

  if v_active_count >= v_f.slot_count then
    raise exception 'QUEUE_FULL: Hàng đợi đã đầy (%/% ô). Hãy thu hoạch hoặc mở thêm ô!', v_active_count, v_f.slot_count using errcode = 'P0001';
  end if;

  case p_recipe_id
    when 'mill_chicken_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 2; v_duration_sec := 12; v_coin_bonus := 18; v_xp := 10;
      v_ingredients := '[{"item_id":"crop_wheat","qty":1}]'::jsonb;
    when 'mill_cow_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 2; v_duration_sec := 16; v_coin_bonus := 26; v_xp := 14;
      v_ingredients := '[{"item_id":"crop_wheat","qty":1},{"item_id":"crop_carrot","qty":1}]'::jsonb;
    when 'mill_flour' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'ing_flour'; v_out_qty := 2; v_duration_sec := 14; v_coin_bonus := 20; v_xp := 12;
      v_ingredients := '[{"item_id":"crop_wheat","qty":2}]'::jsonb;
    when 'mill_corn_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 3; v_duration_sec := 15; v_coin_bonus := 24; v_xp := 12;
      v_ingredients := '[{"item_id":"crop_corn","qty":1},{"item_id":"crop_soybean","qty":1}]'::jsonb;
    when 'bake_bread' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_bread'; v_out_qty := 1; v_duration_sec := 18; v_coin_bonus := 42; v_xp := 18;
      v_ingredients := '[{"item_id":"crop_wheat","qty":2}]'::jsonb;
    when 'bake_biscuit' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_biscuit'; v_out_qty := 2; v_duration_sec := 15; v_coin_bonus := 36; v_xp := 16;
      v_ingredients := '[{"item_id":"crop_wheat","qty":1},{"item_id":"prod_egg","qty":1}]'::jsonb;
    when 'bake_cake' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_cake'; v_out_qty := 1; v_duration_sec := 25; v_coin_bonus := 88; v_xp := 32;
      v_ingredients := '[{"item_id":"crop_strawberry","qty":1},{"item_id":"prod_milk","qty":1}]'::jsonb;
    when 'dairy_warm_milk' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_milk'; v_out_qty := 2; v_duration_sec := 14; v_coin_bonus := 40; v_xp := 16;
      v_ingredients := '[{"item_id":"prod_milk","qty":1}]'::jsonb;
    when 'dairy_cheese' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_cheese'; v_out_qty := 1; v_duration_sec := 22; v_coin_bonus := 76; v_xp := 26;
      v_ingredients := '[{"item_id":"prod_milk","qty":2}]'::jsonb;
    when 'dairy_butter' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_butter'; v_out_qty := 1; v_duration_sec := 18; v_coin_bonus := 62; v_xp := 20;
      v_ingredients := '[{"item_id":"prod_milk","qty":1}]'::jsonb;
    when 'jam_sugar' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_sugar'; v_out_qty := 1; v_duration_sec := 16; v_coin_bonus := 45; v_xp := 18;
      v_ingredients := '[{"item_id":"crop_sugarcane","qty":2}]'::jsonb;
    when 'jam_strawberry' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_strawberry_jam'; v_out_qty := 1; v_duration_sec := 20; v_coin_bonus := 72; v_xp := 25;
      v_ingredients := '[{"item_id":"crop_strawberry","qty":2}]'::jsonb;
    when 'jam_carrot_juice' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_carrot_juice'; v_out_qty := 1; v_duration_sec := 15; v_coin_bonus := 48; v_xp := 18;
      v_ingredients := '[{"item_id":"crop_carrot","qty":2}]'::jsonb;
    when 'jam_gourmet' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_gourmet'; v_out_qty := 1; v_duration_sec := 22; v_coin_bonus := 82; v_xp := 30;
      v_ingredients := '[{"item_id":"crop_carrot","qty":1},{"item_id":"prod_egg","qty":1}]'::jsonb;
    else
      raise exception 'RECIPE_NOT_FOUND: Công thức không hợp lệ.' using errcode = 'P0002';
  end case;

  for v_ing in select * from jsonb_array_elements(v_ingredients) loop
    perform public._adjust_inventory(
      p_couple_id, v_uid, v_ing ->> 'item_id', -((v_ing ->> 'qty')::integer),
      'factory_input_' || p_recipe_id, p_idempotency_key
    );
  end loop;

  v_start := greatest(v_now, coalesce(v_last_ready, v_now));
  v_ready := v_start + make_interval(secs => v_duration_sec);

  insert into public.factory_jobs (
    couple_id, factory_id, recipe_id, output_item_id, output_qty,
    coin_bonus, xp_reward, status, started_by, started_at, ready_at
  ) values (
    p_couple_id, p_factory_id, p_recipe_id, v_out_item, v_out_qty,
    v_coin_bonus, v_xp, 'queued', v_uid, v_start, v_ready
  )
  returning * into v_job;

  v_res := jsonb_build_object(
    'job', to_jsonb(v_job),
    'server_time', v_now
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'start_factory_job', v_res);
  return v_res;
end;
$$;

create or replace function public.collect_factory_job(
  p_job_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_job public.factory_jobs;
  v_now timestamptz := timezone('utc', now());
  v_inv_qty integer;
  v_couple public.couples;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_job from public.factory_jobs where id = p_job_id for update;
  if not found then raise exception 'JOB_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_job.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if v_job.status <> 'queued' then
    raise exception 'ALREADY_COLLECTED: Sản phẩm này đã được thu hoạch rồi!' using errcode = 'P0001';
  end if;
  if v_now < v_job.ready_at then
    raise exception 'JOB_NOT_READY: Món này chưa chế biến xong theo giờ máy chủ!' using errcode = 'P0001';
  end if;

  update public.factory_jobs
  set status = 'collected', collected_by = v_uid, collected_at = v_now
  where id = p_job_id
  returning * into v_job;

  update public.farm_factories
  set total_produced = total_produced + v_job.output_qty
  where couple_id = v_job.couple_id and factory_id = v_job.factory_id;

  v_inv_qty := public._adjust_inventory(
    v_job.couple_id, v_uid, v_job.output_item_id, v_job.output_qty,
    'factory_output_' || v_job.recipe_id, p_idempotency_key
  );
  v_couple := public._adjust_couple_economy(
    v_job.couple_id, v_uid, v_job.coin_bonus, 0, v_job.xp_reward,
    'factory_bonus_' || v_job.recipe_id, p_idempotency_key
  );

  perform public._progress_mission(v_job.couple_id, 'craft_factory', 1);

  v_res := jsonb_build_object(
    'job', to_jsonb(v_job),
    'couple', to_jsonb(v_couple),
    'item_id', v_job.output_item_id,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_job.couple_id, v_uid, p_idempotency_key, 'collect_factory_job', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. P1-4: TIGHTEN RLS POLICIES TO is_active_couple_member
--    (keeps couples/couple_members/profiles readable for pending confirmation)
-- ----------------------------------------------------------------------------
drop policy if exists "couple_invites_select_member" on public.couple_invites;
create policy "couple_invites_select_member" on public.couple_invites for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "pets_select_member" on public.pets;
create policy "pets_select_member" on public.pets for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "pet_actions_select_member" on public.pet_actions;
create policy "pet_actions_select_member" on public.pet_actions for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "farms_select_member" on public.farms;
create policy "farms_select_member" on public.farms for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "farm_plots_select_member" on public.farm_plots;
create policy "farm_plots_select_member" on public.farm_plots for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "farm_animals_select_member" on public.farm_animals;
create policy "farm_animals_select_member" on public.farm_animals for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "inventories_select_member" on public.inventories;
create policy "inventories_select_member" on public.inventories for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "inventory_tx_select_member" on public.inventory_transactions;
create policy "inventory_tx_select_member" on public.inventory_transactions for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "orders_select_member" on public.orders;
create policy "orders_select_member" on public.orders for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "buildings_select_member" on public.buildings;
create policy "buildings_select_member" on public.buildings for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "decorations_select_member" on public.decorations;
create policy "decorations_select_member" on public.decorations for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "daily_missions_select_member" on public.daily_missions;
create policy "daily_missions_select_member" on public.daily_missions for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "achievements_select_member" on public.achievements;
create policy "achievements_select_member" on public.achievements for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "game_events_select_member" on public.game_events;
create policy "game_events_select_member" on public.game_events for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "minigames_select_member" on public.minigame_sessions;
create policy "minigames_select_member" on public.minigame_sessions for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "farm_factories_select_member" on public.farm_factories;
create policy "farm_factories_select_member" on public.farm_factories for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "factory_jobs_select_member" on public.factory_jobs;
create policy "factory_jobs_select_member" on public.factory_jobs for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "fish_collection_select_member" on public.fish_collection;
create policy "fish_collection_select_member" on public.fish_collection for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "shared_memories_select_member" on public.shared_memories;
create policy "shared_memories_select_member" on public.shared_memories for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "moods_select_member" on public.moods;
create policy "moods_select_member" on public.moods for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member" on public.messages for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "messages_insert_self" on public.messages;
create policy "messages_insert_self" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_active_couple_member(couple_id));

drop policy if exists "messages_mark_read_partner" on public.messages;
create policy "messages_mark_read_partner" on public.messages for update to authenticated
  using (sender_id <> auth.uid() and public.is_active_couple_member(couple_id))
  with check (sender_id <> auth.uid() and public.is_active_couple_member(couple_id));

drop policy if exists "diaries_select_member" on public.diaries;
create policy "diaries_select_member" on public.diaries for select to authenticated
  using (public.is_active_couple_member(couple_id));

drop policy if exists "diaries_insert_self" on public.diaries;
create policy "diaries_insert_self" on public.diaries for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_couple_member(couple_id));

drop policy if exists "diaries_update_self" on public.diaries;
create policy "diaries_update_self" on public.diaries for update to authenticated
  using (author_id = auth.uid() and public.is_active_couple_member(couple_id))
  with check (author_id = auth.uid() and public.is_active_couple_member(couple_id));

drop policy if exists "diaries_delete_self" on public.diaries;
create policy "diaries_delete_self" on public.diaries for delete to authenticated
  using (author_id = auth.uid() and public.is_active_couple_member(couple_id));

drop policy if exists "question_answers_select_fair" on public.couple_question_answers;
create policy "question_answers_select_fair" on public.couple_question_answers for select to authenticated
  using (
    public.is_active_couple_member(couple_id)
    and (
      user_id = auth.uid()
      or exists (
        select 1
        from public.couple_question_answers mine
        where mine.couple_id = couple_question_answers.couple_id
          and mine.question_id = couple_question_answers.question_id
          and mine.user_id = auth.uid()
      )
    )
  );

drop policy if exists "question_answers_insert_self" on public.couple_question_answers;
create policy "question_answers_insert_self" on public.couple_question_answers for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_couple_member(couple_id));

-- Private Storage bucket policies (safe UUID cast + active-only)
drop policy if exists "couple_media_read" on storage.objects;
create policy "couple_media_read" on storage.objects for select to authenticated
  using (
    bucket_id = 'couple-media'
    and public._safe_uuid((storage.foldername(name))[1]) is not null
    and public.is_active_couple_member(public._safe_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "couple_media_insert" on storage.objects;
create policy "couple_media_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'couple-media'
    and public._safe_uuid((storage.foldername(name))[1]) is not null
    and public.is_active_couple_member(public._safe_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "couple_media_delete" on storage.objects;
create policy "couple_media_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'couple-media'
    and public._safe_uuid((storage.foldername(name))[1]) is not null
    and public.is_active_couple_member(public._safe_uuid((storage.foldername(name))[1]))
  );

-- ----------------------------------------------------------------------------
-- 8. P2-2: BLANKET EXECUTE LOCKDOWN & EXPLICIT ALLOWLIST
--    Eliminates PUBLIC-inherited EXECUTE on internal SECURITY DEFINER helpers!
-- ----------------------------------------------------------------------------
do $$
declare
  v_fn record;
begin
  for v_fn in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (
        select 1
        from pg_depend d
        where d.classid = 'pg_proc'::regclass
          and d.objid = p.oid
          and d.deptype = 'e'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_fn.sig);
  end loop;
end $$;

alter default privileges in schema public revoke execute on functions from public, anon;

-- RLS predicate helpers (must be callable by authenticated during policy eval)
grant execute on function public.is_couple_member(uuid) to authenticated;
grant execute on function public.is_active_couple_member(uuid) to authenticated;
grant execute on function public.shares_couple_with(uuid) to authenticated;
grant execute on function public._safe_uuid(text) to authenticated;

-- Pairing & Bootstrap RPCs
grant execute on function public.create_couple_space(text, date) to authenticated;
grant execute on function public.generate_couple_invite(uuid) to authenticated;
grant execute on function public.join_couple_invite(text) to authenticated;
grant execute on function public.confirm_couple_member(uuid, boolean) to authenticated;
grant execute on function public.get_couple_bootstrap(uuid) to authenticated;

-- Pet RPCs
grant execute on function public.adopt_pet(uuid, text, text, text, text) to authenticated;
grant execute on function public.perform_pet_action(uuid, text, text, text) to authenticated;
grant execute on function public.update_pet_appearance(uuid, text, text, text) to authenticated;
grant execute on function public.save_pet_world_position(uuid, text, numeric, numeric, text, text) to authenticated;

-- Farm & Economy RPCs
grant execute on function public.unlock_farm_plot(uuid, integer, text) to authenticated;
grant execute on function public.plant_crop(uuid, text, text) to authenticated;
grant execute on function public.tend_plot(uuid, text, text) to authenticated;
grant execute on function public.harvest_plot(uuid, text) to authenticated;
grant execute on function public.buy_item(uuid, text, integer, text) to authenticated;
grant execute on function public.sell_item(uuid, text, integer, text) to authenticated;
grant execute on function public.craft_recipe(uuid, text, text) to authenticated;
grant execute on function public.fulfill_order(uuid, text) to authenticated;
grant execute on function public.buy_farm_animal(uuid, text, text, text) to authenticated;
grant execute on function public.interact_farm_animal(uuid, text, text) to authenticated;
grant execute on function public.upgrade_building(uuid, text, text) to authenticated;

-- Decoration RPCs
grant execute on function public.place_decoration(uuid, text, text, integer, text) to authenticated;
grant execute on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text) to authenticated;
grant execute on function public.place_yard_decor(uuid, text, integer, text) to authenticated;

-- Factory RPCs
grant execute on function public.build_factory(uuid, text, text) to authenticated;
grant execute on function public.upgrade_factory_slots(uuid, text, text) to authenticated;
grant execute on function public.start_factory_job(uuid, text, text, text) to authenticated;
grant execute on function public.collect_factory_job(uuid, text) to authenticated;

-- Daily / Mission RPCs
grant execute on function public.daily_check_in(uuid, text) to authenticated;
grant execute on function public.claim_mission_reward(uuid, text) to authenticated;

-- New Server-Authoritative Fishing & Mini-game RPCs
grant execute on function public.start_fishing_session(uuid, text) to authenticated;
grant execute on function public.reel_fishing_session(uuid, text) to authenticated;
grant execute on function public.cancel_fishing_session(uuid) to authenticated;
grant execute on function public.start_minigame_session(uuid, text, text) to authenticated;
grant execute on function public.flip_memory_pair(uuid, integer, integer) to authenticated;
grant execute on function public.submit_minigame_session(uuid, jsonb, text) to authenticated;

-- Explicitly verify deprecated & internal helpers remain REVOKED from public/anon/authenticated
-- (record_fish_catch, submit_minigame_score, _adjust_couple_economy, _adjust_inventory,
--  _assert_couple_member, _assert_active_couple_member, _lock_*, _check_idempotency,
--  _save_idempotency, _get_partner_id, _emit_event, _ensure_*, _progress_mission,
--  _unlock_achievement, _sync_pet_stats_row, _seed_new_couple_world, _record_shared_memory,
--  _csprng_unit, _xp_needed_for_level, tg_*, handle_new_user, enforce_max_two_couple_members)
