import type {
  Couple,
  CropCatalog,
  Decoration,
  FarmAnimal,
  FarmPlot,
  ItemCatalog,
  OrderItem,
  Pet,
} from '@/types/game';
import {
  createDefaultFactoriesState,
  type FactoryRuntimeState,
  type FishingCollectionEntry,
  type YardPlacedDecor,
} from './catalogV3';
import { createStarterWorldBuildings, type WorldBuildingItem } from './placementGrid';
import { generateBalancedOrder } from './economyConfig';

/**
 * Local sandbox/demo snapshot ONLY used when the user explicitly enters
 * "Chơi thử thế giới 2D (Demo cục bộ)" on SetupGuideScreen / AuthScreen before attaching
 * Supabase credentials. Persists in localStorage under `tg-demo-world-v2`
 * and displays an honest "DEMO CỤC BỘ" badge.
 */
const DEMO_KEY = 'tg-demo-world-v2';

export interface DemoWorldState {
  couple: Couple;
  pets: Pet[];
  farmPlots: FarmPlot[];
  farmAnimals: FarmAnimal[];
  siloLevel?: number;
  barnLevel?: number;
  inventories: Record<string, number>;
  decorations: Decoration[];
  items: ItemCatalog[];
  crops: CropCatalog[];
  orders: OrderItem[];
  factories: FactoryRuntimeState[];
  yardDecor: YardPlacedDecor[];
  worldBuildings: WorldBuildingItem[];
  fishCollection: FishingCollectionEntry[];
  savedAt: string;
}

export const DEMO_ITEMS: ItemCatalog[] = [
  { id: 'seed_strawberry', name_vi: 'Hạt Dâu Tây', category: 'seed', buy_price: 26, sell_price: 0, unlock_level: 2, description_vi: 'Cây dâu ngọt hồng (20 phút Live).', sort_order: 10 },
  { id: 'seed_carrot', name_vi: 'Hạt Cà Rốt', category: 'seed', buy_price: 15, sell_price: 0, unlock_level: 1, description_vi: 'Cà rốt giòn cam (8 phút Live).', sort_order: 11 },
  { id: 'seed_wheat', name_vi: 'Hạt Lúa Mì', category: 'seed', buy_price: 8, sell_price: 0, unlock_level: 1, description_vi: 'Nguyên liệu làm bánh thơm (2 phút Live).', sort_order: 12 },
  { id: 'seed_corn', name_vi: 'Hạt Ngô Vàng', category: 'seed', buy_price: 12, sell_price: 0, unlock_level: 1, description_vi: 'Ngô ngọt chín vàng (5 phút Live).', sort_order: 13 },
  { id: 'seed_radish', name_vi: 'Hạt Củ Cải', category: 'seed', buy_price: 18, sell_price: 0, unlock_level: 2, description_vi: 'Củ cải trắng giòn (10 phút Live).', sort_order: 13 },
  { id: 'seed_soybean', name_vi: 'Hạt Đậu Nành', category: 'seed', buy_price: 20, sell_price: 0, unlock_level: 2, description_vi: 'Đậu nành bổ dưỡng (12 phút Live).', sort_order: 14 },
  { id: 'seed_sugarcane', name_vi: 'Giống Mía Ngọt', category: 'seed', buy_price: 32, sell_price: 0, unlock_level: 3, description_vi: 'Mía ngọt ép đường (30 phút Live).', sort_order: 15 },
  { id: 'seed_sunflower', name_vi: 'Hạt Hướng Dương', category: 'seed', buy_price: 48, sell_price: 0, unlock_level: 5, description_vi: 'Đóa hoa mang nắng ấm (60 phút Live).', sort_order: 16 },
  { id: 'crop_strawberry', name_vi: 'Dâu Tây', category: 'crop', buy_price: 0, sell_price: 22, unlock_level: 2, description_vi: 'Dâu tây chín đỏ ngọt ngào.', sort_order: 30 },
  { id: 'crop_carrot', name_vi: 'Cà Rốt', category: 'crop', buy_price: 0, sell_price: 12, unlock_level: 1, description_vi: 'Cà rốt tươi ngon vừa nhổ.', sort_order: 31 },
  { id: 'crop_wheat', name_vi: 'Lúa Mì', category: 'crop', buy_price: 0, sell_price: 6, unlock_level: 1, description_vi: 'Bông lúa mì vàng óng.', sort_order: 32 },
  { id: 'crop_corn', name_vi: 'Ngô Vàng', category: 'crop', buy_price: 0, sell_price: 10, unlock_level: 1, description_vi: 'Bắp ngô vàng ươm thơm ngọt.', sort_order: 33 },
  { id: 'crop_radish', name_vi: 'Củ Cải Trắng', category: 'crop', buy_price: 0, sell_price: 15, unlock_level: 2, description_vi: 'Củ cải tươi giòn.', sort_order: 33 },
  { id: 'crop_soybean', name_vi: 'Đậu Nành', category: 'crop', buy_price: 0, sell_price: 17, unlock_level: 2, description_vi: 'Hạt đậu nành tươi mẩy.', sort_order: 34 },
  { id: 'crop_sugarcane', name_vi: 'Mía Ngọt', category: 'crop', buy_price: 0, sell_price: 27, unlock_level: 3, description_vi: 'Khúc mía mọng nước ngọt lành.', sort_order: 35 },
  { id: 'crop_sunflower', name_vi: 'Hướng Dương', category: 'crop', buy_price: 0, sell_price: 44, unlock_level: 5, description_vi: 'Hoa hướng dương rực rỡ.', sort_order: 36 },
  { id: 'prod_egg', name_vi: 'Trứng Gà Tươi', category: 'animal_product', buy_price: 0, sell_price: 26, unlock_level: 1, description_vi: 'Trứng gà vàng ươm.', sort_order: 50 },
  { id: 'prod_duck_egg', name_vi: 'Trứng Vịt', category: 'animal_product', buy_price: 0, sell_price: 36, unlock_level: 2, description_vi: 'Trứng vịt béo ngậy.', sort_order: 51 },
  { id: 'prod_milk', name_vi: 'Sữa Bò Tươi', category: 'animal_product', buy_price: 0, sell_price: 54, unlock_level: 2, description_vi: 'Bình sữa ấm thơm dịu.', sort_order: 52 },
  { id: 'prod_pork', name_vi: 'Thịt Heo Tươi', category: 'animal_product', buy_price: 0, sell_price: 86, unlock_level: 4, description_vi: 'Thịt heo sạch từ chuồng heo hồng.', sort_order: 53 },
  { id: 'prod_wool', name_vi: 'Len Cừu Mềm', category: 'animal_product', buy_price: 0, sell_price: 66, unlock_level: 3, description_vi: 'Cuộn len trắng xốp.', sort_order: 54 },
  { id: 'prod_goat_milk', name_vi: 'Sữa Dê', category: 'animal_product', buy_price: 0, sell_price: 70, unlock_level: 4, description_vi: 'Sữa dê bổ dưỡng.', sort_order: 55 },
  { id: 'tool_fishing_rod', name_vi: 'Cần Câu Gỗ (5 lượt)', category: 'pet_care', buy_price: 60, sell_price: 0, unlock_level: 1, description_vi: 'Cần câu gỗ dùng chung cho 5 lượt thả cần.', sort_order: 88 },
  { id: 'tool_bath_sponge', name_vi: 'Bông Tắm Bong Bóng (5 lượt)', category: 'pet_care', buy_price: 120, sell_price: 0, unlock_level: 1, description_vi: 'Bông tắm dùng chung cho 5 lượt tắm thú cưng.', sort_order: 89 },
  { id: 'feed_poultry', name_vi: 'Cám Gà Vàng', category: 'crafted', buy_price: 0, sell_price: 14, unlock_level: 1, description_vi: 'Chỉ chế biến tại Máy Xay Cám (không bán).', sort_order: 60 },
  { id: 'feed_cattle', name_vi: 'Cám Bò Sữa', category: 'crafted', buy_price: 0, sell_price: 20, unlock_level: 1, description_vi: 'Chỉ chế biến tại Máy Xay Cám (không bán).', sort_order: 61 },
  { id: 'ing_flour', name_vi: 'Bột Mì Mịn', category: 'crafted', buy_price: 0, sell_price: 26, unlock_level: 1, description_vi: 'Nguyên liệu nướng bánh thơm.', sort_order: 62 },
  { id: 'craft_sugar', name_vi: 'Đường Mía', category: 'crafted', buy_price: 0, sell_price: 56, unlock_level: 1, description_vi: 'Đường mía vàng ươm thơm dịu.', sort_order: 63 },
  { id: 'craft_bread', name_vi: 'Bánh Mì Nóng', category: 'crafted', buy_price: 0, sell_price: 78, unlock_level: 1, description_vi: 'Bánh mì giòn rụm mới ra lò.', sort_order: 64 },
  { id: 'craft_cake', name_vi: 'Bánh Kem Dâu', category: 'crafted', buy_price: 0, sell_price: 195, unlock_level: 2, description_vi: 'Bánh kem mềm ngọt ngào.', sort_order: 65 },
  { id: 'craft_cheese', name_vi: 'Phô Mai Vàng', category: 'crafted', buy_price: 0, sell_price: 108, unlock_level: 2, description_vi: 'Phô mai béo ngậy thơm lừng.', sort_order: 66 },
  { id: 'craft_butter', name_vi: 'Bơ Thơm', category: 'crafted', buy_price: 0, sell_price: 82, unlock_level: 2, description_vi: 'Bơ tươi đánh từ sữa bò.', sort_order: 67 },
  { id: 'craft_strawberry_jam', name_vi: 'Mứt Dâu Tây', category: 'crafted', buy_price: 0, sell_price: 95, unlock_level: 1, description_vi: 'Mứt dâu ngọt dịu từ xưởng mứt.', sort_order: 68 },
  { id: 'craft_carrot_juice', name_vi: 'Nước Ép Cà Rốt', category: 'crafted', buy_price: 0, sell_price: 58, unlock_level: 1, description_vi: 'Nước ép tươi mát bổ dưỡng.', sort_order: 69 },
  { id: 'fertilizer_organic', name_vi: 'Phân Bón Hữu Cơ', category: 'fertilizer', buy_price: 20, sell_price: 8, unlock_level: 1, description_vi: 'Giúp cây lớn nhanh hơn.', sort_order: 90 },
  { id: 'food_biscuit', name_vi: 'Bánh Quy Thú Cưng', category: 'pet_food', buy_price: 18, sell_price: 8, unlock_level: 1, description_vi: '+32 No, +10 Vui.', sort_order: 91 },
  { id: 'food_milk', name_vi: 'Sữa Ấm Bé Cưng', category: 'pet_food', buy_price: 24, sell_price: 10, unlock_level: 1, description_vi: '+26 No, +16 Năng lượng.', sort_order: 92 },
  { id: 'food_gourmet', name_vi: 'Súp Đặc Biệt', category: 'pet_food', buy_price: 40, sell_price: 18, unlock_level: 2, description_vi: '+48 No, +18 Vui.', sort_order: 93 },
  { id: 'deco_sofa_cloud', name_vi: 'Sofa Đám Mây', category: 'furniture', buy_price: 140, sell_price: 40, unlock_level: 1, description_vi: 'Sofa kem êm ái.', sort_order: 130 },
  { id: 'deco_table_wood', name_vi: 'Bàn Trà Gỗ', category: 'furniture', buy_price: 90, sell_price: 25, unlock_level: 1, description_vi: 'Bàn trà gỗ ấm áp.', sort_order: 131 },
  { id: 'deco_lamp_moon', name_vi: 'Đèn Mặt Trăng', category: 'furniture', buy_price: 95, sell_price: 30, unlock_level: 1, description_vi: 'Ánh sáng ấm áp.', sort_order: 132 },
  { id: 'deco_bed_cozy', name_vi: 'Giường Ngủ Ấm Áp', category: 'furniture', buy_price: 180, sell_price: 55, unlock_level: 1, description_vi: 'Giường đôi êm dịu.', sort_order: 133 },
  { id: 'deco_wardrobe_wood', name_vi: 'Tủ Quần Áo Gỗ', category: 'furniture', buy_price: 130, sell_price: 40, unlock_level: 1, description_vi: 'Tủ gỗ đựng phụ kiện.', sort_order: 134 },
  { id: 'deco_kitchen_mini', name_vi: 'Quầy Bếp Bánh Nhỏ', category: 'furniture', buy_price: 160, sell_price: 48, unlock_level: 1, description_vi: 'Góc bếp thơm lừng.', sort_order: 135 },
  { id: 'deco_pet_bed', name_vi: 'Nệm Ngủ Đám Mây', category: 'furniture', buy_price: 110, sell_price: 30, unlock_level: 1, description_vi: 'Chiếc nệm êm riêng cho thú cưng.', sort_order: 136 },
  { id: 'deco_food_bowl', name_vi: 'Bát Ăn Trong Nhà', category: 'furniture', buy_price: 40, sell_price: 12, unlock_level: 1, description_vi: 'Bát ăn gốm xinh xắn.', sort_order: 137 },
  { id: 'deco_pet_ball', name_vi: 'Bóng Đồ Chơi', category: 'furniture', buy_price: 35, sell_price: 10, unlock_level: 1, description_vi: 'Bóng nảy vui nhộn.', sort_order: 138 },
  { id: 'deco_plant_monstera', name_vi: 'Chậu Cây Xanh', category: 'decoration', buy_price: 65, sell_price: 20, unlock_level: 1, description_vi: 'Cây xanh trang trí nhà.', sort_order: 139 },
];

export const DEMO_CROPS: CropCatalog[] = [
  { id: 'strawberry', name_vi: 'Dâu Tây', seed_item_id: 'seed_strawberry', harvest_item_id: 'crop_strawberry', growth_seconds: 35, water_boost_seconds: 12, fertilize_boost_seconds: 10, yield_min: 2, yield_max: 3, xp_reward: 20, unlock_level: 2, color_hex: '#f46c8e', sort_order: 1 },
  { id: 'carrot', name_vi: 'Cà Rốt', seed_item_id: 'seed_carrot', harvest_item_id: 'crop_carrot', growth_seconds: 25, water_boost_seconds: 10, fertilize_boost_seconds: 8, yield_min: 2, yield_max: 3, xp_reward: 12, unlock_level: 1, color_hex: '#f5924c', sort_order: 2 },
  { id: 'wheat', name_vi: 'Lúa Mì', seed_item_id: 'seed_wheat', harvest_item_id: 'crop_wheat', growth_seconds: 15, water_boost_seconds: 8, fertilize_boost_seconds: 6, yield_min: 2, yield_max: 3, xp_reward: 6, unlock_level: 1, color_hex: '#e8b948', sort_order: 3 },
  { id: 'corn', name_vi: 'Ngô Vàng', seed_item_id: 'seed_corn', harvest_item_id: 'crop_corn', growth_seconds: 20, water_boost_seconds: 8, fertilize_boost_seconds: 6, yield_min: 2, yield_max: 3, xp_reward: 9, unlock_level: 1, color_hex: '#f4c542', sort_order: 4 },
  { id: 'radish', name_vi: 'Củ Cải', seed_item_id: 'seed_radish', harvest_item_id: 'crop_radish', growth_seconds: 28, water_boost_seconds: 10, fertilize_boost_seconds: 8, yield_min: 2, yield_max: 3, xp_reward: 14, unlock_level: 2, color_hex: '#b8d4be', sort_order: 4 },
  { id: 'soybean', name_vi: 'Đậu Nành', seed_item_id: 'seed_soybean', harvest_item_id: 'crop_soybean', growth_seconds: 30, water_boost_seconds: 10, fertilize_boost_seconds: 8, yield_min: 2, yield_max: 3, xp_reward: 16, unlock_level: 2, color_hex: '#8cc85a', sort_order: 5 },
  { id: 'sugarcane', name_vi: 'Mía Ngọt', seed_item_id: 'seed_sugarcane', harvest_item_id: 'crop_sugarcane', growth_seconds: 40, water_boost_seconds: 12, fertilize_boost_seconds: 10, yield_min: 2, yield_max: 3, xp_reward: 25, unlock_level: 3, color_hex: '#6eb86f', sort_order: 6 },
  { id: 'sunflower', name_vi: 'Hướng Dương', seed_item_id: 'seed_sunflower', harvest_item_id: 'crop_sunflower', growth_seconds: 55, water_boost_seconds: 15, fertilize_boost_seconds: 12, yield_min: 2, yield_max: 2, xp_reward: 38, unlock_level: 5, color_hex: '#f4c53f', sort_order: 7 },
];

export function createReplacementDemoOrder(seed = Date.now(), level = 3): OrderItem {
  let s = seed % 2147483647;
  if (s <= 0) s = 12345;
  const rng = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  return generateBalancedOrder(level, DEMO_ITEMS, rng, seed);
}

export function createDefaultDemoWorld(): DemoWorldState {
  const now = new Date().toISOString();
  const pastReady = new Date(Date.now() - 5000).toISOString();
  const soon = new Date(Date.now() + 18000).toISOString();

  return {
    couple: {
      id: 'demo-couple-local',
      name: 'Khu Vườn Mochi & Bơ',
      love_start_date: '2025-02-14',
      coins: 680,
      hearts: 48,
      level: 3,
      xp: 120,
      streak_count: 5,
      last_streak_date: now.slice(0, 10),
      house_theme: 'warm_meadow',
      fishing_rod_uses: 5,
      bath_sponge_uses: 5,
      created_by: 'demo-user-a',
      created_at: now,
      updated_at: now,
    },
    pets: [
      {
        id: 'demo-pet-cat',
        couple_id: 'demo-couple-local',
        species: 'cat',
        name: 'Mochi',
        color_variant: 'cream',
        active_accessory: 'acc_bow_pink',
        unlocked_accessories: ['acc_bow_pink', 'acc_scarf_mint'],
        hunger: 68,
        happiness: 84,
        hygiene: 62,
        energy: 82,
        xp: 45,
        level: 2,
        is_sleeping: false,
        last_stat_sync_at: now,
        last_interacted_by: null,
        last_interacted_at: now,
      },
      {
        id: 'demo-pet-dog',
        couple_id: 'demo-couple-local',
        species: 'dog',
        name: 'Bơ',
        color_variant: 'cream',
        active_accessory: null,
        unlocked_accessories: ['acc_bow_pink'],
        hunger: 74,
        happiness: 90,
        hygiene: 78,
        energy: 78,
        xp: 60,
        level: 2,
        is_sleeping: false,
        last_stat_sync_at: now,
        last_interacted_by: null,
        last_interacted_at: now,
      },
      {
        id: 'demo-pet-bunny',
        couple_id: 'demo-couple-local',
        species: 'bunny',
        name: 'Bông',
        color_variant: 'cream',
        active_accessory: null,
        unlocked_accessories: ['acc_bow_pink'],
        hunger: 76,
        happiness: 88,
        hygiene: 72,
        energy: 84,
        xp: 35,
        level: 1,
        is_sleeping: false,
        last_stat_sync_at: now,
        last_interacted_by: null,
        last_interacted_at: now,
      },
      {
        id: 'demo-pet-shiba',
        couple_id: 'demo-couple-local',
        species: 'shiba',
        name: 'Mía',
        color_variant: 'cream',
        active_accessory: 'acc_scarf_mint',
        unlocked_accessories: ['acc_bow_pink', 'acc_scarf_mint', 'acc_crown_gold'],
        hunger: 80,
        happiness: 94,
        hygiene: 84,
        energy: 90,
        xp: 75,
        level: 2,
        is_sleeping: false,
        last_stat_sync_at: now,
        last_interacted_by: null,
        last_interacted_at: now,
      },
    ],
    farmPlots: Array.from({ length: 16 }, (_, idx) => ({
      id: `demo-plot-${idx}`,
      couple_id: 'demo-couple-local',
      farm_id: 'demo-farm-local',
      plot_index: idx,
      is_unlocked: idx < 12,
      crop_id: idx === 0 || idx === 1 ? 'strawberry' : idx === 4 ? 'carrot' : idx === 5 ? 'wheat' : idx === 6 ? 'corn' : idx === 7 ? 'soybean' : null,
      planted_by: idx < 2 || (idx >= 4 && idx <= 7) ? 'demo-user-a' : null,
      planted_at: idx < 2 || (idx >= 4 && idx <= 7) ? now : null,
      watered_at: idx === 0 || idx === 6 ? now : null,
      fertilized_at: null,
      ready_at: idx === 0 || idx === 6 ? pastReady : idx === 1 || idx === 4 || idx === 5 || idx === 7 ? soon : null,
      updated_at: now,
    })),
    farmAnimals: [
      {
        id: 'demo-animal-chicken',
        couple_id: 'demo-couple-local',
        farm_id: 'demo-farm-local',
        species: 'chicken',
        name: 'Gà Bông',
        product_item_id: 'prod_egg',
        production_seconds: 25,
        fed_at: now,
        product_ready_at: pastReady,
        happiness: 85,
        total_collected: 3,
      },
      {
        id: 'demo-animal-cow',
        couple_id: 'demo-couple-local',
        farm_id: 'demo-farm-local',
        species: 'cow',
        name: 'Bò Sữa',
        product_item_id: 'prod_milk',
        production_seconds: 45,
        fed_at: now,
        product_ready_at: pastReady,
        happiness: 82,
        total_collected: 1,
      },
      {
        id: 'demo-animal-sheep',
        couple_id: 'demo-couple-local',
        farm_id: 'demo-farm-local',
        species: 'sheep',
        name: 'Cừu Mây',
        product_item_id: 'prod_wool',
        production_seconds: 50,
        fed_at: now,
        product_ready_at: pastReady,
        happiness: 88,
        total_collected: 2,
      },
      {
        id: 'demo-animal-pig',
        couple_id: 'demo-couple-local',
        farm_id: 'demo-farm-local',
        species: 'pig',
        name: 'Heo Hồng',
        product_item_id: 'prod_pork',
        production_seconds: 60,
        fed_at: null,
        product_ready_at: null,
        happiness: 80,
        total_collected: 1,
      },
    ],
    siloLevel: 1,
    barnLevel: 1,
    inventories: {
      seed_strawberry: 4,
      seed_carrot: 4,
      seed_wheat: 6,
      seed_corn: 4,
      seed_soybean: 3,
      seed_sugarcane: 2,
      crop_wheat: 10,
      crop_carrot: 6,
      crop_strawberry: 4,
      crop_corn: 6,
      crop_soybean: 4,
      crop_sugarcane: 3,
      prod_egg: 3,
      prod_milk: 2,
      feed_poultry: 4,
      feed_cattle: 4,
      food_biscuit: 5,
      food_milk: 3,
      fertilizer_organic: 4,
      deco_plant_monstera: 2,
    },
    decorations: [],
    items: DEMO_ITEMS,
    crops: DEMO_CROPS,
    orders: [
      {
        id: 'demo-order-1',
        couple_id: 'demo-couple-local',
        customer_name: 'Tiệm Bánh Mật Ong',
        requirements: [{ item_id: 'crop_strawberry', qty: 3 }, { item_id: 'crop_wheat', qty: 3 }],
        reward_coins: 67,
        reward_xp: 33,
        reward_hearts: 3,
        status: 'open',
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      },
      {
        id: 'demo-order-2',
        couple_id: 'demo-couple-local',
        customer_name: 'Chợ Sáng Ven Đồi',
        requirements: [{ item_id: 'crop_corn', qty: 5 }, { item_id: 'prod_egg', qty: 2 }],
        reward_coins: 82,
        reward_xp: 40,
        reward_hearts: 3,
        status: 'open',
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      },
      {
        id: 'demo-order-3',
        couple_id: 'demo-couple-local',
        customer_name: 'Quán Trà Hoa Sen',
        requirements: [{ item_id: 'crop_carrot', qty: 5 }, { item_id: 'prod_milk', qty: 2 }],
        reward_coins: 135,
        reward_xp: 66,
        reward_hearts: 3,
        status: 'open',
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      },
    ],
    factories: createDefaultFactoriesState(),
    yardDecor: [
      { slotIndex: 0, decorId: 'deco_arch_flower' },
      { slotIndex: 1, decorId: 'deco_flower_bed' },
      { slotIndex: 4, decorId: 'deco_lantern_garden' },
    ],
    worldBuildings: createStarterWorldBuildings(),
    fishCollection: [],
    savedAt: now,
  };
}

export function loadDemoWorld(): DemoWorldState {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoWorldState>;
      if (parsed?.couple?.id && Array.isArray(parsed.pets) && parsed.pets.length > 0) {
        const fresh = createDefaultDemoWorld();
        return {
          ...fresh,
          ...parsed,
          couple: {
            ...fresh.couple,
            ...parsed.couple,
            fishing_rod_uses: typeof parsed.couple.fishing_rod_uses === 'number' ? parsed.couple.fishing_rod_uses : 5,
            bath_sponge_uses: typeof parsed.couple.bath_sponge_uses === 'number' ? parsed.couple.bath_sponge_uses : 5,
          },
          siloLevel: typeof parsed.siloLevel === 'number' ? parsed.siloLevel : 1,
          barnLevel: typeof parsed.barnLevel === 'number' ? parsed.barnLevel : 1,
          orders: Array.isArray(parsed.orders) && parsed.orders.length > 0 ? parsed.orders : fresh.orders,
          factories:
            Array.isArray(parsed.factories) && parsed.factories.length > 0
              ? parsed.factories.map((f) => ({
                  ...f,
                  level: f.level ?? 1,
                  slotCount: f.slotCount ?? 2,
                  jobs: Array.isArray(f.jobs) ? f.jobs : [],
                }))
              : fresh.factories,
          yardDecor: Array.isArray(parsed.yardDecor) ? parsed.yardDecor : fresh.yardDecor,
          worldBuildings:
            Array.isArray(parsed.worldBuildings) && parsed.worldBuildings.length > 0
              ? parsed.worldBuildings
              : fresh.worldBuildings,
          fishCollection: Array.isArray(parsed.fishCollection) ? parsed.fishCollection : [],
        };
      }
    }
  } catch {
    // ignore corrupted local cache
  }
  const fresh = createDefaultDemoWorld();
  saveDemoWorld(fresh);
  return fresh;
}

export function saveDemoWorld(state: DemoWorldState): void {
  try {
    state.savedAt = new Date().toISOString();
    localStorage.setItem(DEMO_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
