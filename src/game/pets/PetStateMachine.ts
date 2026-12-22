import type { PetAnimState } from '../core/types';

export interface PetAIContext {
  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  isSleeping: boolean;
  isMoving: boolean;
  isPlayerControlled: boolean;
  currentState: PetAnimState;
  timeInStateMs: number;
}

export type PetAIDecision =
  | { type: 'none' }
  | { type: 'wander' }
  | { type: 'sit'; durationMs: number }
  | { type: 'sleep'; durationMs: number }
  | { type: 'seek_object'; objectId: string }
  | { type: 'happy_hop'; durationMs: number }
  | { type: 'sad'; durationMs: number };

/**
 * Pure Finite State Machine for autonomous cozy pet idle behavior.
 * Zero external API calls, super lightweight CPU budget, natural rhythms.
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
  // Respect minimum rest time in non-idle animations before switching
  if (ctx.currentState === 'idle' && ctx.timeInStateMs < 2400) return { type: 'none' };
  if (ctx.currentState === 'sit' && ctx.timeInStateMs < 4800) return { type: 'none' };
  if (ctx.currentState === 'happy' && ctx.timeInStateMs < 2200) return { type: 'none' };
  if (ctx.currentState === 'sad' && ctx.timeInStateMs < 3200) return { type: 'none' };
  if (ctx.currentState === 'bathe' && ctx.timeInStateMs < 4200) return { type: 'none' };
  if ((ctx.currentState === 'eat' || ctx.currentState === 'play' || ctx.currentState === 'petting' || ctx.currentState === 'jump') && ctx.timeInStateMs < 2600) {
    return { type: 'none' };
  }

  // Need-driven organic behaviors
  if (ctx.energy < 22 && rng() < 0.65) {
    return { type: 'seek_object', objectId: 'pet_bed_yard' };
  }
  if (ctx.hunger < 28 && rng() < 0.55) {
    return { type: 'seek_object', objectId: 'food_bowl' };
  }
  if (ctx.happiness < 28 && rng() < 0.5) {
    return { type: 'sad', durationMs: 3600 };
  }

  const roll = rng();
  if (roll < 0.42) {
    return { type: 'wander' };
  }
  if (roll < 0.66) {
    return { type: 'sit', durationMs: 4500 + rng() * 3000 };
  }
  if (roll < 0.80) {
    return { type: 'seek_object', objectId: 'pet_ball' };
  }
  if (roll < 0.92) {
    return { type: 'happy_hop', durationMs: 2200 };
  }
  return { type: 'seek_object', objectId: 'water_bowl' };
}
