import React from 'react';
import type { AnimalSpecies, PetSpecies } from '@/types/game';

const PET_PALETTES: Record<string, { main: string; light: string; accent: string }> = {
  cream: { main: '#f6dfc5', light: '#fff3e6', accent: '#c98e67' },
  peach: { main: '#f7c5be', light: '#ffe6e1', accent: '#c77c72' },
  cocoa: { main: '#b98b6c', light: '#e8ccb6', accent: '#7c5338' },
  mint: { main: '#c5e6d6', light: '#ebfaf2', accent: '#5fa382' },
  lavender: { main: '#dac8ec', light: '#f4ecfb', accent: '#8e6ab5' },
  midnight: { main: '#5d556b', light: '#998fae', accent: '#363042' },
};

export const PET_SPECIES_META: Record<PetSpecies, { label: string; emoji: string }> = {
  dog: { label: 'Cún Bông', emoji: '🐶' },
  cat: { label: 'Mèo Mơ', emoji: '🐱' },
  bunny: { label: 'Thỏ Kem', emoji: '🐰' },
  panda: { label: 'Gấu Trúc', emoji: '🐼' },
  fox: { label: 'Cáo Nhỏ', emoji: '🦊' },
  shiba: { label: 'Shiba Vàng', emoji: '🐕' },
};

export const PET_COLOR_OPTIONS = [
  { key: 'cream', label: 'Kem Sữa', swatch: '#f6dfc5' },
  { key: 'peach', label: 'Đào Hồng', swatch: '#f7c5be' },
  { key: 'cocoa', label: 'Ca Cao', swatch: '#b98b6c' },
  { key: 'mint', label: 'Bạc Hà', swatch: '#c5e6d6' },
  { key: 'lavender', label: 'Oải Hương', swatch: '#dac8ec' },
];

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
  ({ species, colorVariant = 'cream', accessory = null, sleeping = false, happy = true, action = 'idle', size = 148, className = '' }) => {
    const pal = PET_PALETTES[colorVariant] ?? PET_PALETTES.cream!;
    const isPanda = species === 'panda';
    const bodyColor = isPanda ? '#fbfaf8' : pal.main;
    const earColor = isPanda ? '#3c3640' : pal.accent;
    const cheekColor = '#f798aa';
    const actionClass =
      action === 'feed'
        ? 'anim-chew'
        : action === 'play'
          ? 'anim-play-hop'
          : action === 'bathe'
            ? 'anim-bath-wiggle'
            : action === 'pet'
              ? 'anim-bath-wiggle'
              : sleeping || action === 'sleep'
                ? ''
                : 'anim-breathe';

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 160 160"
        className={`select-none ${actionClass} ${className}`}
        aria-label={PET_SPECIES_META[species]?.label ?? species}
      >
        {/* Ground shadow */}
        <ellipse cx="80" cy="142" rx="44" ry="10" fill="rgba(120,74,92,0.12)" />

        {/* Ears per species */}
        {species === 'bunny' && (
          <>
            <ellipse cx="56" cy="36" rx="13" ry="30" transform="rotate(-8 56 36)" fill={bodyColor} stroke={earColor} strokeWidth="2.5" />
            <ellipse cx="56" cy="38" rx="6.5" ry="20" transform="rotate(-8 56 38)" fill="#f9bfd0" />
            <ellipse cx="104" cy="36" rx="13" ry="30" transform="rotate(8 104 36)" fill={bodyColor} stroke={earColor} strokeWidth="2.5" />
            <ellipse cx="104" cy="38" rx="6.5" ry="20" transform="rotate(8 104 38)" fill="#f9bfd0" />
          </>
        )}
        {(species === 'cat' || species === 'fox' || species === 'shiba') && (
          <>
            <path d="M36 74 L44 26 L74 52 Z" fill={bodyColor} stroke={earColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M44 64 L48 38 L66 53 Z" fill="#f8bccd" />
            <path d="M124 74 L116 26 L86 52 Z" fill={bodyColor} stroke={earColor} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M116 64 L112 38 L94 53 Z" fill="#f8bccd" />
          </>
        )}
        {species === 'dog' && (
          <>
            <ellipse cx="38" cy="78" rx="15" ry="28" transform="rotate(18 38 78)" fill={earColor} />
            <ellipse cx="122" cy="78" rx="15" ry="28" transform="rotate(-18 122 78)" fill={earColor} />
          </>
        )}
        {species === 'panda' && (
          <>
            <circle cx="44" cy="44" r="17" fill="#3c3640" />
            <circle cx="116" cy="44" r="17" fill="#3c3640" />
          </>
        )}

        {/* Body */}
        <ellipse cx="80" cy="116" rx="34" ry="26" fill={bodyColor} stroke={earColor} strokeWidth="2.5" />
        <ellipse cx="80" cy="118" rx="21" ry="16" fill={pal.light} />

        {/* Head */}
        <ellipse cx="80" cy="78" rx="46" ry="39" fill={bodyColor} stroke={earColor} strokeWidth="2.5" />

        {/* Fox/Shiba light muzzle */}
        {(species === 'fox' || species === 'shiba') && (
          <path d="M44 82 Q80 118 116 82 Q100 114 80 115 Q60 114 44 82 Z" fill="#fffaf3" />
        )}

        {/* Panda eye patches */}
        {isPanda && (
          <>
            <ellipse cx="61" cy="74" rx="13" ry="11" transform="rotate(-16 61 74)" fill="#3c3640" />
            <ellipse cx="99" cy="74" rx="13" ry="11" transform="rotate(16 99 74)" fill="#3c3640" />
          </>
        )}

        {/* Eyes */}
        {sleeping || action === 'sleep' ? (
          <>
            <path d="M54 75 Q62 81 70 75" fill="none" stroke={isPanda ? '#fff' : '#4a323e'} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M90 75 Q98 81 106 75" fill="none" stroke={isPanda ? '#fff' : '#4a323e'} strokeWidth="3.2" strokeLinecap="round" />
            <text x="114" y="42" fill="#8b7ab8" fontSize="14" fontWeight="800">z</text>
            <text x="125" y="31" fill="#8b7ab8" fontSize="11" fontWeight="800">z</text>
          </>
        ) : action === 'pet' || action === 'bathe' || action === 'play' ? (
          <>
            <path d="M54 76 Q62 68 70 76" fill="none" stroke={isPanda ? '#fff' : '#4a323e'} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M90 76 Q98 68 106 76" fill="none" stroke={isPanda ? '#fff' : '#4a323e'} strokeWidth="3.2" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="62" cy="74" r="6" fill={isPanda ? '#fff' : '#3d2833'} />
            <circle cx="64" cy="72" r="2.2" fill={isPanda ? '#2b242c' : '#fff'} />
            <circle cx="98" cy="74" r="6" fill={isPanda ? '#fff' : '#3d2833'} />
            <circle cx="100" cy="72" r="2.2" fill={isPanda ? '#2b242c' : '#fff'} />
          </>
        )}

        {/* Rosy cheeks */}
        <ellipse cx="47" cy="85" rx={action === 'pet' || action === 'bathe' ? 10 : 8} ry={action === 'pet' || action === 'bathe' ? 6 : 5} fill={cheekColor} opacity={action === 'pet' || action === 'bathe' ? '0.72' : '0.48'} />
        <ellipse cx="113" cy="85" rx={action === 'pet' || action === 'bathe' ? 10 : 8} ry={action === 'pet' || action === 'bathe' ? 6 : 5} fill={cheekColor} opacity={action === 'pet' || action === 'bathe' ? '0.72' : '0.48'} />

        {/* Nose & Mouth */}
        <ellipse cx="80" cy="83" rx="5.5" ry="4" fill="#4a323e" />
        {action === 'feed' ? (
          <ellipse cx="80" cy="94" rx="7" ry="6" fill="#f07d94" stroke="#4a323e" strokeWidth="2.2" />
        ) : happy || action === 'play' || action === 'bathe' || action === 'pet' ? (
          <path d="M71 91 Q80 98 89 91" fill="none" stroke="#4a323e" strokeWidth="2.8" strokeLinecap="round" />
        ) : (
          <path d="M73 94 Q80 90 87 94" fill="none" stroke="#4a323e" strokeWidth="2.6" strokeLinecap="round" />
        )}

        {/* Paws */}
        <ellipse cx="58" cy="136" rx="11" ry="8" fill={isPanda ? '#3c3640' : bodyColor} stroke={earColor} strokeWidth="2" />
        <ellipse cx="102" cy="136" rx="11" ry="8" fill={isPanda ? '#3c3640' : bodyColor} stroke={earColor} strokeWidth="2" />

        {/* Unlocked Accessories */}
        {accessory === 'acc_bow_pink' && (
          <g transform="translate(80 42)">
            <ellipse cx="-11" cy="0" rx="11" ry="7" transform="rotate(-14 -11 0)" fill="#f27a9a" stroke="#c84f71" strokeWidth="1.6" />
            <ellipse cx="11" cy="0" rx="11" ry="7" transform="rotate(14 11 0)" fill="#f27a9a" stroke="#c84f71" strokeWidth="1.6" />
            <circle cx="0" cy="0" r="5" fill="#ffd2df" stroke="#c84f71" strokeWidth="1.5" />
          </g>
        )}
        {accessory === 'acc_scarf_mint' && (
          <g transform="translate(80 107)">
            <rect x="-28" y="-6" width="56" height="12" rx="6" fill="#77c7a0" stroke="#478d6c" strokeWidth="1.6" />
            <rect x="8" y="3" width="12" height="19" rx="5" fill="#77c7a0" stroke="#478d6c" strokeWidth="1.6" />
          </g>
        )}
        {accessory === 'acc_crown_gold' && (
          <g transform="translate(80 34)">
            <path d="M-18 8 L-15 -10 L-5 -1 L0 -14 L5 -1 L15 -10 L18 8 Z" fill="#f6c74a" stroke="#c28e1e" strokeWidth="2" strokeLinejoin="round" />
            <circle cx="0" cy="1" r="2.8" fill="#f06f90" />
          </g>
        )}
      </svg>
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
