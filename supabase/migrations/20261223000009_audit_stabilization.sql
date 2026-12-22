-- ============================================================================
-- TOGETHER GARDEN — Migration 0009: Audit v0.5 Stabilization (PROPOSED)
-- Status: ADDITIVE & BACKWARD-COMPATIBLE ONLY — DO NOT APPLY TO PRODUCTION
--         WITHOUT BACKUP & STAGING VERIFICATION.
--
-- Fixes addressed:
--   1. BUG-SQL-01: place_decoration() lacked FOR UPDATE lock, slot/room
--      validation, inventory deduction, and displaced-item refund.
--   2. BUG-SQL-02: save_decoration_layout() clamped p_slot_index AFTER lookup
--      and deleted displaced items; place_yard_decor() deleted displaced items;
--      missing REVOKE/GRANT on migration 0005 RPCs.
--   3. BUG-SQL-03: pending_confirm invitees could call mutation RPCs before
--      owner confirmation (adds _assert_active_couple_member helper).
--   4. BUG-SQL-04: perform_pet_action('feed', item) accepted any item category
--      instead of validating category = 'pet_food'.
--   5. BUG-SQL-05: record_fish_catch() had no anti-spam server interval check.
--   6. BUG-SQL-06: partner message UPDATE RLS allowed editing body/stamp;
--      submit_minigame_score() awarded +10 coins for negative scores.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Active-only member guard for mutating RPCs (preserves pending_confirm read)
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

-- ----------------------------------------------------------------------------
-- 2. Column-level guard trigger on public.messages for partner mark-as-read
--    (prevents partner from altering body, stamp, sender_id, couple_id, created_at)
-- ----------------------------------------------------------------------------
create or replace function public.tg_guard_partner_message_update()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and auth.uid() <> old.sender_id then
    if new.body is distinct from old.body
      or new.stamp is distinct from old.stamp
      or new.sender_id is distinct from old.sender_id
      or new.couple_id is distinct from old.couple_id
      or new.created_at is distinct from old.created_at then
      raise exception 'FORBIDDEN: Chỉ được phép đánh dấu đã đọc tin nhắn của người yêu.' using errcode = '42501';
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
-- 3. Fix save_decoration_layout: validate slot BEFORE lookup, refund displaced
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
  v_cached jsonb;
  v_item public.items%rowtype;
  v_deco public.decorations%rowtype;
  v_existing public.decorations%rowtype;
  v_inv_qty integer := 0;
  v_response jsonb;
begin
  v_user := public._assert_active_couple_member(p_couple_id);

  if p_idempotency_key is not null then
    v_cached := public._check_idempotency(v_user, p_idempotency_key);
    if v_cached is not null then
      return v_cached;
    end if;
  end if;

  if p_room not in ('living_room', 'pet_room', 'garden') then
    raise exception 'INVALID_ROOM: Phòng không hợp lệ.' using errcode = 'P0001';
  end if;
  if p_slot_index is null or p_slot_index < 0 or p_slot_index > 11 then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.category not in ('furniture', 'decoration') then
    raise exception 'INVALID_DECORATION: Vật phẩm trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.decorations
  where couple_id = p_couple_id and room = p_room and slot_index = p_slot_index
  for update;

  if found and v_existing.item_id = p_item_id then
    -- Moving an already-placed item does NOT consume inventory again
    update public.decorations
    set
      pos_x = greatest(0, least(1600, p_pos_x)),
      pos_y = greatest(0, least(1200, p_pos_y)),
      flipped = coalesce(p_flipped, false),
      placed_by = v_user
    where id = v_existing.id
    returning * into v_deco;
  else
    -- Refund previously placed item if swapping to a different item
    if found and v_existing.item_id <> p_item_id then
      perform public._adjust_inventory(
        p_couple_id, v_user, v_existing.item_id, 1,
        'refund_replaced_decor', coalesce(p_idempotency_key, gen_random_uuid()::text)
      );
    end if;

    v_inv_qty := public._adjust_inventory(
      p_couple_id, v_user, p_item_id, -1,
      'place_decoration_layout', coalesce(p_idempotency_key, gen_random_uuid()::text)
    );

    insert into public.decorations (couple_id, item_id, room, slot_index, pos_x, pos_y, flipped, placed_by)
    values (
      p_couple_id,
      p_item_id,
      p_room,
      p_slot_index,
      greatest(0, least(1600, p_pos_x)),
      greatest(0, least(1200, p_pos_y)),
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
    'server_time', timezone('utc', now())
  );

  if p_idempotency_key is not null then
    perform public._save_idempotency(p_couple_id, v_user, p_idempotency_key, 'save_decoration_layout', v_response);
  end if;

  return v_response;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Fix place_decoration: atomic deduction + refund displaced item + validation
-- ----------------------------------------------------------------------------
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
  v_prev jsonb;
  v_item public.items;
  v_existing public.decorations;
  v_deco public.decorations;
  v_inv_qty integer := null;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_room not in ('living_room', 'pet_room', 'garden') then
    raise exception 'INVALID_ROOM: Phòng không hợp lệ.' using errcode = 'P0001';
  end if;
  if p_slot_index is null or p_slot_index < 0 or p_slot_index > 11 then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.category not in ('furniture', 'decoration') then
    raise exception 'INVALID_DECORATION' using errcode = 'P0001';
  end if;

  select * into v_existing
  from public.decorations
  where couple_id = p_couple_id and room = p_room and slot_index = p_slot_index
  for update;

  if found and v_existing.item_id = p_item_id then
    -- Same item already in slot: idempotent no-op
    v_deco := v_existing;
  else
    if found and v_existing.item_id <> p_item_id then
      perform public._adjust_inventory(
        p_couple_id, v_uid, v_existing.item_id, 1,
        'refund_replaced_decor', p_idempotency_key
      );
    end if;

    v_inv_qty := public._adjust_inventory(
      p_couple_id, v_uid, p_item_id, -1,
      'place_decoration', p_idempotency_key
    );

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
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'place_decoration', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Fix place_yard_decor: refund displaced decor & block pending_confirm
-- ----------------------------------------------------------------------------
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
  v_existing public.decorations;
  v_deco public.decorations;
  v_couple public.couples;
  v_inv_qty integer := 0;
  v_out_inv_qty integer := null;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_slot_index is null or p_slot_index < 0 or p_slot_index > 7 then
    raise exception 'INVALID_SLOT: Vị trí trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

  select * into v_item from public.items where id = p_decor_id;
  if not found or v_item.category not in ('decoration', 'furniture') then
    raise exception 'INVALID_DECOR: Vật phẩm trang trí không hợp lệ.' using errcode = 'P0001';
  end if;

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
    perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'place_yard_decor', v_res);
    return v_res;
  end if;

  if found and v_existing.item_id <> p_decor_id then
    perform public._adjust_inventory(
      p_couple_id, v_uid, v_existing.item_id, 1,
      'refund_yard_decor', p_idempotency_key
    );
  end if;

  select coalesce(quantity, 0) into v_inv_qty
  from public.inventories
  where couple_id = p_couple_id and item_id = p_decor_id
  for update;

  if v_inv_qty > 0 then
    v_out_inv_qty := public._adjust_inventory(p_couple_id, v_uid, p_decor_id, -1, 'place_yard_decor', p_idempotency_key);
    select * into v_couple from public.couples where id = p_couple_id;
  else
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
    'item_id', case when v_out_inv_qty is not null then p_decor_id else null end,
    'item_qty', v_out_inv_qty,
    'server_time', timezone('utc', now())
  );
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'place_yard_decor', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Fix perform_pet_action: validate item category='pet_food' & active member
-- ----------------------------------------------------------------------------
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
  v_key text := coalesce(p_idempotency_key, gen_random_uuid()::text);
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
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found then raise exception 'PET_NOT_FOUND' using errcode = 'P0002'; end if;

  perform public._assert_active_couple_member(v_pet.couple_id);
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

-- ----------------------------------------------------------------------------
-- 7. Fix record_fish_catch: server-side cooldown anti-spam + active member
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
  v_uid := public._assert_active_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if exists (
    select 1 from public.inventory_transactions
    where couple_id = p_couple_id
      and user_id = v_uid
      and reason like 'fish_catch_%'
      and created_at > v_now - interval '4 seconds'
  ) then
    raise exception 'FISHING_COOLDOWN: Thả cần từ từ thôi nhé, đợi cá cắn câu đã!' using errcode = 'P0001';
  end if;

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

-- ----------------------------------------------------------------------------
-- 8. Fix submit_minigame_score: prevent negative scores earning rewards
-- ----------------------------------------------------------------------------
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

  v_coins := case
    when v_plays_today < 5 and v_safe_score > 0 then least(45, greatest(10, v_safe_score / 4))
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
-- 9. Explicit execute permissions for migration 0005 & 0009 RPCs
-- ----------------------------------------------------------------------------
revoke all on function public._assert_active_couple_member(uuid) from public, anon;
revoke all on function public.save_pet_world_position(uuid, text, numeric, numeric, text, text) from public, anon;
revoke all on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text) from public, anon;
grant execute on function public.save_pet_world_position(uuid, text, numeric, numeric, text, text) to authenticated;
grant execute on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text) to authenticated;
grant execute on function public.place_decoration(uuid, text, text, integer, text) to authenticated;
grant execute on function public.place_yard_decor(uuid, text, integer, text) to authenticated;
grant execute on function public.perform_pet_action(uuid, text, text, text) to authenticated;
grant execute on function public.record_fish_catch(uuid, text, numeric, text) to authenticated;
grant execute on function public.submit_minigame_score(uuid, text, integer, text) to authenticated;
