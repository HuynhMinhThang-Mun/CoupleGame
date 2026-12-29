/**
 * Pure TypeScript catalogs for Together Garden v0.3.0:
 *   - Fishing mini-game (8 species, weighted rarity roller)
 *   - Hay Day-style production factories (Feed Mill, Bakery, Dairy, Jam Workshop)
 *   - Expanded Garden Furniture & Decor Shop + non-overlapping garden slots
 */

import { parseServerUtcMs } from '@/lib/serverTime';

export type FishRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface FishSpeciesDef {
  id: string;
  nameVi: string;
  rarity: FishRarity;
  rarityLabelVi: string;
  emoji: string;
  spriteKey: 'fish_common' | 'fish_koi' | 'fish_rare' | 'fish_legend';
  sellPrice: number;
  xpReward: number;
  minCm: number;
  maxCm: number;
  weight: number; // probability weight
  descriptionVi: string;
}

export const FISH_CATALOG: FishSpeciesDef[] = [
  {
    id: 'fish_ro_hong',
    nameVi: 'Cá Rô Hồng',
    rarity: 'common',
    rarityLabelVi: 'Thường',
    emoji: '🐟',
    spriteKey: 'fish_common',
    sellPrice: 16,
    xpReward: 10,
    minCm: 12,
    maxCm: 24,
    weight: 30,
    descriptionVi: 'Chú cá hồng nhỏ nhắn thích bơi gần bụi sen.',
  },
  {
    id: 'fish_chep_vang',
    nameVi: 'Cá Chép Vàng',
    rarity: 'common',
    rarityLabelVi: 'Thường',
    emoji: '🐠',
    spriteKey: 'fish_common',
    sellPrice: 20,
    xpReward: 12,
    minCm: 18,
    maxCm: 36,
    weight: 26,
    descriptionVi: 'Ánh vảy vàng dịu lấp lánh dưới nắng sớm.',
  },
  {
    id: 'fish_me_xanh',
    nameVi: 'Cá Mè Xanh',
    rarity: 'common',
    rarityLabelVi: 'Thường',
    emoji: '🐟',
    spriteKey: 'fish_rare',
    sellPrice: 18,
    xpReward: 11,
    minCm: 16,
    maxCm: 30,
    weight: 20,
    descriptionVi: 'Dễ câu và rất được các bé mèo yêu thích.',
  },
  {
    id: 'fish_koi_do',
    nameVi: 'Cá Koi Trắng Đỏ',
    rarity: 'uncommon',
    rarityLabelVi: 'Hiếm',
    emoji: '🎏',
    spriteKey: 'fish_koi',
    sellPrice: 38,
    xpReward: 22,
    minCm: 26,
    maxCm: 52,
    weight: 12,
    descriptionVi: 'Biểu tượng may mắn và bình yên cho khu vườn.',
  },
  {
    id: 'fish_tom_hum',
    nameVi: 'Tôm Hùm Mini',
    rarity: 'uncommon',
    rarityLabelVi: 'Hiếm',
    emoji: '🦞',
    spriteKey: 'fish_koi',
    sellPrice: 44,
    xpReward: 25,
    minCm: 14,
    maxCm: 26,
    weight: 7,
    descriptionVi: 'Ẩn mình dưới tảng đá rêu cạnh bờ hồ.',
  },
  {
    id: 'fish_betta_pastel',
    nameVi: 'Cá Betta Pastel',
    rarity: 'rare',
    rarityLabelVi: 'Cực hiếm',
    emoji: '🐡',
    spriteKey: 'fish_rare',
    sellPrice: 72,
    xpReward: 38,
    minCm: 8,
    maxCm: 16,
    weight: 3.5,
    descriptionVi: 'Đuôi lụa xanh hồng mềm mại như cánh bướm.',
  },
  {
    id: 'fish_koi_hoa',
    nameVi: 'Cá Koi Hoa Sen',
    rarity: 'rare',
    rarityLabelVi: 'Cực hiếm',
    emoji: '🌺',
    spriteKey: 'fish_koi',
    sellPrice: 90,
    xpReward: 45,
    minCm: 34,
    maxCm: 62,
    weight: 2,
    descriptionVi: 'Chỉ nổi lên khi mặt hồ có cánh hoa anh đào rơi.',
  },
  {
    id: 'fish_rong_sakura',
    nameVi: 'Cá Rồng Anh Đào',
    rarity: 'legendary',
    rarityLabelVi: 'Huyền thoại',
    emoji: '🐉',
    spriteKey: 'fish_legend',
    sellPrice: 165,
    xpReward: 90,
    minCm: 48,
    maxCm: 88,
    weight: 0.8,
    descriptionVi: 'Báu vật lấp lánh ánh vàng hồng của hồ đôi ta!',
  },
];

export interface RolledCatch {
  fish: FishSpeciesDef;
  sizeCm: number;
  rewardCoins: number;
  rewardXp: number;
}

export function rollRandomFish(rng: () => number = Math.random): RolledCatch {
  const totalWeight = FISH_CATALOG.reduce((sum, f) => sum + f.weight, 0);
  let pick = rng() * totalWeight;
  let chosen = FISH_CATALOG[0]!;
  for (const fish of FISH_CATALOG) {
    pick -= fish.weight;
    if (pick <= 0) {
      chosen = fish;
      break;
    }
  }
  const sizeRatio = rng();
  const sizeCm = Math.round((chosen.minCm + (chosen.maxCm - chosen.minCm) * sizeRatio) * 10) / 10;
  const bonus = sizeRatio > 0.8 ? 1.25 : 1.0;
  return {
    fish: chosen,
    sizeCm,
    rewardCoins: Math.round(chosen.sellPrice * bonus),
    rewardXp: Math.round(chosen.xpReward * bonus),
  };
}

// ------------------------------------------------------------
// HAY DAY-STYLE PRODUCTION FACTORIES
// ------------------------------------------------------------
export type FactoryId = 'feed_mill' | 'bakery' | 'dairy' | 'jam';

export interface FactoryRecipeDef {
  id: string;
  nameVi: string;
  emoji: string;
  outputItemId: string;
  outputQty: number;
  durationSec: number;
  coinBonus: number;
  xpReward: number;
  ingredients: { itemId: string; labelVi: string; qty: number }[];
}

export interface FactoryDef {
  id: FactoryId;
  nameVi: string;
  emoji: string;
  texture: string;
  buildCost: number;
  descriptionVi: string;
  x: number;
  y: number;
  scale: number;
  hasWindmillSails?: boolean;
  recipes: FactoryRecipeDef[];
}

export interface FactoryJobState {
  id: string;
  recipeId: string;
  outputItemId: string;
  outputQty: number;
  coinBonus: number;
  xpReward: number;
  startedAt: string;
  readyAt: string;
}

export interface FactoryRuntimeState {
  id: FactoryId;
  isBuilt: boolean;
  level: number;
  slotCount: number;
  activeRecipeId: string | null;
  startedAt: string | null;
  readyAt: string | null;
  totalProduced: number;
  jobs: FactoryJobState[];
}

export const FACTORY_CATALOG: FactoryDef[] = [
  {
    id: 'feed_mill',
    nameVi: 'Máy Xay Cám',
    emoji: '🌾',
    texture: 'factory_feed_mill',
    buildCost: 0, // Starter factory built immediately!
    descriptionVi: 'Cối xay gió nghiền lúa mì/ngô/đậu thành cám gia súc & bột mì.',
    x: 1216,
    y: 736,
    scale: 0.94,
    hasWindmillSails: true,
    recipes: [
      {
        id: 'mill_chicken_feed',
        nameVi: 'Cám Gà Hạt Vàng',
        emoji: '🌽',
        outputItemId: 'feed_poultry',
        outputQty: 2,
        durationSec: 1200, // 20 phút
        coinBonus: 10,
        xpReward: 20,
        ingredients: [
          { itemId: 'crop_wheat', labelVi: 'Lúa Mì', qty: 6 },
          { itemId: 'crop_corn', labelVi: 'Ngô Vàng', qty: 5 },
        ],
      },
      {
        id: 'mill_corn_feed',
        nameVi: 'Cám Gia Cầm Dinh Dưỡng',
        emoji: '🥗',
        outputItemId: 'feed_poultry',
        outputQty: 3,
        durationSec: 2400, // 40 phút
        coinBonus: 16,
        xpReward: 32,
        ingredients: [
          { itemId: 'crop_corn', labelVi: 'Ngô Vàng', qty: 6 },
          { itemId: 'crop_soybean', labelVi: 'Đậu Nành', qty: 6 },
          { itemId: 'crop_carrot', labelVi: 'Cà Rốt', qty: 5 },
        ],
      },
      {
        id: 'mill_cow_feed',
        nameVi: 'Cám Bò Sữa Thảo Mộc',
        emoji: '🥕',
        outputItemId: 'feed_cattle',
        outputQty: 2,
        durationSec: 3000, // 50 phút
        coinBonus: 18,
        xpReward: 36,
        ingredients: [
          { itemId: 'crop_wheat', labelVi: 'Lúa Mì', qty: 6 },
          { itemId: 'crop_carrot', labelVi: 'Cà Rốt', qty: 6 },
          { itemId: 'crop_soybean', labelVi: 'Đậu Nành', qty: 5 },
        ],
      },
      {
        id: 'mill_pig_premium_feed',
        nameVi: 'Cám Béo Đồng Quê',
        emoji: '🌾',
        outputItemId: 'feed_cattle',
        outputQty: 3,
        durationSec: 5400, // 1 giờ 30 phút
        coinBonus: 24,
        xpReward: 48,
        ingredients: [
          { itemId: 'crop_corn', labelVi: 'Ngô Vàng', qty: 7 },
          { itemId: 'crop_radish', labelVi: 'Củ Cải', qty: 6 },
          { itemId: 'crop_soybean', labelVi: 'Đậu Nành', qty: 6 },
        ],
      },
      {
        id: 'mill_flour',
        nameVi: 'Bột Mì Mịn',
        emoji: '🌾',
        outputItemId: 'ing_flour',
        outputQty: 2,
        durationSec: 1500, // 25 phút
        coinBonus: 10,
        xpReward: 22,
        ingredients: [{ itemId: 'crop_wheat', labelVi: 'Lúa Mì', qty: 8 }],
      },
    ],
  },
  {
    id: 'bakery',
    nameVi: 'Lò Bánh Mì',
    emoji: '🥐',
    texture: 'factory_bakery',
    buildCost: 1000,
    descriptionVi: 'Nướng bánh mì thơm, bánh quy thú cưng & bánh kem dâu.',
    x: 1440,
    y: 736,
    scale: 0.92,
    recipes: [
      {
        id: 'bake_bread',
        nameVi: 'Bánh Mì Nóng',
        emoji: '🍞',
        outputItemId: 'craft_bread',
        outputQty: 1,
        durationSec: 2100, // 35 phút
        coinBonus: 26,
        xpReward: 34,
        ingredients: [
          { itemId: 'crop_wheat', labelVi: 'Lúa Mì', qty: 8 },
          { itemId: 'prod_egg', labelVi: 'Trứng Gà', qty: 3 },
        ],
      },
      {
        id: 'bake_biscuit',
        nameVi: 'Bánh Quy Bé Cưng',
        emoji: '🍪',
        outputItemId: 'food_biscuit',
        outputQty: 2,
        durationSec: 1800, // 30 phút
        coinBonus: 22,
        xpReward: 30,
        ingredients: [
          { itemId: 'crop_wheat', labelVi: 'Lúa Mì', qty: 6 },
          { itemId: 'prod_egg', labelVi: 'Trứng Gà', qty: 3 },
          { itemId: 'crop_corn', labelVi: 'Ngô Vàng', qty: 4 },
        ],
      },
      {
        id: 'bake_cake',
        nameVi: 'Bánh Kem Dâu',
        emoji: '🍰',
        outputItemId: 'craft_cake',
        outputQty: 1,
        durationSec: 7200, // 2 giờ
        coinBonus: 55,
        xpReward: 68,
        ingredients: [
          { itemId: 'crop_strawberry', labelVi: 'Dâu Tây', qty: 8 },
          { itemId: 'prod_milk', labelVi: 'Sữa Bò', qty: 5 },
          { itemId: 'prod_egg', labelVi: 'Trứng Gà', qty: 4 },
        ],
      },
    ],
  },
  {
    id: 'dairy',
    nameVi: 'Xưởng Sữa',
    emoji: '🧀',
    texture: 'factory_dairy',
    buildCost: 1500,
    descriptionVi: 'Chế biến sữa tươi thành bơ vàng, phô mai & sữa ấm.',
    x: 1632,
    y: 736,
    scale: 0.92,
    recipes: [
      {
        id: 'dairy_warm_milk',
        nameVi: 'Sữa Ấm Bé Cưng',
        emoji: '🥛',
        outputItemId: 'food_milk',
        outputQty: 2,
        durationSec: 1500, // 25 phút
        coinBonus: 24,
        xpReward: 30,
        ingredients: [{ itemId: 'prod_milk', labelVi: 'Sữa Bò', qty: 6 }],
      },
      {
        id: 'dairy_cheese',
        nameVi: 'Phô Mai Vàng',
        emoji: '🧀',
        outputItemId: 'craft_cheese',
        outputQty: 1,
        durationSec: 6300, // 1 giờ 45 phút
        coinBonus: 48,
        xpReward: 56,
        ingredients: [{ itemId: 'prod_milk', labelVi: 'Sữa Bò', qty: 8 }],
      },
      {
        id: 'dairy_butter',
        nameVi: 'Bơ Thơm',
        emoji: '🧈',
        outputItemId: 'craft_butter',
        outputQty: 1,
        durationSec: 2700, // 45 phút
        coinBonus: 34,
        xpReward: 38,
        ingredients: [{ itemId: 'prod_milk', labelVi: 'Sữa Bò', qty: 6 }],
      },
    ],
  },
  {
    id: 'jam',
    nameVi: 'Xưởng Mứt & Ép',
    emoji: '🍓',
    texture: 'factory_jam',
    buildCost: 2000,
    descriptionVi: 'Nấu mứt dâu ngọt lịm, đường mía, nước ép & súp đặc biệt.',
    x: 1824,
    y: 736,
    scale: 0.92,
    recipes: [
      {
        id: 'jam_sugar',
        nameVi: 'Đường Mía',
        emoji: '🍯',
        outputItemId: 'craft_sugar',
        outputQty: 1,
        durationSec: 2400, // 40 phút
        coinBonus: 30,
        xpReward: 34,
        ingredients: [{ itemId: 'crop_sugarcane', labelVi: 'Mía Ngọt', qty: 8 }],
      },
      {
        id: 'jam_strawberry',
        nameVi: 'Mứt Dâu Tây',
        emoji: '🫙',
        outputItemId: 'craft_strawberry_jam',
        outputQty: 1,
        durationSec: 9000, // 2 giờ 30 phút
        coinBonus: 60,
        xpReward: 72,
        ingredients: [
          { itemId: 'crop_strawberry', labelVi: 'Dâu Tây', qty: 10 },
          { itemId: 'craft_sugar', labelVi: 'Đường Mía', qty: 2 },
        ],
      },
      {
        id: 'jam_carrot_juice',
        nameVi: 'Nước Ép Cà Rốt',
        emoji: '🧃',
        outputItemId: 'craft_carrot_juice',
        outputQty: 1,
        durationSec: 1800, // 30 phút
        coinBonus: 28,
        xpReward: 32,
        ingredients: [{ itemId: 'crop_carrot', labelVi: 'Cà Rốt', qty: 8 }],
      },
      {
        id: 'jam_gourmet',
        nameVi: 'Súp Đặc Biệt',
        emoji: '🍲',
        outputItemId: 'food_gourmet',
        outputQty: 1,
        durationSec: 7200, // 2 giờ
        coinBonus: 56,
        xpReward: 65,
        ingredients: [
          { itemId: 'crop_carrot', labelVi: 'Cà Rốt', qty: 6 },
          { itemId: 'prod_egg', labelVi: 'Trứng Gà', qty: 5 },
          { itemId: 'prod_pork', labelVi: 'Thịt Heo', qty: 3 },
        ],
      },
    ],
  },
];

export function createDefaultFactoriesState(): FactoryRuntimeState[] {
  return FACTORY_CATALOG.map((f) => ({
    id: f.id,
    isBuilt: f.buildCost === 0,
    level: 1,
    slotCount: 2,
    activeRecipeId: null,
    startedAt: null,
    readyAt: null,
    totalProduced: 0,
    jobs: [],
  }));
}

export function buildFactoryRuntimeStates(
  rows: { factory_id: FactoryId; is_built: boolean; level: number; slot_count: number; total_produced: number }[],
  jobs: { id: string; factory_id: FactoryId; recipe_id: string; output_item_id: string; output_qty: number; coin_bonus: number; xp_reward: number; started_at: string; ready_at: string; status: string }[]
): FactoryRuntimeState[] {
  return FACTORY_CATALOG.map((def) => {
    const row = rows.find((r) => r.factory_id === def.id);
    const fJobs = jobs
      .filter((j) => j.factory_id === def.id && j.status === 'queued')
      .sort((a, b) => parseServerUtcMs(a.ready_at) - parseServerUtcMs(b.ready_at))
      .map((j) => ({
        id: j.id,
        recipeId: j.recipe_id,
        outputItemId: j.output_item_id,
        outputQty: j.output_qty,
        coinBonus: j.coin_bonus,
        xpReward: j.xp_reward,
        startedAt: j.started_at,
        readyAt: j.ready_at,
      }));
    const head = fJobs[0] ?? null;
    return {
      id: def.id,
      isBuilt: row ? row.is_built : def.buildCost === 0,
      level: row?.level ?? 1,
      slotCount: row?.slot_count ?? 2,
      activeRecipeId: head?.recipeId ?? null,
      startedAt: head?.startedAt ?? null,
      readyAt: head?.readyAt ?? null,
      totalProduced: row?.total_produced ?? 0,
      jobs: fJobs,
    };
  });
}

// ------------------------------------------------------------
// EXPANDED GARDEN FURNITURE & DECOR SHOP + SLOTS
// ------------------------------------------------------------
export interface YardDecorDef {
  id: string;
  nameVi: string;
  emoji: string;
  texture: string;
  cost: number;
  scale: number;
  descriptionVi: string;
  category: 'furniture' | 'nature' | 'romantic';
}

export const YARD_DECOR_CATALOG: YardDecorDef[] = [
  { id: 'deco_bench_wood', nameVi: 'Ghế Gỗ Công Viên', emoji: '🪑', texture: 'deco_bench_wood', cost: 120, scale: 0.9, descriptionVi: 'Ghế gỗ êm cho hai người ngồi ngắm hoa.', category: 'furniture' },
  { id: 'deco_lantern_garden', nameVi: 'Đèn Lồng Vườn', emoji: '🏮', texture: 'deco_lantern_garden', cost: 90, scale: 0.92, descriptionVi: 'Ánh sáng vàng dịu ấm áp lối đi.', category: 'furniture' },
  { id: 'deco_flower_bed', nameVi: 'Bồn Hoa Pastel', emoji: '🌷', texture: 'deco_flower_bed', cost: 70, scale: 0.92, descriptionVi: 'Hoa hồng phấn, cúc và oải hương thơm ngát.', category: 'nature' },
  { id: 'deco_fruit_tree', nameVi: 'Cây Cam Ngọt', emoji: '🍊', texture: 'deco_fruit_tree', cost: 110, scale: 0.92, descriptionVi: 'Cây ăn trái trĩu quả rực rỡ góc vườn.', category: 'nature' },
  { id: 'deco_arch_flower', nameVi: 'Cổng Hoa Anh Đào', emoji: '🌸', texture: 'deco_arch_flower', cost: 220, scale: 0.88, descriptionVi: 'Cổng hoa lãng mạn đón chào đôi ta.', category: 'romantic' },
  { id: 'deco_fountain', nameVi: 'Đài Phun Nước Tim', emoji: '⛲', texture: 'deco_fountain', cost: 240, scale: 0.94, descriptionVi: 'Đài phun nước đá lấp lánh hình trái tim.', category: 'romantic' },
  { id: 'deco_swing', nameVi: 'Xích Đu Đôi', emoji: '💕', texture: 'deco_swing', cost: 190, scale: 0.9, descriptionVi: 'Xích đu gỗ đính hoa bên cạnh hồ sen.', category: 'romantic' },
  { id: 'deco_tent', nameVi: 'Lều Cắm Trại Đôi', emoji: '⛺', texture: 'deco_tent', cost: 220, scale: 0.95, descriptionVi: 'Lều glamping sáng đèn cực chill cuối tuần.', category: 'furniture' },
];

export interface YardDecorSlot {
  slotIndex: number;
  label: string;
  x: number;
  y: number;
}

/**
 * 8 carefully verified non-overlapping decoration slots around the garden
 * (zero overlap with house, barn, factories, crop beds, pond, or paths).
 */
export const YARD_DECOR_SLOTS: YardDecorSlot[] = [
  { slotIndex: 0, label: 'Cổng vào vườn', x: 745, y: 1415 },
  { slotIndex: 1, label: 'Cạnh bàn trà', x: 965, y: 745 },
  { slotIndex: 2, label: 'Đồi cỏ Tây Nam', x: 350, y: 1285 },
  { slotIndex: 3, label: 'Góc dạo hồ sen', x: 645, y: 1185 },
  { slotIndex: 4, label: 'Sân trước nhà', x: 960, y: 550 },
  { slotIndex: 5, label: 'Góc chợ Đông Nam', x: 1215, y: 1425 },
  { slotIndex: 6, label: 'Vườn sau phía Tây', x: 185, y: 315 },
  { slotIndex: 7, label: 'Bãi cỏ Đông Nam', x: 2295, y: 1385 },
];

export interface YardPlacedDecor {
  slotIndex: number;
  decorId: string;
}

export interface FishingCollectionEntry {
  fishId: string;
  count: number;
  bestCm: number;
}
