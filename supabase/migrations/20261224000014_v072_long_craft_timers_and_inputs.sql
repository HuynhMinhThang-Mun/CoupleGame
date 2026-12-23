-- ============================================================================
-- TOGETHER GARDEN — Migration 0014: v0.7.2 Long Factory Processing Timers
-- & Heavier Input Ingredients (20 minutes .. 2 hours 30 minutes)
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE.
-- Do NOT run automatically on Supabase Production without backup & review.
-- ============================================================================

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

  -- v0.7.2: 20m .. 2h30m processing timers & heavier inputs (matches catalogV3.ts)
  case p_recipe_id
    -- FEED MILL
    when 'mill_chicken_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 2; v_duration_sec := 1200; v_coin_bonus := 24; v_xp := 20;
      v_ingredients := '[{"item_id":"crop_wheat","qty":4},{"item_id":"crop_corn","qty":3}]'::jsonb;
    when 'mill_corn_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_poultry'; v_out_qty := 3; v_duration_sec := 2400; v_coin_bonus := 42; v_xp := 32;
      v_ingredients := '[{"item_id":"crop_corn","qty":4},{"item_id":"crop_soybean","qty":4},{"item_id":"crop_carrot","qty":3}]'::jsonb;
    when 'mill_cow_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 2; v_duration_sec := 3000; v_coin_bonus := 48; v_xp := 36;
      v_ingredients := '[{"item_id":"crop_wheat","qty":4},{"item_id":"crop_carrot","qty":4},{"item_id":"crop_soybean","qty":3}]'::jsonb;
    when 'mill_pig_premium_feed' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'feed_cattle'; v_out_qty := 3; v_duration_sec := 5400; v_coin_bonus := 68; v_xp := 48;
      v_ingredients := '[{"item_id":"crop_corn","qty":5},{"item_id":"crop_radish","qty":4},{"item_id":"crop_soybean","qty":4}]'::jsonb;
    when 'mill_flour' then
      if p_factory_id <> 'feed_mill' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'ing_flour'; v_out_qty := 2; v_duration_sec := 1500; v_coin_bonus := 28; v_xp := 22;
      v_ingredients := '[{"item_id":"crop_wheat","qty":5}]'::jsonb;

    -- BAKERY
    when 'bake_bread' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_bread'; v_out_qty := 1; v_duration_sec := 2100; v_coin_bonus := 65; v_xp := 34;
      v_ingredients := '[{"item_id":"crop_wheat","qty":5},{"item_id":"prod_egg","qty":2}]'::jsonb;
    when 'bake_biscuit' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_biscuit'; v_out_qty := 2; v_duration_sec := 1800; v_coin_bonus := 58; v_xp := 30;
      v_ingredients := '[{"item_id":"crop_wheat","qty":4},{"item_id":"prod_egg","qty":2},{"item_id":"crop_corn","qty":2}]'::jsonb;
    when 'bake_cake' then
      if p_factory_id <> 'bakery' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_cake'; v_out_qty := 1; v_duration_sec := 7200; v_coin_bonus := 145; v_xp := 68;
      v_ingredients := '[{"item_id":"crop_strawberry","qty":5},{"item_id":"prod_milk","qty":3},{"item_id":"prod_egg","qty":2}]'::jsonb;

    -- DAIRY
    when 'dairy_warm_milk' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_milk'; v_out_qty := 2; v_duration_sec := 1500; v_coin_bonus := 62; v_xp := 30;
      v_ingredients := '[{"item_id":"prod_milk","qty":3}]'::jsonb;
    when 'dairy_cheese' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_cheese'; v_out_qty := 1; v_duration_sec := 6300; v_coin_bonus := 128; v_xp := 56;
      v_ingredients := '[{"item_id":"prod_milk","qty":5}]'::jsonb;
    when 'dairy_butter' then
      if p_factory_id <> 'dairy' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_butter'; v_out_qty := 1; v_duration_sec := 2700; v_coin_bonus := 88; v_xp := 38;
      v_ingredients := '[{"item_id":"prod_milk","qty":3}]'::jsonb;

    -- JAM WORKSHOP
    when 'jam_sugar' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_sugar'; v_out_qty := 1; v_duration_sec := 2400; v_coin_bonus := 78; v_xp := 34;
      v_ingredients := '[{"item_id":"crop_sugarcane","qty":5}]'::jsonb;
    when 'jam_strawberry' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_strawberry_jam'; v_out_qty := 1; v_duration_sec := 9000; v_coin_bonus := 155; v_xp := 72;
      v_ingredients := '[{"item_id":"crop_strawberry","qty":6},{"item_id":"craft_sugar","qty":1}]'::jsonb;
    when 'jam_carrot_juice' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'craft_carrot_juice'; v_out_qty := 1; v_duration_sec := 1800; v_coin_bonus := 72; v_xp := 32;
      v_ingredients := '[{"item_id":"crop_carrot","qty":5}]'::jsonb;
    when 'jam_gourmet' then
      if p_factory_id <> 'jam' then raise exception 'INVALID_RECIPE' using errcode = 'P0001'; end if;
      v_out_item := 'food_gourmet'; v_out_qty := 1; v_duration_sec := 7200; v_coin_bonus := 148; v_xp := 65;
      v_ingredients := '[{"item_id":"crop_carrot","qty":4},{"item_id":"prod_egg","qty":3},{"item_id":"prod_pork","qty":2}]'::jsonb;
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

revoke all on function public.start_factory_job(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.start_factory_job(uuid, text, text, text) to authenticated;
