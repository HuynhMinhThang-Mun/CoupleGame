import React, { useEffect, useState } from 'react';
import type { AnimalSpecies, PetSpecies } from '@/types/game';
import {
  getPetColorVariant,
  getPetPersonality,
  PET_ACCESSORIES,
  PET_COLOR_VARIANTS,
  PET_PERSONALITIES,
  PET_SHEET_FRAME_MAP,
} from '@/game/pets/petPersonality';

export const PET_SPECIES_META: Record<PetSpecies, { label: string; emoji: string; trait?: string }> = {
  dog: { label: PET_PERSONALITIES.dog.labelVi, emoji: PET_PERSONALITIES.dog.emoji, trait: PET_PERSONALITIES.dog.traitVi },
  cat: { label: PET_PERSONALITIES.cat.labelVi, emoji: PET_PERSONALITIES.cat.emoji, trait: PET_PERSONALITIES.cat.traitVi },
  bunny: { label: PET_PERSONALITIES.bunny.labelVi, emoji: PET_PERSONALITIES.bunny.emoji, trait: PET_PERSONALITIES.bunny.traitVi },
  panda: { label: PET_PERSONALITIES.panda.labelVi, emoji: PET_PERSONALITIES.panda.emoji, trait: PET_PERSONALITIES.panda.traitVi },
  fox: { label: PET_PERSONALITIES.fox.labelVi, emoji: PET_PERSONALITIES.fox.emoji, trait: PET_PERSONALITIES.fox.traitVi },
  shiba: { label: PET_PERSONALITIES.shiba.labelVi, emoji: PET_PERSONALITIES.shiba.emoji, trait: PET_PERSONALITIES.shiba.traitVi },
};

export const PET_COLOR_OPTIONS = Object.values(PET_COLOR_VARIANTS).map((v) => ({
  key: v.key,
  label: v.label,
  swatch: v.swatch,
}));

/**
 * Unified 2.5D Pet Sprite Avatar — renders the EXACT SAME hand-painted 4x2 (8-frame)
 * animated sprite sheets used inside Phaser YardScene & HouseScene!
 * Guarantees 100% visual consistency across Garden, House, Pets Studio, Adoption & Style modals.
 */
export const PetAvatar: React.FC<{
  species: PetSpecies;
  colorVariant?: string;
  accessory?: string | null;
  sleeping?: boolean;
  happy?: boolean;
  action?: 'idle' | 'pet' | 'feed' | 'bathe' | 'play' | 'sleep';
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
    const profile = getPetPersonality(species);
    const colorDef = getPetColorVariant(colorVariant);
    const effectiveAction = sleeping || action === 'sleep' ? 'sleep' : action === 'idle' && !happy ? 'sad' : action;
    const clip = PET_SHEET_FRAME_MAP[effectiveAction] ?? PET_SHEET_FRAME_MAP.idle!;
    const [frameIdx, setFrameIdx] = useState(0);

    useEffect(() => {
      setFrameIdx(0);
      if (clip.frames.length <= 1) return;
      const intervalMs = Math.max(120, Math.round(1000 / clip.fps));
      const timer = window.setInterval(() => {
        setFrameIdx((prev) => (prev + 1) % clip.frames.length);
      }, intervalMs);
      return () => window.clearInterval(timer);
    }, [effectiveAction, species, clip.frames.length, clip.fps]);

    const sheetFrame = clip.frames[frameIdx % clip.frames.length] ?? 0;
    const col = sheetFrame % 4;
    const row = Math.floor(sheetFrame / 4);
    const bgPosX = `${(col / 3) * 100}%`;
    const bgPosY = `${row * 100}%`;

    const actionClass =
      effectiveAction === 'feed'
        ? 'anim-chew'
        : effectiveAction === 'play'
          ? 'anim-play-hop'
          : effectiveAction === 'bathe' || effectiveAction === 'pet'
            ? 'anim-bath-wiggle'
            : effectiveAction === 'sleep'
              ? ''
              : 'anim-breathe';

    const accDef = accessory ? PET_ACCESSORIES[accessory] : null;
    const accAnchor = accDef ? profile.anchors[accDef.anchor] : null;
    const isSleepPose = effectiveAction === 'sleep';
    const isLiePose = effectiveAction === 'pet' && sheetFrame === 7;
    const accOffsetY = isSleepPose ? 22 : isLiePose ? 16 : 0;

    return (
      <div
        role="img"
        data-pet-avatar={species}
        data-color-variant={colorDef.key}
        data-accessory={accessory ?? ''}
        data-action={effectiveAction}
        aria-label={`${profile.labelVi}${accDef ? ` đeo ${accDef.labelVi}` : ''}`}
        className={`relative inline-block select-none shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        {/* Grounded 2.5D contact shadow */}
        <span
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2 rounded-full pointer-events-none"
          style={{
            bottom: Math.round(size * 0.045),
            width: Math.round(size * 0.62 * profile.shadowScale),
            height: Math.round(size * 0.14),
            background: 'radial-gradient(ellipse at center, rgba(72,46,32,0.28) 0%, rgba(72,46,32,0.06) 65%, transparent 100%)',
          }}
        />

        {/* Animated hand-painted 2.5D sprite frame */}
        <div
          className={`absolute inset-0 ${actionClass}`}
          style={{
            backgroundImage: `url('${profile.sheetUrl}')`,
            backgroundSize: '400% 200%',
            backgroundPosition: `${bgPosX} ${bgPosY}`,
            backgroundRepeat: 'no-repeat',
            filter: effectiveAction === 'sad' ? `${colorDef.cssFilter === 'none' ? '' : `${colorDef.cssFilter} `}saturate(0.55) brightness(0.92)`.trim() : colorDef.cssFilter,
            imageRendering: 'auto',
          }}
        />

        {/* Tailored cross-platform accessory overlay aligned to unified species anchor */}
        {accDef && accAnchor && (
          <svg
            aria-hidden="true"
            viewBox="0 0 48 32"
            className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 drop-shadow-sm"
            style={{
              left: `${accAnchor.x * 100}%`,
              top: `calc(${accAnchor.y * 100}% + ${accOffsetY}%)`,
              width: Math.max(24, Math.round(size * 0.28)),
              height: Math.max(16, Math.round(size * 0.19)),
            }}
          >
            {accDef.id === 'acc_bow_pink' && (
              <g transform="translate(24 16)">
                <ellipse cx="-10" cy="0" rx="10" ry="6.5" transform="rotate(-12 -10 0)" fill="#f27a9a" stroke="#9c3e59" strokeWidth="1.8" />
                <ellipse cx="10" cy="0" rx="10" ry="6.5" transform="rotate(12 10 0)" fill="#f27a9a" stroke="#9c3e59" strokeWidth="1.8" />
                <circle cx="0" cy="0" r="4.8" fill="#ffd2df" stroke="#9c3e59" strokeWidth="1.6" />
              </g>
            )}
            {accDef.id === 'acc_scarf_mint' && (
              <g transform="translate(24 10)">
                <rect x="-18" y="-5" width="36" height="10" rx="5" fill="#6fc49b" stroke="#3b7a5d" strokeWidth="1.8" />
                <rect x="4" y="3" width="9" height="16" rx="4" fill="#6fc49b" stroke="#3b7a5d" strokeWidth="1.8" />
              </g>
            )}
            {accDef.id === 'acc_crown_gold' && (
              <g transform="translate(24 18)">
                <path d="M-15 8 L-12 -8 L-4 -1 L0 -13 L4 -1 L12 -8 L15 8 Z" fill="#f6c74a" stroke="#9e6f12" strokeWidth="1.8" strokeLinejoin="round" />
                <circle cx="0" cy="1" r="2.6" fill="#f06f90" />
              </g>
            )}
          </svg>
        )}

        {/* Sleep Zzz bubble */}
        {isSleepPose && (
          <span
            aria-hidden="true"
            className="absolute font-extrabold text-[#7e6cb8] pointer-events-none animate-pulse"
            style={{
              right: Math.round(size * 0.06),
              top: Math.round(size * 0.08),
              fontSize: Math.max(13, Math.round(size * 0.12)),
            }}
          >
            Zzz
          </span>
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
