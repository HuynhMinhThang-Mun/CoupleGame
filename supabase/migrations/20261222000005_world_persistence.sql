-- ============================================================================
-- TOGETHER GARDEN — Migration 0005: Interactive 2D World Persistence
-- SAFE, ADDITIVE ONLY: preserves all existing tables and user data.
-- Adds spatial coordinates for pets & furniture so two players share exact
-- positions inside the Phaser 2D yard and house interior scenes.
-- ============================================================================

-- 1. Pet world coordinates & animation state (nullable defaults for existing rows)
alter table public.pets
  add column if not exists world_scene text not null default 'yard'
    check (world_scene in ('yard', 'house')),
  add column if not exists world_x numeric(8,2) not null default 560,
  add column if not exists world_y numeric(8,2) not null default 520,
  add column if not exists facing text not null default 'right'
    check (facing in ('left', 'right', 'up', 'down')),
  add column if not exists current_action text not null default 'idle';

-- 2. Decoration free-placement coordinates (additive — keeps slot_index intact)
alter table public.decorations
  add column if not exists pos_x numeric(8,2),
  add column if not exists pos_y numeric(8,2),
  add column if not exists rotation numeric(6,2) not null default 0,
  add column if not exists flipped boolean not null default false;

-- 3. Optional RPC to persist pet position checkpoints (throttled on client, never 60fps)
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

  perform public._assert_couple_member(v_pet.couple_id);

  if p_world_scene not in ('yard', 'house') then
    raise exception 'INVALID_SCENE: Khu vực không hợp lệ.' using errcode = 'P0001';
  end if;

  update public.pets
  set
    world_scene = p_world_scene,
    world_x = greatest(0, least(2400, p_world_x)),
    world_y = greatest(0, least(1800, p_world_y)),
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

-- 4. RPC to save free-positioned furniture in the 2D house / yard scene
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
  v_user uuid := auth.uid();
  v_cached jsonb;
  v_deco public.decorations%rowtype;
  v_existing public.decorations%rowtype;
  v_inv_qty integer := 0;
  v_response jsonb;
begin
  perform public._assert_couple_member(p_couple_id);

  if p_idempotency_key is not null then
    v_cached := public._check_idempotency(v_user, p_idempotency_key);
    if v_cached is not null then
      return v_cached;
    end if;
  end if;

  if p_room not in ('living_room', 'pet_room', 'garden') then
    raise exception 'INVALID_ROOM: Phòng không hợp lệ.' using errcode = 'P0001';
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
    -- Placing a new item checks inventory (safe non-destructive deduction)
    select quantity into v_inv_qty
    from public.inventories
    where couple_id = p_couple_id and item_id = p_item_id
    for update;

    if coalesce(v_inv_qty, 0) < 1 then
      raise exception 'INSUFFICIENT_ITEM: Chưa có vật phẩm này trong kho.' using errcode = 'P0001';
    end if;

    update public.inventories
    set quantity = quantity - 1
    where couple_id = p_couple_id and item_id = p_item_id;

    insert into public.decorations (couple_id, item_id, room, slot_index, pos_x, pos_y, flipped, placed_by)
    values (
      p_couple_id,
      p_item_id,
      p_room,
      greatest(0, least(11, p_slot_index)),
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
    insert into public.idempotency_keys (couple_id, user_id, action_key, action_type, response)
    values (p_couple_id, v_user, p_idempotency_key, 'save_decoration_layout', v_response)
    on conflict (user_id, action_key) do nothing;
  end if;

  return v_response;
end;
$$;
