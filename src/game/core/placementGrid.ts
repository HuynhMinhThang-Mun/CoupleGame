/**
 * Together Garden v0.6.0 — Free Building Placement & Grid Snapping Engine
 *
 * Pure geometry & collision helpers shared between YardScene, HouseScene,
 * Demo Mode, and unit tests.
 *   - 32px grid snapping
 *   - Rotation-aware footprint swapping
 *   - Strict bounds checking (cannot place outside map)
 *   - Non-overlap checking against static exclusions (pond, house, farm plots)
 *     and every other placed world building
 */

import { FARM_PLOT_COORDS, YARD_HEIGHT, YARD_POND, YARD_WIDTH } from './worldConfig';

export const PLACEMENT_GRID_SIZE = 32;

export type WorldBuildingCategory = 'factory' | 'pen' | 'decor';
export type WorldBuildingStatus = 'placed' | 'inventory';

export interface WorldBuildingItem {
  id: string;
  buildingKey: string;
  nameVi: string;
  category: WorldBuildingCategory;
  texture: string;
  status: WorldBuildingStatus;
  worldX: number;
  worldY: number;
  footprintW: number;
  footprintH: number;
  rotation: number; // 0 | 90 | 180 | 270
  flipped: boolean;
  level: number;
  essential?: boolean; // starter buildings cannot be deleted
}

export interface Rect {
  id: string;
  x: number; // center x
  y: number; // center y
  w: number;
  h: number;
}

export function snapToGrid(value: number, gridSize = PLACEMENT_GRID_SIZE): number {
  return Math.round(value / gridSize) * gridSize;
}

export function normalizeRotation(deg: number): number {
  const r = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  return r;
}

export function getRotatedFootprint(w: number, h: number, rotation: number): { w: number; h: number } {
  const rot = normalizeRotation(rotation);
  if (rot === 90 || rot === 270) {
    return { w: h, h: w };
  }
  return { w, h };
}

export function rectsOverlap(a: Rect, b: Rect, padding = 6): boolean {
  const aw = a.w * 0.5 + padding;
  const ah = a.h * 0.5 + padding;
  const bw = b.w * 0.5 + padding;
  const bh = b.h * 0.5 + padding;
  return Math.abs(a.x - b.x) < aw + bw && Math.abs(a.y - b.y) < ah + bh;
}

/**
 * Computes static forbidden zones in YardScene where buildings may NOT be placed
 * (house courtyard, pond, delivery road, and 4x4 crop plot bed).
 */
export function getYardStaticExclusions(): Rect[] {
  const firstPlot = FARM_PLOT_COORDS[0]!;
  const lastPlot = FARM_PLOT_COORDS[FARM_PLOT_COORDS.length - 1]!;
  const cropCx = (firstPlot.x + lastPlot.x) * 0.5;
  const cropCy = (firstPlot.y + lastPlot.y) * 0.5;
  const cropW = lastPlot.x - firstPlot.x + 128;
  const cropH = lastPlot.y - firstPlot.y + 104;

  return [
    { id: 'house_main', x: 690, y: 350, w: 340, h: 210 },
    { id: 'mailbox_front', x: 922, y: 440, w: 58, h: 48 },
    { id: 'well_garden', x: 1085, y: 360, w: 96, h: 68 },
    { id: 'picnic_table', x: 775, y: 685, w: 120, h: 56 },
    { id: 'bench_fountain_garden', x: 912, y: 742, w: 88, h: 48 },
    { id: 'pond', x: YARD_POND.x + YARD_POND.w * 0.5, y: YARD_POND.y + YARD_POND.h * 0.5, w: YARD_POND.w + 48, h: YARD_POND.h + 40 },
    { id: 'crop_grid', x: cropCx, y: cropCy, w: cropW, h: cropH },
    { id: 'order_board', x: 815, y: 1090, w: 120, h: 96 },
    { id: 'market_stall', x: 1110, y: 1090, w: 165, h: 95 },
    { id: 'delivery_truck', x: 960, y: 1272, w: 220, h: 96 },
    { id: 'main_gate', x: 960, y: 1495, w: 210, h: 110 },
    { id: 'country_road', x: YARD_WIDTH * 0.5, y: 1635, w: YARD_WIDTH, h: 165 },
    { id: 'barn_storage', x: 2070, y: 1185, w: 210, h: 155 },
    { id: 'farm_tool_station', x: 1320, y: 1200, w: 108, h: 92 },
    { id: 'farm_storage', x: 1320, y: 1350, w: 84, h: 68 },
    { id: 'pet_bath', x: 245, y: 470, w: 112, h: 86 },
    { id: 'scratch_post', x: 155, y: 602, w: 56, h: 46 },
    { id: 'pet_bed_yard', x: 295, y: 640, w: 84, h: 48 },
    { id: 'food_bowl', x: 418, y: 560, w: 56, h: 36 },
    { id: 'water_bowl', x: 488, y: 560, w: 52, h: 36 },
    { id: 'pet_ball', x: 545, y: 670, w: 48, h: 36 },
  ];
}

export interface PlacementValidation {
  valid: boolean;
  snappedX: number;
  snappedY: number;
  reason?: string;
}

export function validateBuildingPlacement(params: {
  x: number;
  y: number;
  footprintW: number;
  footprintH: number;
  rotation: number;
  ignoreId?: string;
  placedBuildings: WorldBuildingItem[];
  mapWidth?: number;
  mapHeight?: number;
  margin?: number;
  staticExclusions?: Rect[];
}): PlacementValidation {
  const mapW = params.mapWidth ?? YARD_WIDTH;
  const mapH = params.mapHeight ?? YARD_HEIGHT;
  const margin = params.margin ?? 48;
  const fp = getRotatedFootprint(params.footprintW, params.footprintH, params.rotation);

  const snappedX = snapToGrid(params.x);
  const snappedY = snapToGrid(params.y);

  // 1. Out of map bounds
  if (
    snappedX - fp.w * 0.5 < margin ||
    snappedX + fp.w * 0.5 > mapW - margin ||
    snappedY - fp.h * 0.5 < margin ||
    snappedY + fp.h * 0.5 > mapH - margin
  ) {
    return {
      valid: false,
      snappedX,
      snappedY,
      reason: 'Không thể đặt ra ngoài ranh giới nông trại!',
    };
  }

  const candidate: Rect = { id: params.ignoreId ?? 'candidate', x: snappedX, y: snappedY, w: fp.w, h: fp.h };

  // 2. Static exclusions (house, pond, plots, market, order board)
  const exclusions = params.staticExclusions ?? getYardStaticExclusions();
  for (const ex of exclusions) {
    if (rectsOverlap(candidate, ex, 8)) {
      return {
        valid: false,
        snappedX,
        snappedY,
        reason: 'Vị trí đang chạm công trình cố định hoặc ao nước!',
      };
    }
  }

  // 3. Overlap with other placed buildings
  for (const b of params.placedBuildings) {
    if (b.status !== 'placed' || b.id === params.ignoreId) continue;
    const bfp = getRotatedFootprint(b.footprintW, b.footprintH, b.rotation);
    const other: Rect = { id: b.id, x: b.worldX, y: b.worldY, w: bfp.w, h: bfp.h };
    if (rectsOverlap(candidate, other, 8)) {
      return {
        valid: false,
        snappedX,
        snappedY,
        reason: `Đang chồng lên "${b.nameVi}"!`,
      };
    }
  }

  return { valid: true, snappedX, snappedY };
}

/**
 * Finds the nearest valid 32px-snapped position around (startX, startY) so newly
 * placed buildings from inventory never spawn overlapping a pond, bench, or pen.
 */
export function findNearestValidPlacement(params: {
  startX: number;
  startY: number;
  footprintW: number;
  footprintH: number;
  rotation: number;
  ignoreId?: string;
  placedBuildings: WorldBuildingItem[];
  mapWidth?: number;
  mapHeight?: number;
  margin?: number;
  staticExclusions?: Rect[];
  maxRings?: number;
}): { x: number; y: number; valid: boolean } {
  const baseCheck = validateBuildingPlacement({
    x: params.startX,
    y: params.startY,
    footprintW: params.footprintW,
    footprintH: params.footprintH,
    rotation: params.rotation,
    ignoreId: params.ignoreId,
    placedBuildings: params.placedBuildings,
    mapWidth: params.mapWidth,
    mapHeight: params.mapHeight,
    margin: params.margin,
    staticExclusions: params.staticExclusions,
  });
  if (baseCheck.valid) {
    return { x: baseCheck.snappedX, y: baseCheck.snappedY, valid: true };
  }

  const maxRings = params.maxRings ?? 14;
  for (let r = 1; r <= maxRings; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = baseCheck.snappedX + dx * PLACEMENT_GRID_SIZE;
        const ty = baseCheck.snappedY + dy * PLACEMENT_GRID_SIZE;
        const check = validateBuildingPlacement({
          x: tx,
          y: ty,
          footprintW: params.footprintW,
          footprintH: params.footprintH,
          rotation: params.rotation,
          ignoreId: params.ignoreId,
          placedBuildings: params.placedBuildings,
          mapWidth: params.mapWidth,
          mapHeight: params.mapHeight,
          margin: params.margin,
          staticExclusions: params.staticExclusions,
        });
        if (check.valid) {
          return { x: check.snappedX, y: check.snappedY, valid: true };
        }
      }
    }
  }
  return { x: baseCheck.snappedX, y: baseCheck.snappedY, valid: false };
}

/**
 * Catalog of buildable free-placement items for the Shop & Build Inventory.
 */
export interface BuildableCatalogDef {
  buildingKey: string;
  nameVi: string;
  emoji: string;
  category: WorldBuildingCategory;
  texture: string;
  cost: number;
  unlockLevel: number;
  footprintW: number;
  footprintH: number;
  scale: number;
  descriptionVi: string;
  essential?: boolean;
}

export const BUILDABLE_CATALOG: BuildableCatalogDef[] = [
  // Pens (footprints match SQL 0013 buy_world_building & createStarterWorldBuildings)
  { buildingKey: 'chicken_coop', nameVi: 'Chuồng Gà & Vịt', emoji: '🐔', category: 'pen', texture: 'prop_coop', cost: 0, unlockLevel: 1, footprintW: 256, footprintH: 160, scale: 0.9, descriptionVi: 'Khu nuôi gà & vịt đẻ trứng tươi.', essential: true },
  { buildingKey: 'cow_pasture', nameVi: 'Bãi Cỏ Bò Sữa', emoji: '🐄', category: 'pen', texture: 'prop_cow_barn', cost: 1000, unlockLevel: 2, footprintW: 256, footprintH: 160, scale: 0.85, descriptionVi: 'Bãi cỏ riêng cho đàn bò cho sữa.', essential: false },
  { buildingKey: 'sheep_pasture', nameVi: 'Bãi Cỏ Cừu & Dê', emoji: '🐑', category: 'pen', texture: 'prop_hay_bale', cost: 1400, unlockLevel: 3, footprintW: 256, footprintH: 160, scale: 0.9, descriptionVi: 'Bãi cỏ êm ái nuôi cừu lấy len & dê lấy sữa.', essential: false },
  { buildingKey: 'pig_pasture', nameVi: 'Chuồng Heo Hồng', emoji: '🐷', category: 'pen', texture: 'prop_barn', cost: 1800, unlockLevel: 4, footprintW: 256, footprintH: 160, scale: 0.85, descriptionVi: 'Chuồng riêng cho heo hồng sản xuất thịt tươi.', essential: false },
  // Factories (footprints match SQL 0013 buy_world_building & createStarterWorldBuildings)
  { buildingKey: 'feed_mill', nameVi: 'Máy Xay Cám', emoji: '🌾', category: 'factory', texture: 'factory_feed_mill', cost: 0, unlockLevel: 1, footprintW: 128, footprintH: 96, scale: 0.94, descriptionVi: 'Xay lúa mì/ngô/đậu nành/củ cải thành cám vật nuôi & bột mì.', essential: true },
  { buildingKey: 'bakery', nameVi: 'Lò Bánh Mì', emoji: '🥐', category: 'factory', texture: 'factory_bakery', cost: 1000, unlockLevel: 2, footprintW: 128, footprintH: 96, scale: 0.92, descriptionVi: 'Nướng bánh mì, bánh quy thú cưng & bánh kem dâu.', essential: false },
  { buildingKey: 'dairy', nameVi: 'Xưởng Sữa', emoji: '🧀', category: 'factory', texture: 'factory_dairy', cost: 1500, unlockLevel: 3, footprintW: 128, footprintH: 96, scale: 0.92, descriptionVi: 'Làm bơ thơm, phô mai & sữa ấm cho thú cưng.', essential: false },
  { buildingKey: 'jam', nameVi: 'Xưởng Mứt & Đường', emoji: '🍓', category: 'factory', texture: 'factory_jam', cost: 2000, unlockLevel: 4, footprintW: 128, footprintH: 96, scale: 0.92, descriptionVi: 'Nấu đường mía, mứt dâu, nước ép & súp đặc biệt.', essential: false },
  // Free-placement garden decor
  { buildingKey: 'deco_bench_wood', nameVi: 'Ghế Gỗ Công Viên', emoji: '🪑', category: 'decor', texture: 'deco_bench_wood', cost: 120, unlockLevel: 1, footprintW: 88, footprintH: 56, scale: 0.9, descriptionVi: 'Đặt tự do ở mọi góc vườn.' },
  { buildingKey: 'deco_lantern_garden', nameVi: 'Đèn Lồng Vườn', emoji: '🏮', category: 'decor', texture: 'deco_lantern_garden', cost: 90, unlockLevel: 1, footprintW: 64, footprintH: 56, scale: 0.92, descriptionVi: 'Thắp sáng lối đi nông trại.' },
  { buildingKey: 'deco_flower_bed', nameVi: 'Bồn Hoa Pastel', emoji: '🌷', category: 'decor', texture: 'deco_flower_bed', cost: 70, unlockLevel: 1, footprintW: 88, footprintH: 64, scale: 0.92, descriptionVi: 'Làm rực rỡ khoảng sân chung.' },
  { buildingKey: 'deco_fruit_tree', nameVi: 'Cây Cam Ngọt', emoji: '🍊', category: 'decor', texture: 'deco_fruit_tree', cost: 110, unlockLevel: 1, footprintW: 80, footprintH: 64, scale: 0.92, descriptionVi: 'Cây ăn trái trĩu quả.' },
  { buildingKey: 'deco_arch_flower', nameVi: 'Cổng Hoa Anh Đào', emoji: '🌸', category: 'decor', texture: 'deco_arch_flower', cost: 220, unlockLevel: 2, footprintW: 110, footprintH: 68, scale: 0.88, descriptionVi: 'Cổng hoa lãng mạn đón chào.' },
  { buildingKey: 'deco_fountain', nameVi: 'Đài Phun Nước Tim', emoji: '⛲', category: 'decor', texture: 'deco_fountain', cost: 240, unlockLevel: 2, footprintW: 100, footprintH: 88, scale: 0.94, descriptionVi: 'Đài phun nước tình yêu.' },
  { buildingKey: 'deco_swing', nameVi: 'Xích Đu Đôi', emoji: '💕', category: 'decor', texture: 'deco_swing', cost: 190, unlockLevel: 2, footprintW: 96, footprintH: 72, scale: 0.9, descriptionVi: 'Xích đu gỗ bên hồ sen.' },
  { buildingKey: 'deco_tent', nameVi: 'Lều Cắm Trại Đôi', emoji: '⛺', category: 'decor', texture: 'deco_tent', cost: 220, unlockLevel: 3, footprintW: 120, footprintH: 96, scale: 0.95, descriptionVi: 'Góc glamping cuối tuần cực chill.' },
];

export function getBuildableDef(buildingKey: string): BuildableCatalogDef | undefined {
  return BUILDABLE_CATALOG.find((b) => b.buildingKey === buildingKey);
}

/**
 * Default starter world buildings (non-overlapping, cleanly laid out in YardScene).
 * Used for fresh Demo Mode AND as backfill blueprint for SQL migration 0011.
 */
export function createStarterWorldBuildings(): WorldBuildingItem[] {
  return [
    // 4 spacious distinct Animal Pens (East-North rolling pasture, wide lanes between every paddock!)
    { id: 'wb-pen-chicken', buildingKey: 'chicken_coop', nameVi: 'Chuồng Gà & Vịt', category: 'pen', texture: 'prop_coop', status: 'placed', worldX: 1440, worldY: 304, footprintW: 256, footprintH: 160, rotation: 0, flipped: false, level: 1, essential: true },
    { id: 'wb-pen-cow', buildingKey: 'cow_pasture', nameVi: 'Bãi Cỏ Bò Sữa', category: 'pen', texture: 'prop_cow_barn', status: 'placed', worldX: 1920, worldY: 304, footprintW: 256, footprintH: 160, rotation: 0, flipped: false, level: 1, essential: true },
    { id: 'wb-pen-sheep', buildingKey: 'sheep_pasture', nameVi: 'Bãi Cỏ Cừu & Dê', category: 'pen', texture: 'prop_hay_bale', status: 'placed', worldX: 1440, worldY: 576, footprintW: 256, footprintH: 160, rotation: 0, flipped: false, level: 1, essential: true },
    { id: 'wb-pen-pig', buildingKey: 'pig_pasture', nameVi: 'Chuồng Heo Hồng', category: 'pen', texture: 'prop_barn', status: 'placed', worldX: 1920, worldY: 576, footprintW: 256, footprintH: 160, rotation: 0, flipped: false, level: 1, essential: true },
    // 4 Artisan Factories spaced gracefully on the flagstone plaza (y = 864)
    { id: 'wb-fac-feed', buildingKey: 'feed_mill', nameVi: 'Máy Xay Cám', category: 'factory', texture: 'factory_feed_mill', status: 'placed', worldX: 1440, worldY: 864, footprintW: 128, footprintH: 96, rotation: 0, flipped: false, level: 1, essential: true },
    { id: 'wb-fac-bakery', buildingKey: 'bakery', nameVi: 'Lò Bánh Mì', category: 'factory', texture: 'factory_bakery', status: 'placed', worldX: 1696, worldY: 864, footprintW: 128, footprintH: 96, rotation: 0, flipped: false, level: 1, essential: true },
    { id: 'wb-fac-dairy', buildingKey: 'dairy', nameVi: 'Xưởng Sữa', category: 'factory', texture: 'factory_dairy', status: 'placed', worldX: 1952, worldY: 864, footprintW: 128, footprintH: 96, rotation: 0, flipped: false, level: 1, essential: true },
    { id: 'wb-fac-jam', buildingKey: 'jam', nameVi: 'Xưởng Mứt & Đường', category: 'factory', texture: 'factory_jam', status: 'placed', worldX: 2208, worldY: 864, footprintW: 128, footprintH: 96, rotation: 0, flipped: false, level: 1, essential: true },
    // Starter free-placed garden decor framing cozy viewpoints
    { id: 'wb-deco-fountain', buildingKey: 'deco_fountain', nameVi: 'Đài Phun Nước Tim', category: 'decor', texture: 'deco_fountain', status: 'placed', worldX: 1024, worldY: 864, footprintW: 96, footprintH: 88, rotation: 0, flipped: false, level: 1 },
    { id: 'wb-deco-flowers', buildingKey: 'deco_flower_bed', nameVi: 'Bồn Hoa Pastel', category: 'decor', texture: 'deco_flower_bed', status: 'placed', worldX: 1088, worldY: 576, footprintW: 88, footprintH: 64, rotation: 0, flipped: false, level: 1 },
  ];
}
