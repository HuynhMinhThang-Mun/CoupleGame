import {
  createDefaultFactoriesState,
  type FactoryRuntimeState,
  type FishingCollectionEntry,
  type YardPlacedDecor,
} from './catalogV3';

export interface LocalWorldExtras {
  factories: FactoryRuntimeState[];
  yardDecor: YardPlacedDecor[];
  fishCollection: FishingCollectionEntry[];
}

function keyFor(scope: string): string {
  return `tg-world-extras-v3:${scope}`;
}

export function loadWorldExtras(scope: string): LocalWorldExtras {
  const defaults: LocalWorldExtras = {
    factories: createDefaultFactoriesState(),
    yardDecor: [
      { slotIndex: 0, decorId: 'deco_arch_flower' },
      { slotIndex: 1, decorId: 'deco_flower_bed' },
      { slotIndex: 4, decorId: 'deco_lantern_garden' },
    ],
    fishCollection: [],
  };
  try {
    const raw = localStorage.getItem(keyFor(scope));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalWorldExtras>;
    return {
      factories:
        Array.isArray(parsed.factories) && parsed.factories.length > 0
          ? parsed.factories
          : defaults.factories,
      yardDecor: Array.isArray(parsed.yardDecor) ? parsed.yardDecor : defaults.yardDecor,
      fishCollection: Array.isArray(parsed.fishCollection) ? parsed.fishCollection : [],
    };
  } catch {
    return defaults;
  }
}

export function saveWorldExtras(scope: string, extras: LocalWorldExtras): void {
  try {
    localStorage.setItem(keyFor(scope), JSON.stringify(extras));
  } catch {
    // ignore storage quota errors
  }
}
