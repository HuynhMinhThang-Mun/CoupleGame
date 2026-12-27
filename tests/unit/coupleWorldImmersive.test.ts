import { describe, expect, it, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeWorldLighting,
  getPhaseFromProgress,
  setWorldTimeOverride,
  WORLD_CYCLE_DURATION_MS,
} from '@/game/world/WorldTimeCycle';
import { NavigationGrid } from '@/game/pathfinding/NavigationGrid';
import { YARD_HEIGHT, YARD_OBJECTS, YARD_POND, YARD_SOUTH_FENCE_Y, YARD_WIDTH } from '@/game/core/worldConfig';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('Couple World Immersive Upgrade (Phases 1–5)', () => {
  afterEach(() => {
    setWorldTimeOverride(null);
  });

  describe('Phase 1: Avatar A* Pathfinding, Visual Polish & Sync', () => {
    it('routes around the cottage and pond using NavigationGrid A* instead of walking straight through', () => {
      const grid = new NavigationGrid(YARD_WIDTH, YARD_HEIGHT, 32);
      const colliders = [
        { id: 'south_road', x: 0, y: YARD_SOUTH_FENCE_Y - 8, w: YARD_WIDTH, h: YARD_HEIGHT - YARD_SOUTH_FENCE_Y + 8 },
        { id: 'pond', x: YARD_POND.x, y: YARD_POND.y, w: YARD_POND.w, h: YARD_POND.h, kind: 'ellipse' as const },
      ];
      for (const def of YARD_OBJECTS) {
        if (def.collider) {
          colliders.push({
            id: def.id,
            x: def.x + def.collider.ox,
            y: def.y + def.collider.oy,
            w: def.collider.w,
            h: def.collider.h,
            kind: def.collider.kind,
          });
        }
      }
      grid.rebuild(colliders, 12, 1);

      // Path straight across cottage (690, 260 -> 690, 520) MUST detour outside cottage collider
      const pathAroundHouse = grid.findPath(690, 240, 690, 520);
      expect(pathAroundHouse.length).toBeGreaterThan(1);
      for (const wp of pathAroundHouse) {
        expect(grid.isPointBlocked(wp.x, wp.y)).toBe(false);
      }

      // Path across lotus pond MUST detour around pond bank
      const pathAroundPond = grid.findPath(330, 740, 330, 1180);
      expect(pathAroundPond.length).toBeGreaterThan(1);
      for (const wp of pathAroundPond) {
        expect(grid.isPointBlocked(wp.x, wp.y)).toBe(false);
      }
    });

    it('wires NavigationGrid, blinking, seated pose, night lantern halo, and remote seq guard into CoupleAvatarEntity', () => {
      const avatar = read('src/game/avatars/CoupleAvatarEntity.ts');
      expect(avatar).toContain('public setNavGrid(');
      expect(avatar).toContain('this.navGrid.findPath(');
      expect(avatar).toContain('public setSeated(');
      expect(avatar).toContain('public setNightGlow(');
      expect(avatar).toContain('public acceptRemotePacket(');
      expect(avatar).toContain('this.eyesClosed');
      expect(avatar).toContain('opts.fromNetwork && dist > 420');
    });

    it('throttles presence updates and guards sequence numbers in both YardScene and HouseScene', () => {
      const yard = read('src/game/scenes/YardScene.ts');
      const house = read('src/game/scenes/HouseScene.ts');
      for (const src of [yard, house]) {
        expect(src).toContain('this.lastPresenceEmitAt > 450');
        expect(src).toContain('seq: ++this.presenceSeq');
        expect(src).toContain('acceptRemotePacket(p.seq, p.updatedAt)');
        expect(src).toContain('navGrid: this.navGrid');
      }
    });
  });

  describe('Phase 2: Dynamic Day/Night World Cycle', () => {
    it('deterministically computes all 4 phases (morning, day, sunset, night) synced to real Vietnam UTC+7 time', () => {
      // Progress = hour / 24 in Vietnam (UTC+7)
      expect(getPhaseFromProgress(6.5 / 24)).toBe('morning');
      expect(getPhaseFromProgress(12.0 / 24)).toBe('day');
      expect(getPhaseFromProgress(17.5 / 24)).toBe('sunset');
      expect(getPhaseFromProgress(19.1 / 24)).toBe('night');
      expect(getPhaseFromProgress(2.0 / 24)).toBe('night');

      // Exact UTC timestamps corresponding to Vietnam UTC+7 hours
      const morning = computeWorldLighting(Date.UTC(2026, 11, 26, 23, 30, 0)); // 06:30 VN
      const day = computeWorldLighting(Date.UTC(2026, 11, 27, 5, 0, 0));      // 12:00 VN
      const sunset = computeWorldLighting(Date.UTC(2026, 11, 27, 10, 30, 0)); // 17:30 VN
      const night1907 = computeWorldLighting(Date.UTC(2026, 11, 27, 12, 7, 0)); // 19:07 VN!

      expect(morning.phase).toBe('morning');
      expect(day.phase).toBe('day');
      expect(sunset.phase).toBe('sunset');
      expect(night1907.phase).toBe('night');

      // Day is clear with zero artificial night darkness
      expect(day.ambientAlpha).toBeLessThan(0.02);
      expect(day.warmLightIntensity).toBe(0);

      // Sunset warms up & activates lamps
      expect(sunset.warmLightIntensity).toBeGreaterThan(0.4);
      expect(sunset.ambientAlpha).toBeGreaterThan(0.1);

      // Night keeps sprites vivid (capped alpha <= 0.40) while lighting lamps, moon & fireflies
      expect(night1907.ambientAlpha).toBeGreaterThan(0.25);
      expect(night1907.ambientAlpha).toBeLessThanOrEqual(0.40);
      expect(night1907.warmLightIntensity).toBeGreaterThan(0.85);
      expect(night1907.nightLifeIntensity).toBeGreaterThan(0.85);
      expect(night1907.moonReflectionAlpha).toBeGreaterThan(0.6);

      // Determinism: two clients with same UTC timestamp always get identical lighting
      const sample = Date.UTC(2026, 11, 27, 12, 7, 0);
      expect(computeWorldLighting(sample)).toEqual(computeWorldLighting(sample));
      expect(WORLD_CYCLE_DURATION_MS).toBe(24 * 60 * 60 * 1000);
    });

    it('supports phase override helper cleanly for dev/QA inspection', () => {
      setWorldTimeOverride('night');
      expect(computeWorldLighting().phase).toBe('night');
      setWorldTimeOverride('sunset');
      expect(computeWorldLighting().phase).toBe('sunset');
      setWorldTimeOverride(null);
    });

    it('decouples WorldTimeCycle from UI Dark Mode and removes stale glow coordinates in YardScene', () => {
      const yard = read('src/game/scenes/YardScene.ts');
      const house = read('src/game/scenes/HouseScene.ts');
      expect(yard).toContain('computeWorldLighting');
      expect(yard).toContain('rebuildDynamicBuildingGlows');
      expect(yard).toContain('buildNightLifeAndPondMoon');
      // Stale old 2000x1360 coords MUST be gone
      expect(yard).not.toContain('[588, 392, 165');
      expect(yard).not.toContain('[1216, 725, 92');
      // Decoupled from UI Dark Mode
      expect(house).toContain('windowTintOverlay');
      expect(house).toContain('lampGlowHalo');
      expect(house).not.toContain('this.isDarkTheme = dark;');
    });
  });

  describe('Phase 3: Co-op Tea Date Lifecycle', () => {
    it('wires coop_activity broadcast on existing Realtime channel without new DB tables or channels', () => {
      const store = read('src/stores/useGameStore.ts');
      expect(store).toContain('broadcastCoopActivity:');
      expect(store).toContain("event: 'coop_activity'");
      expect(store).toContain("uiEvents.emit('remote:coopActivity', payload)");
      // Still uses single couple-world channel
      expect(store.match(/\.channel\(/g)?.length ?? 0).toBe(1);
    });

    it('implements complete Tea Date lifecycle (invite, accept, decline, A* seat, steam, leave, disconnect, dedupe)', () => {
      const yard = read('src/game/scenes/YardScene.ts');
      expect(yard).toContain('startTeaDateInvite');
      expect(yard).toContain('respondTeaDate');
      expect(yard).toContain('beginActiveTeaDate');
      expect(yard).toContain('leaveTeaDate');
      expect(yard).toContain('completeTeaDate');
      expect(yard).toContain('handleRemoteCoopActivity');
      expect(yard).toContain('seenSessionIds.has(evt.sessionId)');
      expect(yard).toContain('spawnTeaSteamPuff');

      const world = read('src/game/ui/GameWorldScreen.tsx');
      expect(world).toContain('data-testid="coop-tea-banner"');
      expect(world).toContain("actionId === 'invite_tea_date'");
      expect(world).toContain("uiEvents.emit('coop:startTeaDate'");
      expect(world).toContain('data-testid="world-time-badge"');
    });
  });

  describe('Phase 4 & 5: Living World & Remaining QA Polish', () => {
    it('adds gentle breeze sway to growing crops, flora rustle on avatar proximity, and grounded animal waddle motion', () => {
      const yard = read('src/game/scenes/YardScene.ts');
      expect(yard).toContain('lastFloraRustleAt');
      expect(yard).toContain("vis.crop.setTexture('crop_growing')");
      expect(yard).toContain('waddle = Math.sin(');
      // Regression guard: animal groundX/groundY MUST stay separate from visual waddle offset!
      expect(yard).toContain('av.groundY - hopY');
      expect(yard).not.toContain('const ny = av.sprite.y +');
      const house = read('src/game/scenes/HouseScene.ts');
      expect(house).toContain('kitchenSteamTimer');
    });

    it('shows Đã có / Đã đặt ownership badges in HouseScreen decoration picker (BUG-13)', () => {
      const houseScreen = read('src/components/screens/HouseScreen.tsx');
      expect(houseScreen).toContain('Đã có x{owned}');
      expect(houseScreen).toContain('Đã đặt ({placedCount})');
    });
  });
});
