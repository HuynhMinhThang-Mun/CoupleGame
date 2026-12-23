/**
 * Together Garden — Independent 2.5D Isometric Coordinate Transformation Layer
 *
 * Pure TypeScript module (zero Phaser dependency) so every transform is
 * mathematically reversible and 100% unit-testable.
 *
 * Coordinate spaces:
 *   1. Logical World (Cartesian): The canonical map space (e.g. 0..YARD_WIDTH, 0..YARD_HEIGHT)
 *      used by Supabase persistence (`world_x`, `world_y`), NavigationGrid A*, and gameplay rules.
 *      Existing database records are NEVER silently mutated or reinterpreted.
 *   2. Isometric Space: Diamond-projected 2.5D ground coordinates using a 2:1 isometric ratio.
 *   3. Screen Space: CSS pixel coordinates inside the active Phaser camera viewport.
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface IsometricConfig {
  /** Logical world width corresponding to one isometric tile along X. */
  tileWidth: number;
  /** Projected isometric tile height (typically tileWidth / 2 for 2:1 iso). */
  tileHeight: number;
  /** Origin offset applied when projecting logical coordinates to iso world coordinates. */
  originX: number;
  originY: number;
}

export const DEFAULT_ISO_CONFIG: Readonly<IsometricConfig> = {
  tileWidth: 64,
  tileHeight: 32,
  originX: 0,
  originY: 0,
};

/**
 * Explicit rendering depth layers to prevent sprite overlap and guarantee
 * true 2.5D foreground/midground/background occlusion.
 */
export const DEPTH_LAYERS = {
  TERRAIN_BASE: -1000,
  TERRAIN_TERRACE: -900,
  WATER_DEEP: -820,
  WATER_FISH: -780,
  WATER_RIPPLES: -740,
  GROUND_PATHS: -680,
  GRID_OVERLAY: -620,
  GROUND_DECOR: -560,
  PEN_HABITAT: -400,
  SHADOWS_OFFSET: -12,
  MIDGROUND_MIN: 0,
  CANOPY_OCCLUSION_BONUS: 18,
  PARTICLES_ABOVE: 85,
  HUD_WORLD_BADGE: 120,
  DRAG_PREVIEW: 3600,
  WEATHER_OVERLAY: 3800,
} as const;

/**
 * Converts Cartesian (logical/grid) coordinates into 2:1 Isometric projection.
 * Formula:
 *   isoX = (x - y) * 0.5 * (tileWidth / tileHeight) * ... -> simplified using tile ratios:
 *   Wait: using normalized tile units so `isometricToCartesian(cartesianToIsometric(p))` === p exactly!
 *
 * With (u, v) = (x / tileWidth, y / tileWidth):
 *   isoX = originX + (u - v) * (tileWidth / 2) = originX + (x - y) * 0.5
 *   isoY = originY + (u + v) * (tileHeight / 2) = originY + (x + y) * 0.5 * (tileHeight / tileWidth)
 */
export function cartesianToIsometric(
  point: Point2D,
  config: IsometricConfig = DEFAULT_ISO_CONFIG
): Point2D {
  const ratio = config.tileHeight / config.tileWidth;
  return {
    x: config.originX + (point.x - point.y) * 0.5,
    y: config.originY + (point.x + point.y) * 0.5 * ratio,
  };
}

/**
 * Exact inverse of `cartesianToIsometric()`.
 */
export function isometricToCartesian(
  isoPoint: Point2D,
  config: IsometricConfig = DEFAULT_ISO_CONFIG
): Point2D {
  const ratio = config.tileHeight / config.tileWidth;
  const dx = isoPoint.x - config.originX;
  const dy = (isoPoint.y - config.originY) / ratio;
  return {
    x: dx + dy,
    y: dy - dx,
  };
}

/**
 * Camera state snapshot needed for pure, testable world <-> screen projection.
 */
export interface CameraTransform {
  scrollX: number;
  scrollY: number;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
}

/**
 * Converts world coordinates into viewport screen pixel coordinates.
 * Mirrors Phaser Camera's zoom-around-center transform exactly.
 */
export function worldToScreen(worldPoint: Point2D, camera: CameraTransform): Point2D {
  const cx = camera.scrollX + camera.viewportWidth * 0.5;
  const cy = camera.scrollY + camera.viewportHeight * 0.5;
  return {
    x: (worldPoint.x - cx) * camera.zoom + camera.viewportWidth * 0.5,
    y: (worldPoint.y - cy) * camera.zoom + camera.viewportHeight * 0.5,
  };
}

/**
 * Converts viewport screen pixel coordinates into world coordinates.
 * Exact inverse of `worldToScreen()`.
 */
export function screenToWorld(screenPoint: Point2D, camera: CameraTransform): Point2D {
  const cx = camera.scrollX + camera.viewportWidth * 0.5;
  const cy = camera.scrollY + camera.viewportHeight * 0.5;
  return {
    x: (screenPoint.x - camera.viewportWidth * 0.5) / camera.zoom + cx,
    y: (screenPoint.y - camera.viewportHeight * 0.5) / camera.zoom + cy,
  };
}

/**
 * Converts continuous logical coordinates to integer isometric tile indices.
 */
export function worldToIsoTile(
  point: Point2D,
  config: IsometricConfig = DEFAULT_ISO_CONFIG
): { col: number; row: number } {
  return {
    col: Math.floor(point.x / config.tileWidth),
    row: Math.floor(point.y / config.tileWidth),
  };
}

/**
 * Converts integer isometric tile indices back to the center of that tile in logical space.
 */
export function isoTileToWorld(
  col: number,
  row: number,
  config: IsometricConfig = DEFAULT_ISO_CONFIG
): Point2D {
  return {
    x: (col + 0.5) * config.tileWidth,
    y: (row + 0.5) * config.tileWidth,
  };
}

/**
 * Snaps a world point onto the nearest isometric diamond grid center.
 * Used during Free Build ghost placement for crisp 2.5D alignment.
 */
export function snapToIsoGrid(
  point: Point2D,
  gridSize = 32
): Point2D {
  const u = point.x + point.y * 2;
  const v = point.y * 2 - point.x;
  const su = Math.round(u / (gridSize * 2)) * (gridSize * 2);
  const sv = Math.round(v / (gridSize * 2)) * (gridSize * 2);
  return {
    x: (su - sv) * 0.5,
    y: (su + sv) * 0.25,
  };
}

/**
 * Legacy compatibility mapping layer:
 * Preserves existing Supabase `world_x` / `world_y` values verbatim without any
 * silent coordinate shift or destructive migration.
 */
export function legacyToLogical(point: Point2D): Point2D {
  return { x: Math.round(point.x), y: Math.round(point.y) };
}

export function logicalToLegacy(point: Point2D): Point2D {
  return { x: Math.round(point.x), y: Math.round(point.y) };
}

/**
 * Computes a deterministic 2.5D depth sorting key based on ground anchor (foot) position.
 * Objects further south (larger Y) render in front of objects further north.
 * Small horizontal tie-breaker (`x * 0.001`) prevents Z-fighting on exact same row.
 */
export function computeIsoDepth(
  footX: number,
  footY: number,
  layerOffset = 0
): number {
  return footY + footX * 0.001 + layerOffset;
}

/**
 * Determines whether a moving entity (e.g. a pet) is standing behind a tall
 * occluding structure/tree canopy so the renderer can keep occlusion natural
 * or gently fade the canopy for readability.
 */
export interface OccluderRect {
  id: string;
  anchorX: number;
  anchorY: number;
  halfWidth: number;
  height: number;
}

export function isEntityBehindOccluder(entity: Point2D, occluder: OccluderRect): boolean {
  if (entity.y >= occluder.anchorY - 6) return false;
  if (entity.y < occluder.anchorY - occluder.height) return false;
  return Math.abs(entity.x - occluder.anchorX) <= occluder.halfWidth;
}

/**
 * Builds the 4 vertices of a 2:1 isometric diamond centered at `(cx, cy)`.
 */
export function getIsoDiamondVertices(
  cx: number,
  cy: number,
  width: number,
  height: number
): [Point2D, Point2D, Point2D, Point2D] {
  const hw = width * 0.5;
  const hh = height * 0.5;
  return [
    { x: cx, y: cy - hh }, // top
    { x: cx + hw, y: cy }, // right
    { x: cx, y: cy + hh }, // bottom
    { x: cx - hw, y: cy }, // left
  ];
}
