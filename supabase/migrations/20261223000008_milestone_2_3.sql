-- ============================================================================
-- TOGETHER GARDEN — Migration 0008: Milestone 2 & 3 (Co-op Synergy & Memories)
-- SAFE, ADDITIVE ONLY: preserves all existing tables, rows, RPCs, and RLS.
-- Adds:
--   1. public.shared_memories (auto-recorded couple farm milestones + RLS + Realtime)
--   2. Couple Synergy watering boost in tend_plot (Partner B waters Partner A's crop!)
--   3. Lightweight non-blocking triggers to record shared farm memories
--   4. Additive shared_memories & recent_events keys in get_couple_bootstrap
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SHARED MEMORIES TABLE (100% RLS, SELECT-only for members)
-- ----------------------------------------------------------------------------
create table if not exists public.shared_memories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  memory_key text not null,
  title_vi text not null,
  description_vi text not null,
  icon_emoji text not null default '💖',
  actor_id uuid references public.profiles(id),
  unlocked_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, memory_key)
);

create index if not exists idx_shared_memories_couple_unlocked
  on public.shared_memories (couple_id, unlocked_at desc);

alter table public.shared_memories enable row level security;

drop policy if exists "shared_memories_select_member" on public.shared_memories;
create policy "shared_memories_select_member"
  on public.shared_memories for select to authenticated
  using (public.is_couple_member(couple_id));

-- Helper to record milestone idempotently
create or replace function public._record_shared_memory(
  p_couple_id uuid,
  p_memory_key text,
  p_title_vi text,
  p_description_vi text,
  p_icon_emoji text default '💖',
  p_actor_id uuid default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.shared_memories (couple_id, memory_key, title_vi, description_vi, icon_emoji, actor_id)
  values (p_couple_id, p_memory_key, p_title_vi, p_description_vi, p_icon_emoji, p_actor_id)
  on conflict (couple_id, memory_key) do nothing;
$$;

-- Backfill welcome memory for existing couples
do $$
declare
  v_c record;
begin
  for v_c in select id, name, created_by from public.couples loop
    perform public._record_shared_memory(
      v_c.id,
      'welcome_garden',
      'Khởi Đầu Khu Vườn',
      'Cùng nhau đặt những viên gạch đầu tiên cho "' || v_c.name || '"!',
      '🌱',
      v_c.created_by
    );
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 2. LIGHTWEIGHT AUTO-MEMORY TRIGGERS (zero impact on existing RPC contracts)
-- ----------------------------------------------------------------------------
create or replace function public.tg_record_memory_from_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.event_type = 'crop_harvested' then
    perform public._record_shared_memory(new.couple_id, 'first_harvest', 'Mùa Gặt Đầu Tiên', 'Hai đứa đã cùng thu hoạch vụ mùa đầu tay trong khu vườn!', '🌾', new.actor_id);
  elsif new.event_type = 'factory_built' then
    perform public._record_shared_memory(new.couple_id, 'first_factory', 'Xưởng Thủ Công Đôi Ta', 'Xây dựng công trình chế biến nông sản đầu tiên!', '🏗️', new.actor_id);
  elsif new.event_type = 'order_completed' then
    perform public._record_shared_memory(new.couple_id, 'first_delivery', 'Chuyến Xe Giao Hàng Đầu', 'Hoàn thành chuyến xe giao hàng đầu tiên cho hàng xóm!', '🚚', new.actor_id);
  elsif new.event_type = 'pet_adopted' then
    perform public._record_shared_memory(new.couple_id, 'first_pet', 'Bạn Nhỏ Về Nhà', 'Đón bé thú cưng đáng yêu vào gia đình chung!', '🐾', new.actor_id);
  elsif new.event_type = 'coop_water' then
    perform public._record_shared_memory(new.couple_id, 'first_coop_water', 'Đồng Lòng Chăm Vườn', 'Một người gieo hạt, người kia tưới nước — thưởng đồng lòng đầu tiên!', '💞', new.actor_id);
  end if;
  return new;
end;
$$;

drop trigger if exists tr_game_events_record_memory on public.game_events;
create trigger tr_game_events_record_memory
  after insert on public.game_events
  for each row execute function public.tg_record_memory_from_event();

create or replace function public.tg_record_memory_from_fish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._record_shared_memory(new.couple_id, 'first_fish', 'Buổi Câu Cá Bên Hồ Sen', 'Câu được chú cá đầu tiên tại bến hồ yên bình!', '🎣', new.last_caught_by);
  if new.fish_id = 'fish_rong_sakura' then
    perform public._record_shared_memory(new.couple_id, 'legendary_fish', 'Cá Rồng Anh Đào', 'Kỷ niệm cực hiếm: cùng bắt được báu vật của hồ sen!', '🐉', new.last_caught_by);
  end if;
  return new;
end;
$$;

drop trigger if exists tr_fish_collection_record_memory on public.fish_collection;
create trigger tr_fish_collection_record_memory
  after insert or update on public.fish_collection
  for each row execute function public.tg_record_memory_from_fish();

create or replace function public.tg_record_memory_from_couple_level()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.level >= 5 and coalesce(old.level, 1) < 5 then
    perform public._record_shared_memory(new.id, 'couple_level_5', 'Nông Trại Cấp 5', 'Hai đứa đã cùng vun đắp khu vườn lên Cấp 5!', '✨', null);
  end if;
  if new.level >= 10 and coalesce(old.level, 1) < 10 then
    perform public._record_shared_memory(new.id, 'couple_level_10', 'Nông Trại Cấp 10', 'Cột mốc đáng tự hào: khu vườn chung đạt Cấp 10!', '👑', null);
  end if;
  return new;
end;
$$;

drop trigger if exists tr_couples_record_level_memory on public.couples;
create trigger tr_couples_record_level_memory
  after update of level on public.couples
  for each row execute function public.tg_record_memory_from_couple_level();

-- ----------------------------------------------------------------------------
-- 3. UPGRADE tend_plot WITH COUPLE CO-OP SYNERGY BONUS (backward-compatible)
--    If Partner B waters a crop planted by Partner A:
--      +25% extra water boost, +2 Hearts & +8 XP Couple Bonus!
-- ----------------------------------------------------------------------------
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
  v_boost integer := 0;
  v_coop_bonus boolean := false;
  v_couple public.couples;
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
    v_boost := v_crop.water_boost_seconds;
    if v_plot.planted_by is not null and v_plot.planted_by <> v_uid then
      v_coop_bonus := true;
      v_boost := round(v_boost * 1.25)::integer;
      v_couple := public._adjust_couple_economy(v_plot.couple_id, v_uid, 0, 2, 8, 'coop_water_bonus', p_idempotency_key);
      perform public._emit_event(
        v_plot.couple_id, v_uid, 'coop_water',
        jsonb_build_object('plot_index', v_plot.plot_index, 'crop_id', v_crop.id),
        'Đồng lòng tưới cây! 💞',
        'Người yêu vừa tưới giúp cây bạn gieo (+2 tim & tăng tốc mọc)!',
        'coop_water:' || v_plot.id::text || ':' || to_char(v_now, 'YYYYMMDDHH24MI')
      );
    else
      select * into v_couple from public.couples where id = v_plot.couple_id;
    end if;
    v_new_ready := greatest(v_now, v_plot.ready_at - make_interval(secs => v_boost));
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
    select * into v_couple from public.couples where id = v_plot.couple_id;
  else
    raise exception 'INVALID_TEND_ACTION' using errcode = 'P0001';
  end if;

  v_res := jsonb_build_object(
    'plot', to_jsonb(v_plot),
    'couple', to_jsonb(v_couple),
    'coop_bonus', v_coop_bonus,
    'item_id', v_item_id,
    'item_qty', v_inv_qty,
    'server_time', v_now
  );
  perform public._save_idempotency(v_plot.couple_id, v_uid, p_idempotency_key, 'tend_plot', v_res);
  return v_res;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. ADDITIVE UPDATE TO get_couple_bootstrap (adds shared_memories & recent_events)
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
  perform public._ensure_farm_factories(p_couple_id);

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
    'farm_factories', coalesce((select jsonb_agg(to_jsonb(ff) order by ff.factory_id) from public.farm_factories ff where ff.couple_id = p_couple_id), '[]'::jsonb),
    'factory_jobs', coalesce((select jsonb_agg(to_jsonb(fj) order by fj.ready_at asc) from public.factory_jobs fj where fj.couple_id = p_couple_id and fj.status = 'queued'), '[]'::jsonb),
    'fish_collection', coalesce((select jsonb_agg(to_jsonb(fc) order by fc.last_caught_at desc) from public.fish_collection fc where fc.couple_id = p_couple_id), '[]'::jsonb),
    'shared_memories', coalesce((select jsonb_agg(to_jsonb(sm) order by sm.unlocked_at desc) from (select * from public.shared_memories where couple_id = p_couple_id order by unlocked_at desc limit 30) sm), '[]'::jsonb),
    'recent_events', coalesce((select jsonb_agg(to_jsonb(ge) order by ge.created_at desc) from (select * from public.game_events where couple_id = p_couple_id order by created_at desc limit 20) ge), '[]'::jsonb),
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
-- 5. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.shared_memories;
    exception when duplicate_object then null; end;
  end if;
end $$;
