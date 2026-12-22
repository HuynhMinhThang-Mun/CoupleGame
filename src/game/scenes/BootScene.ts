import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    // Disable right-click context menu on canvas for cleaner desktop interaction
    this.input.mouse?.disableContextMenu();
    this.scene.start('PreloadScene');
  }
}
