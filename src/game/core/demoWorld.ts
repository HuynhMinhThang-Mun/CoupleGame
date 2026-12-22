import type {
  Couple,
  CropCatalog,
  Decoration,
  FarmAnimal,
  FarmPlot,
  ItemCatalog,
  Pet,
} from '@/types/game';

/**
 * Local sandbox/demo snapshot ONLY used when the user explicitly enters
 * "Chơi thử thế giới 2D (Demo cục bộ)" on SetupGuideScreen before attaching
 * Supabase credentials. Persists in localStorage under `tg-demo-world-v1`
 * and displays an honest "DEMO CỤC BỘ" badge.
 */
const DEMO_KEY = 'tg-demo-world-v1';

export interface DemoWorldState {
  couple: Couple;
  pets: Pet[];
  farmPlots: FarmPlot[];
  farmAnimals: FarmAnimal[];
  inventories: Record<string, number>;
  decorations: Decoration[];
  items: ItemCatalog[];
  crops: CropCatalog[];
  savedAt: string;
}

export const DEMO_ITEMS: ItemCatalog[] = [
  { id: 'seed_strawberry', name_vi: 'Hạt Dâu Tây', category: 'seed', buy_price: 15, sell_price: 0, unlock_level: 1, description_vi: 'Cây dâu ngọt hồng, lớn nhanh.', sort_order: 10 },
  { id: 'seed_carrot', name_vi: 'Hạt Cà Rốt', category: 'seed', buy_price: 12, sell_price: 0, unlock_level: 1, description_vi: 'Cà rốt giòn cam rực rỡ.', sort_order: 11 },
  { id: 'seed_wheat', name_vi: 'Hạt Lúa Mì', category: 'seed', buy_price: 10, sell_price: 0, unlock_level: 1, description_vi: 'Nguyên liệu làm bánh thơm.', sort_order: 12 },
  { id: 'seed_sunflower', name_vi: 'Hạt Hướng Dương', category: 'seed', buy_price: 30, sell_price: 0, unlock_level: 2, description_vi: 'Đóa hoa mang nắng ấm.', sort_order: 14 },
  { id: 'crop_strawberry', name_vi: 'Dâu Tây', category: 'crop', buy_price: 0, sell_price: 28, unlock_level: 1, description_vi: 'Dâu tây chín đỏ ngọt ngào.', sort_order: 30 },
  { id: 'crop_carrot', name_vi: 'Cà Rốt', category: 'crop', buy_price: 0, sell_price: 22, unlock_level: 1, description_vi: 'Cà rốt tươi ngon vừa nhổ.', sort_order: 31 },
  { id: 'crop_wheat', name_vi: 'Lúa Mì', category: 'crop', buy_price: 0, sell_price: 18, unlock_level: 1, description_vi: 'Bông lúa mì vàng óng.', sort_order: 32 },
  { id: 'prod_egg', name_vi: 'Trứng Gà Tươi', category: 'animal_product', buy_price: 0, sell_price: 32, unlock_level: 1, description_vi: 'Trứng gà vàng ươm.', sort_order: 50 },
  { id: 'prod_milk', name_vi: 'Sữa Bò Tươi', category: 'animal_product', buy_price: 0, sell_price: 65, unlock_level: 2, description_vi: 'Bình sữa ấm thơm dịu.', sort_order: 52 },
  { id: 'prod_wool', name_vi: 'Len Cừu Mềm', category: 'animal_product', buy_price: 0, sell_price: 78, unlock_level: 3, description_vi: 'Cuộn len trắng xốp.', sort_order: 54 },
  { id: 'fertilizer_organic', name_vi: 'Phân Bón Hữu Cơ', category: 'fertilizer', buy_price: 20, sell_price: 8, unlock_level: 1, description_vi: 'Giúp cây lớn nhanh hơn.', sort_order: 90 },
  { id: 'food_biscuit', name_vi: 'Bánh Quy Thú Cưng', category: 'pet_food', buy_price: 18, sell_price: 8, unlock_level: 1, description_vi: '+32 No, +10 Vui.', sort_order: 91 },
  { id: 'food_milk', name_vi: 'Sữa Ấm Bé Cưng', category: 'pet_food', buy_price: 24, sell_price: 10, unlock_level: 1, description_vi: '+26 No, +16 Năng lượng.', sort_order: 92 },
  { id: 'food_gourmet', name_vi: 'Súp Đặc Biệt', category: 'pet_food', buy_price: 40, sell_price: 18, unlock_level: 2, description_vi: '+48 No, +18 Vui.', sort_order: 93 },
  { id: 'deco_sofa_cloud', name_vi: 'Sofa Đám Mây', category: 'furniture', buy_price: 140, sell_price: 40, unlock_level: 1, description_vi: 'Sofa kem êm ái.', sort_order: 130 },
  { id: 'deco_lamp_moon', name_vi: 'Đèn Mặt Trăng', category: 'furniture', buy_price: 95, sell_price: 30, unlock_level: 1, description_vi: 'Ánh sáng ấm áp.', sort_order: 131 },
  { id: 'deco_pet_bed', name_vi: 'Nệm Ngủ Đám Mây', category: 'furniture', buy_price: 110, sell_price: 30, unlock_level: 1, description_vi: 'Chiếc nệm êm riêng cho thú cưng.', sort_order: 134 },
  { id: 'deco_plant_monstera', name_vi: 'Chậu Cây Xanh', category: 'decoration', buy_price: 65, sell_price: 20, unlock_level: 1, description_vi: 'Cây xanh trang trí nhà.', sort_order: 133 },
];

export const DEMO_CROPS: CropCatalog[] = [
  { id: 'strawberry', name_vi: 'Dâu Tây', seed_item_id: 'seed_strawberry', harvest_item_id: 'crop_strawberry', growth_seconds: 25, water_boost_seconds: 12, fertilize_boost_seconds: 10, yield_min: 2, yield_max: 3, xp_reward: 12, unlock_level: 1, color_hex: '#f46c8e', sort_order: 1 },
  { id: 'carrot', name_vi: 'Cà Rốt', seed_item_id: 'seed_carrot', harvest_item_id: 'crop_carrot', growth_seconds: 20, water_boost_seconds: 10, fertilize_boost_seconds: 8, yield_min: 2, yield_max: 3, xp_reward: 10, unlock_level: 1, color_hex: '#f5924c', sort_order: 2 },
  { id: 'wheat', name_vi: 'Lúa Mì', seed_item_id: 'seed_wheat', harvest_item_id: 'crop_wheat', growth_seconds: 15, water_boost_seconds: 8, fertilize_boost_seconds: 6, yield_min: 2, yield_max: 4, xp_reward: 8, unlock_level: 1, color_hex: '#e8b948', sort_order: 3 },
  { id: 'sunflower', name_vi: 'Hướng Dương', seed_item_id: 'seed_sunflower', harvest_item_id: 'crop_sunflower', growth_seconds: 35, water_boost_seconds: 15, fertilize_boost_seconds: 12, yield_min: 1, yield_max: 2, xp_reward: 24, unlock_level: 2, color_hex: '#f4c53f', sort_order: 6 },
];

export function createDefaultDemoWorld(): DemoWorldState {
  const now = new Date().toISOString();
  const pastReady = new Date(Date.now() - 5000).toISOString();
  const soon = new Date(Date.now() + 18000).toISOString();

  return {
    couple: {
      id: 'demo-couple-local',
      name: 'Khu Vườn Mochi & Bơ',
      love_start_date: '2025-02-14',
      coins: 420,
      hearts: 38,
      level: 2,
      xp: 85,
      streak_count: 5,
      last_streak_date: now.slice(0, 10),
      house_theme: 'warm_meadow',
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
        color_variant: 'ginger',
        active_accessory: null,
        unlocked_accessories: ['acc_bow_pink'],
        hunger: 68,
        happiness: 84,
        hygiene: 76,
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
        hygiene: 80,
        energy: 78,
        xp: 60,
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
      crop_id: idx === 0 || idx === 1 ? 'strawberry' : idx === 4 ? 'carrot' : null,
      planted_by: idx < 2 || idx === 4 ? 'demo-user-a' : null,
      planted_at: idx < 2 || idx === 4 ? now : null,
      watered_at: idx === 0 ? now : null,
      fertilized_at: null,
      ready_at: idx === 0 ? pastReady : idx === 1 || idx === 4 ? soon : null,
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
        production_seconds: 30,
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
        product_ready_at: soon,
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
    ],
    inventories: {
      seed_strawberry: 6,
      seed_carrot: 5,
      seed_wheat: 8,
      food_biscuit: 5,
      food_milk: 3,
      fertilizer_organic: 4,
      crop_strawberry: 3,
      deco_plant_monstera: 2,
    },
    decorations: [],
    items: DEMO_ITEMS,
    crops: DEMO_CROPS,
    savedAt: now,
  };
}

export function loadDemoWorld(): DemoWorldState {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoWorldState;
      if (parsed?.couple?.id && Array.isArray(parsed.pets) && parsed.pets.length > 0) {
        return parsed;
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
