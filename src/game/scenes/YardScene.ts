import Phaser from 'phaser';
import { engineEvents, getLatestWorldSnapshot, uiEvents } from '../core/eventBus';
import type {
  PetAnimState,
  RemotePetEvent,
  RemotePresenceState,
  WorldObjectDef,
  WorldSnapshotForEngine,
} from '../core/types';
import {
  ANIMAL_PEN_RECT,
  DELIVERY_TRUCK_SPOT,
  FARM_PLOT_COORDS,
  FISHING_DOCK,
  YARD_HEIGHT,
  YARD_OBJECTS,
  YARD_POND,
  YARD_WIDTH,
} from '../core/worldConfig';
import {
  FACTORY_CATALOG,
  YARD_DECOR_CATALOG,
  YARD_DECOR_SLOTS,
  rollRandomFish,
  type FactoryId,
  type RolledCatch,
  type FactoryRuntimeState,
  type YardPlacedDecor,
} from '../core/catalogV3';
import { NavigationGrid, type WorldCollider } from '../pathfinding/NavigationGrid';
import { PetEntity } from '../pets/PetEntity';
import { buildYardTerrainTexture } from '../world/TerrainGenerator';
import { soundEngine } from '../audio/SoundEngine';
import { computeDisplayPetStats, getRemainingSeconds } from '@/lib/serverTime';
import { resolvePetSpawnPosition } from '../core/worldPersistence';
import type { FarmAnimal, FarmPlot } from '@/types/game';

interface PlotVisual {
  plotIndex: number;
  plotId: string;
  x: number;
  y: number;
  soil: Phaser.GameObjects.Image;
  crop: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Text;
}

interface AnimalVisual {
  id: string;
  species: FarmAnimal['species'];
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  badge: Phaser.GameObjects.Text;
  targetX: number;
  targetY: number;
  waitMs: number;
}

interface FactoryVisual {
  id: FactoryId;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  sails?: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  smokeTimer: number;
}

interface DecorSlotVisual {
  slotIndex: number;
  placeholder: Phaser.GameObjects.Container;
  decorSprite?: Phaser.GameObjects.Image;
  decorShadow?: Phaser.GameObjects.Ellipse;
}

interface FishingState {
  phase: 'idle' | 'walking' | 'casting' | 'waiting' | 'bite' | 'reeling';
  petId: string | null;
  sessionId: string | null;
  awaitingServerSession: boolean;
  serverBiteDelayMs: number | null;
  waitTimerMs: number;
  biteTimerMs: number;
  rodGraphics: Phaser.GameObjects.Graphics | null;
  bobber: Phaser.GameObjects.Image | null;
  alertIcon: Phaser.GameObjects.Image | null;
}

export class YardScene extends Phaser.Scene {
  private navGrid!: NavigationGrid;
  private pets = new Map<string, PetEntity>();
  private selectedPetId: string | null = null;
  private objectSprites = new Map<string, Phaser.GameObjects.Image>();
  private plotVisuals = new Map<number, PlotVisual>();
  private animalVisuals = new Map<string, AnimalVisual>();
  private factoryVisuals = new Map<FactoryId, FactoryVisual>();
  private decorSlotVisuals = new Map<number, DecorSlotVisual>();
  private partnerMarker: Phaser.GameObjects.Container | null = null;
  private partnerLabel: Phaser.GameObjects.Text | null = null;
  private partnerTarget: { x: number; y: number } | null = null;
  private lastPresenceEmitAt = 0;
  private lastCheckpointSig = '';
  private ambientMoteTimer = 0;
  private rippleGraphics: Phaser.GameObjects.Graphics | null = null;
  private fishShadowGraphics: Phaser.GameObjects.Graphics | null = null;
  private deliveryTruck: Phaser.GameObjects.Image | null = null;
  private truckShadow: Phaser.GameObjects.Ellipse | null = null;
  private truckBusy = false;
  private orderBoardBadge: Phaser.GameObjects.Text | null = null;
  private wasdKeys: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
  } | null = null;
  private latestSnapshot: WorldSnapshotForEngine | null = null;
  private isBathingActive = false;

  private fishing: FishingState = {
    phase: 'idle',
    petId: null,
    sessionId: null,
    awaitingServerSession: false,
    serverBiteDelayMs: null,
    waitTimerMs: 0,
    biteTimerMs: 0,
    rodGraphics: null,
    bobber: null,
    alertIcon: null,
  };

  // Camera gesture state
  private isDraggingCam = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartScrollX = 0;
  private camStartScrollY = 0;
  private lastPinchDist: number | null = null;
  private minZoom = 0.48;
  private maxZoom = 1.9;

  // Timers & cleanup
  private unsubs: Array<() => void> = [];
  private petalTimer = 0;
  private checkpointTimer = 0;
  private cropRefreshTimer = 0;
  private fpsReportTimer = 0;
  private isTransitioning = false;
  private lowPerfMode = false;

  constructor() {
    super('YardScene');
  }

  create(data?: { fromHouse?: boolean; snapshot?: WorldSnapshotForEngine | null }): void {
    this.isTransitioning = false;
    this.isBathingActive = false;
    this.latestSnapshot = data?.snapshot ?? getLatestWorldSnapshot() ?? this.latestSnapshot;

    this.navGrid = new NavigationGrid(YARD_WIDTH, YARD_HEIGHT, 32);

    // 1. Ground terrain layer
    const terrainKey = buildYardTerrainTexture(this);
    this.add.image(0, 0, terrainKey).setOrigin(0, 0).setDepth(-100);

    // 2. Animated water ripples & swimming fish shadows in pond
    this.fishShadowGraphics = this.add.graphics().setDepth(-85);
    this.rippleGraphics = this.add.graphics().setDepth(-80);

    // 3. Build decorative fences & collision grid
    this.buildFencesAndColliders();

    // 4. Spawn all static & interactive world objects
    for (const def of YARD_OBJECTS) {
      this.spawnWorldObject(def);
    }

    // 5. Spawn Hay Day production factories on brick artisan plaza
    this.buildFactories();

    // 6. Spawn non-overlapping garden decoration slots
    this.buildDecorSlots();

    // 7. Build 16 interactive farm crop plots
    this.buildFarmPlots();

    // 7b. Build cozy Delivery Truck parked near Order Board
    this.buildDeliveryTruck();

    // 8. Setup camera bounds & cozy initial framing (centered on house + pet yard + pond + plaza edge)
    const cam = this.cameras.main;
    cam.setBounds(0, 0, YARD_WIDTH, YARD_HEIGHT);
    this.updateResponsiveZoomBounds();
    cam.setZoom(this.getIdealZoom());
    const isPortrait = this.scale.height > this.scale.width;
    cam.centerOn(isPortrait ? 580 : 780, isPortrait ? 600 : 620);
    if (data?.fromHouse) {
      cam.fadeIn(360, 255, 248, 242);
    }

    // 9. Partner live presence marker
    this.buildPartnerMarker();

    // 10. Wire unified touch/mouse input & camera gestures
    this.setupInput();

    // 11. Wire UI event bridges
    this.wireUIEvents();

    // 12. Apply cached snapshot immediately (zero race condition!)
    if (this.latestSnapshot) {
      this.applySnapshot(this.latestSnapshot);
    }

    engineEvents.emit('scene:changed', { scene: 'yard' });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
  }

  private buildFencesAndColliders(): void {
    const colliders: WorldCollider[] = [];

    // Pond ellipse collider
    colliders.push({
      id: 'pond',
      x: YARD_POND.x,
      y: YARD_POND.y,
      w: YARD_POND.w,
      h: YARD_POND.h,
      kind: 'ellipse',
    });

    // World object colliders
    for (const def of YARD_OBJECTS) {
      if (def.collider) {
        colliders.push({
          id: def.id,
          x: def.x + def.collider.ox,
          y: def.y + def.collider.oy,
          w: def.collider.w,
          h: def.collider.h,
          kind: def.collider.kind,
        });
      }
    }

    // Factory building colliders
    for (const f of FACTORY_CATALOG) {
      colliders.push({
        id: `factory_${f.id}`,
        x: f.x - 68,
        y: f.y - 78,
        w: 136,
        h: 82,
      });
    }

    // Decorative wooden fences
    const addFence = (x: number, y: number, w = 132, withCollider = true) => {
      const f = this.add.image(x, y, 'prop_fence').setOrigin(0.5, 0.9);
      f.setScale(w / 145, 0.9);
      f.setDepth(y);
      if (withCollider) {
        colliders.push({ id: `fence_${x}_${y}`, x: x - w * 0.48, y: y - 20, w: w * 0.96, h: 22 });
      }
    };

    // North yard fences
    for (let x = 390; x <= 810; x += 140) addFence(x, 125, 140, false);
    for (let x = 1160; x <= 1860; x += 140) addFence(x, 145, 140, false);

    // Animal pasture south rail (leaving wide open gate on the left!)
    addFence(ANIMAL_PEN_RECT.x + 215, ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h + 4, 150, true);
    addFence(ANIMAL_PEN_RECT.x + 380, ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h + 4, 150, true);
    addFence(ANIMAL_PEN_RECT.x + 545, ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h + 4, 150, true);

    // South garden border fences
    addFence(280, 1265, 150, false);
    addFence(440, 1265, 150, false);
    addFence(830, 1265, 150, false);
    addFence(990, 1265, 150, false);

    this.navGrid.rebuild(colliders, 12, 1);
  }

  private spawnWorldObject(def: WorldObjectDef): void {
    if (def.shadow) {
      const sh = this.add.ellipse(
        def.x,
        def.y + (def.shadow.oy ?? 0),
        def.shadow.rx * 2,
        def.shadow.ry * 2,
        0x3a2a1d,
        def.shadow.alpha ?? 0.2
      );
      sh.setDepth(def.y - 2);
    }

    const img = this.add.image(def.x, def.y, def.texture);
    img.setOrigin(0.5, def.id === 'fishing_dock' ? 0.55 : 0.92);
    img.setScale(def.scale ?? 1);
    img.setDepth(def.id === 'fishing_dock' ? def.y - 52 : def.y);

    if (def.texture.startsWith('tree_')) {
      this.tweens.add({
        targets: img,
        angle: { from: -1.1, to: 1.1 },
        duration: 3200 + Math.random() * 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Helpful crisp cozy zone labels
    const labelMap: Record<string, { text: string; ox: number; oy: number }> = {
      house_main: { text: '🏡 Vào nhà', ox: -54, oy: -12 },
      fishing_dock: { text: '🎣 Câu cá', ox: 0, oy: -48 },
      pet_bath: { text: '🫧 Tắm', ox: 0, oy: -98 },
      market_stall: { text: '🛒 Cửa hàng', ox: 0, oy: -135 },
      order_board: { text: '📋 Đơn hàng', ox: 0, oy: -132 },
      barn_cow: { text: '🐄 Chuồng Bò', ox: 0, oy: -175 },
      coop_main: { text: '🐔 Chuồng Gà', ox: 0, oy: -145 },
    };
    const lbl = labelMap[def.id];
    if (lbl) {
      const tag = this.add.text(def.x + lbl.ox, def.y + lbl.oy, lbl.text, {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#5a3642',
        backgroundColor: 'rgba(255, 250, 244, 0.92)',
        padding: { x: 8, y: 2 },
      });
      tag.setOrigin(0.5, 0.5).setDepth(def.y + 30);
    }

    if (def.id === 'order_board') {
      this.orderBoardBadge = this.add
        .text(def.x + 36, def.y - 102, '', {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: 'rgba(229, 94, 130, 0.96)',
          padding: { x: 7, y: 2 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(def.y + 35)
        .setVisible(false);
    }

    img.setInteractive({ useHandCursor: true });
    img.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        this.pulseSprite(img);
        this.onObjectTapped(def);
      }
    );

    this.objectSprites.set(def.id, img);
  }

  private buildFactories(): void {
    for (const f of FACTORY_CATALOG) {
      const shadow = this.add
        .ellipse(f.x, f.y - 2, 136, 26, 0x3a2a1d, 0.2)
        .setDepth(f.y - 4);
      const sprite = this.add.image(f.x, f.y, f.texture).setOrigin(0.5, 0.92).setScale(f.scale);
      sprite.setDepth(f.y);
      sprite.setInteractive({ useHandCursor: true });

      let sails: Phaser.GameObjects.Image | undefined;
      if (f.hasWindmillSails) {
        sails = this.add.image(f.x - 10, f.y - 122, 'factory_windmill_sails').setScale(0.76);
        sails.setDepth(f.y + 6);
      }

      const label = this.add
        .text(f.x, f.y - (f.hasWindmillSails ? 196 : 176), `${f.emoji} ${f.nameVi}`, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#4e3128',
          backgroundColor: 'rgba(255, 250, 242, 0.92)',
          padding: { x: 8, y: 2 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(f.y + 25);

      const badge = this.add
        .text(f.x, f.y - 46, '', {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: 'rgba(229, 94, 130, 0.94)',
          padding: { x: 8, y: 3 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(f.y + 30)
        .setVisible(false);

      sprite.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          event.stopPropagation();
          soundEngine.unlock();
          soundEngine.playTap();
          this.pulseSprite(sprite);
          const fState = this.latestSnapshot?.factories?.find((x) => x.id === f.id);
          if (fState?.isBuilt && fState.readyAt && getRemainingSeconds(fState.readyAt) === 0) {
            engineEvents.emit('factory:collect', { factoryId: f.id });
          } else {
            engineEvents.emit('factory:open', { factoryId: f.id });
          }
        }
      );

      this.factoryVisuals.set(f.id, { id: f.id, sprite, shadow, sails, label, badge, smokeTimer: 0 });
    }
  }

  private buildDecorSlots(): void {
    for (const slot of YARD_DECOR_SLOTS) {
      const ring = this.add.circle(0, 0, 22, 0xfffaf2, 0.52).setStrokeStyle(2, 0xd49eb2);
      const plus = this.add
        .text(0, -1, '+', { fontFamily: 'Nunito, sans-serif', fontSize: '20px', fontStyle: 'bold', color: '#c45b7d' })
        .setOrigin(0.5, 0.5);
      const placeholder = this.add.container(slot.x, slot.y, [ring, plus]).setDepth(-50);
      placeholder.setSize(52, 52);
      placeholder.setInteractive(new Phaser.Geom.Circle(0, 0, 28), Phaser.Geom.Circle.Contains);
      if (placeholder.input) placeholder.input.cursor = 'pointer';
      placeholder.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          event.stopPropagation();
          soundEngine.unlock();
          soundEngine.playTap();
          engineEvents.emit('decor:slotTapped', { slotIndex: slot.slotIndex });
        }
      );
      this.decorSlotVisuals.set(slot.slotIndex, { slotIndex: slot.slotIndex, placeholder });
    }
  }

  private syncDecorSlots(placed: YardPlacedDecor[]): void {
    for (const slot of YARD_DECOR_SLOTS) {
      const vis = this.decorSlotVisuals.get(slot.slotIndex);
      if (!vis) continue;
      const entry = placed.find((p) => p.slotIndex === slot.slotIndex);
      const def = entry ? YARD_DECOR_CATALOG.find((d) => d.id === entry.decorId) : undefined;

      if (!def) {
        vis.placeholder.setVisible(true);
        vis.decorSprite?.destroy();
        vis.decorShadow?.destroy();
        vis.decorSprite = undefined;
        vis.decorShadow = undefined;
        continue;
      }

      vis.placeholder.setVisible(false);
      if (vis.decorSprite && vis.decorSprite.texture.key === def.texture) continue;
      vis.decorSprite?.destroy();
      vis.decorShadow?.destroy();

      const shadow = this.add.ellipse(slot.x, slot.y - 2, 86, 22, 0x3a2a1d, 0.18).setDepth(slot.y - 3);
      const sprite = this.add
        .image(slot.x, slot.y, def.texture)
        .setOrigin(0.5, 0.92)
        .setScale(def.scale)
        .setDepth(slot.y);
      sprite.setInteractive({ useHandCursor: true });
      sprite.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          event.stopPropagation();
          soundEngine.unlock();
          soundEngine.playTap();
          this.pulseSprite(sprite);
          engineEvents.emit('decor:slotTapped', { slotIndex: slot.slotIndex });
        }
      );
      vis.decorShadow = shadow;
      vis.decorSprite = sprite;
    }
  }

  private syncFactories(factories: FactoryRuntimeState[]): void {
    for (const def of FACTORY_CATALOG) {
      const vis = this.factoryVisuals.get(def.id);
      if (!vis) continue;
      const st = factories.find((x) => x.id === def.id);
      const built = Boolean(st?.isBuilt);

      if (!built) {
        vis.sprite.setAlpha(0.52).setTint(0xd9d2cc);
        vis.sails?.setAlpha(0.45);
        vis.badge.setText(`Xây ${def.buildCost} xu`);
        vis.badge.setStyle({ backgroundColor: 'rgba(130, 108, 92, 0.92)' });
        vis.badge.setVisible(true);
        continue;
      }

      vis.sprite.setAlpha(1).clearTint();
      vis.sails?.setAlpha(1);

      const jobs = st?.jobs ?? [];
      const slots = st?.slotCount ?? 2;
      const readyCount = jobs.filter((j) => getRemainingSeconds(j.readyAt) === 0).length;

      if (readyCount > 0) {
        vis.badge.setText(readyCount > 1 ? `Nhận ${readyCount} món! ✨` : 'Nhận ngay! ✨');
        vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.96)' });
        vis.badge.setVisible(true);
        continue;
      }

      if (!st?.activeRecipeId || !st.readyAt) {
        vis.badge.setText(`Chế biến (0/${slots})`);
        vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
        vis.badge.setVisible(true);
        continue;
      }

      const rem = getRemainingSeconds(st.readyAt);
      if (rem === 0) {
        vis.badge.setText('Nhận ngay! ✨');
        vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.96)' });
        vis.badge.setVisible(true);
      } else {
        const qTxt = jobs.length > 1 ? ` • ${jobs.length}/${slots}` : '';
        vis.badge.setText(`⏳ ${rem}s${qTxt}`);
        vis.badge.setStyle({ backgroundColor: 'rgba(226, 155, 56, 0.94)' });
        vis.badge.setVisible(true);
      }
    }
  }

  private buildDeliveryTruck(): void {
    this.truckShadow = this.add
      .ellipse(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y - 2, 156, 26, 0x3a2a1d, 0.2)
      .setDepth(DELIVERY_TRUCK_SPOT.y - 4);
    this.deliveryTruck = this.add
      .image(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y, 'prop_delivery_truck')
      .setOrigin(0.5, 0.92)
      .setScale(0.86)
      .setDepth(DELIVERY_TRUCK_SPOT.y);
    this.deliveryTruck.setInteractive({ useHandCursor: true });
    this.deliveryTruck.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        if (this.deliveryTruck) this.pulseSprite(this.deliveryTruck);
        engineEvents.emit('orders:open', undefined);
      }
    );
  }

  private runTruckDeliveryAnimation(): void {
    if (!this.deliveryTruck || !this.truckShadow || this.truckBusy) return;
    this.truckBusy = true;
    const truck = this.deliveryTruck;
    const shadow = this.truckShadow;
    soundEngine.playTruckDeliver();

    // Cheerful bounce before accelerating
    this.tweens.add({
      targets: truck,
      y: DELIVERY_TRUCK_SPOT.y - 10,
      duration: 140,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.spawnChimneySmoke(truck.x - 56, truck.y - 16);
        this.tweens.add({
          targets: [truck, shadow],
          x: DELIVERY_TRUCK_SPOT.exitX,
          duration: 1100,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            this.spawnSparkleAt(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y - 40);
            truck.setX(DELIVERY_TRUCK_SPOT.enterX);
            shadow.setX(DELIVERY_TRUCK_SPOT.enterX);
            this.tweens.add({
              targets: [truck, shadow],
              x: DELIVERY_TRUCK_SPOT.x,
              duration: 1200,
              ease: 'Cubic.easeOut',
              onComplete: () => {
                this.truckBusy = false;
              },
            });
          },
        });
      },
    });
  }

  private buildFarmPlots(): void {
    for (const coord of FARM_PLOT_COORDS) {
      const soil = this.add.image(coord.x, coord.y, 'plot_dry');
      soil.setOrigin(0.5, 0.5);
      soil.setDepth(coord.y - 45);
      soil.setInteractive({ useHandCursor: true });

      const crop = this.add.image(coord.x, coord.y - 10, 'crop_sprout');
      crop.setOrigin(0.5, 0.85);
      crop.setDepth(coord.y - 20);
      crop.setVisible(false);

      const badge = this.add.text(coord.x, coord.y - 46, '', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: 'rgba(229, 94, 130, 0.92)',
        padding: { x: 6, y: 2 },
      });
      badge.setOrigin(0.5, 0.5).setDepth(coord.y + 10).setVisible(false);

      soil.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          event.stopPropagation();
          soundEngine.unlock();
          soundEngine.playTap();
          this.pulseSprite(soil);
          this.onPlotTapped(coord.plotIndex);
        }
      );

      this.plotVisuals.set(coord.plotIndex, {
        plotIndex: coord.plotIndex,
        plotId: '',
        x: coord.x,
        y: coord.y,
        soil,
        crop,
        badge,
      });
    }
  }

  private buildPartnerMarker(): void {
    const ring = this.add.circle(0, 0, 14, 0xf27c9c, 0.28).setStrokeStyle(2.5, 0xe55e82);
    const dot = this.add.circle(0, 0, 5, 0xe55e82);
    this.partnerLabel = this.add
      .text(0, -24, 'Người yêu', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#b83c63',
        backgroundColor: 'rgba(255,245,248,0.92)',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 0.5);

    this.partnerMarker = this.add.container(665, 575, [ring, dot, this.partnerLabel]);
    this.partnerMarker.setDepth(2200).setVisible(false);
    this.tweens.add({
      targets: ring,
      scale: 1.4,
      alpha: 0.08,
      duration: 1200,
      repeat: -1,
      ease: 'Sine.easeOut',
    });
  }

  private isPointerOverHud(pointer: Phaser.Input.Pointer): boolean {
    const ev = pointer.event as Event | undefined;
    const target = ev?.target as Node | null | undefined;
    const canvas = this.game?.canvas;
    if (!target || !canvas) return false;
    return target !== canvas && !canvas.contains(target);
  }

  private setupInput(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (this.isPointerOverHud(pointer)) return;
      soundEngine.unlock();
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
        this.isDraggingCam = false;
        this.lastPinchDist = Phaser.Math.Distance.Between(
          this.input.pointer1.x,
          this.input.pointer1.y,
          this.input.pointer2.x,
          this.input.pointer2.y
        );
        return;
      }
      this.isDraggingCam = true;
      this.dragStartX = pointer.x;
      this.dragStartY = pointer.y;
      this.camStartScrollX = this.cameras.main.scrollX;
      this.camStartScrollY = this.cameras.main.scrollY;
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      const cam = this.cameras.main;
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
        const dist = Phaser.Math.Distance.Between(
          this.input.pointer1.x,
          this.input.pointer1.y,
          this.input.pointer2.x,
          this.input.pointer2.y
        );
        if (this.lastPinchDist && this.lastPinchDist > 8) {
          cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dist / this.lastPinchDist), this.minZoom, this.maxZoom));
        }
        this.lastPinchDist = dist;
        return;
      }
      this.lastPinchDist = null;
      if (this.isDraggingCam && pointer.isDown) {
        const dx = (pointer.x - this.dragStartX) / cam.zoom;
        const dy = (pointer.y - this.dragStartY) / cam.zoom;
        if (Math.hypot(pointer.x - this.dragStartX, pointer.y - this.dragStartY) > 10) {
          engineEvents.emit('wheel:close', undefined);
        }
        cam.setScroll(this.camStartScrollX - dx, this.camStartScrollY - dy);
      }
    });

    this.input.on(
      Phaser.Input.Events.POINTER_UP,
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        this.isDraggingCam = false;
        this.lastPinchDist = null;
        if (this.isPointerOverHud(pointer) || currentlyOver.length > 0 || pointer.getDistance() > 14) return;
        if (pointer.rightButtonReleased()) {
          engineEvents.emit('wheel:close', undefined);
          return;
        }
        engineEvents.emit('wheel:close', undefined);
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

        // If user taps inside pond while fishing -> attempt reel!
        const pCx = YARD_POND.x + YARD_POND.w * 0.5;
        const pCy = YARD_POND.y + YARD_POND.h * 0.5;
        const nx = (worldPt.x - pCx) / (YARD_POND.w * 0.52);
        const ny = (worldPt.y - pCy) / (YARD_POND.h * 0.52);
        if (nx * nx + ny * ny <= 1.0) {
          if (this.fishing.phase === 'bite' || this.fishing.phase === 'waiting') {
            this.attemptReelFishing();
          } else {
            this.startFishingCommand();
          }
          return;
        }

        if (this.fishing.phase !== 'idle') {
          this.cancelFishing();
        }
        this.commandPetMoveTo(worldPt.x, worldPt.y);
        // Broadcast player's latest world tap as live presence position (throttled)
        const nowTs = Date.now();
        if (nowTs - this.lastPresenceEmitAt > 650) {
          this.lastPresenceEmitAt = nowTs;
          engineEvents.emit('presence:update', {
            scene: 'yard',
            x: Math.round(worldPt.x),
            y: Math.round(worldPt.y),
          });
        }
      }
    );

    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_pointer: Phaser.Input.Pointer, _over: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        const cam = this.cameras.main;
        cam.setZoom(Phaser.Math.Clamp(cam.zoom - dy * 0.0011, this.minZoom, this.maxZoom));
      }
    );

    if (this.input.keyboard) {
      this.wasdKeys = this.input.keyboard.addKeys({
        W: Phaser.Input.Keyboard.KeyCodes.W,
        A: Phaser.Input.Keyboard.KeyCodes.A,
        S: Phaser.Input.Keyboard.KeyCodes.S,
        D: Phaser.Input.Keyboard.KeyCodes.D,
        UP: Phaser.Input.Keyboard.KeyCodes.UP,
        DOWN: Phaser.Input.Keyboard.KeyCodes.DOWN,
        LEFT: Phaser.Input.Keyboard.KeyCodes.LEFT,
        RIGHT: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      }) as YardScene['wasdKeys'];
    }
  }

  private wireUIEvents(): void {
    this.unsubs.push(
      uiEvents.on('world:snapshot', (snap) => {
        this.latestSnapshot = snap;
        this.applySnapshot(snap);
      }),
      uiEvents.on('world:switchScene', ({ scene }) => {
        if (scene === 'house') this.enterHouse();
      }),
      uiEvents.on('pet:select', ({ petId }) => {
        this.selectPet(petId);
      }),
      uiEvents.on('fishing:start', ({ petId }) => {
        if (petId) this.selectPet(petId);
        this.startFishingCommand();
      }),
      uiEvents.on('fishing:reel', () => {
        this.attemptReelFishing();
      }),
      uiEvents.on('fishing:cancel', () => {
        this.cancelFishing();
      }),
      uiEvents.on('fishing:sessionReady', ({ sessionId, biteDelayMs }) => {
        if (this.fishing.phase === 'idle') return;
        this.fishing.sessionId = sessionId;
        this.fishing.awaitingServerSession = false;
        this.fishing.serverBiteDelayMs = Math.max(1200, Math.min(8000, biteDelayMs));
        if (this.fishing.phase === 'waiting' && this.fishing.waitTimerMs > 10000) {
          this.fishing.waitTimerMs = this.fishing.serverBiteDelayMs;
        }
      }),
      uiEvents.on('fishing:sessionFailed', ({ message }) => {
        if (this.fishing.phase !== 'idle') {
          this.cancelFishing(false);
        }
        if (message) {
          engineEvents.emit('toast', { kind: 'error', text: message });
        }
      }),
      uiEvents.on('fishing:serverResult', ({ missed, rolled }) => {
        if (missed || !rolled) {
          this.cancelFishing(false);
          engineEvents.emit('toast', { kind: 'info', text: 'Cá tuột mất rồi — hãy thử thả cần lại nhé!' });
          return;
        }
        this.playCaughtFishAnimation(rolled);
      }),
      uiEvents.on('truck:deliver', () => {
        this.runTruckDeliveryAnimation();
      }),
      uiEvents.on('coop:synergyBurst', ({ plotIndex }) => {
        const coord = FARM_PLOT_COORDS[plotIndex];
        if (!coord) return;
        this.spawnSparkleAt(coord.x, coord.y - 24);
        for (let i = 0; i < 5; i++) {
          const h = this.add.image(coord.x + (Math.random() - 0.5) * 44, coord.y - 16, 'fx_heart').setDepth(coord.y + 140).setScale(0.95);
          this.tweens.add({
            targets: h,
            y: coord.y - 68 - Math.random() * 24,
            alpha: 0,
            scale: 1.35,
            duration: 950,
            delay: i * 80,
            ease: 'Sine.easeOut',
            onComplete: () => h.destroy(),
          });
        }
      }),
      uiEvents.on('pet:command', ({ petId, command, itemId }) => {
        const pet = this.pets.get(petId) ?? this.getActivePet();
        if (!pet) return;
        if (this.fishing.phase !== 'idle') this.cancelFishing();
        if (command === 'pet') {
          pet.playAnim('petting', true);
          soundEngine.playHeart();
          this.emitPetAction(pet, 'pet', itemId);
        } else if (command === 'feed') {
          this.sendPetToObjectAndRun(pet, 'food_bowl', 'feed_quick', itemId);
        } else if (command === 'water') {
          this.sendPetToObjectAndRun(pet, 'water_bowl', 'drink_water');
        } else if (command === 'play') {
          this.sendPetToObjectAndRun(pet, 'pet_ball', 'play_ball');
        } else if (command === 'sleep') {
          this.sendPetToObjectAndRun(pet, 'pet_bed_yard', 'sleep_pet');
        } else if (command === 'bathe') {
          this.sendPetToObjectAndRun(pet, 'pet_bath', 'bathe_pet');
        } else if (command === 'scratch') {
          this.sendPetToObjectAndRun(pet, 'scratch_post', 'scratch');
        } else if (command === 'fish') {
          this.startFishingCommand();
        } else if (command === 'wander') {
          const pt = this.navGrid.getRandomWalkablePoint(300, 1020, 440, 960);
          if (pt) pet.walkTo(pt.x, pt.y, { playerControlled: true });
        }
      }),
      uiEvents.on('camera:zoom', ({ delta, absolute }) => {
        const cam = this.cameras.main;
        const target = absolute !== undefined ? absolute : cam.zoom + delta;
        cam.zoomTo(Phaser.Math.Clamp(target, this.minZoom, this.maxZoom), 180, 'Sine.easeOut', true);
      }),
      uiEvents.on('camera:reset', () => {
        const pet = this.getActivePet();
        if (pet) this.cameras.main.pan(pet.x, pet.y - 30, 320, 'Sine.easeOut', true);
        else this.cameras.main.pan(720, 600, 320, 'Sine.easeOut', true);
      }),
      uiEvents.on('settings:perf', ({ lowPerfMode }) => {
        this.lowPerfMode = lowPerfMode;
      }),
      uiEvents.on('remote:petEvent', (evt: RemotePetEvent) => {
        if (evt.scene !== 'yard') return;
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
        const p = partners.find((x) => x.scene === 'yard');
        if (!this.partnerMarker) return;
        if (p) {
          if (!this.partnerMarker.visible) {
            this.partnerMarker.setVisible(true).setPosition(p.x, p.y);
          }
          this.partnerTarget = { x: p.x, y: p.y };
          this.partnerLabel?.setText(p.displayName || 'Người yêu');
        } else {
          this.partnerTarget = null;
          this.partnerMarker.setVisible(false);
        }
      })
    );
  }

  private applySnapshot(snap: WorldSnapshotForEngine): void {
    if (!this.scene || !this.sys?.isActive()) return;
    this.lowPerfMode = snap.lowPerfMode;
    soundEngine.setEnabled(snap.soundEnabled);

    const defaultPositions: ReadonlyArray<[number, number]> = [
      [585, 560],
      [695, 585],
      [485, 610],
      [760, 565],
    ];
    snap.pets.forEach((p, idx) => {
      const displayStats = computeDisplayPetStats(p);
      const existing = this.pets.get(p.id);
      if (existing) {
        existing.syncStats({
          name: p.name,
          hunger: displayStats.hunger,
          happiness: displayStats.happiness,
          hygiene: displayStats.hygiene,
          energy: displayStats.energy,
          isSleeping: displayStats.isSleeping,
        });
      } else {
        const [dx, dy] = defaultPositions[idx % defaultPositions.length]!;
        const spawn = resolvePetSpawnPosition(p, 'yard', dx, dy);
        const entity = new PetEntity(this, {
          id: p.id,
          name: p.name,
          species: p.species,
          x: spawn.x,
          y: spawn.y,
          hunger: displayStats.hunger,
          happiness: displayStats.happiness,
          hygiene: displayStats.hygiene,
          energy: displayStats.energy,
          isSleeping: displayStats.isSleeping,
          navGrid: this.navGrid,
          onTap: (tappedPet) => this.openPetWheel(tappedPet),
          onArrivalAction: (arrivedPet, actionId, objectId) =>
            this.handlePetArrivalAction(arrivedPet, actionId, objectId),
          onPositionBroadcast: (movedPet, target) => {
            engineEvents.emit('broadcast:petMove', {
              petId: movedPet.petId,
              actorId: snap.userId,
              scene: 'yard',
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
        entity.setWorldObjects(YARD_OBJECTS);
        this.pets.set(p.id, entity);
      }
    });

    if (!this.selectedPetId && snap.pets[0]) {
      this.selectPet(snap.pets[0].id);
    }

    for (const plot of snap.farmPlots) {
      this.renderPlotState(plot);
    }

    this.syncFarmAnimals(snap.farmAnimals);
    if (snap.factories) this.syncFactories(snap.factories);
    if (snap.yardDecor) this.syncDecorSlots(snap.yardDecor);

    if (this.orderBoardBadge) {
      const ready = snap.ordersReadyCount ?? 0;
      const total = snap.ordersCount ?? 0;
      if (ready > 0) {
        this.orderBoardBadge.setText(`${ready} sẵn sàng!`).setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.96)' }).setVisible(true);
      } else if (total > 0) {
        this.orderBoardBadge.setText(`${total} đơn`).setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.92)' }).setVisible(true);
      } else {
        this.orderBoardBadge.setVisible(false);
      }
    }
  }

  private renderPlotState(plot: FarmPlot): void {
    if (!this.scene || !this.sys?.isActive()) return;
    const vis = this.plotVisuals.get(plot.plot_index);
    if (!vis || !vis.soil.active || !vis.soil.scene) return;
    vis.plotId = plot.id;

    if (!plot.is_unlocked) {
      vis.soil.setTexture('plot_locked');
      vis.crop.setVisible(false);
      vis.badge.setText('Mở khóa');
      vis.badge.setStyle({ backgroundColor: 'rgba(130, 120, 110, 0.85)' });
      vis.badge.setVisible(true);
      return;
    }

    vis.soil.setTexture(plot.watered_at ? 'plot_wet' : 'plot_dry');

    if (!plot.crop_id) {
      vis.crop.setVisible(false);
      vis.badge.setVisible(false);
      return;
    }

    const rem = getRemainingSeconds(plot.ready_at);
    const cropDef = this.latestSnapshot?.crops?.find((c) => c.id === plot.crop_id);
    const totalSec = cropDef?.growth_seconds ?? 30;
    const progress = totalSec > 0 ? Math.max(0, Math.min(1, 1 - rem / totalSec)) : 1;

    vis.crop.setVisible(true);
    if (rem === 0) {
      const cropTexMap: Record<string, string> = {
        strawberry: 'crop_strawberry',
        carrot: 'crop_carrot',
        wheat: 'crop_wheat',
        corn: 'crop_corn',
        soybean: 'crop_soybean',
        sugarcane: 'crop_sugarcane',
        radish: 'crop_radish',
        tomato: 'crop_tomato',
        tulip: 'crop_tulip',
        pumpkin: 'crop_pumpkin',
        sunflower: 'crop_sunflower',
      };
      const candidate = cropTexMap[plot.crop_id] ?? 'crop_strawberry';
      const texKey = this.textures.exists(candidate) ? candidate : 'crop_strawberry';
      vis.crop.setTexture(texKey).setScale(0.95);
      vis.badge.setText('Thu hoạch!');
      vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.94)' });
      vis.badge.setVisible(true);
    } else if (progress < 0.45) {
      vis.crop.setTexture('crop_sprout').setScale(0.9);
      vis.badge.setText(`${rem}s`);
      vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
      vis.badge.setVisible(true);
    } else {
      vis.crop.setTexture('crop_growing').setScale(0.94);
      vis.badge.setText(`${rem}s`);
      vis.badge.setStyle({ backgroundColor: 'rgba(78, 156, 100, 0.94)' });
      vis.badge.setVisible(true);
    }
  }

  private syncFarmAnimals(animals: FarmAnimal[]): void {
    const aliveIds = new Set(animals.map((a) => a.id));
    for (const [id, vis] of this.animalVisuals) {
      if (!aliveIds.has(id)) {
        vis.sprite.destroy();
        vis.shadow.destroy();
        vis.badge.destroy();
        this.animalVisuals.delete(id);
      }
    }
    const pad = 64;
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i]!;
      const rem = a.product_ready_at ? getRemainingSeconds(a.product_ready_at) : 999;
      const existing = this.animalVisuals.get(a.id);
      if (existing) {
        if (rem === 0) {
          existing.badge.setText('Thu hoạch!');
          existing.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.95)' });
          existing.badge.setVisible(true);
        } else if (!a.product_ready_at) {
          existing.badge.setText('Cho ăn');
          existing.badge.setStyle({ backgroundColor: 'rgba(226, 155, 56, 0.92)' });
          existing.badge.setVisible(true);
        } else {
          existing.badge.setVisible(false);
        }
        continue;
      }

      const texMap: Record<FarmAnimal['species'], string> = {
        chicken: 'animal_chicken',
        duck: 'animal_duck',
        cow: 'animal_cow',
        pig: 'animal_pig',
        sheep: 'animal_sheep',
        goat: 'animal_goat',
      };
      const candidateTex = texMap[a.species] ?? 'animal_chicken';
      const texKey = this.textures.exists(candidateTex) ? candidateTex : 'animal_chicken';
      const ax = ANIMAL_PEN_RECT.x + pad + (i % 4) * 150 + Math.random() * 24;
      const ay = ANIMAL_PEN_RECT.y + 85 + Math.floor(i / 4) * 76;

      const scaleMap: Record<FarmAnimal['species'], number> = {
        chicken: 0.8,
        duck: 0.84,
        cow: 0.78,
        pig: 0.86,
        sheep: 0.8,
        goat: 0.82,
      };
      const shadow = this.add.ellipse(ax, ay + 2, 46, 14, 0x3b2a1e, 0.2).setDepth(ay - 2);
      const sprite = this.add.image(ax, ay, texKey).setOrigin(0.5, 0.92).setScale(scaleMap[a.species] ?? 0.8);
      sprite.setDepth(ay);
      sprite.setInteractive({ useHandCursor: true });

      const badge = this.add
        .text(ax, ay - 62, 'Thu hoạch!', {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: 'rgba(226, 155, 56, 0.95)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(ay + 20)
        .setVisible(rem === 0);

      sprite.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          event.stopPropagation();
          soundEngine.unlock();
          this.pulseSprite(sprite);
          // Read FRESH animal state from latestSnapshot (fixes stale closure bug!)
          const fresh = this.latestSnapshot?.farmAnimals.find((x) => x.id === a.id) ?? a;
          const nowRem = fresh.product_ready_at ? getRemainingSeconds(fresh.product_ready_at) : 999;
          const action = nowRem === 0 ? 'collect' : 'feed';
          if (action === 'collect') soundEngine.playHarvest();
          else soundEngine.playEat();
          engineEvents.emit('animal:interactRequest', {
            animalId: fresh.id,
            action,
          });
        }
      );

      this.animalVisuals.set(a.id, {
        id: a.id,
        species: a.species,
        sprite,
        shadow,
        badge,
        targetX: ax,
        targetY: ay,
        waitMs: 1500 + Math.random() * 2500,
      });
    }
  }

  // ============================================================
  // LUSH BATHING ANIMATION SEQUENCE (Tub + Sponge + Duck + Bubbles)
  // ============================================================
  private runBathSequence(pet: PetEntity): void {
    if (this.isBathingActive) return;
    this.isBathingActive = true;
    engineEvents.emit('bath:started', { petId: pet.petId });

    const tub = this.objectSprites.get('pet_bath');
    const tubX = tub?.x ?? pet.x;
    const tubY = tub?.y ?? pet.y;
    const origX = pet.x;
    const origY = pet.y;

    // Gentle camera pan to the wooden bath tub
    this.cameras.main.pan(tubX, tubY - 24, 340, 'Sine.easeOut', true);

    // Hop pet right into the tub!
    this.tweens.add({
      targets: pet,
      x: tubX,
      y: tubY - 12,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => {
        pet.setDepth(tubY + 4);
        pet.playAnim('bathe', true);
        soundEngine.playWater();

        // Rubber ducky bobbing on the rim
        const duck = this.add.image(tubX + 34, tubY - 40, 'prop_rubber_duck').setScale(0.65).setDepth(tubY + 12);
        this.tweens.add({
          targets: duck,
          y: tubY - 48,
          angle: { from: -10, to: 10 },
          duration: 360,
          yoyo: true,
          repeat: 7,
          ease: 'Sine.easeInOut',
        });

        // Cute sponge scrubbing smoothly back and forth
        const sponge = this.add.image(tubX - 24, tubY - 58, 'prop_sponge').setScale(0.75).setDepth(tubY + 18);
        this.tweens.add({
          targets: sponge,
          x: tubX + 26,
          y: tubY - 46,
          angle: { from: -16, to: 16 },
          duration: 320,
          yoyo: true,
          repeat: 7,
          ease: 'Sine.easeInOut',
        });

        // Fluffy white soap suds puffs around the tub
        const suds: Phaser.GameObjects.Arc[] = [];
        for (let i = 0; i < 6; i++) {
          const sx = tubX - 30 + i * 12;
          const sy = tubY - 38 + (i % 2) * 5;
          const puff = this.add.circle(sx, sy, 9 + (i % 3) * 2, 0xffffff, 0.92).setDepth(tubY + 10);
          puff.setScale(0.2);
          suds.push(puff);
          this.tweens.add({
            targets: puff,
            scale: 1.15,
            duration: 420,
            delay: i * 90,
            ease: 'Back.easeOut',
          });
        }

        // Continuous rising iridescent bubbles + scrub sounds
        const bubbleEvent = this.time.addEvent({
          delay: 300,
          repeat: 8,
          callback: () => {
            pet.emitBurst('bubble', 2);
            soundEngine.playBubble();
            if (Math.random() > 0.5) soundEngine.playScrub();
          },
        });

        // Finish bath: rinse sparkles + joyful hop back onto deck!
        this.time.delayedCall(2900, () => {
          bubbleEvent.remove();
          if (!this.sys?.isActive()) {
            this.isBathingActive = false;
            return;
          }
          duck.destroy();
          sponge.destroy();
          for (const p of suds) {
            this.tweens.add({ targets: p, alpha: 0, scale: 1.5, duration: 300, onComplete: () => p.destroy() });
          }

          soundEngine.playHeart();
          this.spawnSparkleAt(tubX, tubY - 48);
          this.tweens.add({
            targets: pet,
            x: origX,
            y: origY + 6,
            duration: 320,
            ease: 'Back.easeOut',
            onComplete: () => {
              if (!this.sys?.isActive()) {
                this.isBathingActive = false;
                return;
              }
              pet.playAnim('happy', true);
              pet.emitBurst('sparkle', 6);
              pet.emitBurst('heart', 4);
              this.isBathingActive = false;
              this.emitPetAction(pet, 'bathe');
              engineEvents.emit('toast', {
                kind: 'success',
                text: `🫧 ${pet.petName} đã tắm sạch bong kin kít và thơm tho!`,
              });
            },
          });
        });
      },
    });
  }

  // ============================================================
  // FISHING MINI-GAME & ANIMATION (Dock + Rod + Bobber + Fish Leap!)
  // ============================================================
  private startFishingCommand(): void {
    const pet = this.getActivePet();
    if (!pet) return;
    if (this.isBathingActive) {
      engineEvents.emit('toast', { kind: 'info', text: 'Chờ bé tắm xong đã nhé!' });
      return;
    }
    this.cleanupFishingVisuals();
    this.fishing.phase = 'walking';
    this.fishing.petId = pet.petId;
    this.fishing.sessionId = null;
    this.fishing.serverBiteDelayMs = null;
    this.fishing.awaitingServerSession = Boolean(this.latestSnapshot && !this.latestSnapshot.isDemoMode);
    if (this.fishing.awaitingServerSession) {
      engineEvents.emit('fishing:sessionStartRequest', undefined);
    }
    engineEvents.emit('fishing:state', { phase: 'walking' });

    const dist = Math.hypot(pet.x - FISHING_DOCK.petStandX, pet.y - FISHING_DOCK.petStandY);
    if (dist < 42) {
      this.beginFishingCast(pet);
      return;
    }
    this.cameras.main.pan(FISHING_DOCK.x - 90, FISHING_DOCK.y - 10, 380, 'Sine.easeOut', true);
    pet.walkTo(FISHING_DOCK.petStandX, FISHING_DOCK.petStandY, {
      playerControlled: true,
      onArrive: { objectId: 'fishing_dock', actionId: 'start_fishing' },
    });
  }

  private beginFishingCast(pet: PetEntity): void {
    this.cleanupFishingVisuals();
    pet.setPosition(FISHING_DOCK.petStandX, FISHING_DOCK.petStandY);
    pet.setFacing('left');
    pet.playAnim('fish', true);

    this.fishing.phase = 'casting';
    this.fishing.petId = pet.petId;
    engineEvents.emit('fishing:state', { phase: 'casting' });
    this.cameras.main.pan(FISHING_DOCK.x - 110, FISHING_DOCK.y - 10, 360, 'Sine.easeOut', true);

    this.fishing.rodGraphics = this.add.graphics().setDepth(FISHING_DOCK.petStandY + 25);
    const startX = FISHING_DOCK.petStandX - 24;
    const startY = FISHING_DOCK.petStandY - 52;
    this.fishing.bobber = this.add.image(startX, startY, 'prop_bobber').setScale(0.95).setDepth(FISHING_DOCK.bobberY + 10);

    soundEngine.playFishCast();
    // Parabolic cast into the lotus pond
    this.tweens.add({
      targets: this.fishing.bobber,
      x: FISHING_DOCK.bobberX,
      y: FISHING_DOCK.bobberY,
      duration: 520,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.spawnWaterAt(FISHING_DOCK.bobberX, FISHING_DOCK.bobberY);
        this.fishing.phase = 'waiting';
        if (this.latestSnapshot?.isDemoMode) {
          this.fishing.waitTimerMs = 1900 + Math.random() * 2100;
        } else if (this.fishing.serverBiteDelayMs !== null) {
          this.fishing.waitTimerMs = this.fishing.serverBiteDelayMs;
        } else {
          this.fishing.waitTimerMs = 15000;
        }
        engineEvents.emit('fishing:state', { phase: 'waiting' });
        if (this.fishing.bobber) {
          this.tweens.add({
            targets: this.fishing.bobber,
            y: FISHING_DOCK.bobberY + 6,
            duration: 540,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          });
        }
      },
    });
  }

  private triggerFishBite(): void {
    if (this.fishing.phase !== 'waiting') return;
    this.fishing.phase = 'bite';
    this.fishing.biteTimerMs = 4600;
    soundEngine.playFishBite();
    engineEvents.emit('fishing:state', { phase: 'bite' });

    if (this.fishing.bobber) {
      this.tweens.killTweensOf(this.fishing.bobber);
      this.tweens.add({
        targets: this.fishing.bobber,
        y: FISHING_DOCK.bobberY + 12,
        duration: 130,
        yoyo: true,
        repeat: 4,
      });
    }
    this.spawnWaterAt(FISHING_DOCK.bobberX, FISHING_DOCK.bobberY);

    const pet = this.fishing.petId ? this.pets.get(this.fishing.petId) : this.getActivePet();
    if (pet) {
      this.fishing.alertIcon = this.add
        .image(pet.x, pet.y - 118, 'fx_fish_alert')
        .setScale(1.1)
        .setDepth(pet.y + 40);
      this.tweens.add({
        targets: this.fishing.alertIcon,
        y: pet.y - 134,
        scale: 1.25,
        duration: 240,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private attemptReelFishing(): void {
    if (this.fishing.phase === 'waiting') {
      engineEvents.emit('toast', { kind: 'info', text: 'Chưa thấy cá cắn câu — chờ dấu "!" nhé!' });
      return;
    }
    if (this.fishing.phase !== 'bite') return;

    this.fishing.phase = 'reeling';
    this.fishing.alertIcon?.destroy();
    this.fishing.alertIcon = null;

    if (this.latestSnapshot?.isDemoMode) {
      const rolled = rollRandomFish();
      this.playCaughtFishAnimation(rolled);
      return;
    }

    if (!this.fishing.sessionId) {
      this.cancelFishing(false);
      engineEvents.emit('toast', { kind: 'error', text: 'Phiên câu cá chưa sẵn sàng — thử thả cần lại nhé.' });
      return;
    }

    engineEvents.emit('fishing:state', { phase: 'reeling' });
    engineEvents.emit('fishing:reelRequest', { sessionId: this.fishing.sessionId });
  }

  private playCaughtFishAnimation(rolled: RolledCatch): void {
    const pet = this.fishing.petId ? this.pets.get(this.fishing.petId) : this.getActivePet();
    soundEngine.playFishCatch();
    this.spawnWaterAt(FISHING_DOCK.bobberX, FISHING_DOCK.bobberY);
    this.spawnSparkleAt(FISHING_DOCK.bobberX, FISHING_DOCK.bobberY - 24);

    const leapingFish = this.add
      .image(FISHING_DOCK.bobberX, FISHING_DOCK.bobberY, rolled.fish.spriteKey)
      .setScale(1.1)
      .setDepth(FISHING_DOCK.petStandY + 35);

    this.tweens.add({
      targets: leapingFish,
      x: FISHING_DOCK.petStandX,
      y: FISHING_DOCK.petStandY - 82,
      angle: 360,
      duration: 620,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.spawnSparkleAt(FISHING_DOCK.petStandX, FISHING_DOCK.petStandY - 64);
        this.tweens.add({
          targets: leapingFish,
          scale: 1.35,
          alpha: 0,
          duration: 380,
          delay: 140,
          onComplete: () => leapingFish.destroy(),
        });
        if (pet) {
          pet.playAnim('happy', true);
          pet.emitBurst('heart', 4);
        }
        this.cleanupFishingVisuals();
        this.fishing.phase = 'idle';
        this.fishing.sessionId = null;
        this.fishing.awaitingServerSession = false;
        this.fishing.serverBiteDelayMs = null;
        engineEvents.emit('fishing:state', {
          phase: 'caught',
          fishName: rolled.fish.nameVi,
          fishEmoji: rolled.fish.emoji,
        });
        engineEvents.emit('fishing:catch', rolled);
      },
    });
  }

  private cancelFishing(notifyServer = true): void {
    const prevSessionId = this.fishing.sessionId;
    const pet = this.fishing.petId ? this.pets.get(this.fishing.petId) : this.getActivePet();
    if (pet && pet.getAnimState() === 'fish') pet.playAnim('idle', true);
    this.cleanupFishingVisuals();
    this.fishing.phase = 'idle';
    this.fishing.sessionId = null;
    this.fishing.awaitingServerSession = false;
    this.fishing.serverBiteDelayMs = null;
    if (notifyServer && prevSessionId && !this.latestSnapshot?.isDemoMode) {
      engineEvents.emit('fishing:cancelRequest', { sessionId: prevSessionId });
    }
    engineEvents.emit('fishing:state', { phase: 'idle' });
  }

  private cleanupFishingVisuals(): void {
    this.fishing.rodGraphics?.destroy();
    this.fishing.rodGraphics = null;
    this.fishing.bobber?.destroy();
    this.fishing.bobber = null;
    this.fishing.alertIcon?.destroy();
    this.fishing.alertIcon = null;
  }

  private getActivePet(): PetEntity | undefined {
    if (this.selectedPetId && this.pets.has(this.selectedPetId)) {
      return this.pets.get(this.selectedPetId);
    }
    return this.pets.values().next().value;
  }

  private selectPet(petId: string): void {
    this.selectedPetId = petId;
    for (const [id, entity] of this.pets) {
      entity.setSelectedHighlight(id === petId);
    }
    engineEvents.emit('pet:selected', { petId });
  }

  private commandPetMoveTo(worldX: number, worldY: number): void {
    if (this.isBathingActive) {
      engineEvents.emit('toast', { kind: 'info', text: 'Chờ bé tắm xong đã nhé!' });
      return;
    }
    const pet = this.getActivePet();
    if (!pet) return;

    const ripple = this.add.circle(worldX, worldY, 8, 0xffffff, 0.4).setStrokeStyle(2.5, 0xf27c9c);
    ripple.setDepth(-40);
    this.tweens.add({
      targets: ripple,
      scale: 2.8,
      alpha: 0,
      duration: 480,
      ease: 'Quad.easeOut',
      onComplete: () => ripple.destroy(),
    });

    const moved = pet.walkTo(worldX, worldY, { playerControlled: true });
    if (!moved) {
      engineEvents.emit('toast', { kind: 'info', text: 'Chỗ đó có vật cản, hãy chạm khu vực khác nhé!' });
    }
  }

  private openPetWheel(pet: PetEntity): void {
    this.selectPet(pet.petId);
    const cam = this.cameras.main;
    const screenX = (pet.x - cam.worldView.x) * cam.zoom;
    const screenY = (pet.y - 54 - cam.worldView.y) * cam.zoom;

    engineEvents.emit('wheel:open', {
      kind: 'pet',
      targetId: pet.petId,
      title: pet.petName,
      subtitle: `No ${pet.hunger}% • Vui ${pet.happiness}% • Sạch ${pet.hygiene}% • NL ${pet.energy}%`,
      screenX: Phaser.Math.Clamp(screenX, 132, Math.max(132, this.scale.width - 132)),
      screenY: Phaser.Math.Clamp(screenY, 210, Math.max(210, this.scale.height - 170)),
      actions: [
        { id: 'pet', label: 'Vuốt ve' },
        { id: 'feed', label: 'Cho ăn' },
        { id: 'bathe', label: 'Tắm bồn' },
        { id: 'play', label: 'Chơi bóng' },
        { id: 'fish', label: 'Câu cá' },
        { id: 'sleep', label: pet.isSleeping ? 'Gọi dậy' : 'Đi ngủ' },
      ],
    });
  }

  private onObjectTapped(def: WorldObjectDef): void {
    engineEvents.emit('wheel:close', undefined);

    if (def.id === 'fishing_dock') {
      if (this.fishing.phase === 'bite' || this.fishing.phase === 'waiting') {
        this.attemptReelFishing();
      } else {
        this.startFishingCommand();
      }
      return;
    }

    if (def.actions.length === 1) {
      const act = def.actions[0]!;
      if (!act.requiresPetMove) {
        this.executeImmediateObjectAction(def, act.id);
        return;
      }
      const pet = this.getActivePet();
      if (!pet) {
        this.executeImmediateObjectAction(def, act.id);
        return;
      }
      this.sendPetToObjectAndRun(pet, def.id, act.id);
      return;
    }

    const cam = this.cameras.main;
    const screenX = (def.x - cam.worldView.x) * cam.zoom;
    const screenY = (def.y - 46 - cam.worldView.y) * cam.zoom;
    engineEvents.emit('wheel:open', {
      kind: 'object',
      targetId: def.id,
      title: def.label,
      screenX: Phaser.Math.Clamp(screenX, 132, Math.max(132, this.scale.width - 132)),
      screenY: Phaser.Math.Clamp(screenY, 210, Math.max(210, this.scale.height - 170)),
      actions: def.actions.map((a) => ({ id: a.id, label: a.label })),
    });
  }

  private sendPetToObjectAndRun(pet: PetEntity, objectId: string, actionId: string, itemId?: string | null): void {
    const def = YARD_OBJECTS.find((o) => o.id === objectId);
    if (!def) return;
    const tx = def.x + (def.interactOffset?.x ?? 0);
    const ty = def.y + (def.interactOffset?.y ?? 28);

    pet.setData('pendingItemId', itemId ?? null);
    const dist = Math.hypot(pet.x - tx, pet.y - ty);
    if (dist < 44) {
      this.handlePetArrivalAction(pet, actionId, objectId);
      return;
    }
    pet.walkTo(tx, ty, {
      playerControlled: true,
      run: actionId === 'play_ball',
      onArrive: { objectId, actionId },
    });
  }

  private executeImmediateObjectAction(_def: WorldObjectDef, actionId: string): void {
    if (actionId === 'open_mailbox') engineEvents.emit('modal:open', { modal: 'mailbox' });
    else if (actionId === 'open_orders') engineEvents.emit('orders:open', undefined);
    else if (actionId === 'open_seeds') engineEvents.emit('farmShop:open', { tab: 'seeds' });
    else if (actionId === 'open_sell') engineEvents.emit('farmShop:open', { tab: 'sell' });
    else if (actionId === 'open_animals') engineEvents.emit('farmShop:open', { tab: 'animals' });
    else if (actionId === 'open_shop') engineEvents.emit('farmShop:open', { tab: 'seeds' });
    else if (actionId === 'open_decor_shop') engineEvents.emit('decor:slotTapped', { slotIndex: -1 });
    else if (actionId === 'open_bag') engineEvents.emit('modal:open', { modal: 'bag' });
    else if (actionId === 'open_couple') engineEvents.emit('modal:open', { modal: 'couple' });
    else if (actionId === 'pick_food') engineEvents.emit('modal:open', { modal: 'food_picker', targetId: this.selectedPetId ?? undefined });
  }

  private handlePetArrivalAction(pet: PetEntity, actionId: string, objectId: string): void {
    const itemId = (pet.getData('pendingItemId') as string | null) ?? null;
    pet.setData('pendingItemId', null);

    switch (actionId) {
      case 'enter_house':
        soundEngine.playDoor();
        this.enterHouse();
        return;

      case 'start_fishing':
        this.beginFishingCast(pet);
        return;

      case 'feed_quick':
        pet.playAnim('eat', true);
        this.emitPetAction(pet, 'feed', itemId);
        return;

      case 'drink_water':
        pet.playAnim('eat', true);
        pet.emitBurst('bubble', 3);
        soundEngine.playWater();
        this.emitPetAction(pet, 'pet');
        return;

      case 'sleep_pet':
        pet.playAnim(pet.isSleeping ? 'happy' : 'sleep', true);
        if (!pet.isSleeping) soundEngine.playSleep();
        this.emitPetAction(pet, 'sleep');
        return;

      case 'play_ball': {
        const ball = this.objectSprites.get('pet_ball');
        if (ball) {
          this.tweens.add({
            targets: ball,
            x: Phaser.Math.Clamp(ball.x + (Math.random() - 0.5) * 90, 480, 620),
            y: ball.y - 42,
            duration: 260,
            yoyo: true,
            ease: 'Quad.easeOut',
          });
        }
        pet.playAnim('play', true);
        this.emitPetAction(pet, 'play');
        return;
      }

      case 'scratch':
        pet.playAnim('play', true);
        pet.emitBurst('sparkle', 4);
        this.emitPetAction(pet, 'play');
        return;

      case 'bathe_pet':
        this.runBathSequence(pet);
        return;

      case 'shake_sakura': {
        const tree = this.objectSprites.get(objectId);
        if (tree) this.pulseSprite(tree);
        this.spawnSakuraBurst(tree?.x ?? pet.x, (tree?.y ?? pet.y) - 90, 14);
        pet.playAnim('happy', true);
        return;
      }

      case 'shake_tree': {
        const tree = this.objectSprites.get(objectId);
        if (tree) this.pulseSprite(tree);
        pet.playAnim('jump', true);
        return;
      }

      case 'draw_water':
        soundEngine.playWater();
        pet.emitBurst('bubble', 4);
        pet.playAnim('happy', true);
        engineEvents.emit('toast', { kind: 'info', text: 'Đã múc một gầu nước giếng mát lành!' });
        return;

      case 'feed_animals':
        pet.playAnim('happy', true);
        pet.emitBurst('heart', 3);
        engineEvents.emit('toast', { kind: 'info', text: 'Chạm trực tiếp vào gà, bò, vịt, heo, cừu, dê trong bãi cỏ để cho ăn hoặc thu hoạch!' });
        return;

      case 'sit_tea':
        pet.playAnim('sit', true);
        pet.emitBurst('sparkle', 3);
        return;

      default:
        pet.playAnim('happy', true);
        return;
    }
  }

  private emitPetAction(pet: PetEntity, action: 'feed' | 'bathe' | 'play' | 'pet' | 'sleep', itemId?: string | null): void {
    engineEvents.emit('pet:actionRequest', {
      petId: pet.petId,
      action,
      itemId: itemId ?? null,
      worldX: Math.round(pet.x),
      worldY: Math.round(pet.y),
      scene: 'yard',
      facing: pet.getFacing(),
    });
  }

  private onPlotTapped(plotIndex: number): void {
    const plot = this.latestSnapshot?.farmPlots.find((p) => p.plot_index === plotIndex);
    if (!plot) return;

    if (!plot.is_unlocked) {
      engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'unlock', plotIndex });
      return;
    }
    if (!plot.crop_id) {
      engineEvents.emit('modal:open', { modal: 'seed_picker', targetId: plot.id });
      return;
    }
    const rem = getRemainingSeconds(plot.ready_at);
    if (rem === 0) {
      soundEngine.playHarvest();
      this.spawnSparkleAt(FARM_PLOT_COORDS[plotIndex]!.x, FARM_PLOT_COORDS[plotIndex]!.y - 18);
      engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'harvest', plotIndex });
      return;
    }
    if (!plot.watered_at) {
      soundEngine.playWater();
      this.spawnWaterAt(FARM_PLOT_COORDS[plotIndex]!.x, FARM_PLOT_COORDS[plotIndex]!.y - 12);
      engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'water', plotIndex });
      return;
    }
    if (plot.fertilized_at) {
      engineEvents.emit('toast', { kind: 'info', text: `Cây đang lớn — còn ${rem}s nữa sẽ chín!` });
      return;
    }
    if ((this.latestSnapshot?.inventories.fertilizer_organic ?? 0) < 1) {
      engineEvents.emit('toast', { kind: 'info', text: `Cây đang lớn (${rem}s). Mua thêm Phân Bón Hữu Cơ để thúc chín nhanh!` });
      return;
    }
    engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'fertilize', plotIndex });
  }

  private enterHouse(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.cancelFishing();
    engineEvents.emit('wheel:close', undefined);
    const cam = this.cameras.main;
    cam.fadeOut(320, 255, 248, 242);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('HouseScene', { snapshot: this.latestSnapshot });
    });
  }

  private spawnSakuraBurst(x: number, y: number, count: number): void {
    if (!this.textures.exists('fx_petal')) return;
    for (let i = 0; i < count; i++) {
      const p = this.add.image(x + (Math.random() - 0.5) * 90, y + (Math.random() - 0.5) * 30, 'fx_petal');
      p.setDepth(y + 180).setScale(0.75 + Math.random() * 0.45);
      this.tweens.add({
        targets: p,
        x: p.x + 55 + Math.random() * 55,
        y: p.y + 120 + Math.random() * 70,
        angle: 180 + Math.random() * 180,
        alpha: 0,
        duration: 1800 + Math.random() * 900,
        ease: 'Sine.easeIn',
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnSparkleAt(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const p = this.add.image(x + (Math.random() - 0.5) * 38, y, 'fx_sparkle').setDepth(y + 120);
      this.tweens.add({
        targets: p,
        y: y - 34 - Math.random() * 20,
        alpha: 0,
        scale: 1.4,
        duration: 620,
        delay: i * 50,
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnWaterAt(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const p = this.add.image(x + (Math.random() - 0.5) * 32, y - 14, 'fx_bubble').setDepth(y + 100).setScale(0.8);
      this.tweens.add({
        targets: p,
        y: y - 36 - Math.random() * 14,
        x: p.x + (Math.random() - 0.5) * 28,
        alpha: 0,
        duration: 520,
        delay: i * 55,
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnChimneySmoke(x: number, y: number): void {
    const puff = this.add.circle(x, y, 7 + Math.random() * 4, 0xfffaf5, 0.72).setDepth(y + 20);
    this.tweens.add({
      targets: puff,
      x: x + 18 + Math.random() * 14,
      y: y - 48,
      scale: 2.2,
      alpha: 0,
      duration: 1450,
      ease: 'Sine.easeOut',
      onComplete: () => puff.destroy(),
    });
  }

  private pulseSprite(obj: Phaser.GameObjects.Image): void {
    const sx = obj.scaleX;
    const sy = obj.scaleY;
    this.tweens.add({
      targets: obj,
      scaleX: sx * 1.07,
      scaleY: sy * 0.94,
      duration: 100,
      yoyo: true,
      ease: 'Sine.easeOut',
    });
  }

  private updateResponsiveZoomBounds(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.minZoom = Math.max(w / YARD_WIDTH, h / YARD_HEIGHT, 0.48);
    this.maxZoom = 1.9;
  }

  private getIdealZoom(): number {
    const isPortrait = this.scale.height > this.scale.width;
    return Phaser.Math.Clamp(isPortrait ? 0.72 : 0.84, this.minZoom, this.maxZoom);
  }

  private onResize(): void {
    this.updateResponsiveZoomBounds();
    const cam = this.cameras.main;
    if (cam.zoom < this.minZoom) cam.setZoom(this.minZoom);
  }

  override update(time: number, rawDelta: number): void {
    const delta = Math.min(Math.max(0, rawDelta), 100);
    // 0. Smooth Desktop WASD / Arrow camera panning (ignores inputs when typing in modal!)
    if (this.wasdKeys) {
      const ae = typeof document !== 'undefined' ? document.activeElement : null;
      const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
      if (!typing) {
        const cam = this.cameras.main;
        const speed = (520 * delta) / 1000 / Math.max(0.5, cam.zoom);
        let vx = 0;
        let vy = 0;
        if (this.wasdKeys.A.isDown || this.wasdKeys.LEFT.isDown) vx -= 1;
        if (this.wasdKeys.D.isDown || this.wasdKeys.RIGHT.isDown) vx += 1;
        if (this.wasdKeys.W.isDown || this.wasdKeys.UP.isDown) vy -= 1;
        if (this.wasdKeys.S.isDown || this.wasdKeys.DOWN.isDown) vy += 1;
        if (vx !== 0 || vy !== 0) {
          cam.setScroll(cam.scrollX + vx * speed, cam.scrollY + vy * speed);
        }
      }
    }

    // 1. Update animated pets (FSM + A* walking)
    for (const pet of this.pets.values()) {
      pet.update(time, delta);
    }

    // 2. Ambient water ripples + swimming fish shadows in pond
    const pCx = YARD_POND.x + YARD_POND.w * 0.5;
    const pCy = YARD_POND.y + YARD_POND.h * 0.5;
    if (this.fishShadowGraphics) {
      this.fishShadowGraphics.clear();
      this.fishShadowGraphics.fillStyle(0x286b88, 0.28);
      for (let i = 0; i < 3; i++) {
        const a = time * 0.00045 + i * 2.1;
        const fx = pCx - 20 + Math.cos(a) * (88 - i * 16);
        const fy = pCy + Math.sin(a * 1.3) * (54 - i * 8);
        this.fishShadowGraphics.fillEllipse(fx, fy, 20, 8);
      }
    }
    if (this.rippleGraphics) {
      this.rippleGraphics.clear();
      const phase = (time * 0.0011) % 1;
      this.rippleGraphics.lineStyle(2, 0xffffff, (1 - phase) * 0.36);
      this.rippleGraphics.strokeEllipse(pCx - 48, pCy - 18, 36 + phase * 68, 16 + phase * 28);
      const phase2 = (phase + 0.5) % 1;
      this.rippleGraphics.lineStyle(2, 0xffffff, (1 - phase2) * 0.32);
      this.rippleGraphics.strokeEllipse(pCx + 28, pCy + 26, 28 + phase2 * 52, 12 + phase2 * 22);
    }

    // 3. Fishing rod curve + fishing timer
    if (this.fishing.phase === 'waiting') {
      this.fishing.waitTimerMs -= delta;
      if (this.fishing.waitTimerMs <= 0) this.triggerFishBite();
    } else if (this.fishing.phase === 'bite') {
      this.fishing.biteTimerMs -= delta;
      if (this.fishing.biteTimerMs <= 0) {
        engineEvents.emit('toast', { kind: 'info', text: 'Cá tuột mất rồi — hãy thử thả cần lại nhé!' });
        this.cancelFishing();
      }
    }
    if (this.fishing.rodGraphics && this.fishing.bobber) {
      const g = this.fishing.rodGraphics;
      g.clear();
      const hx = FISHING_DOCK.petStandX - 18;
      const hy = FISHING_DOCK.petStandY - 28;
      const tipX = hx - 58;
      const tipY = this.fishing.phase === 'bite' ? hy - 18 : hy - 48;
      // Bamboo rod
      g.lineStyle(4, 0x8b5a34, 1);
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(tipX, tipY);
      g.strokePath();
      // Fishing line to bobber
      g.lineStyle(1.6, 0xfff8f2, 0.9);
      g.beginPath();
      g.moveTo(tipX, tipY);
      g.lineTo(this.fishing.bobber.x, this.fishing.bobber.y - 6);
      g.strokePath();
    }

    // 4. Spin windmill sails & puff chimney smoke on active factories!
    for (const f of FACTORY_CATALOG) {
      const vis = this.factoryVisuals.get(f.id);
      if (!vis) continue;
      const st = this.latestSnapshot?.factories?.find((x) => x.id === f.id);
      const isWorking = Boolean(st?.isBuilt && st.activeRecipeId && st.readyAt && getRemainingSeconds(st.readyAt) > 0);
      if (vis.sails && st?.isBuilt) {
        vis.sails.angle += (isWorking ? 0.095 : 0.024) * delta;
      }
      if (isWorking && !this.lowPerfMode && !f.hasWindmillSails) {
        vis.smokeTimer += delta;
        if (vis.smokeTimer > 780) {
          vis.smokeTimer = 0;
          this.spawnChimneySmoke(f.x + 28, f.y - 142);
        }
      }
    }

    // 5. Gentle wandering of farm animals strictly inside the pasture below barns
    for (const av of this.animalVisuals.values()) {
      const dx = av.targetX - av.sprite.x;
      const dy = av.targetY - av.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const step = (28 * delta) / 1000;
        const nx = av.sprite.x + (dx / dist) * step;
        const ny = av.sprite.y + (dy / dist) * step;
        av.sprite.setPosition(nx, ny).setDepth(ny).setFlipX(dx < 0);
        av.shadow.setPosition(nx, ny + 2).setDepth(ny - 2);
        av.badge.setPosition(nx, ny - 62).setDepth(ny + 20);
      } else {
        av.waitMs -= delta;
        if (av.waitMs <= 0) {
          av.waitMs = 2600 + Math.random() * 3400;
          av.targetX = ANIMAL_PEN_RECT.x + 60 + Math.random() * (ANIMAL_PEN_RECT.w - 120);
          av.targetY = ANIMAL_PEN_RECT.y + 62 + Math.random() * (ANIMAL_PEN_RECT.h - 95);
        }
      }
    }

    // 6. Falling sakura petals & cozy sunlit pollen fireflies
    if (!this.lowPerfMode) {
      this.petalTimer += delta;
      if (this.petalTimer > 1900) {
        this.petalTimer = 0;
        this.spawnSakuraBurst(960, 120, 1);
      }
      this.ambientMoteTimer += delta;
      if (this.ambientMoteTimer > 1400) {
        this.ambientMoteTimer = 0;
        const mx = 220 + Math.random() * (YARD_WIDTH - 440);
        const my = 200 + Math.random() * (YARD_HEIGHT - 380);
        const mote = this.add.circle(mx, my, 2.8 + Math.random() * 2, 0xfff5b8, 0.0).setDepth(1800);
        this.tweens.add({
          targets: mote,
          y: my - 46,
          x: mx + (Math.random() - 0.5) * 44,
          alpha: { from: 0.72, to: 0 },
          duration: 2800 + Math.random() * 1400,
          ease: 'Sine.easeInOut',
          onComplete: () => mote.destroy(),
        });
      }
    }

    // Smoothly glide partner's presence marker toward latest broadcasted point
    if (this.partnerMarker && this.partnerMarker.visible && this.partnerTarget) {
      const lerp = Math.min(1, delta / 180);
      this.partnerMarker.x += (this.partnerTarget.x - this.partnerMarker.x) * lerp;
      this.partnerMarker.y += (this.partnerTarget.y - this.partnerMarker.y) * lerp;
    }

    // 7. Refresh crop & factory countdown badges once per second
    this.cropRefreshTimer += delta;
    if (this.cropRefreshTimer >= 1000 && this.latestSnapshot) {
      this.cropRefreshTimer = 0;
      for (const plot of this.latestSnapshot.farmPlots) {
        if (plot.crop_id) this.renderPlotState(plot);
      }
      if (this.latestSnapshot.factories) {
        this.syncFactories(this.latestSnapshot.factories);
      }
      this.syncFarmAnimals(this.latestSnapshot.farmAnimals);
    }

    // 8. Periodic pet position checkpoint (only sends RPC when state actually changed!)
    this.checkpointTimer += delta;
    if (this.checkpointTimer >= 8000) {
      this.checkpointTimer = 0;
      const pet = this.getActivePet();
      if (pet) {
        const px = Math.round(pet.x);
        const py = Math.round(pet.y);
        const facing = pet.getFacing();
        const action = pet.getAnimState() as PetAnimState;
        const sig = `${pet.petId}|yard|${Math.round(px / 16)}|${Math.round(py / 16)}|${facing}|${action}`;
        if (sig !== this.lastCheckpointSig) {
          this.lastCheckpointSig = sig;
          engineEvents.emit('pet:positionCheckpoint', {
            petId: pet.petId,
            scene: 'yard',
            x: px,
            y: py,
            facing,
            action,
          });
        }
      }
    }

    // 9. FPS readout throttled every 1.5s
    this.fpsReportTimer += delta;
    if (this.fpsReportTimer >= 1500) {
      this.fpsReportTimer = 0;
      engineEvents.emit('fps:update', {
        fps: Math.round(this.game.loop.actualFps),
        renderer: this.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
      });
    }
  }

  private onShutdown(): void {
    this.isBathingActive = false;
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    for (const unsub of this.unsubs) unsub();
    this.unsubs = [];
    this.cleanupFishingVisuals();
    this.pets.clear();
    this.objectSprites.clear();
    this.plotVisuals.clear();
    this.animalVisuals.clear();
    this.factoryVisuals.clear();
    this.decorSlotVisuals.clear();
  }
}
