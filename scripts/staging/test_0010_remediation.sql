-- ============================================================================
-- STAGING INTEGRATION TEST SUITE — Migration 0010 Remediation Verification
-- RUN ONLY ON AN ISOLATED SUPABASE/POSTGRESQL STAGING DATABASE!
-- NEVER RUN ON PRODUCTION!
--
-- Prerequisites:
--   1. Migrations 0001..0010 applied on Staging.
--   2. Two test couples (4 test auth users):
--        Couple A: owner_a (active), partner_a (active or pending_confirm),
--        Couple B: owner_b (active) — for cross-couple RLS isolation tests.
-- ============================================================================

-- 1. Privilege audit: PUBLIC & anon MUST have FALSE execute on ALL app functions;
--    authenticated MUST have FALSE execute on internal helpers & deprecated RPCs.
select
  n.nspname as schema_name,
  p.proname,
  p.oid::regprocedure as signature,
  has_function_privilege('public', p.oid, 'execute') as public_exec,
  has_function_privilege('anon', p.oid, 'execute') as anon_exec,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and not exists (
    select 1 from pg_depend d
    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
  )
order by auth_exec desc, p.proname asc;

-- Assertion query: expected 0 rows returned!
select p.oid::regprocedure as unexpected_grant
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (
    has_function_privilege('public', p.oid, 'execute')
    or has_function_privilege('anon', p.oid, 'execute')
    or (
      has_function_privilege('authenticated', p.oid, 'execute')
      and (
        p.proname like '\_%' escape '\'
        and p.proname <> '_safe_uuid'
        or p.proname like 'tg\_%' escape '\'
        or p.proname in ('record_fish_catch', 'submit_minigame_score', 'handle_new_user', 'enforce_max_two_couple_members')
      )
    )
  )
  and not exists (
    select 1 from pg_depend d
    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
  );

-- 2. RLS audit: expected 0 rows returned (every table in public has RLS enabled)
select tablename
from pg_tables
where schemaname = 'public' and rowsecurity = false;

-- 3. Verify messages guard trigger exists & blocks id/couple_id/sender_id/created_at/body/stamp
select tgname, tgenabled
from pg_trigger
where tgrelid = 'public.messages'::regclass
  and tgname = 'tr_messages_guard_partner_update';

-- 4. Verify minigame_challenges has deny-all policy (no deck_layout leak)
select policyname, cmd, qual
from pg_policies
where schemaname = 'public' and tablename = 'minigame_challenges';

-- 5. Verify concurrent test plan (execute using two parallel psql sessions or k6/node pg):
--    Case A: Empty slot race — Session 1 & Session 2 both call place_decoration / place_yard_decor
--            for (couple_a, 'garden', 3) with different items & different idempotency keys.
--            Expected: 1st succeeds, 2nd waits on pg_advisory_xact_lock, then swaps AND refunds 1st item!
--            Total items (placed + inventory) MUST equal initial inventory. Zero loss, zero double-spend!
--    Case B: Duplicate idempotency key race — Session 1 & Session 2 call buy_item / place_yard_decor
--            with the SAME idempotency key concurrently.
--            Expected: coins deducted ONCE, item added ONCE, both return identical JSON response.
--    Case C: Fishing spoof/replay/parallel —
--            - Call deprecated record_fish_catch -> ERROR (permission denied / DEPRECATED_RPC).
--            - Call start_fishing_session, then immediately reel_fishing_session -> FISHING_TOO_EARLY.
--            - After bite_ready_at, call reel_fishing_session twice in parallel -> 1 succeeds, 1 SESSION_CLOSED (or cached idempotent).
--    Case D: Minigame daily limit race —
--            - After 4 rewarded plays today, complete 2 memory_match sessions concurrently.
--            - Expected: EXACTLY 1 awards coins (>0), the other awards 0 coins (total rewarded today <= 5).
--    Case E: pending_confirm isolation —
--            - As pending_confirm user:
--              * SELECT from diaries/messages/pets/inventories/storage.objects -> 0 rows.
--              * Call buy_item/sell_item/harvest_plot/plant_crop/craft_recipe/fulfill_order/
--                buy_farm_animal/interact_farm_animal/upgrade_building/daily_check_in/
--                claim_mission_reward/build_factory/upgrade_factory_slots/start_factory_job/
--                collect_factory_job/save_pet_world_position -> ERROR 42501.
--              * Call get_couple_bootstrap -> pending_confirmation=true, empty arrays, minimal couple header.
--    Case F: Cross-couple RLS —
--            - As owner_b, SELECT/INSERT/UPDATE/DELETE against couple_a rows -> 0 rows / ERROR.
--    Case G: Messages trigger —
--            - As partner_a, UPDATE messages SET is_read = true, read_at = now() -> OK.
--            - As partner_a, UPDATE messages SET id = gen_random_uuid() -> ERROR 42501.
--            - As partner_a, UPDATE messages SET body = 'hack' -> ERROR 42501.
--            - As partner_a, UPDATE messages SET stamp = 'x' -> ERROR 42501.
--            - As partner_a, UPDATE messages SET sender_id = auth.uid() -> ERROR 42501.
--            - As partner_a, UPDATE messages SET couple_id = '<other>' -> ERROR 42501.
--            - As partner_a, UPDATE messages SET created_at = now() -> ERROR 42501.
