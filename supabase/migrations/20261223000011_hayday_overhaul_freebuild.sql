-- ============================================================================
-- TOGETHER GARDEN — Migration 0011: v0.6.0 Hay Day Overhaul & Free Placement
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Do NOT run automatically on Supabase Production without backup & review.
--
-- Features added:
--   1. Starter furniture items in public.items + safe backfill into
--      public.decorations (ON CONFLICT DO NOTHING) so ALL 9 HouseScene items
--      persist coordinates, rotation, and flip without INSUFFICIENT_ITEM error.
--   2. prod_pork item for Pig Pasture & updated balanced economy prices.
--   3. public.world_buildings table (RLS enabled, Realtime enabled) for
--      free-placement factories, 4 separate animal pens, and garden decor.
--   4. Atomic RPCs with advisory locks & idempotency:
--      buy_world_building, place_world_building, store_world_building.
--   5. Updated save_decoration_layout (adds optional p_rotation).
--   6. Updated harvest_plot (Hay Day seed-return loop prevents soft-locks).
--   7. Updated interact_farm_animal (supports feed_poultry/feed_cattle + fallback).
--   8. Backward-compatible get_couple_bootstrap adding 'world_buildings'.
--   9. Strict EXECUTE REVOKE/GRANT allowlist matching migration 0010.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CATALOG ADDITIONS (Idempotent UPSERTs)
-- ----------------------------------------------------------------------------
insert into public.items (id, name_vi, category, buy_price, sell_price, unlock_level, description_vi, sort_order) values
  ('prod_pork', 'Thịt Heo Tươi', 'animal_product', 0, 95, 4, 'Thịt heo sạch từ chuồng heo hồng.', 53),
  ('deco_table_wood', 'Bàn Trà Gỗ', 'furniture', 90, 25, 1, 'Bàn trà gỗ ấm áp cho phòng khách.', 143),
  ('deco_bed_cozy', 'Giường Ngủ Ấm Áp', 'furniture', 180, 55, 1, 'Giường đôi êm dịu cho cả hai.', 144),
  ('deco_wardrobe_wood', 'Tủ Quần Áo Gỗ', 'furniture', 130, 40, 1, 'Tủ gỗ lưu trữ phụ kiện thú cưng.', 145),
  ('deco_kitchen_mini', 'Quầy Bếp Bánh Nhỏ', 'furniture', 160, 48, 1, 'Góc bếp nhỏ thơm mùi bánh mới.', 146),
  ('deco_food_bowl', 'Bát Ăn Trong Nhà', 'furniture', 40, 12, 1, 'Bát ăn gốm xinh xắn cho thú cưng.', 147),
  ('deco_pet_ball', 'Bóng Đồ Chơi', 'furniture', 35, 10, 1, 'Quả bóng nảy vui nhộn trong phòng.', 148)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  category = excluded.category,
  buy_price = excluded.buy_price,
  sell_price = excluded.sell_price,
  unlock_level = excluded.unlock_level,
  description_vi = excluded.description_vi,
  sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- 2. SAFE STARTER HOUSE DECORATIONS BACKFILL (ON CONFLICT DO NOTHING)
-- ----------------------------------------------------------------------------
create or replace function public._ensure_house_starter_decor(p_couple_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.decorations (couple_id, item_id, room, slot_index, pos_x, pos_y, rotation, flipped)
  values
    (p_couple_id, 'deco_sofa_cloud',    'living_room', 0, 320, 410, 0, false),
    (p_couple_id, 'deco_table_wood',    'living_room', 1, 320, 505, 0, false),
    (p_couple_id, 'deco_lamp_moon',     'living_room', 2, 165, 445, 0, false),
    (p_couple_id, 'deco_bed_cozy',      'living_room', 3, 785, 345, 0, false),
    (p_couple_id, 'deco_wardrobe_wood', 'living_room', 4, 615, 265, 0, false),
    (p_couple_id, 'deco_kitchen_mini',  'living_room', 5, 245, 260, 0, false),
    (p_couple_id, 'deco_pet_bed',       'pet_room',    6, 685, 525, 0, false),
    (p_couple_id, 'deco_food_bowl',     'pet_room',    7, 410, 280, 0, false),
    (p_couple_id, 'deco_pet_ball',      'pet_room',    8, 540, 465, 0, false)
  on conflict (couple_id, room, slot_index) do nothing;
end;
$$;

do $$
declare
  v_cid uuid;
begin
  for v_cid in select id from public.couples loop
    perform public._ensure_house_starter_decor(v_cid);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 3. WORLD BUILDINGS TABLE (Free-placement factories, 4 pens, garden decor)
-- ----------------------------------------------------------------------------
create table if not exists public.world_buildings (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  building_key text not null,
  category text not null check (category in ('factory', 'pen', 'decor')),
  status text not null default 'inventory' check (status in ('placed', 'inventory')),
  world_x numeric(8,2) not null default 960,
  world_y numeric(8,2) not null default 704,
  footprint_w numeric(6,2) not null default 96 check (footprint_w >= 32 and footprint_w <= 512),
  footprint_h numeric(6,2) not null default 64 check (footprint_h >= 32 and footprint_h <= 512),
  rotation numeric(6,2) not null default 0,
  flipped boolean not null default false,
  level integer not null default 1 check (level between 1 and 5),
  essential boolean not null default false,
  placed_by uuid references public.profiles(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_world_buildings_couple_id on public.world_buildings (couple_id);

drop trigger if exists tr_world_buildings_updated_at on public.world_buildings;
create trigger tr_world_buildings_updated_at
  before update on public.world_buildings
  for each row execute function public.tg_set_updated_at();

alter table public.world_buildings enable row level security;

drop policy if exists "world_buildings_select_member" on public.world_buildings;
create policy "world_buildings_select_member"
  on public.world_buildings for select to authenticated
  using (public.is_active_couple_member(couple_id));

-- Add world_buildings to Supabase Realtime publication safely
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.world_buildings;
  end if;
exception when duplicate_object then
  null;
end $$;

-- Backfill starter buildings idempotently (only runs when couple has 0 rows yet)
create or replace function public._ensure_world_buildings(p_couple_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.world_buildings where couple_id = p_couple_id) then
    return;
  end if;

  insert into public.world_buildings (
    couple_id, building_key, category, status, world_x, world_y, footprint_w, footprint_h, rotation, flipped, level, essential
  ) values
    -- 4 separate animal pens
    (p_couple_id, 'chicken_coop',  'pen',     'placed', 1280, 256, 256, 160, 0, false, 1, true),
    (p_couple_id, 'cow_pasture',   'pen',     'placed', 1632, 256, 256, 160, 0, false, 1, true),
    (p_couple_id, 'sheep_pasture', 'pen',     'placed', 1280, 480, 256, 160, 0, false, 1, true),
    (p_couple_id, 'pig_pasture',   'pen',     'placed', 1632, 480, 256, 160, 0, false, 1, true),
    -- 4 factories
    (p_couple_id, 'feed_mill',     'factory', 'placed', 1216, 736, 128, 96,  0, false, 1, true),
    (p_couple_id, 'bakery',        'factory', 'placed', 1440, 736, 128, 96,  0, false, 1, true),
    (p_couple_id, 'dairy',         'factory', 'placed', 1632, 736, 128, 96,  0, false, 1, true),
    (p_couple_id, 'jam',           'factory', 'placed', 1824, 736, 128, 96,  0, false, 1, true),
    -- Starter garden decor
    (p_couple_id, 'deco_arch_flower', 'decor', 'placed', 640, 1248, 96, 64, 0, false, 1, false),
    (p_couple_id, 'deco_flower_bed',  'decor', 'placed', 928, 736,  80, 64, 0, false, 1, false);
end;
$$;

do $$
declare
  v_cid uuid;
begin
  for v_cid in select id from public.couples loop
    perform public._ensure_world_buildings(v_cid);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 4. ADVISORY LOCK HELPER FOR FREE-BUILD LAYOUT
-- ----------------------------------------------------------------------------
create or replace function public._lock_world_layout(p_couple_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  select pg_advisory_xact_lock(hashtextextended('tg:layout:' || coalesce(p_couple_id::text, ''), 0));
$$;

-- ----------------------------------------------------------------------------
-- 5. FREE-BUILD RPCs (buy_world_building, place_world_building, store_world_building)
-- ----------------------------------------------------------------------------
create or replace function public.buy_world_building(
  p_couple_id uuid,
  p_building_key text,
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
  v_cost bigint;
  v_unlock_lv integer := 1;
  v_cat text;
  v_fw numeric;
  v_fh numeric;
  v_couple public.couples;
  v_building public.world_buildings;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001'; end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  -- Server-authoritative build catalog (prices & unlock levels match economyConfig.ts)
  case p_building_key
    when 'cow_pasture'        then v_cat := 'pen';     v_cost := 220; v_unlock_lv := 2; v_fw := 256; v_fh := 160;
    when 'sheep_pasture'      then v_cat := 'pen';     v_cost := 260; v_unlock_lv := 3; v_fw := 256; v_fh := 160;
    when 'pig_pasture'        then v_cat := 'pen';     v_cost := 300; v_unlock_lv := 4; v_fw := 256; v_fh := 160;
    when 'bakery'             then v_cat := 'factory'; v_cost := 240; v_unlock_lv := 2; v_fw := 128; v_fh := 96;
    when 'dairy'              then v_cat := 'factory'; v_cost := 380; v_unlock_lv := 3; v_fw := 128; v_fh := 96;
    when 'jam'                then v_cat := 'factory'; v_cost := 520; v_unlock_lv := 4; v_fw := 128; v_fh := 96;
    when 'deco_bench_wood'    then v_cat := 'decor';   v_cost := 120; v_unlock_lv := 1; v_fw := 88;  v_fh := 56;
    when 'deco_lantern_garden' then v_cat := 'decor';  v_cost := 90;  v_unlock_lv := 1; v_fw := 64;  v_fh := 56;
    when 'deco_flower_bed'    then v_cat := 'decor';   v_cost := 70;  v_unlock_lv := 1; v_fw := 88;  v_fh := 64;
    when 'deco_fruit_tree'    then v_cat := 'decor';   v_cost := 110; v_unlock_lv := 1; v_fw := 80;  v_fh := 64;
    when 'deco_arch_flower'   then v_cat := 'decor';   v_cost := 220; v_unlock_lv := 2; v_fw := 110; v_fh := 68;
    when 'deco_fountain'      then v_cat := 'decor';   v_cost := 240; v_unlock_lv := 2; v_fw := 100; v_fh := 88;
    when 'deco_swing'         then v_cat := 'decor';   v_cost := 190; v_unlock_lv := 2; v_fw := 96;  v_fh := 72;
    when 'deco_tent'          then v_cat := 'decor';   v_cost := 220; v_unlock_lv := 3; v_fw := 120; v_fh := 96;
    else raise exception 'INVALID_BUILDING: Công trình không hợp lệ.' using errcode = 'P0001';
  end case;

  select * into v_couple from public.couples where id = p_couple_id for update;
  if v_couple.level < v_unlock_lv then
    raise exception 'LEVEL_LOCKED: Cần đạt cấp % để mua công trình này.', v_unlock_lv using errcode = 'P0001';
  end if;

  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -v_cost, 0, 25, 'buy_world_building_' || p_building_key, v_key
  );

  insert into public.world_buildings (
    couple_id, building_key, category, status, world_x, world_y, footprint_w, footprint_h, rotation, flipped, level, essential, placed_by
  ) values (
    p_couple_id, p_building_key, v_cat, 'inventory', 960, 704, v_fw, v_fh, 0, false, 1, false, v_uid
  )
  returning * into v_building;

  v_res := jsonb_build_object(
    'building', to_jsonb(v_building),
    'couple', to_jsonb(v_couple),
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'buy_world_building', v_res);
  return v_res;
end;
$$;

create or replace function public.place_world_building(
  p_couple_id uuid,
  p_building_id uuid,
  p_world_x numeric,
  p_world_y numeric,
  p_rotation numeric default 0,
  p_flipped boolean default false,
  p_idempotency_key text default null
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
  v_b public.world_buildings;
  v_other public.world_buildings;
  v_rot numeric;
  v_fw numeric;
  v_fh numeric;
  v_ofw numeric;
  v_ofh numeric;
  v_sx numeric;
  v_sy numeric;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);

  if v_key is not null then
    perform public._lock_idempotency(v_uid, v_key);
    v_prev := public._check_idempotency(v_uid, v_key);
    if v_prev is not null then return v_prev; end if;
  end if;

  if p_world_x is null or p_world_y is null or p_world_x = 'NaN'::numeric or p_world_y = 'NaN'::numeric then
    raise exception 'INVALID_COORDS: Tọa độ không hợp lệ.' using errcode = 'P0001';
  end if;

  -- Serialize layout placement per couple to prevent simultaneous overlaps
  perform public._lock_world_layout(p_couple_id);

  select * into v_b
  from public.world_buildings
  where id = p_building_id and couple_id = p_couple_id
  for update;

  if not found then
    raise exception 'BUILDING_NOT_FOUND: Không tìm thấy công trình.' using errcode = 'P0002';
  end if;

  v_rot := (((round(coalesce(p_rotation, 0) / 90.0) * 90)::int % 360) + 360) % 360;
  v_sx := round(p_world_x / 32.0) * 32;
  v_sy := round(p_world_y / 32.0) * 32;

  if v_rot in (90, 270) then
    v_fw := v_b.footprint_h;
    v_fh := v_b.footprint_w;
  else
    v_fw := v_b.footprint_w;
    v_fh := v_b.footprint_h;
  end if;

  -- Map bounds validation (YARD_WIDTH=2000, YARD_HEIGHT=1360, margin=48)
  if v_sx - v_fw * 0.5 < 48 or v_sx + v_fw * 0.5 > 1952
    or v_sy - v_fh * 0.5 < 48 or v_sy + v_fh * 0.5 > 1312 then
    raise exception 'OUT_OF_BOUNDS: Không thể đặt công trình ngoài bản đồ.' using errcode = 'P0001';
  end if;

  -- Check overlap with other placed buildings
  for v_other in
    select * from public.world_buildings
    where couple_id = p_couple_id and status = 'placed' and id <> p_building_id
  loop
    if v_other.rotation in (90, 270) then
      v_ofw := v_other.footprint_h;
      v_ofh := v_other.footprint_w;
    else
      v_ofw := v_other.footprint_w;
      v_ofh := v_other.footprint_h;
    end if;

    if abs(v_sx - v_other.world_x) < (v_fw + v_ofw) * 0.5 + 4
      and abs(v_sy - v_other.world_y) < (v_fh + v_ofh) * 0.5 + 4 then
      raise exception 'BUILDING_OVERLAP: Vị trí đang chồng lên công trình khác.' using errcode = 'P0001';
    end if;
  end loop;

  update public.world_buildings
  set
    status = 'placed',
    world_x = v_sx,
    world_y = v_sy,
    rotation = v_rot,
    flipped = coalesce(p_flipped, false),
    placed_by = v_uid
  where id = p_building_id
  returning * into v_b;

  v_res := jsonb_build_object(
    'building', to_jsonb(v_b),
    'server_time', timezone('utc', now())
  );

  if v_key is not null then
    perform public._save_idempotency(p_couple_id, v_uid, v_key, 'place_world_building', v_res);
  end if;
  return v_res;
end;
$$;

create or replace function public.store_world_building(
  p_couple_id uuid,
  p_building_id uuid,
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
  v_b public.world_buildings;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001'; end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_b
  from public.world_buildings
  where id = p_building_id and couple_id = p_couple_id
  for update;

  if not found then raise exception 'BUILDING_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_b.essential then
    raise exception 'ESSENTIAL_BUILDING: Công trình thiết yếu không thể cất vào kho.' using errcode = 'P0001';
  end if;

  update public.world_buildings
  set status = 'inventory', placed_by = v_uid
  where id = p_building_id
  returning * into v_b;

  v_res := jsonb_build_object(
    'building', to_jsonb(v_b),
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'store_world_building', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. UPGRADE save_decoration_layout (adds optional p_rotation + starter support)
-- ----------------------------------------------------------------------------
drop function if exists public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text);

create or replace function public.save_decoration_layout(
  p_couple_id uuid,
  p_room text,
  p_item_id text,
  p_slot_index integer,
  p_pos_x numeric,
  p_pos_y numeric,
  p_flipped boolean default false,
  p_idempotency_key text default null,
  p_rotation numeric default 0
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
  v_safe_rot numeric;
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
  v_safe_rot := (((round(coalesce(p_rotation, 0) / 90.0) * 90)::int % 360) + 360) % 360;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.category not in ('furniture', 'decoration') then
    raise exception 'INVALID_DECORATION: Vật phẩm trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  perform public._lock_decoration_slot(p_couple_id, p_room, p_slot_index);

  -- Ensure starter house furniture rows exist so moving default furniture never charges inventory
  if p_room in ('living_room', 'pet_room') then
    perform public._ensure_house_starter_decor(p_couple_id);
  end if;

  select * into v_existing
  from public.decorations
  where couple_id = p_couple_id and room = p_room and slot_index = p_slot_index
  for update;

  if found and v_existing.item_id = p_item_id then
    update public.decorations
    set
      pos_x = v_safe_x,
      pos_y = v_safe_y,
      rotation = v_safe_rot,
      flipped = coalesce(p_flipped, false),
      placed_by = v_user
    where id = v_existing.id
    returning * into v_deco;
  else
    v_tx_key := coalesce(v_key, 'layout_' || gen_random_uuid()::text);
    perform public._lock_inventory_pair(
      p_couple_id,
      p_item_id,
      case when found and v_existing.item_id <> p_item_id then v_existing.item_id else null end
    );

    v_inv_qty := public._adjust_inventory(
      p_couple_id, v_user, p_item_id, -1,
      'place_decoration_layout', v_tx_key
    );

    if found and v_existing.item_id <> p_item_id then
      v_refunded_item := v_existing.item_id;
      v_refunded_qty := public._adjust_inventory(
        p_couple_id, v_user, v_existing.item_id, 1,
        'refund_replaced_decor', v_tx_key
      );
    end if;

    insert into public.decorations (couple_id, item_id, room, slot_index, pos_x, pos_y, rotation, flipped, placed_by)
    values (p_couple_id, p_item_id, p_room, p_slot_index, v_safe_x, v_safe_y, v_safe_rot, coalesce(p_flipped, false), v_user)
    on conflict (couple_id, room, slot_index) do update set
      item_id = excluded.item_id,
      pos_x = excluded.pos_x,
      pos_y = excluded.pos_y,
      rotation = excluded.rotation,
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

-- ----------------------------------------------------------------------------
-- 7. UPGRADE harvest_plot (Hay Day seed-return loop: crops + replacement seeds)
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
  v_seeds_return integer := 2;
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

  update public.farm_plots
  set crop_id = null, planted_by = null, planted_at = null, watered_at = null, fertilized_at = null, ready_at = null
  where id = p_plot_id
  returning * into v_plot;

  update public.farms set total_harvests = total_harvests + 1 where id = v_plot.farm_id;

  v_inv_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.harvest_item_id, v_yield, 'harvest_crop', p_idempotency_key);
  -- Return replacement seeds so the farming loop never soft-locks!
  v_seed_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.seed_item_id, v_seeds_return, 'harvest_seed_return', p_idempotency_key);

  v_couple := public._adjust_couple_economy(v_plot.couple_id, v_uid, 8, 1, v_crop.xp_reward, 'harvest_' || v_crop.id, p_idempotency_key);

  perform public._progress_mission(v_plot.couple_id, 'harvest_crop', 1);
  perform public._progress_mission(v_plot.couple_id, 'weekly_harvest', 1);
  perform public._unlock_achievement(v_plot.couple_id, 'first_harvest', 'Mùa Gặt Đầu Tiên', 'Thu hoạch nông sản đầu tiên cùng nhau!');
  perform public._emit_event(
    v_plot.couple_id, v_uid, 'crop_harvested',
    jsonb_build_object('crop_id', v_crop.id, 'yield', v_yield, 'seeds_returned', v_seeds_return),
    'Đã thu hoạch nông sản!',
    'Thu hoạch được ' || v_yield || ' ' || v_crop.name_vi || ' (+' || v_seeds_return || ' hạt giống)!',
    'harvest:' || p_plot_id::text || ':' || to_char(v_now, 'YYYY-MM-DD HH24:MI')
  );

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

-- ----------------------------------------------------------------------------
-- 8. UPGRADE interact_farm_animal (supports feed_poultry / feed_cattle + fallback)
-- ----------------------------------------------------------------------------
drop function if exists public.interact_farm_animal(uuid, text, text);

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
    v_expected_feed := case when v_a.species in ('chicken', 'duck') then 'feed_poultry' else 'feed_cattle' end;
    select coalesce(quantity, 0) into v_feed_qty
    from public.inventories
    where couple_id = v_a.couple_id and item_id = v_expected_feed
    for update;

    if v_feed_qty > 0 then
      v_inv_qty := public._adjust_inventory(v_a.couple_id, v_uid, v_expected_feed, -1, 'feed_animal', p_idempotency_key);
      v_out_item := v_expected_feed;
      select * into v_couple from public.couples where id = v_a.couple_id;
    else
      -- Fallback coin feed so players never soft-lock if Feed Mill is empty
      v_couple := public._adjust_couple_economy(v_a.couple_id, v_uid, -12, 0, 4, 'feed_animal_coins', p_idempotency_key);
    end if;

    update public.farm_animals
    set
      fed_at = v_now,
      product_ready_at = coalesce(product_ready_at, v_now + make_interval(secs => v_a.production_seconds)),
      happiness = least(100, happiness + 10)
    where id = p_animal_id
    returning * into v_a;
  elsif p_action = 'collect' then
    if v_a.product_ready_at is null or v_now < v_a.product_ready_at then
      raise exception 'PRODUCT_NOT_READY: Sản phẩm chuồng trại chưa sẵn sàng.' using errcode = 'P0001';
    end if;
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

-- ----------------------------------------------------------------------------
-- 9. BACKWARD-COMPATIBLE get_couple_bootstrap (adds world_buildings + ensures starter rows)
-- ----------------------------------------------------------------------------
create or replace function public.get_couple_bootstrap(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_member_status text;
  v_now timestamptz := timezone('utc', now());
  v_pet_rec public.pets;
  v_couple public.couples;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: Vui lòng đăng nhập lại.' using errcode = '28000';
  end if;

  select status into v_member_status
  from public.couple_members
  where couple_id = p_couple_id
    and user_id = v_uid
    and status in ('pending_confirm', 'active')
  limit 1;

  if v_member_status is null then
    raise exception 'FORBIDDEN: Bạn không thuộc không gian cặp đôi này.' using errcode = '42501';
  end if;

  select * into v_couple from public.couples where id = p_couple_id;

  -- Strictly scoped read-only payload for pending_confirm members (preserves 0010 security!)
  if v_member_status = 'pending_confirm' then
    return jsonb_build_object(
      'server_time', v_now,
      'pending_confirmation', true,
      'couple', jsonb_build_object(
        'id', v_couple.id,
        'name', v_couple.name,
        'love_start_date', v_couple.love_start_date,
        'coins', 0,
        'hearts', 0,
        'level', v_couple.level,
        'xp', 0,
        'streak_count', 0,
        'last_streak_date', null,
        'house_theme', v_couple.house_theme,
        'created_by', v_couple.created_by,
        'created_at', v_couple.created_at,
        'updated_at', v_couple.updated_at
      ),
      'members', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', cm.id,
            'couple_id', cm.couple_id,
            'user_id', cm.user_id,
            'role', cm.role,
            'status', cm.status,
            'nickname', cm.nickname,
            'owner_confirmed', cm.owner_confirmed,
            'partner_confirmed', cm.partner_confirmed,
            'joined_at', cm.joined_at,
            'profile', jsonb_build_object(
              'id', p.id,
              'display_name', p.display_name,
              'avatar_key', p.avatar_key,
              'bio', '',
              'birthday', null
            )
          ) order by cm.joined_at asc
        )
        from public.couple_members cm
        left join public.profiles p on p.id = cm.user_id
        where cm.couple_id = p_couple_id and cm.status in ('pending_confirm', 'active')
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
      'world_buildings', '[]'::jsonb,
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

  -- Active couple member bootstrap
  perform public._ensure_missions(p_couple_id);
  perform public._ensure_farm_factories(p_couple_id);
  perform public._ensure_house_starter_decor(p_couple_id);
  perform public._ensure_world_buildings(p_couple_id);

  for v_pet_rec in select * from public.pets where couple_id = p_couple_id loop
    perform public._sync_pet_stats_row(v_pet_rec);
  end loop;

  return jsonb_build_object(
    'server_time', v_now,
    'couple', to_jsonb(v_couple),
    'members', coalesce((
      select jsonb_agg(to_jsonb(cm) || jsonb_build_object('profile', to_jsonb(p)) order by cm.joined_at asc)
      from public.couple_members cm
      left join public.profiles p on p.id = cm.user_id
      where cm.couple_id = p_couple_id and cm.status in ('pending_confirm', 'active')
    ), '[]'::jsonb),
    'pets', coalesce((select jsonb_agg(to_jsonb(pt) order by pt.created_at asc) from public.pets pt where pt.couple_id = p_couple_id), '[]'::jsonb),
    'farm', (select to_jsonb(f) from public.farms f where f.couple_id = p_couple_id limit 1),
    'farm_plots', coalesce((select jsonb_agg(to_jsonb(fp) order by fp.plot_index asc) from public.farm_plots fp where fp.couple_id = p_couple_id), '[]'::jsonb),
    'farm_animals', coalesce((select jsonb_agg(to_jsonb(fa) order by fa.created_at asc) from public.farm_animals fa where fa.couple_id = p_couple_id), '[]'::jsonb),
    'farm_factories', coalesce((select jsonb_agg(to_jsonb(ff) order by ff.factory_id asc) from public.farm_factories ff where ff.couple_id = p_couple_id), '[]'::jsonb),
    'factory_jobs', coalesce((select jsonb_agg(to_jsonb(fj) order by fj.ready_at asc) from public.factory_jobs fj where fj.couple_id = p_couple_id and fj.status = 'queued'), '[]'::jsonb),
    'fish_collection', coalesce((select jsonb_agg(to_jsonb(fc) order by fc.fish_id asc) from public.fish_collection fc where fc.couple_id = p_couple_id), '[]'::jsonb),
    'shared_memories', coalesce((select jsonb_agg(to_jsonb(sm) order by sm.unlocked_at desc) from (select * from public.shared_memories where couple_id = p_couple_id order by unlocked_at desc limit 30) sm), '[]'::jsonb),
    'recent_events', coalesce((select jsonb_agg(to_jsonb(ge) order by ge.created_at desc) from (select * from public.game_events where couple_id = p_couple_id order by created_at desc limit 20) ge), '[]'::jsonb),
    'world_buildings', coalesce((select jsonb_agg(to_jsonb(wb) order by wb.created_at asc) from public.world_buildings wb where wb.couple_id = p_couple_id), '[]'::jsonb),
    'inventories', coalesce((select jsonb_agg(to_jsonb(iv)) from public.inventories iv where iv.couple_id = p_couple_id and iv.quantity > 0), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at asc) from public.orders o where o.couple_id = p_couple_id and o.status = 'open'), '[]'::jsonb),
    'buildings', coalesce((select jsonb_agg(to_jsonb(b)) from public.buildings b where b.couple_id = p_couple_id), '[]'::jsonb),
    'decorations', coalesce((select jsonb_agg(to_jsonb(d)) from public.decorations d where d.couple_id = p_couple_id), '[]'::jsonb),
    'missions', coalesce((select jsonb_agg(to_jsonb(m) order by m.scope asc, m.mission_key asc) from public.daily_missions m where m.couple_id = p_couple_id and m.period_key in (to_char(v_now, 'YYYY-MM-DD'), to_char(v_now, 'IYYY-"W"IW'))), '[]'::jsonb),
    'achievements', coalesce((select jsonb_agg(to_jsonb(ac) order by ac.unlocked_at desc) from public.achievements ac where ac.couple_id = p_couple_id), '[]'::jsonb),
    'moods', coalesce((select jsonb_agg(to_jsonb(md)) from public.moods md where md.couple_id = p_couple_id), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(to_jsonb(msg) order by msg.created_at desc) from (select * from public.messages where couple_id = p_couple_id order by created_at desc limit 40) msg), '[]'::jsonb),
    'diaries', coalesce((select jsonb_agg(to_jsonb(dr) order by dr.memory_date desc, dr.created_at desc) from (select * from public.diaries where couple_id = p_couple_id order by memory_date desc, created_at desc limit 40) dr), '[]'::jsonb),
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
    'notifications', coalesce((select jsonb_agg(to_jsonb(nt) order by nt.created_at desc) from (select * from public.notifications where couple_id = p_couple_id and recipient_id = v_uid order by created_at desc limit 20) nt), '[]'::jsonb),
    'catalog', jsonb_build_object(
      'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order asc) from public.items i), '[]'::jsonb),
      'crops', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order asc) from public.crops c), '[]'::jsonb),
      'recipes', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order asc) from public.recipes r), '[]'::jsonb),
      'questions', coalesce((select jsonb_agg(to_jsonb(q) order by q.sort_order asc) from public.couple_questions q), '[]'::jsonb)
    )
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 10. STRICT EXECUTE PERMISSIONS (REVOKE PUBLIC/anon/authenticated, explicit GRANT)
-- ----------------------------------------------------------------------------
revoke all on function public._ensure_house_starter_decor(uuid) from public, anon, authenticated;
revoke all on function public._ensure_world_buildings(uuid) from public, anon, authenticated;
revoke all on function public._lock_world_layout(uuid) from public, anon, authenticated;
revoke all on function public.buy_world_building(uuid, text, text) from public, anon, authenticated;
revoke all on function public.place_world_building(uuid, uuid, numeric, numeric, numeric, boolean, text) from public, anon, authenticated;
revoke all on function public.store_world_building(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text, numeric) from public, anon, authenticated;
revoke all on function public.harvest_plot(uuid, text) from public, anon, authenticated;
revoke all on function public.interact_farm_animal(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.get_couple_bootstrap(uuid) from public, anon, authenticated;

grant execute on function public.buy_world_building(uuid, text, text) to authenticated;
grant execute on function public.place_world_building(uuid, uuid, numeric, numeric, numeric, boolean, text) to authenticated;
grant execute on function public.store_world_building(uuid, uuid, text) to authenticated;
grant execute on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text, numeric) to authenticated;
grant execute on function public.harvest_plot(uuid, text) to authenticated;
grant execute on function public.interact_farm_animal(uuid, text, text, text) to authenticated;
grant execute on function public.get_couple_bootstrap(uuid) to authenticated;
