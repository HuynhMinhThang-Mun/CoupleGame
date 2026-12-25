import React, { useEffect, useState } from 'react';
import type { AnimalSpecies, PetSpecies } from '@/types/game';
import {
  PET_ASSET_REGISTRY,
  PET_COLOR_VARIANT_LIST,
  PET_STAGE_ACTION_CLIPS,
  getPetAssetEntry,
  getPetFrameCss,
  resolvePetCssFilter,
  type PetStageAction,
} from '@/game/pets/petAssetRegistry';

export const PET_SPECIES_META: Record<PetSpecies, { label: string; emoji: string }> = {
  dog: { label: PET_ASSET_REGISTRY.dog.label, emoji: PET_ASSET_REGISTRY.dog.emoji },
  cat: { label: PET_ASSET_REGISTRY.cat.label, emoji: PET_ASSET_REGISTRY.cat.emoji },
  bunny: { label: PET_ASSET_REGISTRY.bunny.label, emoji: PET_ASSET_REGISTRY.bunny.emoji },
  panda: { label: PET_ASSET_REGISTRY.panda.label, emoji: PET_ASSET_REGISTRY.panda.emoji },
  fox: { label: PET_ASSET_REGISTRY.fox.label, emoji: PET_ASSET_REGISTRY.fox.emoji },
  shiba: { label: PET_ASSET_REGISTRY.shiba.label, emoji: PET_ASSET_REGISTRY.shiba.emoji },
};

export const PET_COLOR_OPTIONS = PET_COLOR_VARIANT_LIST.map((v) => ({
  key: v.key,
  label: v.label,
  swatch: v.swatch,
}));

/**
 * Renders the EXACT same hand-painted 2D pet sprite sheet used in Phaser YardScene/HouseScene.
 * Zero placeholder SVG blocks — 100% visual parity across the entire game!
 */
export const PetAvatar: React.FC<{
  species: PetSpecies;
  colorVariant?: string;
  accessory?: string | null;
  sleeping?: boolean;
  happy?: boolean;
  action?: PetStageAction;
  size?: number;
  className?: string;
}> = React.memo(
  ({
    species,
    colorVariant = 'cream',
    accessory = null,
    sleeping = false,
    happy = true,
    action = 'idle',
    size = 148,
    className = '',
  }) => {
    const entry = getPetAssetEntry(species);
    const effectiveAction: PetStageAction = sleeping ? 'sleep' : action;
    const clip = PET_STAGE_ACTION_CLIPS[effectiveAction];
    const [frameStep, setFrameStep] = useState(0);

    useEffect(() => {
      setFrameStep(0);
      if (clip.frames.length <= 1) return;
      const id = window.setInterval(() => {
        setFrameStep((s) => (s + 1) % clip.frames.length);
      }, clip.intervalMs);
      return () => window.clearInterval(id);
    }, [effectiveAction, clip.frames.length, clip.intervalMs]);

    const currentFrame =
      effectiveAction === 'idle'
        ? entry.thumbnailFrame
        : clip.frames[frameStep % clip.frames.length] ?? entry.thumbnailFrame;

    const frameCss = getPetFrameCss(currentFrame, size);
    const cssFilter = resolvePetCssFilter(species, colorVariant);

    const actionClass =
      effectiveAction === 'feed'
        ? 'anim-chew'
        : effectiveAction === 'play'
          ? 'anim-play-hop'
          : effectiveAction === 'bathe'
            ? 'anim-bath-wiggle'
            : effectiveAction === 'pet'
              ? 'anim-bath-wiggle'
              : effectiveAction === 'sleep'
                ? ''
                : 'anim-breathe';

    const showAccessories = Boolean(accessory) && size >= 64 && effectiveAction === 'idle';
    const showShadow = size >= 64;
    const accScale = size / 160;
    void happy;

    return (
      <div
        role="img"
        aria-label={entry.label}
        data-pet-species={species}
        data-pet-sheet={entry.sheetKey}
        data-pet-frame={currentFrame}
        className={`relative inline-flex items-end justify-center select-none ${actionClass} ${className}`}
        style={{ width: size, height: size }}
      >
        {/* Ground contact shadow matching YardScene */}
        {showShadow && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full"
            style={{
              width: Math.round(size * 0.66),
              height: Math.round(size * 0.14),
              bottom: Math.round(size * 0.03),
              background: 'radial-gradient(ellipse at center, rgba(72, 48, 36, 0.24) 0%, rgba(72, 48, 36, 0) 72%)',
            }}
          />
        )}

        {/* Real hand-painted sprite sheet frame */}
        <div
          aria-hidden="true"
          className="relative w-full h-full bg-no-repeat"
          style={{
            backgroundImage: `url("${entry.assetPath}")`,
            backgroundSize: frameCss.backgroundSize,
            backgroundPosition: frameCss.backgroundPosition,
            filter: cssFilter === 'none' ? undefined : cssFilter,
            imageRendering: 'auto',
          } as React.CSSProperties}
        />

        {/* Subtle sleep indicator */}
        {effectiveAction === 'sleep' && size >= 80 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-2 font-black text-[#c7b8ff] drop-shadow-sm anim-twinkle"
            style={{ fontSize: Math.max(12, Math.round(size * 0.11)) }}
          >
            zZ
          </span>
        )}

        {/* Equipped accessories anchored proportionally to the real sprite */}
        {showAccessories && accessory === 'acc_bow_pink' && (
          <svg
            width={Math.round(38 * accScale)}
            height={Math.round(24 * accScale)}
            viewBox="0 0 38 24"
            aria-hidden="true"
            className="pointer-events-none absolute drop-shadow-sm"
            style={{
              left: `${entry.accessoryAnchor.bow.x}%`,
              top: `${entry.accessoryAnchor.bow.y}%`,
              transform: `translate(-50%, -50%) scale(${entry.accessoryAnchor.bow.scale}) rotate(${entry.accessoryAnchor.bow.rotate ?? 0}deg)`,
            }}
          >
            <ellipse cx="10" cy="12" rx="9" ry="6" transform="rotate(-14 10 12)" fill="#f27a9a" stroke="#624030" strokeWidth="1.8" />
            <ellipse cx="28" cy="12" rx="9" ry="6" transform="rotate(14 28 12)" fill="#f27a9a" stroke="#624030" strokeWidth="1.8" />
            <circle cx="19" cy="12" r="4.5" fill="#ffd2df" stroke="#624030" strokeWidth="1.6" />
          </svg>
        )}
        {showAccessories && accessory === 'acc_crown_gold' && (
          <svg
            width={Math.round(40 * accScale)}
            height={Math.round(28 * accScale)}
            viewBox="0 0 40 28"
            aria-hidden="true"
            className="pointer-events-none absolute drop-shadow-sm"
            style={{
              left: `${entry.accessoryAnchor.crown.x}%`,
              top: `${entry.accessoryAnchor.crown.y}%`,
              transform: `translate(-50%, -50%) scale(${entry.accessoryAnchor.crown.scale}) rotate(${entry.accessoryAnchor.crown.rotate ?? 0}deg)`,
            }}
          >
            <path d="M4 23 L6 6 L15 14 L20 3 L25 14 L34 6 L36 23 Z" fill="#f7cb52" stroke="#624030" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="20" cy="16" r="2.6" fill="#f06f90" />
          </svg>
        )}
        {showAccessories && accessory === 'acc_scarf_mint' && (
          <svg
            width={Math.round(52 * accScale)}
            height={Math.round(30 * accScale)}
            viewBox="0 0 52 30"
            aria-hidden="true"
            className="pointer-events-none absolute drop-shadow-sm"
            style={{
              left: `${entry.accessoryAnchor.scarf.x}%`,
              top: `${entry.accessoryAnchor.scarf.y}%`,
              transform: `translate(-50%, -50%) scale(${entry.accessoryAnchor.scarf.scale})`,
            }}
          >
            <rect x="4" y="4" width="44" height="10" rx="5" fill="#77c7a0" stroke="#624030" strokeWidth="1.8" />
            <rect x="30" y="11" width="11" height="16" rx="4.5" fill="#77c7a0" stroke="#624030" strokeWidth="1.8" />
          </svg>
        )}
      </div>
    );
  }
);
PetAvatar.displayName = 'PetAvatar';

export const CROP_EMOJI: Record<string, string> = {
  strawberry: '🍓',
  carrot: '🥕',
  wheat: '🌾',
  corn: '🌽',
  soybean: '🫘',
  sugarcane: '🎋',
  radish: '🫜',
  tomato: '🍅',
  sunflower: '🌻',
  tulip: '🌷',
  pumpkin: '🎃',
};

export const ANIMAL_META: Record<AnimalSpecies, { label: string; emoji: string; cost: number; productLabel: string }> = {
  chicken: { label: 'Gà', emoji: '🐔', cost: 140, productLabel: 'Trứng Gà' },
  duck: { label: 'Vịt', emoji: '🦆', cost: 220, productLabel: 'Trứng Vịt' },
  cow: { label: 'Bò Sữa', emoji: '🐄', cost: 390, productLabel: 'Sữa Bò' },
  pig: { label: 'Heo Hồng', emoji: '🐷', cost: 600, productLabel: 'Thịt Heo' },
  sheep: { label: 'Cừu Bông', emoji: '🐑', cost: 480, productLabel: 'Len Cừu' },
  goat: { label: 'Dê Trắng', emoji: '🐐', cost: 520, productLabel: 'Sữa Dê' },
};

export const ITEM_EMOJI: Record<string, string> = {
  seed_strawberry: '🌱',
  seed_carrot: '🌱',
  seed_wheat: '🌱',
  seed_tomato: '🌱',
  seed_sunflower: '🌱',
  seed_tulip: '🌱',
  seed_pumpkin: '🌱',
  seed_radish: '🌱',
  seed_corn: '🌽',
  seed_soybean: '🫘',
  seed_sugarcane: '🎋',
  crop_strawberry: '🍓',
  crop_carrot: '🥕',
  crop_wheat: '🌾',
  crop_corn: '🌽',
  crop_soybean: '🫘',
  crop_sugarcane: '🎋',
  crop_tomato: '🍅',
  crop_sunflower: '🌻',
  crop_tulip: '🌷',
  crop_pumpkin: '🎃',
  crop_radish: '🥬',
  prod_egg: '🥚',
  prod_duck_egg: '🥚',
  prod_milk: '🥛',
  prod_pork: '🥩',
  prod_truffle: '🍄',
  prod_wool: '🧶',
  prod_goat_milk: '🥛',
  craft_strawberry_jam: '🫙',
  craft_bread: '🍞',
  craft_cake: '🍰',
  craft_bouquet: '💐',
  craft_sugar: '🍯',
  fertilizer_organic: '✨',
  food_biscuit: '🍪',
  food_milk: '🥛',
  food_gourmet: '🍲',
  acc_bow_pink: '🎀',
  acc_scarf_mint: '🧣',
  acc_crown_gold: '👑',
  deco_sofa_cloud: '🛋️',
  deco_table_wood: '🪑',
  deco_lamp_moon: '🌙',
  deco_bed_cozy: '🛏️',
  deco_wardrobe_wood: '🚪',
  deco_kitchen_mini: '🍳',
  deco_food_bowl: '🥣',
  deco_pet_ball: '⚽',
  deco_rug_heart: '💗',
  deco_plant_monstera: '🪴',
  deco_pet_bed: '🛏️',
  deco_bench_wood: '🪑',
  deco_lantern_garden: '🏮',
  deco_arch_flower: '🌸',
  deco_fountain: '⛲',
  deco_swing: '💕',
  deco_tent: '⛺',
  deco_flower_bed: '🌷',
  deco_fruit_tree: '🍊',
  feed_poultry: '🌽',
  feed_cattle: '🥕',
  ing_flour: '🌾',
  craft_cheese: '🧀',
  craft_butter: '🧈',
  craft_carrot_juice: '🧃',
  tool_fishing_rod: '🎣',
  tool_bath_sponge: '🫧',
};

export const COUPLE_AVATARS = [
  { key: 'bunny_peach', emoji: '🐰', label: 'Thỏ Đào' },
  { key: 'bear_honey', emoji: '🧸', label: 'Gấu Mật' },
  { key: 'cat_cream', emoji: '🐱', label: 'Mèo Kem' },
  { key: 'dog_mochi', emoji: '🐶', label: 'Cún Mochi' },
  { key: 'fox_amber', emoji: '🦊', label: 'Cáo Hổ' },
  { key: 'panda_bamboo', emoji: '🐼', label: 'Gấu Trúc' },
];

export const MOOD_META = {
  happy: { emoji: '😊', label: 'Vui vẻ' },
  love: { emoji: '🥰', label: 'Yêu thương' },
  sleepy: { emoji: '😴', label: 'Buồn ngủ' },
  miss_you: { emoji: '🥺', label: 'Nhớ người yêu' },
  hungry: { emoji: '😋', label: 'Đói bụng' },
  excited: { emoji: '🤩', label: 'Hào hứng' },
  calm: { emoji: '😌', label: 'Bình yên' },
  sad: { emoji: '😢', label: 'Hơi buồn' },
} as const;

export function getAvatarEmoji(key?: string): string {
  return COUPLE_AVATARS.find((a) => a.key === key)?.emoji ?? '🌸';
}
