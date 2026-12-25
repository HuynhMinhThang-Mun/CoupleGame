-- ============================================================================
-- TOGETHER GARDEN — Migration 0021: Update Yard World Bounds to 2560 x 1760
-- Status: SAFE, NON-DESTRUCTIVE (CREATE OR REPLACE with identical signatures).
--
-- Root cause:
--   Commit 84102b2 expanded YARD_WIDTH x YARD_HEIGHT from 2000 x 1360 to
--   2560 x 1760 (margin = 48 => valid placement bounds [48..2512, 48..1712]),
--   but the SQL RPCs still validated against the old 2000 x 1360 dimensions,
--   causing "OUT_OF_BOUNDS: Không thể đặt công trình ngoài bản đồ." whenever
--   players placed or moved buildings into the east/south zones of the yard.
-- ============================================================================

-- 1. Update place_world_building bounds (2560 x 1760, margin 48 => 2512 x 1712)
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

  -- Map bounds validation (YARD_WIDTH=2560, YARD_HEIGHT=1760, margin=48)
  if v_sx - v_fw * 0.5 < 48 or v_sx + v_fw * 0.5 > 2512
    or v_sy - v_fh * 0.5 < 48 or v_sy + v_fh * 0.5 > 1712 then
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

-- 2. Update save_decoration_layout garden bounds (2560 x 1760)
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

  v_max_x := case when p_room = 'garden' then 2560 else 1040 end;
  v_max_y := case when p_room = 'garden' then 1760 else 760 end;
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

-- 3. Update save_pet_world_position yard bounds (2560 x 1760)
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
    world_x = round(greatest(0, least(case when p_world_scene = 'house' then 1040 else 2560 end, p_world_x)), 2),
    world_y = round(greatest(0, least(case when p_world_scene = 'house' then 760 else 1760 end, p_world_y)), 2),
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

-- Re-assert strict EXECUTE allowlist (unchanged from previous migrations)
revoke all on function public.place_world_building(uuid, uuid, numeric, numeric, numeric, boolean, text) from public, anon, authenticated;
revoke all on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text, numeric) from public, anon, authenticated;
revoke all on function public.save_pet_world_position(uuid, text, numeric, numeric, text, text) from public, anon, authenticated;

grant execute on function public.place_world_building(uuid, uuid, numeric, numeric, numeric, boolean, text) to authenticated;
grant execute on function public.save_decoration_layout(uuid, text, text, integer, numeric, numeric, boolean, text, numeric) to authenticated;
grant execute on function public.save_pet_world_position(uuid, text, numeric, numeric, text, text) to authenticated;
