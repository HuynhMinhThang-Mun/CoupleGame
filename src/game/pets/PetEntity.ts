import Phaser from 'phaser';
import type { FacingDir, PetAnimState, WorldObjectDef } from '../core/types';
import type { GridPoint, NavigationGrid } from '../pathfinding/NavigationGrid';
import { decideNextPetBehavior } from './PetStateMachine';
import { soundEngine } from '../audio/SoundEngine';
import {
  PET_ANIM_CLIPS,
  getPetAssetEntry,
  resolvePetTintHex,
} from './petAssetRegistry';
import type { PetAnimState as _PetAnimCheck } from '../core/types';
import { registerShadowTextures } from '../world/ShadowSystem';

export interface PetEntityOptions {
  id: string;
  name: string;
  species: 'cat' | 'dog' | 'bunny' | 'panda' | 'fox' | 'shiba';
  colorVariant?: string | null;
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
 * Animated 2D Pet Entity with:
 * - True multi-frame sprite sheet animations (idle, walk, run, sit, sleep, eat, play, happy, sad, petting, jump)
 * - Soft contact shadow that squashes dynamically during jumps
 * - A* path following with smooth facing & corner avoidance
 * - Autonomous cozy Finite State Machine AI
 * - Floating emote feedback & heart/sparkle/zzz particles
 * - Throttled network broadcast hook (5–8 updates/sec max)
 */
export class PetEntity extends Phaser.GameObjects.Container {
  readonly petId: string;
  petName: string;
  readonly species: PetEntityOptions['species'];
  readonly sheetKey: string;
  colorVariant: string | null;

  private sprite: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private contactShadow: Phaser.GameObjects.Image;
  private readonly baseScale: number;
  private readonly shadowBaseSX = 0.56;
  private readonly shadowBaseSY = 0.42;
  private readonly contactBaseSX = 0.36;
  private readonly contactBaseSY = 0.34;
  private isSelected = false;
  private nameTag: Phaser.GameObjects.Text;
  private stateBubble: Phaser.GameObjects.Text;

  private navGrid: NavigationGrid;
  private path: GridPoint[] = [];
  private speed = 138;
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
    const assetEntry = getPetAssetEntry(opts.species);
    this.sheetKey = assetEntry.sheetKey;
    this.colorVariant = opts.colorVariant ?? null;
    this.navGrid = opts.navGrid;
    this.hunger = opts.hunger;
    this.happiness = opts.happiness;
    this.hygiene = opts.hygiene;
    this.energy = opts.energy;
    this.isSleeping = opts.isSleeping;
    this.onTapCb = opts.onTap;
    this.onArrivalActionCb = opts.onArrivalAction;
    this.onPositionBroadcastCb = opts.onPositionBroadcast;

    // Soft directional contact shadow + tight AO strip (consistent NW -> SE morning sunlight)
    registerShadowTextures(scene);
    this.shadow = scene.add.image(6, 3, 'tg_shadow_oval');
    this.shadow.setScale(this.shadowBaseSX, this.shadowBaseSY).setAlpha(0.28);
    this.contactShadow = scene.add.image(0, 1, 'tg_shadow_contact');
    this.contactShadow.setScale(this.contactBaseSX, this.contactBaseSY).setAlpha(0.3);
    this.add([this.shadow, this.contactShadow]);

    // Animated sprite (160x160 bottom-aligned frames -> shared registry config)
    this.baseScale = assetEntry.worldScale;
    this.sprite = scene.add.sprite(0, 0, this.sheetKey, assetEntry.thumbnailFrame);
    this.sprite.setOrigin(assetEntry.worldOrigin.x, assetEntry.worldOrigin.y);
    this.sprite.setScale(this.baseScale);
    this.applyColorVariantTint();
    this.add(this.sprite);

    // Compact cozy floating name badge
    this.nameTag = scene.add.text(0, -98, `${assetEntry.emoji} ${this.petName}`, {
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
    this.stateBubble = scene.add.text(28, -80, '', {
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
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      if (!this.isSelected) {
        this.nameTag.setStyle({ backgroundColor: 'rgba(255, 240, 246, 0.96)' });
      }
      if (this.animState !== 'sad') {
        this.sprite.setTint(0xfff6e8);
      }
    });
    this.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      this.setSelectedHighlight(this.isSelected);
      if (this.animState !== 'sad') {
        this.applyColorVariantTint();
      }
    });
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
    this.setDepth(this.y);
    this.playAnim(opts.isSleeping ? 'sleep' : 'idle', true);
  }

  setWorldObjects(objects: WorldObjectDef[]): void {
    this.worldObjectsRef = objects;
  }

  setNavGrid(grid: NavigationGrid): void {
    this.navGrid = grid;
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
  }

  playVoice(): void {
    if (this.species === 'dog' || this.species === 'shiba') soundEngine.playBark();
    else if (this.species === 'bunny') soundEngine.playTap();
    else soundEngine.playMeow();
  }

  private applyColorVariantTint(): void {
    const tintHex = resolvePetTintHex(this.species, this.colorVariant);
    if (tintHex !== null) this.sprite.setTint(tintHex);
    else this.sprite.clearTint();
  }

  syncStats(stats: { name?: string; colorVariant?: string | null; hunger: number; happiness: number; hygiene: number; energy: number; isSleeping: boolean }): void {
    if (stats.name && stats.name !== this.petName) {
      this.petName = stats.name;
      const assetEntry = getPetAssetEntry(this.species);
      this.nameTag.setText(`${assetEntry.emoji} ${this.petName}`);
    }
    if (stats.colorVariant !== undefined && stats.colorVariant !== this.colorVariant) {
      this.colorVariant = stats.colorVariant ?? null;
      if (this.animState !== 'sad') this.applyColorVariantTint();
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
    this.isSelected = selected;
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
    this.speed = options?.run ? 215 : 142;
    this.pendingAction = options?.onArrive ?? null;
    this.playAnim(options?.run ? 'run' : 'walk', true);

    if (!options?.fromNetwork) {
      this.onPositionBroadcastCb?.(this, { x: targetX, y: targetY });
    }
    return true;
  }

  /**
   * Play one of the 11 animation states using spritesheet frames + lively procedural juice.
   */
  playAnim(state: PetAnimState, force = false): void {
    if (!force && this.animState === state) return;
    this.animState = state;
    this.timeInStateMs = 0;

    // Stop previous tweens on sprite
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setY(0);
    this.sprite.setAngle(0);
    const s = this.baseScale;
    this.sprite.setScale(s);
    this.shadow.setScale(this.shadowBaseSX, this.shadowBaseSY);
    this.contactShadow.setScale(this.contactBaseSX, this.contactBaseSY);

    const animKey = `${this.sheetKey}_${state}`;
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
          scaleY: s * 0.93,
          scaleX: s * 1.04,
          duration: 1250,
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
          scaleY: s * 0.91,
          scaleX: s * 1.04,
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
            this.shadow.setScale(this.shadowBaseSX * hRatio, this.shadowBaseSY * hRatio);
            this.contactShadow.setScale(this.contactBaseSX * hRatio, this.contactBaseSY * hRatio);
          },
          onComplete: () => {
            this.shadow.setScale(this.shadowBaseSX, this.shadowBaseSY);
            this.contactShadow.setScale(this.contactBaseSX, this.contactBaseSY);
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
          scaleX: s * 1.07,
          scaleY: s * 0.93,
          angle: { from: -3.5, to: 3.5 },
          duration: 240,
          yoyo: true,
          repeat: 2,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            this.sprite.setAngle(0);
            this.scene.tweens.add({
              targets: this.sprite,
              scaleY: s * 0.96,
              scaleX: s * 1.02,
              duration: 1050,
              yoyo: true,
              repeat: -1,
              ease: 'Sine.easeInOut',
            });
          },
        });
        break;

      case 'sad':
        this.stateBubble.setText('...');
        this.stateBubble.setStyle({ color: '#6b7e96' });
        this.stateBubble.setVisible(true);
        this.sprite.setTint(0xcad4e4);
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: s * 0.94,
          duration: 1500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'bathe':
        this.stateBubble.setText('🫧');
        this.stateBubble.setStyle({ color: '#459ed1' });
        this.stateBubble.setVisible(true);
        this.scene.tweens.add({
          targets: this.sprite,
          angle: { from: -6, to: 6 },
          scaleX: s * 1.06,
          scaleY: s * 0.95,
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
          scaleY: s * 0.96,
          duration: 950,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'sit':
        this.stateBubble.setVisible(false);
        // Gentle calm breathing while sitting
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: s * 0.96,
          scaleX: s * 1.02,
          duration: 1350,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 'walk':
      case 'run':
        this.stateBubble.setVisible(false);
        break;

      default:
        this.stateBubble.setVisible(false);
        this.scene.tweens.add({
          targets: this.sprite,
          scaleY: s * 0.955,
          scaleX: s * 1.025,
          duration: 1150,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;
    }

    if (state !== 'sad') {
      this.applyColorVariantTint();
    }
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
      p.setDepth(this.y + 40);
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

      this.bouncePhase += delta * (this.speed > 180 ? 0.022 : 0.014);
      const lift = Math.abs(Math.sin(this.bouncePhase)) * (this.speed > 180 ? 11 : 6);
      this.sprite.setY(-lift);
      // Subtle dynamic contact shadow squash matching stride lift
      const shRatio = Math.max(0.76, 1 - lift * 0.018);
      this.shadow.setScale(this.shadowBaseSX * shRatio, this.shadowBaseSY * shRatio);
      this.contactShadow.setScale(this.contactBaseSX * shRatio, this.contactBaseSY * shRatio);
      this.stepSoundTimer += delta;
      if (this.stepSoundTimer > (this.speed > 180 ? 220 : 320)) {
        this.stepSoundTimer = 0;
        soundEngine.playStep();
      }

      if (dist <= step) {
        this.setPosition(next.x, next.y);
        this.path.shift();
        if (this.path.length === 0) {
          this.isMoving = false;
          this.sprite.setY(0);
          this.shadow.setScale(this.shadowBaseSX, this.shadowBaseSY);
          this.contactShadow.setScale(this.contactBaseSX, this.contactBaseSY);
          const pending = this.pendingAction;
          this.pendingAction = null;
          this.isPlayerControlled = false;
          if (pending) {
            const stateBefore = this.animState;
            this.onArrivalActionCb?.(this, pending.actionId, pending.objectId);
            // Guarantee pet never stays frozen in walk/run if callback returned early (e.g. blocked action)
            if (
              !this.isMoving &&
              this.animState === stateBefore &&
              (this.animState === 'walk' || this.animState === 'run')
            ) {
              this.playAnim(this.isSleeping ? 'sleep' : 'idle', true);
            }
          } else {
            this.playAnim('idle', true);
          }
          this.onPositionBroadcastCb?.(this);
        }
      } else {
        this.setPosition(this.x + (dx / dist) * step, this.y + (dy / dist) * step);
      }

      // Throttled broadcast while moving (~6 updates/sec)
      this.broadcastTimer += delta;
      if (this.broadcastTimer >= 165) {
        this.broadcastTimer = 0;
        this.onPositionBroadcastCb?.(this);
      }

      this.setDepth(this.y);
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

    // 2. Autonomous cozy FSM AI when idle
    const decision = decideNextPetBehavior({
      hunger: this.hunger,
      happiness: this.happiness,
      hygiene: this.hygiene,
      energy: this.energy,
      isSleeping: this.isSleeping,
      isMoving: this.isMoving,
      isPlayerControlled: this.isPlayerControlled,
      currentState: this.animState,
      timeInStateMs: this.timeInStateMs,
    });

    if (decision.type === 'wander') {
      const pt = this.navGrid.getRandomWalkablePoint(
        Math.max(120, this.x - 240),
        Math.min(this.navGrid.worldWidth - 120, this.x + 240),
        Math.max(240, this.y - 180),
        Math.min(this.navGrid.worldHeight - 120, this.y + 180)
      );
      if (pt) {
        this.walkTo(pt.x, pt.y, { playerControlled: false });
      } else {
        this.playAnim('sit', true);
      }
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
        this.walkTo(tx, ty, { playerControlled: false });
      } else {
        this.playAnim('sit', true);
      }
    }
  }

  override destroy(fromScene?: boolean): void {
    this.scene?.tweens?.killTweensOf(this.sprite);
    super.destroy(fromScene);
  }
}

/**
 * Registers all animation clips for a 4x2 (8-frame) pet sprite sheet.
 * Frame layout:
 *   0: Idle stand        1: Walk stride A
 *   2: Walk stride B     3: Sit
 *   4: Sleep curled      5: Eat lowered head
 *   6: Jump / Play       7: Petting / Happy lie
 */
export function registerPetAnimations(scene: Phaser.Scene, sheetKey: string): void {
  if (!scene.textures.exists(sheetKey)) return;
  for (const [state, def] of Object.entries(PET_ANIM_CLIPS) as Array<[_PetAnimCheck, { frames: readonly number[]; frameRate: number; repeat: number }]>) {
    const key = `${sheetKey}_${state}`;
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(sheetKey, { frames: [...def.frames] }),
      frameRate: def.frameRate,
      repeat: def.repeat,
    });
  }
}
