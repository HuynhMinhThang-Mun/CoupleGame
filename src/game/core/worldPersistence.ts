import { HOUSE_HEIGHT, HOUSE_WIDTH, YARD_HEIGHT, YARD_WIDTH } from './worldConfig';
import type { Decoration, Pet } from '@/types/game';
import type { PetAnimState } from './types';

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

const VALID_PET_RESTORE_ACTIONS = new Set<PetAnimState>(['idle', 'sit', 'sleep', 'happy', 'sad']);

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

function normalizeDeg(deg: unknown): number {
  const n = toFiniteNumber(deg);
  if (n === null) return 0;
  return ((Math.round(n / 90) * 90) % 360 + 360) % 360;
}

export function resolveFurniturePosition(
  deco: Pick<Decoration, 'pos_x' | 'pos_y' | 'flipped' | 'rotation'> | undefined,
  fallbackX: number,
  fallbackY: number
): { x: number; y: number; flipped: boolean; rotation: number; hydrated: boolean } {
  const px = toFiniteNumber(deco?.pos_x);
  const py = toFiniteNumber(deco?.pos_y);
  const rotation = normalizeDeg(deco?.rotation);
  if (px === null || py === null) {
    return {
      x: clamp(fallbackX, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX),
      y: clamp(fallbackY, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY),
      flipped: Boolean(deco?.flipped),
      rotation,
      hydrated: false,
    };
  }
  return {
    x: Math.round(clamp(px, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX)),
    y: Math.round(clamp(py, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY)),
    flipped: Boolean(deco?.flipped),
    rotation,
    hydrated: true,
  };
}

export function resolvePetSpawnPosition(
  pet: Pick<Pet, 'world_scene' | 'world_x' | 'world_y' | 'facing' | 'current_action' | 'is_sleeping'>,
  targetScene: 'yard' | 'house',
  fallbackX: number,
  fallbackY: number
): {
  x: number;
  y: number;
  facing: 'left' | 'right' | 'up' | 'down';
  action: PetAnimState;
  hydrated: boolean;
} {
  const bounds = targetScene === 'house' ? HOUSE_PET_BOUNDS : YARD_PET_BOUNDS;
  const facing: 'left' | 'right' | 'up' | 'down' =
    pet.facing === 'left' || pet.facing === 'right' || pet.facing === 'up' || pet.facing === 'down'
      ? pet.facing
      : 'right';

  const rawAct = (pet.current_action ?? '') as PetAnimState;
  const action: PetAnimState = pet.is_sleeping
    ? 'sleep'
    : VALID_PET_RESTORE_ACTIONS.has(rawAct)
      ? rawAct
      : 'idle';

  const px = toFiniteNumber(pet.world_x);
  const py = toFiniteNumber(pet.world_y);
  if (pet.world_scene !== targetScene || px === null || py === null) {
    return {
      x: Math.round(clamp(fallbackX, bounds.minX, bounds.maxX)),
      y: Math.round(clamp(fallbackY, bounds.minY, bounds.maxY)),
      facing,
      action,
      hydrated: false,
    };
  }
  return {
    x: Math.round(clamp(px, bounds.minX, bounds.maxX)),
    y: Math.round(clamp(py, bounds.minY, bounds.maxY)),
    facing,
    action,
    hydrated: true,
  };
}

/**
 * Determines which scene should open on initial app load/reload based on
 * persisted pet scene state (defaults safely to 'yard').
 */
export function resolveInitialWorldScene(pets: ReadonlyArray<Pick<Pet, 'world_scene'>>): 'yard' | 'house' {
  if (pets.length === 0) return 'yard';
  // If every pet (or the primary pet) was last saved inside the house, resume inside HouseScene!
  return pets[0]?.world_scene === 'house' ? 'house' : 'yard';
}
