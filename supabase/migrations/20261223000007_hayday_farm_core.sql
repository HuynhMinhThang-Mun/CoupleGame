-- ============================================================================
-- TOGETHER GARDEN — Migration 0007: Hay Day-Inspired Cooperative Farm Core
-- SAFE, ADDITIVE ONLY: preserves all existing tables, rows, RPCs, and RLS.
-- Adds:
--   1. Classic Hay Day crops (corn, soybean, sugarcane) + factory goods + yard decor
--   2. public.farm_factories (persistent built state, level, queue slots)
--   3. public.factory_jobs (server-UTC multi-slot production queue)
--   4. public.fish_collection (shared couple fishing log)
--   5. Authoritative SECURITY DEFINER RPCs with FOR UPDATE + idempotency_keys
--   6. Additive get_couple_bootstrap keys & richer NPC orders/missions
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CATALOG ADDITIONS (Idempotent UPSERTs)
-- ----------------------------------------------------------------------------
insert into public.items (id, name_vi, category, buy_price, sell_price, unlock_level, description_vi, sort_order) values
  -- Classic Hay Day Seeds
  ('seed_corn', 'Hạt Ngô Vàng', 'seed', 11, 0, 1, 'Ngô ngọt chín vàng, nguyên liệu làm cám và bánh.', 18),
  ('seed_soybean', 'Hạt Đậu Nành', 'seed', 16, 0, 1, 'Đậu nành giàu dinh dưỡng cho vật nuôi.', 19),
  ('seed_sugarcane', 'Giống Mía Ngọt', 'seed', 20, 0, 2, 'Mía ngọt dùng ép đường trong xưởng mứt.', 20),

  -- Harvested Crops
  ('crop_corn', 'Ngô Vàng', 'crop', 0, 20, 1, 'Bắp ngô vàng ươm thơm ngọt.', 38),
  ('crop_soybean', 'Đậu Nành', 'crop', 0, 28, 1, 'Hạt đậu nành tươi mẩy.', 39),
  ('crop_sugarcane', 'Mía Ngọt', 'crop', 0, 36, 2, 'Khúc mía mọng nước ngọt lành.', 40),

  -- Factory Feed & Crafted Artisan Goods
  ('feed_poultry', 'Cám Gà Vàng', 'crafted', 0, 22, 1, 'Xay từ lúa mì & ngô tại Máy Xay Cám.', 60),
  ('feed_cattle', 'Cám Bò Sữa', 'crafted', 0, 32, 1, 'Xay từ đậu nành & cà rốt cho bò sữa.', 61),
  ('ing_flour', 'Bột Mì Mịn', 'crafted', 0, 26, 1, 'Nguyên liệu nướng bánh thơm lừng.', 62),
  ('craft_sugar', 'Đường Mía', 'crafted', 0, 56, 1, 'Đường mía vàng ươm thơm dịu.', 74),
  ('craft_cheese', 'Phô Mai Vàng', 'crafted', 0, 108, 2, 'Phô Mai béo ngậy từ Xưởng Sữa.', 75),
  ('craft_butter', 'Bơ Thơm', 'crafted', 0, 82, 2, 'Bơ tươi đánh tay từ sữa bò.', 76),
  ('craft_carrot_juice', 'Nước Ép Cà Rốt', 'crafted', 0, 58, 1, 'Nước ép tươi mát bổ dưỡng.', 77),

  -- Expanded Yard Decorations (matches catalogV3.ts)
  ('deco_fountain', 'Đài Phun Nước Tim', 'decoration', 240, 70, 1, 'Đài phun nước đá lấp lánh hình trái tim.', 138),
  ('deco_swing', 'Xích Đu Đôi', 'decoration', 190, 55, 1, 'Xích đu gỗ đính hoa bên cạnh hồ sen.', 139),
  ('deco_tent', 'Lều Cắm Trại Đôi', 'decoration', 220, 65, 1, 'Lều glamping sáng đèn cực chill.', 140),
  ('deco_flower_bed', 'Bồn Hoa Pastel', 'decoration', 70, 20, 1, 'Hoa hồng phấn, cúc và oải hương thơm ngát.', 141),
  ('deco_fruit_tree', 'Cây Cam Ngọt', 'decoration', 110, 30, 1, 'Cây ăn trái trĩu quả rực rỡ góc vườn.', 142)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  category = excluded.category,
  buy_price = excluded.buy_price,
  sell_price = excluded.sell_price,
  unlock_level = excluded.unlock_level,
  description_vi = excluded.description_vi,
  sort_order = excluded.sort_order;

insert into public.crops (id, name_vi, seed_item_id, harvest_item_id, growth_seconds, water_boost_seconds, fertilize_boost_seconds, yield_min, yield_max, xp_reward, unlock_level, color_hex, sort_order) values
  ('corn', 'Ngô Vàng', 'seed_corn', 'crop_corn', 50, 15, 20, 2, 4, 9, 1, '#f4c542', 9),
  ('soybean', 'Đậu Nành', 'seed_soybean', 'crop_soybean', 80, 20, 30, 2, 3, 12, 1, '#8cc85a', 10),
  ('sugarcane', 'Mía Ngọt', 'seed_sugarcane', 'crop_sugarcane', 120, 30, 40, 2, 3, 16, 2, '#6eb86f', 11)
on conflict (id) do update set
  name_vi = excluded.name_vi,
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
-- 2. NEW TABLES (100% RLS enabled, SELECT-only for clients, RPC writes only)
-- ----------------------------------------------------------------------------
create table if not exists public.farm_factories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  factory_id text not null check (factory_id in ('feed_mill', 'bakery', 'dairy', 'jam')),
  is_built boolean not null default false,
  level integer not null default 1 check (level between 1 and 5),
  slot_count integer not null default 2 check (slot_count between 1 and 5),
  total_produced integer not null default 0 check (total_produced >= 0),
  built_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, factory_id)
);

create index if not exists idx_farm_factories_couple_id on public.farm_factories (couple_id);

drop trigger if exists tr_farm_factories_updated_at on public.farm_factories;
create trigger tr_farm_factories_updated_at
  before update on public.farm_factories
  for each row execute function public.tg_set_updated_at();

create table if not exists public.factory_jobs (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  factory_id text not null check (factory_id in ('feed_mill', 'bakery', 'dairy', 'jam')),
  recipe_id text not null,
  output_item_id text not null references public.items(id),
  output_qty integer not null default 1 check (output_qty >= 1),
  coin_bonus integer not null default 0 check (coin_bonus >= 0),
  xp_reward integer not null default 0 check (xp_reward >= 0),
  status text not null default 'queued' check (status in ('queued', 'collected')),
  started_by uuid references public.profiles(id),
  started_at timestamptz not null default timezone('utc', now()),
  ready_at timestamptz not null,
  collected_by uuid references public.profiles(id),
  collected_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_factory_jobs_couple_status
  on public.factory_jobs (couple_id, factory_id, status, ready_at asc);

create table if not exists public.fish_collection (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  fish_id text not null,
  catch_count integer not null default 1 check (catch_count >= 1),
  best_cm numeric(6,1) not null default 0 check (best_cm >= 0),
  last_caught_by uuid references public.profiles(id),
  last_caught_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, fish_id)
);

create index if not exists idx_fish_collection_couple_id on public.fish_collection (couple_id);

-- Enable RLS on all 3 new tables
alter table public.farm_factories enable row level security;
alter table public.factory_jobs enable row level security;
alter table public.fish_collection enable row level security;

drop policy if exists "farm_factories_select_member" on public.farm_factories;
create policy "farm_factories_select_member"
  on public.farm_factories for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "factory_jobs_select_member" on public.factory_jobs;
create policy "factory_jobs_select_member"
  on public.factory_jobs for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "fish_collection_select_member" on public.fish_collection;
create policy "fish_collection_select_member"
  on public.fish_collection for select to authenticated
  using (public.is_couple_member(couple_id));

-- ----------------------------------------------------------------------------
-- 3. HELPER: Ensure factories exist for both existing & new couples
-- ----------------------------------------------------------------------------
create or replace function public._ensure_farm_factories(p_couple_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.farm_factories (couple_id, factory_id, is_built, slot_count, built_at)
  values
    (p_couple_id, 'feed_mill', true, 2, timezone('utc', now())),
    (p_couple_id, 'bakery', false, 2, null),
    (p_couple_id, 'dairy', false, 2, null),
    (p_couple_id, 'jam', false, 2, null)
  on conflict (couple_id, factory_id) do nothing;
end;
$$;

-- Backfill existing couples safely
do $$
declare
  v_cid uuid;
begin
  for v_cid in select id from public.couples loop
    perform public._ensure_farm_factories(v_cid);
  end loop;
end $$;

-- Extend daily/weekly missions with cooperative farm tasks (keeps all existing keys)
create or replace function public._ensure_missions(p_couple_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
  v_week text := to_char(timezone('utc', now()), 'IYYY-"W"IW');
begin
  insert into public.daily_missions (couple_id, mission_key, scope, period_key, title_vi, target, reward_coins, reward_hearts, reward_xp)
  values
    (p_couple_id, 'care_pet', 'daily', v_day, 'Chăm sóc thú cưng 3 lần', 3, 40, 4, 30),
    (p_couple_id, 'water_or_plant', 'daily', v_day, 'Gieo trồng hoặc tưới cây 3 lần', 3, 35, 3, 25),
    (p_couple_id, 'harvest_crop', 'daily', v_day, 'Thu hoạch nông sản 2 lần', 2, 45, 5, 35),
    (p_couple_id, 'fulfill_order', 'daily', v_day, 'Giao 1 đơn hàng xe tải', 1, 55, 5, 40),
    (p_couple_id, 'craft_factory', 'daily', v_day, 'Chế biến 1 món tại nhà máy', 1, 45, 4, 35),
    (p_couple_id, 'fish_catch', 'daily', v_day, 'Câu 1 chú cá ở hồ sen', 1, 35, 3, 25),
    (p_couple_id, 'send_love_note', 'shared', v_day, 'Gửi lời nhắn yêu thương', 1, 25, 6, 20),
    (p_couple_id, 'weekly_harvest', 'weekly', v_week, 'Thu hoạch 12 lần trong tuần', 12, 160, 15, 120),
    (p_couple_id, 'weekly_pet_care', 'weekly', v_week, 'Cùng chăm thú cưng 15 lần', 15, 180, 18, 140)
  on conflict (couple_id, mission_key, period_key) do nothing;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. FACTORY RPCs (Authoritative recipes, queue, UTC server time, idempotent)
-- ----------------------------------------------------------------------------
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
  v_uid := public._assert_couple_member(p_couple_id);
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
  v_uid := public._assert_couple_member(p_couple_id);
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
  v_uid := public._assert_couple_member(p_couple_id);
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

  -- Server-authoritative recipe definitions (cannot be forged by client)
  case p_recipe_id
    -- FEED MILL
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
    -- BAKERY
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
    -- DAIRY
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
    -- JAM & SUGAR WORKSHOP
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

  -- Deduct all ingredients atomically
  for v_ing in select * from jsonb_array_elements(v_ingredients) loop
    perform public._adjust_inventory(
      p_couple_id, v_uid, v_ing ->> 'item_id', -((v_ing ->> 'qty')::integer),
      'factory_input_' || p_recipe_id, p_idempotency_key
    );
  end loop;

  -- Sequential Hay Day production queue: next job starts right after the previous finishes!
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
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_job from public.factory_jobs where id = p_job_id for update;
  if not found then raise exception 'JOB_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_job.couple_id);

  if v_job.status <> 'queued' then
    raise exception 'ALREADY_COLLECTED: Sản phẩm này đã được thu hoạch rồi!' using errcode = 'P0001';
  end if;
  if v_now < v_job.ready_at then
    raise exception 'JOB_NOT_READY: Món này chưa chế biến xong theo giờ máy chủ!' using errcode = 'P0001';
  end if;

  -- Mark collected BEFORE crediting inventory/economy (prevents double-collect race!)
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
-- 5. FISHING & YARD DECORATION RPCs (Server-verified rewards & shared sync)
-- ----------------------------------------------------------------------------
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
declare
  v_uid uuid;
  v_prev jsonb;
  v_base_coins integer;
  v_base_xp integer;
  v_min_cm numeric;
  v_max_cm numeric;
  v_clamped_cm numeric;
  v_bonus numeric := 1.0;
  v_coins integer;
  v_xp integer;
  v_entry public.fish_collection;
  v_couple public.couples;
  v_res jsonb;
  v_now timestamptz := timezone('utc', now());
begin
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  case p_fish_id
    when 'fish_ro_hong' then v_base_coins := 22; v_base_xp := 10; v_min_cm := 12; v_max_cm := 24;
    when 'fish_chep_vang' then v_base_coins := 28; v_base_xp := 12; v_min_cm := 18; v_max_cm := 36;
    when 'fish_me_xanh' then v_base_coins := 25; v_base_xp := 11; v_min_cm := 16; v_max_cm := 30;
    when 'fish_koi_do' then v_base_coins := 52; v_base_xp := 22; v_min_cm := 26; v_max_cm := 52;
    when 'fish_tom_hum' then v_base_coins := 60; v_base_xp := 25; v_min_cm := 14; v_max_cm := 26;
    when 'fish_betta_pastel' then v_base_coins := 95; v_base_xp := 38; v_min_cm := 8; v_max_cm := 16;
    when 'fish_koi_hoa' then v_base_coins := 115; v_base_xp := 45; v_min_cm := 34; v_max_cm := 62;
    when 'fish_rong_sakura' then v_base_coins := 220; v_base_xp := 90; v_min_cm := 48; v_max_cm := 88;
    else raise exception 'INVALID_FISH: Loài cá không hợp lệ.' using errcode = 'P0001';
  end case;

  v_clamped_cm := round(least(v_max_cm, greatest(v_min_cm, coalesce(p_size_cm, v_min_cm))), 1);
  if (v_clamped_cm - v_min_cm) / greatest(1, v_max_cm - v_min_cm) > 0.8 then
    v_bonus := 1.25;
  end if;

  v_coins := round(v_base_coins * v_bonus);
  v_xp := round(v_base_xp * v_bonus);

  insert into public.fish_collection (couple_id, fish_id, catch_count, best_cm, last_caught_by, last_caught_at)
  values (p_couple_id, p_fish_id, 1, v_clamped_cm, v_uid, v_now)
  on conflict (couple_id, fish_id) do update set
    catch_count = public.fish_collection.catch_count + 1,
    best_cm = greatest(public.fish_collection.best_cm, excluded.best_cm),
    last_caught_by = excluded.last_caught_by,
    last_caught_at = excluded.last_caught_at
  returning * into v_entry;

  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, v_coins, 0, v_xp, 'fish_catch_' || p_fish_id, p_idempotency_key);
  perform public._progress_mission(p_couple_id, 'fish_catch', 1);

  if p_fish_id = 'fish_rong_sakura' then
    perform public._unlock_achievement(p_couple_id, 'legendary_angler', 'Cần Thủ Huyền Thoại', 'Câu được Cá Rồng Anh Đào quý hiếm!');
  end if;

  v_res := jsonb_build_object(
    'fish_entry', to_jsonb(v_entry),
    'couple', to_jsonb(v_couple),
    'coins_earned', v_coins,
    'xp_earned', v_xp,
    'server_time', v_now
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'record_fish_catch', v_res);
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
  v_prev jsonb;
  v_item public.items;
  v_deco public.decorations;
  v_couple public.couples;
  v_inv_qty integer := 0;
  v_res jsonb;
begin
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_slot_index < 0 or p_slot_index > 7 then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_decor_id;
  if not found or v_item.category not in ('decoration', 'furniture') then
    raise exception 'INVALID_DECOR: Vật phẩm trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select coalesce(quantity, 0) into v_inv_qty
  from public.inventories
  where couple_id = p_couple_id and item_id = p_decor_id
  for update;

  if v_inv_qty > 0 then
    -- Use owned item from inventory for free
    perform public._adjust_inventory(p_couple_id, v_uid, p_decor_id, -1, 'place_yard_decor', p_idempotency_key);
    select * into v_couple from public.couples where id = p_couple_id;
  else
    -- Buy directly with shared coins
    if v_item.buy_price <= 0 then
      raise exception 'ITEM_NOT_BUYABLE' using errcode = 'P0001';
    end if;
    v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_item.buy_price, 0, 20, 'buy_yard_decor_' || p_decor_id, p_idempotency_key);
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
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'place_yard_decor', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. UPGRADE fulfill_order (Richer Hay Day-style orders + mission progress)
-- ----------------------------------------------------------------------------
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
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_order.couple_id);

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

  -- Spawn a balanced replacement order (keeps 2-3 lively orders on board)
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

-- ----------------------------------------------------------------------------
-- 7. ADDITIVE UPDATE TO get_couple_bootstrap (keeps every existing key!)
-- ----------------------------------------------------------------------------
create or replace function public.get_couple_bootstrap(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_now timestamptz := timezone('utc', now());
  v_pet_rec public.pets;
  v_pets_arr jsonb := '[]'::jsonb;
begin
  v_uid := public._assert_couple_member(p_couple_id);
  perform public._ensure_missions(p_couple_id);
  perform public._ensure_farm_factories(p_couple_id);

  for v_pet_rec in select * from public.pets where couple_id = p_couple_id order by created_at asc loop
    v_pet_rec := public._sync_pet_stats_row(v_pet_rec);
    v_pets_arr := v_pets_arr || jsonb_build_array(to_jsonb(v_pet_rec));
  end loop;

  return jsonb_build_object(
    'server_time', v_now,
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

-- ----------------------------------------------------------------------------
-- 8. REALTIME & EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.farm_factories;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.factory_jobs;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.fish_collection;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.orders;
    exception when duplicate_object then null; end;
  end if;
end $$;

revoke all on function public.build_factory(uuid, text, text) from public, anon;
revoke all on function public.upgrade_factory_slots(uuid, text, text) from public, anon;
revoke all on function public.start_factory_job(uuid, text, text, text) from public, anon;
revoke all on function public.collect_factory_job(uuid, text) from public, anon;
revoke all on function public.record_fish_catch(uuid, text, numeric, text) from public, anon;
revoke all on function public.place_yard_decor(uuid, text, integer, text) from public, anon;

grant execute on function public.build_factory(uuid, text, text) to authenticated;
grant execute on function public.upgrade_factory_slots(uuid, text, text) to authenticated;
grant execute on function public.start_factory_job(uuid, text, text, text) to authenticated;
grant execute on function public.collect_factory_job(uuid, text) to authenticated;
grant execute on function public.record_fish_catch(uuid, text, numeric, text) to authenticated;
grant execute on function public.place_yard_decor(uuid, text, integer, text) to authenticated;
