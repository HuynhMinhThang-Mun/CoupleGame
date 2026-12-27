import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('Phase 2: Mobile HUD, Modals, Camera, Drag-Drop, Sprites & Depth', () => {
  it('fixes landing landscape backdrop, mobile mood truncation, kitchen icon, and eco button icon', () => {
    const auth = read('src/components/auth/AuthScreen.tsx');
    expect(auth).toContain('radial-gradient(ellipse 90% 80%');
    expect(auth).not.toContain('fixed inset-0 overflow-hidden opacity-75');

    const couple = read('src/components/screens/CoupleScreen.tsx');
    expect(couple).toContain('grid-cols-2 sm:grid-cols-4');
    expect(couple).toContain('w-full text-center leading-tight');

    const art = read('src/components/illustrations/GameArt.tsx');
    expect(art).toContain("deco_kitchen_mini: '🧁'");

    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).toContain('<Leaf className="w-4 h-4" />');
    expect(world).not.toContain('BatteryCharging');
  });

  it('caps modal height cleanly at 85vh/85dvh with comfortable backdrop margins', () => {
    const css = read('src/index.css');
    expect(css).toContain('max-height: min(85vh,');
    expect(css).toContain('max-height: min(85dvh,');
    expect(css).toContain('padding-top: max(1.75rem,');
    expect(css).toContain('padding-bottom: max(1.75rem,');
  });

  it('aligns HouseScene doorway mat flush with threshold and adds decorate grid, handles & twilight', () => {
    const cfg = read('src/game/core/worldConfig.ts');
    const doorIdx = cfg.indexOf("id: 'door_exit'");
    expect(doorIdx).toBeGreaterThan(-1);
    expect(cfg.slice(doorIdx, doorIdx + 180)).toContain('y: 704');

    const house = read('src/game/scenes/HouseScene.ts');
    expect(house).toContain('drawFloorGrid()');
    expect(house).toContain('selectionHandles');
    expect(house).toContain("uiEvents.on('settings:theme'");
    expect(house).toContain('↓ Ra sân vườn');
    expect(house).toContain('new CoupleAvatarEntity');
  });

  it('enhances YardScene framing, blueprint grid, corner handles, partner avatar, twilight glows & bough parallax', () => {
    const yard = read('src/game/scenes/YardScene.ts');
    expect(yard).toContain('const targetDesktopZoom = w < 1360 ? 0.52 : 0.58;');
    expect(yard).toContain('ghostHandles');
    expect(yard).toContain('buildTwilightGlows');
    expect(yard).toContain("uiEvents.on('settings:theme'");
    expect(yard).toContain('b.setPosition(ax - offX, ay - offY);');
    expect(yard).toContain('rectangle(0, 0, YARD_WIDTH, YARD_HEIGHT, initLighting.ambientColor');
    expect(yard).not.toContain('setScrollFactor(0)');
    expect(yard).toContain('new CoupleAvatarEntity');
    expect(yard).toContain("fontSize: '11.5px'");
  });

  it('toggles tool stations open and closed on click across farm and all animal pens', () => {
    const world = read('src/game/ui/GameWorldScreen.tsx');
    expect(world).toContain('prev && prev.kind === kind && prev.penId === nextPenId');
    expect(world).toContain("setStationTray((prev) => (prev?.kind === 'farm' ? null : { kind: 'farm' }))");
    expect(world).toContain('if (hadTray && stationTray === null)');
    expect(world).toContain("uiEvents.emit('farm:setTool', { tool: 'select' })");

    const yard = read('src/game/scenes/YardScene.ts');
    expect(yard).toContain("if (this.activeTool !== 'select' && def.id !== 'farm_tool_station') return;");
    expect(yard).toContain("engineEvents.emit('station:open', { kind: 'pen', penId: penDef.id });");
    expect(yard).toContain("engineEvents.emit('station:open', { kind: 'farm' });");
    expect(yard).toContain("obj.getData('__isPulsing')");
    expect(yard).toContain('this.tweens.killTweensOf(obj);');
    expect(world).toContain('grid grid-cols-5 sm:grid-cols-6 gap-1.5');
    expect(world).toContain("touchAction: compact ? 'pan-x' : 'pan-y'");
    expect(world).toContain('minimizeStationTrayForTool()');
    expect(world).toContain('keepToolOnCloseRef');
  });
});
