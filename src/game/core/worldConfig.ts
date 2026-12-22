import type { WorldObjectDef } from './types';

/**
 * Together Garden v0.3.0 — Spacious Hay Day × Animal Crossing World Layout
 * Every zone has dedicated boundaries & clear walkways — ZERO overlapping sprites!
 *
 * Zone Map (2000 x 1360):
 *   A. Ngôi nhà tổ ấm (Home Courtyard):       x: 340..940,  y: 120..490
 *   B. Sân chơi thú cưng (Pet Care Lawn):     x: 110..560,  y: 380..650
 *   C. Hồ sen & Bến câu cá (Pond + Dock):     x: 110..590,  y: 730..1030
 *   D. Chuồng trại (Pasture + Barns):         x: 1130..1870, y: 150..560
 *   E. Khu nhà máy Hay Day (Artisan Row):     x: 1110..1920, y: 615..810
 *   F. Ruộng trồng trọt (4x4 Crop Grid):      x: 1140..1640, y: 890..1240
 */
export const YARD_WIDTH = 2000;
export const YARD_HEIGHT = 1360;
export const HOUSE_WIDTH = 1040;
export const HOUSE_HEIGHT = 760;

/**
 * 16 farm crop plot positions organized in a neat cozy garden grid (4x4)
 * on the South-East meadow with wide spacing so badges & crops never clip.
 */
export interface CropPlotCoord {
  plotIndex: number;
  x: number;
  y: number;
}

export const FARM_PLOT_COORDS: CropPlotCoord[] = [];
(() => {
  const startX = 1220;
  const startY = 955;
  const gapX = 114;
  const gapY = 88;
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
  x: 115,
  y: 735,
  w: 375,
  h: 250,
};

/**
 * Fishing dock coordinates (extends from East bank into pond).
 */
export const FISHING_DOCK = {
  x: 492,
  y: 865,
  petStandX: 465,
  petStandY: 842,
  bobberX: 305,
  bobberY: 855,
};

/**
 * Spacious Animal pasture enclosure bounds (strictly below the barn & coop roofs!).
 */
export const ANIMAL_PEN_RECT = {
  x: 1150,
  y: 340,
  w: 690,
  h: 215,
};

/**
 * Artisan Production Plaza rectangle (painted brick/stone walkway behind factories).
 */
export const FACTORY_PLAZA_RECT = {
  x: 1110,
  y: 625,
  w: 820,
  h: 170,
};

/**
 * Delivery truck parking spot (along South road by Order Board — zero overlap!).
 */
export const DELIVERY_TRUCK_SPOT = {
  x: 808,
  y: 1125,
  exitX: 1120,
  enterX: 480,
};

/**
 * Interactive world objects in YardScene (exterior garden).
 * All coordinates are ground-anchor points mathematically spaced to prevent ANY overlap.
 */
export const YARD_OBJECTS: WorldObjectDef[] = [
  // ---- ZONE A: HOME COURTYARD ----
  {
    id: 'house_main',
    texture: 'house_exterior',
    label: 'Ngôi nhà chung',
    category: 'door',
    x: 615,
    y: 410,
    scale: 1.0,
    collider: { ox: -150, oy: -120, w: 300, h: 115 },
    interactOffset: { x: -42, y: 42 },
    shadow: { rx: 168, ry: 34, oy: -4, alpha: 0.2 },
    actions: [{ id: 'enter_house', label: 'Vào trong nhà', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'mailbox_front',
    texture: 'prop_mailbox',
    label: 'Hộp thư tình yêu',
    category: 'mailbox',
    x: 845,
    y: 430,
    scale: 0.88,
    collider: { ox: -18, oy: -16, w: 36, h: 20 },
    interactOffset: { x: 0, y: 34 },
    shadow: { rx: 20, ry: 7, oy: -2, alpha: 0.18 },
    actions: [{ id: 'open_mailbox', label: 'Mở hộp thư', requiresPetMove: false }],
  },
  {
    id: 'well_garden',
    texture: 'prop_well',
    label: 'Giếng nước ước nguyện',
    category: 'farm_object',
    x: 985,
    y: 350,
    scale: 0.88,
    collider: { ox: -40, oy: -40, w: 80, h: 44, kind: 'ellipse' },
    interactOffset: { x: 0, y: 38 },
    shadow: { rx: 44, ry: 14, oy: -2, alpha: 0.2 },
    actions: [{ id: 'draw_water', label: 'Múc nước mát', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'picnic_table',
    texture: 'prop_picnic',
    label: 'Bàn trà ngoài trời',
    category: 'home_object',
    x: 775,
    y: 685,
    scale: 0.94,
    collider: { ox: -52, oy: -30, w: 104, h: 34, kind: 'ellipse' },
    interactOffset: { x: 0, y: 42 },
    shadow: { rx: 58, ry: 16, oy: 0, alpha: 0.18 },
    actions: [
      { id: 'sit_tea', label: 'Ngồi ngắm vườn', requiresPetMove: true, petAnim: 'sit' },
      { id: 'open_couple', label: 'Góc đôi ta', requiresPetMove: false },
    ],
  },
  {
    id: 'market_stall',
    texture: 'prop_market_stall',
    label: 'Quầy Nông Sản & Cửa Hàng',
    category: 'farm_object',
    x: 985,
    y: 955,
    scale: 0.94,
    collider: { ox: -70, oy: -42, w: 140, h: 46 },
    interactOffset: { x: 0, y: 44 },
    shadow: { rx: 76, ry: 16, oy: -2, alpha: 0.2 },
    actions: [
      { id: 'open_seeds', label: 'Mua hạt giống', requiresPetMove: false },
      { id: 'open_sell', label: 'Bán nông sản', requiresPetMove: false },
      { id: 'open_animals', label: 'Mua vật nuôi', requiresPetMove: false },
      { id: 'open_decor_shop', label: 'Mua decor vườn', requiresPetMove: false },
    ],
  },
  {
    id: 'order_board',
    texture: 'prop_order_board',
    label: 'Bảng Đơn Hàng NPC',
    category: 'farm_object',
    x: 785,
    y: 965,
    scale: 0.92,
    collider: { ox: -44, oy: -30, w: 88, h: 32 },
    interactOffset: { x: 0, y: 42 },
    shadow: { rx: 48, ry: 12, oy: -2, alpha: 0.2 },
    actions: [
      { id: 'open_orders', label: 'Xem & giao đơn hàng', requiresPetMove: false },
    ],
  },
  {
    id: 'farm_storage',
    texture: 'prop_crate',
    label: 'Rổ thu hoạch & Kho đồ',
    category: 'farm_object',
    x: 1095,
    y: 1045,
    scale: 0.86,
    collider: { ox: -28, oy: -22, w: 56, h: 26 },
    interactOffset: { x: -46, y: 8 },
    shadow: { rx: 30, ry: 9, oy: -1, alpha: 0.18 },
    actions: [
      { id: 'open_bag', label: 'Mở kho đồ chung', requiresPetMove: false },
      { id: 'open_shop', label: 'Bán nông sản', requiresPetMove: false },
    ],
  },

  // ---- ZONE B: PET CARE PLAYGROUND (well separated from house!) ----
  {
    id: 'pet_bath',
    texture: 'prop_bath',
    label: 'Bồn tắm bong bóng',
    category: 'pet_object',
    x: 235,
    y: 445,
    scale: 0.96,
    collider: { ox: -36, oy: -24, w: 72, h: 28, kind: 'ellipse' },
    interactOffset: { x: 0, y: 28 },
    shadow: { rx: 42, ry: 12, oy: -1, alpha: 0.2 },
    actions: [
      { id: 'bathe_pet', label: 'Tắm bong bóng sạch bong', requiresPetMove: true, petAnim: 'bathe', petActionType: 'bathe' },
    ],
  },
  {
    id: 'scratch_post',
    texture: 'prop_scratch_post',
    label: 'Trụ cào móng mèo',
    category: 'pet_object',
    x: 145,
    y: 555,
    scale: 0.9,
    collider: { ox: -18, oy: -16, w: 36, h: 18 },
    interactOffset: { x: 34, y: 12 },
    shadow: { rx: 22, ry: 8, oy: -1, alpha: 0.18 },
    actions: [{ id: 'scratch', label: 'Cào móng & chơi', requiresPetMove: true, petAnim: 'play', petActionType: 'play' }],
  },
  {
    id: 'pet_bed_yard',
    texture: 'prop_pet_bed',
    label: 'Nệm ngủ êm ái',
    category: 'pet_object',
    x: 285,
    y: 585,
    scale: 0.94,
    interactOffset: { x: 0, y: 4 },
    shadow: { rx: 38, ry: 12, oy: -1, alpha: 0.18 },
    actions: [{ id: 'sleep_pet', label: 'Đi ngủ / Gọi dậy', requiresPetMove: true, petAnim: 'sleep', petActionType: 'sleep' }],
  },
  {
    id: 'food_bowl',
    texture: 'prop_food_bowl',
    label: 'Bát thức ăn',
    category: 'pet_object',
    x: 405,
    y: 525,
    scale: 0.9,
    collider: { ox: -20, oy: -12, w: 40, h: 16, kind: 'ellipse' },
    interactOffset: { x: 0, y: 26 },
    shadow: { rx: 22, ry: 8, oy: -1, alpha: 0.18 },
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
    x: 475,
    y: 525,
    scale: 0.88,
    collider: { ox: -18, oy: -12, w: 36, h: 16, kind: 'ellipse' },
    interactOffset: { x: 0, y: 26 },
    shadow: { rx: 20, ry: 7, oy: -1, alpha: 0.18 },
    actions: [{ id: 'drink_water', label: 'Uống nước mát', requiresPetMove: true, petAnim: 'eat', petActionType: 'pet' }],
  },
  {
    id: 'pet_ball',
    texture: 'prop_ball',
    label: 'Quả bóng đồ chơi',
    category: 'pet_object',
    x: 560,
    y: 625,
    scale: 0.88,
    interactOffset: { x: 0, y: 18 },
    shadow: { rx: 18, ry: 6, oy: -1, alpha: 0.18 },
    actions: [{ id: 'play_ball', label: 'Chơi ném bóng', requiresPetMove: true, petAnim: 'play', petActionType: 'play' }],
  },

  // ---- ZONE C: FISHING DOCK ----
  {
    id: 'fishing_dock',
    texture: 'prop_fishing_dock',
    label: 'Bến câu cá hồ sen',
    category: 'fishing_dock',
    x: FISHING_DOCK.x,
    y: FISHING_DOCK.y,
    scale: 1.0,
    interactOffset: { x: -24, y: -14 },
    actions: [{ id: 'start_fishing', label: 'Thả cần câu cá', requiresPetMove: true, petAnim: 'fish' }],
  },

  // ---- ZONE D: ANIMAL BARNS (placed cleanly BEHIND pasture fence!) ----
  {
    id: 'coop_main',
    texture: 'prop_coop',
    label: 'Chuồng Gà & Vịt',
    category: 'farm_object',
    x: 1295,
    y: 318,
    scale: 0.88,
    collider: { ox: -72, oy: -66, w: 144, h: 68 },
    interactOffset: { x: 0, y: 40 },
    shadow: { rx: 84, ry: 18, oy: -2, alpha: 0.2 },
    actions: [
      { id: 'feed_animals', label: 'Chăm đàn gà vịt', requiresPetMove: true, petAnim: 'happy' },
      { id: 'open_shop', label: 'Mua thêm vật nuôi', requiresPetMove: false },
    ],
  },
  {
    id: 'barn_cow',
    texture: 'prop_cow_barn',
    label: 'Chuồng Bò Sữa & Kho Lúa',
    category: 'farm_object',
    x: 1655,
    y: 318,
    scale: 0.88,
    collider: { ox: -96, oy: -80, w: 192, h: 82 },
    interactOffset: { x: 0, y: 44 },
    shadow: { rx: 108, ry: 22, oy: -2, alpha: 0.22 },
    actions: [
      { id: 'feed_animals', label: 'Chăm đàn bò cừu', requiresPetMove: true, petAnim: 'happy' },
      { id: 'open_shop', label: 'Mở cửa hàng nông trại', requiresPetMove: false },
    ],
  },
  {
    id: 'pasture_trough',
    texture: 'prop_trough',
    label: 'Máng nước vật nuôi',
    category: 'farm_object',
    x: 1475,
    y: 382,
    scale: 0.85,
    collider: { ox: -36, oy: -18, w: 72, h: 20 },
    shadow: { rx: 42, ry: 8, oy: 0, alpha: 0.16 },
    actions: [{ id: 'draw_water', label: 'Châm nước mát', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'pasture_hay',
    texture: 'prop_hay_bale',
    label: 'Cuộn rơm vàng',
    category: 'farm_object',
    x: 1795,
    y: 410,
    scale: 0.88,
    collider: { ox: -28, oy: -20, w: 56, h: 24, kind: 'ellipse' },
    shadow: { rx: 32, ry: 10, oy: 0, alpha: 0.16 },
    actions: [{ id: 'sit_tea', label: 'Ngồi nghỉ trên rơm', requiresPetMove: true, petAnim: 'sit' }],
  },

  // ---- SCENIC TREES & NATURE (clean outer frame, zero building overlap!) ----
  {
    id: 'tree_oak_nw',
    texture: 'tree_oak',
    label: 'Cây sồi cổ thụ',
    category: 'farm_object',
    x: 245,
    y: 230,
    scale: 1.0,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 60, ry: 18, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Rung lá cây', requiresPetMove: true, petAnim: 'jump' }],
  },
  {
    id: 'tree_sakura_top',
    texture: 'tree_sakura',
    label: 'Cây anh đào hồng',
    category: 'farm_object',
    x: 960,
    y: 195,
    scale: 1.02,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 60, ry: 18, oy: -2, alpha: 0.16 },
    actions: [{ id: 'shake_sakura', label: 'Ngắm hoa rơi', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_sakura_sw',
    texture: 'tree_sakura',
    label: 'Cây anh đào bờ hồ',
    category: 'farm_object',
    x: 175,
    y: 1185,
    scale: 1.04,
    collider: { ox: -28, oy: -22, w: 56, h: 26, kind: 'ellipse' },
    shadow: { rx: 62, ry: 18, oy: -2, alpha: 0.16 },
    actions: [{ id: 'shake_sakura', label: 'Hứng cánh hoa', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_oak_ne',
    texture: 'tree_oak',
    label: 'Cây sồi góc Đông',
    category: 'farm_object',
    x: 1905,
    y: 260,
    scale: 0.96,
    collider: { ox: -24, oy: -20, w: 48, h: 24, kind: 'ellipse' },
    shadow: { rx: 56, ry: 17, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Nghỉ mát dưới cây', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'tree_oak_se',
    texture: 'tree_oak',
    label: 'Cây sồi góc vườn',
    category: 'farm_object',
    x: 1895,
    y: 1020,
    scale: 0.98,
    collider: { ox: -24, oy: -20, w: 48, h: 24, kind: 'ellipse' },
    shadow: { rx: 58, ry: 18, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Rung lá cây', requiresPetMove: true, petAnim: 'jump' }],
  },
  {
    id: 'bush_home_left',
    texture: 'nature_bush',
    label: 'Bụi hoa dại',
    category: 'farm_object',
    x: 365,
    y: 355,
    scale: 0.85,
    collider: { ox: -22, oy: -14, w: 44, h: 16, kind: 'ellipse' },
    shadow: { rx: 24, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'bush_pond_south',
    texture: 'nature_bush',
    label: 'Bụi hoa hồng phấn',
    category: 'farm_object',
    x: 455,
    y: 1065,
    scale: 0.88,
    collider: { ox: -22, oy: -14, w: 44, h: 16, kind: 'ellipse' },
    shadow: { rx: 25, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'rock_pond_west',
    texture: 'nature_rock',
    label: 'Đá rêu cạnh hồ',
    category: 'farm_object',
    x: 112,
    y: 995,
    scale: 0.84,
    collider: { ox: -22, oy: -16, w: 44, h: 20, kind: 'ellipse' },
    shadow: { rx: 24, ry: 8, oy: 0, alpha: 0.16 },
    actions: [{ id: 'sniff_rock', label: 'Khám phá tảng đá', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'bush_farm_south',
    texture: 'nature_bush',
    label: 'Bụi hoa cạnh ruộng',
    category: 'farm_object',
    x: 1745,
    y: 1185,
    scale: 0.88,
    collider: { ox: -22, oy: -14, w: 44, h: 16, kind: 'ellipse' },
    shadow: { rx: 25, ry: 8, oy: 0, alpha: 0.14 },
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
    actions: [{ id: 'sit_sofa', label: 'Nằm nghỉ trên sofa', requiresPetMove: true, petAnim: 'sit' }],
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
    actions: [{ id: 'relax_table', label: 'Thưởng trà chung', requiresPetMove: true, petAnim: 'happy' }],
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
    actions: [{ id: 'toggle_lamp', label: 'Bật / Tắt đèn ấm', requiresPetMove: false }],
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
    actions: [{ id: 'sleep_bed', label: 'Ngủ ngon trên giường', requiresPetMove: true, petAnim: 'sleep', petActionType: 'sleep' }],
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
    actions: [{ id: 'open_style', label: 'Đổi phụ kiện thú cưng', requiresPetMove: false }],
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
    actions: [{ id: 'cook_food', label: 'Chế biến / Mua đồ ăn', requiresPetMove: true, petAnim: 'happy' }],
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
    actions: [{ id: 'sleep_pet', label: 'Đi ngủ / Gọi dậy', requiresPetMove: true, petAnim: 'sleep', petActionType: 'sleep' }],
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
    actions: [{ id: 'feed_quick', label: 'Cho ăn ngay', requiresPetMove: true, petAnim: 'eat', petActionType: 'feed' }],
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
    actions: [{ id: 'play_ball', label: 'Chơi ném bóng', requiresPetMove: true, petAnim: 'play', petActionType: 'play' }],
  },
];

export const DECORATION_TEXTURE_MAP: Record<string, string> = {
  deco_sofa_cloud: 'furn_sofa',
  deco_lamp_moon: 'furn_lamp',
  deco_rug_heart: 'prop_rug_heart',
  deco_plant_monstera: 'nature_bush',
  deco_pet_bed: 'prop_pet_bed',
  deco_bench_wood: 'deco_bench_wood',
  deco_lantern_garden: 'deco_lantern_garden',
  deco_arch_flower: 'deco_arch_flower',
  deco_fountain: 'deco_fountain',
  deco_swing: 'deco_swing',
  deco_tent: 'deco_tent',
  deco_flower_bed: 'deco_flower_bed',
  deco_fruit_tree: 'deco_fruit_tree',
};
