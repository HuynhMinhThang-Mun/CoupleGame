import Phaser from 'phaser';
import { engineEvents, getLatestWorldSnapshot, setLatestWorldSnapshot, uiEvents } from '../core/eventBus';
import type {
  CoupleEmoteType,
  PetAnimState,
  RemotePetEvent,
  RemotePresenceState,
  WorldObjectDef,
  WorldSnapshotForEngine,
  WorldTimePhase,
} from '../core/types';
import {
  HOUSE_DB_ITEM_MAP,
  HOUSE_DEFAULT_FURNITURE,
  HOUSE_HEIGHT,
  HOUSE_WIDTH,
} from '../core/worldConfig';
import { NavigationGrid, type WorldCollider } from '../pathfinding/NavigationGrid';
import { TouchGestureTracker } from '../core/TouchGestureTracker';
import { PetEntity } from '../pets/PetEntity';
import { CoupleAvatarEntity, COUPLE_EMOTE_META } from '../avatars/CoupleAvatarEntity';
import { buildHouseInteriorTexture } from '../world/TerrainGenerator';
import { registerShadowTextures } from '../world/ShadowSystem';
import { registerEnvironmentTextures } from '../world/FarmTextures';
import { computeWorldLighting, readInitialWorldTimeOverride, setWorldTimeOverride } from '../world/WorldTimeCycle';
import { soundEngine } from '../audio/SoundEngine';
import { computeDisplayPetStats } from '@/lib/serverTime';
import { PET_PLAY_MIN_ENERGY } from '../core/economyConfig';
import {
  HOUSE_FURNITURE_BOUNDS,
  resolveFurniturePosition,
  resolvePetSpawnPosition,
} from '../core/worldPersistence';

interface FurnitureVisual {
  def: WorldObjectDef;
  defaultX: number;
  defaultY: number;
  centerOffsetY: number;
  baseShadowW: number;
  baseShadowH: number;
  sprite: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  contactShadow?: Phaser.GameObjects.Image;
  selectionRing?: Phaser.GameObjects.Rectangle;
  selectionHandles?: Phaser.GameObjects.Graphics;
  baseScale: number;
  rotation: number;
  pendingSave?: {
    requestId: string;
    prevX: number;
    prevY: number;
    prevFlipped: boolean;
    prevRotation: number;
  };
}

export class HouseScene extends Phaser.Scene {
  private navGrid!: NavigationGrid;
  private pets = new Map<string, PetEntity>();
  private selectedPetId: string | null = null;
  private furnVisuals = new Map<string, FurnitureVisual>();
  private selectedFurnId: string | null = null;
  private latestSnapshot: WorldSnapshotForEngine | null = null;
  private editMode = false;
  private isDraggingFurniture = false;
  private lampWarm = true;
  private warmOverlay: Phaser.GameObjects.Rectangle | null = null;
  private windowTintOverlay: Phaser.GameObjects.Graphics | null = null;
  private lampGlowHalo: Phaser.GameObjects.Image | null = null;
  private floorGridGfx: Phaser.GameObjects.Graphics | null = null;
  private lastWorldPhase: WorldTimePhase | null = null;
  private worldTimeRefreshTimer = 0;
  private kitchenSteamTimer = 0;
  private dustMoteTimer = 0;
  private lowPerfMode = false;
  private lastPresenceEmitAt = 0;
  private presenceSeq = 0;
  private myAvatar: CoupleAvatarEntity | null = null;
  private partnerAvatar: CoupleAvatarEntity | null = null;
  private proximityHeartGfx: Phaser.GameObjects.Graphics | null = null;
  private proximityHeartIcon: Phaser.GameObjects.Text | null = null;
  private lastLocalEmoteAt = 0;
  private lastPartnerEmoteAt = 0;
  private unsubs: Array<() => void> = [];
  private isTransitioning = false;
  private isShuttingDown = false;
  private minZoom = 0.65;
  private maxZoom = 1.9;
  private isDraggingCam = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartScrollX = 0;
  private camStartScrollY = 0;
  private touchTracker = new TouchGestureTracker();
  private cleanupTouchListeners: (() => void) | null = null;
  private lastCamMid: { x: number; y: number } = { x: HOUSE_WIDTH / 2, y: HOUSE_HEIGHT / 2 + 8 };
  private lastViewportSize: { width: number; height: number } = { width: 0, height: 0 };
  private checkpointTimer = 0;
  private lastCheckpointSigs = new Map<string, string>();
  private saveSeq = 0;
  private onPageHideBound: (() => void) | null = null;

  constructor() {
    super('HouseScene');
  }

  create(data?: { snapshot?: WorldSnapshotForEngine | null; enteringPetId?: string }): void {
    this.isTransitioning = false;
    this.isShuttingDown = false;
    this.editMode = false;
    this.isDraggingFurniture = false;
    this.selectedFurnId = null;
    this.lastCheckpointSigs.clear();
    this.latestSnapshot = data?.snapshot ?? getLatestWorldSnapshot() ?? this.latestSnapshot;

    // Slight drag threshold so tapping furniture never accidentally triggers a drag
    this.input.dragDistanceThreshold = 6;

    this.navGrid = new NavigationGrid(HOUSE_WIDTH, HOUSE_HEIGHT, 28);

    // 1. Cozy interior walls & honey-oak floor + soft radial glow & smoke/dust textures
    registerShadowTextures(this);
    registerEnvironmentTextures(this);
    const bgKey = buildHouseInteriorTexture(this);
    this.add.image(0, 0, bgKey).setOrigin(0, 0).setDepth(-100);

    // 1b. Subtle floor placement grid overlay (visible only in Bài trí / Decorate mode)
    this.floorGridGfx = this.add.graphics().setDepth(-80).setVisible(false);
    this.drawFloorGrid();

    // Ambient dynamic lighting layer driven by synchronized WorldTimeCycle (decoupled from UI Dark Mode!)
    const urlTimeOverride = readInitialWorldTimeOverride();
    if (urlTimeOverride) {
      setWorldTimeOverride(urlTimeOverride);
    }
    const initLight = computeWorldLighting();
    this.lastWorldPhase = null;
    this.warmOverlay = this.add
      .rectangle(HOUSE_WIDTH / 2, HOUSE_HEIGHT / 2, HOUSE_WIDTH, HOUSE_HEIGHT, initLight.ambientColor, initLight.ambientAlpha * 0.6)
      .setDepth(1500);
    this.windowTintOverlay = this.add.graphics().setDepth(-85).setBlendMode(Phaser.BlendModes.ADD);
    this.lampGlowHalo = this.add
      .image(165, 385, 'tg_soft_glow')
      .setDisplaySize(320, 320)
      .setTint(0xffcf70)
      .setDepth(1505)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setVisible(false);

    // 2. Spawn interactive furniture (clone defs so we never mutate shared module constants!)
    for (const rawDef of HOUSE_DEFAULT_FURNITURE) {
      this.spawnFurniture({ ...rawDef });
    }

    // 3. Exit hint label cleanly above doorway mat
    this.add
      .text(520, 636, '↓ Ra sân vườn', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#5a3642',
        backgroundColor: 'rgba(255,249,242,0.94)',
        padding: { x: 9, y: 3 },
      })
      .setOrigin(0.5, 0.5)
      .setDepth(900);

    // Hydrate saved furniture layout BEFORE initial collider rebuild so pets spawn cleanly!
    if (this.latestSnapshot) {
      this.hydrateFurniturePositions(this.latestSnapshot);
    }
    this.rebuildNavColliders();

    // 4. Camera setup — center room cleanly on wide screens, clamp on small mobile screens
    const cam = this.cameras.main;
    cam.setBackgroundColor('#33242b');
    this.updateZoomBounds();
    cam.setZoom(this.getIdealZoom());
    this.applyCameraBounds();
    cam.centerOn(HOUSE_WIDTH / 2, HOUSE_HEIGHT / 2 + 8);
    this.lastCamMid = { x: HOUSE_WIDTH / 2, y: HOUSE_HEIGHT / 2 + 8 };
    this.lastViewportSize = { width: this.scale.width, height: this.scale.height };
    cam.fadeIn(320, 255, 248, 242);

    // 5. Charming Chibi Couple Avatars inside the House (A* pathfinding enabled!)
    const snap = this.latestSnapshot;
    const myHash = (snap?.userId ?? '').split('').reduce((a, c) => (a + c.charCodeAt(0)) | 0, 0);
    const houseSpawnX = snap?.isDemoMode ? 470 : myHash % 2 === 0 ? 470 : 575;
    this.myAvatar = new CoupleAvatarEntity(this, {
      x: houseSpawnX,
      y: 590,
      avatarKey: snap?.avatarKey ?? 'bunny_peach',
      displayName: snap?.displayName || 'Bạn',
      isPartner: false,
      navGrid: this.navGrid,
      onTap: () => {
        soundEngine.unlock();
        this.triggerLocalEmote('wave');
      },
    });
    this.partnerAvatar = new CoupleAvatarEntity(this, {
      x: 575,
      y: 590,
      avatarKey: snap?.partnerAvatarKey ?? 'bear_honey',
      displayName: snap?.partnerName || 'Người yêu',
      isPartner: true,
      navGrid: this.navGrid,
      onTap: () => {
        soundEngine.unlock();
        this.triggerLocalEmote('hug');
      },
    });
    this.partnerAvatar.setVisible(Boolean(snap?.isDemoMode));
    this.applyHouseLighting(true);
    this.proximityHeartGfx = this.add.graphics().setDepth(1480);
    this.proximityHeartIcon = this.add
      .text(0, 0, '💞', { fontSize: '18px' })
      .setOrigin(0.5, 0.5)
      .setDepth(1820)
      .setVisible(false);

    // 6. Input & Drag-and-Drop setup
    this.setupInput();
    this.wireUIEvents();

    if (this.latestSnapshot) {
      if (data?.enteringPetId) {
        this.selectedPetId = data.enteringPetId;
      }
      this.applySnapshot(this.latestSnapshot);
      // Persist checkpoint immediately if user entered from yard with a pet
      if (data?.enteringPetId) {
        this.emitPetCheckpoints(true);
      }
    }

    this.onPageHideBound = () => this.emitPetCheckpoints(true);
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.onPageHideBound);
    }

    engineEvents.emit('scene:changed', { scene: 'house' });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
  }

  private spawnFurniture(def: WorldObjectDef): void {
    const baseShadowW = (def.shadow?.rx ?? 0) * 2.15;
    const baseShadowH = (def.shadow?.ry ?? 0) * 2.15;
    const isRectFurn = def.texture === 'furn_bed' || def.texture === 'furn_sofa' || def.texture === 'furn_wardrobe' || def.texture === 'furn_kitchen';
    const shadow = def.shadow
      ? this.add
          .image(def.x + 5, def.y + (def.shadow.oy ?? 0) + 3, isRectFurn ? 'tg_shadow_building' : 'tg_shadow_oval')
          .setDisplaySize(baseShadowW, baseShadowH)
          .setAlpha(Math.min(0.32, (def.shadow.alpha ?? 0.18) * 1.35))
          .setDepth(def.y - 3)
      : undefined;
    const contactShadow = def.shadow
      ? this.add
          .image(def.x, def.y + (def.shadow.oy ?? 0) - 1, 'tg_shadow_contact')
          .setDisplaySize(baseShadowW * 0.82, Math.max(8, baseShadowH * 0.42))
          .setAlpha(Math.min(0.28, (def.shadow.alpha ?? 0.18) * 1.2))
          .setDepth(def.y - 2)
      : undefined;

    // Use center origin so 90/180/270 deg rotations spin cleanly in place around the visual center
    // while keeping def.x / def.y as the ground anchor (100% backward compatible with saved DB coords).
    const sprite = this.add.image(def.x, def.y, def.texture);
    sprite.setScale(def.scale ?? 1);
    const centerOffsetY = sprite.displayHeight * 0.4; // matches previous (0.9 - 0.5) anchor offset
    sprite.setOrigin(0.5, 0.5);
    sprite.setPosition(def.x, def.y - centerOffsetY);
    sprite.setDepth(def.y);
    sprite.setInteractive({ useHandCursor: true, draggable: true });
    sprite.setData('defId', def.id);

    const selectionRing =
      def.category !== 'door'
        ? this.add
            .rectangle(def.x, def.y - centerOffsetY, sprite.displayWidth + 12, sprite.displayHeight + 12)
            .setFillStyle(0xffe49e, 0.14)
            .setStrokeStyle(2.5, 0xe55e82, 0.92)
            .setDepth(def.y + 1)
            .setVisible(false)
        : undefined;

    const selectionHandles =
      def.category !== 'door'
        ? this.add.graphics().setDepth(def.y + 2).setVisible(false)
        : undefined;

    const fv: FurnitureVisual = {
      def,
      defaultX: def.x,
      defaultY: def.y,
      centerOffsetY,
      baseShadowW,
      baseShadowH,
      sprite,
      shadow,
      contactShadow,
      selectionRing,
      selectionHandles,
      baseScale: def.scale ?? 1,
      rotation: 0,
    };

    sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      if (this.editMode && def.category !== 'door') return;
      sprite.setTint(0xfff4df);
    });
    sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      if (this.editMode) {
        this.selectFurniture(this.selectedFurnId);
        return;
      }
      sprite.clearTint();
    });
    sprite.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer)) return;
        if (pointer.getDistance() > 14) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        if (this.editMode) {
          if (def.category !== 'door') this.selectFurniture(def.id);
          return;
        }
        this.onFurnitureTapped(def);
      }
    );

    sprite.on(Phaser.Input.Events.GAMEOBJECT_DRAG_START, () => {
      if (!this.editMode || def.category === 'door') return;
      this.isDraggingFurniture = true;
      this.isDraggingCam = false;
      this.selectFurniture(def.id);
      this.tweens.add({
        targets: sprite,
        scale: fv.baseScale * 1.055,
        duration: 110,
        ease: 'Sine.easeOut',
      });
      if (fv.shadow) fv.shadow.setAlpha(Math.min(0.45, (fv.def.shadow?.alpha ?? 0.18) * 1.75));
      if (fv.contactShadow) fv.contactShadow.setAlpha(0.12);
      if (!fv.pendingSave) {
        fv.pendingSave = {
          requestId: '',
          prevX: def.x,
          prevY: def.y,
          prevFlipped: sprite.flipX,
          prevRotation: fv.rotation,
        };
      }
    });

    sprite.on(Phaser.Input.Events.GAMEOBJECT_DRAG, (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      if (!this.editMode || def.category === 'door') return;
      this.isDraggingFurniture = true;
      const cx = Phaser.Math.Clamp(dragX, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX);
      const cy = Phaser.Math.Clamp(dragY + fv.centerOffsetY, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY);
      this.applyFurnitureVisualTransform(fv, cx, cy, sprite.flipX, fv.rotation);
    });

    sprite.on(Phaser.Input.Events.GAMEOBJECT_DRAG_END, () => {
      if (!this.editMode || def.category === 'door') return;
      this.isDraggingFurniture = false;
      this.tweens.add({
        targets: sprite,
        scale: fv.baseScale,
        duration: 160,
        ease: 'Back.easeOut',
      });
      if (fv.shadow) fv.shadow.setAlpha(Math.min(0.32, (fv.def.shadow?.alpha ?? 0.18) * 1.35));
      if (fv.contactShadow) fv.contactShadow.setAlpha(Math.min(0.28, (fv.def.shadow?.alpha ?? 0.18) * 1.2));
      const nextX = Math.round(Phaser.Math.Clamp(sprite.x, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX));
      const nextY = Math.round(Phaser.Math.Clamp(sprite.y + fv.centerOffsetY, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY));
      const prev = fv.pendingSave ?? {
        requestId: '',
        prevX: def.x,
        prevY: def.y,
        prevFlipped: sprite.flipX,
        prevRotation: fv.rotation,
      };
      this.commitFurnitureTransform(fv, nextX, nextY, sprite.flipX, fv.rotation, prev);
    });

    this.furnVisuals.set(def.id, fv);
  }

  private applyFurnitureVisualTransform(
    fv: FurnitureVisual,
    anchorX: number,
    anchorY: number,
    flipped: boolean,
    rotation: number
  ): void {
    const swap = rotation === 90 || rotation === 270;
    const visualY = anchorY - fv.centerOffsetY;
    fv.sprite
      .setPosition(anchorX, visualY)
      .setDepth(anchorY)
      .setFlipX(flipped)
      .setAngle(rotation);
    if (fv.shadow) {
      const shW = swap ? Math.max(fv.baseShadowH * 1.4, fv.baseShadowW * 0.52) : fv.baseShadowW;
      const shH = swap ? Math.min(fv.baseShadowW * 0.55, fv.baseShadowH * 1.7) : fv.baseShadowH;
      const sy = visualY + (swap ? 14 : fv.centerOffsetY + (fv.def.shadow?.oy ?? 0));
      fv.shadow
        .setPosition(anchorX + 5, sy + 3)
        .setDisplaySize(shW, shH)
        .setDepth(anchorY - 3);
      if (fv.contactShadow) {
        fv.contactShadow
          .setPosition(anchorX, sy - 1)
          .setDisplaySize(shW * 0.82, Math.max(8, shH * 0.42))
          .setDepth(anchorY - 2);
      }
    }
    if (fv.selectionRing) {
      const rw = (swap ? fv.sprite.displayHeight : fv.sprite.displayWidth) + 12;
      const rh = (swap ? fv.sprite.displayWidth : fv.sprite.displayHeight) + 12;
      fv.selectionRing
        .setPosition(anchorX, visualY)
        .setSize(rw, rh)
        .setDepth(anchorY + 1);
      if (fv.selectionHandles) {
        const g = fv.selectionHandles;
        g.clear();
        const lx = anchorX - rw / 2;
        const rx = anchorX + rw / 2;
        const ty = visualY - rh / 2;
        const by = visualY + rh / 2;
        g.fillStyle(0xffffff, 1);
        g.lineStyle(2.5, 0xe55e82, 1);
        const corners: ReadonlyArray<readonly [number, number]> = [
          [lx, ty],
          [rx, ty],
          [lx, by],
          [rx, by],
        ];
        for (const [cx, cy] of corners) {
          g.fillCircle(cx, cy, 5.5);
          g.strokeCircle(cx, cy, 5.5);
        }
        g.setDepth(anchorY + 2);
      }
    }
  }

  private drawFloorGrid(): void {
    const g = this.floorGridGfx;
    if (!g) return;
    g.clear();
    const { minX, maxX, minY, maxY } = HOUSE_FURNITURE_BOUNDS;
    const step = 48;
    g.lineStyle(1, 0xfff8eb, 0.34);
    for (let x = minX; x <= maxX; x += step) {
      g.beginPath();
      g.moveTo(x, minY - 40);
      g.lineTo(x, maxY + 12);
      g.strokePath();
    }
    for (let y = minY - 40; y <= maxY + 12; y += step) {
      g.beginPath();
      g.moveTo(minX, y);
      g.lineTo(maxX, y);
      g.strokePath();
    }
    g.lineStyle(2, 0xe55e82, 0.35);
    g.strokeRoundedRect(minX, minY - 40, maxX - minX, maxY - minY + 52, 12);
  }

  private selectFurniture(furnId: string | null): void {
    this.selectedFurnId = furnId;
    for (const [id, fv] of this.furnVisuals) {
      if (fv.def.category === 'door') continue;
      if (!this.editMode) {
        fv.sprite.clearTint();
        fv.selectionRing?.setVisible(false);
        fv.selectionHandles?.setVisible(false);
      } else if (id === furnId) {
        fv.sprite.setTint(0xffe6ad);
        fv.selectionRing?.setVisible(true);
        fv.selectionHandles?.setVisible(true);
        this.applyFurnitureVisualTransform(fv, fv.def.x, fv.def.y, fv.sprite.flipX, fv.rotation);
      } else {
        fv.sprite.setTint(0xfff7e6);
        fv.selectionRing?.setVisible(false);
        fv.selectionHandles?.setVisible(false);
      }
    }
    if (furnId && this.editMode) {
      const fv = this.furnVisuals.get(furnId);
      if (fv) {
        engineEvents.emit('house:selectedFurniture', {
          furnId,
          label: fv.def.label,
          flipped: fv.sprite.flipX,
          rotation: fv.rotation,
        });
        return;
      }
    }
    engineEvents.emit('house:selectedFurniture', null);
  }

  private commitFurnitureTransform(
    fv: FurnitureVisual,
    nextX: number,
    nextY: number,
    nextFlipped: boolean,
    nextRotation: number,
    prev: { prevX: number; prevY: number; prevFlipped: boolean; prevRotation: number }
  ): void {
    const dbItemId = HOUSE_DB_ITEM_MAP[fv.def.id];
    const normRot = ((Math.round(nextRotation / 90) * 90) % 360 + 360) % 360;

    fv.def.x = nextX;
    fv.def.y = nextY;
    fv.rotation = normRot;
    this.applyFurnitureVisualTransform(fv, nextX, nextY, nextFlipped, normRot);

    this.rebuildNavColliders();
    const updatedDefs = Array.from(this.furnVisuals.values(), (x) => x.def);
    for (const pet of this.pets.values()) {
      pet.setWorldObjects(updatedDefs);
    }
    soundEngine.playPlace();

    if (dbItemId && fv.def.decorationSlot !== undefined && fv.def.room) {
      const requestId = `furn-${++this.saveSeq}-${Date.now()}`;
      // Preserve last server-confirmed transform if a previous save is still in-flight
      const rollbackBase = fv.pendingSave
        ? {
            prevX: fv.pendingSave.prevX,
            prevY: fv.pendingSave.prevY,
            prevFlipped: fv.pendingSave.prevFlipped,
            prevRotation: fv.pendingSave.prevRotation,
          }
        : prev;
      fv.pendingSave = { requestId, ...rollbackBase };
      engineEvents.emit('decoration:moved', {
        requestId,
        room: fv.def.room,
        itemId: dbItemId,
        slotIndex: fv.def.decorationSlot,
        x: nextX,
        y: nextY,
        flipped: nextFlipped,
        rotation: normRot,
      });
      if (this.selectedFurnId === fv.def.id) {
        engineEvents.emit('house:selectedFurniture', {
          furnId: fv.def.id,
          label: fv.def.label,
          flipped: nextFlipped,
          rotation: normRot,
        });
      }
      // NOTE: Success toast is emitted ONLY after server confirms via saveDecorationLayout!
    } else {
      fv.pendingSave = undefined;
    }
  }

  private applySaveResult(payload: {
    requestId: string;
    ok: boolean;
    error?: string;
  }): void {
    for (const fv of this.furnVisuals.values()) {
      if (!fv.pendingSave || fv.pendingSave.requestId !== payload.requestId) continue;
      if (!payload.ok) {
        // Roll back cleanly when server rejects or offline
        const { prevX, prevY, prevFlipped, prevRotation } = fv.pendingSave;
        fv.def.x = prevX;
        fv.def.y = prevY;
        fv.rotation = prevRotation;
        this.applyFurnitureVisualTransform(fv, prevX, prevY, prevFlipped, prevRotation);
        this.rebuildNavColliders();
        const updatedDefs = Array.from(this.furnVisuals.values(), (x) => x.def);
        for (const pet of this.pets.values()) {
          pet.setWorldObjects(updatedDefs);
        }
        if (this.selectedFurnId === fv.def.id) {
          engineEvents.emit('house:selectedFurniture', {
            furnId: fv.def.id,
            label: fv.def.label,
            flipped: prevFlipped,
            rotation: prevRotation,
          });
        }
      }
      fv.pendingSave = undefined;
      break;
    }
  }

  private rebuildNavColliders(): void {
    const cols: WorldCollider[] = [
      // Back wall + side walls
      { id: 'wall_top', x: 0, y: 0, w: HOUSE_WIDTH, h: 220 },
      { id: 'wall_left', x: 0, y: 0, w: 96, h: HOUSE_HEIGHT },
      { id: 'wall_right', x: HOUSE_WIDTH - 96, y: 0, w: 96, h: HOUSE_HEIGHT },
      { id: 'wall_bottom', x: 0, y: HOUSE_HEIGHT - 64, w: HOUSE_WIDTH, h: 64 },
    ];

    for (const fv of this.furnVisuals.values()) {
      if (fv.def.collider) {
        const swap = fv.rotation === 90 || fv.rotation === 270;
        const w = swap ? fv.def.collider.h : fv.def.collider.w;
        const h = swap ? fv.def.collider.w : fv.def.collider.h;
        cols.push({
          id: fv.def.id,
          x: fv.def.x - w * 0.5,
          y: fv.def.y - h * 0.85,
          w,
          h,
          kind: fv.def.collider.kind,
        });
      }
    }
    this.navGrid.rebuild(cols, 10, 0);
    this.myAvatar?.setNavGrid(this.navGrid);
    this.partnerAvatar?.setNavGrid(this.navGrid);
    this.syncLampHaloPosition();
  }

  private syncLampHaloPosition(): void {
    const lamp = this.furnVisuals.get('furn_lamp');
    if (lamp && this.lampGlowHalo) {
      this.lampGlowHalo.setPosition(lamp.def.x, lamp.def.y - 60);
    }
  }

  private applyHouseLighting(forceEmit = false): void {
    const light = computeWorldLighting();
    const lampOffDim = this.lampWarm ? 0 : 0.28;
    const baseAmbient = this.lampWarm ? light.ambientAlpha * 0.48 : Math.max(light.ambientAlpha * 0.72, 0.24);
    if (this.warmOverlay) {
      this.warmOverlay.setFillStyle(
        this.lampWarm ? light.ambientColor : 0x1a142d,
        Math.min(0.42, baseAmbient + lampOffDim * 0.35)
      );
    }
    if (this.windowTintOverlay) {
      this.windowTintOverlay.clear();
      const gentleAlpha = Math.min(0.11, light.windowAlpha * 0.52);
      if (gentleAlpha > 0.015) {
        this.windowTintOverlay.fillStyle(light.windowColor, gentleAlpha);
        // Twin window diagonal light shafts across honey-oak floor (softened to prevent tile/rug blowout!)
        this.windowTintOverlay.beginPath();
        this.windowTintOverlay.moveTo(284, 212);
        this.windowTintOverlay.lineTo(388, 212);
        this.windowTintOverlay.lineTo(476, 378);
        this.windowTintOverlay.lineTo(342, 378);
        this.windowTintOverlay.closePath();
        this.windowTintOverlay.fillPath();

        this.windowTintOverlay.beginPath();
        this.windowTintOverlay.moveTo(644, 212);
        this.windowTintOverlay.lineTo(748, 212);
        this.windowTintOverlay.lineTo(836, 378);
        this.windowTintOverlay.lineTo(702, 378);
        this.windowTintOverlay.closePath();
        this.windowTintOverlay.fillPath();
      }
    }
    this.syncLampHaloPosition();
    if (this.lampGlowHalo) {
      const glowStrength = this.lampWarm ? Math.max(0.14, light.warmLightIntensity * 0.56) : 0;
      this.lampGlowHalo.setVisible(glowStrength > 0.01);
      if (glowStrength > 0.01) this.lampGlowHalo.setAlpha(glowStrength);
    }
    const avGlow = this.lampWarm ? light.warmLightIntensity * 0.14 : 0.1;
    this.myAvatar?.setNightGlow(avGlow);
    this.partnerAvatar?.setNightGlow(avGlow);

    if (forceEmit || this.lastWorldPhase !== light.phase) {
      this.lastWorldPhase = light.phase;
      engineEvents.emit('world:timeChanged', {
        phase: light.phase,
        labelVi: light.labelVi,
        emoji: light.emoji,
        progress: light.progress,
      });
    }
  }

  private isPointerOverHud(pointer: Phaser.Input.Pointer): boolean {
    const ev = pointer.event as Event | undefined;
    const target = ev?.target as Node | null | undefined;
    const canvas = this.game?.canvas;
    if (!target || !canvas) return false;
    return target !== canvas && !canvas.contains(target);
  }

  private setupInput(): void {
    const resetGestures = () => {
      this.touchTracker.clear();
      this.isDraggingCam = false;
    };

    const canvas = this.game?.canvas;
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') resetGestures();
    };
    const onPointerCancel = (e: PointerEvent) => {
      const remaining = this.touchTracker.onUpOrCancel(e.pointerId);
      if (remaining) {
        this.dragStartX = remaining.x;
        this.dragStartY = remaining.y;
        this.camStartScrollX = this.cameras.main.scrollX;
        this.camStartScrollY = this.cameras.main.scrollY;
      } else if (this.touchTracker.getCount() === 0) {
        resetGestures();
      }
    };
    if (canvas) {
      canvas.addEventListener('pointercancel', onPointerCancel, { passive: true });
      canvas.addEventListener('touchcancel', resetGestures, { passive: true });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', resetGestures);
      document.addEventListener('visibilitychange', onVisibility);
    }
    this.cleanupTouchListeners = () => {
      if (canvas) {
        canvas.removeEventListener('pointercancel', onPointerCancel);
        canvas.removeEventListener('touchcancel', resetGestures);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', resetGestures);
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };

    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        const overHud = this.isPointerOverHud(pointer);
        this.touchTracker.onDown(pointer.id, pointer.x, pointer.y, overHud);
        if (overHud) return;
        soundEngine.unlock();
        if (this.touchTracker.isPinching()) {
          this.isDraggingCam = false;
          return;
        }
        // In edit mode, allow panning when dragging empty floor (touching furniture drags it instead).
        const canPan = !this.isDraggingFurniture && (!this.editMode || currentlyOver.length === 0);
        if (canPan) {
          this.isDraggingCam = true;
          this.dragStartX = pointer.x;
          this.dragStartY = pointer.y;
          this.camStartScrollX = this.cameras.main.scrollX;
          this.camStartScrollY = this.cameras.main.scrollY;
        }
      }
    );

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      const cam = this.cameras.main;
      const isTracked = this.touchTracker.onMove(pointer.id, pointer.x, pointer.y);
      if (this.touchTracker.isPinching()) {
        const ratio = this.touchTracker.consumePinchRatio();
        if (ratio !== null) {
          cam.setZoom(Phaser.Math.Clamp(cam.zoom * ratio, this.minZoom, this.maxZoom));
          this.applyCameraBounds();
        }
        return;
      }
      if (this.isDraggingFurniture || !this.isDraggingCam || !pointer.isDown || !isTracked) return;
      const dx = (pointer.x - this.dragStartX) / cam.zoom;
      const dy = (pointer.y - this.dragStartY) / cam.zoom;
      cam.setScroll(this.camStartScrollX - dx, this.camStartScrollY - dy);
    });

    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, (pointer: Phaser.Input.Pointer) => {
      const remaining = this.touchTracker.onUpOrCancel(pointer.id);
      if (remaining) {
        this.dragStartX = remaining.x;
        this.dragStartY = remaining.y;
        this.camStartScrollX = this.cameras.main.scrollX;
        this.camStartScrollY = this.cameras.main.scrollY;
        return;
      }
      if (this.touchTracker.getCount() === 0) resetGestures();
    });

    this.input.on(
      Phaser.Input.Events.POINTER_UP,
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        const wasPinching = this.touchTracker.isPinching();
        const remaining = this.touchTracker.onUpOrCancel(pointer.id);
        if (remaining) {
          this.dragStartX = remaining.x;
          this.dragStartY = remaining.y;
          this.camStartScrollX = this.cameras.main.scrollX;
          this.camStartScrollY = this.cameras.main.scrollY;
          this.isDraggingCam = !this.isDraggingFurniture;
          return;
        }
        this.isDraggingCam = false;
        if (wasPinching) return;
        if (this.isPointerOverHud(pointer)) return;
        if (currentlyOver.length > 0 || pointer.getDistance() > 14) return;
        if (this.editMode) {
          this.selectFurniture(null);
          return;
        }
        engineEvents.emit('wheel:close', undefined);
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        if (this.selectedPetId) {
          const pet = this.pets.get(this.selectedPetId);
          if (pet) pet.walkTo(worldPt.x, worldPt.y, { playerControlled: true });
        } else if (this.myAvatar) {
          const ax = Phaser.Math.Clamp(worldPt.x, HOUSE_FURNITURE_BOUNDS.minX, HOUSE_FURNITURE_BOUNDS.maxX);
          const ay = Phaser.Math.Clamp(worldPt.y, HOUSE_FURNITURE_BOUNDS.minY, HOUSE_FURNITURE_BOUNDS.maxY);
          this.myAvatar.walkTo(ax, ay);
          const dest = this.myAvatar.getDestination() ?? { x: ax, y: ay };
          const nowTs = Date.now();
          if (nowTs - this.lastPresenceEmitAt > 450) {
            this.lastPresenceEmitAt = nowTs;
            engineEvents.emit('presence:update', {
              scene: 'house',
              x: Math.round(dest.x),
              y: Math.round(dest.y),
              facing: this.myAvatar.getFacing(),
              isMoving: true,
              sittingAt: null,
              seq: ++this.presenceSeq,
            });
          }
        }
      }
    );

    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_p: Phaser.Input.Pointer, _o: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        const cam = this.cameras.main;
        cam.setZoom(Phaser.Math.Clamp(cam.zoom - dy * 0.001, this.minZoom, this.maxZoom));
        this.applyCameraBounds();
      }
    );
  }

  private wireUIEvents(): void {
    this.unsubs.push(
      uiEvents.on('world:snapshot', (snap) => {
        this.latestSnapshot = snap;
        this.applySnapshot(snap);
      }),
      uiEvents.on('world:switchScene', ({ scene }) => {
        if (scene === 'yard') this.exitToYard();
      }),
      uiEvents.on('pet:select', ({ petId }) => {
        if (!petId) {
          this.selectedPetId = null;
          for (const ent of this.pets.values()) ent.setSelectedHighlight(false);
          return;
        }
        if (this.pets.has(petId)) {
          this.selectedPetId = petId;
          for (const [id, ent] of this.pets) ent.setSelectedHighlight(id === petId);
        }
      }),
      uiEvents.on('house:toggleEditMode', ({ enabled }) => {
        this.editMode = enabled;
        this.floorGridGfx?.setVisible(enabled);
        if (!enabled) {
          this.selectFurniture(null);
        } else {
          this.selectFurniture(null);
        }
        engineEvents.emit('toast', {
          kind: 'info',
          replaceKey: 'mode_edit',
          text: enabled
            ? 'Chế độ bài trí: kéo thả, lật hoặc xoay mọi nội thất!'
            : 'Đã khóa bố cục phòng.',
        });
      }),
      uiEvents.on('settings:theme', () => {
        // Interior ambient light follows synchronized WorldTimeCycle + lamp toggle, NOT UI Dark Mode!
        this.applyHouseLighting(false);
      }),
      uiEvents.on('world:setTimeOverride', ({ phase }) => {
        setWorldTimeOverride(phase);
        this.applyHouseLighting(true);
      }),
      uiEvents.on('house:transformSelected', ({ flip, rotateDelta, reset }) => {
        if (!this.editMode || !this.selectedFurnId) return;
        const fv = this.furnVisuals.get(this.selectedFurnId);
        if (!fv || fv.def.category === 'door') return;
        const prev = {
          prevX: fv.def.x,
          prevY: fv.def.y,
          prevFlipped: fv.sprite.flipX,
          prevRotation: fv.rotation,
        };
        if (reset) {
          this.commitFurnitureTransform(fv, fv.defaultX, fv.defaultY, false, 0, prev);
          return;
        }
        const nextFlip = flip ? !fv.sprite.flipX : fv.sprite.flipX;
        const nextRot = rotateDelta ? fv.rotation + rotateDelta : fv.rotation;
        this.commitFurnitureTransform(fv, fv.def.x, fv.def.y, nextFlip, nextRot, prev);
      }),
      uiEvents.on('decoration:saveResult', (res) => {
        this.applySaveResult(res);
      }),
      uiEvents.on('camera:zoom', ({ delta, absolute }) => {
        const cam = this.cameras.main;
        const target = absolute !== undefined ? absolute : cam.zoom + delta;
        cam.zoomTo(Phaser.Math.Clamp(target, this.minZoom, this.maxZoom), 180, 'Sine.easeOut', true);
      }),
      uiEvents.on('camera:reset', () => {
        this.cameras.main.pan(HOUSE_WIDTH / 2, HOUSE_HEIGHT / 2 + 20, 280, 'Sine.easeOut', true);
      }),
      uiEvents.on('pet:command', ({ petId, command, itemId }) => {
        const pet = this.pets.get(petId) ?? this.getActivePet();
        if (!pet) return;
        if (command === 'pet') {
          pet.playAnim('petting', true);
          soundEngine.playHeart();
          this.emitPetAction(pet, 'pet', itemId);
        } else if (command === 'feed') {
          this.sendPetToFurn(pet, 'indoor_bowl', 'feed_quick', itemId);
        } else if (command === 'play') {
          const snapPet = this.latestSnapshot?.pets.find((p) => p.id === pet.petId);
          if (snapPet && computeDisplayPetStats(snapPet).energy < PET_PLAY_MIN_ENERGY) {
            pet.playAnim('sad', true);
            engineEvents.emit('toast', {
              kind: 'info',
              replaceKey: 'pet_tired',
              text: '😴 Bé mệt rồi, hãy cho bé ngủ nghỉ để hồi sức nhé!',
            });
            return;
          }
          this.sendPetToFurn(pet, 'indoor_ball', 'play_ball');
        } else if (command === 'sleep') {
          this.sendPetToFurn(pet, 'pet_bed_house', 'sleep_pet');
        } else if (command === 'bathe') {
          const bathUses = this.latestSnapshot?.couple?.bath_sponge_uses ?? 5;
          if (bathUses <= 0) {
            engineEvents.emit('toast', {
              kind: 'error',
              text: 'Đã hết lượt bông tắm! Hãy mua thêm Bông Tắm tại Cửa Hàng.',
            });
            engineEvents.emit('farmShop:open', { tab: 'care' });
            return;
          }
          pet.playAnim('bathe', true);
          pet.emitBurst('bubble', 8);
          soundEngine.playWater();
          this.emitPetAction(pet, 'bathe');
        } else if (command === 'fish') {
          this.exitToYard();
        }
      }),
      uiEvents.on('remote:petEvent', (evt: RemotePetEvent) => {
        if (evt.scene !== 'house') return;
        const pet = this.pets.get(evt.petId);
        if (!pet) return;
        if (evt.targetX !== undefined && evt.targetY !== undefined) {
          pet.walkTo(evt.targetX, evt.targetY, { fromNetwork: true, playerControlled: true });
        } else {
          if (Math.hypot(pet.x - evt.x, pet.y - evt.y) > 90) pet.setPosition(evt.x, evt.y);
          pet.setFacing(evt.facing);
          if (evt.anim !== 'walk' && evt.anim !== 'run') pet.playAnim(evt.anim);
        }
      }),
      uiEvents.on('remote:presence', ({ partners }: { partners: RemotePresenceState[] }) => {
        const p = partners.find((x) => x.scene === 'house');
        if (!this.partnerAvatar) return;
        if (p) {
          this.partnerAvatar.setProfile(p.displayName || 'Người yêu', p.avatarKey);
          const myAv = this.myAvatar;
          const overlapsDefault = !p.isMoving && myAv && Math.hypot(myAv.x - p.x, myAv.y - p.y) < 42;
          const displayX = overlapsDefault ? p.x + 68 : p.x;
          if (!this.partnerAvatar.visible) {
            this.partnerAvatar.resetRemoteSequence();
            this.partnerAvatar.setVisible(true).walkTo(displayX, p.y, { instant: true });
          } else if (this.partnerAvatar.acceptRemotePacket(p.seq, p.updatedAt)) {
            this.partnerAvatar.walkTo(displayX, p.y, { fromNetwork: true });
          }
        } else if (!this.latestSnapshot?.isDemoMode) {
          this.partnerAvatar.setVisible(false);
          this.partnerAvatar.resetRemoteSequence();
        }
      }),
      uiEvents.on('couple:sendEmote', ({ emote }) => {
        this.triggerLocalEmote(emote);
      }),
      uiEvents.on('remote:coupleEmote', (evt) => {
        if (evt.scene !== 'house' || !this.partnerAvatar) return;
        this.partnerAvatar.setVisible(true);
        this.partnerAvatar.playEmote(evt.emote);
        const now = Date.now();
        this.lastPartnerEmoteAt = now;
        const meta = COUPLE_EMOTE_META[evt.emote];
        soundEngine.playHeart();
        engineEvents.emit('toast', {
          kind: 'info',
          replaceKey: 'partner_emote',
          text: `${meta.emoji} ${evt.actorName || 'Người yêu'} vừa ${meta.label.toLowerCase()} với bạn!`,
        });
        if (now - this.lastLocalEmoteAt < 5000) {
          this.triggerCoupleDuoBurst(evt.emote);
        }
      })
    );
  }

  private triggerLocalEmote(emote: CoupleEmoteType): void {
    if (!this.myAvatar) return;
    soundEngine.unlock();
    soundEngine.playHeart();
    this.myAvatar.playEmote(emote);
    const now = Date.now();
    this.lastLocalEmoteAt = now;
    engineEvents.emit('couple:emoteLocal', {
      actorId: this.latestSnapshot?.userId ?? 'me',
      actorName: this.latestSnapshot?.displayName ?? 'Bạn',
      emote,
      scene: 'house',
      x: Math.round(this.myAvatar.x),
      y: Math.round(this.myAvatar.y),
      ts: now,
    });
    if (this.latestSnapshot?.isDemoMode && this.partnerAvatar?.visible) {
      this.time.delayedCall(420, () => {
        if (!this.partnerAvatar || this.isShuttingDown) return;
        this.partnerAvatar.playEmote(emote === 'hug' ? 'hug' : 'heart');
        this.triggerCoupleDuoBurst(emote);
      });
      return;
    }
    if (this.partnerAvatar?.visible && now - this.lastPartnerEmoteAt < 5000) {
      this.triggerCoupleDuoBurst(emote);
    }
  }

  private triggerCoupleDuoBurst(emote: CoupleEmoteType): void {
    if (!this.myAvatar || !this.partnerAvatar) return;
    const midX = (this.myAvatar.x + this.partnerAvatar.x) * 0.5;
    const midY = (this.myAvatar.y + this.partnerAvatar.y) * 0.5 - 38;
    for (let i = 0; i < 12; i++) {
      const p = this.add
        .text(midX + (Math.random() - 0.5) * 56, midY, i % 2 === 0 ? '💞' : '✨', { fontSize: '18px' })
        .setOrigin(0.5, 0.5)
        .setDepth(1900);
      this.tweens.add({
        targets: p,
        x: p.x + (Math.random() - 0.5) * 76,
        y: p.y - 64 - Math.random() * 32,
        alpha: { from: 1, to: 0 },
        duration: 1200,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
    engineEvents.emit('couple:duoBurst', {
      scene: 'house',
      emote,
      partnerName: this.latestSnapshot?.partnerName ?? 'Người yêu',
    });
  }

  private hydrateFurniturePositions(snap: WorldSnapshotForEngine): void {
    if (this.isDraggingFurniture || !snap.decorations?.length) return;
    let moved = false;
    for (const fv of this.furnVisuals.values()) {
      if (fv.pendingSave) continue; // don't overwrite an in-flight drag before server replies
      const dbItemId = HOUSE_DB_ITEM_MAP[fv.def.id];
      if (!dbItemId || fv.def.decorationSlot === undefined || !fv.def.room) continue;
      const row = snap.decorations.find(
        (d) =>
          d.room === fv.def.room &&
          d.slot_index === fv.def.decorationSlot &&
          d.item_id === dbItemId
      );
      if (!row) continue;
      const resolved = resolveFurniturePosition(row, fv.defaultX, fv.defaultY);
      if (
        resolved.hydrated &&
        (resolved.x !== fv.def.x ||
          resolved.y !== fv.def.y ||
          resolved.flipped !== fv.sprite.flipX ||
          resolved.rotation !== fv.rotation)
      ) {
        fv.def.x = resolved.x;
        fv.def.y = resolved.y;
        fv.rotation = resolved.rotation;
        this.applyFurnitureVisualTransform(fv, resolved.x, resolved.y, resolved.flipped, resolved.rotation);
        moved = true;
      }
    }
    if (moved) {
      this.rebuildNavColliders();
      const updatedDefs = Array.from(this.furnVisuals.values(), (fv) => fv.def);
      for (const pet of this.pets.values()) {
        pet.setWorldObjects(updatedDefs);
      }
    }
  }

  private applySnapshot(snap: WorldSnapshotForEngine): void {
    if (!this.scene || this.isShuttingDown || this.isTransitioning) return;
    soundEngine.setEnabled(snap.soundEnabled);
    this.myAvatar?.setProfile(snap.displayName || 'Bạn', snap.avatarKey);
    if (this.partnerAvatar) {
      this.partnerAvatar.setProfile(snap.partnerName || 'Người yêu', snap.partnerAvatarKey);
      if (snap.isDemoMode) this.partnerAvatar.setVisible(true);
    }
    this.hydrateFurniturePositions(snap);

    const spawns: ReadonlyArray<[number, number]> = [
      [480, 560],
      [580, 540],
      [640, 560],
    ];
    const currentDefs = Array.from(this.furnVisuals.values(), (fv) => fv.def);

    // Strictly render ONLY pets belonging to 'house' so no pet is duplicated across scenes!
    // (Fallback: if user entered house while all pets were tagged 'yard', keep active pet visible inside.)
    const housePets = snap.pets.filter((p) => (p.world_scene ?? 'yard') === 'house');
    const petsToShow = housePets.length > 0 ? housePets : snap.pets.slice(0, 1);
    const aliveIds = new Set(petsToShow.map((p) => p.id));

    for (const [id, ent] of this.pets) {
      if (!aliveIds.has(id)) {
        ent.destroy();
        this.pets.delete(id);
      }
    }

    petsToShow.forEach((p, idx) => {
      const stats = computeDisplayPetStats(p);
      const existing = this.pets.get(p.id);
      if (existing) {
        existing.syncStats({ name: p.name, colorVariant: p.color_variant, ...stats });
        return;
      }
      const [fx, fy] = spawns[idx % spawns.length]!;
      const spawn = resolvePetSpawnPosition(p, 'house', fx, fy);
      const entity = new PetEntity(this, {
        id: p.id,
        name: p.name,
        species: p.species,
        colorVariant: p.color_variant,
        x: spawn.x,
        y: spawn.y,
        ...stats,
        navGrid: this.navGrid,
        onTap: (tappedPet) => {
          this.selectedPetId = tappedPet.petId;
          tappedPet.playAnim('petting', true);
          soundEngine.playHeart();
          this.emitPetAction(tappedPet, 'pet');
        },
        onArrivalAction: (pet, actionId, objectId) => this.handleArrival(pet, actionId, objectId),
        onPositionBroadcast: (movedPet, target) => {
          engineEvents.emit('broadcast:petMove', {
            petId: movedPet.petId,
            actorId: snap.userId,
            scene: 'house',
            x: Math.round(movedPet.x),
            y: Math.round(movedPet.y),
            targetX: target ? Math.round(target.x) : undefined,
            targetY: target ? Math.round(target.y) : undefined,
            anim: movedPet.getAnimState(),
            facing: movedPet.getFacing(),
            ts: Date.now(),
          });
        },
      });
      entity.setFacing(spawn.facing);
      if (!stats.isSleeping && spawn.action !== 'idle') {
        entity.playAnim(spawn.action, true);
      }
      entity.setWorldObjects(currentDefs);
      this.pets.set(p.id, entity);
    });

    // Preserve explicit Chibi mode (selectedPetId === null); only clear if the selected pet left the house
    if (this.selectedPetId !== null && !this.pets.has(this.selectedPetId)) {
      this.selectedPetId = null;
    }
    for (const [id, ent] of this.pets) {
      ent.setSelectedHighlight(Boolean(this.selectedPetId && id === this.selectedPetId));
    }
  }

  private emitPetCheckpoints(force = false): void {
    if (!this.latestSnapshot) return;
    const nextPets = [...this.latestSnapshot.pets];
    let changedSnap = false;
    for (const pet of this.pets.values()) {
      const px = Math.round(pet.x);
      const py = Math.round(pet.y);
      const facing = pet.getFacing();
      const action = pet.getAnimState() as PetAnimState;
      const sig = `${pet.petId}|house|${Math.round(px / 8)}|${Math.round(py / 8)}|${facing}|${action}`;
      if (!force && sig === this.lastCheckpointSigs.get(pet.petId)) continue;
      this.lastCheckpointSigs.set(pet.petId, sig);
      engineEvents.emit('pet:positionCheckpoint', {
        petId: pet.petId,
        scene: 'house',
        x: px,
        y: py,
        facing,
        action,
      });
      const idx = nextPets.findIndex((x) => x.id === pet.petId);
      if (idx >= 0) {
        nextPets[idx] = {
          ...nextPets[idx]!,
          world_scene: 'house',
          world_x: px,
          world_y: py,
          facing,
          current_action: action,
        };
        changedSnap = true;
      }
    }
    if (changedSnap) {
      this.latestSnapshot = { ...this.latestSnapshot, pets: nextPets };
      setLatestWorldSnapshot(this.latestSnapshot);
    }
  }

  private getActivePet(): PetEntity | undefined {
    if (this.selectedPetId && this.pets.has(this.selectedPetId)) return this.pets.get(this.selectedPetId);
    return this.pets.values().next().value;
  }

  private onFurnitureTapped(def: WorldObjectDef): void {
    const act = def.actions[0];
    if (!act) return;
    if (act.id === 'toggle_lamp') {
      this.lampWarm = !this.lampWarm;
      soundEngine.playTap();
      this.applyHouseLighting(false);
      return;
    }
    if (act.id === 'open_style') {
      engineEvents.emit('modal:open', { modal: 'pet_style', targetId: this.selectedPetId ?? undefined });
      return;
    }
    const pet = this.getActivePet();
    if (!pet || !act.requiresPetMove) {
      if (act.id === 'exit_house') this.exitToYard();
      return;
    }
    this.sendPetToFurn(pet, def.id, act.id);
  }

  private sendPetToFurn(pet: PetEntity, furnId: string, actionId: string, itemId?: string | null): void {
    const fv = this.furnVisuals.get(furnId);
    if (!fv) return;
    pet.setData('pendingItemId', itemId ?? null);
    const tx = fv.def.x + (fv.def.interactOffset?.x ?? 0);
    const ty = fv.def.y + (fv.def.interactOffset?.y ?? 24);
    if (Math.hypot(pet.x - tx, pet.y - ty) < 42) {
      this.handleArrival(pet, actionId, furnId);
      return;
    }
    pet.walkTo(tx, ty, { playerControlled: true, onArrive: { objectId: furnId, actionId } });
  }

  private handleArrival(pet: PetEntity, actionId: string, _objectId: string): void {
    const itemId = (pet.getData('pendingItemId') as string | null) ?? null;
    pet.setData('pendingItemId', null);
    if (actionId === 'exit_house') {
      soundEngine.playDoor();
      this.exitToYard();
      return;
    }
    if (actionId === 'sleep_bed' || actionId === 'sleep_pet') {
      pet.playAnim(pet.isSleeping ? 'happy' : 'sleep', true);
      if (!pet.isSleeping) soundEngine.playSleep();
      this.emitPetAction(pet, 'sleep');
      return;
    }
    if (actionId === 'feed_quick') {
      pet.playAnim('eat', true);
      this.emitPetAction(pet, 'feed', itemId);
      return;
    }
    if (actionId === 'play_ball') {
      pet.playAnim('play', true);
      this.emitPetAction(pet, 'play');
      return;
    }
    if (actionId === 'cook_food') {
      pet.playAnim('happy', true);
      engineEvents.emit('modal:open', { modal: 'shop' });
      return;
    }
    pet.playAnim('sit', true);
  }

  private emitPetAction(pet: PetEntity, action: 'feed' | 'bathe' | 'play' | 'pet' | 'sleep', itemId?: string | null): void {
    if (action === 'play') {
      const snapPet = this.latestSnapshot?.pets.find((p) => p.id === pet.petId);
      if (snapPet && computeDisplayPetStats(snapPet).energy < PET_PLAY_MIN_ENERGY) {
        pet.playAnim('sad', true);
        engineEvents.emit('toast', {
          kind: 'info',
          replaceKey: 'pet_tired',
          text: '😴 Bé mệt rồi, hãy cho bé ngủ nghỉ để hồi sức nhé!',
        });
        return;
      }
    }
    engineEvents.emit('pet:actionRequest', {
      petId: pet.petId,
      action,
      itemId: itemId ?? null,
      worldX: Math.round(pet.x),
      worldY: Math.round(pet.y),
      scene: 'house',
      facing: pet.getFacing(),
    });
  }

  private exitToYard(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.touchTracker.clear();
    engineEvents.emit('house:selectedFurniture', null);

    // Persist returning pets to 'yard' right BEFORE leaving HouseScene!
    const yardExitX = 590;
    const yardExitY = 470;
    let updatedSnap = this.latestSnapshot;
    const exitingIds = Array.from(this.pets.keys());
    if (updatedSnap) {
      const nextPets = updatedSnap.pets.map((p) => {
        if (!exitingIds.includes(p.id)) return p;
        const entity = this.pets.get(p.id);
        const facing = entity?.getFacing() ?? p.facing ?? 'down';
        const action = (entity?.getAnimState() ?? p.current_action ?? 'idle') as PetAnimState;
        const targetX = yardExitX + (exitingIds.indexOf(p.id) % 3) * 44;
        engineEvents.emit('pet:positionCheckpoint', {
          petId: p.id,
          scene: 'yard',
          x: targetX,
          y: yardExitY,
          facing,
          action,
        });
        return {
          ...p,
          world_scene: 'yard' as const,
          world_x: targetX,
          world_y: yardExitY,
          facing,
          current_action: action,
        };
      });
      updatedSnap = { ...updatedSnap, pets: nextPets };
      this.latestSnapshot = updatedSnap;
      setLatestWorldSnapshot(updatedSnap);
    }

    const cam = this.cameras.main;
    cam.fadeOut(300, 255, 248, 242);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('YardScene', { fromHouse: true, snapshot: updatedSnap });
    });
  }

  private updateZoomBounds(): void {
    const fitW = this.scale.width / HOUSE_WIDTH;
    const fitH = this.scale.height / HOUSE_HEIGHT;
    this.minZoom = Math.min(fitW, fitH, 1.0);
    this.maxZoom = 1.9;
  }

  private getIdealZoom(): number {
    const fitW = this.scale.width / HOUSE_WIDTH;
    const fitH = this.scale.height / HOUSE_HEIGHT;
    const isPortrait = this.scale.height > this.scale.width;
    const base = isPortrait ? Math.max(fitW, 0.72) : Math.min(fitW, fitH) * 0.96;
    return Phaser.Math.Clamp(base, this.minZoom, this.maxZoom);
  }

  private applyCameraBounds(): void {
    const cam = this.cameras.main;
    const visW = this.scale.width / cam.zoom;
    const visH = this.scale.height / cam.zoom;
    if (visW >= HOUSE_WIDTH && visH >= HOUSE_HEIGHT) {
      cam.removeBounds();
      cam.centerOn(HOUSE_WIDTH / 2, HOUSE_HEIGHT / 2 + 8);
      return;
    }
    const padX = visW > HOUSE_WIDTH ? (visW - HOUSE_WIDTH) / 2 : 0;
    const padY = visH > HOUSE_HEIGHT ? (visH - HOUSE_HEIGHT) / 2 : 0;
    cam.setBounds(-padX, -padY, HOUSE_WIDTH + padX * 2, HOUSE_HEIGHT + padY * 2);
    if (visW > HOUSE_WIDTH) {
      cam.centerOn(HOUSE_WIDTH / 2, cam.midPoint.y);
    }
    if (visH > HOUSE_HEIGHT) {
      cam.centerOn(cam.midPoint.x, HOUSE_HEIGHT / 2 + 8);
    }
  }

  private onResize(): void {
    if (this.isShuttingDown || !this.cameras?.main || !this.scale) return;
    const w = this.scale.width;
    const h = this.scale.height;
    if (w <= 0 || h <= 0) return;

    this.touchTracker.clear();
    const prevW = this.lastViewportSize.width || w;
    const prevH = this.lastViewportSize.height || h;
    const sizeChanged = Math.abs(w - prevW) > 1 || Math.abs(h - prevH) > 1;
    const orientationFlipped = (prevH > prevW) !== (h > w);

    const cam = this.cameras.main;
    this.updateZoomBounds();
    const targetZoom = orientationFlipped
      ? this.getIdealZoom()
      : Phaser.Math.Clamp(cam.zoom, this.minZoom, this.maxZoom);
    if (Math.abs(targetZoom - cam.zoom) > 0.001) {
      cam.setZoom(targetZoom);
    }
    this.applyCameraBounds();

    const visW = w / cam.zoom;
    const visH = h / cam.zoom;
    if (sizeChanged && (visW < HOUSE_WIDTH || visH < HOUSE_HEIGHT)) {
      const targetX = orientationFlipped ? HOUSE_WIDTH / 2 : this.lastCamMid.x || HOUSE_WIDTH / 2;
      const targetY = orientationFlipped ? HOUSE_HEIGHT / 2 + 8 : this.lastCamMid.y || HOUSE_HEIGHT / 2 + 8;
      cam.centerOn(targetX, targetY);
      this.applyCameraBounds();
    }
    this.lastCamMid = { x: cam.midPoint.x, y: cam.midPoint.y };
    this.lastViewportSize = { width: w, height: h };
  }

  override update(time: number, delta: number): void {
    const cam = this.cameras.main;
    if (cam && cam.width > 0 && cam.height > 0) {
      this.lastCamMid = { x: cam.midPoint.x, y: cam.midPoint.y };
    }
    for (const pet of this.pets.values()) {
      pet.update(time, delta);
    }
    this.myAvatar?.tick(time, delta);
    this.partnerAvatar?.tick(time, delta);
    if (this.proximityHeartGfx && this.proximityHeartIcon) {
      this.proximityHeartGfx.clear();
      if (this.myAvatar && this.partnerAvatar?.visible) {
        const dist = Phaser.Math.Distance.Between(
          this.myAvatar.x,
          this.myAvatar.y,
          this.partnerAvatar.x,
          this.partnerAvatar.y
        );
        if (dist < 120) {
          const mx = (this.myAvatar.x + this.partnerAvatar.x) * 0.5;
          const my = (this.myAvatar.y + this.partnerAvatar.y) * 0.5 - 64 - Math.sin(time * 0.005) * 4;
          this.proximityHeartGfx.lineStyle(3, 0xf27c9c, 0.55);
          this.proximityHeartGfx.lineBetween(
            this.myAvatar.x,
            this.myAvatar.y - 26,
            this.partnerAvatar.x,
            this.partnerAvatar.y - 26
          );
          this.proximityHeartIcon.setVisible(true).setPosition(mx, my);
        } else {
          this.proximityHeartIcon.setVisible(false);
        }
      } else {
        this.proximityHeartIcon.setVisible(false);
      }
    }

    // Periodic WorldTimeCycle interior light refresh, gentle kitchen steam & sunlit dust motes
    this.worldTimeRefreshTimer += delta;
    if (this.worldTimeRefreshTimer >= 500) {
      this.worldTimeRefreshTimer = 0;
      this.applyHouseLighting(false);
    }
    this.lowPerfMode = Boolean(this.latestSnapshot?.lowPerfMode);
    this.myAvatar?.setLowPerfMode(this.lowPerfMode);
    this.partnerAvatar?.setLowPerfMode(this.lowPerfMode);
    if (!this.lowPerfMode) {
      this.kitchenSteamTimer += delta;
      if (this.kitchenSteamTimer >= 1950) {
        this.kitchenSteamTimer = 0;
        const kitchen = this.furnVisuals.get('furn_kitchen');
        if (kitchen && this.textures.exists('tg_smoke_puff')) {
          const puff = this.add
            .image(kitchen.def.x - 10 + (Math.random() - 0.5) * 14, kitchen.def.y - 62, 'tg_smoke_puff')
            .setDisplaySize(22, 22)
            .setAlpha(0.55)
            .setDepth(kitchen.def.y + 40);
          this.tweens.add({
            targets: puff,
            x: puff.x + 8 + Math.random() * 8,
            y: puff.y - 38,
            scaleX: puff.scaleX * 1.9,
            scaleY: puff.scaleY * 1.8,
            alpha: 0,
            duration: 1650,
            ease: 'Sine.easeOut',
            onComplete: () => puff.destroy(),
          });
        }
      }
      this.dustMoteTimer += delta;
      if (this.dustMoteTimer >= 1300 && this.textures.exists('tg_pollen_mote')) {
        this.dustMoteTimer = 0;
        const fromLeft = Math.random() > 0.5;
        const mx = (fromLeft ? 320 : 680) + (Math.random() - 0.5) * 110;
        const my = 240 + Math.random() * 140;
        const mote = this.add
          .image(mx, my, 'tg_pollen_mote')
          .setDisplaySize(9, 9)
          .setAlpha(0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(1490);
        this.tweens.add({
          targets: mote,
          x: mx + 26 + Math.random() * 18,
          y: my - 22 - Math.random() * 18,
          alpha: { from: 0.62, to: 0 },
          duration: 2400,
          ease: 'Sine.easeInOut',
          onComplete: () => mote.destroy(),
        });
      }
    }

    // Periodic pet position checkpoint while inside the house (fixes reload bug!)
    this.checkpointTimer += delta;
    if (this.checkpointTimer >= 5000) {
      this.checkpointTimer = 0;
      this.emitPetCheckpoints(false);
    }
  }

  private onShutdown(): void {
    this.isShuttingDown = true;
    if (!this.isTransitioning) {
      this.emitPetCheckpoints(true);
    }
    if (this.onPageHideBound && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.onPageHideBound);
      this.onPageHideBound = null;
    }
    this.cleanupTouchListeners?.();
    this.cleanupTouchListeners = null;
    this.touchTracker.clear();
    engineEvents.emit('house:selectedFurniture', null);
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    for (const unsub of this.unsubs) unsub();
    this.unsubs = [];
    this.pets.clear();
    this.furnVisuals.clear();
  }
}
