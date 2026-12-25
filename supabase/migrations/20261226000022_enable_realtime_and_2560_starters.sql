-- ============================================================================
-- Migration 0022: Enable Realtime for remaining subscribed tables & align
--                 starter world_buildings coordinates to 2560x1760 layout.
-- ============================================================================
-- Root causes caught by Production live 2-player QA:
--   1. src/stores/useGameStore.ts subscribes to public.farms, public.diaries,
--      and public.couple_question_answers on channel `couple-world:<coupleId>`,
--      but those 3 tables were missing from `supabase_realtime`, causing
--      Realtime to reject the ENTIRE postgres_changes subscription silently!
--   2. public._ensure_world_buildings still seeded legacy 2000x1360 coords
--      (e.g. factories at y=736 instead of y=864 on the artisan flagstone plaza).
--
-- Safety:
--   - Additive publication entries added individually (no duplicate_object abort).
--   - Zero RLS or grant widening; _ensure_world_buildings stays internal-only.
--   - Only UNTOUCHED legacy starter rows matching exact old (world_x, world_y)
--     are repositioned; customized player layouts remain untouched.
-- ============================================================================

-- 1. Add missing subscribed tables to supabase_realtime individually
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.farms;
    exception when duplicate_object then
      null;
    end;

    begin
      alter publication supabase_realtime add table public.diaries;
    exception when duplicate_object then
      null;
    end;

    begin
      alter publication supabase_realtime add table public.couple_question_answers;
    exception when duplicate_object then
      null;
    end;
  end if;
end $$;

-- 2. Align _ensure_world_buildings starter coordinates with src/game/core/placementGrid.ts (2560x1760)
create or replace function public._ensure_world_buildings(p_couple_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.world_buildings where couple_id = p_couple_id) then
    return;
  end if;

  insert into public.world_buildings (
    couple_id, building_key, category, status, world_x, world_y, footprint_w, footprint_h, rotation, flipped, level, essential
  ) values
    -- 4 spacious separate animal pens (East-North pasture, wide lanes between every paddock)
    (p_couple_id, 'chicken_coop',    'pen',     'placed', 1440, 304, 256, 160, 0, false, 1, true),
    (p_couple_id, 'cow_pasture',     'pen',     'placed', 1920, 304, 256, 160, 0, false, 1, true),
    (p_couple_id, 'sheep_pasture',   'pen',     'placed', 1440, 576, 256, 160, 0, false, 1, true),
    (p_couple_id, 'pig_pasture',     'pen',     'placed', 1920, 576, 256, 160, 0, false, 1, true),
    -- 4 artisan factories centered on the flagstone plaza (y = 864)
    (p_couple_id, 'feed_mill',       'factory', 'placed', 1440, 864, 128, 96,  0, false, 1, true),
    (p_couple_id, 'bakery',          'factory', 'placed', 1696, 864, 128, 96,  0, false, 1, true),
    (p_couple_id, 'dairy',           'factory', 'placed', 1952, 864, 128, 96,  0, false, 1, true),
    (p_couple_id, 'jam',             'factory', 'placed', 2208, 864, 128, 96,  0, false, 1, true),
    -- Starter garden decor
    (p_couple_id, 'deco_fountain',   'decor',   'placed', 1024, 864, 96,  88,  0, false, 1, false),
    (p_couple_id, 'deco_flower_bed', 'decor',   'placed', 1088, 576, 88,  64,  0, false, 1, false);
end;
$$;

revoke execute on function public._ensure_world_buildings(uuid) from public, anon, authenticated;

-- 3. Reposition ONLY exact untouched legacy 2000x1360 starter rows (never touch player-moved buildings)
update public.world_buildings set world_x = 1440, world_y = 304 where building_key = 'chicken_coop'    and status = 'placed' and world_x = 1280 and world_y = 256;
update public.world_buildings set world_x = 1920, world_y = 304 where building_key = 'cow_pasture'     and status = 'placed' and world_x = 1632 and world_y = 256;
update public.world_buildings set world_x = 1440, world_y = 576 where building_key = 'sheep_pasture'   and status = 'placed' and world_x = 1280 and world_y = 480;
update public.world_buildings set world_x = 1920, world_y = 576 where building_key = 'pig_pasture'     and status = 'placed' and world_x = 1632 and world_y = 480;
update public.world_buildings set world_x = 1440, world_y = 864 where building_key = 'feed_mill'       and status = 'placed' and world_x = 1216 and world_y = 736;
update public.world_buildings set world_x = 1696, world_y = 864 where building_key = 'bakery'          and status = 'placed' and world_x = 1440 and world_y = 736;
update public.world_buildings set world_x = 1952, world_y = 864 where building_key = 'dairy'           and status = 'placed' and world_x = 1632 and world_y = 736;
update public.world_buildings set world_x = 2208, world_y = 864 where building_key = 'jam'             and status = 'placed' and world_x = 1824 and world_y = 736;
update public.world_buildings set world_x = 1088, world_y = 576, footprint_w = 88 where building_key = 'deco_flower_bed' and status = 'placed' and world_x = 928 and world_y = 736;
