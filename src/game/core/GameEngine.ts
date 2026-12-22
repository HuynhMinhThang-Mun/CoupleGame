import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { YardScene } from '../scenes/YardScene';
import { HouseScene } from '../scenes/HouseScene';
import { engineEvents } from './eventBus';

let activeGame: Phaser.Game | null = null;
let activeParent: HTMLElement | null = null;
let cleanupContextListeners: (() => void) | null = null;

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

  const width = Math.max(320, parent.clientWidth || window.innerWidth || 800);
  const height = Math.max(320, parent.clientHeight || window.innerHeight || 600);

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

  // Guard against transient GPU/tab WebGL context loss
  const canvas = activeGame.canvas;
  if (canvas) {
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
    activeGame.loop.wake();
    const target = parent ?? activeParent;
    if (target) {
      const w = Math.max(320, target.clientWidth || window.innerWidth || 800);
      const h = Math.max(320, target.clientHeight || window.innerHeight || 600);
      activeGame.scale.resize(w, h);
    }
    activeGame.scale.refresh();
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
