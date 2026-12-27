-- ============================================================================
-- Migration 023: Enable REPLICA IDENTITY FULL on filtered Realtime DELETE tables
-- ============================================================================
-- Issue found during Production 2-account live QA (2026-12-28):
--   src/stores/useGameStore.ts subscribes to public.diaries, public.farm_animals,
--   public.decorations, public.world_buildings, and public.couple_members with
--   filter `couple_id=eq.<id>` and handles `eventType === 'DELETE'`.
--   With default REPLICA IDENTITY DEFAULT, Postgres only emits the primary key
--   in `old_record` on DELETE, so Supabase Realtime drops the filtered DELETE
--   event and the partner never sees deleted rows disappear until reload.
--
-- Fix: Set REPLICA IDENTITY FULL on strictly those 5 tables so filtered
-- DELETE events retain `couple_id` and propagate live to the partner.
-- (Zero schema, RLS, grant, or data changes.)

alter table public.diaries replica identity full;
alter table public.farm_animals replica identity full;
alter table public.decorations replica identity full;
alter table public.world_buildings replica identity full;
alter table public.couple_members replica identity full;
