import type { WorldObjectDef } from './types';

/**
 * Together Garden v0.8.0 — Redesigned Spacious Cozy Valley World Layout
 * Expanded from 2000 x 1360 -> 2560 x 1760 (~1.28x W x 1.29x H, ~1.65x area).
 * Every zone has natural breathing room, curved organic paths, and ZERO overlapping sprites!
 *
 * Zone Map (2560 x 1760):
 *   A. Ngôi nhà tổ ấm (Home Courtyard):          x: 420..1140,  y: 160..540
 *   B. Sân chơi thú cưng (Pet Spa & Lawn):       x: 110..560,   y: 410..730
 *   C. Hồ sen & Bến câu cá (Pond + Dock):        x: 115..640,   y: 810..1160
 *   D. Chuồng trại (4 Spacious Paddocks):        x: 1280..2260, y: 180..680
 *   E. Khu nhà máy thủ công (Artisan Row):       x: 1320..2360, y: 740..960
 *   F. Ruộng trồng trọt (4x4 Plots + Tool Kiosk):x: 1260..2240, y: 1030..1460
 *   G. Chợ, Đơn hàng & Đường xe tải (South Gate):x: 680..1240,  y: 1020..1710
 */
export const YARD_WIDTH = 2560;
export const YARD_HEIGHT = 1760;
export const HOUSE_WIDTH = 1040;
export const HOUSE_HEIGHT = 760;

/**
 * South perimeter fence line & animated main garden gate where the delivery truck passes.
 */
export const YARD_SOUTH_FENCE_Y = 1485;
export const MAIN_GATE = {
  x: 960,
  y: 1485,
  halfOpenWidth: 88,
};

/**
 * 16 farm crop plot positions organized in a neat spacious garden bed (4x4)
 * on the South-East meadow. Farm Tool Station sits cleanly directly to its LEFT.
 */
export interface CropPlotCoord {
  plotIndex: number;
  x: number;
  y: number;
}

export const FARM_PLOT_COORDS: CropPlotCoord[] = [];
(() => {
  const startX = 1470;
  const startY = 1100;
  const gapX = 122;
  const gapY = 94;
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
 * Lotus pond ellipse definition (used for both rendering and collision).
 */
export const YARD_POND = {
  x: 115,
  y: 815,
  w: 430,
  h: 295,
};

/**
 * Fishing dock coordinates (extends from East bank into pond).
 */
export const FISHING_DOCK = {
  x: 560,
  y: 965,
  petStandX: 525,
  petStandY: 942,
  bobberX: 335,
  bobberY: 955,
};

/**
 * Spacious Animal pasture zone backdrop hint (individual pens are movable worldBuildings).
 */
export const ANIMAL_PEN_RECT = {
  x: 1255,
  y: 190,
  w: 890,
  h: 500,
};

/**
 * Artisan Production Plaza backdrop (organic flagstone courtyard behind starter factories).
 */
export const FACTORY_PLAZA_RECT = {
  x: 1325,
  y: 745,
  w: 1005,
  h: 196,
};

/**
 * Delivery truck parking spot & curved waypoint route through the Main Gate!
 * Every waypoint stays strictly along the painted driveway & south country road.
 */
export const DELIVERY_TRUCK_SPOT = {
  x: 960,
  y: 1272,
  exitX: 2740,
  enterX: 2740,
};

export interface TruckWaypoint {
  x: number;
  y: number;
}

/**
 * Outbound spline: Parking bay -> curved East driveway -> open Main Gate -> Eastbound country road off-screen.
 */
export const TRUCK_OUTBOUND_WAYPOINTS: ReadonlyArray<TruckWaypoint> = [
  { x: 960, y: 1272 },
  { x: 1038, y: 1296 },
  { x: 1068, y: 1368 },
  { x: 1030, y: 1440 },
  { x: 988, y: 1492 },
  { x: 986, y: 1558 },
  { x: 1065, y: 1598 },
  { x: 1280, y: 1602 },
  { x: 1680, y: 1602 },
  { x: 2120, y: 1602 },
  { x: 2520, y: 1602 },
  { x: 2760, y: 1602 },
];

/**
 * Off-screen turnaround loop + Westbound country road -> open Main Gate -> West driveway -> Parking bay.
 */
export const TRUCK_RETURN_WAYPOINTS: ReadonlyArray<TruckWaypoint> = [
  { x: 2760, y: 1672 },
  { x: 2500, y: 1672 },
  { x: 2100, y: 1672 },
  { x: 1680, y: 1672 },
  { x: 1260, y: 1672 },
  { x: 1005, y: 1666 },
  { x: 912, y: 1622 },
  { x: 892, y: 1558 },
  { x: 928, y: 1492 },
  { x: 868, y: 1428 },
  { x: 852, y: 1352 },
  { x: 888, y: 1292 },
  { x: 960, y: 1272 },
];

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
    x: 690,
    y: 425,
    scale: 1.0,
    collider: { ox: -150, oy: -120, w: 300, h: 115 },
    interactOffset: { x: -42, y: 46 },
    shadow: { rx: 170, ry: 34, oy: -4, alpha: 0.2 },
    actions: [{ id: 'enter_house', label: 'Vào trong nhà', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'mailbox_front',
    texture: 'prop_mailbox',
    label: 'Hộp thư tình yêu',
    category: 'mailbox',
    x: 922,
    y: 446,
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
    x: 1085,
    y: 375,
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
    y: 695,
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
    x: 1110,
    y: 1105,
    scale: 0.94,
    collider: { ox: -70, oy: -42, w: 140, h: 46 },
    interactOffset: { x: 0, y: 46 },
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
    x: 815,
    y: 1105,
    scale: 0.78,
    collider: { ox: -44, oy: -26, w: 88, h: 28 },
    interactOffset: { x: 0, y: 42 },
    shadow: { rx: 46, ry: 12, oy: -2, alpha: 0.2 },
    actions: [
      { id: 'open_orders', label: 'Xem & giao đơn hàng', requiresPetMove: false },
    ],
  },
  {
    id: 'farm_tool_station',
    texture: 'prop_farm_tool_station',
    label: 'Trạm Dụng Cụ Nông Trại',
    category: 'farm_object',
    x: 1320,
    y: 1215,
    scale: 0.78,
    collider: { ox: -38, oy: -26, w: 76, h: 30 },
    interactOffset: { x: -46, y: 16 },
    shadow: { rx: 42, ry: 12, oy: -1, alpha: 0.2 },
    actions: [
      { id: 'open_farm_station', label: 'Mở khay hạt giống & dụng cụ', requiresPetMove: false },
    ],
  },
  {
    id: 'farm_storage',
    texture: 'prop_crate',
    label: 'Kho Silo (Hạt giống & Nông sản)',
    category: 'farm_object',
    x: 1320,
    y: 1355,
    scale: 0.88,
    collider: { ox: -30, oy: -22, w: 60, h: 26 },
    interactOffset: { x: -46, y: 8 },
    shadow: { rx: 32, ry: 10, oy: -1, alpha: 0.18 },
    actions: [
      { id: 'open_storage', label: 'Quản lý & nâng cấp kho', requiresPetMove: false },
      { id: 'open_sell', label: 'Bán nông sản', requiresPetMove: false },
    ],
  },
  {
    id: 'barn_storage',
    texture: 'prop_barn_storage',
    label: 'Kho Nông Trại (Barn)',
    category: 'farm_object',
    x: 2070,
    y: 1215,
    scale: 0.92,
    collider: { ox: -78, oy: -62, w: 156, h: 66 },
    interactOffset: { x: 0, y: 46 },
    shadow: { rx: 92, ry: 22, oy: -2, alpha: 0.22 },
    actions: [
      { id: 'open_storage', label: 'Mở Kho Nông Trại & Nâng cấp', requiresPetMove: false },
    ],
  },

  // ---- ZONE B: PET CARE PLAYGROUND (spacious spa deck & clover lawn) ----
  {
    id: 'pet_bath',
    texture: 'prop_bath',
    label: 'Bồn tắm bong bóng',
    category: 'pet_object',
    x: 245,
    y: 485,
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
    x: 155,
    y: 610,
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
    x: 295,
    y: 645,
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
    x: 418,
    y: 565,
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
    x: 488,
    y: 565,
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
    x: 545,
    y: 675,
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

  // ---- SCENIC TREES, LANTERNS & NATURE (clean valley frame, zero obstruction!) ----
  {
    id: 'tree_oak_nw',
    texture: 'tree_oak',
    label: 'Cây sồi cổ thụ',
    category: 'farm_object',
    x: 245,
    y: 255,
    scale: 1.05,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 64, ry: 18, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Rung lá cây', requiresPetMove: true, petAnim: 'jump' }],
  },
  {
    id: 'tree_sakura_top',
    texture: 'tree_sakura',
    label: 'Cây anh đào hồng',
    category: 'farm_object',
    x: 1020,
    y: 205,
    scale: 1.05,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 62, ry: 18, oy: -2, alpha: 0.16 },
    actions: [{ id: 'shake_sakura', label: 'Ngắm hoa rơi', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_sakura_sw',
    texture: 'tree_sakura',
    label: 'Cây anh đào bờ hồ',
    category: 'farm_object',
    x: 195,
    y: 1365,
    scale: 1.08,
    collider: { ox: -28, oy: -22, w: 56, h: 26, kind: 'ellipse' },
    shadow: { rx: 64, ry: 18, oy: -2, alpha: 0.16 },
    actions: [{ id: 'shake_sakura', label: 'Hứng cánh hoa', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_oak_sw',
    texture: 'tree_oak',
    label: 'Cây sồi góc Tây Nam',
    category: 'farm_object',
    x: 425,
    y: 1395,
    scale: 0.96,
    collider: { ox: -24, oy: -20, w: 48, h: 24, kind: 'ellipse' },
    shadow: { rx: 56, ry: 17, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Nghỉ mát dưới cây', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'tree_oak_ne',
    texture: 'tree_oak',
    label: 'Cây sồi góc Đông Bắc',
    category: 'farm_object',
    x: 2365,
    y: 265,
    scale: 1.04,
    collider: { ox: -24, oy: -20, w: 48, h: 24, kind: 'ellipse' },
    shadow: { rx: 60, ry: 18, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Nghỉ mát dưới cây', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'tree_sakura_east',
    texture: 'tree_sakura',
    label: 'Cây anh đào cánh đồng',
    category: 'farm_object',
    x: 2395,
    y: 665,
    scale: 1.0,
    collider: { ox: -26, oy: -22, w: 52, h: 26, kind: 'ellipse' },
    shadow: { rx: 58, ry: 17, oy: -2, alpha: 0.16 },
    actions: [{ id: 'shake_sakura', label: 'Ngắm hoa rơi', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_oak_se',
    texture: 'tree_oak',
    label: 'Cây sồi góc Đông Nam',
    category: 'farm_object',
    x: 2345,
    y: 1265,
    scale: 1.05,
    collider: { ox: -24, oy: -20, w: 48, h: 24, kind: 'ellipse' },
    shadow: { rx: 60, ry: 18, oy: -2, alpha: 0.18 },
    actions: [{ id: 'shake_tree', label: 'Rung lá cây', requiresPetMove: true, petAnim: 'jump' }],
  },
  {
    id: 'tree_fruit_east',
    texture: 'deco_fruit_tree',
    label: 'Cây cam ngọt',
    category: 'farm_object',
    x: 2215,
    y: 1410,
    scale: 0.78,
    collider: { ox: -22, oy: -18, w: 44, h: 20, kind: 'ellipse' },
    shadow: { rx: 56, ry: 17, oy: -2, alpha: 0.22 },
    actions: [{ id: 'shake_tree', label: 'Ngắm quả chín', requiresPetMove: true, petAnim: 'happy' }],
  },
  // ---- ORGANIC V0.9 BOTANICAL CLUSTERS & HORIZON FRAMING ----
  {
    id: 'tree_pine_nw',
    texture: 'tree_pine',
    label: 'Cây thông xanh',
    category: 'farm_object',
    x: 112,
    y: 235,
    scale: 0.9,
    collider: { ox: -22, oy: -18, w: 44, h: 22, kind: 'ellipse' },
    shadow: { rx: 52, ry: 16, oy: -2, alpha: 0.22 },
    actions: [{ id: 'shake_tree', label: 'Ngửi hương thông', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_pine_north_mid',
    texture: 'tree_pine',
    label: 'Cây thông đầu vườn',
    category: 'farm_object',
    x: 1218,
    y: 205,
    scale: 0.86,
    collider: { ox: -22, oy: -18, w: 44, h: 20, kind: 'ellipse' },
    shadow: { rx: 48, ry: 15, oy: -2, alpha: 0.2 },
    actions: [{ id: 'shake_tree', label: 'Ngửi hương thông', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_pine_ne',
    texture: 'tree_pine',
    label: 'Cây thông đồi Bắc',
    category: 'farm_object',
    x: 2235,
    y: 215,
    scale: 0.92,
    collider: { ox: -22, oy: -18, w: 44, h: 22, kind: 'ellipse' },
    shadow: { rx: 52, ry: 16, oy: -2, alpha: 0.22 },
    actions: [{ id: 'shake_tree', label: 'Ngửi hương thông', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'tree_pine_sw',
    texture: 'tree_pine',
    label: 'Cây thông bờ Tây',
    category: 'farm_object',
    x: 78,
    y: 1355,
    scale: 0.88,
    collider: { ox: -20, oy: -18, w: 40, h: 20, kind: 'ellipse' },
    shadow: { rx: 48, ry: 15, oy: -2, alpha: 0.22 },
    actions: [{ id: 'shake_tree', label: 'Nghỉ mát dưới tán thông', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'tree_fruit_west',
    texture: 'deco_fruit_tree',
    label: 'Cây cam cạnh nhà',
    category: 'farm_object',
    x: 342,
    y: 325,
    scale: 0.68,
    collider: { ox: -20, oy: -16, w: 40, h: 18, kind: 'ellipse' },
    shadow: { rx: 46, ry: 14, oy: -2, alpha: 0.2 },
    actions: [{ id: 'shake_tree', label: 'Ngắm quả chín', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_home',
    texture: 'nature_flower_cluster',
    label: 'Cụm hoa dại cạnh nhà',
    category: 'farm_object',
    x: 472,
    y: 422,
    scale: 0.52,
    shadow: { rx: 28, ry: 9, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_well',
    texture: 'nature_flower_cluster',
    label: 'Cụm hoa quanh giếng',
    category: 'farm_object',
    x: 1142,
    y: 405,
    scale: 0.48,
    shadow: { rx: 24, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_pond_n',
    texture: 'nature_flower_cluster',
    label: 'Cụm dương xỉ bờ hồ',
    category: 'farm_object',
    x: 158,
    y: 775,
    scale: 0.56,
    shadow: { rx: 30, ry: 9, oy: 0, alpha: 0.15 },
    actions: [{ id: 'sniff_flower', label: 'Ngắm hoa bờ hồ', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_pond_s',
    texture: 'nature_flower_cluster',
    label: 'Cụm hoa dại ven hồ',
    category: 'farm_object',
    x: 292,
    y: 1175,
    scale: 0.54,
    shadow: { rx: 28, ry: 9, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngắm hoa bờ hồ', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_gate_l',
    texture: 'nature_flower_cluster',
    label: 'Cụm hoa cổng trái',
    category: 'farm_object',
    x: 758,
    y: 1468,
    scale: 0.5,
    shadow: { rx: 26, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_gate_r',
    texture: 'nature_flower_cluster',
    label: 'Cụm hoa cổng phải',
    category: 'farm_object',
    x: 1152,
    y: 1468,
    scale: 0.5,
    shadow: { rx: 26, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'flower_cluster_farm',
    texture: 'nature_flower_cluster',
    label: 'Cụm hoa cạnh ruộng',
    category: 'farm_object',
    x: 1244,
    y: 1142,
    scale: 0.46,
    shadow: { rx: 22, ry: 7, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'hay_bale_barn',
    texture: 'prop_hay_bale',
    label: 'Bó rơm cạnh kho',
    category: 'farm_object',
    x: 2188,
    y: 1295,
    scale: 0.62,
    shadow: { rx: 38, ry: 12, oy: 0, alpha: 0.18 },
    actions: [{ id: 'sniff_flower', label: 'Chơi đùa quanh rơm', requiresPetMove: true, petAnim: 'play' }],
  },
  {
    id: 'bench_fountain_garden',
    texture: 'deco_bench_wood',
    label: 'Ghế gỗ ngắm đài phun',
    category: 'farm_object',
    x: 912,
    y: 742,
    scale: 0.6,
    shadow: { rx: 34, ry: 11, oy: 0, alpha: 0.18 },
    actions: [{ id: 'sit_tea', label: 'Ngồi nghỉ ngắm vườn', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'lantern_gate_left',
    texture: 'deco_lantern_garden',
    label: 'Đèn lồng cổng trái',
    category: 'farm_object',
    x: 842,
    y: 1468,
    scale: 0.84,
    collider: { ox: -14, oy: -12, w: 28, h: 16, kind: 'ellipse' },
    shadow: { rx: 16, ry: 6, oy: -1, alpha: 0.16 },
    actions: [{ id: 'sniff_flower', label: 'Ngắm đèn ấm', requiresPetMove: false }],
  },
  {
    id: 'lantern_gate_right',
    texture: 'deco_lantern_garden',
    label: 'Đèn lồng cổng phải',
    category: 'farm_object',
    x: 1078,
    y: 1468,
    scale: 0.84,
    collider: { ox: -14, oy: -12, w: 28, h: 16, kind: 'ellipse' },
    shadow: { rx: 16, ry: 6, oy: -1, alpha: 0.16 },
    actions: [{ id: 'sniff_flower', label: 'Ngắm đèn ấm', requiresPetMove: false }],
  },
  {
    id: 'bush_home_left',
    texture: 'nature_bush',
    label: 'Bụi hoa dại',
    category: 'farm_object',
    x: 410,
    y: 355,
    scale: 0.88,
    collider: { ox: -22, oy: -14, w: 44, h: 16, kind: 'ellipse' },
    shadow: { rx: 24, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'bush_pond_south',
    texture: 'nature_bush',
    label: 'Bụi hoa hồng phấn',
    category: 'farm_object',
    x: 545,
    y: 1185,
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
    x: 115,
    y: 1130,
    scale: 0.88,
    collider: { ox: -22, oy: -16, w: 44, h: 20, kind: 'ellipse' },
    shadow: { rx: 24, ry: 8, oy: 0, alpha: 0.16 },
    actions: [{ id: 'sniff_rock', label: 'Khám phá tảng đá', requiresPetMove: true, petAnim: 'sit' }],
  },
  {
    id: 'bush_farm_south',
    texture: 'nature_bush',
    label: 'Bụi hoa cạnh ruộng',
    category: 'farm_object',
    x: 1995,
    y: 1415,
    scale: 0.9,
    collider: { ox: -22, oy: -14, w: 44, h: 16, kind: 'ellipse' },
    shadow: { rx: 25, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
  {
    id: 'bush_barn_east',
    texture: 'nature_bush',
    label: 'Bụi hoa bên kho',
    category: 'farm_object',
    x: 2235,
    y: 1160,
    scale: 0.86,
    collider: { ox: -22, oy: -14, w: 44, h: 16, kind: 'ellipse' },
    shadow: { rx: 24, ry: 8, oy: 0, alpha: 0.14 },
    actions: [{ id: 'sniff_flower', label: 'Ngửi hoa thơm', requiresPetMove: true, petAnim: 'happy' }],
  },
];

/**
 * Interior house furniture defaults (mapped to DB decoration slots).
 */
export const HOUSE_DB_ITEM_MAP: Record<string, string> = {
  furn_sofa: 'deco_sofa_cloud',
  furn_table: 'deco_table_wood',
  furn_lamp: 'deco_lamp_moon',
  furn_bed: 'deco_bed_cozy',
  furn_wardrobe: 'deco_wardrobe_wood',
  furn_kitchen: 'deco_kitchen_mini',
  pet_bed_house: 'deco_pet_bed',
  indoor_bowl: 'deco_food_bowl',
  indoor_ball: 'deco_pet_ball',
};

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
    decorationSlot: 7,
    room: 'pet_room',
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
    decorationSlot: 8,
    room: 'pet_room',
    actions: [{ id: 'play_ball', label: 'Chơi ném bóng', requiresPetMove: true, petAnim: 'play', petActionType: 'play' }],
  },
];

export const DECORATION_TEXTURE_MAP: Record<string, string> = {
  deco_sofa_cloud: 'furn_sofa',
  deco_table_wood: 'furn_table',
  deco_lamp_moon: 'furn_lamp',
  deco_bed_cozy: 'furn_bed',
  deco_wardrobe_wood: 'furn_wardrobe',
  deco_kitchen_mini: 'furn_kitchen',
  deco_food_bowl: 'prop_food_bowl',
  deco_pet_ball: 'prop_ball',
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
