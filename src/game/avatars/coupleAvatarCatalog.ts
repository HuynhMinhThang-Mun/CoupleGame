import type { CoupleEmoteType } from '../core/types';

export interface AvatarPalette {
  skin: number;
  outfit: number;
  outfitTrim: number;
  earOuter: number;
  earInner: number;
  cheek: number;
  accent: number;
  earShape: 'bunny' | 'bear' | 'cat' | 'dog' | 'fox' | 'panda';
  labelBg: string;
}

export const AVATAR_PALETTES: Record<string, AvatarPalette> = {
  bunny_peach: {
    skin: 0xfff3ea,
    outfit: 0xf4a5b8,
    outfitTrim: 0xfff7f9,
    earOuter: 0xfad3de,
    earInner: 0xf49ab0,
    cheek: 0xf599b2,
    accent: 0xe55e82,
    earShape: 'bunny',
    labelBg: 'rgba(255,244,248,0.95)',
  },
  bear_honey: {
    skin: 0xfdebd8,
    outfit: 0xd9a16c,
    outfitTrim: 0xfff3dc,
    earOuter: 0xc98b55,
    earInner: 0xf3cca8,
    cheek: 0xf09b8c,
    accent: 0xb8732a,
    earShape: 'bear',
    labelBg: 'rgba(255,247,234,0.95)',
  },
  cat_cream: {
    skin: 0xfff6ec,
    outfit: 0xaed9be,
    outfitTrim: 0xf4fbf6,
    earOuter: 0xe8cfb0,
    earInner: 0xf4b6c2,
    cheek: 0xf4a6b8,
    accent: 0x3e8c5c,
    earShape: 'cat',
    labelBg: 'rgba(239,250,242,0.95)',
  },
  dog_mochi: {
    skin: 0xfff1e3,
    outfit: 0x9ecae8,
    outfitTrim: 0xf2f8fd,
    earOuter: 0xd9ad82,
    earInner: 0xf0c9a8,
    cheek: 0xf2a0a8,
    accent: 0x2f76a3,
    earShape: 'dog',
    labelBg: 'rgba(238,247,253,0.95)',
  },
  fox_amber: {
    skin: 0xfff0e2,
    outfit: 0xf0a675,
    outfitTrim: 0xfff4eb,
    earOuter: 0xe08046,
    earInner: 0xfff0d8,
    cheek: 0xf29690,
    accent: 0xc4562a,
    earShape: 'fox',
    labelBg: 'rgba(255,244,236,0.95)',
  },
  panda_bamboo: {
    skin: 0xfaf7f2,
    outfit: 0x96c9a5,
    outfitTrim: 0xf1f9f3,
    earOuter: 0x453b40,
    earInner: 0x73666c,
    cheek: 0xf2a6b6,
    accent: 0x3b7a52,
    earShape: 'panda',
    labelBg: 'rgba(241,249,243,0.95)',
  },
};

export const COUPLE_EMOTE_META: Record<CoupleEmoteType, { emoji: string; label: string; color: number }> = {
  wave: { emoji: '👋', label: 'Vẫy tay', color: 0xffe08a },
  heart: { emoji: '💖', label: 'Thả tim', color: 0xff8cb0 },
  hug: { emoji: '🤗', label: 'Ôm nhau', color: 0xffb3c8 },
  kiss: { emoji: '😘', label: 'Hôn gió', color: 0xf77ca4 },
  blossom: { emoji: '🌸', label: 'Tung hoa', color: 0xffc6d9 },
  cheer: { emoji: '🎉', label: 'Cổ vũ', color: 0xffcf70 },
};

export function getAvatarPalette(avatarKey?: string | null): AvatarPalette {
  if (avatarKey && AVATAR_PALETTES[avatarKey]) return AVATAR_PALETTES[avatarKey]!;
  return AVATAR_PALETTES.bunny_peach!;
}
