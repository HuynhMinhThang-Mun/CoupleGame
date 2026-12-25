-- ============================================================================
-- TOGETHER GARDEN — Migration 0018: Live Gameplay Audit Security & Balance Fix
--   1. [P0 SECURITY] Re-lock deprecated `public.submit_minigame_score`
--      (migration 0017 accidentally overwrote the 0010 lockdown and re-granted
--      EXECUTE to `authenticated`, allowing direct forged-score coin minting).
--   2. [P2 CONSISTENCY] Align the real server-authoritative minigame RPCs
--      (`start_minigame_session`, `flip_memory_pair`, `submit_minigame_session`)
--      to the intended v0.7.3 reward cap: max 3 rewarded plays/day, 5..25 xu.
-- Status: SAFE, ADDITIVE & NON-DESTRUCTIVE (zero DROP/TRUNCATE).
-- Do NOT run automatically on Supabase Production without backup & review.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LOCK DOWN DEPRECATED `submit_minigame_score`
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
begin
  raise exception 'DEPRECATED_RPC: submit_minigame_score đã bị vô hiệu hóa. Hãy dùng start_minigame_session / flip_memory_pair / submit_minigame_session.' using errcode = '42501';
end;
$$;

revoke all on function public.submit_minigame_score(uuid, text, integer, text) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. ALIGN `start_minigame_session` TO v0.7.3 CAP (3 rewarded plays / UTC day)
-- ----------------------------------------------------------------------------
create or replace function public.start_minigame_session(
  p_couple_id uuid,
  p_game_key text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_now timestamptz := timezone('utc', now());
  v_icons text[] := array['🍓', '🌸', '🐰', '🌻', '🍰', '💌', '🍓', '🌸', '🐰', '🌻', '🍰', '💌'];
  v_i integer;
  v_j integer;
  v_tmp text;
  v_deck jsonb := '[]'::jsonb;
  v_challenge public.minigame_challenges;
  v_plays_today integer;
  v_res jsonb;
begin
  v_uid := public._assert_active_couple_member(p_couple_id);
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;
  if p_game_key not in ('memory_match', 'harvest_catch', 'love_quiz') then
    raise exception 'INVALID_GAME' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  update public.minigame_challenges
  set status = 'expired'
  where user_id = v_uid and game_key = p_game_key and status = 'active';

  if p_game_key = 'memory_match' then
    for v_i in reverse 12..2 loop
      v_j := 1 + floor(public._csprng_unit() * v_i)::integer;
      v_tmp := v_icons[v_i];
      v_icons[v_i] := v_icons[v_j];
      v_icons[v_j] := v_tmp;
    end loop;
    v_deck := to_jsonb(v_icons);
  else
    v_deck := jsonb_build_object('seed', encode(gen_random_bytes(8), 'hex'));
  end if;

  insert into public.minigame_challenges (
    couple_id, user_id, game_key, deck_layout, status, started_at, expires_at, idempotency_key
  ) values (
    p_couple_id,
    v_uid,
    p_game_key,
    v_deck,
    'active',
    v_now,
    v_now + interval '15 minutes',
    v_key
  )
  returning * into v_challenge;

  select count(*) into v_plays_today
  from public.minigame_sessions
  where couple_id = p_couple_id
    and user_id = v_uid
    and coins_awarded > 0
    and created_at >= date_trunc('day', v_now);

  -- NEVER return deck_layout to client; v0.7.3 cap = 3 rewarded plays/day
  v_res := jsonb_build_object(
    'session_id', v_challenge.id,
    'game_key', v_challenge.game_key,
    'card_count', case when p_game_key = 'memory_match' then 12 else 0 end,
    'reward_plays_remaining', greatest(0, 3 - v_plays_today),
    'started_at', v_challenge.started_at,
    'expires_at', v_challenge.expires_at,
    'server_time', v_now
  );
  perform public._save_idempotency(p_couple_id, v_uid, v_key, 'start_minigame_session', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. ALIGN `flip_memory_pair` TO v0.7.3 CAP (max 3/day, 5..25 xu)
-- ----------------------------------------------------------------------------
create or replace function public.flip_memory_pair(
  p_session_id uuid,
  p_first_index integer,
  p_second_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := timezone('utc', now());
  v_ch public.minigame_challenges;
  v_first_icon text;
  v_second_icon text;
  v_matched boolean;
  v_next_matched integer[];
  v_next_moves integer;
  v_score integer := null;
  v_coins integer := null;
  v_plays_today integer;
  v_couple public.couples;
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_ch
  from public.minigame_challenges
  where id = p_session_id
  for update;

  if not found or v_ch.game_key <> 'memory_match' then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_ch.user_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform public._assert_active_couple_member(v_ch.couple_id);

  if v_ch.status <> 'active' then
    raise exception 'SESSION_CLOSED: Ván chơi đã kết thúc.' using errcode = 'P0001';
  end if;
  if v_now > v_ch.expires_at then
    update public.minigame_challenges set status = 'expired' where id = v_ch.id;
    raise exception 'SESSION_EXPIRED: Ván chơi đã hết hạn.' using errcode = 'P0001';
  end if;

  if p_first_index is null or p_second_index is null
    or p_first_index < 0 or p_first_index > 11
    or p_second_index < 0 or p_second_index > 11
    or p_first_index = p_second_index then
    raise exception 'INVALID_MOVE: Lượt lật thẻ không hợp lệ.' using errcode = 'P0001';
  end if;

  if p_first_index = any(v_ch.matched_indices) or p_second_index = any(v_ch.matched_indices) then
    raise exception 'ALREADY_MATCHED: Thẻ này đã được ghép rồi.' using errcode = 'P0001';
  end if;

  v_first_icon := v_ch.deck_layout ->> p_first_index;
  v_second_icon := v_ch.deck_layout ->> p_second_index;
  v_next_moves := v_ch.moves_count + 1;
  v_matched := (v_first_icon is not null and v_first_icon = v_second_icon);
  v_next_matched := case
    when v_matched then v_ch.matched_indices || array[p_first_index, p_second_index]
    else v_ch.matched_indices
  end;

  if array_length(v_next_matched, 1) >= 12 then
    v_score := greatest(40, least(220, 220 - v_next_moves * 10));

    perform pg_advisory_xact_lock(
      hashtextextended('tg:mg_daily:' || v_ch.couple_id::text || ':' || v_uid::text || ':' || v_day, 0)
    );

    select count(*) into v_plays_today
    from public.minigame_sessions
    where couple_id = v_ch.couple_id
      and user_id = v_uid
      and coins_awarded > 0
      and created_at >= date_trunc('day', v_now);

    -- v0.7.3: max 3 rewarded plays/day, 5..25 xu
    v_coins := case
      when v_plays_today < 3 then least(25, greatest(5, v_score / 8))
      else 0
    end;

    update public.minigame_challenges
    set
      moves_count = v_next_moves,
      matched_indices = v_next_matched,
      status = 'completed',
      score = v_score,
      coins_awarded = v_coins,
      completed_at = v_now
    where id = v_ch.id;

    insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded)
    values (v_ch.couple_id, v_uid, 'memory_match', v_score, v_coins);

    if v_coins > 0 then
      v_couple := public._adjust_couple_economy(
        v_ch.couple_id, v_uid, v_coins, 1, 15,
        'minigame_memory_match', 'mg_' || v_ch.id::text
      );
    else
      select * into v_couple from public.couples where id = v_ch.couple_id;
    end if;

    return jsonb_build_object(
      'matched', v_matched,
      'first_index', p_first_index,
      'second_index', p_second_index,
      'first_icon', v_first_icon,
      'second_icon', v_second_icon,
      'moves_count', v_next_moves,
      'matched_indices', v_next_matched,
      'completed', true,
      'score', v_score,
      'coins_awarded', v_coins,
      'couple', to_jsonb(v_couple),
      'server_time', v_now
    );
  end if;

  update public.minigame_challenges
  set moves_count = v_next_moves, matched_indices = v_next_matched
  where id = v_ch.id;

  return jsonb_build_object(
    'matched', v_matched,
    'first_index', p_first_index,
    'second_index', p_second_index,
    'first_icon', v_first_icon,
    'second_icon', v_second_icon,
    'moves_count', v_next_moves,
    'matched_indices', v_next_matched,
    'completed', false,
    'server_time', v_now
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. ALIGN `submit_minigame_session` TO v0.7.3 CAP (max 3/day, 5..25 xu)
-- ----------------------------------------------------------------------------
create or replace function public.submit_minigame_session(
  p_session_id uuid,
  p_payload jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_prev jsonb;
  v_now timestamptz := timezone('utc', now());
  v_ch public.minigame_challenges;
  v_elapsed_sec numeric;
  v_verified_score integer := 0;
  v_claimed_events integer := 0;
  v_max_possible integer := 0;
  v_plays_today integer;
  v_coins integer := 0;
  v_couple public.couples;
  v_day text := to_char(timezone('utc', now()), 'YYYY-MM-DD');
  v_res jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if v_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = 'P0001';
  end if;

  perform public._lock_idempotency(v_uid, v_key);
  v_prev := public._check_idempotency(v_uid, v_key);
  if v_prev is not null then return v_prev; end if;

  select * into v_ch
  from public.minigame_challenges
  where id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_ch.user_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform public._assert_active_couple_member(v_ch.couple_id);

  if v_ch.game_key = 'memory_match' then
    raise exception 'USE_FLIP_MEMORY_PAIR: Mini-game lật thẻ phải xác minh từng lượt qua flip_memory_pair.' using errcode = 'P0001';
  end if;
  if v_ch.status <> 'active' then
    raise exception 'SESSION_CLOSED: Phiên chơi đã kết thúc.' using errcode = 'P0001';
  end if;
  if v_now > v_ch.expires_at then
    update public.minigame_challenges set status = 'expired' where id = v_ch.id;
    raise exception 'SESSION_EXPIRED: Phiên chơi đã hết hạn.' using errcode = 'P0001';
  end if;

  v_elapsed_sec := extract(epoch from (v_now - v_ch.started_at));

  if v_ch.game_key = 'love_quiz' then
    select count(*)::integer into v_verified_score
    from public.couple_question_answers
    where couple_id = v_ch.couple_id
      and user_id = v_uid
      and created_at >= v_ch.started_at
      and created_at <= v_now;
    v_verified_score := least(160, v_verified_score * 40);
  elsif v_ch.game_key = 'harvest_catch' then
    if v_elapsed_sec < 15 then
      raise exception 'SESSION_TOO_SHORT: Phiên chơi chưa đủ thời gian hợp lệ.' using errcode = 'P0001';
    end if;
    v_claimed_events := coalesce(jsonb_array_length(coalesce(p_payload -> 'timestamps_ms', '[]'::jsonb)), 0);
    v_max_possible := least(180, floor(least(60, v_elapsed_sec) * 3)::integer);
    v_verified_score := least(v_max_possible, greatest(0, v_claimed_events * 6));
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('tg:mg_daily:' || v_ch.couple_id::text || ':' || v_uid::text || ':' || v_day, 0)
  );

  select count(*) into v_plays_today
  from public.minigame_sessions
  where couple_id = v_ch.couple_id
    and user_id = v_uid
    and coins_awarded > 0
    and created_at >= date_trunc('day', v_now);

  -- v0.7.3: max 3 rewarded plays/day, 5..25 xu
  v_coins := case
    when v_plays_today < 3 and v_verified_score > 0 then least(25, greatest(5, v_verified_score / 8))
    else 0
  end;

  update public.minigame_challenges
  set
    status = 'completed',
    score = v_verified_score,
    coins_awarded = v_coins,
    completed_at = v_now
  where id = v_ch.id;

  insert into public.minigame_sessions (couple_id, user_id, game_key, score, coins_awarded)
  values (v_ch.couple_id, v_uid, v_ch.game_key, v_verified_score, v_coins);

  if v_coins > 0 then
    v_couple := public._adjust_couple_economy(
      v_ch.couple_id, v_uid, v_coins, 1, 15,
      'minigame_' || v_ch.game_key, v_key
    );
  else
    select * into v_couple from public.couples where id = v_ch.couple_id;
  end if;

  v_res := jsonb_build_object(
    'score', v_verified_score,
    'coins_awarded', v_coins,
    'couple', to_jsonb(v_couple),
    'server_time', v_now
  );
  perform public._save_idempotency(v_ch.couple_id, v_uid, v_key, 'submit_minigame_session', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. STRICT EXECUTE PERMISSIONS
-- ----------------------------------------------------------------------------
revoke all on function public.start_minigame_session(uuid, text, text) from public, anon, authenticated;
revoke all on function public.flip_memory_pair(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.submit_minigame_session(uuid, jsonb, text) from public, anon, authenticated;

grant execute on function public.start_minigame_session(uuid, text, text) to authenticated;
grant execute on function public.flip_memory_pair(uuid, integer, integer) to authenticated;
grant execute on function public.submit_minigame_session(uuid, jsonb, text) to authenticated;
