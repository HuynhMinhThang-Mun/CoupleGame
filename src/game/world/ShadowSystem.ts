import type Phaser from 'phaser';

export type ShadowKind = 'oval' | 'canopy' | 'building' | 'contact' | 'drop';

/**
 * Unified Pure 2D Morning Sunlight vector (Upper-Left NW -> Lower-Right SE).
 * Every cast shadow in YardScene, HouseScene, CoupleAvatarEntity, and PetEntity
 * derives its offset from this single directional constant.
 */
export const SUN_LIGHT_DIR = { x: 0.72, y: 0.45 } as const;

export interface GroundedShadowPair {
  cast: Phaser.GameObjects.Image;
  contact: Phaser.GameObjects.Image;
}

/**
 * Computes soft shadow alpha modulation across WorldTimeCycle phases.
 * Bright day = full crisp soft shadow; Sunset = slightly warmer/softer; Night = gentle AO only.
 */
export function computeDiurnalShadowFactor(ambientAlpha: number): number {
  return Math.max(0.35, Math.min(1.0, 1 - ambientAlpha * 1.45));
}

/**
 * Together Garden v0.9 — Reusable Directional Soft Shadow System
 *
 * Unified lighting rule: Warm morning sunlight originates from the UPPER-LEFT (NW),
 * casting soft warm sepia-olive shadows (#39301e) gently toward the LOWER-RIGHT (SE).
 *
 * All shadow textures are baked ONCE into small CanvasTextures and shared across
 * every sprite via WebGL batching — zero per-frame filters, zero texture churn.
 */
export function registerShadowTextures(scene: Phaser.Scene): void {
  // 1. Soft directional oval shadow (pets, animals, props, furniture)
  if (!scene.textures.exists('tg_shadow_oval')) {
    const tex = scene.textures.createCanvas('tg_shadow_oval', 128, 64);
    if (tex) {
      const ctx = tex.context;
      const g = ctx.createRadialGradient(64, 32, 8, 64, 32, 58);
      g.addColorStop(0, 'rgba(54, 46, 28, 0.88)');
      g.addColorStop(0.45, 'rgba(58, 50, 30, 0.56)');
      g.addColorStop(0.78, 'rgba(62, 54, 32, 0.20)');
      g.addColorStop(1, 'rgba(62, 54, 32, 0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.scale(1, 0.5);
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      tex.refresh();
    }
  }

  // 2. Dappled tree canopy shadow (soft leaf-cluster silhouette!)
  if (!scene.textures.exists('tg_shadow_canopy')) {
    const tex = scene.textures.createCanvas('tg_shadow_canopy', 192, 112);
    if (tex) {
      const ctx = tex.context;
      const lobes: ReadonlyArray<[number, number, number, number, number]> = [
        [96, 56, 72, 38, 0.52],
        [58, 48, 38, 25, 0.42],
        [134, 62, 42, 27, 0.44],
        [88, 34, 40, 22, 0.36],
        [114, 72, 44, 24, 0.38],
        [66, 68, 30, 18, 0.30],
      ];
      for (const [cx, cy, rx, ry, a] of lobes) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        g.addColorStop(0, `rgba(48, 62, 32, ${a})`);
        g.addColorStop(0.6, `rgba(52, 64, 32, ${a * 0.55})`);
        g.addColorStop(1, 'rgba(52, 64, 32, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      tex.refresh();
    }
  }

  // 3. Soft rounded rectangular building cast shadow (buildings, barns, stalls, crates)
  if (!scene.textures.exists('tg_shadow_building')) {
    const tex = scene.textures.createCanvas('tg_shadow_building', 192, 96);
    if (tex) {
      const ctx = tex.context;
      ctx.save();
      // Outer soft ambient penumbra
      for (let i = 0; i < 4; i++) {
        const inset = i * 8;
        const alpha = 0.14 + i * 0.12;
        ctx.fillStyle = `rgba(54, 44, 26, ${alpha})`;
        roundRect(ctx, 12 + inset, 14 + inset * 0.55, 168 - inset * 2, 68 - inset * 1.1, 24 - i * 3);
        ctx.fill();
      }
      ctx.restore();
      tex.refresh();
    }
  }

  // 4. Tight ambient occlusion contact line (under foundation & feet)
  if (!scene.textures.exists('tg_shadow_contact')) {
    const tex = scene.textures.createCanvas('tg_shadow_contact', 128, 32);
    if (tex) {
      const ctx = tex.context;
      ctx.save();
      ctx.scale(1, 0.25);
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
      g.addColorStop(0, 'rgba(46, 36, 20, 0.78)');
      g.addColorStop(0.55, 'rgba(50, 40, 22, 0.42)');
      g.addColorStop(1, 'rgba(50, 40, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      tex.refresh();
    }
  }

  // 5. Tiny soft drop shadow (eggs, milk bottles, wool, wildflowers)
  if (!scene.textures.exists('tg_shadow_drop')) {
    const tex = scene.textures.createCanvas('tg_shadow_drop', 64, 32);
    if (tex) {
      const ctx = tex.context;
      ctx.save();
      ctx.scale(1, 0.5);
      const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 26);
      g.addColorStop(0, 'rgba(52, 42, 24, 0.72)');
      g.addColorStop(0.65, 'rgba(52, 42, 24, 0.25)');
      g.addColorStop(1, 'rgba(52, 42, 24, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(32, 32, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      tex.refresh();
    }
  }

  // 6. Soft watercolor radial glow texture (ZERO hard circular edges — used for lamps, windows, lanterns, moonlight & avatar halos!)
  if (!scene.textures.exists('tg_soft_glow')) {
    const tex = scene.textures.createCanvas('tg_soft_glow', 256, 256);
    if (tex) {
      const ctx = tex.context;
      const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
      g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.22, 'rgba(255, 250, 232, 0.68)');
      g.addColorStop(0.5, 'rgba(255, 238, 200, 0.26)');
      g.addColorStop(0.78, 'rgba(255, 224, 170, 0.06)');
      g.addColorStop(1, 'rgba(255, 224, 170, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(128, 128, 126, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }
}

export function getShadowTextureKey(kind: ShadowKind): string {
  switch (kind) {
    case 'canopy':
      return 'tg_shadow_canopy';
    case 'building':
      return 'tg_shadow_building';
    case 'contact':
      return 'tg_shadow_contact';
    case 'drop':
      return 'tg_shadow_drop';
    default:
      return 'tg_shadow_oval';
  }
}

/**
 * Adds a directional cast shadow offset softly toward SE (matching NW morning sunlight).
 */
export function createDirectionalShadow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  rx: number,
  ry: number,
  depth: number,
  alpha: number,
  kind: ShadowKind = 'oval'
): Phaser.GameObjects.Image {
  registerShadowTextures(scene);
  const key = getShadowTextureKey(kind);
  // Consistent light offset from NW -> SE
  const offsetX = Math.min(22, rx * (kind === 'canopy' ? 0.22 : kind === 'contact' ? 0 : 0.14));
  const offsetY = Math.min(10, ry * (kind === 'canopy' ? 0.18 : kind === 'contact' ? 0 : 0.1));
  const img = scene.add.image(x + offsetX, y + offsetY, key);
  const stretchX = kind === 'canopy' ? 2.45 : kind === 'building' ? 2.25 : 2.15;
  const stretchY = kind === 'canopy' ? 2.35 : kind === 'building' ? 2.25 : 2.15;
  img.setDisplaySize(rx * stretchX, ry * stretchY);
  const clampedAlpha = Math.max(0.08, Math.min(0.55, alpha));
  img.setAlpha(clampedAlpha);
  img.setData('__baseShadowAlpha', clampedAlpha);
  img.setDepth(depth);
  return img;
}

/**
 * Creates a grounded 2-layer shadow pair:
 *   - `cast`: directional NW -> SE soft shadow (scales subtly with diurnal lighting)
 *   - `contact`: tight ambient occlusion strip anchored directly at the ground foot line
 */
export function createGroundedShadowPair(
  scene: Phaser.Scene,
  x: number,
  y: number,
  rx: number,
  ry: number,
  footDepth: number,
  alpha: number,
  kind: Exclude<ShadowKind, 'contact'> = 'oval'
): GroundedShadowPair {
  const cast = createDirectionalShadow(scene, x, y, rx, ry, footDepth - 4, alpha, kind);
  const contact = createDirectionalShadow(
    scene,
    x,
    y - 1,
    rx * (kind === 'canopy' ? 0.58 : 0.88),
    Math.max(5, ry * 0.48),
    footDepth - 3,
    Math.min(0.32, alpha * 1.1),
    'contact'
  );
  return { cast, contact };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
