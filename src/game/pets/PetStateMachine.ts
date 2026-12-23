import type { PetAnimState } from '../core/types';
import type { PetSpecies } from '@/types/game';
import { getPetPersonality } from './petPersonality';

export interface PetAIContext {
  species?: PetSpecies;
  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  isSleeping: boolean;
  isMoving: boolean;
  isPlayerControlled: boolean;
  currentState: PetAnimState;
  timeInStateMs: number;
  /** Optional distance to the player's last tapped/hovered ground location. */
  playerDistancePx?: number | null;
}

export type PetAIDecision =
  | { type: 'none' }
  | { type: 'wander' }
  | { type: 'sit'; durationMs: number }
  | { type: 'sleep'; durationMs: number }
  | { type: 'seek_object'; objectId: string }
  | { type: 'happy_hop'; durationMs: number }
  | { type: 'sad'; durationMs: number }
  | { type: 'follow_player' };

/**
 * Pure Finite State Machine for autonomous cozy pet behavior.
 * Together Garden 2.5D:
 *   - Distinct species personality profiles (Shiba plays ball, Cat naps/scratches,
 *     Bunny hops near bushes, Fox explores nature, Panda eats/rests slowly,
 *     Dog greets & follows player).
 *   - Need-driven seeking (energy -> bed, hunger -> bowl, hygiene -> bath, low happiness -> sad/attention).
 *   - Zero external API calls, ultra-lightweight CPU budget suitable for mid-range mobile.
 */
export function decideNextPetBehavior(ctx: PetAIContext, rng: () => number = Math.random): PetAIDecision {
  if (ctx.isPlayerControlled || ctx.isMoving) {
    return { type: 'none' };
  }

  if (ctx.isSleeping) {
    if (ctx.currentState !== 'sleep') {
      return { type: 'sleep', durationMs: 8000 };
    }
    return { type: 'none' };
  }

  // Keep pet completely still while actively fishing
  if (ctx.currentState === 'fish') return { type: 'none' };

  const species: PetSpecies = ctx.species ?? 'cat';
  const profile = getPetPersonality(species);

  // Respect minimum rest time in non-idle animations before switching
  const sitRestMs = species === 'panda' ? 6200 : species === 'cat' ? 5600 : species === 'shiba' ? 3200 : 4500;
  if (ctx.currentState === 'idle' && ctx.timeInStateMs < (species === 'shiba' ? 1700 : species === 'panda' ? 3400 : 2400)) {
    return { type: 'none' };
  }
  if (ctx.currentState === 'sit' && ctx.timeInStateMs < sitRestMs) return { type: 'none' };
  if (ctx.currentState === 'happy' && ctx.timeInStateMs < 2200) return { type: 'none' };
  if (ctx.currentState === 'sad' && ctx.timeInStateMs < 3200) return { type: 'none' };
  if (ctx.currentState === 'bathe' && ctx.timeInStateMs < 4200) return { type: 'none' };
  if ((ctx.currentState === 'eat' || ctx.currentState === 'play' || ctx.currentState === 'petting' || ctx.currentState === 'jump') && ctx.timeInStateMs < 2600) {
    return { type: 'none' };
  }

  // 1. Need-driven organic behaviors (higher priority than personality whims)
  if (ctx.energy < 22 && rng() < 0.65) {
    return { type: 'seek_object', objectId: 'pet_bed_yard' };
  }
  if (ctx.hunger < 28 && rng() < 0.55) {
    return { type: 'seek_object', objectId: 'food_bowl' };
  }
  if (ctx.hygiene < 24 && rng() < 0.35) {
    return { type: 'seek_object', objectId: 'pet_bath' };
  }
  if (ctx.happiness < 28 && rng() < 0.5) {
    return { type: 'sad', durationMs: 3600 };
  }

  // 2. Gentle player proximity reaction (friendly species notice the player!)
  if (
    ctx.playerDistancePx != null &&
    ctx.playerDistancePx > 130 &&
    ctx.playerDistancePx < 480 &&
    (species === 'dog' || species === 'shiba') &&
    rng() < 0.35
  ) {
    return { type: 'follow_player' };
  }

  // 3. Weighted species personality roll
  const w = profile.weights;
  const total =
    w.wander +
    w.sit +
    w.ballPlay +
    w.happyHop +
    w.exploreNature +
    w.drinkWater +
    w.followPlayer;

  let cursor = rng() * total;
  if ((cursor -= w.wander) < 0) return { type: 'wander' };
  if ((cursor -= w.sit) < 0) return { type: 'sit', durationMs: sitRestMs + rng() * 2600 };
  if ((cursor -= w.ballPlay) < 0) return { type: 'seek_object', objectId: 'pet_ball' };
  if ((cursor -= w.happyHop) < 0) return { type: 'happy_hop', durationMs: 2200 };
  if ((cursor -= w.exploreNature) < 0) {
    const favorites = profile.favoriteObjects;
    const pick = favorites[Math.floor(rng() * favorites.length)] ?? 'tree_sakura_top';
    return { type: 'seek_object', objectId: pick };
  }
  if ((cursor -= w.drinkWater) < 0) return { type: 'seek_object', objectId: 'water_bowl' };
  return { type: 'follow_player' };
}
