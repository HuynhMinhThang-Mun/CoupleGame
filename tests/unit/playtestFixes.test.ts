import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getAffordability, PET_PLAY_MIN_ENERGY } from '@/game/core/economyConfig';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('Production Playtest Must-Fix & Consistency Regressions', () => {
  it('computes affordability and coin shortage accurately', () => {
    expect(PET_PLAY_MIN_ENERGY).toBe(10);
    expect(getAffordability(290, 1000)).toEqual({ canAfford: false, missing: 710 });
    expect(getAffordability(1000, 1000)).toEqual({ canAfford: true, missing: 0 });
    expect(getAffordability(1500, 1000)).toEqual({ canAfford: true, missing: 0 });
    expect(getAffordability(-50, 200)).toEqual({ canAfford: false, missing: 200 });
  });

  it('positions global toasts above bottom nav and clears stale toasts on scene switch', () => {
    const css = read('src/index.css');
    const toastBlock = css.slice(css.indexOf('.tg-toast-offset'), css.indexOf('.tg-pwa-banner-offset'));
    expect(toastBlock).toContain('bottom: calc(var(--tg-nav-h)');
    expect(toastBlock).not.toContain('top: calc(var(--tg-header-h)');

    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).toContain('clearToasts();');
    expect(world).toContain('setDemoToast(null);');

    const yard = read('src/game/scenes/YardScene.ts');
    const house = read('src/game/scenes/HouseScene.ts');
    expect(yard).toContain("replaceKey: 'mode_edit'");
    expect(house).toContain("replaceKey: 'mode_edit'");
  });

  it('disables pet Play action below PET_PLAY_MIN_ENERGY across PetsScreen, YardScene, HouseScene, and GameWorldScreen', () => {
    const pets = read('src/components/screens/PetsScreen.tsx');
    expect(pets).toContain('stats.energy < PET_PLAY_MIN_ENERGY');
    expect(pets).toContain('disabled={stats.energy < PET_PLAY_MIN_ENERGY');

    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).toContain('const isPetTired = petEnergy < PET_PLAY_MIN_ENERGY;');
    expect(world).toContain('disabled={isPetTired}');

    const yard = read('src/game/scenes/YardScene.ts');
    const house = read('src/game/scenes/HouseScene.ts');
    expect(yard).toContain('computeDisplayPetStats(snapPet).energy < PET_PLAY_MIN_ENERGY');
    expect(house).toContain('computeDisplayPetStats(snapPet).energy < PET_PLAY_MIN_ENERGY');
  });

  it('unifies AffordButton usage, 8-tab Shop, and factory context in FarmScreen Crafting', () => {
    const farm = read('src/components/screens/FarmScreen.tsx');
    const house = read('src/components/screens/HouseScreen.tsx');
    const world = read('src/game/ui/GameWorldScreen.tsx');
    const shop = read('src/components/common/UnifiedFarmShop.tsx');

    expect(farm).toContain('<UnifiedFarmShopContent');
    expect(world).toContain('<UnifiedFarmShopContent');
    expect(farm).toContain('FACTORY_CATALOG.map');
    expect(farm).toContain('Chưa xây ({factory.buildCost} xu)');
    expect(farm).toContain('formatCountdown(rec.durationSec)');
    expect(house).toContain('<AffordButton');
    expect(world).toContain('<AffordButton');
    expect(shop).toContain('<AffordButton');
  });

  it('removes technical jargon from player-facing screens and hides obsolete join notifications', () => {
    const auth = read('src/components/auth/AuthScreen.tsx');
    expect(auth).not.toContain('khóa cứng 2 thành viên');
    expect(auth).not.toContain('Lưu phiên bền vững');
    expect(auth).not.toContain('Demo cục bộ');
    expect(auth).toContain("mode === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'");

    const couple = read('src/components/screens/CoupleScreen.tsx');
    expect(couple).not.toContain('RLS');
    expect(couple).not.toContain('Xác minh máy chủ');

    const settings = read('src/components/common/SettingsModal.tsx');
    expect(settings).not.toContain('Capacitor-ready PWA');
    expect(settings).not.toContain('VAPID miễn phí');
    expect(settings).toContain('Thông tin kỹ thuật (nâng cao)');
    expect(settings).toContain("n.kind === 'partner_join_requested'");

    const chrome = read('src/components/common/AppChrome.tsx');
    expect(chrome).toContain("'Trực tuyến'");
    expect(chrome).toContain("n.kind === 'partner_join_requested'");

    const pets = read('src/components/screens/PetsScreen.tsx');
    const farm = read('src/components/screens/FarmScreen.tsx');
    expect(pets).not.toContain('UTC máy chủ');
    expect(farm).not.toContain('UTC máy chủ');
  });

  it('keeps card-cozy/card-parchment inside @layer components so sleep-mode gradient text stays high contrast in Light Mode', () => {
    const css = read('src/index.css');
    expect(css).toContain('@layer components {');
    const pets = read('src/components/screens/PetsScreen.tsx');
    expect(pets).toContain('linear-gradient(180deg, #2e2652 0%, #3c3366 55%, #241f40 100%)');
  });
});
