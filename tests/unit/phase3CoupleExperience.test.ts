import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { COUPLE_EMOTE_META, getAvatarPalette } from '@/game/avatars/coupleAvatarCatalog';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('Phase 3: Couple Experience (2D Chibi Avatars, Walking, Sync Emotes & Love Effects)', () => {
  it('provides distinct palettes for all 6 profile avatar keys and 6 synchronized emotes', () => {
    const keys = ['bunny_peach', 'bear_honey', 'cat_cream', 'dog_mochi', 'fox_amber', 'panda_bamboo'];
    const shapes = new Set(keys.map((k) => getAvatarPalette(k).earShape));
    expect(shapes.size).toBe(6);

    const fallback = getAvatarPalette('unknown_key');
    expect(fallback.earShape).toBe('bunny');

    expect(Object.keys(COUPLE_EMOTE_META)).toEqual(['wave', 'heart', 'hug', 'kiss', 'blossom', 'cheer']);
  });

  it('wires Realtime couple_emote broadcast and handler in useGameStore', () => {
    const store = read('src/stores/useGameStore.ts');
    expect(store).toContain('broadcastCoupleEmote:');
    expect(store).toContain("event: 'couple_emote'");
    expect(store).toContain("uiEvents.emit('remote:coupleEmote', payload)");
  });

  it('renders CoupleAvatarEntity for both players with proximity hearts and duo bursts in YardScene & HouseScene', () => {
    const yard = read('src/game/scenes/YardScene.ts');
    const house = read('src/game/scenes/HouseScene.ts');

    for (const src of [yard, house]) {
      expect(src).toContain('new CoupleAvatarEntity');
      expect(src).toContain('this.myAvatar?.tick(time, delta)');
      expect(src).toContain('this.partnerAvatar?.tick(time, delta)');
      expect(src).toContain('proximityHeartIcon');
      expect(src).toContain('triggerCoupleDuoBurst');
      expect(src).toContain("uiEvents.on('remote:coupleEmote'");
      expect(src).toContain("uiEvents.on('couple:sendEmote'");
    }
  });

  it('exposes compact couple emote bar and avatarKey snapshots in GameWorldScreen', () => {
    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).toContain('avatarKey: profile?.avatar_key');
    expect(world).toContain('partnerAvatarKey: partner?.profile?.avatar_key');
    expect(world).toContain('broadcastCoupleEmote');
    expect(world).toContain("uiEvents.emit('couple:sendEmote'");
    expect(world).toContain('💕 Đôi');
  });

  it('initializes CoupleAvatarEntity nameplate before redrawCharacter to prevent null setStyle crash', () => {
    const avatar = read('src/game/avatars/CoupleAvatarEntity.ts');
    const nameplateIdx = avatar.indexOf('this.nameplate = this.scene.add');
    const redrawCallIdx = avatar.indexOf('this.redrawCharacter();');
    expect(nameplateIdx).toBeGreaterThan(-1);
    expect(redrawCallIdx).toBeGreaterThan(nameplateIdx);
    expect(avatar).toContain('this.nameplate?.setStyle');
  });

  it('toggles pet selection to steer either only the selected pet or only the chibi avatar', () => {
    const yard = read('src/game/scenes/YardScene.ts');
    expect(yard).toContain('if (this.selectedPetId) {');
    expect(yard).toContain('this.commandPetMoveTo(worldPt.x, worldPt.y);');
    const house = read('src/game/scenes/HouseScene.ts');
    expect(house).toContain('if (this.selectedPetId) {');
    expect(house).toContain('} else if (this.myAvatar) {');
    expect(yard).toContain('if (this.selectedPetId !== null && !this.pets.has(this.selectedPetId))');
    expect(house).toContain('if (this.selectedPetId !== null && !this.pets.has(this.selectedPetId))');
    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).toContain("uiEvents.emit('pet:select', { petId: null });");
    expect(world).toContain('key="chibi-self"');
  });
});
