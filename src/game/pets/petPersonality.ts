/**
 * Together Garden — Unified Pet Species Metadata, Personality Profiles & Visual Styling
 *
 * Single source of truth shared across:
 *   - Phaser 4 world scenes (YardScene, HouseScene)
 *   - PetEntity sprite sheet & accessory renderer
 *   - PetStateMachine autonomous AI
 *   - React PetsScreen Studio, Adoption, and Style screens
 *
 * Ensures every pet looks and behaves identically across the entire app,
 * with distinct Shiba vs floppy-eared Dog assets and unique personality traits.
 */

import type { PetSpecies } from '@/types/game';

export interface PetPersonalityProfile {
  species: PetSpecies;
  labelVi: string;
  emoji: string;
  traitVi: string;
  /** Dedicated 4x2 (8-frame, 160x160 bottom-aligned) sprite sheet key & URL. */
  sheetKey: string;
  sheetUrl: string;
  /** Base walk speed in world px/sec. */
  walkSpeed: number;
  /** Run speed in world px/sec. */
  runSpeed: number;
  /** Relative weights for autonomous FSM behaviors (sum normalized at runtime). */
  weights: {
    wander: number;
    sit: number;
    ballPlay: number;
    happyHop: number;
    exploreNature: number;
    drinkWater: number;
    followPlayer: number;
  };
  /** Preferred world object IDs when exploring autonomously. */
  favoriteObjects: readonly string[];
  /** Scale multiplier for silhouette variety (e.g. bunny slightly compact, panda plush). */
  worldScale: number;
  /** Base shadow width relative to default 58px. */
  shadowScale: number;
  /** Approximate head/neck/ear anchor offsets inside normalized 160x160 frame (0..1). */
  anchors: {
    headTop: { x: number; y: number };
    neck: { x: number; y: number };
    crown: { x: number; y: number };
  };
}

export const PET_PERSONALITIES: Record<PetSpecies, PetPersonalityProfile> = {
  dog: {
    species: 'dog',
    labelVi: 'Cún Bông',
    emoji: '🐶',
    traitVi: 'Thân thiện, quấn chủ & mê chạy nhảy',
    sheetKey: 'dog_sheet',
    sheetUrl: './game-assets/pets/dog_sheet.png',
    walkSpeed: 148,
    runSpeed: 225,
    weights: {
      wander: 0.28,
      sit: 0.14,
      ballPlay: 0.20,
      happyHop: 0.14,
      exploreNature: 0.06,
      drinkWater: 0.06,
      followPlayer: 0.12,
    },
    favoriteObjects: ['pet_ball', 'picnic_table', 'house_main'],
    worldScale: 0.60,
    shadowScale: 1.0,
    anchors: {
      headTop: { x: 0.60, y: 0.19 },
      neck: { x: 0.60, y: 0.56 },
      crown: { x: 0.59, y: 0.11 },
    },
  },
  shiba: {
    species: 'shiba',
    labelVi: 'Shiba Vàng',
    emoji: '🐕',
    traitVi: 'Hiếu động, lém lỉnh & siêu mê bóng',
    sheetKey: 'shiba_sheet',
    sheetUrl: './game-assets/pets/shiba_sheet.png',
    walkSpeed: 160,
    runSpeed: 245,
    weights: {
      wander: 0.24,
      sit: 0.10,
      ballPlay: 0.30,
      happyHop: 0.18,
      exploreNature: 0.06,
      drinkWater: 0.04,
      followPlayer: 0.08,
    },
    favoriteObjects: ['pet_ball', 'mailbox_front', 'tree_sakura_top'],
    worldScale: 0.61,
    shadowScale: 1.02,
    anchors: {
      headTop: { x: 0.60, y: 0.14 },
      neck: { x: 0.59, y: 0.54 },
      crown: { x: 0.59, y: 0.08 },
    },
  },
  cat: {
    species: 'cat',
    labelVi: 'Mèo Mơ',
    emoji: '🐱',
    traitVi: 'Êm ái, thích sưởi nắng & cào trụ',
    sheetKey: 'cat_sheet',
    sheetUrl: './game-assets/pets/cat_sheet.png',
    walkSpeed: 132,
    runSpeed: 205,
    weights: {
      wander: 0.24,
      sit: 0.34,
      ballPlay: 0.08,
      happyHop: 0.08,
      exploreNature: 0.16,
      drinkWater: 0.05,
      followPlayer: 0.05,
    },
    favoriteObjects: ['scratch_post', 'pet_bed_yard', 'picnic_table'],
    worldScale: 0.58,
    shadowScale: 0.94,
    anchors: {
      headTop: { x: 0.59, y: 0.16 },
      neck: { x: 0.59, y: 0.55 },
      crown: { x: 0.59, y: 0.09 },
    },
  },
  bunny: {
    species: 'bunny',
    labelVi: 'Thỏ Kem',
    emoji: '🐰',
    traitVi: 'Nhút nhát, hay nhảy lò cò & thích bụi hoa',
    sheetKey: 'bunny_sheet',
    sheetUrl: './game-assets/pets/bunny_sheet.png',
    walkSpeed: 140,
    runSpeed: 218,
    weights: {
      wander: 0.20,
      sit: 0.22,
      ballPlay: 0.08,
      happyHop: 0.28,
      exploreNature: 0.16,
      drinkWater: 0.04,
      followPlayer: 0.02,
    },
    favoriteObjects: ['bush_home_left', 'bush_pond_south', 'pet_bed_yard'],
    worldScale: 0.57,
    shadowScale: 0.90,
    anchors: {
      headTop: { x: 0.56, y: 0.18 },
      neck: { x: 0.58, y: 0.59 },
      crown: { x: 0.55, y: 0.10 },
    },
  },
  panda: {
    species: 'panda',
    labelVi: 'Gấu Trúc',
    emoji: '🐼',
    traitVi: 'Chậm rãi, hiền lành & mê ăn nghỉ',
    sheetKey: 'panda_sheet',
    sheetUrl: './game-assets/pets/panda_sheet.png',
    walkSpeed: 112,
    runSpeed: 170,
    weights: {
      wander: 0.20,
      sit: 0.40,
      ballPlay: 0.06,
      happyHop: 0.08,
      exploreNature: 0.10,
      drinkWater: 0.12,
      followPlayer: 0.04,
    },
    favoriteObjects: ['food_bowl', 'pet_bed_yard', 'tree_oak_nw'],
    worldScale: 0.63,
    shadowScale: 1.12,
    anchors: {
      headTop: { x: 0.62, y: 0.20 },
      neck: { x: 0.58, y: 0.56 },
      crown: { x: 0.61, y: 0.14 },
    },
  },
  fox: {
    species: 'fox',
    labelVi: 'Cáo Nhỏ',
    emoji: '🦊',
    traitVi: 'Tò mò, thông minh & thích thám hiểm vườn',
    sheetKey: 'fox_sheet',
    sheetUrl: './game-assets/pets/fox_sheet.png',
    walkSpeed: 154,
    runSpeed: 232,
    weights: {
      wander: 0.30,
      sit: 0.14,
      ballPlay: 0.12,
      happyHop: 0.12,
      exploreNature: 0.22,
      drinkWater: 0.05,
      followPlayer: 0.05,
    },
    favoriteObjects: ['tree_oak_nw', 'tree_sakura_top', 'rock_pond_west', 'well_garden'],
    worldScale: 0.60,
    shadowScale: 0.98,
    anchors: {
      headTop: { x: 0.61, y: 0.18 },
      neck: { x: 0.59, y: 0.53 },
      crown: { x: 0.60, y: 0.12 },
    },
  },
};

export interface PetColorVariantDef {
  key: string;
  label: string;
  swatch: string;
  /** CSS filter applied to sprite sheet previews so species markings & eyes stay intact. */
  cssFilter: string;
  /** Subtle multiplicative tint used inside Phaser WebGL/Canvas (0xffffff = natural). */
  phaserTint: number;
}

export const PET_COLOR_VARIANTS: Record<string, PetColorVariantDef> = {
  cream: {
    key: 'cream',
    label: 'Tự nhiên',
    swatch: '#f6dfc5',
    cssFilter: 'none',
    phaserTint: 0xffffff,
  },
  peach: {
    key: 'peach',
    label: 'Đào Hồng',
    swatch: '#f7c5be',
    cssFilter: 'hue-rotate(-14deg) saturate(1.18) brightness(1.03)',
    phaserTint: 0xffd9dc,
  },
  cocoa: {
    key: 'cocoa',
    label: 'Ca Cao',
    swatch: '#b98b6c',
    cssFilter: 'brightness(0.84) saturate(1.15) sepia(0.24)',
    phaserTint: 0xd9b394,
  },
  mint: {
    key: 'mint',
    label: 'Bạc Hà',
    swatch: '#c5e6d6',
    cssFilter: 'hue-rotate(96deg) saturate(0.82) brightness(1.04)',
    phaserTint: 0xcdf5e0,
  },
  lavender: {
    key: 'lavender',
    label: 'Oải Hương',
    swatch: '#dac8ec',
    cssFilter: 'hue-rotate(218deg) saturate(0.78) brightness(1.05)',
    phaserTint: 0xe6d6ff,
  },
};

export interface PetAccessoryDef {
  id: string;
  labelVi: string;
  emoji: string;
  anchor: 'headTop' | 'neck' | 'crown';
}

export const PET_ACCESSORIES: Record<string, PetAccessoryDef> = {
  acc_bow_pink: { id: 'acc_bow_pink', labelVi: 'Nơ Hồng', emoji: '🎀', anchor: 'headTop' },
  acc_scarf_mint: { id: 'acc_scarf_mint', labelVi: 'Khăn Bạc Hà', emoji: '🧣', anchor: 'neck' },
  acc_crown_gold: { id: 'acc_crown_gold', labelVi: 'Vương Miện Vàng', emoji: '👑', anchor: 'crown' },
};

export function getPetPersonality(species: PetSpecies): PetPersonalityProfile {
  return PET_PERSONALITIES[species] ?? PET_PERSONALITIES.cat;
}

export function getPetColorVariant(colorVariant?: string | null): PetColorVariantDef {
  if (!colorVariant) return PET_COLOR_VARIANTS.cream!;
  return PET_COLOR_VARIANTS[colorVariant] ?? PET_COLOR_VARIANTS.cream!;
}

/**
 * Maps a PetAnimState to its canonical 4x2 (8-frame) spritesheet frame sequence.
 * Frame layout:
 *   0: Idle stand        1: Walk stride A
 *   2: Walk stride B     3: Sit
 *   4: Sleep curled      5: Eat lowered head
 *   6: Jump / Play       7: Petting / Happy lie
 */
export const PET_SHEET_FRAME_MAP: Record<string, { frames: number[]; fps: number }> = {
  idle: { frames: [0], fps: 1 },
  walk: { frames: [1, 0, 2, 0], fps: 7 },
  run: { frames: [1, 6, 2, 6], fps: 10 },
  sit: { frames: [3], fps: 1 },
  sleep: { frames: [4], fps: 1 },
  eat: { frames: [5, 0], fps: 3 },
  play: { frames: [6, 1, 6, 2], fps: 6 },
  jump: { frames: [6], fps: 1 },
  happy: { frames: [7, 6], fps: 3 },
  petting: { frames: [7], fps: 1 },
  pet: { frames: [7, 0], fps: 3 },
  feed: { frames: [5, 0], fps: 3 },
  sad: { frames: [3], fps: 1 },
  bathe: { frames: [7, 3, 6], fps: 4 },
  fish: { frames: [3], fps: 1 },
};
