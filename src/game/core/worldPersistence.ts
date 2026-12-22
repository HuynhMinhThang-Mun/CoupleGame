import { HOUSE_HEIGHT, HOUSE_WIDTH, YARD_HEIGHT, YARD_WIDTH } from './worldConfig';
import type { Decoration, Pet } from '@/types/game';

export const HOUSE_FURNITURE_BOUNDS = {
  minX: 135,
  maxX: HOUSE_WIDTH - 135,
  minY: 255,
  maxY: HOUSE_HEIGHT - 105,
} as const;

export const HOUSE_PET_BOUNDS = {
  minX: 120,
  maxX: HOUSE_WIDTH - 120,
  minY: 240,
  maxY: HOUSE_HEIGHT - 90,
} as const;

export const YARD_PET_BOUNDS = {
  minX: 80,
  maxX: YARD_WIDTH - 80,
  minY: 140,
  maxY: YARD_HEIGHT - 80,
} as const;

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function resolveFurniturePosition(
  deco: Pick<Decoration, 'pos_x' | 'pos_y' | 'flipped'> | undefined,
  fallbackX: number,
  fallbackY: number
): { x: number; y: number; flipped: boolean; hydrated: boolean } {
  const px = toFiniteNumber(deco?.pos_x);
  const py = toFiniteNumber(deco?.pos_y);
  if (px === null || py === null) {
    return {
      x: clamp(fallbackX, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX),
      y: clamp(fallbackY, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY),
      flipped: Boolean(deco?.flipped),
      hydrated: false,
    };
  }
  return {
    x: Math.round(clamp(px, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX)),
    y: Math.round(clamp(py, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY)),
    flipped: Boolean(deco?.flipped),
    hydrated: true,
  };
}

export function resolvePetSpawnPosition(
  pet: Pick<Pet, 'world_scene' | 'world_x' | 'world_y' | 'facing'>,
  targetScene: 'yard' | 'house',
  fallbackX: number,
  fallbackY: number
): { x: number; y: number; facing: 'left' | 'right' | 'up' | 'down'; hydrated: boolean } {
  const bounds = targetScene === 'house' ? HOUSE_PET_BOUNDS : YARD_PET_BOUNDS;
  const facing: 'left' | 'right' | 'up' | 'down' =
    pet.facing === 'left' || pet.facing === 'right' || pet.facing === 'up' || pet.facing === 'down'
      ? pet.facing
      : 'right';

  const px = toFiniteNumber(pet.world_x);
  const py = toFiniteNumber(pet.world_y);
  if (pet.world_scene !== targetScene || px === null || py === null) {
    return {
      x: Math.round(clamp(fallbackX, bounds.minX, bounds.maxX)),
      y: Math.round(clamp(fallbackY, bounds.minY, bounds.maxY)),
      facing,
      hydrated: false,
    };
  }
  return {
    x: Math.round(clamp(px, bounds.minX, bounds.maxX)),
    y: Math.round(clamp(py, bounds.minY, bounds.maxY)),
    facing,
    hydrated: true,
  };
}
