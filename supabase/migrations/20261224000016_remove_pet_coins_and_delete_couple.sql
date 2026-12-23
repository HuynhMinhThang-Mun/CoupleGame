-- ============================================================================
-- TOGETHER GARDEN — Migration 0016:
--   1. Remove coin reward bug from ALL pet interactions (`perform_pet_action`)
--   2. Add safe Couple Deletion & Leave/Cancel RPCs:
--      - `public.delete_couple_space(p_couple_id, p_confirm_text)` (owner only)
--      - `public.leave_couple_space(p_couple_id)` (pending_confirm or partner)
--   3. Allow previously-left/rejected partner to cleanly re-join via invite code
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE (zero DROP/TRUNCATE).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. REMOVE COIN BUFF FROM ALL PET INTERACTIONS (v_coins = 0 everywhere)
--    Keeps pet stat recovery, pet XP/level/accessories, hearts, XP & missions.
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
  v_coins integer := 0; -- Strictly zero: pet interactions must NEVER mint coins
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
        v_dh := 48; v_dhp := 18; v_de := 10; v_xp := 28; v_coins := 0;
      elsif p_item_id = 'food_milk' then
        v_dh := 26; v_dhp := 12; v_de := 16; v_xp := 18; v_coins := 0;
      else
        v_dh := 32; v_dhp := 10; v_de := 6; v_xp := 16; v_coins := 0;
      end if;
    else
      v_dh := 14; v_dhp := 5; v_xp := 8; v_coins := 0;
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

    v_dhy := 42; v_dhp := 10; v_de := -5; v_xp := 16; v_coins := 0;
    v_pet.is_sleeping := false;
  elsif p_action = 'play' then
    if v_pet.energy < 10 then
      raise exception 'PET_TIRED: Bé đang buồn ngủ, hãy cho bé nghỉ ngơi nhé!' using errcode = 'P0001';
    end if;
    v_dhp := 28; v_de := -14; v_dh := -6; v_dhy := -6; v_xp := 20; v_coins := 0; v_hearts := 2;
    v_pet.is_sleeping := false;
  elsif p_action = 'pet' then
    v_dhp := 14; v_xp := 10; v_coins := 0; v_hearts := 1;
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
    v_dh, v_dhp, v_dhy, v_de, v_xp, 0, v_key
  );

  v_couple := public._adjust_couple_economy(v_pet.couple_id, v_uid, 0, v_hearts, v_xp, 'pet_' || p_action, v_key);

  if p_action in ('feed', 'bathe', 'play', 'pet') then
    perform public._progress_mission(v_pet.couple_id, 'care_pet', 1);
    perform public._progress_mission(v_pet.couple_id, 'weekly_pet_care', 1);
  end if;

  v_res := jsonb_build_object(
    'pet', to_jsonb(v_pet),
    'couple', to_jsonb(v_couple),
    'item_id', p_item_id,
    'item_qty', v_inv_qty,
    'coins_gained', 0,
    'server_time', v_now
  );
  perform public._save_idempotency(v_pet.couple_id, v_uid, v_key, 'perform_pet_action', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. ALLOW PREVIOUSLY-LEFT / REJECTED PARTNER TO RE-JOIN SAME COUPLE CLEANLY
-- ----------------------------------------------------------------------------
create or replace function public.join_couple_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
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

  -- Mark invite consumed and create/reactivate pending_confirm member
  update public.couple_invites
  set used_by = v_uid, used_at = timezone('utc', now())
  where id = v_invite.id;

  insert into public.couple_members (couple_id, user_id, role, status, owner_confirmed, partner_confirmed)
  values (v_couple.id, v_uid, 'partner', 'pending_confirm', false, true)
  on conflict (couple_id, user_id) do update
    set role = 'partner',
        status = 'pending_confirm',
        owner_confirmed = false,
        partner_confirmed = true,
        joined_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    where public.couple_members.status = 'left';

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

-- ----------------------------------------------------------------------------
-- 3. DELETE COUPLE SPACE (Owner only — atomic cascade, explicit confirmation)
-- ----------------------------------------------------------------------------
create or replace function public.delete_couple_space(
  p_couple_id uuid,
  p_confirm_text text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_couple public.couples;
  v_member public.couple_members;
  v_now timestamptz := timezone('utc', now());
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_couple
  from public.couples
  where id = p_couple_id
  for update;

  if not found then
    raise exception 'COUPLE_NOT_FOUND: Không tìm thấy không gian cặp đôi.' using errcode = 'P0002';
  end if;

  select * into v_member
  from public.couple_members
  where couple_id = p_couple_id
    and user_id = v_uid
    and status = 'active'
  for update;

  if not found or v_member.role <> 'owner' then
    raise exception 'FORBIDDEN: Chỉ chủ phòng mới có thể xóa vĩnh viễn không gian cặp đôi.'
      using errcode = '42501';
  end if;

  if upper(trim(coalesce(p_confirm_text, ''))) <> 'XOA' then
    raise exception 'CONFIRM_REQUIRED: Vui lòng nhập chính xác XOA để xác nhận xóa cặp đôi.'
      using errcode = 'P0001';
  end if;

  -- Detach push subscriptions cleanly (profiles & auth.users remain intact)
  update public.push_subscriptions
  set couple_id = null
  where couple_id = p_couple_id;

  -- Delete couple row — ON DELETE CASCADE atomically cleans all related tables
  delete from public.couples
  where id = p_couple_id;

  return jsonb_build_object(
    'deleted', true,
    'couple_id', p_couple_id,
    'couple_name', v_couple.name,
    'server_time', v_now
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. LEAVE COUPLE SPACE / CANCEL PENDING JOIN (Partner or pending_confirm)
-- ----------------------------------------------------------------------------
create or replace function public.leave_couple_space(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_member public.couple_members;
  v_prev_status text;
  v_now timestamptz := timezone('utc', now());
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  perform 1 from public.couples where id = p_couple_id for update;
  if not found then
    raise exception 'COUPLE_NOT_FOUND: Không tìm thấy không gian cặp đôi.' using errcode = 'P0002';
  end if;

  select * into v_member
  from public.couple_members
  where couple_id = p_couple_id
    and user_id = v_uid
    and status in ('pending_confirm', 'active')
  for update;

  if not found then
    raise exception 'NOT_IN_COUPLE: Bạn không thuộc không gian cặp đôi này.' using errcode = 'P0002';
  end if;

  if v_member.role = 'owner' and v_member.status = 'active' then
    raise exception 'OWNER_MUST_DELETE: Chủ phòng không thể rời phòng. Hãy dùng tính năng Xóa cặp đôi.'
      using errcode = 'P0001';
  end if;

  v_prev_status := v_member.status;

  update public.couple_members
  set status = 'left',
      owner_confirmed = false,
      partner_confirmed = false
  where id = v_member.id;

  update public.push_subscriptions
  set couple_id = null
  where user_id = v_uid
    and couple_id = p_couple_id;

  if v_prev_status = 'active' then
    perform public._emit_event(
      p_couple_id,
      v_uid,
      'partner_left',
      jsonb_build_object('user_id', v_uid),
      'Người yêu đã rời khỏi cặp đôi',
      'Không gian chung vẫn được giữ nguyên. Bạn có thể tạo mã mời mới hoặc xóa không gian này.',
      'left:' || v_member.id::text || ':' || to_char(v_now, 'YYYYMMDDHH24MISS')
    );
  end if;

  return jsonb_build_object(
    'left', true,
    'couple_id', p_couple_id,
    'previous_status', v_prev_status,
    'server_time', v_now
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. STRICT EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
revoke all on function public.perform_pet_action(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.join_couple_invite(text) from public, anon, authenticated;
revoke all on function public.delete_couple_space(uuid, text) from public, anon, authenticated;
revoke all on function public.leave_couple_space(uuid) from public, anon, authenticated;

grant execute on function public.perform_pet_action(uuid, text, text, text) to authenticated;
grant execute on function public.join_couple_invite(text) to authenticated;
grant execute on function public.delete_couple_space(uuid, text) to authenticated;
grant execute on function public.leave_couple_space(uuid) to authenticated;
