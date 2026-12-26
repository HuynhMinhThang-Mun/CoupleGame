import type { PetSpecies } from '@/types/game';
import type { PetAnimState } from '../core/types';

/**
 * Shared Pet Asset Registry — Single source of truth for BOTH
 * Phaser 4 (PreloadScene / PetEntity / YardScene / HouseScene)
 * and React (GameArt PetAvatar / PetsScreen).
 *
 * Every species maps directly to its real hand-painted 4x2 (8-frame, 160x160 bottom-aligned)
 * RGBA sprite sheet in `public/game-assets/pets/`.
 */

export const PET_SHEET_LAYOUT = {
  frameWidth: 160,
  frameHeight: 160,
  cols: 4,
  rows: 2,
  sheetWidth: 640,
  sheetHeight: 320,
  totalFrames: 8,
} as const;

export interface PetAnimClipDef {
  frames: readonly number[];
  frameRate: number;
  repeat: number; // -1 = loop
}

/**
 * Frame layout inside each 4x2 (8-frame) pet sprite sheet:
 *   0: Idle stand        1: Walk stride A
 *   2: Walk stride B     3: Sit
 *   4: Sleep curled      5: Eat lowered head
 *   6: Jump / Play       7: Petting / Happy lie
 */
export const PET_ANIM_CLIPS: Record<PetAnimState, PetAnimClipDef> = {
  idle: { frames: [0], frameRate: 1, repeat: -1 },
  walk: { frames: [1, 0, 2, 0], frameRate: 6.5, repeat: -1 },
  run: { frames: [1, 6, 2, 0], frameRate: 10.5, repeat: -1 },
  sit: { frames: [3], frameRate: 1, repeat: -1 },
  sleep: { frames: [4], frameRate: 1, repeat: -1 },
  eat: { frames: [5], frameRate: 1, repeat: -1 },
  play: { frames: [6, 1, 2], frameRate: 6.5, repeat: -1 },
  jump: { frames: [6], frameRate: 1, repeat: -1 },
  happy: { frames: [7], frameRate: 1, repeat: -1 },
  petting: { frames: [7], frameRate: 1, repeat: -1 },
  sad: { frames: [3], frameRate: 1, repeat: -1 },
  bathe: { frames: [7, 3], frameRate: 2.2, repeat: -1 },
  fish: { frames: [3], frameRate: 1, repeat: -1 },
};

export interface PetPersonalityProfile {
  walkSpeed: number;
  runSpeed: number;
  bounceAmp: number;
  bounceFreq: number;
  breathAmp: number;
  tiltAmp: number;
}

export const PET_PERSONALITY: Record<PetSpecies, PetPersonalityProfile> = {
  cat: { walkSpeed: 136, runSpeed: 218, bounceAmp: 5.5, bounceFreq: 0.013, breathAmp: 0.024, tiltAmp: 2.2 },
  dog: { walkSpeed: 148, runSpeed: 232, bounceAmp: 7.0, bounceFreq: 0.016, breathAmp: 0.028, tiltAmp: 3.0 },
  shiba: { walkSpeed: 150, runSpeed: 236, bounceAmp: 7.2, bounceFreq: 0.0165, breathAmp: 0.028, tiltAmp: 3.2 },
  bunny: { walkSpeed: 138, runSpeed: 215, bounceAmp: 11.5, bounceFreq: 0.017, breathAmp: 0.026, tiltAmp: 3.6 },
  panda: { walkSpeed: 118, runSpeed: 186, bounceAmp: 5.0, bounceFreq: 0.011, breathAmp: 0.032, tiltAmp: 3.8 },
  fox: { walkSpeed: 162, runSpeed: 248, bounceAmp: 7.5, bounceFreq: 0.0175, breathAmp: 0.024, tiltAmp: 2.6 },
};

export type PetStageAction = 'idle' | 'pet' | 'feed' | 'bathe' | 'play' | 'sleep';

export const PET_STAGE_ACTION_CLIPS: Record<PetStageAction, { frames: readonly number[]; intervalMs: number }> = {
  idle: { frames: [0], intervalMs: 900 },
  pet: { frames: [7, 0], intervalMs: 420 },
  feed: { frames: [5, 0], intervalMs: 360 },
  bathe: { frames: [7, 3, 6], intervalMs: 340 },
  play: { frames: [6, 1, 6, 2], intervalMs: 220 },
  sleep: { frames: [4], intervalMs: 1200 },
};

export interface PetAccessoryAnchor {
  /** Percentage of the 160x160 frame box */
  bow: { x: number; y: number; scale: number; rotate?: number };
  crown: { x: number; y: number; scale: number; rotate?: number };
  scarf: { x: number; y: number; scale: number };
}

export interface PetAssetEntry {
  species: PetSpecies;
  label: string;
  emoji: string;
  sheetKey: 'cat_sheet' | 'dog_sheet' | 'bunny_sheet' | 'panda_sheet' | 'fox_sheet';
  assetPath: string;
  thumbnailFrame: number;
  worldScale: number;
  worldOrigin: { x: number; y: number };
  baseTintHex: number | null;
  baseCssFilter: string;
  accessoryAnchor: PetAccessoryAnchor;
}

export const PET_ASSET_REGISTRY: Record<PetSpecies, PetAssetEntry> = {
  cat: {
    species: 'cat',
    label: 'Mèo Mơ',
    emoji: '🐱',
    sheetKey: 'cat_sheet',
    assetPath: './game-assets/pets/cat_sheet.png',
    thumbnailFrame: 0,
    worldScale: 0.6,
    worldOrigin: { x: 0.5, y: 0.94 },
    baseTintHex: null,
    baseCssFilter: '',
    accessoryAnchor: {
      bow: { x: 47, y: 24, scale: 0.9, rotate: -14 },
      crown: { x: 56, y: 15, scale: 0.95, rotate: 6 },
      scarf: { x: 55, y: 61, scale: 0.95 },
    },
  },
  dog: {
    species: 'dog',
    label: 'Cún Bông',
    emoji: '🐶',
    sheetKey: 'dog_sheet',
    assetPath: './game-assets/pets/dog_sheet.png',
    thumbnailFrame: 0,
    worldScale: 0.6,
    worldOrigin: { x: 0.5, y: 0.94 },
    baseTintHex: null,
    baseCssFilter: '',
    accessoryAnchor: {
      bow: { x: 45, y: 22, scale: 0.92, rotate: -14 },
      crown: { x: 54, y: 12, scale: 0.95, rotate: 6 },
      scarf: { x: 55, y: 60, scale: 1.0 },
    },
  },
  shiba: {
    species: 'shiba',
    label: 'Shiba Vàng',
    emoji: '🐕',
    sheetKey: 'dog_sheet',
    assetPath: './game-assets/pets/dog_sheet.png',
    thumbnailFrame: 0,
    worldScale: 0.6,
    worldOrigin: { x: 0.5, y: 0.94 },
    baseTintHex: 0xffdf9e,
    baseCssFilter: 'sepia(0.22) saturate(1.18) brightness(1.01)',
    accessoryAnchor: {
      bow: { x: 45, y: 22, scale: 0.92, rotate: -14 },
      crown: { x: 54, y: 12, scale: 0.95, rotate: 6 },
      scarf: { x: 55, y: 60, scale: 1.0 },
    },
  },
  bunny: {
    species: 'bunny',
    label: 'Thỏ Kem',
    emoji: '🐰',
    sheetKey: 'bunny_sheet',
    assetPath: './game-assets/pets/bunny_sheet.png',
    thumbnailFrame: 0,
    worldScale: 0.6,
    worldOrigin: { x: 0.5, y: 0.94 },
    baseTintHex: null,
    baseCssFilter: '',
    accessoryAnchor: {
      bow: { x: 48, y: 31, scale: 0.85, rotate: -12 },
      crown: { x: 55, y: 19, scale: 0.86, rotate: 6 },
      scarf: { x: 53, y: 62, scale: 0.92 },
    },
  },
  panda: {
    species: 'panda',
    label: 'Gấu Trúc',
    emoji: '🐼',
    sheetKey: 'panda_sheet',
    assetPath: './game-assets/pets/panda_sheet.png',
    thumbnailFrame: 0,
    worldScale: 0.6,
    worldOrigin: { x: 0.5, y: 0.94 },
    baseTintHex: null,
    baseCssFilter: '',
    accessoryAnchor: {
      bow: { x: 44, y: 24, scale: 0.92, rotate: -14 },
      crown: { x: 56, y: 14, scale: 0.96, rotate: 5 },
      scarf: { x: 54, y: 60, scale: 1.02 },
    },
  },
  fox: {
    species: 'fox',
    label: 'Cáo Nhỏ',
    emoji: '🦊',
    sheetKey: 'fox_sheet',
    assetPath: './game-assets/pets/fox_sheet.png',
    thumbnailFrame: 0,
    worldScale: 0.6,
    worldOrigin: { x: 0.5, y: 0.94 },
    baseTintHex: null,
    baseCssFilter: '',
    accessoryAnchor: {
      bow: { x: 45, y: 25, scale: 0.9, rotate: -12 },
      crown: { x: 55, y: 15, scale: 0.92, rotate: 6 },
      scarf: { x: 54, y: 58, scale: 0.95 },
    },
  },
};

export interface PetColorVariantDef {
  key: string;
  label: string;
  swatch: string;
  /** Subtle multiplicative tint used by Phaser when non-null (preserves hand-painted shading). */
  tintHex: number | null;
  /** Matching subtle CSS filter used by React PetAvatar when non-empty. */
  cssFilter: string;
}

export const PET_COLOR_VARIANT_LIST: readonly PetColorVariantDef[] = [
  { key: 'cream', label: 'Kem Sữa', swatch: '#f6dfc5', tintHex: null, cssFilter: '' },
  { key: 'peach', label: 'Đào Hồng', swatch: '#f7c5be', tintHex: 0xffd9d4, cssFilter: 'hue-rotate(-10deg) saturate(1.12) brightness(1.01)' },
  { key: 'cocoa', label: 'Ca Cao', swatch: '#b98b6c', tintHex: 0xd9bfa8, cssFilter: 'sepia(0.28) brightness(0.9) saturate(1.08)' },
  { key: 'mint', label: 'Bạc Hà', swatch: '#c5e6d6', tintHex: 0xd6f2e4, cssFilter: 'hue-rotate(112deg) saturate(0.76) brightness(1.03)' },
  { key: 'lavender', label: 'Oải Hương', swatch: '#dac8ec', tintHex: 0xe6d8f7, cssFilter: 'hue-rotate(-52deg) saturate(0.84) brightness(1.03)' },
];

export function getPetAssetEntry(species: PetSpecies): PetAssetEntry {
  return PET_ASSET_REGISTRY[species] ?? PET_ASSET_REGISTRY.cat;
}

export function getPetColorVariant(variant?: string | null): PetColorVariantDef {
  if (!variant || variant === 'ginger') return PET_COLOR_VARIANT_LIST[0]!;
  return PET_COLOR_VARIANT_LIST.find((v) => v.key === variant) ?? PET_COLOR_VARIANT_LIST[0]!;
}

/**
 * Deduplicated `[sheetKey, assetPath]` list for Phaser PreloadScene.
 */
export function getUniquePetSheets(): ReadonlyArray<readonly [string, string]> {
  const seen = new Set<string>();
  const out: Array<readonly [string, string]> = [];
  for (const entry of Object.values(PET_ASSET_REGISTRY)) {
    if (seen.has(entry.sheetKey)) continue;
    seen.add(entry.sheetKey);
    out.push([entry.sheetKey, entry.assetPath]);
  }
  return out;
}

/**
 * Resolves the unified Phaser tint hex combining species base tint and player color variant.
 */
export function resolvePetTintHex(species: PetSpecies, colorVariant?: string | null): number | null {
  const col = getPetColorVariant(colorVariant);
  if (col.tintHex !== null) return col.tintHex;
  return getPetAssetEntry(species).baseTintHex;
}

/**
 * Resolves the unified CSS filter string combining species base tone and player color variant.
 */
export function resolvePetCssFilter(species: PetSpecies, colorVariant?: string | null): string {
  const entry = getPetAssetEntry(species);
  const col = getPetColorVariant(colorVariant);
  return [entry.baseCssFilter, col.cssFilter].filter(Boolean).join(' ') || 'none';
}

/**
 * Computes CSS background metrics to display a single 160x160 frame sharply at any pixel size.
 */
export function getPetFrameCss(frameIndex: number, displaySize: number): {
  backgroundSize: string;
  backgroundPosition: string;
} {
  const safeFrame = Math.max(0, Math.min(PET_SHEET_LAYOUT.totalFrames - 1, Math.floor(frameIndex)));
  const col = safeFrame % PET_SHEET_LAYOUT.cols;
  const row = Math.floor(safeFrame / PET_SHEET_LAYOUT.cols);
  const bgW = displaySize * PET_SHEET_LAYOUT.cols;
  const bgH = displaySize * PET_SHEET_LAYOUT.rows;
  return {
    backgroundSize: `${bgW}px ${bgH}px`,
    backgroundPosition: `${-col * displaySize}px ${-row * displaySize}px`,
  };
}
