import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { YardScene } from '../scenes/YardScene';
import { HouseScene } from '../scenes/HouseScene';
import { engineEvents } from './eventBus';

let activeGame: Phaser.Game | null = null;
let activeParent: HTMLElement | null = null;
let cleanupContextListeners: (() => void) | null = null;

function measureContainerSize(target: HTMLElement): { width: number; height: number } {
  const rect = target.getBoundingClientRect();
  const rawW = rect.width || target.clientWidth || window.innerWidth || 800;
  const rawH = rect.height || target.clientHeight || window.innerHeight || 600;
  return {
    width: Math.max(120, Math.round(rawW)),
    height: Math.max(120, Math.round(rawH)),
  };
}

/**
 * Resize the existing Phaser 4.3.0 instance to match its parent container exactly.
 * Never destroys/recreates the game or WebGL context.
 */
export function resizeTogetherGardenGame(
  parent?: HTMLElement | null,
  force = false
): { width: number; height: number } | null {
  if (!activeGame) return null;
  const target = parent ?? activeParent;
  if (!target) return null;
  try {
    const { width, height } = measureContainerSize(target);
    const curW = Math.round(activeGame.scale.width || 0);
    const curH = Math.round(activeGame.scale.height || 0);
    if (force || curW !== width || curH !== height) {
      activeGame.scale.resize(width, height);
    }
    activeGame.scale.refresh();
    return { width, height };
  } catch {
    return null;
  }
}

/**
 * Singleton-safe Phaser 4.3.0 game creator.
 * Guards against duplicate canvases under React 19 StrictMode double-mounts,
 * supports seamless pause/resume across React tab switches (zero WebGL context churn),
 * and handles WebGL context loss gracefully.
 */
export function createTogetherGardenGame(parent: HTMLElement): Phaser.Game {
  if (activeGame && activeParent === parent) {
    resumeTogetherGardenGame(parent);
    return activeGame;
  }
  if (activeGame) {
    destroyTogetherGardenGame();
  }

  // Clear any orphan canvases inside parent
  while (parent.firstChild) {
    parent.removeChild(parent.firstChild);
  }

  const { width, height } = measureContainerSize(parent);

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO, // WebGL with automatic Canvas fallback in Phaser 4.3
    parent,
    backgroundColor: '#88bf68',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width,
      height,
    },
    input: {
      activePointers: 2, // Enables mobile two-finger pinch zoom
      mouse: {
        preventDefaultWheel: true,
      },
      touch: {
        capture: true,
      },
    },
    render: {
      antialias: true,
      roundPixels: false,
    },
    fps: {
      target: 60,
      smoothStep: true,
    },
    scene: [BootScene, PreloadScene, YardScene, HouseScene],
  };

  activeGame = new Phaser.Game(config);
  activeParent = parent;

  // Guard against transient GPU/tab WebGL context loss & lock native browser pinch-zoom immediately on boot!
  const canvas = activeGame.canvas;
  if (canvas) {
    canvas.style.touchAction = 'none';
    const onLost = (e: Event) => {
      e.preventDefault();
      engineEvents.emit('toast', {
        kind: 'info',
        text: 'Đang khôi phục đồ họa khu vườn...',
      });
    };
    const onRestored = () => {
      try {
        activeGame?.scale.refresh();
      } catch {
        // ignore if destroyed
      }
    };
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    cleanupContextListeners = () => {
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }

  return activeGame;
}

/**
 * Pause the Phaser render loop when the user navigates to another tab.
 * Keeps WebGL context, scenes, camera, and loaded sprites intact for instant 0ms return.
 */
export function pauseTogetherGardenGame(): void {
  if (!activeGame) return;
  try {
    activeGame.loop.sleep();
    activeGame.input.enabled = false;
    if (activeGame.input.touch) activeGame.input.touch.enabled = false;
    if (activeGame.canvas) activeGame.canvas.style.touchAction = '';
  } catch {
    // ignore if shutting down
  }
}

/**
 * Resume the Phaser render loop and refresh canvas size when returning to the Garden tab.
 */
export function resumeTogetherGardenGame(parent?: HTMLElement | null): void {
  if (!activeGame) return;
  try {
    activeGame.input.enabled = true;
    if (activeGame.input.touch) activeGame.input.touch.enabled = true;
    if (activeGame.canvas) activeGame.canvas.style.touchAction = 'none';
    activeGame.loop.wake();
    resizeTogetherGardenGame(parent ?? activeParent, true);
  } catch {
    // ignore if destroyed
  }
}

export function destroyTogetherGardenGame(): void {
  if (cleanupContextListeners) {
    cleanupContextListeners();
    cleanupContextListeners = null;
  }
  if (activeGame) {
    try {
      activeGame.destroy(true);
    } catch {
      // safe teardown guard
    }
    activeGame = null;
    activeParent = null;
  }
}

export function getActiveGame(): Phaser.Game | null {
  return activeGame;
}
