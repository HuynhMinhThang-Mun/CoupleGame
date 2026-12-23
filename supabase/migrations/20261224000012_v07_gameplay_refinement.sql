-- ============================================================================
-- TOGETHER GARDEN — Migration 0012: v0.7.0 Gameplay Refinement & Economy Balance
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Do NOT run automatically on Supabase Production without backup & review.
--
-- Features added:
--   1. Rebalanced v0.7 Live Mode crop growth times (2m .. 120m) & prices.
--   2. Rebalanced animal production times (15m .. 55m) & feed fallback costs.
--   3. Limited-use shared Fishing Rod (`couples.fishing_rod_uses`, `buy_fishing_rod`,
--      server-atomic decrement in `start_fishing_session`).
--   4. Silo & Barn storage capacity (`farms.silo_level`, `farms.storage_barn_level`,
--      `upgrade_storage` RPC, server capacity checks on harvest/collect/craft/buy).
--      When Barn is full during animal collect, product stays on pen ground!
--   5. `harvest_plot` returns strictly 1 replacement seed (no duplication loop,
--      no soft-lock at 0 coins) and removes free bonus coins on harvest.
--   6. Pet Care low-stat anti-spam alerts (`pets.alert_state`, `notifications.metadata`,
--      `sync_pet_care_alerts` RPC notifying BOTH active couple members once per cycle).
--   7. Multi-condition level-scaled NPC order generator (`_generate_balanced_order`
--      used by `fulfill_order`: Early 2, Mid 2-4, Late 3-5 unique unlocked items).
--   8. Strict EXECUTE REVOKE/GRANT allowlist matching migrations 0010 & 0011.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA COLUMNS (Non-destructive)
-- ----------------------------------------------------------------------------
alter table public.couples
  add column if not exists fishing_rod_uses integer not null default 5 check (fishing_rod_uses >= 0);

alter table public.farms
  add column if not exists silo_level integer not null default 1 check (silo_level >= 1),
  add column if not exists storage_barn_level integer not null default 1 check (storage_barn_level >= 1);

alter table public.pets
  add column if not exists alert_state jsonb not null default '{}'::jsonb;

alter table public.notifications
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.fishing_sessions
  add column if not exists rod_consumed boolean not null default true;

-- ----------------------------------------------------------------------------
-- 2. REBALANCED CATALOG (Idempotent UPSERTs)
-- ----------------------------------------------------------------------------
insert into public.items (id, name_vi, category, buy_price, sell_price, unlock_level, description_vi, sort_order) values
  -- Seeds (ensure corn/soybean/sugarcane exist on all DBs)
  ('seed_wheat',      'Hạt Lúa Mì',      'seed', 8,  0, 1, 'Lúa mì cơ bản (2 phút Live).', 10),
  ('seed_corn',       'Hạt Ngô Vàng',    'seed', 12, 0, 1, 'Ngô ngọt làm cám gà (5 phút Live).', 11),
  ('seed_carrot',     'Hạt Cà Rốt',      'seed', 15, 0, 1, 'Cà rốt giòn cam (8 phút Live).', 12),
  ('seed_radish',     'Hạt Củ Cải',      'seed', 18, 0, 2, 'Củ cải trắng giòn (10 phút Live).', 13),
  ('seed_soybean',    'Hạt Đậu Nành',    'seed', 20, 0, 2, 'Đậu nành bổ dưỡng (12 phút Live).', 14),
  ('seed_strawberry', 'Hạt Dâu Tây',     'seed', 26, 0, 2, 'Dâu tây ngọt ngào (20 phút Live).', 15),
  ('seed_sugarcane',  'Giống Mía Ngọt',  'seed', 32, 0, 3, 'Mía ngọt ép đường (30 phút Live).', 16),
  ('seed_tomato',     'Hạt Cà Chua',     'seed', 38, 0, 4, 'Cà chua mọng nước (40 phút Live).', 17),
  ('seed_sunflower',  'Hạt Hướng Dương', 'seed', 48, 0, 5, 'Hoa hướng dương tỏa nắng (60 phút Live).', 18),
  ('seed_tulip',      'Hạt Tulip Hồng',  'seed', 60, 0, 6, 'Tulip hồng dịu dàng (90 phút Live).', 19),
  ('seed_pumpkin',    'Hạt Bí Ngô',      'seed', 75, 0, 8, 'Bí ngô mùa thu (120 phút Live).', 20),

  -- Harvested Crops (tighter raw sell prices so processing & orders drive progression)
  ('crop_wheat',      'Lúa Mì',        'crop', 0, 6,  1, 'Bông lúa mì vàng óng.', 30),
  ('crop_corn',       'Ngô Vàng',      'crop', 0, 10, 1, 'Bắp ngô vàng thơm ngọt.', 31),
  ('crop_carrot',     'Cà Rốt',        'crop', 0, 12, 1, 'Cà rốt tươi ngon.', 32),
  ('crop_radish',     'Củ Cải Trắng',  'crop', 0, 15, 2, 'Củ cải tươi giòn.', 33),
  ('crop_soybean',    'Đậu Nành',      'crop', 0, 17, 2, 'Hạt đậu nành tươi mẩy.', 34),
  ('crop_strawberry', 'Dâu Tây',       'crop', 0, 22, 2, 'Dâu tây chín đỏ.', 35),
  ('crop_sugarcane',  'Mía Ngọt',      'crop', 0, 27, 3, 'Khúc mía mọng nước.', 36),
  ('crop_tomato',     'Cà Chua',       'crop', 0, 33, 4, 'Cà chua chín mọng.', 37),
  ('crop_sunflower',  'Hướng Dương',   'crop', 0, 44, 5, 'Hoa hướng dương rực rỡ.', 38),
  ('crop_tulip',      'Tulip Hồng',    'crop', 0, 56, 6, 'Bó tulip dịu dàng.', 39),
  ('crop_pumpkin',    'Bí Ngô',        'crop', 0, 72, 8, 'Bí ngô mùa thu to tròn.', 40),

  -- Animal Products (rebalanced v0.7)
  ('prod_egg',       'Trứng Gà Tươi', 'animal_product', 0, 26, 1, 'Trứng gà vàng ươm.', 50),
  ('prod_duck_egg',  'Trứng Vịt',     'animal_product', 0, 36, 2, 'Trứng vịt béo ngậy.', 51),
  ('prod_milk',      'Sữa Bò Tươi',   'animal_product', 0, 54, 2, 'Bình sữa ấm thơm dịu.', 52),
  ('prod_pork',      'Thịt Heo Tươi', 'animal_product', 0, 86, 4, 'Thịt heo sạch từ chuồng heo hồng.', 53),
  ('prod_wool',      'Len Cừu Mềm',   'animal_product', 0, 66, 3, 'Cuộn len trắng xốp.', 54),
  ('prod_goat_milk', 'Sữa Dê',        'animal_product', 0, 70, 4, 'Sữa dê bổ dưỡng.', 55),

  -- Shared Limited-Use Fishing Rod
  ('tool_fishing_rod', 'Cần Câu Gỗ (5 lượt)', 'pet_care', 60, 0, 1, 'Cần câu gỗ dùng chung cho 5 lượt thả cần.', 88)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  category = excluded.category,
  buy_price = excluded.buy_price,
  sell_price = excluded.sell_price,
  unlock_level = excluded.unlock_level,
  description_vi = excluded.description_vi,
  sort_order = excluded.sort_order;

insert into public.crops (id, name_vi, seed_item_id, harvest_item_id, growth_seconds, water_boost_seconds, fertilize_boost_seconds, yield_min, yield_max, xp_reward, unlock_level, color_hex, sort_order) values
  ('wheat',      'Lúa Mì',       'seed_wheat',      'crop_wheat',      120,  25,  40, 2, 3,  6, 1, '#e8b948', 1),
  ('corn',       'Ngô Vàng',     'seed_corn',       'crop_corn',       300,  50,  90, 2, 3,  9, 1, '#f4c542', 2),
  ('carrot',     'Cà Rốt',       'seed_carrot',     'crop_carrot',     480,  80, 130, 2, 3, 12, 1, '#f5924c', 3),
  ('radish',     'Củ Cải',       'seed_radish',     'crop_radish',     600,  95, 160, 2, 3, 14, 2, '#b8d4be', 4),
  ('soybean',    'Đậu Nành',     'seed_soybean',    'crop_soybean',    720, 120, 190, 2, 3, 16, 2, '#8cc85a', 5),
  ('strawberry', 'Dâu Tây',      'seed_strawberry', 'crop_strawberry', 1200, 180, 300, 2, 3, 20, 2, '#f46c8e', 6),
  ('sugarcane',  'Mía Ngọt',     'seed_sugarcane',  'crop_sugarcane',  1800, 240, 420, 2, 3, 25, 3, '#6eb86f', 7),
  ('tomato',     'Cà Chua',      'seed_tomato',     'crop_tomato',     2400, 320, 540, 2, 3, 30, 4, '#ea5c5c', 8),
  ('sunflower',  'Hướng Dương',  'seed_sunflower',  'crop_sunflower',  3600, 450, 780, 2, 2, 38, 5, '#f4c53f', 9),
  ('tulip',      'Tulip Hồng',   'seed_tulip',      'crop_tulip',      5400, 600, 960, 2, 2, 48, 6, '#f08db8', 10),
  ('pumpkin',    'Bí Ngô',       'seed_pumpkin',    'crop_pumpkin',    7200, 780, 1200, 2, 2, 62, 8, '#e37f39', 11)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  seed_item_id = excluded.seed_item_id,
  harvest_item_id = excluded.harvest_item_id,
  growth_seconds = excluded.growth_seconds,
  water_boost_seconds = excluded.water_boost_seconds,
  fertilize_boost_seconds = excluded.fertilize_boost_seconds,
  yield_min = excluded.yield_min,
  yield_max = excluded.yield_max,
  xp_reward = excluded.xp_reward,
  unlock_level = excluded.unlock_level,
  color_hex = excluded.color_hex,
  sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- 3. SILO & BARN STORAGE HELPERS + UPGRADE RPC
-- ----------------------------------------------------------------------------
create or replace function public._get_silo_capacity(p_level integer)
returns integer
language sql
immutable
as $$
  select 60 + greatest(0, coalesce(p_level, 1) - 1) * 30;
$$;

create or replace function public._get_barn_capacity(p_level integer)
returns integer
language sql
immutable
as $$
  select 50 + greatest(0, coalesce(p_level, 1) - 1) * 25;
$$;

create or replace function public._get_item_storage_type(p_item_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when category in ('seed', 'crop') then 'silo'
    when category in ('animal_product', 'crafted', 'pet_food', 'fertilizer') then 'barn'
    else null
  end
  from public.items
  where id = p_item_id;
$$;

create or replace function public._assert_storage_capacity(
  p_couple_id uuid,
  p_item_id text,
  p_add_qty integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_farm public.farms;
  v_cap integer;
  v_used integer := 0;
begin
  if coalesce(p_add_qty, 0) <= 0 then
    return;
  end if;

  v_type := public._get_item_storage_type(p_item_id);
  if v_type is null then
    return;
  end if;

  select * into v_farm from public.farms where couple_id = p_couple_id for update;
  if not found then
    return;
  end if;

  if v_type = 'silo' then
    v_cap := public._get_silo_capacity(v_farm.silo_level);
    select coalesce(sum(iv.quantity), 0) into v_used
    from public.inventories iv
    join public.items it on it.id = iv.item_id
    where iv.couple_id = p_couple_id
      and iv.quantity > 0
      and it.category in ('seed', 'crop');

    if v_used + p_add_qty > v_cap then
      raise exception 'SILO_FULL: Kho Silo đã đầy (%/%). Hãy bán bớt nông sản hoặc nâng cấp kho!', v_used, v_cap
        using errcode = 'P0001';
    end if;
  elsif v_type = 'barn' then
    v_cap := public._get_barn_capacity(v_farm.storage_barn_level);
    select coalesce(sum(iv.quantity), 0) into v_used
    from public.inventories iv
    join public.items it on it.id = iv.item_id
    where iv.couple_id = p_couple_id
      and iv.quantity > 0
      and it.category in ('animal_product', 'crafted', 'pet_food', 'fertilizer');

    if v_used + p_add_qty > v_cap then
      raise exception 'BARN_FULL_STORAGE: Kho Nông Trại đã đầy (%/%). Hãy bán bớt vật phẩm hoặc nâng cấp kho!', v_used, v_cap
        using errcode = 'P0001';
    end if;
  end if;
end;
$$;

create or replace function public.upgrade_storage(
  p_couple_id uuid,
  p_storage_type text,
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
  v_farm public.farms;
  v_cur_lv integer;
  v_cost bigint;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001'; end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  if p_storage_type not in ('silo', 'barn') then
    raise exception 'INVALID_STORAGE_TYPE' using errcode = 'P0001';
  end if;

  select * into v_farm from public.farms where couple_id = p_couple_id for update;
  if not found then raise exception 'FARM_NOT_FOUND' using errcode = 'P0002'; end if;

  v_cur_lv := case when p_storage_type = 'silo' then v_farm.silo_level else v_farm.storage_barn_level end;
  if v_cur_lv >= 15 then
    raise exception 'MAX_LEVEL: Kho đã đạt cấp tối đa.' using errcode = 'P0001';
  end if;

  v_cost := 160 + greatest(0, v_cur_lv - 1) * 130;
  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -v_cost, 0, 35, 'upgrade_storage_' || p_storage_type, v_key
  );

  if p_storage_type = 'silo' then
    update public.farms set silo_level = silo_level + 1 where id = v_farm.id returning * into v_farm;
  else
    update public.farms set storage_barn_level = storage_barn_level + 1 where id = v_farm.id returning * into v_farm;
  end if;

  v_res := jsonb_build_object(
    'farm', to_jsonb(v_farm),
    'couple', to_jsonb(v_couple),
    'storage_type', p_storage_type,
    'new_capacity', case when p_storage_type = 'silo' then public._get_silo_capacity(v_farm.silo_level) else public._get_barn_capacity(v_farm.storage_barn_level) end,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'upgrade_storage', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. LIMITED-USE FISHING ROD RPCs
-- ----------------------------------------------------------------------------
create or replace function public.buy_fishing_rod(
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
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001'; end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  perform pg_advisory_xact_lock(hashtextextended('tg:fish_couple:' || p_couple_id::text, 0));

  select * into v_couple from public.couples where id = p_couple_id for update;
  if coalesce(v_couple.fishing_rod_uses, 0) + 5 > 20 then
    raise exception 'ROD_MAX_CAPACITY: Cần câu đã đủ tối đa 20 lượt dự trữ.' using errcode = 'P0001';
  end if;

  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -60, 0, 5, 'buy_fishing_rod', v_key
  );

  update public.couples
  set fishing_rod_uses = least(20, coalesce(fishing_rod_uses, 0) + 5)
  where id = p_couple_id
  returning * into v_couple;

  v_res := jsonb_build_object(
    'couple', to_jsonb(v_couple),
    'fishing_rod_uses', v_couple.fishing_rod_uses,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'buy_fishing_rod', v_res);
  return v_res;
end;
$$;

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
  v_couple public.couples;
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

  -- Serialize couple rod consumption AND user session creation to prevent double-spend or free casts
  perform pg_advisory_xact_lock(hashtextextended('tg:fish_couple:' || p_couple_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('tg:fish:' || v_uid::text, 0));

  select * into v_couple from public.couples where id = p_couple_id for update;
  if coalesce(v_couple.fishing_rod_uses, 0) <= 0 then
    raise exception 'NO_FISHING_ROD: Cần câu đã hết lượt! Hãy mua cần câu mới tại Cửa hàng.'
      using errcode = 'P0001';
  end if;

  -- Expire stale sessions and supersede any prior unfinished cast
  update public.fishing_sessions
  set status = case when expires_at < v_now then 'expired' else 'cancelled' end
  where user_id = v_uid and status = 'active';

  -- Consume 1 shared rod use atomically on valid cast
  update public.couples
  set fishing_rod_uses = fishing_rod_uses - 1
  where id = p_couple_id
  returning * into v_couple;

  v_wait_sec := 2.2 + round((public._csprng_unit() * 2.0)::numeric, 2);

  insert into public.fishing_sessions (
    couple_id, user_id, status, started_at, bite_ready_at, expires_at, idempotency_key, rod_consumed
  ) values (
    p_couple_id,
    v_uid,
    'active',
    v_now,
    v_now + make_interval(secs => v_wait_sec::double precision),
    v_now + make_interval(secs => (v_wait_sec + 18.0)::double precision),
    v_key,
    true
  )
  returning * into v_session;

  v_res := jsonb_build_object(
    'session_id', v_session.id,
    'started_at', v_session.started_at,
    'bite_ready_at', v_session.bite_ready_at,
    'expires_at', v_session.expires_at,
    'fishing_rod_uses', v_couple.fishing_rod_uses,
    'couple', to_jsonb(v_couple),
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
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  if v_key is null then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001'; end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  perform pg_advisory_xact_lock(hashtextextended('tg:fish:' || v_uid::text, 0));

  select * into v_session from public.fishing_sessions where id = p_session_id for update;
  if not found then raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_session.user_id <> v_uid then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  perform public._assert_active_couple_member(v_session.couple_id);

  if v_session.status <> 'active' then
    raise exception 'SESSION_CLOSED: Phiên câu cá đã kết thúc.' using errcode = 'P0001';
  end if;
  if v_now < v_session.bite_ready_at then
    raise exception 'FISHING_TOO_EARLY: Cá chưa cắn câu, chờ thêm chút nữa nhé!' using errcode = 'P0001';
  end if;
  if v_now > v_session.expires_at then
    update public.fishing_sessions set status = 'expired', reeled_at = v_now where id = v_session.id;
    v_res := jsonb_build_object('ok', true, 'missed', true, 'reason', 'SESSION_EXPIRED', 'server_time', v_now);
    perform public._save_idempotency(v_session.couple_id, v_uid, v_key, 'reel_fishing_session', v_res);
    return v_res;
  end if;

  -- Rebalanced FISH_CATALOG matching src/game/core/catalogV3.ts
  v_roll := public._csprng_unit() * 1013.0;
  if v_roll < 300 then
    v_fish_id := 'fish_ro_hong'; v_base_coins := 16; v_base_xp := 10; v_min_cm := 12; v_max_cm := 24;
  elsif v_roll < 560 then
    v_fish_id := 'fish_chep_vang'; v_base_coins := 20; v_base_xp := 12; v_min_cm := 18; v_max_cm := 36;
  elsif v_roll < 760 then
    v_fish_id := 'fish_me_xanh'; v_base_coins := 18; v_base_xp := 11; v_min_cm := 16; v_max_cm := 30;
  elsif v_roll < 880 then
    v_fish_id := 'fish_koi_do'; v_base_coins := 38; v_base_xp := 22; v_min_cm := 26; v_max_cm := 52;
  elsif v_roll < 950 then
    v_fish_id := 'fish_tom_hum'; v_base_coins := 44; v_base_xp := 25; v_min_cm := 14; v_max_cm := 26;
  elsif v_roll < 985 then
    v_fish_id := 'fish_betta_pastel'; v_base_coins := 72; v_base_xp := 38; v_min_cm := 8; v_max_cm := 16;
  elsif v_roll < 1005 then
    v_fish_id := 'fish_koi_hoa'; v_base_coins := 90; v_base_xp := 45; v_min_cm := 34; v_max_cm := 62;
  else
    v_fish_id := 'fish_rong_sakura'; v_base_coins := 165; v_base_xp := 90; v_min_cm := 48; v_max_cm := 88;
  end if;

  v_size_ratio := public._csprng_unit();
  v_size_cm := round((v_min_cm + (v_max_cm - v_min_cm) * v_size_ratio::numeric), 1);
  if v_size_ratio > 0.8 then v_bonus := 1.25; end if;

  v_coins := round(v_base_coins * v_bonus);
  v_xp := round(v_base_xp * v_bonus);

  update public.fishing_sessions
  set status = 'reeled', fish_id = v_fish_id, size_cm = v_size_cm, coins_awarded = v_coins, xp_awarded = v_xp, reeled_at = v_now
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
    v_session.couple_id, v_uid, v_coins, 0, v_xp, 'fish_catch_' || v_fish_id, v_key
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

-- ----------------------------------------------------------------------------
-- 5. STORAGE-ENFORCED & REBALANCED FARM / ANIMAL / FACTORY / SHOP RPCs
-- ----------------------------------------------------------------------------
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
  v_seeds_return integer := 1; -- Strictly 1 seed back: no duplication loop, no soft-lock!
  v_inv_qty integer;
  v_seed_qty integer;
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

  if v_plot.crop_id is null then raise exception 'PLOT_EMPTY: Ô đất chưa có cây trồng.' using errcode = 'P0001'; end if;
  if v_now < v_plot.ready_at then
    raise exception 'CROP_NOT_READY: Cây chưa chín theo giờ máy chủ, hãy đợi thêm nhé!' using errcode = 'P0001';
  end if;

  select * into v_crop from public.crops where id = v_plot.crop_id;
  v_yield := v_crop.yield_min + floor(random() * (v_crop.yield_max - v_crop.yield_min + 1))::integer;
  if v_plot.fertilized_at is not null then v_yield := v_yield + 1; end if;

  -- Check Silo capacity BEFORE clearing plot so crops are NEVER lost when Silo is full
  perform public._assert_storage_capacity(v_plot.couple_id, v_crop.harvest_item_id, v_yield + v_seeds_return);

  update public.farm_plots
  set crop_id = null, planted_by = null, planted_at = null, watered_at = null, fertilized_at = null, ready_at = null
  where id = p_plot_id
  returning * into v_plot;

  update public.farms set total_harvests = total_harvests + 1 where id = v_plot.farm_id;

  v_inv_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.harvest_item_id, v_yield, 'harvest_crop', p_idempotency_key);
  v_seed_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.seed_item_id, v_seeds_return, 'harvest_seed_return', p_idempotency_key);

  -- No free coins on harvest (income comes from selling crops, crafting & NPC orders)
  v_couple := public._adjust_couple_economy(v_plot.couple_id, v_uid, 0, 1, v_crop.xp_reward, 'harvest_' || v_crop.id, p_idempotency_key);

  perform public._progress_mission(v_plot.couple_id, 'harvest_crop', 1);
  perform public._progress_mission(v_plot.couple_id, 'weekly_harvest', 1);
  perform public._unlock_achievement(v_plot.couple_id, 'first_harvest', 'Mùa Gặt Đầu Tiên', 'Thu hoạch nông sản đầu tiên cùng nhau!');

  v_res := jsonb_build_object(
    'plot', to_jsonb(v_plot),
    'couple', to_jsonb(v_couple),
    'item_id', v_crop.harvest_item_id,
    'item_qty', v_inv_qty,
    'seeds_returned', v_seeds_return,
    'seed_qty', v_seed_qty,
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

  if p_item_id = 'tool_fishing_rod' then
    return public.buy_fishing_rod(p_couple_id, p_idempotency_key);
  end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.buy_price <= 0 then
    raise exception 'ITEM_NOT_BUYABLE' using errcode = 'P0001';
  end if;

  perform public._assert_storage_capacity(p_couple_id, p_item_id, p_qty);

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

  -- v0.7 Live Mode production times & balanced costs
  case p_species
    when 'chicken' then v_cost := 140; v_product := 'prod_egg';       v_prod_sec := 900;  -- 15 phút
    when 'duck'    then v_cost := 220; v_product := 'prod_duck_egg';  v_prod_sec := 1200; -- 20 phút
    when 'cow'     then v_cost := 390; v_product := 'prod_milk';      v_prod_sec := 1800; -- 30 phút
    when 'sheep'   then v_cost := 480; v_product := 'prod_wool';      v_prod_sec := 2400; -- 40 phút
    when 'goat'    then v_cost := 520; v_product := 'prod_goat_milk'; v_prod_sec := 2700; -- 45 phút
    when 'pig'     then v_cost := 600; v_product := 'prod_pork';      v_prod_sec := 3300; -- 55 phút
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
  p_idempotency_key text,
  p_feed_item_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev jsonb;
  v_a public.farm_animals;
  v_now timestamptz := timezone('utc', now());
  v_couple public.couples;
  v_expected_feed text;
  v_fallback_cost bigint;
  v_feed_qty integer := 0;
  v_inv_qty integer := null;
  v_out_item text := null;
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  select * into v_a from public.farm_animals where id = p_animal_id for update;
  if not found then raise exception 'ANIMAL_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_active_couple_member(v_a.couple_id);

  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_action = 'feed' then
    if v_a.product_ready_at is not null then
      raise exception 'ALREADY_FED: Vật nuôi đã được cho ăn rồi!' using errcode = 'P0001';
    end if;

    v_expected_feed := case when v_a.species in ('chicken', 'duck') then 'feed_poultry' else 'feed_cattle' end;
    v_fallback_cost := case when v_a.species in ('chicken', 'duck') then 15 when v_a.species = 'pig' then 24 else 22 end;

    select coalesce(quantity, 0) into v_feed_qty
    from public.inventories
    where couple_id = v_a.couple_id and item_id = v_expected_feed
    for update;

    if v_feed_qty > 0 then
      v_inv_qty := public._adjust_inventory(v_a.couple_id, v_uid, v_expected_feed, -1, 'feed_animal', p_idempotency_key);
      v_out_item := v_expected_feed;
      select * into v_couple from public.couples where id = v_a.couple_id;
    else
      v_couple := public._adjust_couple_economy(v_a.couple_id, v_uid, -v_fallback_cost, 0, 4, 'feed_animal_coins', p_idempotency_key);
    end if;

    update public.farm_animals
    set
      fed_at = v_now,
      product_ready_at = v_now + make_interval(secs => v_a.production_seconds),
      happiness = least(100, happiness + 10)
    where id = p_animal_id
    returning * into v_a;
  elsif p_action = 'collect' then
    if v_a.product_ready_at is null or v_now < v_a.product_ready_at then
      raise exception 'PRODUCT_NOT_READY: Sản phẩm chuồng trại chưa sẵn sàng.' using errcode = 'P0001';
    end if;

    -- Crucial v0.7 rule: check Barn capacity BEFORE clearing product_ready_at!
    -- If Barn is full, the egg/milk/wool/pork remains safely on the pen ground.
    perform public._assert_storage_capacity(v_a.couple_id, v_a.product_item_id, 1);

    v_inv_qty := public._adjust_inventory(v_a.couple_id, v_uid, v_a.product_item_id, 1, 'collect_animal', p_idempotency_key);
    v_out_item := v_a.product_item_id;
    update public.farm_animals
    set
      fed_at = null,
      product_ready_at = null,
      total_collected = total_collected + 1
    where id = p_animal_id
    returning * into v_a;
    v_couple := public._adjust_couple_economy(v_a.couple_id, v_uid, 0, 0, 14, 'collect_animal_xp', p_idempotency_key);
  else
    raise exception 'INVALID_ACTION' using errcode = 'P0001';
  end if;

  v_res := jsonb_build_object(
    'animal', to_jsonb(v_a),
    'couple', to_jsonb(v_couple),
    'item_id', v_out_item,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_a.couple_id, v_uid, p_idempotency_key, 'interact_farm_animal', v_res);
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

  -- Check Barn storage BEFORE marking job collected so goods are never lost!
  perform public._assert_storage_capacity(v_job.couple_id, v_job.output_item_id, v_job.output_qty);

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
-- 6. PET CARE LOW-STAT ANTI-SPAM ALERTS (Both active members notified)
-- ----------------------------------------------------------------------------
create or replace function public.sync_pet_care_alerts(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_pet public.pets;
  v_member record;
  v_now timestamptz := timezone('utc', now());
  v_state jsonb;
  v_hunger_alert boolean;
  v_hygiene_alert boolean;
  v_energy_alert boolean;
  v_created integer := 0;
  v_cycle_key text := to_char(v_now, 'YYYY-MM-DD-HH24');
begin
  v_uid := public._assert_active_couple_member(p_couple_id);

  for v_pet in select * from public.pets where couple_id = p_couple_id for update loop
    perform public._sync_pet_stats_row(v_pet);
    select * into v_pet from public.pets where id = v_pet.id;

    v_state := coalesce(v_pet.alert_state, '{}'::jsonb);
    v_hunger_alert := coalesce((v_state ->> 'hunger_alerted')::boolean, false);
    v_hygiene_alert := coalesce((v_state ->> 'hygiene_alerted')::boolean, false);
    v_energy_alert := coalesce((v_state ->> 'energy_alerted')::boolean, false);

    -- HUNGER <= 25 (reset when > 35)
    if v_pet.hunger <= 25 and not v_hunger_alert then
      for v_member in select user_id from public.couple_members where couple_id = p_couple_id and status = 'active' loop
        insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
        values (
          p_couple_id, v_member.user_id, 'pet_care',
          v_pet.name || ' đang đói!',
          v_pet.name || ' đang đói, hãy cho bé ăn!',
          'pet_hunger:' || v_pet.id::text || ':' || v_cycle_key,
          jsonb_build_object('pet_id', v_pet.id, 'care_action', 'feed')
        )
        on conflict (recipient_id, dedupe_key) do nothing;
      end loop;
      v_hunger_alert := true;
      v_created := v_created + 1;
    elsif v_pet.hunger > 35 and v_hunger_alert then
      v_hunger_alert := false;
    end if;

    -- HYGIENE <= 25 (reset when > 35)
    if v_pet.hygiene <= 25 and not v_hygiene_alert then
      for v_member in select user_id from public.couple_members where couple_id = p_couple_id and status = 'active' loop
        insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
        values (
          p_couple_id, v_member.user_id, 'pet_care',
          v_pet.name || ' cần tắm rửa!',
          v_pet.name || ' cần được tắm rửa!',
          'pet_hygiene:' || v_pet.id::text || ':' || v_cycle_key,
          jsonb_build_object('pet_id', v_pet.id, 'care_action', 'bathe')
        )
        on conflict (recipient_id, dedupe_key) do nothing;
      end loop;
      v_hygiene_alert := true;
      v_created := v_created + 1;
    elsif v_pet.hygiene > 35 and v_hygiene_alert then
      v_hygiene_alert := false;
    end if;

    -- ENERGY <= 20 (reset when > 30)
    if v_pet.energy <= 20 and not v_energy_alert and not v_pet.is_sleeping then
      for v_member in select user_id from public.couple_members where couple_id = p_couple_id and status = 'active' loop
        insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key, metadata)
        values (
          p_couple_id, v_member.user_id, 'pet_care',
          v_pet.name || ' đang buồn ngủ!',
          v_pet.name || ' đang buồn ngủ, hãy đưa bé đi nghỉ ngơi!',
          'pet_energy:' || v_pet.id::text || ':' || v_cycle_key,
          jsonb_build_object('pet_id', v_pet.id, 'care_action', 'sleep')
        )
        on conflict (recipient_id, dedupe_key) do nothing;
      end loop;
      v_energy_alert := true;
      v_created := v_created + 1;
    elsif (v_pet.energy > 30 or v_pet.is_sleeping) and v_energy_alert then
      v_energy_alert := false;
    end if;

    update public.pets
    set alert_state = jsonb_build_object(
      'hunger_alerted', v_hunger_alert,
      'hygiene_alerted', v_hygiene_alert,
      'energy_alerted', v_energy_alert
    )
    where id = v_pet.id;
  end loop;

  return jsonb_build_object('ok', true, 'created', v_created, 'server_time', v_now);
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. MULTI-CONDITION LEVEL-SCALED NPC ORDER GENERATOR
-- ----------------------------------------------------------------------------
create or replace function public._generate_balanced_order(
  p_couple_id uuid,
  p_level integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lv integer := greatest(1, coalesce(p_level, 1));
  v_target integer;
  v_rec record;
  v_reqs jsonb := '[]'::jsonb;
  v_raw_value numeric := 0;
  v_count integer := 0;
  v_has_crafted boolean := false;
  v_qty integer;
  v_count_mult numeric;
  v_craft_mult numeric;
  v_lv_bonus numeric;
  v_coins integer;
  v_xp integer;
  v_hearts integer;
  v_customer text;
  v_order public.orders;
begin
  if v_lv <= 3 then
    v_target := 2;
  elsif v_lv <= 7 then
    v_target := 2 + floor(random() * 3)::int; -- 2..4 unique items
  else
    v_target := 3 + floor(random() * 3)::int; -- 3..5 unique items
  end if;

  -- Pick unique unlocked items from catalog (never feed_ or ing_ filler)
  for v_rec in
    with eligible as (
      select id, category, sell_price
      from public.items
      where category in ('crop', 'animal_product', 'crafted')
        and unlock_level <= v_lv
        and sell_price > 0
        and id not like 'feed_%'
        and id not like 'ing_%'
    ),
    ranked as (
      select
        id, category, sell_price,
        row_number() over (partition by category order by random()) as cat_rn
      from eligible
    )
    select id, category, sell_price
    from ranked
    order by cat_rn asc, random() asc
    limit v_target
  loop
    if v_rec.category = 'crop' then
      v_qty := case when v_lv <= 3 then 2 + floor(random() * 3)::int
                    when v_lv <= 7 then 3 + floor(random() * 3)::int
                    else 3 + floor(random() * 4)::int end;
    elsif v_rec.category = 'animal_product' then
      v_qty := case when v_lv <= 3 then 1 + floor(random() * 2)::int
                    when v_lv <= 7 then 2 + floor(random() * 2)::int
                    else 2 + floor(random() * 3)::int end;
    else
      v_qty := case when v_lv >= 8 then 1 + floor(random() * 2)::int else 1 end;
      v_has_crafted := true;
    end if;

    v_reqs := v_reqs || jsonb_build_array(jsonb_build_object('item_id', v_rec.id, 'qty', v_qty));
    v_raw_value := v_raw_value + (v_rec.sell_price * v_qty);
    v_count := v_count + 1;
  end loop;

  v_count_mult := case
    when v_count >= 5 then 1.56
    when v_count = 4 then 1.44
    when v_count = 3 then 1.32
    else 1.20
  end;
  v_craft_mult := case when v_has_crafted then 0.12 else 0 end;
  v_lv_bonus := 1 + least(0.28, greatest(0, v_lv - 1) * 0.03);

  v_coins := greatest(35, round(v_raw_value * (v_count_mult + v_craft_mult) * v_lv_bonus)::int);
  v_xp := greatest(20, round(v_raw_value * (0.24 + v_count * 0.04) * v_lv_bonus)::int);
  v_hearts := case when v_count >= 4 or v_has_crafted then 5 when v_count = 3 then 4 else 3 end;

  v_customer := (array[
    'Tiệm Trà Hoa Sen', 'Quán Cà Phê Mây', 'Bếp Nhà Bông',
    'Sạp Nông Sản Xanh', 'Tiệm Bánh Mật Ong', 'Chợ Sáng Ven Đồi',
    'Quán Ăn Bình Minh', 'Cửa Hàng Cổ Tích'
  ])[1 + floor(random() * 8)::int];

  insert into public.orders (couple_id, customer_name, requirements, reward_coins, reward_xp, reward_hearts)
  values (p_couple_id, v_customer, v_reqs, v_coins, v_xp, v_hearts)
  returning * into v_order;

  return to_jsonb(v_order);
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
  v_new_order jsonb;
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

  v_new_order := public._generate_balanced_order(v_order.couple_id, v_couple.level);

  v_res := jsonb_build_object(
    'order_id', p_order_id,
    'new_order', v_new_order,
    'couple', to_jsonb(v_couple),
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(v_order.couple_id, v_uid, p_idempotency_key, 'fulfill_order', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. STRICT EXECUTE PERMISSIONS (REVOKE PUBLIC/anon/authenticated, explicit GRANT)
-- ----------------------------------------------------------------------------
revoke all on function public._get_silo_capacity(integer) from public, anon, authenticated;
revoke all on function public._get_barn_capacity(integer) from public, anon, authenticated;
revoke all on function public._get_item_storage_type(text) from public, anon, authenticated;
revoke all on function public._assert_storage_capacity(uuid, text, integer) from public, anon, authenticated;
revoke all on function public._generate_balanced_order(uuid, integer) from public, anon, authenticated;
revoke all on function public.upgrade_storage(uuid, text, text) from public, anon, authenticated;
revoke all on function public.buy_fishing_rod(uuid, text) from public, anon, authenticated;
revoke all on function public.start_fishing_session(uuid, text) from public, anon, authenticated;
revoke all on function public.reel_fishing_session(uuid, text) from public, anon, authenticated;
revoke all on function public.harvest_plot(uuid, text) from public, anon, authenticated;
revoke all on function public.buy_item(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.buy_farm_animal(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.interact_farm_animal(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.collect_factory_job(uuid, text) from public, anon, authenticated;
revoke all on function public.sync_pet_care_alerts(uuid) from public, anon, authenticated;
revoke all on function public.fulfill_order(uuid, text) from public, anon, authenticated;

grant execute on function public.upgrade_storage(uuid, text, text) to authenticated;
grant execute on function public.buy_fishing_rod(uuid, text) to authenticated;
grant execute on function public.start_fishing_session(uuid, text) to authenticated;
grant execute on function public.reel_fishing_session(uuid, text) to authenticated;
grant execute on function public.harvest_plot(uuid, text) to authenticated;
grant execute on function public.buy_item(uuid, text, integer, text) to authenticated;
grant execute on function public.buy_farm_animal(uuid, text, text, text) to authenticated;
grant execute on function public.interact_farm_animal(uuid, text, text, text) to authenticated;
grant execute on function public.collect_factory_job(uuid, text) to authenticated;
grant execute on function public.sync_pet_care_alerts(uuid) to authenticated;
grant execute on function public.fulfill_order(uuid, text) to authenticated;
