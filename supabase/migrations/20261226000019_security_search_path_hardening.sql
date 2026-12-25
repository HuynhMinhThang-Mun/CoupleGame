-- ============================================================================
-- TOGETHER GARDEN — Migration 0019: Security Search Path Hardening
--   Pin `SET search_path = public` on the 8 functions flagged by the Supabase
--   security advisor (`function_search_path_mutable`).
-- Status: SAFE, NON-DESTRUCTIVE, ZERO DATA / CRON / RLS IMPACT.
-- ============================================================================

alter function public._get_barn_capacity(integer) set search_path = public;
alter function public._get_silo_capacity(integer) set search_path = public;
alter function public._safe_uuid(text) set search_path = public;
alter function public._xp_needed_for_level(integer) set search_path = public;
alter function public.enforce_max_two_couple_members() set search_path = public;
alter function public.tg_notifications_enrich_metadata() set search_path = public;
alter function public.tg_notifications_guard_update() set search_path = public;
alter function public.tg_set_updated_at() set search_path = public;
