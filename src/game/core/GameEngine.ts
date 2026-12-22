import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { YardScene } from '../scenes/YardScene';
import { HouseScene } from '../scenes/HouseScene';

let activeGame: Phaser.Game | null = null;
let activeParent: HTMLElement | null = null;

/**
 * Singleton-safe Phaser 4.3.0 game creator.
 * Guards against duplicate canvases under React 19 StrictMode double-mounts
 * and cleanly releases WebGL/Canvas resources & listeners on unmount.
 */
export function createTogetherGardenGame(parent: HTMLElement): Phaser.Game {
  if (activeGame && activeParent === parent) {
    return activeGame;
  }
  if (activeGame) {
    activeGame.destroy(true);
    activeGame = null;
    activeParent = null;
  }

  // Clear any orphan canvases inside parent
  while (parent.firstChild) {
    parent.removeChild(parent.firstChild);
  }

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO, // WebGL with automatic Canvas fallback in Phaser 4.3
    parent,
    backgroundColor: '#88bf68',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: Math.max(320, parent.clientWidth || window.innerWidth),
      height: Math.max(320, parent.clientHeight || window.innerHeight),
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
  return activeGame;
}

export function destroyTogetherGardenGame(): void {
  if (activeGame) {
    activeGame.destroy(true);
    activeGame = null;
    activeParent = null;
  }
}

export function getActiveGame(): Phaser.Game | null {
  return activeGame;
}
