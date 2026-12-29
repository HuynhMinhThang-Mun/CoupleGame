import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANIMAL_META, ITEM_EMOJI } from '@/components/illustrations/GameArt';
import { ANIMAL_ECONOMY, getPlotUnlockCost } from '@/game/core/economyConfig';
import { createDefaultDemoWorld, DEMO_ITEMS } from '@/game/core/demoWorld';
import { FACTORY_CATALOG } from '@/game/core/catalogV3';
import { formatErrorVi } from '@/lib/supabase';
import { formatRelativeTimeVi } from '@/lib/notifications';
import { syncServerTime } from '@/lib/serverTime';
import type { AnimalSpecies } from '@/types/game';

const ROOT = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('Pre-Major Update Stabilization Regression Tests', () => {
  it('syncs ANIMAL_META.cost with ANIMAL_ECONOMY and SQL migration 0012', () => {
    const m12 = read('supabase/migrations/20261224000012_v07_gameplay_refinement.sql');
    const species = Object.keys(ANIMAL_ECONOMY) as AnimalSpecies[];
    for (const sp of species) {
      expect(ANIMAL_META[sp].cost, `ANIMAL_META cost mismatch for ${sp}`).toBe(ANIMAL_ECONOMY[sp].cost);
      const match = m12.match(new RegExp(`when '${sp}'\\s+then v_cost := (\\d+);`));
      expect(match, `SQL 0012 missing cost for ${sp}`).not.toBeNull();
      expect(Number(match![1]), `SQL 0012 cost mismatch for ${sp}`).toBe(ANIMAL_ECONOMY[sp].cost);
    }
  });

  it('syncs getPlotUnlockCost with SQL unlock_farm_plot (0010)', () => {
    const m10 = read('supabase/migrations/20261223000010_audit_security_fixes.sql');
    expect(m10).toContain('v_cost := 80 + greatest(0, p_plot_index - 3) * 65;');
    for (let i = 0; i < 4; i++) expect(getPlotUnlockCost(i)).toBe(0);
    for (let i = 4; i < 16; i++) expect(getPlotUnlockCost(i)).toBe(80 + (i - 3) * 65);
  });

  it('syncs DEMO_ITEMS sell_price with latest SQL catalog definitions', () => {
    const mdir = path.join(ROOT, 'supabase', 'migrations');
    const files = fs.readdirSync(mdir).filter((f) => f.endsWith('.sql')).sort();
    const sqlItems = new Map<string, { sell: number; buy: number }>();
    const re = /\('((?:seed|crop|prod|feed|ing|craft|food|tool|fertilizer|deco|acc)_[a-z0-9_]+)',\s*'[^']+',\s*'[a-z_]+',\s*(\d+),\s*(\d+),\s*\d+/g;
    for (const f of files) {
      const content = fs.readFileSync(path.join(mdir, f), 'utf8');
      for (const m of content.matchAll(re)) {
        sqlItems.set(m[1]!, { buy: Number(m[2]), sell: Number(m[3]) });
      }
    }
    for (const item of DEMO_ITEMS) {
      const sql = sqlItems.get(item.id);
      if (!sql) continue;
      expect(item.sell_price, `sell_price drift for ${item.id}`).toBe(sql.sell);
      expect(item.buy_price, `buy_price drift for ${item.id}`).toBe(sql.buy);
    }
  });

  it('allows Demo onboarding to fulfill Order 1 and still craft mill_chicken_feed (v0.7.3)', () => {
    const demo = createDefaultDemoWorld();
    const order1 = demo.orders[0]!;
    const remaining: Record<string, number> = { ...demo.inventories };
    for (const req of order1.requirements) {
      expect(remaining[req.item_id] ?? 0).toBeGreaterThanOrEqual(req.qty);
      remaining[req.item_id] = (remaining[req.item_id] ?? 0) - req.qty;
    }
    const feedMill = FACTORY_CATALOG.find((f) => f.id === 'feed_mill')!;
    const chickenFeed = feedMill.recipes.find((r) => r.id === 'mill_chicken_feed')!;
    for (const ing of chickenFeed.ingredients) {
      expect(
        remaining[ing.itemId] ?? 0,
        `Not enough ${ing.itemId} left after fulfilling demo order 1`
      ).toBeGreaterThanOrEqual(ing.qty);
    }
  });

  it('matches all 15 factory recipes in catalogV3.ts with SQL migration 0017', () => {
    const m17 = read('supabase/migrations/20261224000017_v073_hardcore_orders_and_inputs.sql');
    const allRecipes = FACTORY_CATALOG.flatMap((f) => f.recipes);
    expect(allRecipes.length).toBe(15);
    for (const rec of allRecipes) {
      const blockMatch = m17.match(
        new RegExp(
          `when '${rec.id}' then[\\s\\S]*?v_out_item := '([^']+)';\\s*v_out_qty := (\\d+);\\s*v_duration_sec := (\\d+);\\s*v_coin_bonus := (\\d+);\\s*v_xp := (\\d+);\\s*v_ingredients := '(\\[[^\\]]+\\])'::jsonb;`
        )
      );
      expect(blockMatch, `Missing recipe ${rec.id} in SQL 0017`).not.toBeNull();
      expect(rec.outputItemId).toBe(blockMatch![1]);
      expect(rec.outputQty).toBe(Number(blockMatch![2]));
      expect(rec.durationSec).toBe(Number(blockMatch![3]));
      expect(rec.coinBonus).toBe(Number(blockMatch![4]));
      expect(rec.xpReward).toBe(Number(blockMatch![5]));
      const sqlIngs = (JSON.parse(blockMatch![6]!) as { item_id: string; qty: number }[])
        .map((x) => `${x.item_id}:${x.qty}`)
        .sort();
      const tsIngs = rec.ingredients.map((x) => `${x.itemId}:${x.qty}`).sort();
      expect(tsIngs).toEqual(sqlIngs);
    }
  });

  it('provides tool emojis and removes stale feed coin fallback text in FarmScreen', () => {
    expect(ITEM_EMOJI.tool_fishing_rod).toBeTruthy();
    expect(ITEM_EMOJI.tool_bath_sponge).toBeTruthy();
    const farmScreen = read('src/components/screens/FarmScreen.tsx');
    expect(farmScreen).not.toContain('Cho ăn (5 xu)');
    expect(farmScreen).toContain('getPlotUnlockCost');
  });

  it('clears ground drop visuals and cancels active fishing session on YardScene shutdown', () => {
    const yard = read('src/game/scenes/YardScene.ts');
    const shutdownIdx = yard.indexOf('private onShutdown(): void');
    expect(shutdownIdx).toBeGreaterThan(-1);
    const body = yard.slice(shutdownIdx);
    expect(body).toContain('this.dropVisuals.clear();');
    expect(body).toContain("engineEvents.emit('fishing:cancelRequest'");
  });

  it('guards bath animation in HouseScene when bath_sponge_uses is 0', () => {
    const house = read('src/game/scenes/HouseScene.ts');
    const idx = house.indexOf("} else if (command === 'bathe') {");
    expect(idx).toBeGreaterThan(-1);
    const block = house.slice(idx, idx + 450);
    expect(block).toContain('bath_sponge_uses');
    expect(block.indexOf('bath_sponge_uses')).toBeLessThan(block.indexOf("pet.playAnim('bathe'"));
  });

  it('hardens useGameStore auth recovery, snapshot user scoping, realtime sync & rollbacks', () => {
    const store = read('src/stores/useGameStore.ts');
    expect(store).toContain("event === 'PASSWORD_RECOVERY'");
    expect(store).toContain('sb.auth.updateUser({ password: newPassword })');
    expect(store).toContain("getMeta('last_user_id')");
    expect(store).toContain('m.user_id === session.user.id');
    expect(store).toContain("table: 'diaries'");
    expect(store).toContain("table: 'couple_question_answers'");
    expect(store).toContain("event: 'UPDATE', schema: 'public', table: 'messages'");
    expect(store).toContain("if (p.eventType === 'DELETE')");
    expect(store).toContain('set({ notifications: prev })');
    expect(store).toContain('set({ messages: prevMessages })');
  });

  it('updates missing RPC error hint to mention migrations 0010–0023 and uses server time in relative timestamps', () => {
    const msg = formatErrorVi({ code: 'PGRST202', message: 'Could not find the function public.foo' });
    expect(msg).toContain('20261223000010_audit_security_fixes.sql');
    expect(msg).toContain('0023');

    // Simulate device clock 1 hour behind server
    const serverNow = Date.parse('2026-12-23T12:00:00Z');
    const origNow = Date.now;
    Date.now = () => serverNow - 3_600_000;
    try {
      syncServerTime('2026-12-23T12:00:00Z');
      expect(formatRelativeTimeVi('2026-12-23T11:55:00Z')).toBe('5 phút trước');
    } finally {
      Date.now = origNow;
      syncServerTime(new Date(origNow()).toISOString());
    }
  });

  it('removes coin rewards from all pet actions and implements delete/leave couple RPCs & UI (migration 0016)', () => {
    const m16 = read('supabase/migrations/20261224000016_remove_pet_coins_and_delete_couple.sql');
    // Every v_coins assignment in migration 0016 must be strictly 0
    const coinAssigns = [...m16.matchAll(/v_coins\s*(?:integer)?\s*:=\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(coinAssigns.length).toBeGreaterThanOrEqual(7);
    expect(coinAssigns.every((v) => v === 0)).toBe(true);
    expect(m16).toContain("public._adjust_couple_economy(v_pet.couple_id, v_uid, 0, v_hearts, v_xp");
    expect(m16).toContain('create or replace function public.delete_couple_space(');
    expect(m16).toContain('create or replace function public.leave_couple_space(');
    expect(m16).toContain("where public.couple_members.status = 'left'");

    const store = read('src/stores/useGameStore.ts');
    expect(store).toContain("sb.rpc('delete_couple_space'");
    expect(store).toContain("sb.rpc('leave_couple_space'");
    expect(store).toContain("Không gian cặp đôi đã được xóa.");

    const settings = read('src/components/common/SettingsModal.tsx');
    expect(settings).toContain('deleteCoupleSpace');
    expect(settings).toContain('leaveCoupleSpace');
    expect(settings).toContain("XOA");

    const coupleLink = read('src/components/auth/CoupleLinkScreen.tsx');
    expect(coupleLink).toContain('Hủy yêu cầu ghép đôi');
    expect(coupleLink).toContain('leaveCoupleSpace');
  });

  it('locks down deprecated submit_minigame_score and aligns minigame & XP parity (migration 0018)', () => {
    const m18 = read('supabase/migrations/20261225000018_live_audit_fixes.sql');
    expect(m18).toContain("DEPRECATED_RPC");
    expect(m18).toMatch(/revoke all on function public\.submit_minigame_score\(uuid, text, integer, text\) from public, anon, authenticated;/i);
    expect(m18).toContain('greatest(0, 3 - v_plays_today)');
    expect(m18).toContain('when v_plays_today < 3 then least(25, greatest(5, v_score / 8))');
    expect(m18).not.toMatch(/grant execute on function public\.submit_minigame_score/i);

    const coupleScreen = read('src/components/screens/CoupleScreen.tsx');
    expect(coupleScreen).toContain('3 lượt thưởng hôm nay');
    expect(coupleScreen).not.toContain('5 lượt thưởng');

    const econ = read('src/game/core/economyConfig.ts');
    expect(econ).toContain('return 100 * lv + 25 * (lv - 1) * (lv - 1);');
  });

  it('guards YardScene storage/fishing races and GameWorldScreen live UX regressions', () => {
    const yard = read('src/game/scenes/YardScene.ts');
    expect(yard).toContain('if (this.fishing.phase !== \'idle\') return;');
    expect(yard).toContain('if (storage.siloUsed + 3 > storage.siloCapacity)');
    expect(yard).toContain('if (storage.barnUsed + 1 > storage.barnCapacity)');
    const readyIdx = yard.indexOf("uiEvents.on('fishing:sessionReady'");
    expect(readyIdx).toBeGreaterThan(-1);
    expect(yard.slice(readyIdx, readyIdx + 340)).toContain("fishing:cancelRequest");

    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).not.toContain('activeWorld.crops.slice(0, 8)');
    const biteBtnIdx = world.indexOf('CÁ CẮN CÂU');
    expect(biteBtnIdx).toBeGreaterThan(-1);
    expect(world.slice(Math.max(0, biteBtnIdx - 260), biteBtnIdx)).toContain('animate-pulse');
    expect(world.slice(Math.max(0, biteBtnIdx - 260), biteBtnIdx)).not.toContain('animate-bounce');
    const shop = read('src/components/common/UnifiedFarmShop.tsx');
    expect(world).toContain('formatCountdown(rec.durationSec)');
    expect(world).toContain('formatCountdown(crop.growth_seconds)');
    expect(shop).toContain('flex-nowrap');
    expect(shop).toContain('overflow-x-auto');
    expect(world).toContain('Đã hết phân bón hữu cơ!');

    // Live QA 2026-12-28 regressions:
    const viewport = read('src/game/ui/useViewportLayout.ts');
    expect(viewport).toContain('isNarrow: width <= 430');
    const store = read('src/stores/useGameStore.ts');
    expect(store).toContain('PRESENCE_MIN_INTERVAL_MS');
    expect(store).toContain("event: 'player_pos'");
    const mig23 = read('supabase/migrations/20261228000023_realtime_replica_identity_full.sql');
    expect(mig23).toContain('alter table public.diaries replica identity full;');
    expect(yard).toContain('Defer server fishing session');
  });
});
