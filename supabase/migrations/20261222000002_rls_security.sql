-- ============================================================================
-- TOGETHER GARDEN — Migration 0002: Row Level Security (RLS)
-- Strictly isolates each Couple Space to its 2 authorized members.
-- Economy / Pets / Farm mutations are RPC-only (SECURITY DEFINER).
-- ============================================================================

-- Helper functions (STABLE SECURITY DEFINER for fast, recursive-safe RLS)
create or replace function public.is_couple_member(p_couple_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.couple_members cm
    where cm.couple_id = p_couple_id
      and cm.user_id = auth.uid()
      and cm.status in ('pending_confirm', 'active')
  );
$$;

create or replace function public.is_active_couple_member(p_couple_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.couple_members cm
    where cm.couple_id = p_couple_id
      and cm.user_id = auth.uid()
      and cm.status = 'active'
  );
$$;

create or replace function public.shares_couple_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id = auth.uid()
  or exists (
    select 1
    from public.couple_members m1
    join public.couple_members m2 on m1.couple_id = m2.couple_id
    where m1.user_id = auth.uid()
      and m2.user_id = p_user_id
      and m1.status in ('pending_confirm', 'active')
      and m2.status in ('pending_confirm', 'active')
  );
$$;

-- Enable RLS on EVERY single table in public schema
alter table public.profiles enable row level security;
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.couple_invites enable row level security;
alter table public.invite_rate_limits enable row level security;
alter table public.idempotency_keys enable row level security;
alter table public.items enable row level security;
alter table public.crops enable row level security;
alter table public.recipes enable row level security;
alter table public.couple_questions enable row level security;
alter table public.pets enable row level security;
alter table public.pet_actions enable row level security;
alter table public.farms enable row level security;
alter table public.farm_plots enable row level security;
alter table public.farm_animals enable row level security;
alter table public.inventories enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.orders enable row level security;
alter table public.buildings enable row level security;
alter table public.decorations enable row level security;
alter table public.daily_missions enable row level security;
alter table public.achievements enable row level security;
alter table public.game_events enable row level security;
alter table public.moods enable row level security;
alter table public.messages enable row level security;
alter table public.diaries enable row level security;
alter table public.couple_question_answers enable row level security;
alter table public.minigame_sessions enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

-- ----------------------------------------------------------------------------
-- PROFILES: users read/update own profile; read partner's profile only
-- ----------------------------------------------------------------------------
create policy "profiles_select_self_or_partner"
  on public.profiles for select to authenticated
  using (public.shares_couple_with(id));

create policy "profiles_update_self"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_insert_self"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

-- ----------------------------------------------------------------------------
-- CATALOGS: read-only for authenticated users (mutations blocked)
-- ----------------------------------------------------------------------------
create policy "items_select_all" on public.items for select to authenticated using (true);
create policy "crops_select_all" on public.crops for select to authenticated using (true);
create policy "recipes_select_all" on public.recipes for select to authenticated using (true);
create policy "questions_select_all" on public.couple_questions for select to authenticated using (true);

-- ----------------------------------------------------------------------------
-- COUPLES & MEMBERS (read-only directly; mutations via RPC)
-- ----------------------------------------------------------------------------
create policy "couples_select_member"
  on public.couples for select to authenticated
  using (public.is_couple_member(id));

create policy "couple_members_select_member"
  on public.couple_members for select to authenticated
  using (public.is_couple_member(couple_id));

-- Invites: only owner/member can inspect metadata (code is hashed!)
create policy "couple_invites_select_member"
  on public.couple_invites for select to authenticated
  using (public.is_couple_member(couple_id));

-- Rate limits & idempotency keys: zero direct access (RPC only)
create policy "invite_rate_limits_deny_all"
  on public.invite_rate_limits for select to authenticated
  using (false);

create policy "idempotency_keys_select_own"
  on public.idempotency_keys for select to authenticated
  using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- GAMEPLAY TABLES: SELECT only for members (ALL writes via SECURITY DEFINER RPC)
-- ----------------------------------------------------------------------------
create policy "pets_select_member" on public.pets for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "pet_actions_select_member" on public.pet_actions for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "farms_select_member" on public.farms for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "farm_plots_select_member" on public.farm_plots for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "farm_animals_select_member" on public.farm_animals for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "inventories_select_member" on public.inventories for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "inventory_tx_select_member" on public.inventory_transactions for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "orders_select_member" on public.orders for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "buildings_select_member" on public.buildings for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "decorations_select_member" on public.decorations for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "daily_missions_select_member" on public.daily_missions for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "achievements_select_member" on public.achievements for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "game_events_select_member" on public.game_events for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "minigames_select_member" on public.minigame_sessions for select to authenticated
  using (public.is_couple_member(couple_id));

-- ----------------------------------------------------------------------------
-- COUPLE SPACE: Moods, Messages, Diaries, Questions
-- ----------------------------------------------------------------------------
create policy "moods_select_member" on public.moods for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "moods_upsert_self" on public.moods for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_couple_member(couple_id));

create policy "moods_update_self" on public.moods for update to authenticated
  using (user_id = auth.uid() and public.is_active_couple_member(couple_id))
  with check (user_id = auth.uid() and public.is_active_couple_member(couple_id));

create policy "messages_select_member" on public.messages for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "messages_insert_self" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_couple_member(couple_id));

create policy "messages_mark_read_partner" on public.messages for update to authenticated
  using (sender_id <> auth.uid() and public.is_couple_member(couple_id))
  with check (sender_id <> auth.uid() and public.is_couple_member(couple_id));

create policy "diaries_select_member" on public.diaries for select to authenticated
  using (public.is_couple_member(couple_id));

create policy "diaries_insert_self" on public.diaries for insert to authenticated
  with check (author_id = auth.uid() and public.is_couple_member(couple_id));

create policy "diaries_update_self" on public.diaries for update to authenticated
  using (author_id = auth.uid() and public.is_couple_member(couple_id))
  with check (author_id = auth.uid() and public.is_couple_member(couple_id));

create policy "diaries_delete_self" on public.diaries for delete to authenticated
  using (author_id = auth.uid() and public.is_couple_member(couple_id));

-- Hide partner's answer until user has answered the same question!
create policy "question_answers_select_fair" on public.couple_question_answers for select to authenticated
  using (
    public.is_couple_member(couple_id)
    and (
      user_id = auth.uid()
      or exists (
        select 1
        from public.couple_question_answers mine
        where mine.couple_id = couple_question_answers.couple_id
          and mine.question_id = couple_question_answers.question_id
          and mine.user_id = auth.uid()
      )
    )
  );

create policy "question_answers_insert_self" on public.couple_question_answers for insert to authenticated
  with check (user_id = auth.uid() and public.is_couple_member(couple_id));

-- ----------------------------------------------------------------------------
-- NOTIFICATIONS & PUSH SUBSCRIPTIONS (strictly private to recipient/owner)
-- ----------------------------------------------------------------------------
create policy "notifications_select_self" on public.notifications for select to authenticated
  using (recipient_id = auth.uid());

create policy "notifications_update_self" on public.notifications for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

create policy "push_subs_manage_self" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Storage bucket policy for optional private couple diary photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'couple-media',
  'couple-media',
  false,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "couple_media_read" on storage.objects for select to authenticated
  using (
    bucket_id = 'couple-media'
    and (storage.foldername(name))[1] is not null
    and public.is_couple_member(((storage.foldername(name))[1])::uuid)
  );

create policy "couple_media_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'couple-media'
    and (storage.foldername(name))[1] is not null
    and public.is_couple_member(((storage.foldername(name))[1])::uuid)
  );

create policy "couple_media_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'couple-media'
    and (storage.foldername(name))[1] is not null
    and public.is_couple_member(((storage.foldername(name))[1])::uuid)
  );
