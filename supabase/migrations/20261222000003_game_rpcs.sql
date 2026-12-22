-- ============================================================================
-- TOGETHER GARDEN — Migration 0003: Authoritative Server RPCs
-- Atomic, idempotent, UTC-server-time transactions with row-level locks.
-- Zero client-trusted currency, growth timers, or pet stats.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- INTERNAL HELPERS
-- ----------------------------------------------------------------------------
create or replace function public._assert_couple_member(p_couple_id uuid)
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
      and status in ('pending_confirm', 'active')
  ) then
    raise exception 'FORBIDDEN: Bạn không thuộc không gian cặp đôi này.' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public._get_partner_id(p_couple_id uuid, p_uid uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select user_id from public.couple_members
  where couple_id = p_couple_id
    and user_id <> p_uid
    and status in ('pending_confirm', 'active')
  limit 1;
$$;

create or replace function public._check_idempotency(p_user_id uuid, p_action_key text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select response from public.idempotency_keys
  where user_id = p_user_id and action_key = p_action_key
  limit 1;
$$;

create or replace function public._save_idempotency(
  p_couple_id uuid,
  p_user_id uuid,
  p_action_key text,
  p_action_type text,
  p_response jsonb
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.idempotency_keys (couple_id, user_id, action_key, action_type, response)
  values (p_couple_id, p_user_id, p_action_key, p_action_type, p_response)
  on conflict (user_id, action_key) do nothing;
$$;

create or replace function public._xp_needed_for_level(p_level integer)
returns bigint
language sql
immutable
as $$
  select (100 * p_level + 25 * (p_level - 1) * (p_level - 1))::bigint;
$$;

create or replace function public._adjust_couple_economy(
  p_couple_id uuid,
  p_user_id uuid,
  p_coins_delta bigint,
  p_hearts_delta bigint,
  p_xp_delta bigint,
  p_reason text,
  p_idempotency_key text
)
returns public.couples
language plpgsql
security definer
set search_path = public
as $$
declare
  v_couple public.couples;
  v_new_xp bigint;
  v_new_level integer;
begin
  select * into v_couple from public.couples where id = p_couple_id for update;
  if not found then
    raise exception 'COUPLE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_couple.coins + p_coins_delta < 0 then
    raise exception 'INSUFFICIENT_COINS: Không đủ xu chung.' using errcode = 'P0001';
  end if;
  if v_couple.hearts + p_hearts_delta < 0 then
    raise exception 'INSUFFICIENT_HEARTS: Không đủ trái tim.' using errcode = 'P0001';
  end if;

  v_new_xp := greatest(0, v_couple.xp + p_xp_delta);
  v_new_level := v_couple.level;
  while v_new_xp >= public._xp_needed_for_level(v_new_level) loop
    v_new_xp := v_new_xp - public._xp_needed_for_level(v_new_level);
    v_new_level := v_new_level + 1;
  end loop;

  update public.couples
  set coins = coins + p_coins_delta,
      hearts = hearts + p_hearts_delta,
      xp = v_new_xp,
      level = v_new_level
  where id = p_couple_id
  returning * into v_couple;

  if p_coins_delta <> 0 or p_hearts_delta <> 0 then
    insert into public.inventory_transactions (
      couple_id, user_id, item_id, quantity_delta, coins_delta, hearts_delta, reason, idempotency_key
    ) values (
      p_couple_id, p_user_id, null, 0, p_coins_delta, p_hearts_delta, p_reason, p_idempotency_key
    )
    on conflict do nothing;
  end if;

  return v_couple;
end;
$$;

create or replace function public._adjust_inventory(
  p_couple_id uuid,
  p_user_id uuid,
  p_item_id text,
  p_qty_delta integer,
  p_reason text,
  p_idempotency_key text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current integer := 0;
  v_new integer;
begin
  if p_qty_delta = 0 then
    select coalesce(quantity, 0) into v_current
    from public.inventories where couple_id = p_couple_id and item_id = p_item_id;
    return coalesce(v_current, 0);
  end if;

  insert into public.inventories (couple_id, item_id, quantity)
  values (p_couple_id, p_item_id, 0)
  on conflict (couple_id, item_id) do nothing;

  select quantity into v_current
  from public.inventories
  where couple_id = p_couple_id and item_id = p_item_id
  for update;

  v_new := v_current + p_qty_delta;
  if v_new < 0 then
    raise exception 'INSUFFICIENT_ITEM: Không đủ vật phẩm trong kho.' using errcode = 'P0001';
  end if;

  update public.inventories
  set quantity = v_new
  where couple_id = p_couple_id and item_id = p_item_id;

  insert into public.inventory_transactions (
    couple_id, user_id, item_id, quantity_delta, coins_delta, hearts_delta, reason, idempotency_key
  ) values (
    p_couple_id, p_user_id, p_item_id, p_qty_delta, 0, 0, p_reason, p_idempotency_key
  )
  on conflict do nothing;

  return v_new;
end;
$$;

create or replace function public._emit_event(
  p_couple_id uuid,
  p_actor_id uuid,
  p_event_type text,
  p_payload jsonb,
  p_notify_title text default null,
  p_notify_body text default null,
  p_dedupe_key text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_partner uuid;
begin
  insert into public.game_events (couple_id, actor_id, event_type, payload)
  values (p_couple_id, p_actor_id, p_event_type, coalesce(p_payload, '{}'::jsonb));

  if p_notify_title is not null then
    v_partner := public._get_partner_id(p_couple_id, p_actor_id);
    if v_partner is not null then
      insert into public.notifications (couple_id, recipient_id, kind, title_vi, body_vi, dedupe_key)
      values (
        p_couple_id,
        v_partner,
        p_event_type,
        p_notify_title,
        coalesce(p_notify_body, ''),
        coalesce(p_dedupe_key, p_event_type || ':' || gen_random_uuid()::text)
      )
      on conflict (recipient_id, dedupe_key) do nothing;
    end if;
  end if;
end;
$$;

-- Ensure daily & weekly missions exist for UTC today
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
    (p_couple_id, 'send_love_note', 'shared', v_day, 'Gửi lời nhắn yêu thương', 1, 25, 6, 20),
    (p_couple_id, 'weekly_harvest', 'weekly', v_week, 'Thu hoạch 12 lần trong tuần', 12, 160, 15, 120),
    (p_couple_id, 'weekly_pet_care', 'weekly', v_week, 'Cùng chăm thú cưng 15 lần', 15, 180, 18, 140)
  on conflict (couple_id, mission_key, period_key) do nothing;
end;
$$;

create or replace function public._progress_mission(p_couple_id uuid, p_mission_key text, p_inc integer default 1)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
  v_week text := to_char(timezone('utc', now()), 'IYYY-"W"IW');
begin
  perform public._ensure_missions(p_couple_id);

  update public.daily_missions
  set progress = least(target, progress + p_inc)
  where couple_id = p_couple_id
    and mission_key = p_mission_key
    and period_key in (v_day, v_week)
    and claimed = false;
end;
$$;

create or replace function public._unlock_achievement(
  p_couple_id uuid,
  p_key text,
  p_title text,
  p_desc text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.achievements (couple_id, achievement_key, title_vi, description_vi)
  values (p_couple_id, p_key, p_title, p_desc)
  on conflict (couple_id, achievement_key) do nothing;
$$;

-- Server-side UTC lazy decay/recovery calculation for pets
create or replace function public._sync_pet_stats_row(p_pet public.pets)
returns public.pets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_hours numeric;
  v_hunger numeric;
  v_happiness numeric;
  v_hygiene numeric;
  v_energy numeric;
begin
  v_hours := greatest(0, extract(epoch from (v_now - p_pet.last_stat_sync_at)) / 3600.0);
  if v_hours < 0.01 then
    return p_pet;
  end if;

  -- Balanced cozy decay rates per hour (never punishes sleeping overnight harshly)
  if p_pet.is_sleeping then
    v_hunger := greatest(0, p_pet.hunger - v_hours * 1.6);
    v_happiness := greatest(0, p_pet.happiness - v_hours * 0.5);
    v_hygiene := greatest(0, p_pet.hygiene - v_hours * 1.0);
    v_energy := least(100, p_pet.energy + v_hours * 14.0);
  else
    v_hunger := greatest(0, p_pet.hunger - v_hours * 3.2);
    v_happiness := greatest(0, p_pet.happiness - v_hours * 2.4);
    v_hygiene := greatest(0, p_pet.hygiene - v_hours * 2.0);
    v_energy := greatest(0, p_pet.energy - v_hours * 2.6);
  end if;

  p_pet.hunger := round(v_hunger, 2);
  p_pet.happiness := round(v_happiness, 2);
  p_pet.hygiene := round(v_hygiene, 2);
  p_pet.energy := round(v_energy, 2);
  p_pet.last_stat_sync_at := v_now;

  -- Auto wake when energy hits 100
  if p_pet.is_sleeping and p_pet.energy >= 100 then
    p_pet.is_sleeping := false;
  end if;

  update public.pets
  set hunger = p_pet.hunger,
      happiness = p_pet.happiness,
      hygiene = p_pet.hygiene,
      energy = p_pet.energy,
      is_sleeping = p_pet.is_sleeping,
      last_stat_sync_at = p_pet.last_stat_sync_at
  where id = p_pet.id;

  return p_pet;
end;
$$;

-- Seed initial farm plots, starter items, buildings, orders for a new couple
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

  -- Starter inventory so couple can play immediately
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'seed_strawberry', 4, 'starter_pack', 'init_seed_sb');
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'seed_carrot', 4, 'starter_pack', 'init_seed_cr');
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'food_biscuit', 6, 'starter_pack', 'init_food_bs');
  perform public._adjust_inventory(p_couple_id, p_creator_id, 'fertilizer_organic', 2, 'starter_pack', 'init_fert');

  -- Starter chicken
  insert into public.farm_animals (couple_id, farm_id, species, name, product_item_id, production_seconds, fed_at, product_ready_at)
  values (p_couple_id, v_farm_id, 'chicken', 'Gà Mơ', 'prod_egg', 180, timezone('utc', now()), timezone('utc', now()) + interval '180 seconds');

  -- Starter orders
  insert into public.orders (couple_id, customer_name, requirements, reward_coins, reward_xp, reward_hearts) values
    (p_couple_id, 'Tiệm Bánh Mật Ong', '[{"item_id":"crop_strawberry","qty":2}]'::jsonb, 65, 25, 3),
    (p_couple_id, 'Chợ Sáng Ven Đồi', '[{"item_id":"crop_carrot","qty":2},{"item_id":"prod_egg","qty":1}]'::jsonb, 85, 30, 4);

  perform public._ensure_missions(p_couple_id);
  perform public._unlock_achievement(p_couple_id, 'first_home', 'Tổ Ấm Đầu Tiên', 'Khởi tạo không gian Together Garden của hai đứa!');
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. AUTH & COUPLE LINKING RPCs
-- ----------------------------------------------------------------------------
create or replace function public.create_couple_space(
  p_name text,
  p_love_start_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_couple public.couples;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.couple_members
    where user_id = v_uid and status in ('pending_confirm', 'active')
  ) then
    raise exception 'ALREADY_IN_COUPLE: Bạn đã ở trong một không gian cặp đôi.' using errcode = 'P0001';
  end if;

  if char_length(trim(coalesce(p_name, ''))) < 1 then
    raise exception 'INVALID_NAME: Tên không gian không được để trống.' using errcode = 'P0001';
  end if;

  insert into public.couples (name, love_start_date, created_by)
  values (left(trim(p_name), 60), coalesce(p_love_start_date, current_date), v_uid)
  returning * into v_couple;

  insert into public.couple_members (couple_id, user_id, role, status, owner_confirmed, partner_confirmed)
  values (v_couple.id, v_uid, 'owner', 'active', true, true);

  perform public._seed_new_couple_world(v_couple.id, v_uid);

  return jsonb_build_object('couple', to_jsonb(v_couple));
end;
$$;

create or replace function public.generate_couple_invite(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_count integer;
  v_code text;
  v_expires timestamptz := timezone('utc', now()) + interval '15 minutes';
begin
  v_uid := public._assert_couple_member(p_couple_id);

  select count(*) into v_count
  from public.couple_members
  where couple_id = p_couple_id and status in ('pending_confirm', 'active');

  if v_count >= 2 then
    raise exception 'COUPLE_FULL: Không gian đã đủ hai người.' using errcode = 'P0001';
  end if;

  -- Revoke previous unused invites
  update public.couple_invites
  set revoked = true
  where couple_id = p_couple_id and used_at is null and revoked = false;

  -- Generate cryptographically strong 6-digit code
  v_code := lpad(((get_byte(gen_random_bytes(4), 0)::bigint << 16 | get_byte(gen_random_bytes(4), 1)::bigint << 8 | get_byte(gen_random_bytes(4), 2)::bigint) % 1000000)::text, 6, '0');

  insert into public.couple_invites (couple_id, code_hash, created_by, expires_at)
  values (p_couple_id, encode(digest(v_code, 'sha256'), 'hex'), v_uid, v_expires);

  return jsonb_build_object(
    'code', v_code,
    'expires_at', v_expires
  );
end;
$$;

create or replace function public.join_couple_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  v_hash text;
  v_rl public.invite_rate_limits;
  v_invite public.couple_invites;
  v_couple public.couples;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.couple_members
    where user_id = v_uid and status in ('pending_confirm', 'active')
  ) then
    raise exception 'ALREADY_IN_COUPLE: Bạn đang thuộc một không gian khác.' using errcode = 'P0001';
  end if;

  -- Rate limit: max 8 attempts per 10 minutes
  insert into public.invite_rate_limits (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_rl from public.invite_rate_limits where user_id = v_uid for update;

  if v_rl.blocked_until is not null and v_rl.blocked_until > timezone('utc', now()) then
    raise exception 'RATE_LIMITED: Bạn nhập sai quá nhiều lần. Vui lòng thử lại sau vài phút.' using errcode = 'P0001';
  end if;

  if v_rl.window_started_at < timezone('utc', now()) - interval '10 minutes' then
    update public.invite_rate_limits
    set attempt_count = 1, window_started_at = timezone('utc', now()), blocked_until = null
    where user_id = v_uid;
  else
    update public.invite_rate_limits
    set attempt_count = attempt_count + 1,
        blocked_until = case when attempt_count + 1 >= 8 then timezone('utc', now()) + interval '10 minutes' else null end
    where user_id = v_uid;
  end if;

  if char_length(v_clean) <> 6 then
    raise exception 'INVALID_CODE: Mã ghép đôi phải gồm đúng 6 chữ số.' using errcode = 'P0001';
  end if;

  v_hash := encode(digest(v_clean, 'sha256'), 'hex');

  select * into v_invite
  from public.couple_invites
  where code_hash = v_hash
    and revoked = false
    and used_at is null
    and expires_at > timezone('utc', now())
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND: Mã mời không đúng hoặc đã hết hạn.' using errcode = 'P0001';
  end if;

  select * into v_couple from public.couples where id = v_invite.couple_id for update;
  select count(*) into v_count
  from public.couple_members
  where couple_id = v_couple.id and status in ('pending_confirm', 'active');

  if v_count >= 2 then
    raise exception 'COUPLE_FULL: Không gian này đã đủ 2 thành viên.' using errcode = 'P0001';
  end if;

  -- Mark invite consumed and create pending_confirm member awaiting two-sided confirmation
  update public.couple_invites
  set used_by = v_uid, used_at = timezone('utc', now())
  where id = v_invite.id;

  insert into public.couple_members (couple_id, user_id, role, status, owner_confirmed, partner_confirmed)
  values (v_couple.id, v_uid, 'partner', 'pending_confirm', false, true);

  perform public._emit_event(
    v_couple.id,
    v_uid,
    'partner_join_requested',
    jsonb_build_object('user_id', v_uid),
    'Có người muốn ghép đôi!',
    'Hãy mở app và xác nhận ghép đôi nhé 💕',
    'join:' || v_invite.id::text
  );

  return jsonb_build_object(
    'couple_id', v_couple.id,
    'couple_name', v_couple.name,
    'status', 'pending_confirm'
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
  v_uid := public._assert_couple_member(p_couple_id);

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

-- ----------------------------------------------------------------------------
-- 2. BOOTSTRAP & INCREMENTAL DELTA SYNC RPCs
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
-- 3. SHARED PETS RPCs
-- ----------------------------------------------------------------------------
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
  v_key text := coalesce(p_idempotency_key, gen_random_uuid()::text);
  v_prev jsonb;
  v_pet_count integer;
  v_cost bigint := 0;
  v_pet public.pets;
  v_couple public.couples;
  v_res jsonb;
begin
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  if p_species not in ('dog', 'cat', 'bunny', 'panda', 'fox', 'shiba') then
    raise exception 'INVALID_SPECIES' using errcode = 'P0001';
  end if;

  select count(*) into v_pet_count from public.pets where couple_id = p_couple_id;
  if v_pet_count >= 4 then
    raise exception 'PET_LIMIT: Tối đa 4 thú cưng chung.' using errcode = 'P0001';
  end if;

  -- First pet is free; additional pets cost 300 coins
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
  v_key text := coalesce(p_idempotency_key, gen_random_uuid()::text);
  v_prev jsonb;
  v_pet public.pets;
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

  perform public._assert_couple_member(v_pet.couple_id);
  v_pet := public._sync_pet_stats_row(v_pet);

  if p_action = 'feed' then
    if p_item_id is not null then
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
  perform public._assert_couple_member(v_pet.couple_id);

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

-- ----------------------------------------------------------------------------
-- 4. SHARED FARM RPCs (UTC Server Timestamps — Anti Clock-Cheat)
-- ----------------------------------------------------------------------------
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
  v_uid := public._assert_couple_member(p_couple_id);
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
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_plot from public.farm_plots where id = p_plot_id for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_plot.couple_id);

  if not v_plot.is_unlocked then raise exception 'PLOT_LOCKED: Ô đất chưa mở khóa.' using errcode = 'P0001'; end if;
  if v_plot.crop_id is not null then raise exception 'PLOT_OCCUPIED: Ô đất này đã có cây đang lớn.' using errcode = 'P0001'; end if;

  select * into v_crop from public.crops where id = p_crop_id;
  if not found then raise exception 'CROP_NOT_FOUND' using errcode = 'P0002'; end if;

  v_inv_qty := public._adjust_inventory(v_plot.couple_id, v_uid, v_crop.seed_item_id, -1, 'plant_crop', p_idempotency_key);

  select coalesce(level, 1) into v_greenhouse_lvl
  from public.buildings where couple_id = v_plot.couple_id and building_type = 'greenhouse';

  -- Greenhouse gives 5% faster growth per level above 1 (max 30%)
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
  p_action text, -- 'water' | 'fertilize'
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
  v_res jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED' using errcode = '28000'; end if;
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_plot from public.farm_plots where id = p_plot_id for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_plot.couple_id);

  if v_plot.crop_id is null then raise exception 'EMPTY_PLOT: Chưa có cây để chăm sóc.' using errcode = 'P0001'; end if;
  select * into v_crop from public.crops where id = v_plot.crop_id;

  if p_action = 'water' then
    if v_plot.watered_at is not null then
      raise exception 'ALREADY_WATERED: Ô này đã được tưới nước rồi.' using errcode = 'P0001';
    end if;
    v_new_ready := greatest(v_now, v_plot.ready_at - make_interval(secs => v_crop.water_boost_seconds));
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
  else
    raise exception 'INVALID_TEND_ACTION' using errcode = 'P0001';
  end if;

  v_res := jsonb_build_object(
    'plot', to_jsonb(v_plot),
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
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_plot from public.farm_plots where id = p_plot_id for update;
  if not found then raise exception 'PLOT_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_plot.couple_id);

  if v_plot.crop_id is null then raise exception 'EMPTY_PLOT: Ô đất không có cây.' using errcode = 'P0001'; end if;
  if v_plot.ready_at is null or v_now < v_plot.ready_at then
    raise exception 'CROP_NOT_READY: Cây chưa chín theo giờ máy chủ!' using errcode = 'P0001';
  end if;

  select * into v_crop from public.crops where id = v_plot.crop_id;
  v_yield := v_crop.yield_min + (case when v_plot.fertilized_at is not null then 1 else 0 end);
  v_yield := least(v_crop.yield_max + 1, v_yield);

  -- Clear plot atomically BEFORE crediting inventory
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

-- ----------------------------------------------------------------------------
-- 5. SHOP, ECONOMY, CRAFTING & ORDERS RPCs
-- ----------------------------------------------------------------------------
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
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_qty < 1 or p_qty > 50 then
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
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_qty < 1 or p_qty > 99 then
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
  v_uid := public._assert_couple_member(p_couple_id);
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

  -- Spawn a fresh replacement order so board stays lively
  insert into public.orders (couple_id, customer_name, requirements, reward_coins, reward_xp, reward_hearts)
  values (
    v_order.couple_id,
    (array['Tiệm Trà Hoa', 'Quán Cà Phê Mây', 'Bếp Nhà Bông', 'Sạp Nông Sản Xanh'])[1 + floor(random() * 4)::int],
    jsonb_build_array(
      jsonb_build_object(
        'item_id', (array['crop_strawberry', 'crop_carrot', 'crop_tomato', 'prod_egg', 'crop_wheat'])[1 + floor(random() * 5)::int],
        'qty', 2 + floor(random() * 2)::int
      )
    ),
    85 + floor(random() * 55)::int,
    25,
    4
  );

  v_res := jsonb_build_object('order_id', p_order_id, 'couple', to_jsonb(v_couple), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(v_order.couple_id, v_uid, p_idempotency_key, 'fulfill_order', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. FARM ANIMALS RPCs
-- ----------------------------------------------------------------------------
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
  v_uid := public._assert_couple_member(p_couple_id);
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
  p_action text, -- 'feed' | 'collect'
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
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_animal from public.farm_animals where id = p_animal_id for update;
  if not found then raise exception 'ANIMAL_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_animal.couple_id);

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

-- ----------------------------------------------------------------------------
-- 7. SHARED HOME, BUILDINGS & DECORATIONS
-- ----------------------------------------------------------------------------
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
  v_uid := public._assert_couple_member(p_couple_id);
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
  v_deco public.decorations;
  v_inv integer;
  v_res jsonb;
begin
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_item from public.items where id = p_item_id;
  if not found or v_item.category not in ('furniture', 'decoration') then
    raise exception 'INVALID_DECORATION' using errcode = 'P0001';
  end if;

  select coalesce(quantity, 0) into v_inv
  from public.inventories where couple_id = p_couple_id and item_id = p_item_id;
  if v_inv < 1 then
    raise exception 'ITEM_NOT_OWNED: Bạn chưa có món đồ trang trí này trong kho.' using errcode = 'P0001';
  end if;

  insert into public.decorations (couple_id, item_id, room, slot_index, placed_by)
  values (p_couple_id, p_item_id, p_room, p_slot_index, v_uid)
  on conflict (couple_id, room, slot_index)
  do update set item_id = excluded.item_id, placed_by = excluded.placed_by
  returning * into v_deco;

  v_res := jsonb_build_object('decoration', to_jsonb(v_deco), 'server_time', timezone('utc', now()));
  perform public._save_idempotency(p_couple_id, v_uid, p_idempotency_key, 'place_decoration', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. DAILY CHECK-IN, MISSIONS & MINI-GAMES
-- ----------------------------------------------------------------------------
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
  v_uid := public._assert_couple_member(p_couple_id);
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
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_m from public.daily_missions where id = p_mission_id for update;
  if not found then raise exception 'MISSION_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public._assert_couple_member(v_m.couple_id);

  if v_m.claimed then raise exception 'ALREADY_CLAIMED: Đã nhận thưởng nhiệm vụ này.' using errcode = 'P0001'; end if;
  if v_m.progress < v_m.target then raise exception 'NOT_COMPLETED: Nhiệm vụ chưa hoàn thành.' using errcode = 'P0001'; end if;

  update public.daily_missions set claimed = true, claimed_at = timezone('utc', now()) where id = p_mission_id returning * into v_m;
  v_couple := public._adjust_couple_economy(v_m.couple_id, v_uid, v_m.reward_coins, v_m.reward_hearts, v_m.reward_xp, 'mission_' || v_m.mission_key, p_idempotency_key);

  v_res := jsonb_build_object('mission', to_jsonb(v_m), 'couple', to_jsonb(v_couple));
  perform public._save_idempotency(v_m.couple_id, v_uid, p_idempotency_key, 'claim_mission_reward', v_res);
  return v_res;
end;
$$;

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
  v_coins integer;
  v_couple public.couples;
  v_plays_today integer;
  v_res jsonb;
begin
  v_uid := public._assert_couple_member(p_couple_id);
  v_prev := public._check_idempotency(v_uid, p_idempotency_key);
  if v_prev is not null then return v_prev; end if;

  if p_game_key not in ('memory_match', 'harvest_catch', 'love_quiz') then
    raise exception 'INVALID_GAME' using errcode = 'P0001';
  end if;

  select count(*) into v_plays_today
  from public.minigame_sessions
  where couple_id = p_couple_id and user_id = v_uid
    and created_at >= date_trunc('day', timezone('utc', now()));

  -- Cap rewarded plays per day to keep economy healthy
  v_coins := case when v_plays_today < 5 then least(45, greatest(10, p_score / 4)) else 0 end;

  insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded)
  values (p_couple_id, v_uid, p_game_key, least(1000, greatest(0, p_score)), v_coins);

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

-- Trigger mission progress when a love message is sent
create or replace function public.tg_after_message_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._progress_mission(new.couple_id, 'send_love_note', 1);
  perform public._emit_event(
    new.couple_id,
    new.sender_id,
    'message_sent',
    jsonb_build_object('message_id', new.id),
    'Bạn có thư tình mới 💌',
    left(new.body, 80),
    'msg:' || new.id::text
  );
  return new;
end;
$$;

drop trigger if exists tr_messages_after_insert on public.messages;
create trigger tr_messages_after_insert
  after insert on public.messages
  for each row execute function public.tg_after_message_insert();

-- Restrict execute permissions to authenticated users only
revoke all on all functions in schema public from anon;
grant execute on function public.create_couple_space(text, date) to authenticated;
grant execute on function public.generate_couple_invite(uuid) to authenticated;
grant execute on function public.join_couple_invite(text) to authenticated;
grant execute on function public.confirm_couple_member(uuid, boolean) to authenticated;
grant execute on function public.get_couple_bootstrap(uuid) to authenticated;
grant execute on function public.adopt_pet(uuid, text, text, text, text) to authenticated;
grant execute on function public.perform_pet_action(uuid, text, text, text) to authenticated;
grant execute on function public.update_pet_appearance(uuid, text, text, text) to authenticated;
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
grant execute on function public.place_decoration(uuid, text, text, integer, text) to authenticated;
grant execute on function public.daily_check_in(uuid, text) to authenticated;
grant execute on function public.claim_mission_reward(uuid, text) to authenticated;
grant execute on function public.submit_minigame_score(uuid, text, integer, text) to authenticated;
