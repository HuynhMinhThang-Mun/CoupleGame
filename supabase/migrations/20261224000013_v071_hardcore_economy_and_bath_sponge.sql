-- ============================================================================
-- TOGETHER GARDEN — Migration 0013: v0.7.1 Hardcore Economy, Craft-Only Feed,
-- Limited-Use Bath Sponge & Tougher Daily/Weekly Missions
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Do NOT run automatically on Supabase Production without backup & review.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMN: SHARED BATH SPONGE USES
-- ----------------------------------------------------------------------------
alter table public.couples
  add column if not exists bath_sponge_uses integer not null default 5 check (bath_sponge_uses >= 0);

-- ----------------------------------------------------------------------------
-- 2. CATALOG UPDATES (Craft-only feed buy_price=0 + Bath Sponge item)
-- ----------------------------------------------------------------------------
insert into public.items (id, name_vi, category, buy_price, sell_price, unlock_level, description_vi, sort_order) values
  ('feed_poultry',      'Cám Gà Vàng',                  'crafted',  0,   14, 1, 'Chỉ chế biến tại Máy Xay Cám (không bán).', 60),
  ('feed_cattle',       'Cám Bò Sữa',                   'crafted',  0,   20, 1, 'Chỉ chế biến tại Máy Xay Cám (không bán).', 61),
  ('tool_bath_sponge',  'Bông Tắm Bong Bóng (5 lượt)',  'pet_care', 120, 0,  1, 'Bông tắm dùng chung cho 5 lượt tắm thú cưng.', 89)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  category = excluded.category,
  buy_price = excluded.buy_price,
  sell_price = excluded.sell_price,
  unlock_level = excluded.unlock_level,
  description_vi = excluded.description_vi,
  sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- 3. UPGRADE COSTS RAISED TO 1,000 - 2,000+ XU
-- ----------------------------------------------------------------------------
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

  -- v0.7.1: Lv1->2: 1000, Lv2->3: 1500, Lv3->4: 2000...
  v_cost := 1000 + greatest(0, v_cur_lv - 1) * 500;
  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -v_cost, 0, 50, 'upgrade_storage_' || p_storage_type, v_key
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

  -- v0.7.1: Lv1->2: 1000, Lv2->3: 2000, Lv3->4: 3000...
  v_cost := 1000 * v_b.level;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 2, 65, 'upgrade_' || p_building_type, p_idempotency_key);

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

  -- v0.7.1: 2->3: 1000, 3->4: 1500, 4->5: 2000
  v_cost := 1000 + greatest(0, v_f.slot_count - 2) * 500;
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 0, 40, 'upgrade_factory_slots_' || p_factory_id, p_idempotency_key);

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
    select * into v_couple from public.couples where id = p_couple_id;
    return jsonb_build_object('factory', to_jsonb(v_f), 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  end if;

  case p_factory_id
    when 'feed_mill' then v_cost := 0;
    when 'bakery'    then v_cost := 1000;
    when 'dairy'     then v_cost := 1500;
    when 'jam'       then v_cost := 2000;
    else raise exception 'INVALID_FACTORY' using errcode = 'P0001';
  end case;

  if v_cost > 0 then
    v_couple := public._adjust_couple_economy(p_couple_id, v_uid, -v_cost, 0, 50, 'build_factory_' || p_factory_id, p_idempotency_key);
  else
    select * into v_couple from public.couples where id = p_couple_id;
  end if;

  update public.farm_factories
  set is_built = true, built_at = timezone('utc', now())
  where id = v_f.id
  returning * into v_f;

  v_res := jsonb_build_object('factory', to_jsonb(v_f), 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'build_factory', v_res);
  return v_res;
end;
$$;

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

  case p_building_key
    when 'cow_pasture'         then v_cat := 'pen';     v_cost := 1000; v_unlock_lv := 2; v_fw := 256; v_fh := 160;
    when 'sheep_pasture'       then v_cat := 'pen';     v_cost := 1400; v_unlock_lv := 3; v_fw := 256; v_fh := 160;
    when 'pig_pasture'         then v_cat := 'pen';     v_cost := 1800; v_unlock_lv := 4; v_fw := 256; v_fh := 160;
    when 'bakery'              then v_cat := 'factory'; v_cost := 1000; v_unlock_lv := 2; v_fw := 128; v_fh := 96;
    when 'dairy'               then v_cat := 'factory'; v_cost := 1500; v_unlock_lv := 3; v_fw := 128; v_fh := 96;
    when 'jam'                 then v_cat := 'factory'; v_cost := 2000; v_unlock_lv := 4; v_fw := 128; v_fh := 96;
    when 'deco_bench_wood'     then v_cat := 'decor';   v_cost := 120;  v_unlock_lv := 1; v_fw := 88;  v_fh := 56;
    when 'deco_lantern_garden' then v_cat := 'decor';   v_cost := 90;   v_unlock_lv := 1; v_fw := 64;  v_fh := 56;
    when 'deco_flower_bed'     then v_cat := 'decor';   v_cost := 70;   v_unlock_lv := 1; v_fw := 88;  v_fh := 64;
    when 'deco_fruit_tree'     then v_cat := 'decor';   v_cost := 110;  v_unlock_lv := 1; v_fw := 80;  v_fh := 64;
    when 'deco_arch_flower'    then v_cat := 'decor';   v_cost := 220;  v_unlock_lv := 2; v_fw := 110; v_fh := 68;
    when 'deco_fountain'       then v_cat := 'decor';   v_cost := 240;  v_unlock_lv := 2; v_fw := 100; v_fh := 88;
    when 'deco_swing'          then v_cat := 'decor';   v_cost := 190;  v_unlock_lv := 2; v_fw := 96;  v_fh := 72;
    when 'deco_tent'           then v_cat := 'decor';   v_cost := 220;  v_unlock_lv := 3; v_fw := 120; v_fh := 96;
    else raise exception 'INVALID_BUILDING: Công trình không hợp lệ.' using errcode = 'P0001';
  end case;

  select * into v_couple from public.couples where id = p_couple_id for update;
  if v_couple.level < v_unlock_lv then
    raise exception 'LEVEL_LOCKED: Cần đạt cấp % để mua công trình này.', v_unlock_lv using errcode = 'P0001';
  end if;

  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -v_cost, 0, 50, 'buy_world_building_' || p_building_key, v_key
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

-- ----------------------------------------------------------------------------
-- 4. FIX ZERO-FEED BUG (STRICTLY NO COIN FALLBACK!) & CRAFT-ONLY FEED
-- ----------------------------------------------------------------------------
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
    if v_a.product_ready_at is not null then
      raise exception 'ALREADY_FED: Vật nuôi đã được cho ăn rồi!' using errcode = 'P0001';
    end if;

    v_expected_feed := case when v_a.species in ('chicken', 'duck') then 'feed_poultry' else 'feed_cattle' end;
    select coalesce(quantity, 0) into v_feed_qty
    from public.inventories
    where couple_id = v_a.couple_id and item_id = v_expected_feed
    for update;

    if coalesce(v_feed_qty, 0) < 1 then
      raise exception 'INSUFFICIENT_FEED: Đã hết thức ăn! Thức ăn chăn nuôi chỉ được chế biến tại Máy Xay Cám.'
        using errcode = 'P0001';
    end if;

    v_inv_qty := public._adjust_inventory(v_a.couple_id, v_uid, v_expected_feed, -1, 'feed_animal', p_idempotency_key);
    v_out_item := v_expected_feed;
    select * into v_couple from public.couples where id = v_a.couple_id;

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

-- ----------------------------------------------------------------------------
-- 5. BATH SPONGE RPC + ENFORCE IN perform_pet_action & buy_item
-- ----------------------------------------------------------------------------
create or replace function public.buy_bath_sponge(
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

  perform pg_advisory_xact_lock(hashtextextended('tg:bath_couple:' || p_couple_id::text, 0));

  select * into v_couple from public.couples where id = p_couple_id for update;
  if coalesce(v_couple.bath_sponge_uses, 0) + 5 > 20 then
    raise exception 'SPONGE_MAX_CAPACITY: Bông tắm đã đủ tối đa 20 lượt dự trữ.' using errcode = 'P0001';
  end if;

  v_couple := public._adjust_couple_economy(
    p_couple_id, v_uid, -120, 0, 10, 'buy_bath_sponge', v_key
  );

  update public.couples
  set bath_sponge_uses = least(20, coalesce(bath_sponge_uses, 0) + 5)
  where id = p_couple_id
  returning * into v_couple;

  v_res := jsonb_build_object(
    'couple', to_jsonb(v_couple),
    'bath_sponge_uses', v_couple.bath_sponge_uses,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'buy_bath_sponge', v_res);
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

  if p_item_id in ('feed_poultry', 'feed_cattle', 'feed_pig') then
    raise exception 'CRAFT_ONLY_FEED: Thức ăn chăn nuôi chỉ được chế biến tại Máy Xay Cám!' using errcode = 'P0001';
  end if;
  if p_item_id = 'tool_fishing_rod' then
    return public.buy_fishing_rod(p_couple_id, p_idempotency_key);
  end if;
  if p_item_id = 'tool_bath_sponge' then
    return public.buy_bath_sponge(p_couple_id, p_idempotency_key);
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
    -- v0.7.1: Requires shared Bath Sponge turn!
    perform pg_advisory_xact_lock(hashtextextended('tg:bath_couple:' || v_pet.couple_id::text, 0));
    select * into v_couple from public.couples where id = v_pet.couple_id for update;
    if coalesce(v_couple.bath_sponge_uses, 0) <= 0 then
      raise exception 'NO_BATH_SPONGE: Đã hết lượt bông tắm! Hãy mua thêm Bông Tắm tại Cửa hàng.'
        using errcode = 'P0001';
    end if;
    update public.couples
    set bath_sponge_uses = bath_sponge_uses - 1
    where id = v_pet.couple_id;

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

-- ----------------------------------------------------------------------------
-- 6. HARDER, CREATIVE FEED MILL RECIPES (matches src/game/core/catalogV3.ts)
-- ----------------------------------------------------------------------------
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
    -- Harder v0.7.1 Feed Mill recipes
    when 'mill_chicken_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 2; v_duration_sec := 45; v_coin_bonus := 16; v_xp := 14;
      v_ingredients := '[{"item_id":"crop_wheat","qty":2},{"item_id":"crop_corn","qty":2}]'::jsonb;
    when 'mill_corn_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 3; v_duration_sec := 75; v_coin_bonus := 26; v_xp := 20;
      v_ingredients := '[{"item_id":"crop_corn","qty":2},{"item_id":"crop_soybean","qty":2},{"item_id":"crop_carrot","qty":1}]'::jsonb;
    when 'mill_cow_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 2; v_duration_sec := 90; v_coin_bonus := 28; v_xp := 22;
      v_ingredients := '[{"item_id":"crop_wheat","qty":2},{"item_id":"crop_carrot","qty":2},{"item_id":"crop_soybean","qty":2}]'::jsonb;
    when 'mill_pig_premium_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 3; v_duration_sec := 105; v_coin_bonus := 36; v_xp := 26;
      v_ingredients := '[{"item_id":"crop_corn","qty":2},{"item_id":"crop_radish","qty":2},{"item_id":"crop_soybean","qty":2}]'::jsonb;
    when 'mill_flour' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'ing_flour'; v_out_qty := 2; v_duration_sec := 40; v_coin_bonus := 18; v_xp := 14;
      v_ingredients := '[{"item_id":"crop_wheat","qty":3}]'::jsonb;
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

-- ----------------------------------------------------------------------------
-- 7. TOUGHER DAILY & WEEKLY MISSIONS
-- ----------------------------------------------------------------------------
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
    (p_couple_id, 'care_pet',        'daily',  v_day,  'Chăm sóc thú cưng 8 lần',       8,  90,  5, 60),
    (p_couple_id, 'water_or_plant',  'daily',  v_day,  'Gieo trồng hoặc tưới cây 10 lần', 10, 85,  4, 55),
    (p_couple_id, 'harvest_crop',    'daily',  v_day,  'Thu hoạch nông sản 8 lần',      8,  110, 6, 75),
    (p_couple_id, 'fulfill_order',   'daily',  v_day,  'Giao 3 đơn hàng xe tải',        3,  150, 7, 100),
    (p_couple_id, 'craft_factory',   'daily',  v_day,  'Chế biến 4 món tại nhà máy',    4,  120, 6, 80),
    (p_couple_id, 'fish_catch',      'daily',  v_day,  'Câu 3 chú cá ở hồ sen',         3,  110, 5, 70),
    (p_couple_id, 'send_love_note',  'shared', v_day,  'Gửi 2 lời nhắn yêu thương',     2,  60,  8, 40),
    (p_couple_id, 'weekly_harvest',  'weekly', v_week, 'Thu hoạch 60 lần trong tuần',   60, 450, 20, 320),
    (p_couple_id, 'weekly_pet_care', 'weekly', v_week, 'Cùng chăm thú cưng 50 lần',     50, 480, 22, 340)
  on conflict (couple_id, mission_key, period_key) do nothing;
end;
$$;

-- Safely refresh targets on UNCLAIMED active missions for the current day/week
do $$
declare
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
  v_week text := to_char(timezone('utc', now()), 'IYYY-"W"IW');
begin
  update public.daily_missions set title_vi = 'Chăm sóc thú cưng 8 lần', target = 8, reward_coins = 90, reward_hearts = 5, reward_xp = 60 where claimed = false and period_key = v_day and mission_key = 'care_pet';
  update public.daily_missions set title_vi = 'Gieo trồng hoặc tưới cây 10 lần', target = 10, reward_coins = 85, reward_hearts = 4, reward_xp = 55 where claimed = false and period_key = v_day and mission_key = 'water_or_plant';
  update public.daily_missions set title_vi = 'Thu hoạch nông sản 8 lần', target = 8, reward_coins = 110, reward_hearts = 6, reward_xp = 75 where claimed = false and period_key = v_day and mission_key = 'harvest_crop';
  update public.daily_missions set title_vi = 'Giao 3 đơn hàng xe tải', target = 3, reward_coins = 150, reward_hearts = 7, reward_xp = 100 where claimed = false and period_key = v_day and mission_key = 'fulfill_order';
  update public.daily_missions set title_vi = 'Chế biến 4 món tại nhà máy', target = 4, reward_coins = 120, reward_hearts = 6, reward_xp = 80 where claimed = false and period_key = v_day and mission_key = 'craft_factory';
  update public.daily_missions set title_vi = 'Câu 3 chú cá ở hồ sen', target = 3, reward_coins = 110, reward_hearts = 5, reward_xp = 70 where claimed = false and period_key = v_day and mission_key = 'fish_catch';
  update public.daily_missions set title_vi = 'Gửi 2 lời nhắn yêu thương', target = 2, reward_coins = 60, reward_hearts = 8, reward_xp = 40 where claimed = false and period_key = v_day and mission_key = 'send_love_note';
  update public.daily_missions set title_vi = 'Thu hoạch 60 lần trong tuần', target = 60, reward_coins = 450, reward_hearts = 20, reward_xp = 320 where claimed = false and period_key = v_week and mission_key = 'weekly_harvest';
  update public.daily_missions set title_vi = 'Cùng chăm thú cưng 50 lần', target = 50, reward_coins = 480, reward_hearts = 22, reward_xp = 340 where claimed = false and period_key = v_week and mission_key = 'weekly_pet_care';
end $$;

-- ----------------------------------------------------------------------------
-- 8. STRICT EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
revoke all on function public._ensure_missions(uuid) from public, anon, authenticated;
revoke all on function public.upgrade_storage(uuid, text, text) from public, anon, authenticated;
revoke all on function public.upgrade_building(uuid, text, text) from public, anon, authenticated;
revoke all on function public.upgrade_factory_slots(uuid, text, text) from public, anon, authenticated;
revoke all on function public.build_factory(uuid, text, text) from public, anon, authenticated;
revoke all on function public.buy_world_building(uuid, text, text) from public, anon, authenticated;
revoke all on function public.interact_farm_animal(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.buy_bath_sponge(uuid, text) from public, anon, authenticated;
revoke all on function public.buy_item(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.perform_pet_action(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.start_factory_job(uuid, text, text, text) from public, anon, authenticated;

grant execute on function public.upgrade_storage(uuid, text, text) to authenticated;
grant execute on function public.upgrade_building(uuid, text, text) to authenticated;
grant execute on function public.upgrade_factory_slots(uuid, text, text) to authenticated;
grant execute on function public.build_factory(uuid, text, text) to authenticated;
grant execute on function public.buy_world_building(uuid, text, text) to authenticated;
grant execute on function public.interact_farm_animal(uuid, text, text, text) to authenticated;
grant execute on function public.buy_bath_sponge(uuid, text) to authenticated;
grant execute on function public.buy_item(uuid, text, integer, text) to authenticated;
grant execute on function public.perform_pet_action(uuid, text, text, text) to authenticated;
grant execute on function public.start_factory_job(uuid, text, text, text) to authenticated;
