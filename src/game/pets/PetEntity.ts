import Phaser from 'phaser';
import type { FacingDir, PetAnimState, WorldObjectDef } from '../core/types';
import type { GridPoint, NavigationGrid } from '../pathfinding/NavigationGrid';
import { computeIsoDepth } from '../core/isometricCoords';
import { decideNextPetBehavior } from './PetStateMachine';
import {
  getPetColorVariant,
  getPetPersonality,
  PET_ACCESSORIES,
  PET_SHEET_FRAME_MAP,
  type PetPersonalityProfile,
} from './petPersonality';
import { soundEngine } from '../audio/SoundEngine';

export interface PetEntityOptions {
  id: string;
  name: string;
  species: 'cat' | 'dog' | 'bunny' | 'panda' | 'fox' | 'shiba';
  colorVariant?: string;
  activeAccessory?: string | null;
  x: number;
  y: number;
  isSleeping: boolean;
  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  navGrid: NavigationGrid;
  onTap: (pet: PetEntity) => void;
  onArrivalAction?: (pet: PetEntity, actionId: string, objectId: string) => void;
  onPositionBroadcast?: (pet: PetEntity, target?: GridPoint) => void;
}

/**
 * Animated 2.5D Pet Entity with:
 * - 6 completely distinct hand-painted 4x2 sprite sheets (Dog != Shiba!)
 * - Unified color variant tinting & accessory badge sync with React Pet Studio
 * - Species-specific personality profile (speed, scale, shadow, FSM weights)
 * - Deterministic isometric depth sorting (`computeIsoDepth`)
 * - Soft contact shadow that squashes dynamically during jumps
 * - A* path following with smooth facing & corner avoidance
 * - Floating emote feedback & heart/sparkle/zzz particles
 * - Throttled network broadcast hook (~6 updates/sec max)
 */
export class PetEntity extends Phaser.GameObjects.Container {
  readonly petId: string;
  petName: string;
  readonly species: PetEntityOptions['species'];
  readonly sheetKey: string;
  readonly personality: PetPersonalityProfile;

  colorVariant: string;
  activeAccessory: string | null;

  private sprite: Phaser.GameObjects.Sprite;
  private accessoryGfx: Phaser.GameObjects.Graphics;
  private shadow: Phaser.GameObjects.Ellipse;
  private nameTag: Phaser.GameObjects.Text;
  private stateBubble: Phaser.GameObjects.Text;

  private navGrid: NavigationGrid;
  private path: GridPoint[] = [];
  private speed: number;
  private baseScale: number;
  private animState: PetAnimState = 'idle';
  private facing: FacingDir = 'right';
  private timeInStateMs = 0;
  private isMoving = false;
  private isPlayerControlled = false;
  private pendingAction: { objectId: string; actionId: string } | null = null;
  private stepSoundTimer = 0;
  private broadcastTimer = 0;
  private particleTimer = 0;
  private bouncePhase = 0;
  private playerFocusPt: GridPoint | null = null;

  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  isSleeping: boolean;

  private onTapCb: (pet: PetEntity) => void;
  private onArrivalActionCb?: (pet: PetEntity, actionId: string, objectId: string) => void;
  private onPositionBroadcastCb?: (pet: PetEntity, target?: GridPoint) => void;
  private worldObjectsRef: WorldObjectDef[] = [];

  constructor(scene: Phaser.Scene, opts: PetEntityOptions) {
    super(scene, opts.x, opts.y);

    this.petId = opts.id;
    this.petName = opts.name;
    this.species = opts.species;
    this.personality = getPetPersonality(opts.species);
    this.sheetKey = this.personality.sheetKey;
    this.colorVariant = opts.colorVariant ?? 'cream';
    this.activeAccessory = opts.activeAccessory ?? null;
    this.baseScale = this.personality.worldScale;
    this.speed = this.personality.walkSpeed;

    this.navGrid = opts.navGrid;
    this.hunger = opts.hunger;
    this.happiness = opts.happiness;
    this.hygiene = opts.hygiene;
    this.energy = opts.energy;
    this.isSleeping = opts.isSleeping;
    this.onTapCb = opts.onTap;
    this.onArrivalActionCb = opts.onArrivalAction;
    this.onPositionBroadcastCb = opts.onPositionBroadcast;

    // Soft dynamic contact shadow scaled per species silhouette
    const shScale = this.personality.shadowScale;
    this.shadow = scene.add.ellipse(0, 2, 58 * shScale, 20 * shScale, 0x3b2a1e, 0.24);
    this.add(this.shadow);

    // Animated sprite (160x160 bottom-aligned frames -> origin 0.5, 0.94)
    const fallbackSheet = scene.textures.exists(this.sheetKey) ? this.sheetKey : 'dog_sheet';
    this.sprite = scene.add.sprite(0, 0, fallbackSheet, 0);
    this.sprite.setOrigin(0.5, 0.94);
    this.sprite.setScale(this.baseScale);
    this.applyColorTint();
    this.add(this.sprite);

    // Tailored cross-platform vector accessory overlay aligned to unified species anchor point
    this.accessoryGfx = scene.add.graphics();
    this.add(this.accessoryGfx);
    this.updateAccessoryVisual();

    // Compact cozy floating name badge
    this.nameTag = scene.add.text(0, -98, `${this.personality.emoji} ${this.petName}`, {
      fontFamily: 'Nunito, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#4a2e39',
      backgroundColor: 'rgba(255, 250, 245, 0.88)',
      padding: { x: 7, y: 2 },
    });
    this.nameTag.setOrigin(0.5, 0.5);
    this.add(this.nameTag);

    // Small action/status bubble (text only, e.g. Zzz, ♥, !!)
    this.stateBubble = scene.add.text(30, -80, '', {
      fontFamily: 'Nunito, sans-serif',
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#e55e82',
    });
    this.stateBubble.setOrigin(0.5, 0.5);
    this.stateBubble.setVisible(false);
    this.add(this.stateBubble);

    // Interactive hit area on pet body
    this.setSize(86, 86);
    this.setInteractive(
      new Phaser.Geom.Circle(0, -34, 46),
      Phaser.Geom.Circle.Contains
    );
    if (this.input) {
      this.input.cursor = 'pointer';
    }
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      const target = (pointer.event as Event | undefined)?.target as Node | null | undefined;
      const canvas = scene.game?.canvas;
      if (target && canvas && target !== canvas && !canvas.contains(target)) return;
      if (pointer.getDistance() > 14) return;
      event.stopPropagation();
      soundEngine.unlock();
      soundEngine.playTap();
      this.playVoice();
      this.onTapCb(this);
    });

    scene.add.existing(this);
    this.setDepth(computeIsoDepth(this.x, this.y));
    this.playAnim(opts.isSleeping ? 'sleep' : 'idle', true);
  }

  private applyColorTint(): void {
    const col = getPetColorVariant(this.colorVariant);
    if (col.phaserTint === 0xffffff) {
      this.sprite.clearTint();
    } else {
      this.sprite.setTint(col.phaserTint);
    }
  }

  private updateAccessoryVisual(): void {
    const g = this.accessoryGfx;
    g.clear();
    const def = this.activeAccessory ? PET_ACCESSORIES[this.activeAccessory] : null;
    if (!def) return;
    const anchor = this.personality.anchors[def.anchor];
    const sizePx = 160 * this.baseScale;
    const rawX = (anchor.x - 0.5) * sizePx;
    const x = this.facing === 'left' ? -rawX : rawX;
    const sleepDrop = this.animState === 'sleep' ? 24 : this.animState === 'petting' || this.animState === 'happy' ? 14 : 0;
    const y = (anchor.y - 0.94) * sizePx + sleepDrop;

    if (def.id === 'acc_bow_pink') {
      g.fillStyle(0xf27a9a, 1);
      g.lineStyle(1.6, 0x9c3e59, 1);
      g.fillEllipse(x - 7, y, 11, 7);
      g.strokeEllipse(x - 7, y, 11, 7);
      g.fillEllipse(x + 7, y, 11, 7);
      g.strokeEllipse(x + 7, y, 11, 7);
      g.fillStyle(0xffd2df, 1);
      g.fillCircle(x, y, 3.8);
      g.strokeCircle(x, y, 3.8);
    } else if (def.id === 'acc_scarf_mint') {
      g.fillStyle(0x6fc49b, 1);
      g.lineStyle(1.6, 0x3b7a5d, 1);
      g.fillRoundedRect(x - 16, y - 4, 32, 9, 4);
      g.strokeRoundedRect(x - 16, y - 4, 32, 9, 4);
      g.fillRoundedRect(x + (this.facing === 'left' ? -10 : 3), y + 3, 8, 12, 3);
      g.strokeRoundedRect(x + (this.facing === 'left' ? -10 : 3), y + 3, 8, 12, 3);
    } else if (def.id === 'acc_crown_gold') {
      g.fillStyle(0xf6c74a, 1);
      g.lineStyle(1.6, 0x9e6f12, 1);
      g.beginPath();
      g.moveTo(x - 11, y + 6);
      g.lineTo(x - 9, y - 6);
      g.lineTo(x - 3, y);
      g.lineTo(x, y - 9);
      g.lineTo(x + 3, y);
      g.lineTo(x + 9, y - 6);
      g.lineTo(x + 11, y + 6);
      g.closePath();
      g.fillPath();
      g.strokePath();
      g.fillStyle(0xf06f90, 1);
      g.fillCircle(x, y + 1.5, 2.1);
    }
  }

  setWorldObjects(objects: WorldObjectDef[]): void {
    this.worldObjectsRef = objects;
  }

  setNavGrid(grid: NavigationGrid): void {
    this.navGrid = grid;
  }

  setPlayerFocusPoint(pt: GridPoint | null): void {
    this.playerFocusPt = pt;
  }

  getAnimState(): PetAnimState {
    return this.animState;
  }

  getFacing(): FacingDir {
    return this.facing;
  }

  setFacing(dir: FacingDir): void {
    this.facing = dir;
    if (dir === 'left') this.sprite.setFlipX(true);
    else if (dir === 'right') this.sprite.setFlipX(false);
    this.updateAccessoryVisual();
  }

  playVoice(): void {
    if (this.species === 'dog' || this.species === 'shiba') soundEngine.playBark();
    else if (this.species === 'bunny') soundEngine.playTap();
    else soundEngine.playMeow();
  }

  syncStats(stats: {
    name?: string;
    colorVariant?: string;
    activeAccessory?: string | null;
    hunger: number;
    happiness: number;
    hygiene: number;
    energy: number;
    isSleeping: boolean;
  }): void {
    if (stats.name && stats.name !== this.petName) {
      this.petName = stats.name;
      this.nameTag.setText(`${this.personality.emoji} ${this.petName}`);
    }
    if (stats.colorVariant !== undefined && stats.colorVariant !== this.colorVariant) {
      this.colorVariant = stats.colorVariant;
      if (this.animState !== 'sad') this.applyColorTint();
    }
    if (stats.activeAccessory !== undefined && stats.activeAccessory !== this.activeAccessory) {
      this.activeAccessory = stats.activeAccessory;
      this.updateAccessoryVisual();
    }
    this.hunger = stats.hunger;
    this.happiness = stats.happiness;
    this.hygiene = stats.hygiene;
    this.energy = stats.energy;
    const sleepChanged = this.isSleeping !== stats.isSleeping;
    this.isSleeping = stats.isSleeping;
    if (sleepChanged && !this.isMoving) {
      this.playAnim(this.isSleeping ? 'sleep' : 'happy', true);
    }
  }

  setSelectedHighlight(selected: boolean): void {
    this.nameTag.setStyle({
      backgroundColor: selected ? 'rgba(255, 224, 234, 0.96)' : 'rgba(255, 250, 245, 0.85)',
      color: selected ? '#c43e65' : '#4a2e39',
    });
  }

  /**
   * Command pet to walk along A* path to a world coordinate.
   */
  walkTo(
    targetX: number,
    targetY: number,
    options?: {
      playerControlled?: boolean;
      run?: boolean;
      onArrive?: { objectId: string; actionId: string };
      fromNetwork?: boolean;
    }
  ): boolean {
    const path = this.navGrid.findPath(this.x, this.y, targetX, targetY);
    if (path.length === 0) return false;

    this.path = path;
    this.isMoving = true;
    this.isSleeping = false;
    this.isPlayerControlled = Boolean(options?.playerControlled);
    this.speed = options?.run ? this.personality.runSpeed : this.personality.walkSpeed;
    this.pendingAction = options?.onArrive ?? null;
    this.playAnim(options?.run ? 'run' : 'walk', true);

    if (!options?.fromNetwork) {
      this.onPositionBroadcastCb?.(this, { x: targetX, y: targetY });
    }
    return true;
  }

  /**
   * Play one of the 13 animation states using dedicated spritesheet frames + lively procedural juice.
   */
  playAnim(state: PetAnimState, force = false): void {
    if (!force && this.animState === state) return;
    this.animState = state;
    this.timeInStateMs = 0;

    // Stop previous tweens on sprite
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setY(0);
    this.accessoryGfx.setY(0);
    this.sprite.setAngle(0);
    this.sprite.setScale(this.baseScale);
    this.shadow.setScale(1);

    const animKey = `${this.sprite.texture.key}_${state}`;
    if (this.scene.anims.exists(animKey)) {
      this.sprite.play(animKey, true);
    }

    switch (state) {
      case 'sleep':
        this.stateBubble.setText('Zzz');
        this.stateBubble.setStyle({ color: '#7a68b8' });
        this.stateBubble.setVisible(true);
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 0.93,
          scaleX: this.baseScale * 1.03,
          duration: 1200,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'eat':
        this.stateBubble.setText('Yum!');
        this.stateBubble.setStyle({ color: '#e6823a' });
        this.stateBubble.setVisible(true);
        soundEngine.playEat();
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 0.92,
          duration: 240,
          yoyo: true,
          repeat: 5,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'jump':
      case 'play':
        this.stateBubble.setText(state === 'play' ? '♪' : '★');
        this.stateBubble.setStyle({ color: '#ee6f91' });
        this.stateBubble.setVisible(true);
        soundEngine.playBounce();
        this.scene.tweens.add({
          targets: this.sprite,
          y: -26,
          duration: 280,
          yoyo: true,
          repeat: state === 'play' ? 2 : 1,
          ease: 'Quad.easeOut',
          onUpdate: () => {
            const hRatio = Math.max(0.55, 1 + this.sprite.y / 65);
            this.shadow.setScale(hRatio, hRatio);
          },
          onComplete: () => {
            this.shadow.setScale(1);
          },
        });
        break;

      case 'petting':
      case 'happy':
        this.stateBubble.setText('♥');
        this.stateBubble.setStyle({ color: '#ee5c84' });
        this.stateBubble.setVisible(true);
        this.emitBurst('heart', 5);
        this.scene.tweens.add({
          targets: this.sprite,
          scaleX: this.baseScale * 1.07,
          scaleY: this.baseScale * 0.93,
          duration: 220,
          yoyo: true,
          repeat: 2,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'sad':
        this.stateBubble.setText('...');
        this.stateBubble.setStyle({ color: '#6b7e96' });
        this.stateBubble.setVisible(true);
        this.sprite.setTint(0xcad4e4);
        break;

      case 'bathe':
        this.stateBubble.setText('🫧');
        this.stateBubble.setStyle({ color: '#459ed1' });
        this.stateBubble.setVisible(true);
        this.scene.tweens.add({
          targets: this.sprite,
          angle: { from: -6, to: 6 },
          scaleX: this.baseScale * 1.06,
          scaleY: this.baseScale * 0.96,
          duration: 210,
          yoyo: true,
          repeat: 8,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'fish':
        this.stateBubble.setText('🎣');
        this.stateBubble.setStyle({ color: '#3988b8' });
        this.stateBubble.setVisible(true);
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 0.98,
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'sit':
      case 'walk':
      case 'run':
        this.stateBubble.setVisible(false);
        break;

      default:
        this.stateBubble.setVisible(false);
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 0.965,
          duration: 1100,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;
    }

    if (state !== 'sad') {
      this.applyColorTint();
    }
    this.updateAccessoryVisual();
  }

  emitBurst(kind: 'heart' | 'sparkle' | 'bubble' | 'zzz', count = 4): void {
    const texKey =
      kind === 'heart'
        ? 'fx_heart'
        : kind === 'bubble'
          ? 'fx_bubble'
          : kind === 'zzz'
            ? 'fx_zzz'
            : 'fx_sparkle';
    if (!this.scene.textures.exists(texKey)) return;

    for (let i = 0; i < count; i++) {
      const p = this.scene.add.image(
        this.x + (Math.random() - 0.5) * 42,
        this.y - 52 + (Math.random() - 0.5) * 18,
        texKey
      );
      p.setDepth(computeIsoDepth(this.x, this.y, 40));
      p.setScale(0.65 + Math.random() * 0.35);
      this.scene.tweens.add({
        targets: p,
        y: p.y - 42 - Math.random() * 26,
        x: p.x + (Math.random() - 0.5) * 28,
        alpha: 0,
        scale: p.scale * 1.35,
        duration: 850 + Math.random() * 350,
        delay: i * 90,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  override update(_time: number, delta: number): void {
    this.timeInStateMs += delta;

    // 1. Follow A* path smoothly
    if (this.isMoving && this.path.length > 0) {
      const next = this.path[0]!;
      const dx = next.x - this.x;
      const dy = next.y - this.y;
      const dist = Math.hypot(dx, dy);
      const step = (this.speed * delta) / 1000;

      if (Math.abs(dx) > 2) {
        this.setFacing(dx < 0 ? 'left' : 'right');
      }

      const isRunning = this.speed > this.personality.walkSpeed + 25;
      this.bouncePhase += delta * (isRunning ? 0.022 : 0.014);
      const hopAmp = this.species === 'bunny' ? (isRunning ? 15 : 10) : isRunning ? 11 : 6;
      const bobY = -Math.abs(Math.sin(this.bouncePhase)) * hopAmp;
      this.sprite.setY(bobY);
      this.accessoryGfx.setY(bobY);
      this.stepSoundTimer += delta;
      if (this.stepSoundTimer > (isRunning ? 220 : 320)) {
        this.stepSoundTimer = 0;
        soundEngine.playStep();
      }

      if (dist <= step) {
        this.setPosition(next.x, next.y);
        this.path.shift();
        if (this.path.length === 0) {
          this.isMoving = false;
          this.sprite.setY(0);
          this.accessoryGfx.setY(0);
          const pending = this.pendingAction;
          this.pendingAction = null;
          this.isPlayerControlled = false;
          if (pending) {
            this.onArrivalActionCb?.(this, pending.actionId, pending.objectId);
          } else {
            this.playAnim('idle', true);
          }
          this.onPositionBroadcastCb?.(this);
        }
      } else {
        this.setPosition(this.x + (dx / dist) * step, this.y + (dy / dist) * step);
      }

      // Throttled broadcast while moving (~6 updates/sec max)
      this.broadcastTimer += delta;
      if (this.broadcastTimer >= 165) {
        this.broadcastTimer = 0;
        this.onPositionBroadcastCb?.(this);
      }

      this.setDepth(computeIsoDepth(this.x, this.y));
      return;
    }

    // Gentle floating Zzz particles when sleeping
    if (this.animState === 'sleep') {
      this.particleTimer += delta;
      if (this.particleTimer > 2200) {
        this.particleTimer = 0;
        this.emitBurst('zzz', 1);
      }
    }

    const playerDist = this.playerFocusPt
      ? Math.hypot(this.playerFocusPt.x - this.x, this.playerFocusPt.y - this.y)
      : null;

    // 2. Autonomous species-personality FSM AI when idle
    const decision = decideNextPetBehavior({
      species: this.species,
      hunger: this.hunger,
      happiness: this.happiness,
      hygiene: this.hygiene,
      energy: this.energy,
      isSleeping: this.isSleeping,
      isMoving: this.isMoving,
      isPlayerControlled: this.isPlayerControlled,
      currentState: this.animState,
      timeInStateMs: this.timeInStateMs,
      playerDistancePx: playerDist,
    });

    if (decision.type === 'wander') {
      const radiusX = this.species === 'fox' ? 300 : this.species === 'panda' ? 160 : 240;
      const radiusY = this.species === 'fox' ? 220 : this.species === 'panda' ? 130 : 180;
      const pt = this.navGrid.getRandomWalkablePoint(
        Math.max(120, this.x - radiusX),
        Math.min(this.navGrid.worldWidth - 120, this.x + radiusX),
        Math.max(240, this.y - radiusY),
        Math.min(this.navGrid.worldHeight - 120, this.y + radiusY)
      );
      if (pt) {
        this.walkTo(pt.x, pt.y, { playerControlled: false });
      } else {
        this.playAnim('sit', true);
      }
    } else if (decision.type === 'follow_player' && this.playerFocusPt) {
      const offsetX = (Math.random() - 0.5) * 90;
      const offsetY = 24 + Math.random() * 44;
      const walked = this.walkTo(this.playerFocusPt.x + offsetX, this.playerFocusPt.y + offsetY, {
        playerControlled: false,
        run: this.species === 'shiba',
      });
      if (!walked) this.playAnim('happy', true);
    } else if (decision.type === 'sit') {
      this.playAnim('sit', true);
    } else if (decision.type === 'sleep') {
      this.playAnim('sleep', true);
    } else if (decision.type === 'happy_hop') {
      this.playAnim('happy', true);
    } else if (decision.type === 'sad') {
      this.playAnim('sad', true);
    } else if (decision.type === 'seek_object') {
      const obj = this.worldObjectsRef.find((o) => o.id === decision.objectId);
      if (obj) {
        const tx = obj.x + (obj.interactOffset?.x ?? 0);
        const ty = obj.y + (obj.interactOffset?.y ?? 24);
        this.walkTo(tx, ty, { playerControlled: false, run: decision.objectId === 'pet_ball' && (this.species === 'shiba' || this.species === 'dog') });
      } else {
        this.playAnim('sit', true);
      }
    }
  }
}

/**
 * Registers all 13 animation clips for a 4x2 (8-frame) pet sprite sheet.
 * Frame layout matches `PET_SHEET_FRAME_MAP` in `petPersonality.ts` (shared with React Studio).
 */
export function registerPetAnimations(scene: Phaser.Scene, sheetKey: string): void {
  if (!scene.textures.exists(sheetKey)) return;
  const states: ReadonlyArray<PetAnimState> = [
    'idle', 'walk', 'run', 'sit', 'sleep', 'eat', 'play', 'jump', 'happy', 'petting', 'sad', 'bathe', 'fish',
  ];

  for (const state of states) {
    const key = `${sheetKey}_${state}`;
    if (scene.anims.exists(key)) continue;
    const def = PET_SHEET_FRAME_MAP[state] ?? PET_SHEET_FRAME_MAP.idle!;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(sheetKey, { frames: def.frames }),
      frameRate: def.fps,
      repeat: -1,
    });
  }
}
