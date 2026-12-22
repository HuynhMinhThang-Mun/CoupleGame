-- ============================================================================
-- TOGETHER GARDEN — Migration 0001: Core Schema
-- Normalized, indexed, UTC-authoritative, anti-duplication schema for couples.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger function for updated_at
create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. PROFILES (1-1 with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  avatar_key text not null default 'bunny_peach',
  bio text not null default '' check (char_length(bio) <= 160),
  birthday date,
  theme_pref text not null default 'system' check (theme_pref in ('system', 'light', 'dark')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger tr_profiles_updated_at
  before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Thành viên'
  );
  insert into public.profiles (id, display_name, avatar_key)
  values (new.id, left(v_name, 40), coalesce(nullif(new.raw_user_meta_data ->> 'avatar_key', ''), 'bunny_peach'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. COUPLES, MEMBERS & INVITES
-- ----------------------------------------------------------------------------
create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  love_start_date date not null default current_date,
  coins bigint not null default 250 check (coins >= 0),
  hearts bigint not null default 20 check (hearts >= 0),
  level integer not null default 1 check (level >= 1),
  xp bigint not null default 0 check (xp >= 0),
  streak_count integer not null default 0 check (streak_count >= 0),
  last_streak_date date,
  house_theme text not null default 'warm_meadow',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger tr_couples_updated_at
  before update on public.couples
  for each row execute function public.tg_set_updated_at();

create table if not exists public.couple_members (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'partner' check (role in ('owner', 'partner')),
  status text not null default 'active' check (status in ('pending_confirm', 'active', 'left')),
  nickname text not null default '' check (char_length(nickname) <= 30),
  owner_confirmed boolean not null default false,
  partner_confirmed boolean not null default false,
  joined_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, user_id)
);

-- A user can belong to at most one non-left couple space
create unique index if not exists idx_couple_members_one_active_per_user
  on public.couple_members (user_id)
  where status in ('pending_confirm', 'active');

create index if not exists idx_couple_members_couple_status
  on public.couple_members (couple_id, status);

create trigger tr_couple_members_updated_at
  before update on public.couple_members
  for each row execute function public.tg_set_updated_at();

-- Hard DB-level enforcement: maximum 2 active/pending members per Couple Space
create or replace function public.enforce_max_two_couple_members()
returns trigger
language plpgsql
as $$
declare
  v_count integer;
begin
  if new.status in ('pending_confirm', 'active') then
    perform 1 from public.couples where id = new.couple_id for update;
    select count(*) into v_count
    from public.couple_members
    where couple_id = new.couple_id
      and status in ('pending_confirm', 'active')
      and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_count >= 2 then
      raise exception 'COUPLE_FULL: Không gian này đã đủ 2 thành viên.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_enforce_max_two_members on public.couple_members;
create trigger tr_enforce_max_two_members
  before insert or update on public.couple_members
  for each row execute function public.enforce_max_two_couple_members();

create table if not exists public.couple_invites (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  code_hash text not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid references public.profiles(id),
  used_at timestamptz,
  revoked boolean not null default false,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_couple_invites_active_hash
  on public.couple_invites (code_hash)
  where revoked = false and used_at is null;

create index if not exists idx_couple_invites_couple
  on public.couple_invites (couple_id, created_at desc);

-- Rate limiting table for invite lookups (anti brute-force 6-digit codes)
create table if not exists public.invite_rate_limits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  attempt_count integer not null default 0,
  window_started_at timestamptz not null default timezone('utc', now()),
  blocked_until timestamptz
);

-- ----------------------------------------------------------------------------
-- 3. IDEMPOTENCY KEYS (Anti-duplication across retries & concurrent taps)
-- ----------------------------------------------------------------------------
create table if not exists public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_key text not null check (char_length(action_key) between 8 and 128),
  action_type text not null,
  response jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, action_key)
);

create index if not exists idx_idempotency_keys_created_at
  on public.idempotency_keys (created_at);

-- ----------------------------------------------------------------------------
-- 4. CATALOG TABLES (Read-only for authenticated users)
-- ----------------------------------------------------------------------------
create table if not exists public.items (
  id text primary key,
  name_vi text not null,
  category text not null check (
    category in (
      'seed', 'crop', 'animal_product', 'crafted',
      'pet_food', 'pet_toy', 'pet_care', 'accessory',
      'furniture', 'decoration', 'fertilizer'
    )
  ),
  buy_price integer not null default 0 check (buy_price >= 0),
  sell_price integer not null default 0 check (sell_price >= 0),
  unlock_level integer not null default 1 check (unlock_level >= 1),
  description_vi text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0
);

create table if not exists public.crops (
  id text primary key,
  name_vi text not null,
  seed_item_id text not null references public.items(id),
  harvest_item_id text not null references public.items(id),
  growth_seconds integer not null check (growth_seconds > 0),
  water_boost_seconds integer not null default 0 check (water_boost_seconds >= 0),
  fertilize_boost_seconds integer not null default 0 check (fertilize_boost_seconds >= 0),
  yield_min integer not null default 1 check (yield_min >= 1),
  yield_max integer not null default 2 check (yield_max >= yield_min),
  xp_reward integer not null default 10 check (xp_reward >= 0),
  unlock_level integer not null default 1 check (unlock_level >= 1),
  color_hex text not null default '#f06c8e',
  sort_order integer not null default 0
);

create table if not exists public.recipes (
  id text primary key,
  name_vi text not null,
  output_item_id text not null references public.items(id),
  output_qty integer not null default 1 check (output_qty >= 1),
  ingredients jsonb not null, -- [{"item_id": "...", "qty": 2}]
  coin_cost integer not null default 0 check (coin_cost >= 0),
  xp_reward integer not null default 20 check (xp_reward >= 0),
  unlock_level integer not null default 1 check (unlock_level >= 1),
  category text not null default 'kitchen' check (category in ('kitchen', 'workshop', 'pet')),
  sort_order integer not null default 0
);

create table if not exists public.couple_questions (
  id text primary key,
  question_vi text not null,
  category text not null default 'love' check (category in ('love', 'fun', 'future', 'memories', 'daily')),
  sort_order integer not null default 0
);

-- ----------------------------------------------------------------------------
-- 5. SHARED PETS
-- ----------------------------------------------------------------------------
create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  species text not null check (species in ('dog', 'cat', 'bunny', 'panda', 'fox', 'shiba')),
  name text not null check (char_length(trim(name)) between 1 and 24),
  color_variant text not null default 'cream',
  active_accessory text references public.items(id),
  unlocked_accessories text[] not null default '{}',
  hunger numeric(5,2) not null default 82 check (hunger between 0 and 100),
  happiness numeric(5,2) not null default 85 check (happiness between 0 and 100),
  hygiene numeric(5,2) not null default 80 check (hygiene between 0 and 100),
  energy numeric(5,2) not null default 90 check (energy between 0 and 100),
  xp bigint not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  is_sleeping boolean not null default false,
  last_stat_sync_at timestamptz not null default timezone('utc', now()),
  last_interacted_by uuid references public.profiles(id),
  last_interacted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_pets_couple_id on public.pets (couple_id);

create trigger tr_pets_updated_at
  before update on public.pets
  for each row execute function public.tg_set_updated_at();

create table if not exists public.pet_actions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  pet_id uuid not null references public.pets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_type text not null check (action_type in ('feed', 'bathe', 'play', 'pet', 'sleep', 'wake', 'rename', 'style')),
  item_id text references public.items(id),
  delta_hunger numeric(5,2) not null default 0,
  delta_happiness numeric(5,2) not null default 0,
  delta_hygiene numeric(5,2) not null default 0,
  delta_energy numeric(5,2) not null default 0,
  xp_gained integer not null default 0,
  coins_gained integer not null default 0,
  idempotency_key text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, idempotency_key)
);

create index if not exists idx_pet_actions_pet_created
  on public.pet_actions (pet_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 6. SHARED FARM
-- ----------------------------------------------------------------------------
create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null unique references public.couples(id) on delete cascade,
  name text not null default 'Nông Trại Hạnh Phúc',
  level integer not null default 1 check (level >= 1),
  unlocked_plots integer not null default 4 check (unlocked_plots between 1 and 16),
  barn_capacity integer not null default 4 check (barn_capacity between 2 and 12),
  total_harvests bigint not null default 0 check (total_harvests >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger tr_farms_updated_at
  before update on public.farms
  for each row execute function public.tg_set_updated_at();

create table if not exists public.farm_plots (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  plot_index integer not null check (plot_index between 0 and 15),
  is_unlocked boolean not null default false,
  crop_id text references public.crops(id),
  planted_by uuid references public.profiles(id),
  planted_at timestamptz,
  watered_at timestamptz,
  fertilized_at timestamptz,
  ready_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (farm_id, plot_index)
);

create index if not exists idx_farm_plots_couple_id on public.farm_plots (couple_id);

create trigger tr_farm_plots_updated_at
  before update on public.farm_plots
  for each row execute function public.tg_set_updated_at();

create table if not exists public.farm_animals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  species text not null check (species in ('chicken', 'duck', 'cow', 'pig', 'sheep', 'goat')),
  name text not null check (char_length(trim(name)) between 1 and 24),
  product_item_id text not null references public.items(id),
  production_seconds integer not null check (production_seconds > 0),
  fed_at timestamptz,
  product_ready_at timestamptz,
  happiness numeric(5,2) not null default 80 check (happiness between 0 and 100),
  total_collected integer not null default 0 check (total_collected >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_farm_animals_couple_id on public.farm_animals (couple_id);

create trigger tr_farm_animals_updated_at
  before update on public.farm_animals
  for each row execute function public.tg_set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. INVENTORY & DOUBLE-ENTRY TRANSACTION LEDGER
-- ----------------------------------------------------------------------------
create table if not exists public.inventories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  item_id text not null references public.items(id),
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, item_id)
);

create index if not exists idx_inventories_couple_id on public.inventories (couple_id);

create trigger tr_inventories_updated_at
  before update on public.inventories
  for each row execute function public.tg_set_updated_at();

create table if not exists public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid references public.profiles(id),
  item_id text references public.items(id),
  quantity_delta integer not null default 0,
  coins_delta bigint not null default 0,
  hearts_delta bigint not null default 0,
  reason text not null,
  ref_id uuid,
  idempotency_key text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_inventory_tx_couple_created
  on public.inventory_transactions (couple_id, created_at desc);

create unique index if not exists idx_inventory_tx_dedupe
  on public.inventory_transactions (couple_id, idempotency_key, coalesce(item_id, '__coins__'), reason);

-- NPC Farm Orders for dynamic economy
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  customer_name text not null,
  requirements jsonb not null, -- [{"item_id": "...", "qty": 2}]
  reward_coins integer not null check (reward_coins > 0),
  reward_xp integer not null default 15 check (reward_xp >= 0),
  reward_hearts integer not null default 2 check (reward_hearts >= 0),
  status text not null default 'open' check (status in ('open', 'completed', 'expired')),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '24 hours'),
  completed_by uuid references public.profiles(id),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_orders_couple_status on public.orders (couple_id, status);

-- ----------------------------------------------------------------------------
-- 8. SHARED HOME, BUILDINGS & DECORATIONS
-- ----------------------------------------------------------------------------
create table if not exists public.buildings (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  building_type text not null check (building_type in ('house', 'pet_room', 'barn', 'greenhouse', 'kitchen')),
  level integer not null default 1 check (level between 1 and 10),
  upgraded_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, building_type)
);

create trigger tr_buildings_updated_at
  before update on public.buildings
  for each row execute function public.tg_set_updated_at();

create table if not exists public.decorations (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  item_id text not null references public.items(id),
  room text not null check (room in ('living_room', 'pet_room', 'garden')),
  slot_index integer not null check (slot_index between 0 and 11),
  placed_by uuid references public.profiles(id),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, room, slot_index)
);

create trigger tr_decorations_updated_at
  before update on public.decorations
  for each row execute function public.tg_set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. DAILY MISSIONS, ACHIEVEMENTS & EVENTS
-- ----------------------------------------------------------------------------
create table if not exists public.daily_missions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  mission_key text not null,
  scope text not null default 'daily' check (scope in ('daily', 'weekly', 'shared', 'event')),
  period_key text not null, -- e.g. '2026-12-22' or '2026-W52'
  title_vi text not null,
  target integer not null check (target > 0),
  progress integer not null default 0 check (progress >= 0),
  reward_coins integer not null default 30 check (reward_coins >= 0),
  reward_hearts integer not null default 5 check (reward_hearts >= 0),
  reward_xp integer not null default 25 check (reward_xp >= 0),
  claimed boolean not null default false,
  claimed_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, mission_key, period_key)
);

create index if not exists idx_daily_missions_couple_period
  on public.daily_missions (couple_id, period_key);

create trigger tr_daily_missions_updated_at
  before update on public.daily_missions
  for each row execute function public.tg_set_updated_at();

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  achievement_key text not null,
  title_vi text not null,
  description_vi text not null,
  unlocked_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, achievement_key)
);

create table if not exists public.game_events (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_game_events_couple_created
  on public.game_events (couple_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 10. COUPLE SPACE (Moods, Messages, Diaries, Questions, Mini-games)
-- ----------------------------------------------------------------------------
create table if not exists public.moods (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  mood_key text not null check (mood_key in ('happy', 'love', 'sleepy', 'miss_you', 'hungry', 'excited', 'calm', 'sad')),
  note text not null default '' check (char_length(note) <= 100),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (couple_id, user_id)
);

create trigger tr_moods_updated_at
  before update on public.moods
  for each row execute function public.tg_set_updated_at();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  stamp text not null default 'heart',
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_messages_couple_created
  on public.messages (couple_id, created_at desc);

create table if not exists public.diaries (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  content text not null check (char_length(trim(content)) between 1 and 4000),
  mood_key text not null default 'happy',
  memory_date date not null default current_date,
  photo_path text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_diaries_couple_date
  on public.diaries (couple_id, memory_date desc, created_at desc);

create trigger tr_diaries_updated_at
  before update on public.diaries
  for each row execute function public.tg_set_updated_at();

create table if not exists public.couple_question_answers (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  question_id text not null references public.couple_questions(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  answer text not null check (char_length(trim(answer)) between 1 and 500),
  created_at timestamptz not null default timezone('utc', now()),
  unique (couple_id, question_id, user_id)
);

create table if not exists public.minigame_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_key text not null check (game_key in ('memory_match', 'harvest_catch', 'love_quiz')),
  score integer not null check (score >= 0 and score <= 10000),
  coins_awarded integer not null default 0 check (coins_awarded >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_minigames_couple_game
  on public.minigame_sessions (couple_id, game_key, score desc);

-- ----------------------------------------------------------------------------
-- 11. NOTIFICATIONS & WEB PUSH SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title_vi text not null,
  body_vi text not null,
  dedupe_key text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (recipient_id, dedupe_key)
);

create index if not exists idx_notifications_recipient_created
  on public.notifications (recipient_id, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  couple_id uuid references public.couples(id) on delete set null,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  user_agent text not null default '',
  active boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_push_subs_user_active
  on public.push_subscriptions (user_id)
  where active = true;

create trigger tr_push_subs_updated_at
  before update on public.push_subscriptions
  for each row execute function public.tg_set_updated_at();
