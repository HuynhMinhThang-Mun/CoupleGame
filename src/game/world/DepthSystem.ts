import type Phaser from 'phaser';

/**
 * Together Garden Phase 2 — Pure 2D Semantic Depth & Occlusion System
 *
 * Centralizes Y-sorted depth math and non-destructive 2D trunk/canopy splitting
 * so players & pets cleanly walk IN FRONT of tree trunks and BEHIND canopies
 * with smooth peek-through transparency (ZERO 2.5D, ZERO 3D, ZERO Isometric).
 */
export const DEPTH_LAYERS = {
  BG: -120,
  TERRAIN: -100,
  FISH_SHADOW: -85,
  RIPPLES: -80,
  MOON_REFLECTION: -76,
  PLACEMENT_GRID: -70,
  PEN_GROUND: -62,
  SHADOW_BIAS: -4,
  CONTACT_AO_BIAS: -3,
  CANOPY_BIAS: 28,
  WORLD_LABEL_BASE: 1580,
  CLOUD_SHADOWS: 1740,
  BUTTERFLIES: 1760,
  POLLEN_MOTES: 1790,
  BIRDS: 1820,
  FG_BOUGHS: 1880,
  BUILDING_GLOWS: 1924,
  TWILIGHT_GLOWS: 1925,
  NIGHT_STARS: 1928,
  FIREFLIES: 1930,
  TWILIGHT_OVERLAY: 1900,
  FLYING_ITEMS: 2400,
  FLOATING_TEXT: 2450,
} as const;

export function depthForFootY(footY: number, bias = 0): number {
  return footY + bias;
}

export function depthForShadow(footY: number, isContactAO = false): number {
  return footY + (isContactAO ? DEPTH_LAYERS.CONTACT_AO_BIAS : DEPTH_LAYERS.SHADOW_BIAS);
}

export interface SplitTreeResult {
  trunkKey: string;
  canopyKey: string;
  /** Fraction of height (from top) where the split seam occurs */
  splitRatio: number;
  width: number;
  height: number;
}

/**
 * Splits a single hand-painted tree PNG once at runtime into TWO crisp RGBA CanvasTextures:
 *   - `${baseKey}__trunk`: anchored solidly to ground (immovable, casts shadow)
 *   - `${baseKey}__canopy`: gently sways in WindSystem & smoothly fades on peek-occlusion
 *
 * Uses a soft organic arched cut slightly below the crown so there is ZERO flat seam line!
 */
export function ensureSplitTreeTextures(
  scene: Phaser.Scene,
  baseKey: string,
  splitRatio = 0.66
): SplitTreeResult | null {
  if (!scene.textures.exists(baseKey)) return null;
  const trunkKey = `${baseKey}__trunk`;
  const canopyKey = `${baseKey}__canopy`;

  const srcTex = scene.textures.get(baseKey);
  const srcImg = srcTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!srcImg) return null;
  const w = srcImg.width || 0;
  const h = srcImg.height || 0;
  if (w < 16 || h < 16) return null;

  if (scene.textures.exists(trunkKey) && scene.textures.exists(canopyKey)) {
    return { trunkKey, canopyKey, splitRatio, width: w, height: h };
  }

  const splitY = Math.round(h * splitRatio);
  const traceArch = (ctx: CanvasRenderingContext2D, keepTop: boolean) => {
    const dip = Math.max(8, Math.round(h * 0.045));
    ctx.beginPath();
    if (keepTop) {
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, splitY - dip * 0.5);
      ctx.quadraticCurveTo(w * 0.5, splitY + dip, 0, splitY - dip * 0.5);
      ctx.closePath();
    } else {
      ctx.moveTo(0, splitY - dip * 0.5 - 2);
      ctx.quadraticCurveTo(w * 0.5, splitY + dip - 2, w, splitY - dip * 0.5 - 2);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
    }
  };

  if (!scene.textures.exists(trunkKey)) {
    const tTex = scene.textures.createCanvas(trunkKey, w, h);
    if (tTex) {
      const ctx = tTex.context;
      ctx.save();
      traceArch(ctx, false);
      ctx.clip();
      ctx.drawImage(srcImg, 0, 0, w, h);
      ctx.restore();
      tTex.refresh();
    }
  }

  if (!scene.textures.exists(canopyKey)) {
    const cTex = scene.textures.createCanvas(canopyKey, w, h);
    if (cTex) {
      const ctx = cTex.context;
      ctx.save();
      traceArch(ctx, true);
      ctx.clip();
      ctx.drawImage(srcImg, 0, 0, w, h);
      ctx.restore();
      cTex.refresh();
    }
  }

  return { trunkKey, canopyKey, splitRatio, width: w, height: h };
}

/**
 * Computes target alpha for a tall foreground canopy/arch/roof when an actor
 * walks behind it (peek occlusion). Returns `1.0` when nobody is hidden behind it.
 */
export function computePeekOcclusionAlpha(
  actorPoints: ReadonlyArray<{ x: number; y: number }>,
  anchorX: number,
  anchorY: number,
  halfWidth: number,
  heightAboveFoot: number,
  occludedAlpha = 0.54
): number {
  for (let i = 0; i < actorPoints.length; i++) {
    const p = actorPoints[i]!;
    if (
      p.y < anchorY - 6 &&
      p.y > anchorY - heightAboveFoot &&
      Math.abs(p.x - anchorX) < halfWidth
    ) {
      return occludedAlpha;
    }
  }
  return 1.0;
}

/**
 * Fast AABB check to determine whether a sprite/effect is inside the active camera viewport
 * (with optional padding margin so animations pop in smoothly before reaching the edge).
 */
export function isInCameraView(
  view: { x: number; y: number; width: number; height: number },
  x: number,
  y: number,
  margin = 160
): boolean {
  return (
    x >= view.x - margin &&
    x <= view.x + view.width + margin &&
    y >= view.y - margin &&
    y <= view.y + view.height + margin
  );
}
