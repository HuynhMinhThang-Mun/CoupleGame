-- ============================================================================
-- TOGETHER GARDEN — Migration 0017: v0.7.3 Hardcore Economy Rebalance
--   1. Factory recipes: heavier inputs (total 6..19; >5 on all, >10 on complex)
--      & ~60% lower coin_bonus (value comes from crafted goods, not free cash).
--   2. Kitchen/Workshop `public.recipes`: heavier inputs (10..17) & higher fee.
--   3. NPC Truck Orders (`_generate_balanced_order`): higher item quantities
--      and Hay Day-inspired pricing (0.78x..0.98x raw value + 0.08x crafted,
--      level bonus capped at +12%) — trading coins for XP & Hearts!
--   4. Direct Selling (`sell_item`): 100% coins, 0 XP (matches Hay Day RSS).
--   5. Daily/Weekly Missions & Minigames: ~35-45% lower coin payouts while
--      preserving Hearts/XP for couple bonding.
--   6. Safe downward repricing of existing OPEN orders & unclaimed missions.
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Do NOT run automatically on Supabase Production without backup & review.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. HEAVY FACTORY INPUTS (>5 / >10) & LOWER COIN BONUS (matches catalogV3.ts)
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

  -- v0.7.3: 20m .. 2h30m timers, heavy inputs (6..19), reduced coin bonus
  case p_recipe_id
    -- FEED MILL
    when 'mill_chicken_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 2; v_duration_sec := 1200; v_coin_bonus := 10; v_xp := 20;
      v_ingredients := '[{"item_id":"crop_wheat","qty":6},{"item_id":"crop_corn","qty":5}]'::jsonb;
    when 'mill_corn_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 3; v_duration_sec := 2400; v_coin_bonus := 16; v_xp := 32;
      v_ingredients := '[{"item_id":"crop_corn","qty":6},{"item_id":"crop_soybean","qty":6},{"item_id":"crop_carrot","qty":5}]'::jsonb;
    when 'mill_cow_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 2; v_duration_sec := 3000; v_coin_bonus := 18; v_xp := 36;
      v_ingredients := '[{"item_id":"crop_wheat","qty":6},{"item_id":"crop_carrot","qty":6},{"item_id":"crop_soybean","qty":5}]'::jsonb;
    when 'mill_pig_premium_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 3; v_duration_sec := 5400; v_coin_bonus := 24; v_xp := 48;
      v_ingredients := '[{"item_id":"crop_corn","qty":7},{"item_id":"crop_radish","qty":6},{"item_id":"crop_soybean","qty":6}]'::jsonb;
    when 'mill_flour' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'ing_flour'; v_out_qty := 2; v_duration_sec := 1500; v_coin_bonus := 10; v_xp := 22;
      v_ingredients := '[{"item_id":"crop_wheat","qty":8}]'::jsonb;

    -- BAKERY
    when 'bake_bread' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_bread'; v_out_qty := 1; v_duration_sec := 2100; v_coin_bonus := 26; v_xp := 34;
      v_ingredients := '[{"item_id":"crop_wheat","qty":8},{"item_id":"prod_egg","qty":3}]'::jsonb;
    when 'bake_biscuit' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_biscuit'; v_out_qty := 2; v_duration_sec := 1800; v_coin_bonus := 22; v_xp := 30;
      v_ingredients := '[{"item_id":"crop_wheat","qty":6},{"item_id":"prod_egg","qty":3},{"item_id":"crop_corn","qty":4}]'::jsonb;
    when 'bake_cake' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_cake'; v_out_qty := 1; v_duration_sec := 7200; v_coin_bonus := 55; v_xp := 68;
      v_ingredients := '[{"item_id":"crop_strawberry","qty":8},{"item_id":"prod_milk","qty":5},{"item_id":"prod_egg","qty":4}]'::jsonb;

    -- DAIRY
    when 'dairy_warm_milk' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_milk'; v_out_qty := 2; v_duration_sec := 1500; v_coin_bonus := 24; v_xp := 30;
      v_ingredients := '[{"item_id":"prod_milk","qty":6}]'::jsonb;
    when 'dairy_cheese' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_cheese'; v_out_qty := 1; v_duration_sec := 6300; v_coin_bonus := 48; v_xp := 56;
      v_ingredients := '[{"item_id":"prod_milk","qty":8}]'::jsonb;
    when 'dairy_butter' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_butter'; v_out_qty := 1; v_duration_sec := 2700; v_coin_bonus := 34; v_xp := 38;
      v_ingredients := '[{"item_id":"prod_milk","qty":6}]'::jsonb;

    -- JAM WORKSHOP
    when 'jam_sugar' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_sugar'; v_out_qty := 1; v_duration_sec := 2400; v_coin_bonus := 30; v_xp := 34;
      v_ingredients := '[{"item_id":"crop_sugarcane","qty":8}]'::jsonb;
    when 'jam_strawberry' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_strawberry_jam'; v_out_qty := 1; v_duration_sec := 9000; v_coin_bonus := 60; v_xp := 72;
      v_ingredients := '[{"item_id":"crop_strawberry","qty":10},{"item_id":"craft_sugar","qty":2}]'::jsonb;
    when 'jam_carrot_juice' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_carrot_juice'; v_out_qty := 1; v_duration_sec := 1800; v_coin_bonus := 28; v_xp := 32;
      v_ingredients := '[{"item_id":"crop_carrot","qty":8}]'::jsonb;
    when 'jam_gourmet' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_gourmet'; v_out_qty := 1; v_duration_sec := 7200; v_coin_bonus := 56; v_xp := 65;
      v_ingredients := '[{"item_id":"crop_carrot","qty":6},{"item_id":"prod_egg","qty":5},{"item_id":"prod_pork","qty":3}]'::jsonb;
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
-- 2. HEAVIER KITCHEN / WORKSHOP RECIPES (prevents bypassing factories)
-- ----------------------------------------------------------------------------
insert into public.recipes (id, name_vi, output_item_id, output_qty, ingredients, coin_cost, xp_reward, unlock_level, category, sort_order) values
  ('recipe_jam',     'Mứt Dâu Tình Yêu', 'craft_strawberry_jam', 1, '[{"item_id":"crop_strawberry","qty":10}]'::jsonb, 25, 22, 1, 'kitchen', 1),
  ('recipe_bread',   'Bánh Mì Nóng',     'craft_bread',          1, '[{"item_id":"crop_wheat","qty":8},{"item_id":"prod_egg","qty":3}]'::jsonb, 20, 24, 1, 'kitchen', 2),
  ('recipe_cake',    'Bánh Kem Dâu',     'craft_cake',           1, '[{"item_id":"crop_strawberry","qty":8},{"item_id":"prod_milk","qty":5},{"item_id":"prod_egg","qty":4}]'::jsonb, 40, 42, 2, 'kitchen', 3),
  ('recipe_bouquet', 'Bó Hoa Nắng Hồng', 'craft_bouquet',        1, '[{"item_id":"crop_sunflower","qty":6},{"item_id":"crop_tulip","qty":6}]'::jsonb, 35, 38, 2, 'workshop', 4)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  ingredients = excluded.ingredients,
  coin_cost = excluded.coin_cost,
  xp_reward = excluded.xp_reward,
  sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- 3. HAY DAY-STYLE ORDER PRICING & HIGHER QUANTITIES (matches economyConfig.ts)
--    2 items: 0.78x, 3: 0.85x, 4: 0.92x, 5+: 0.98x (+0.08 crafted, +1.5%/lv max +12%)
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
      v_qty := case when v_lv <= 3 then 4 + floor(random() * 3)::int -- 4..6
                    when v_lv <= 7 then 6 + floor(random() * 4)::int -- 6..9
                    else 8 + floor(random() * 5)::int end;           -- 8..12
    elsif v_rec.category = 'animal_product' then
      v_qty := case when v_lv <= 3 then 2 + floor(random() * 3)::int -- 2..4
                    when v_lv <= 7 then 3 + floor(random() * 3)::int -- 3..5
                    else 4 + floor(random() * 3)::int end;           -- 4..6
    else
      v_qty := case when v_lv <= 3 then 1
                    when v_lv <= 7 then 1 + floor(random() * 2)::int -- 1..2
                    else 2 + floor(random() * 2)::int end;           -- 2..3
      v_has_crafted := true;
    end if;

    v_reqs := v_reqs || jsonb_build_array(jsonb_build_object('item_id', v_rec.id, 'qty', v_qty));
    v_raw_value := v_raw_value + (v_rec.sell_price * v_qty);
    v_count := v_count + 1;
  end loop;

  v_count_mult := case
    when v_count >= 5 then 0.98
    when v_count = 4 then 0.92
    when v_count = 3 then 0.85
    else 0.78
  end;
  v_craft_mult := case when v_has_crafted then 0.08 else 0 end;
  v_lv_bonus := 1 + least(0.12, greatest(0, v_lv - 1) * 0.015);

  v_coins := greatest(20, round(v_raw_value * (v_count_mult + v_craft_mult) * v_lv_bonus)::int);
  v_xp := greatest(20, round(v_raw_value * (0.28 + v_count * 0.05) * v_lv_bonus)::int);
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

-- Tighten starter orders for newly created couples (uses heavier qty & lower coins)
create or replace function public._seed_new_couple_world(p_couple_id uuid, p_creator_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_farm_id uuid;
  i integer;
begin
  insert into public.farms (couple_id, name, level, unlocked_plots, barn_capacity)
  values (p_couple_id, 'Nông Trại Của Hai Đứa', 1, 4, 4)
  returning id into v_farm_id;

  for i in 0..15 loop
    insert into public.farm_plots (couple_id, farm_id, plot_index, is_unlocked)
    values (p_couple_id, v_farm_id, i, i < 4)
    on conflict (farm_id, plot_index) do nothing;
  end loop;

  insert into public.buildings (couple_id, building_type, level) values
    (p_couple_id, 'house', 1),
    (p_couple_id, 'pet_room', 1),
    (p_couple_id, 'barn', 1),
    (p_couple_id, 'greenhouse', 1),
    (p_couple_id, 'kitchen', 1)
  on conflict (couple_id, building_type) do nothing;

  perform public._adjust_inventory(p_couple_id, p_creator_id, 'seed_strawberry', 4, 'starter_pack', 'init_seed_sb');
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'seed_carrot', 4, 'starter_pack', 'init_seed_cr');
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'food_biscuit', 6, 'starter_pack', 'init_food_bs');
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'fertilizer_organic', 2, 'starter_pack', 'init_fert');

  insert into public.farm_animals (couple_id, farm_id, species, name, product_item_id, production_seconds, fed_at, product_ready_at)
  values (p_couple_id, v_farm_id, 'chicken', 'Gà Mơ', 'prod_egg', 900, timezone('utc', now()), timezone('utc', now()) + interval '900 seconds');

  -- Starter orders: tighter Hay Day pricing (~0.78x raw value)
  insert into public.orders (couple_id, customer_name, requirements, reward_coins, reward_xp, reward_hearts) values
    (p_couple_id, 'Tiệm Bánh Mật Ong', '[{"item_id":"crop_wheat","qty":6},{"item_id":"crop_carrot","qty":4}]'::jsonb, 66, 32, 3),
    (p_couple_id, 'Chợ Sáng Ven Đồi', '[{"item_id":"crop_carrot","qty":5},{"item_id":"prod_egg","qty":2}]'::jsonb, 87, 42, 3);

  perform public._ensure_missions(p_couple_id);
  perform public._unlock_achievement(p_couple_id, 'first_home', 'Tổ Ấm Đầu Tiên', 'Khởi tạo không gian Together Garden của hai đứa!');
end;
$$;

-- Safely reprice existing OPEN orders downward to match v0.7.3 (never touches completed orders)
do $$
declare
  v_ord record;
  v_raw numeric;
  v_count integer;
  v_has_crafted boolean;
  v_count_mult numeric;
  v_craft_mult numeric;
  v_lv_bonus numeric;
  v_new_coins integer;
begin
  for v_ord in
    select o.id, o.requirements, o.reward_coins, c.level
    from public.orders o
    join public.couples c on c.id = o.couple_id
    where o.status = 'open'
  loop
    select
      coalesce(sum(((req ->> 'qty')::numeric) * coalesce(it.sell_price, 0)), 0),
      count(*),
      coalesce(bool_or(it.category = 'crafted'), false)
    into v_raw, v_count, v_has_crafted
    from jsonb_array_elements(v_ord.requirements) as req
    left join public.items it on it.id = (req ->> 'item_id');

    if v_raw > 0 and v_count > 0 then
      v_count_mult := case
        when v_count >= 5 then 0.98
        when v_count = 4 then 0.92
        when v_count = 3 then 0.85
        else 0.78
      end;
      v_craft_mult := case when v_has_crafted then 0.08 else 0 end;
      v_lv_bonus := 1 + least(0.12, greatest(0, coalesce(v_ord.level, 1) - 1) * 0.015);
      v_new_coins := greatest(20, round(v_raw * (v_count_mult + v_craft_mult) * v_lv_bonus)::int);

      if v_new_coins < v_ord.reward_coins then
        update public.orders
        set reward_coins = v_new_coins
        where id = v_ord.id and status = 'open';
      end if;
    end if;
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 4. DIRECT SELL TRADE-OFF: 100% coins, 0 XP (matches Hay Day Roadside Shop)
-- ----------------------------------------------------------------------------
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
  -- Direct sale yields 0 XP so players balance quick coins vs XP/Hearts from Truck Orders
  v_couple := public._adjust_couple_economy(p_couple_id, v_uid, v_total, 0, 0, 'sell_' || p_item_id, p_idempotency_key);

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

-- ----------------------------------------------------------------------------
-- 5. TIGHTER MISSION & MINIGAME COIN REWARDS (~35-45% reduction)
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
    (p_couple_id, 'care_pet',        'daily',  v_day,  'Chăm sóc thú cưng 8 lần',       8,  55,  5, 60),
    (p_couple_id, 'water_or_plant',  'daily',  v_day,  'Gieo trồng hoặc tưới cây 10 lần', 10, 50,  4, 55),
    (p_couple_id, 'harvest_crop',    'daily',  v_day,  'Thu hoạch nông sản 8 lần',      8,  65,  6, 75),
    (p_couple_id, 'fulfill_order',   'daily',  v_day,  'Giao 3 đơn hàng xe tải',        3,  90,  7, 100),
    (p_couple_id, 'craft_factory',   'daily',  v_day,  'Chế biến 4 món tại nhà máy',    4,  70,  6, 80),
    (p_couple_id, 'fish_catch',      'daily',  v_day,  'Câu 3 chú cá ở hồ sen',         3,  65,  5, 70),
    (p_couple_id, 'send_love_note',  'shared', v_day,  'Gửi 2 lời nhắn yêu thương',     2,  35,  8, 40),
    (p_couple_id, 'weekly_harvest',  'weekly', v_week, 'Thu hoạch 60 lần trong tuần',   60, 270, 20, 320),
    (p_couple_id, 'weekly_pet_care', 'weekly', v_week, 'Cùng chăm thú cưng 50 lần',     50, 290, 22, 340)
  on conflict (couple_id, mission_key, period_key) do nothing;
end;
$$;

do $$
declare
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
  v_week text := to_char(timezone('utc', now()), 'IYYY-"W"IW');
begin
  update public.daily_missions set reward_coins = 55  where claimed = false and period_key = v_day  and mission_key = 'care_pet';
  update public.daily_missions set reward_coins = 50  where claimed = false and period_key = v_day  and mission_key = 'water_or_plant';
  update public.daily_missions set reward_coins = 65  where claimed = false and period_key = v_day  and mission_key = 'harvest_crop';
  update public.daily_missions set reward_coins = 90  where claimed = false and period_key = v_day  and mission_key = 'fulfill_order';
  update public.daily_missions set reward_coins = 70  where claimed = false and period_key = v_day  and mission_key = 'craft_factory';
  update public.daily_missions set reward_coins = 65  where claimed = false and period_key = v_day  and mission_key = 'fish_catch';
  update public.daily_missions set reward_coins = 35  where claimed = false and period_key = v_day  and mission_key = 'send_love_note';
  update public.daily_missions set reward_coins = 270 where claimed = false and period_key = v_week and mission_key = 'weekly_harvest';
  update public.daily_missions set reward_coins = 290 where claimed = false and period_key = v_week and mission_key = 'weekly_pet_care';
end $$;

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
declare
  v_uid uuid;
  v_prev jsonb;
  v_safe_score integer;
  v_coins integer;
  v_couple public.couples;
  v_plays_today integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  perform public._lock_idempotency(v_uid, p_idempotency_key);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_game_key not in ('memory_match', 'harvest_catch', 'love_quiz') then
    raise exception 'INVALID_GAME' using errcode = 'P0001';
  end if;

  v_safe_score := least(1000, greatest(0, coalesce(p_score, 0)));

  select count(*) into v_plays_today
  from public.minigame_sessions
  where couple_id = p_couple_id and user_id = v_uid
    and created_at >= date_trunc('day', timezone('utc', now()));

  -- v0.7.3: max 3 rewarded plays/day, 5..25 xu (was 5 plays, 10..45 xu)
  v_coins := case
    when v_plays_today < 3 and v_safe_score > 0 then least(25, greatest(5, v_safe_score / 8))
    else 0
  end;

  insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded)
  values (p_couple_id, v_uid, p_game_key, v_safe_score, v_coins);

  if v_coins > 0 then
    v_couple := public._adjust_couple_economy(p_couple_id, v_uid, v_coins, 1, 15, 'minigame_' || p_game_key, p_idempotency_key);
  else
    select * into v_couple from public.couples where id = p_couple_id;
  end if;

  v_res := jsonb_build_object('coins_awarded', v_coins, 'couple', to_jsonb(v_couple));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'submit_minigame_score', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. STRICT EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
revoke all on function public._generate_balanced_order(uuid, integer) from public, anon, authenticated;
revoke all on function public._seed_new_couple_world(uuid, uuid) from public, anon, authenticated;
revoke all on function public._ensure_missions(uuid) from public, anon, authenticated;
revoke all on function public.start_factory_job(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.sell_item(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.submit_minigame_score(uuid, text, integer, text) from public, anon, authenticated;

grant execute on function public.start_factory_job(uuid, text, text, text) to authenticated;
grant execute on function public.sell_item(uuid, text, integer, text) to authenticated;
grant execute on function public.submit_minigame_score(uuid, text, integer, text) to authenticated;
