import type { EngineToUIEvents, UIToEngineEvents, WorldSnapshotForEngine } from './types';

type Listener<T> = (payload: T) => void;

class TypedEmitter<Events extends object> {
  private listeners = new Map<keyof Events, Set<Listener<unknown>>>();

  on<K extends keyof Events>(event: K, fn: Listener<Events[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<unknown>);
    return () => this.off(event, fn);
  }

  off<K extends keyof Events>(event: K, fn: Listener<Events[K]>): void {
    this.listeners.get(event)?.delete(fn as Listener<unknown>);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      (fn as Listener<Events[K]>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

/**
 * Latest world snapshot cache so scenes that mount AFTER React emits `world:snapshot`
 * (or after PreloadScene transitions to YardScene) never miss initial state.
 */
let cachedSnapshot: WorldSnapshotForEngine | null = null;

export function setLatestWorldSnapshot(snap: WorldSnapshotForEngine): void {
  cachedSnapshot = snap;
}

export function getLatestWorldSnapshot(): WorldSnapshotForEngine | null {
  return cachedSnapshot;
}

export function clearLatestWorldSnapshot(): void {
  cachedSnapshot = null;
}

/**
 * Singleton bridges decoupling Phaser game loop from React UI shell.
 * React never runs inside requestAnimationFrame or renders individual game objects.
 */
export const engineEvents = new TypedEmitter<EngineToUIEvents>();
export const uiEvents = new TypedEmitter<UIToEngineEvents>();
