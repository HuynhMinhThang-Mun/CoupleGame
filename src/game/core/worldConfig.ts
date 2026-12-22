import type { WorldObjectDef } from './types';

export const YARD_WIDTH = 1600;
export const YARD_HEIGHT = 1120;
export const HOUSE_WIDTH = 1040;
export const HOUSE_HEIGHT = 760;

/**
 * 16 farm crop plot positions organized in a neat cozy garden grid (4x4)
 * on the right-south meadow of the YardScene.
 */
export interface CropPlotCoord {
  plotIndex: number;
  x: number;
  y: number;
}

export const FARM_PLOT_COORDS: CropPlotCoord[] = [];
(() => {
  const startX = 1020;
  const startY = 635;
  const gapX = 96;
  const gapY = 82;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      FARM_PLOT_COORDS.push({
        plotIndex: row * 4 + col,
        x: startX + col * gapX,
        y: startY + row * gapY,
      });
    }
  }
})();

/**
 * Pond ellipse definition (used for both rendering and collision).
 */
export const YARD_POND = {
  x: 175,
  y: 660,
  w: 255,
  h: 170,
};

/**
 * Animal pen enclosure bounds on the upper-right meadow.
 */
export const ANIMAL_PEN_RECT = {
  x: 1025,
  y: 235,
  w: 390,
  h: 240,
};

/**
 * Interactive world objects in YardScene (exterior garden).
 * Every object has its own texture sprite, Y-sorted ground anchor,
 * separate collision footprint, and interaction profile.
 */
export const YARD_OBJECTS: WorldObjectDef[] = [
  // Main cozy cottage house
  {
    id: 'house_main',
    texture: 'house_exterior',
    label: 'Ngôi nhà chung',
    category: 'door',
    x: 490,
    y: 345,
    scale: 1.0,
    collider: { ox: -145, oy: -125, w: 290, h: 120 },
    interactOffset: { x: 0, y: 38 },
    shadow: { rx: 162, ry: 34, oy: -4, alpha: 0.22 },
    actions: [
      { id: 'enter_house', label: 'Vào trong nhà', requiresPetMove: true, petAnim: 'happy' },
    ],
  },
  // Door hitbox helper right in front of cottage door
  {
    id: 'mailbox_front',
    texture: 'prop_mailbox',
    label: 'Hộp thư tình yêu',
    category: 'mailbox',
    x: 725,
    y: 418,
    scale: 0.92,
    collider: { ox: -18, oy: -16, w: 36, h: 20 },
    interactOffset: { x: 0, y: 34 },
    shadow: { rx: 22, ry: 8, oy: -2, alpha: 0.2 },
    actions: [
      { id: 'open_mailbox', label: 'Mở hộp thư', requiresPetMove: false },
    ],
  },
  // Wishing well
  {
    id: 'well_garden',
    texture: 'prop_well',
    label: 'Giếng nước ước nguyện',
    category: 'farm_object',
    x: 845,
    y: 315,
    scale: 0.95,
    collider: { ox: -42, oy: -44, w: 84, h: 48, kind: 'ellipse' },
    interactOffset: { x: 0, y: 40 },
    shadow: { rx: 48, ry: 16, oy: -2, alpha: 0.22 },
    actions: [
      { id: 'draw_water', label: 'Múc nước mát', requiresPetMove: true, petAnim: 'happy' },
    ],
  },
  // Barn / animal coop
  {
    id: 'barn_main',
    texture: 'prop_barn',
    label: 'Chuồng động vật',
    category: 'farm_object',
    x: 1220,
    y: 235,
    scale: 0.96,
    collider: { ox: -98, oy: -82, w: 196, h: 86 },
    interactOffset: { x: 0, y: 46 },
    shadow: { rx: 112, ry: 22, oy: -2, alpha: 0.22 },
    actions: [
      { id: 'open_shop', label: 'Mở cửa hàng nông trại', requiresPetMove: false },
      { id: 'feed_animals', label: 'Chăm sóc vật nuôi', requiresPetMove: true, petAnim: 'happy' },
    ],
  },
  // Storage crate beside crop field
  {
    id: 'farm_storage',
    texture: 'prop_crate',
    label: 'Rổ thu hoạch & Kho đồ',
    category: 'farm_object',
    x: 938,
    y: 690,
    scale: 0.9,
    collider: { ox: -30, oy: -24, w: 60, h: 28 },
    interactOffset: { x: -48, y: 10 },
    shadow: { rx: 32, ry: 10, oy: -1, alpha: 0.2 },
    actions: [
      { id: 'open_bag', label: 'Mở kho đồ chung', requiresPetMove: false },
      { id: 'open_shop', label: 'Mua hạt giống', requiresPetMove: false },
    ],
  },
  // Outdoor picnic table & stools
  {
    id: 'picnic_table',
    texture: 'prop_picnic',
    label: 'Bàn trà ngoài trời',
    category: 'home_object',
    x: 685,
    y: 650,
    scale: 0.96,
    collider: { ox: -54, oy: -32, w: 108, h: 36, kind: 'ellipse' },
    interactOffset: { x: 0, y: 44 },
    shadow: { rx: 60, ry: 18, oy: 0, alpha: 0.2 },
    actions: [
      { id: 'sit_tea', label: 'Ngồi ngắm vườn', requiresPetMove: true, petAnim: 'sit' },
      { id: 'open_couple', label: 'Góc đôi ta', requiresPetMove: false },
    ],
  },

  // --- PET INTERACTIVE OBJECTS ---
  {
    id: 'food_bowl',
    texture: 'prop_food_bowl',
    label: 'Bát thức ăn',
    category: 'pet_object',
    x: 392,
    y: 445,
    scale: 0.92,
    collider: { ox: -22, oy: -14, w: 44, h: 18, kind: 'ellipse' },
    interactOffset: { x: -4, y: 24 },
    shadow: { rx: 24, ry: 8, oy: -1, alpha: 0.18 },
    actions: [
      { id: 'feed_quick', label: 'Cho ăn ngay (+no)', requiresPetMove: true, petAnim: 'eat', petActionType: 'feed' },
      { id: 'pick_food', label: 'Chọn món trong kho', requiresPetMove: false },
    ],
  },
  {
    id: 'water_bowl',
    texture: 'prop_water_bowl',
    label: 'Bát nước uống',
    category: 'pet_object',
    x: 452,
    y: 445,
    scale: 0.9,
    collider: { ox: -20, oy: -14, w: 40, h: 18, kind: 'ellipse' },
    interactOffset: { x: 0, y: 24 },
    shadow: { rx: 22, ry: 7, oy: -1, alpha: 0.18 },
    actions: [
      { id: 'drink_water', label: 'Uống nước mát', requiresPetMove: true, petAnim: 'eat', petActionType: 'pet' },
    ],
  },
  {
    id: 'pet_bed_yard',
    texture: 'prop_pet_bed',
    label: 'Nệm ngủ êm ái',
    category: 'pet_object',
    x: 295,
    y: 468,
    scale: 0.95,
    interactOffset: { x: 0, y: 4 },
    shadow: { rx: 38, ry: 12, oy: -1, alpha: 0.18 },
    actions: [
      { id: 'sleep_pet', label: 'Đi ngủ / Gọi dậy', requiresPetMove: true, petAnim: 'sleep', petActionType: 'sleep' },
    ],
  },
  {
    id: 'pet_ball',
    texture: 'prop_ball',
    label: 'Quả bóng đồ chơi',
    category: 'pet_object',
    x: 560,
    y: 590,
    scale: 0.88,
    interactOffset: { x: 0, y: 18 },
    shadow: { rx: 18, ry: 6, oy: -1, alpha: 0.18 },
    actions: [
      { id: 'play_ball', label: 'Chơi ném bóng', requiresPetMove: true, petAnim: 'play', petActionType: 'play' },
    ],
  },
  {
    id: 'scratch_post',
    texture: 'prop_scratch_post',
    label: 'Trụ cào móng mèo',
    category: 'pet_object',
    x: 332,
    y: 380,
    scale: 0.92,
    collider: { ox: -18, oy: -16, w: 36, h: 18 },
    interactOffset: { x: -30, y: 14 },
    shadow: { rx: 22, ry: 8, oy: -1, alpha: 0.2 },
    actions: [
      { id: 'scratch', label: 'Cào móng & chơi', requiresPetMove: true, petAnim: 'play', petActionType: 'play' },
    ],
  },
  {
    id: 'pet_bath',
    texture: 'prop_bath',
    label: 'Bồn tắm bong bóng',
    category: 'pet_object',
    x: 225,
    y: 392,
    scale: 0.92,
    collider: { ox: -34, oy: -24, w: 68, h: 28, kind: 'ellipse' },
    interactOffset: { x: 0, y: 28 },
    shadow: { rx: 38, ry: 12, oy: -1, alpha: 0.2 },
    actions: [
      { id: 'bathe_pet', label: 'Tắm sạch sẽ', requiresPetMove: true, petAnim: 'happy', petActionType: 'bathe' },
    ],
  },

  // --- TREES & DECORATIVE NATURE ---
  {
    id: 'tree_oak_1',
    texture: 'tree_oak',
    label: 'Cây sồi cổ thụ',
    category: 'farm_object',
    x: 130,
    y: 230,
    scale: 1.05,
    collider: { ox: -28, oy: -24, w: 56, h: 28, kind: 'ellipse' },
    shadow: { rx: 64, ry: 20, oy: -2, alpha: 0.2 },
    actions: [{ id: 'shake_tree', label: 'Rung lá cây', requiresPetMove: true, petAnim: 'jump' }],
  },
  {
    id: 'tree_sakura_1',
    texture: 'tree_sakura',
    label: 'Cây anh đào hồng',
    category: 'farm_object',
    x: 790,
    y: 195,
    scale: 1.04,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 62, ry: 18, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_sakura', label: 'Ngắm hoa rơi', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_oak_2',
    texture: 'tree_oak',
    label: 'Cây sồi xanh',
    category: 'farm_object',
    x: 1470,
    y: 340,
    scale: 1.0,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 60, ry: 18, oy: -2, alpha: 0.2 },
    actions: [{ id: 'shake_tree', label: 'Nghỉ mát dưới cây', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'tree_sakura_2',
    texture: 'tree_sakura',
    label: 'Cây anh đào góc vườn',
    category: 'farm_object',
    x: 205,
    y: 965,
    scale: 1.06,
    collider: { ox: -28, oy: -22, w: 56, h: 26, kind: 'ellipse' },
    shadow: { rx: 64, ry: 20, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_sakura', label: 'Hứng cánh hoa', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_oak_3',
    texture: 'tree_oak',
    label: 'Cây sồi lớn',
    category: 'farm_object',
    x: 1495,
    y: 945,
    scale: 1.02,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 60, ry: 18, oy: -2, alpha: 0.2 },
    actions: [{ id: 'shake_tree', label: 'Rung lá cây', requiresPetMove: true, petAnim: 'jump' }],
  },
  {
    id: 'bush_1',
    texture: 'nature_bush',
    label: 'Bụi hoa dại',
    category: 'farm_object',
    x: 685,
    y: 315,
    scale: 0.9,
    collider: { ox: -24, oy: -16, w: 48, h: 18, kind: 'ellipse' },
    shadow: { rx: 28, ry: 9, oy: 0, alpha: 0.16 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'bush_2',
    texture: 'nature_bush',
    label: 'Bụi hoa hồng phấn',
    category: 'farm_object',
    x: 345,
    y: 865,
    scale: 0.92,
    collider: { ox: -24, oy: -16, w: 48, h: 18, kind: 'ellipse' },
    shadow: { rx: 28, ry: 9, oy: 0, alpha: 0.16 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'rock_1',
    texture: 'nature_rock',
    label: 'Đá rêu cạnh hồ',
    category: 'farm_object',
    x: 425,
    y: 770,
    scale: 0.88,
    collider: { ox: -24, oy: -18, w: 48, h: 22, kind: 'ellipse' },
    shadow: { rx: 26, ry: 9, oy: 0, alpha: 0.18 },
    actions: [{ id: 'sniff_rock', label: 'Khám phá tảng đá', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'bush_3',
    texture: 'nature_bush',
    label: 'Bụi hoa cạnh vườn',
    category: 'farm_object',
    x: 840,
    y: 895,
    scale: 0.9,
    collider: { ox: -24, oy: -16, w: 48, h: 18, kind: 'ellipse' },
    shadow: { rx: 28, ry: 9, oy: 0, alpha: 0.16 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
];

/**
 * Interior house furniture defaults (mapped to DB decoration slots).
 */
export const HOUSE_DEFAULT_FURNITURE: WorldObjectDef[] = [
  {
    id: 'door_exit',
    texture: 'prop_door_mat',
    label: 'Cửa ra sân vườn',
    category: 'door',
    x: 520,
    y: 678,
    scale: 1.0,
    interactOffset: { x: 0, y: -34 },
    actions: [{ id: 'exit_house', label: 'Ra ngoài sân vườn', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'furn_sofa',
    texture: 'furn_sofa',
    label: 'Sofa Đám Mây',
    category: 'home_object',
    x: 320,
    y: 410,
    scale: 0.98,
    collider: { ox: -66, oy: -32, w: 132, h: 36 },
    interactOffset: { x: 0, y: 38 },
    shadow: { rx: 72, ry: 14, oy: 0, alpha: 0.18 },
    decorationSlot: 0,
    room: 'living_room',
    actions: [
      { id: 'sit_sofa', label: 'Nằm nghỉ trên sofa', requiresPetMove: true, petAnim: 'sit' },
    ],
  },
  {
    id: 'furn_table',
    texture: 'furn_table',
    label: 'Bàn trà gỗ',
    category: 'home_object',
    x: 320,
    y: 505,
    scale: 0.96,
    collider: { ox: -42, oy: -20, w: 84, h: 24 },
    interactOffset: { x: 0, y: 34 },
    shadow: { rx: 48, ry: 10, oy: 0, alpha: 0.16 },
    decorationSlot: 1,
    room: 'living_room',
    actions: [
      { id: 'relax_table', label: 'Thưởng trà chung', requiresPetMove: true, petAnim: 'happy' },
    ],
  },
  {
    id: 'furn_lamp',
    texture: 'furn_lamp',
    label: 'Đèn Mặt Trăng',
    category: 'home_object',
    x: 165,
    y: 445,
    scale: 0.92,
    collider: { ox: -16, oy: -12, w: 32, h: 16 },
    interactOffset: { x: 28, y: 18 },
    shadow: { rx: 18, ry: 7, oy: 0, alpha: 0.16 },
    decorationSlot: 2,
    room: 'living_room',
    actions: [
      { id: 'toggle_lamp', label: 'Bật / Tắt đèn ấm', requiresPetMove: false },
    ],
  },
  {
    id: 'furn_bed',
    texture: 'furn_bed',
    label: 'Giường ngủ ấm áp',
    category: 'home_object',
    x: 785,
    y: 345,
    scale: 1.0,
    collider: { ox: -66, oy: -60, w: 132, h: 66 },
    interactOffset: { x: -72, y: 8 },
    shadow: { rx: 74, ry: 18, oy: 0, alpha: 0.2 },
    decorationSlot: 3,
    room: 'living_room',
    actions: [
      { id: 'sleep_bed', label: 'Ngủ ngon trên giường', requiresPetMove: true, petAnim: 'sleep', petActionType: 'sleep' },
    ],
  },
  {
    id: 'furn_wardrobe',
    texture: 'furn_wardrobe',
    label: 'Tủ quần áo gỗ',
    category: 'home_object',
    x: 615,
    y: 265,
    scale: 0.94,
    collider: { ox: -42, oy: -38, w: 84, h: 42 },
    interactOffset: { x: 0, y: 34 },
    shadow: { rx: 46, ry: 12, oy: 0, alpha: 0.18 },
    decorationSlot: 4,
    room: 'living_room',
    actions: [
      { id: 'open_style', label: 'Đổi phụ kiện thú cưng', requiresPetMove: false },
    ],
  },
  {
    id: 'furn_kitchen',
    texture: 'furn_kitchen',
    label: 'Quầy bếp bánh nhỏ',
    category: 'home_object',
    x: 245,
    y: 260,
    scale: 0.98,
    collider: { ox: -66, oy: -38, w: 132, h: 42 },
    interactOffset: { x: 0, y: 38 },
    shadow: { rx: 70, ry: 12, oy: 0, alpha: 0.18 },
    decorationSlot: 5,
    room: 'living_room',
    actions: [
      { id: 'cook_food', label: 'Chế biến / Mua đồ ăn', requiresPetMove: true, petAnim: 'happy' },
    ],
  },
  {
    id: 'pet_bed_house',
    texture: 'prop_pet_bed',
    label: 'Nệm thú cưng trong nhà',
    category: 'pet_object',
    x: 685,
    y: 525,
    scale: 0.98,
    interactOffset: { x: 0, y: 4 },
    shadow: { rx: 40, ry: 12, oy: 0, alpha: 0.16 },
    decorationSlot: 6,
    room: 'pet_room',
    actions: [
      { id: 'sleep_pet', label: 'Đi ngủ / Gọi dậy', requiresPetMove: true, petAnim: 'sleep', petActionType: 'sleep' },
    ],
  },
  {
    id: 'indoor_bowl',
    texture: 'prop_food_bowl',
    label: 'Bát ăn trong nhà',
    category: 'pet_object',
    x: 410,
    y: 280,
    scale: 0.92,
    collider: { ox: -20, oy: -12, w: 40, h: 16, kind: 'ellipse' },
    interactOffset: { x: 0, y: 24 },
    shadow: { rx: 22, ry: 7, oy: 0, alpha: 0.16 },
    actions: [
      { id: 'feed_quick', label: 'Cho ăn ngay', requiresPetMove: true, petAnim: 'eat', petActionType: 'feed' },
    ],
  },
  {
    id: 'indoor_ball',
    texture: 'prop_ball',
    label: 'Bóng đồ chơi',
    category: 'pet_object',
    x: 540,
    y: 465,
    scale: 0.88,
    interactOffset: { x: 0, y: 18 },
    shadow: { rx: 18, ry: 6, oy: 0, alpha: 0.16 },
    actions: [
      { id: 'play_ball', label: 'Chơi ném bóng', requiresPetMove: true, petAnim: 'play', petActionType: 'play' },
    ],
  },
];

export const DECORATION_TEXTURE_MAP: Record<string, string> = {
  deco_sofa_cloud: 'furn_sofa',
  deco_lamp_moon: 'furn_lamp',
  deco_rug_heart: 'prop_rug_heart',
  deco_plant_monstera: 'nature_bush',
  deco_pet_bed: 'prop_pet_bed',
  deco_bench_wood: 'prop_picnic',
  deco_lantern_garden: 'furn_lamp',
  deco_arch_flower: 'tree_sakura',
};
