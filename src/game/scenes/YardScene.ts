import Phaser from 'phaser';
import { engineEvents, getLatestWorldSnapshot, setLatestWorldSnapshot, uiEvents } from '../core/eventBus';
import type {
  CoopActivityEvent,
  CoupleEmoteType,
  FarmToolMode,
  PetAnimState,
  RemotePetEvent,
  RemotePresenceState,
  WorldObjectDef,
  WorldSnapshotForEngine,
  WorldTimePhase,
} from '../core/types';
import {
  DELIVERY_TRUCK_SPOT,
  FARM_PLOT_COORDS,
  FISHING_DOCK,
  MAIN_GATE,
  TRUCK_OUTBOUND_WAYPOINTS,
  TRUCK_RETURN_WAYPOINTS,
  YARD_HEIGHT,
  YARD_OBJECTS,
  YARD_POND,
  YARD_SOUTH_FENCE_Y,
  YARD_WIDTH,
} from '../core/worldConfig';
import {
  FACTORY_CATALOG,
  rollRandomFish,
  type FactoryId,
  type RolledCatch,
} from '../core/catalogV3';
import {
  computeStorageSummary,
  getPenById,
  getPenForSpecies,
  PET_PLAY_MIN_ENERGY,
  type PenId,
} from '../core/economyConfig';
import {
  findNearestValidPlacement,
  getBuildableDef,
  getRotatedFootprint,
  normalizeRotation,
  PLACEMENT_GRID_SIZE,
  validateBuildingPlacement,
  type WorldBuildingItem,
} from '../core/placementGrid';
import { NavigationGrid, type WorldCollider } from '../pathfinding/NavigationGrid';
import { TouchGestureTracker } from '../core/TouchGestureTracker';
import { PetEntity } from '../pets/PetEntity';
import { CoupleAvatarEntity, COUPLE_EMOTE_META } from '../avatars/CoupleAvatarEntity';
import { buildYardTerrainTexture } from '../world/TerrainGenerator';
import { createDirectionalShadow, createGroundedShadowPair, computeDiurnalShadowFactor, registerShadowTextures } from '../world/ShadowSystem';
import { registerEnvironmentTextures } from '../world/FarmTextures';
import {
  computePeekOcclusionAlpha,
  DEPTH_LAYERS,
  ensureSplitTreeTextures,
  isInCameraView,
} from '../world/DepthSystem';
import { WindSystem, WIND_SENSITIVITY, type PerformanceTier } from '../world/WindSystem';
import {
  computeWorldLighting,
  readInitialWorldTimeOverride,
  setWorldTimeOverride,
} from '../world/WorldTimeCycle';
import { soundEngine } from '../audio/SoundEngine';
import { computeDisplayPetStats, formatCountdown, getRemainingSeconds } from '@/lib/serverTime';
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
  penId: PenId;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Text;
  groundX: number;
  groundY: number;
  targetX: number;
  targetY: number;
  waitMs: number;
}

interface PlacedBuildingVisual {
  item: WorldBuildingItem;
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  contactShadow?: Phaser.GameObjects.Image;
  groundGfx?: Phaser.GameObjects.Graphics;
  backFenceGfx?: Phaser.GameObjects.Graphics;
  frontFenceGfx?: Phaser.GameObjects.Graphics;
  sails?: Phaser.GameObjects.Image;
  careStation?: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  badge?: Phaser.GameObjects.Text;
  smokeTimer: number;
}

interface GroundDropVisual {
  animalId: string;
  penId: PenId;
  productItemId: string;
  readyKey: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Text;
}

interface PlacementState {
  active: boolean;
  buildingId: string;
  item: WorldBuildingItem;
  isNewFromInventory: boolean;
  x: number;
  y: number;
  rotation: number;
  flipped: boolean;
  valid: boolean;
  reason?: string;
  ghostContainer: Phaser.GameObjects.Container;
  ghostBox: Phaser.GameObjects.Rectangle;
  ghostHandles: Phaser.GameObjects.Graphics;
  ghostSprite: Phaser.GameObjects.Image;
  origX: number;
  origY: number;
  origRot: number;
  origFlip: boolean;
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

const CROP_TEX_MAP: Record<string, string> = {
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

const PRODUCT_TEX_MAP: Record<string, string> = {
  prod_egg: 'drop_egg',
  prod_duck_egg: 'drop_duck_egg',
  prod_milk: 'drop_milk',
  prod_wool: 'drop_wool',
  prod_goat_milk: 'drop_goat_milk',
  prod_pork: 'drop_pork',
  prod_truffle: 'drop_pork',
};

export class YardScene extends Phaser.Scene {
  private navGrid!: NavigationGrid;
  private pets = new Map<string, PetEntity>();
  private selectedPetId: string | null = null;
  private objectSprites = new Map<string, Phaser.GameObjects.Image>();
  private plotVisuals = new Map<number, PlotVisual>();
  private animalVisuals = new Map<string, AnimalVisual>();
  private dropVisuals = new Map<string, GroundDropVisual>();
  private buildingVisuals = new Map<string, PlacedBuildingVisual>();
  private gridOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private placement: PlacementState | null = null;
  private buildEditMode = false;
  private isDraggingGhost = false;
  private placementTapCandidate: { sx: number; sy: number; wx: number; wy: number } | null = null;

  // Farm drag-brush tools (P1-A & P1-B)
  private activeTool: FarmToolMode = 'select';
  private selectedSeedCropId = 'wheat';
  private isPainting = false;
  private paintedIds = new Set<string>();
  private paintedCount = 0;
  private brushCursor: Phaser.GameObjects.Arc | null = null;

  private myAvatar: CoupleAvatarEntity | null = null;
  private partnerAvatar: CoupleAvatarEntity | null = null;
  private proximityHeartGfx: Phaser.GameObjects.Graphics | null = null;
  private proximityHeartIcon: Phaser.GameObjects.Text | null = null;
  private demoPartnerTimer = 0;
  private lastLocalEmoteAt = 0;
  private lastPartnerEmoteAt = 0;
  private twilightOverlay: Phaser.GameObjects.Rectangle | null = null;
  private twilightGlows: Phaser.GameObjects.Image[] = [];
  private buildingGlows: Phaser.GameObjects.Image[] = [];
  private nightFireflies: Array<{
    sprite: Phaser.GameObjects.Arc;
    homeX: number;
    homeY: number;
    rx: number;
    ry: number;
    speed: number;
    phase: number;
  }> = [];
  private nightStars: Array<{ sprite: Phaser.GameObjects.Arc; phase: number; speed: number }> = [];
  private pondMoonGlow: Phaser.GameObjects.Image | null = null;
  private lastWorldPhase: WorldTimePhase | null = null;
  private worldTimeRefreshTimer = 0;
  private lastPresenceEmitAt = 0;
  private presenceSeq = 0;
  private lastFloraRustleAt = new Map<string, number>();
  private teaDate: {
    phase: 'idle' | 'inviting' | 'invited' | 'active' | 'completed';
    sessionId: string | null;
    isHost: boolean;
    remainingSec: number;
    steamTimer: number;
    inviteTimeoutMs: number;
    auraRing: Phaser.GameObjects.Ellipse | null;
    partnerReplyTimer: Phaser.Time.TimerEvent | null;
    countdownAccumMs: number;
    seenSessionIds: Set<string>;
  } = {
    phase: 'idle',
    sessionId: null,
    isHost: false,
    remainingSec: 0,
    steamTimer: 0,
    inviteTimeoutMs: 0,
    auraRing: null,
    partnerReplyTimer: null,
    countdownAccumMs: 0,
    seenSessionIds: new Set<string>(),
  };
  private lastCheckpointSigs = new Map<string, string>();
  private ambientMoteTimer = 0;
  private rippleGraphics: Phaser.GameObjects.Graphics | null = null;
  private fishShadowGraphics: Phaser.GameObjects.Graphics | null = null;
  private deliveryTruck: Phaser.GameObjects.Image | null = null;
  private truckShadow: Phaser.GameObjects.Image | null = null;
  private truckBusy = false;
  private truckRouteTween: Phaser.Tweens.Tween | null = null;
  private truckWaitTimer: Phaser.Time.TimerEvent | null = null;
  private truckDustTimer = 0;
  private gateLeftLeaf: Phaser.GameObjects.Image | null = null;
  private gateRightLeaf: Phaser.GameObjects.Image | null = null;
  private gateOpenProgress = 0;
  private ambientButterflies: Array<{
    sprite: Phaser.GameObjects.Image;
    homeX: number;
    homeY: number;
    radiusX: number;
    radiusY: number;
    speed: number;
    phase: number;
  }> = [];
  private ambientBird: Phaser.GameObjects.Image | null = null;
  private birdCooldownMs = 4500;
  private oakLeafTimer = 0;
  private cottageSmokeTimer = 0;
  private foregroundBoughs: Phaser.GameObjects.Image[] = [];
  private cloudShadows: Array<{ sprite: Phaser.GameObjects.Image; speed: number }> = [];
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
  private touchTracker = new TouchGestureTracker();
  private cleanupTouchListeners: (() => void) | null = null;
  private lastCamMid: { x: number; y: number } = { x: 1180, y: 820 };
  private lastViewportSize: { width: number; height: number } = { width: 0, height: 0 };
  private minZoom = 0.42;
  private maxZoom = 1.9;

  // Timers & cleanup
  private unsubs: Array<() => void> = [];
  private petalTimer = 0;
  private checkpointTimer = 0;
  private cropRefreshTimer = 0;
  private fpsReportTimer = 0;
  private isTransitioning = false;
  private isShuttingDown = false;
  private lowPerfMode = false;
  private perfTier: PerformanceTier = 'high';
  private windSystem = new WindSystem();
  private treeCanopies: Array<{
    id: string;
    trunk: Phaser.GameObjects.Image;
    canopy: Phaser.GameObjects.Image;
    x: number;
    y: number;
    halfW: number;
    height: number;
    sensitivity: number;
    phase: number;
  }> = [];
  private floraSwayers: Array<{
    sprite: Phaser.GameObjects.Image;
    x: number;
    y: number;
    sensitivity: number;
    phase: number;
  }> = [];
  private gateArchSprite: Phaser.GameObjects.Image | null = null;
  private groundShadows: Phaser.GameObjects.Image[] = [];
  private cropPlotStates = new Map<number, 'empty' | 'sprout' | 'growing' | 'mature'>();
  private activeAmbientParticles = 0;
  private pollenTimer = 0;
  private fishSplashTimer = 2600;
  private fishSplashes: Array<{ x: number; y: number; bornAt: number; duration: number }> = [];
  private onPageHideBound: (() => void) | null = null;

  constructor() {
    super('YardScene');
  }

  create(data?: { fromHouse?: boolean; snapshot?: WorldSnapshotForEngine | null }): void {
    this.isTransitioning = false;
    this.isShuttingDown = false;
    this.isBathingActive = false;
    this.buildEditMode = false;
    this.activeTool = 'select';
    this.isPainting = false;
    this.paintedIds.clear();
    this.lastCheckpointSigs.clear();
    this.latestSnapshot = data?.snapshot ?? getLatestWorldSnapshot() ?? this.latestSnapshot;

    this.navGrid = new NavigationGrid(YARD_WIDTH, YARD_HEIGHT, 32);

    // 1. Register reusable directional soft shadows & painterly environment textures
    registerShadowTextures(this);
    registerEnvironmentTextures(this);

    // 1a. Ground terrain layer
    const terrainKey = buildYardTerrainTexture(this);
    this.add.image(0, 0, terrainKey).setOrigin(0, 0).setDepth(-100);

    // 1b. Subtle placement grid overlay (visible only in Build Edit / Placement mode)
    this.gridOverlayGfx = this.add.graphics().setDepth(-70).setVisible(false);
    this.drawPlacementGrid();

    // 2. Animated water ripples & swimming fish shadows in pond
    this.fishShadowGraphics = this.add.graphics().setDepth(-85);
    this.rippleGraphics = this.add.graphics().setDepth(-80);

    // 3. Spawn static interactive world objects (house, pond dock, bath, order board, market, trees)
    for (const def of YARD_OBJECTS) {
      this.spawnWorldObject(def);
    }

    // 4. Static decorative border fences
    this.buildStaticFences();

    // 5. Build 16 interactive farm crop plots
    this.buildFarmPlots();

    // 6. Build cozy Delivery Truck parked near Order Board
    this.buildDeliveryTruck();

    // 6b. Living ambient details (butterflies, gliding songbird, soft corner foreground boughs)
    this.buildAmbientLifeAndForeground();

    // 7. Build initial navigation colliders (updated dynamically when worldBuildings hydrate/move!)
    this.rebuildFencesAndColliders();

    // 8. Setup camera bounds & harmonious cozy initial framing (shows cottage, pets, fountain, pens & factories!)
    const cam = this.cameras.main;
    cam.setBounds(0, 0, YARD_WIDTH, YARD_HEIGHT);
    this.updateResponsiveZoomBounds();
    cam.setZoom(this.getIdealZoom());
    const isPortrait = this.scale.height > this.scale.width;
    const initMidX = isPortrait ? 820 : 1220;
    const initMidY = isPortrait ? 650 : 720;
    cam.centerOn(initMidX, initMidY);
    this.lastCamMid = { x: initMidX, y: initMidY };
    this.lastViewportSize = { width: this.scale.width, height: this.scale.height };
    if (data?.fromHouse) {
      cam.fadeIn(320, 255, 248, 242);
    }

    // 8b. Dynamic synchronized Day/Night atmosphere layer (decoupled from UI Dark Mode!)
    const urlTimeOverride = readInitialWorldTimeOverride();
    if (urlTimeOverride) {
      setWorldTimeOverride(urlTimeOverride);
    }
    const initLighting = computeWorldLighting();
    this.lastWorldPhase = null;
    this.twilightOverlay = this.add
      .rectangle(0, 0, YARD_WIDTH, YARD_HEIGHT, initLighting.ambientColor, initLighting.ambientAlpha)
      .setOrigin(0, 0)
      .setDepth(1920);
    this.buildTwilightGlows(initLighting.warmLightIntensity > 0.02);
    this.buildNightLifeAndPondMoon();

    // 9. Chibi Couple Avatars (you + partner) with A* navGrid, proximity glow & subtle brush cursor
    this.buildCoupleAvatars();
    this.applyWorldLighting(true);
    this.brushCursor = this.add
      .circle(0, 0, 22, 0xf27c9c, 0.16)
      .setStrokeStyle(2.5, 0xe55e82, 0.85)
      .setDepth(2100)
      .setVisible(false);

    // 10. Wire unified touch/mouse input & camera gestures
    this.setupInput();

    // 11. Wire UI event bridges
    this.wireUIEvents();

    // 12. Apply cached snapshot immediately (zero race condition!)
    if (this.latestSnapshot) {
      this.applySnapshot(this.latestSnapshot);
    }

    this.onPageHideBound = () => {
      this.emitPetCheckpoints(true);
      if (this.teaDate.phase === 'active' || this.teaDate.phase === 'inviting') {
        this.leaveTeaDate(true);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.onPageHideBound);
    }

    engineEvents.emit('scene:changed', { scene: 'yard' });
    this.installQaHookIfEnabled();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
  }

  /**
   * Read-only / camera-positioning QA helper active ONLY when URL contains `?qa=1`.
   * Zero effect on normal players or production gameplay.
   */
  private installQaHookIfEnabled(): void {
    if (typeof window === 'undefined') return;
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('qa') !== '1') return;
      (window as unknown as { __tgDebug?: Record<string, unknown> }).__tgDebug = {
        setCamera: (x: number, y: number, zoom: number) => {
          const cam = this.cameras?.main;
          if (!cam) return;
          cam.setZoom(Phaser.Math.Clamp(zoom, this.minZoom, this.maxZoom));
          cam.centerOn(x, y);
        },
        placeAvatar: (x: number, y: number) => {
          if (!this.myAvatar) return;
          this.myAvatar.setPosition(x, y);
          this.myAvatar.setDepth(y);
        },
        getStats: () => ({
          fps: Math.round(this.game?.loop?.actualFps ?? 0),
          renderer: this.renderer?.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
          children: this.children?.length ?? 0,
          textures: Object.keys(this.textures?.list ?? {}).length,
          activeTweens: this.tweens?.tweens?.length ?? 0,
          trees: this.treeCanopies.length,
          floraSwayers: this.floraSwayers.length,
          ambientParticles: this.activeAmbientParticles,
          perfTier: this.perfTier,
          cam: this.cameras?.main
            ? {
                x: Math.round(this.cameras.main.midPoint.x),
                y: Math.round(this.cameras.main.midPoint.y),
                zoom: +this.cameras.main.zoom.toFixed(3),
              }
            : null,
        }),
      };
    } catch {
      // ignore invalid URL search
    }
  }

  private drawPlacementGrid(): void {
    const g = this.gridOverlayGfx;
    if (!g) return;
    g.clear();
    const minorStep = PLACEMENT_GRID_SIZE;
    const majorStep = PLACEMENT_GRID_SIZE * 4;
    // Soft minor drafting cells
    g.lineStyle(1, 0xfff8eb, 0.16);
    for (let x = 0; x <= YARD_WIDTH; x += minorStep * 2) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, YARD_HEIGHT);
      g.strokePath();
    }
    for (let y = 0; y <= YARD_HEIGHT; y += minorStep * 2) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(YARD_WIDTH, y);
      g.strokePath();
    }
    // Crisp major blueprint grid lines + warm golden intersection pins
    g.lineStyle(1.5, 0xfff3d4, 0.34);
    for (let x = 0; x <= YARD_WIDTH; x += majorStep) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, YARD_HEIGHT);
      g.strokePath();
    }
    for (let y = 0; y <= YARD_HEIGHT; y += majorStep) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(YARD_WIDTH, y);
      g.strokePath();
    }
    g.fillStyle(0xffefc4, 0.5);
    for (let x = majorStep; x < YARD_WIDTH; x += majorStep) {
      for (let y = majorStep; y < YARD_HEIGHT; y += majorStep) {
        g.fillCircle(x, y, 2.5);
      }
    }
  }

  private buildTwilightGlows(visible: boolean): void {
    for (const g of this.twilightGlows) g.destroy();
    this.twilightGlows = [];
    // Soft radial-gradient warm light pools on accurate 2560x1760 anchors (ZERO hard edges!)
    const glowSpots: ReadonlyArray<[number, number, number, number, number]> = [
      [626, 365, 250, 0xffc864, 0.56], // cottage left window & porch
      [754, 365, 250, 0xffc864, 0.56], // cottage right window
      [690, 405, 340, 0xffbe5c, 0.44], // cottage front porch hearth
      [775, 678, 225, 0xffd998, 0.46], // outdoor tea table glow
      [1085, 345, 165, 0xffe4a0, 0.34], // wishing well lantern
      [1110, 1055, 270, 0xffd890, 0.48], // market stall warm lights
      [815, 1050, 210, 0xffe09c, 0.42], // order board lantern
      [245, 455, 195, 0xffe2b4, 0.36], // warm pet bath spa glow
      [842, 1396, 225, 0xffcf6a, 0.6], // left main gate lantern
      [1078, 1396, 225, 0xffcf6a, 0.6], // right main gate lantern
    ];
    for (const [gx, gy, size, col, maxAlpha] of glowSpots) {
      const halo = this.add
        .image(gx, gy, 'tg_soft_glow')
        .setDisplaySize(size, size)
        .setTint(col)
        .setDepth(1925)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(visible ? maxAlpha : 0)
        .setVisible(visible);
      halo.setData('__maxAlpha', maxAlpha);
      this.twilightGlows.push(halo);
    }
  }

  private rebuildDynamicBuildingGlows(): void {
    for (const g of this.buildingGlows) g.destroy();
    this.buildingGlows = [];
    for (const bv of this.buildingVisuals.values()) {
      if (bv.item.status !== 'placed') continue;
      let color = 0xffd894;
      let size = 210;
      let maxAlpha = 0.48;
      let oy = -52;
      if (bv.item.category === 'factory') {
        const st = this.latestSnapshot?.factories?.find((f) => f.id === bv.item.buildingKey);
        if (!st?.isBuilt) continue; // Only glow built/active workshops!
        if (bv.item.buildingKey === 'bakery') {
          color = 0xffb866;
          size = 240;
          maxAlpha = 0.56;
        } else if (bv.item.buildingKey === 'jam_workshop') {
          color = 0xffc0d6;
          size = 220;
          maxAlpha = 0.48;
        } else if (bv.item.buildingKey === 'dairy') {
          color = 0xfff0b8;
          size = 220;
          maxAlpha = 0.44;
        } else {
          color = 0xffda88;
          size = 220;
          maxAlpha = 0.48;
        }
      } else if (bv.item.buildingKey === 'deco_lantern_garden') {
        color = 0xffcf6a;
        size = 200;
        maxAlpha = 0.6;
        oy = -62;
      } else if (bv.item.buildingKey === 'deco_fountain') {
        color = 0xffc8dc;
        size = 225;
        maxAlpha = 0.42;
        oy = -28;
      } else if (bv.item.buildingKey === 'deco_arch_flower') {
        color = 0xffd8e8;
        size = 190;
        maxAlpha = 0.34;
        oy = -56;
      } else {
        continue;
      }
      const halo = this.add
        .image(bv.item.worldX, bv.item.worldY + oy, 'tg_soft_glow')
        .setDisplaySize(size, size)
        .setTint(color)
        .setDepth(1924)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setVisible(false);
      halo.setData('__maxAlpha', maxAlpha);
      this.buildingGlows.push(halo);
    }
  }

  private buildNightLifeAndPondMoon(): void {
    for (const f of this.nightFireflies) f.sprite.destroy();
    this.nightFireflies = [];
    for (const s of this.nightStars) s.sprite.destroy();
    this.nightStars = [];
    this.pondMoonGlow?.destroy();

    // Soft moonlight reflection shimmering inside the lotus pond at Sunset/Night
    const pCx = YARD_POND.x + YARD_POND.w * 0.5;
    const pCy = YARD_POND.y + YARD_POND.h * 0.5;
    this.pondMoonGlow = this.add
      .image(pCx - 34, pCy - 38, 'tg_soft_glow')
      .setDisplaySize(220, 96)
      .setTint(0xdceaff)
      .setDepth(-76)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setVisible(false);

    // 12 gentle twinkling fireflies drifting near pond, sakura trees, cottage garden & tea table
    const fireflyZones: ReadonlyArray<[number, number, number, number]> = [
      [280, 880, 95, 58],
      [410, 960, 85, 52],
      [190, 1020, 75, 48],
      [620, 460, 80, 46],
      [785, 685, 92, 52],
      [1015, 295, 76, 44],
      [225, 1320, 82, 50],
      [960, 1410, 90, 40],
      [1310, 1140, 84, 52],
      [1820, 1110, 95, 56],
      [2220, 680, 92, 54],
      [1120, 430, 78, 42],
    ];
    for (let i = 0; i < fireflyZones.length; i++) {
      const [hx, hy, rx, ry] = fireflyZones[i]!;
      const orb = this.add
        .circle(hx, hy, 3.2 + (i % 3) * 0.9, i % 2 === 0 ? 0xfff3a1 : 0xd8ff9c, 0.95)
        .setDepth(1930)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setVisible(false);
      this.nightFireflies.push({
        sprite: orb,
        homeX: hx,
        homeY: hy,
        rx,
        ry,
        speed: 0.0005 + (i % 4) * 0.00014,
        phase: i * 1.37,
      });
    }

    // Subtle twinkling stars reflected in upper twilight canopy corners (zero sprite obstruction)
    const starSpots: ReadonlyArray<[number, number]> = [
      [180, 70], [340, 48], [520, 82], [860, 56], [1160, 42],
      [1480, 64], [1760, 46], [2060, 72], [2340, 58], [2480, 92],
    ];
    for (let i = 0; i < starSpots.length; i++) {
      const [sx, sy] = starSpots[i]!;
      const st = this.add
        .circle(sx, sy, 2.2 + (i % 2) * 0.9, 0xfffbe6, 0.85)
        .setDepth(1928)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setVisible(false);
      this.nightStars.push({ sprite: st, phase: i * 2.1, speed: 0.002 + (i % 3) * 0.0007 });
    }
  }

  private applyWorldLighting(forceEmit = false): void {
    const lighting = computeWorldLighting();
    if (this.twilightOverlay) {
      this.twilightOverlay.setFillStyle(lighting.ambientColor, lighting.ambientAlpha);
    }
    const showWarm = lighting.warmLightIntensity > 0.02;
    for (const halo of this.twilightGlows) {
      const maxA = (halo.getData('__maxAlpha') as number) ?? 0.24;
      halo.setVisible(showWarm);
      if (showWarm) halo.setAlpha(maxA * lighting.warmLightIntensity);
    }
    for (const halo of this.buildingGlows) {
      const maxA = (halo.getData('__maxAlpha') as number) ?? 0.24;
      halo.setVisible(showWarm);
      if (showWarm) halo.setAlpha(maxA * lighting.warmLightIntensity);
    }

    // Gentle avatar lantern halo during Sunset/Night
    const avatarGlow = lighting.warmLightIntensity * 0.34;
    this.myAvatar?.setNightGlow(avatarGlow);
    this.partnerAvatar?.setNightGlow(avatarGlow);

    // Moonlight reflection on lotus pond
    if (this.pondMoonGlow) {
      const showMoon = lighting.moonReflectionAlpha > 0.02;
      this.pondMoonGlow.setVisible(showMoon);
      if (showMoon) this.pondMoonGlow.setAlpha(lighting.moonReflectionAlpha * 0.36);
    }

    // Cloud shadows dim naturally at night
    for (const cs of this.cloudShadows) {
      if (this.lowPerfMode || lighting.sunCloudAlpha < 0.01) {
        cs.sprite.setVisible(false);
      } else {
        cs.sprite.setVisible(true).setAlpha(lighting.sunCloudAlpha);
      }
    }

    // Night fireflies & stars visibility
    const showNight = !this.lowPerfMode && lighting.nightLifeIntensity > 0.02;
    if (!showNight) {
      for (const ff of this.nightFireflies) ff.sprite.setVisible(false);
      for (const st of this.nightStars) st.sprite.setVisible(false);
    }

    // Apply subtle diurnal shadow modulation (NW -> SE morning crisp, dusk/night soft AO)
    const diurnalShadowFactor = computeDiurnalShadowFactor(lighting.ambientAlpha);
    for (let i = 0; i < this.groundShadows.length; i++) {
      const sh = this.groundShadows[i]!;
      if (!sh.active) continue;
      const baseA = (sh.getData('__baseShadowAlpha') as number) ?? 0.24;
      sh.setAlpha(baseA * diurnalShadowFactor);
    }

    if (forceEmit || this.lastWorldPhase !== lighting.phase) {
      const prevPhase = this.lastWorldPhase;
      this.lastWorldPhase = lighting.phase;
      if (prevPhase !== null && prevPhase !== lighting.phase) {
        soundEngine.playWorldPhaseCue(lighting.phase);
      }
      engineEvents.emit('world:timeChanged', {
        phase: lighting.phase,
        labelVi: lighting.labelVi,
        emoji: lighting.emoji,
        progress: lighting.progress,
      });
    }
  }

  private buildStaticFences(): void {
    const addFence = (x: number, y: number, w = 136) => {
      const f = this.add.image(x, y, 'prop_fence').setOrigin(0.5, 0.9);
      f.setScale(w / 145, 0.92);
      f.setDepth(y);
    };

    // Continuous cozy north perimeter fence across the valley
    for (let x = 140; x <= YARD_WIDTH - 140; x += 142) {
      addFence(x, 122, 144);
    }

    // Continuous south perimeter fence with clean Main Gate opening for the delivery truck!
    const gateLeftEdge = MAIN_GATE.x - MAIN_GATE.halfOpenWidth - 6;
    const gateRightEdge = MAIN_GATE.x + MAIN_GATE.halfOpenWidth + 6;
    for (let x = 120; x < gateLeftEdge - 50; x += 140) {
      addFence(x, YARD_SOUTH_FENCE_Y, 142);
    }
    for (let x = gateRightEdge + 72; x <= YARD_WIDTH - 120; x += 140) {
      addFence(x, YARD_SOUTH_FENCE_Y, 142);
    }

    // Gate timber posts framing the Main Gate with warm directional shadow
    const postStyle = { color: 0x734e31, stroke: 0x4b311e };
    for (const px of [gateLeftEdge, gateRightEdge]) {
      createDirectionalShadow(this, px, MAIN_GATE.y + 4, 18, 7, MAIN_GATE.y - 3, 0.24, 'oval');
      this.add.rectangle(px, MAIN_GATE.y - 24, 18, 56, postStyle.color)
        .setStrokeStyle(2.2, postStyle.stroke)
        .setDepth(MAIN_GATE.y + 4);
      this.add.rectangle(px - 3, MAIN_GATE.y - 24, 4, 52, 0x9c6e44, 0.65)
        .setDepth(MAIN_GATE.y + 5);
      this.add.circle(px, MAIN_GATE.y - 54, 9.5, 0x8f623d)
        .setStrokeStyle(2, postStyle.stroke)
        .setDepth(MAIN_GATE.y + 5);
    }

    // Twin handcrafted planked swinging wooden gate leaves (with iron hinges & brass latch!)
    const leafW = MAIN_GATE.halfOpenWidth - 2;
    this.gateLeftLeaf = this.add
      .image(gateLeftEdge + 6, MAIN_GATE.y - 20, 'tg_gate_leaf_l')
      .setOrigin(0, 0.5)
      .setDisplaySize(leafW, 42)
      .setDepth(MAIN_GATE.y + 2);
    this.gateRightLeaf = this.add
      .image(gateRightEdge - 6, MAIN_GATE.y - 20, 'tg_gate_leaf_r')
      .setOrigin(1, 0.5)
      .setDisplaySize(leafW, 42)
      .setDepth(MAIN_GATE.y + 2);
    this.gateOpenProgress = 0;

    // Gorgeous hand-painted sakura wooden archway framing the Main Gate (with peek occlusion!)
    if (this.textures.exists('deco_arch_flower')) {
      const archSh = createDirectionalShadow(this, MAIN_GATE.x, MAIN_GATE.y + 2, 108, 22, MAIN_GATE.y - 2, 0.24, 'building');
      this.groundShadows.push(archSh);
      this.gateArchSprite = this.add
        .image(MAIN_GATE.x, MAIN_GATE.y + 8, 'deco_arch_flower')
        .setOrigin(0.5, 0.96)
        .setScale(1.12)
        .setDepth(MAIN_GATE.y + 62);
    }
  }

  private rebuildFencesAndColliders(): void {
    const colliders: WorldCollider[] = [];

    // Keep pets safely inside the fenced garden (above south fence & country delivery road!)
    colliders.push({
      id: 'south_country_road',
      x: 0,
      y: YARD_SOUTH_FENCE_Y - 8,
      w: YARD_WIDTH,
      h: YARD_HEIGHT - YARD_SOUTH_FENCE_Y + 8,
    });

    // Pond ellipse collider
    colliders.push({
      id: 'pond',
      x: YARD_POND.x,
      y: YARD_POND.y,
      w: YARD_POND.w,
      h: YARD_POND.h,
      kind: 'ellipse',
    });

    // Static world object colliders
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

    // Dynamic colliders for ALL placed worldBuildings (factories, decor; pens stay walkable inside!)
    for (const bv of this.buildingVisuals.values()) {
      if (bv.item.status !== 'placed') continue;
      if (bv.item.category === 'pen') {
        // Add thin shelter collider near back of pen so pets walk around shelter nicely
        colliders.push({
          id: `wb_${bv.item.id}`,
          x: bv.item.worldX - 64,
          y: bv.item.worldY - bv.item.footprintH * 0.45,
          w: 128,
          h: 52,
        });
      } else {
        const fp = getRotatedFootprint(bv.item.footprintW, bv.item.footprintH, bv.item.rotation);
        colliders.push({
          id: `wb_${bv.item.id}`,
          x: bv.item.worldX - fp.w * 0.44,
          y: bv.item.worldY - fp.h * 0.44,
          w: fp.w * 0.88,
          h: fp.h * 0.82,
        });
      }
    }

    this.navGrid.rebuild(colliders, 12, 1);
    this.myAvatar?.setNavGrid(this.navGrid);
    this.partnerAvatar?.setNavGrid(this.navGrid);
  }

  private spawnWorldObject(def: WorldObjectDef): void {
    const isTree = def.texture.startsWith('tree_') || def.texture === 'deco_fruit_tree';
    const isBuilding =
      def.texture === 'house_exterior' ||
      def.texture === 'prop_barn_storage' ||
      def.texture === 'prop_market_stall' ||
      def.texture === 'prop_order_board' ||
      def.texture === 'prop_farm_tool_station';

    if (def.shadow) {
      const shadowKind = isTree ? 'canopy' : isBuilding ? 'building' : 'oval';
      const pair = createGroundedShadowPair(
        this,
        def.x,
        def.y + (def.shadow.oy ?? 0),
        def.shadow.rx,
        def.shadow.ry,
        def.y,
        isTree
          ? Math.max(0.24, def.shadow.alpha ?? 0.2)
          : isBuilding
            ? Math.max(0.28, def.shadow.alpha ?? 0.22)
            : def.shadow.alpha ?? 0.2,
        shadowKind
      );
      this.groundShadows.push(pair.cast, pair.contact);
    }

    // Split large trees into grounded TRUNK + swaying/occluding CANOPY (100% Pure 2D!)
    const split = isTree ? ensureSplitTreeTextures(this, def.texture, def.texture === 'tree_pine' ? 0.72 : 0.66) : null;
    const img = this.add.image(def.x, def.y, split ? split.trunkKey : def.texture);
    img.setOrigin(0.5, def.id === 'fishing_dock' ? 0.55 : 0.92);
    img.setScale(def.scale ?? 1);
    img.setDepth(def.id === 'fishing_dock' ? def.y - 52 : def.y);

    if (split) {
      const canopy = this.add.image(def.x, def.y, split.canopyKey);
      canopy.setOrigin(0.5, 0.92);
      canopy.setScale(def.scale ?? 1);
      canopy.setDepth(def.y + DEPTH_LAYERS.CANOPY_BIAS);
      const sensitivity =
        def.texture === 'tree_pine'
          ? WIND_SENSITIVITY.TREE_PINE
          : def.texture === 'tree_sakura'
            ? WIND_SENSITIVITY.TREE_SAKURA
            : def.texture === 'deco_fruit_tree'
              ? WIND_SENSITIVITY.TREE_FRUIT
              : WIND_SENSITIVITY.TREE_OAK;
      this.treeCanopies.push({
        id: def.id,
        trunk: img,
        canopy,
        x: def.x,
        y: def.y,
        halfW: canopy.displayWidth * 0.42,
        height: canopy.displayHeight * 0.88,
        sensitivity,
        phase: (def.x * 0.013 + def.y * 0.007) % (Math.PI * 2),
      });
    } else if (def.texture === 'nature_flower_cluster' || def.texture === 'nature_bush') {
      // Centralized WindSystem meadow wave (zero per-plant infinite tweens!)
      this.floraSwayers.push({
        sprite: img,
        x: def.x,
        y: def.y,
        sensitivity:
          def.texture === 'nature_flower_cluster'
            ? WIND_SENSITIVITY.FLOWER_CLUSTER
            : WIND_SENSITIVITY.BUSH,
        phase: (def.x * 0.017 + def.y * 0.011) % (Math.PI * 2),
      });
    }

    const labelMap: Record<string, { text: string; ox: number; oy: number }> = {
      house_main: { text: '🏡 Vào nhà', ox: -42, oy: 24 },
      fishing_dock: { text: '🎣 Câu cá', ox: 0, oy: -48 },
      pet_bath: { text: '🫧 Tắm', ox: 0, oy: -98 },
      market_stall: { text: '🛒 Cửa hàng', ox: 0, oy: -138 },
      order_board: { text: '📋 Đơn hàng', ox: 0, oy: -146 },
      farm_tool_station: { text: '🧰 Dụng cụ', ox: 0, oy: -130 },
      farm_storage: { text: '🌾 Silo', ox: 0, oy: -78 },
      barn_storage: { text: '🏚️ Kho Barn', ox: 0, oy: -186 },
    };
    const lbl = labelMap[def.id];
    if (lbl) {
      this.add
        .text(def.x + lbl.ox, def.y + lbl.oy, lbl.text, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#52362a',
          backgroundColor: 'rgba(255, 250, 240, 0.80)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(def.y + 30);
    }

    if (def.id === 'order_board') {
      this.orderBoardBadge = this.add
        .text(def.x + 56, def.y - 118, '', {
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
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      if (this.placement || this.buildEditMode) return;
      if (this.activeTool !== 'select' && def.id !== 'farm_tool_station') return;
      img.setTint(0xfff4df);
    });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      img.clearTint();
    });
    img.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
        if (this.placement || this.buildEditMode) return;
        if (this.activeTool !== 'select' && def.id !== 'farm_tool_station') return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        this.pulseSprite(img);
        this.onObjectTapped(def);
      }
    );

    this.objectSprites.set(def.id, img);
  }

  // ============================================================
  // P2: FREE-PLACEMENT WORLD BUILDINGS (Factories, 4 Pens, Decor)
  // ============================================================
  private syncWorldBuildings(items: WorldBuildingItem[]): void {
    const placedItems = items.filter((b) => b.status === 'placed');
    const aliveIds = new Set(placedItems.map((b) => b.id));
    let layoutChanged = false;

    for (const [id, vis] of this.buildingVisuals) {
      if (!aliveIds.has(id)) {
        vis.container.destroy(true);
        vis.shadow?.destroy();
        vis.contactShadow?.destroy();
        vis.careStation?.destroy();
        vis.label?.destroy();
        vis.badge?.destroy();
        vis.groundGfx?.destroy();
        vis.backFenceGfx?.destroy();
        vis.frontFenceGfx?.destroy();
        this.buildingVisuals.delete(id);
        layoutChanged = true;
      }
    }

    for (const item of placedItems) {
      const existing = this.buildingVisuals.get(item.id);
      if (existing) {
        const moved =
          existing.item.worldX !== item.worldX ||
          existing.item.worldY !== item.worldY ||
          existing.item.rotation !== item.rotation ||
          existing.item.flipped !== item.flipped;
        existing.item = item;
        if (moved) {
          this.positionBuildingVisual(existing);
          layoutChanged = true;
        }
        continue;
      }

      const vis = this.createBuildingVisual(item);
      this.buildingVisuals.set(item.id, vis);
      layoutChanged = true;
    }

    if (layoutChanged) {
      this.rebuildFencesAndColliders();
      this.rebuildDynamicBuildingGlows();
      this.applyWorldLighting(false);
    }
    this.syncFactoryBadges();
    this.syncPenBadges();
  }

  private createBuildingVisual(item: WorldBuildingItem): PlacedBuildingVisual {
    const def = getBuildableDef(item.buildingKey);
    const scale = def?.scale ?? 0.9;
    const isPen = item.category === 'pen';
    const penDef = isPen ? getPenById(item.buildingKey) : undefined;

    const container = this.add.container(item.worldX, item.worldY);
    const children: Phaser.GameObjects.GameObject[] = [];

    let groundGfx: Phaser.GameObjects.Graphics | undefined;
    let backFenceGfx: Phaser.GameObjects.Graphics | undefined;
    let frontFenceGfx: Phaser.GameObjects.Graphics | undefined;
    const fp = getRotatedFootprint(item.footprintW, item.footprintH, item.rotation);
    if (isPen && penDef) {
      groundGfx = this.add.graphics().setDepth(-62);
      backFenceGfx = this.add.graphics().setDepth(item.worldY - fp.h * 0.5);
      frontFenceGfx = this.add.graphics().setDepth(item.worldY + fp.h * 0.5);
      this.drawPenHabitat(groundGfx, backFenceGfx, frontFenceGfx, item, penDef.groundColor, penDef.borderColor);
    }

    const shadowY = item.worldY + (isPen ? -18 : 22);
    const isFactoryOrBig = item.category === 'factory' || isPen;
    const shadowPair = createGroundedShadowPair(
      this,
      item.worldX,
      shadowY,
      isPen ? 64 : isFactoryOrBig ? 74 : 52,
      isPen ? 18 : isFactoryOrBig ? 22 : 16,
      isPen ? item.worldY - 72 : item.worldY + 12,
      isFactoryOrBig ? 0.28 : 0.22,
      item.buildingKey === 'deco_fruit_tree' ? 'canopy' : 'building'
    );
    const shadow = shadowPair.cast;
    const contactShadow = shadowPair.contact;
    this.groundShadows.push(shadow, contactShadow);

    const sprite = this.add
      .image(0, 0, item.texture)
      .setOrigin(0.5, 0.5)
      .setScale(isPen ? (item.buildingKey === 'sheep_pasture' ? 0.72 : scale * 0.78) : scale)
      .setFlipX(item.flipped)
      .setAngle(item.rotation);
    const spriteY = this.getBuildingSpriteOffsetY(item, sprite.displayHeight);
    sprite.setY(spriteY);
    children.push(sprite);

    let sails: Phaser.GameObjects.Image | undefined;
    if (item.buildingKey === 'feed_mill') {
      const sailOffY = sprite.displayHeight * 0.42 - 129;
      sails = this.add.image(-12, spriteY + sailOffY, 'factory_windmill_sails').setScale(0.58);
      children.push(sails);
    }

    const labelOffsetY = isPen
      ? -item.footprintH * 0.5 - 16
      : item.buildingKey === 'feed_mill'
        ? -170
        : item.category === 'factory'
          ? -146
          : -92;
    // Unbundled label & badge stay cleanly readable above canopies & nearby sprites!
    const label = this.add
      .text(item.worldX, item.worldY + labelOffsetY, `${def?.emoji ?? ''} ${item.nameVi}`.trim(), {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#462d22',
        backgroundColor: 'rgba(255, 250, 242, 0.9)',
        padding: { x: 8, y: 2.5 },
      })
      .setOrigin(0.5, 0.5)
      .setDepth(Math.min(DEPTH_LAYERS.WORLD_LABEL_BASE + 120, Math.max(DEPTH_LAYERS.WORLD_LABEL_BASE - 20, item.worldY + 380)));

    let badge: Phaser.GameObjects.Text | undefined;
    if (item.category === 'factory' || isPen) {
      badge = this.add
        .text(item.worldX, item.worldY + (isPen ? item.footprintH * 0.5 + 4 : -12), '', {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: 'rgba(92, 166, 116, 0.92)',
          padding: { x: 8, y: 3 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(label.depth + 2)
        .setVisible(item.category === 'factory');
    }

    // Mini Animal Care Station placed at its OWN true Y-sorted ground foot depth!
    let careStation: Phaser.GameObjects.Image | undefined;
    if (isPen && penDef) {
      const csX = item.worldX - item.footprintW * 0.5 + 34;
      const csY = item.worldY + item.footprintH * 0.5 - 16;
      careStation = this.add
        .image(csX, csY, 'prop_care_station')
        .setOrigin(0.5, 0.92)
        .setScale(0.95)
        .setDepth(csY);
      careStation.setInteractive({ useHandCursor: true });
      careStation.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          if (this.placement || this.buildEditMode) return;
          event.stopPropagation();
          soundEngine.unlock();
          soundEngine.playTap();
          if (careStation) this.pulseSprite(careStation);
          engineEvents.emit('station:open', { kind: 'pen', penId: penDef.id });
        }
      );
    }

    container.add(children);
    container.setDepth(isPen ? item.worldY - 68 : item.worldY + 18);

    // Hit area on sprite (and full pen bounds in edit mode)
    sprite.setInteractive({ useHandCursor: true });
    sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      if (this.placement || this.activeTool !== 'select' && !this.buildEditMode) return;
      if (item.category === 'factory') {
        const st = this.latestSnapshot?.factories?.find((x) => x.id === item.buildingKey);
        if (!st?.isBuilt) return;
      }
      sprite.setTint(0xfff4df);
    });
    sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      if (item.category === 'factory') {
        const st = this.latestSnapshot?.factories?.find((x) => x.id === item.buildingKey);
        if (!st?.isBuilt) return;
      }
      sprite.clearTint();
    });
    sprite.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
        if (this.placement) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        const latest = this.buildingVisuals.get(item.id)?.item ?? item;

        if (this.buildEditMode) {
          this.selectBuildingForEdit(latest);
          return;
        }
        if (this.activeTool !== 'select') return;

        this.pulseSprite(sprite);
        if (latest.category === 'factory') {
          const fId = latest.buildingKey as FactoryId;
          const fState = this.latestSnapshot?.factories?.find((x) => x.id === fId);
          if (fState?.isBuilt && fState.readyAt && getRemainingSeconds(fState.readyAt) === 0) {
            engineEvents.emit('factory:collect', { factoryId: fId });
          } else {
            engineEvents.emit('factory:open', { factoryId: fId });
          }
        } else if (latest.category === 'pen') {
          engineEvents.emit('station:open', { kind: 'pen', penId: latest.buildingKey });
        } else {
          engineEvents.emit('toast', { kind: 'info', text: `${latest.nameVi} — bật "Sắp xếp" để di chuyển tự do!` });
        }
      }
    );

    return { item, container, sprite, shadow, contactShadow, groundGfx, backFenceGfx, frontFenceGfx, sails, careStation, label, badge, smokeTimer: 0 };
  }

  /**
   * Renders an organic, lived-in animal paddock split across THREE true depth layers:
   *   1) groundGfx (`-62`): Feathered worn-earth + straw + clover ground patch & hoofprints
   *   2) backFenceGfx (`penTopY`): Back timber fence rails/posts with SE ground shadow
   *   3) frontFenceGfx (`penBottomY`): Front rails/posts with open gate gap & cast shadows
   * Animals & pets can now walk cleanly BEHIND the front fence and IN FRONT of the back fence!
   */
  private drawPenHabitat(
    groundGfx: Phaser.GameObjects.Graphics,
    backFenceGfx: Phaser.GameObjects.Graphics,
    frontFenceGfx: Phaser.GameObjects.Graphics,
    item: WorldBuildingItem,
    groundColorHex: string,
    _borderColorHex: string
  ): void {
    const fp = getRotatedFootprint(item.footprintW, item.footprintH, item.rotation);
    const x = item.worldX - fp.w * 0.5;
    const y = item.worldY - fp.h * 0.5;
    const cx = item.worldX;
    const cy = item.worldY;
    const groundColor = Phaser.Display.Color.HexStringToColor(groundColorHex).color;

    groundGfx.clear();
    backFenceGfx.clear();
    frontFenceGfx.clear();

    // 1. Soft organic multi-lobed grass/worn-earth paddock blend (NO flat rounded rectangle!)
    groundGfx.fillStyle(groundColor, 0.36);
    groundGfx.fillEllipse(cx, cy + 4, fp.w * 1.06, fp.h * 1.06);
    groundGfx.fillStyle(groundColor, 0.58);
    groundGfx.fillEllipse(cx - 10, cy + 2, fp.w * 0.94, fp.h * 0.90);
    // Warm trampled earth patch near front gate & shelter door
    groundGfx.fillStyle(0xc5a273, 0.42);
    groundGfx.fillEllipse(cx + 8, cy + fp.h * 0.24, fp.w * 0.48, fp.h * 0.38);
    groundGfx.fillStyle(0xc5a273, 0.34);
    groundGfx.fillEllipse(cx, cy + fp.h * 0.46, 86, 26);

    // Subtle scattered golden straw wisps inside every pen
    let s = item.worldX * 13 + item.worldY * 7;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    groundGfx.lineStyle(2, 0xd9b864, 0.58);
    for (let i = 0; i < 16; i++) {
      const sx = x + 26 + rand() * (fp.w - 52);
      const sy = y + 28 + rand() * (fp.h - 48);
      const ang = rand() * Math.PI;
      groundGfx.lineBetween(sx, sy, sx + Math.cos(ang) * 10, sy + Math.sin(ang) * 4.5);
    }

    // Subtle animal tracks near gate & center
    groundGfx.fillStyle(0x8e6b44, 0.24);
    for (let i = 0; i < 10; i++) {
      const tx = cx + (rand() - 0.5) * (fp.w * 0.65);
      const ty = y + 40 + rand() * (fp.h - 54);
      groundGfx.fillEllipse(tx, ty, 5, 3.2);
    }

    // Helper: hand-shaded timber post with SE shadow & top bevel highlight
    const drawPost = (g: Phaser.GameObjects.Graphics, px: number, py: number) => {
      // Soft SE ground shadow cast by fence post
      g.fillStyle(0x3a301e, 0.24);
      g.fillEllipse(px + 6, py + 2, 13, 5);
      // Post trunk
      g.fillStyle(0x865934, 1);
      g.fillRoundedRect(px - 4.5, py - 24, 9, 25, 2.5);
      // Top-left sunlit highlight strip
      g.fillStyle(0xb98552, 0.85);
      g.fillRect(px - 3.5, py - 22, 3, 21);
      // Thin sepia outline
      g.lineStyle(1.4, 0x4e321c, 0.9);
      g.strokeRoundedRect(px - 4.5, py - 24, 9, 25, 2.5);
      // Beveled wood top cap
      g.fillStyle(0xcfa170, 1);
      g.fillEllipse(px, py - 24, 9, 4.5);
      g.strokeEllipse(px, py - 24, 9, 4.5);
    };

    const drawRail = (g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number) => {
      // Subtle rail shadow projected down-right on earth
      g.lineStyle(5, 0x3a301e, 0.14);
      g.lineBetween(x1 + 3, y1 + 8, x2 + 3, y2 + 8);
      // Two warm horizontal cedar rails
      for (const ryOff of [-17, -8]) {
        g.lineStyle(5.2, 0x9b6b3e, 1);
        g.lineBetween(x1, y1 + ryOff, x2, y2 + ryOff);
        g.lineStyle(1.8, 0xd4a46e, 0.65);
        g.lineBetween(x1, y1 + ryOff - 1.5, x2, y2 + ryOff - 1.5);
        g.lineStyle(1.1, 0x4e321c, 0.65);
        g.lineBetween(x1, y1 + ryOff + 2.4, x2, y2 + ryOff + 2.4);
      }
    };

    const left = x + 6;
    const right = x + fp.w - 6;
    const top = y + 8;
    const bot = y + fp.h - 4;
    const midX = (left + right) * 0.5;
    const gateHalf = 28;

    // 2. Back fence + back halves of side fences (renders behind animals!)
    drawRail(backFenceGfx, left, top, right, top);
    drawRail(backFenceGfx, left, top, left, bot - 8);
    drawRail(backFenceGfx, right, top, right, bot - 8);
    const backCols = 4;
    for (let i = 0; i <= backCols; i++) {
      drawPost(backFenceGfx, left + ((right - left) * i) / backCols, top);
    }
    drawPost(backFenceGfx, left, (top + bot) * 0.5);
    drawPost(backFenceGfx, right, (top + bot) * 0.5);

    // 3. Front fence with open wooden gate entrance (renders IN FRONT of animals!)
    drawRail(frontFenceGfx, left, bot, midX - gateHalf, bot);
    drawRail(frontFenceGfx, midX + gateHalf, bot, right, bot);
    drawPost(frontFenceGfx, left, bot);
    drawPost(frontFenceGfx, midX - gateHalf, bot);
    drawPost(frontFenceGfx, midX + gateHalf, bot);
    drawPost(frontFenceGfx, right, bot);

    backFenceGfx.setDepth(top);
    frontFenceGfx.setDepth(bot);
  }

  private getBuildingSpriteOffsetY(item: WorldBuildingItem, displayHeight: number): number {
    if (item.category === 'pen') {
      // Push shelter cleanly toward the rear half of the paddock so animals & drops roam in front unobstructed
      return item.buildingKey === 'sheep_pasture'
        ? -40
        : item.buildingKey === 'chicken_coop'
          ? -38
          : -36;
    }
    const rot = normalizeRotation(item.rotation);
    if (rot === 90 || rot === 270) return 0;
    if (item.category === 'factory') return Math.round(28 - displayHeight * 0.42);
    return 0;
  }

  private applyBuildingSpritePose(vis: PlacedBuildingVisual): void {
    const { item } = vis;
    const spriteY = this.getBuildingSpriteOffsetY(item, vis.sprite.displayHeight);
    vis.sprite.setY(spriteY).setFlipX(item.flipped).setAngle(item.rotation);
    if (!vis.sails || item.buildingKey !== 'feed_mill') return;
    const rot = normalizeRotation(item.rotation);
    const sailDist = 129 - vis.sprite.displayHeight * 0.42;
    const rad = (rot * Math.PI) / 180;
    const sx = -12 * (item.flipped ? -1 : 1);
    const sy = -sailDist;
    vis.sails.setPosition(
      sx * Math.cos(rad) - sy * Math.sin(rad),
      spriteY + sx * Math.sin(rad) + sy * Math.cos(rad)
    );
  }

  private positionBuildingVisual(vis: PlacedBuildingVisual): void {
    const { item } = vis;
    const isPen = item.category === 'pen';
    const fp = getRotatedFootprint(item.footprintW, item.footprintH, item.rotation);
    vis.container.setPosition(item.worldX, item.worldY).setDepth(isPen ? item.worldY - 68 : item.worldY + 18);
    this.applyBuildingSpritePose(vis);
    if (isPen) {
      const penDef = vis.groundGfx && vis.backFenceGfx && vis.frontFenceGfx ? getPenById(item.buildingKey) : undefined;
      if (penDef && vis.groundGfx && vis.backFenceGfx && vis.frontFenceGfx) {
        this.drawPenHabitat(vis.groundGfx, vis.backFenceGfx, vis.frontFenceGfx, item, penDef.groundColor, penDef.borderColor);
      }
      vis.careStation?.setPosition(item.worldX - fp.w * 0.5 + 34, item.worldY + fp.h * 0.5 - 16).setDepth(item.worldY + fp.h * 0.5 - 16);
    }

    const shadowY = item.worldY + (isPen ? -18 : 22);
    const shKind = item.buildingKey === 'deco_fruit_tree' ? 'canopy' : 'building';
    const shRx = isPen ? 64 : item.category === 'factory' ? 74 : 52;
    const shRy = isPen ? 18 : item.category === 'factory' ? 22 : 16;
    const shDepth = isPen ? item.worldY - 72 : item.worldY + 12;
    vis.shadow
      .setPosition(
        item.worldX + Math.min(22, shRx * (shKind === 'canopy' ? 0.22 : 0.14)),
        shadowY + Math.min(10, shRy * (shKind === 'canopy' ? 0.18 : 0.1))
      )
      .setDepth(shDepth - 4);
    vis.contactShadow?.setPosition(item.worldX, shadowY - 1).setDepth(shDepth - 3);

    const labelOffsetY = isPen ? -fp.h * 0.5 - 16 : item.buildingKey === 'feed_mill' ? -170 : item.category === 'factory' ? -146 : -92;
    const labelDepth = Math.min(DEPTH_LAYERS.WORLD_LABEL_BASE + 120, Math.max(DEPTH_LAYERS.WORLD_LABEL_BASE - 20, item.worldY + 380));
    vis.label.setPosition(item.worldX, item.worldY + labelOffsetY).setDepth(labelDepth);
    vis.badge?.setPosition(item.worldX, item.worldY + (isPen ? fp.h * 0.5 + 4 : -12)).setDepth(labelDepth + 2);
    // Keep animals belonging to a moved pen smoothly inside its new position!
    if (item.category === 'pen') {
      for (const av of this.animalVisuals.values()) {
        if (av.penId !== item.buildingKey) continue;
        const clamped = this.randomPointInPen(item.buildingKey as PenId);
        av.groundX = clamped.x;
        av.groundY = clamped.y;
        av.targetX = clamped.x;
        av.targetY = clamped.y;
        av.sprite.setPosition(clamped.x, clamped.y).setDepth(clamped.y);
        av.shadow.setPosition(clamped.x, clamped.y + 2).setDepth(clamped.y - 2);
        av.badge.setPosition(clamped.x, clamped.y - this.getAnimalBadgeOffset(av.species)).setDepth(clamped.y + 20);
      }
      // Refresh ground drops so they follow the moved pen deterministically
      if (this.latestSnapshot) this.syncGroundDrops(this.latestSnapshot.farmAnimals);
    }
  }

  private selectBuildingForEdit(item: WorldBuildingItem): void {
    engineEvents.emit('building:selected', {
      id: item.id,
      buildingKey: item.buildingKey,
      nameVi: item.nameVi,
      category: item.category,
      rotation: item.rotation,
      flipped: item.flipped,
      essential: item.essential,
    });
    this.beginPlacement(item, false);
  }

  private beginPlacement(item: WorldBuildingItem, isNewFromInventory: boolean): void {
    this.cancelPlacement();
    let startX = isNewFromInventory
      ? Math.round(this.cameras.main.midPoint.x)
      : item.worldX;
    let startY = isNewFromInventory
      ? Math.round(this.cameras.main.midPoint.y)
      : item.worldY;
    if (isNewFromInventory) {
      const best = findNearestValidPlacement({
        startX,
        startY,
        footprintW: item.footprintW,
        footprintH: item.footprintH,
        rotation: item.rotation,
        ignoreId: item.id,
        placedBuildings: this.latestSnapshot?.worldBuildings ?? [],
      });
      startX = best.x;
      startY = best.y;
    }
    const def = getBuildableDef(item.buildingKey);
    const scale = def?.scale ?? 0.9;
    const fp = getRotatedFootprint(item.footprintW, item.footprintH, item.rotation);

    const ghostBox = this.add
      .rectangle(0, 0, fp.w, fp.h, 0x45c46f, 0.28)
      .setStrokeStyle(3, 0x2f9e55, 0.95);
    const ghostHandles = this.add.graphics();
    const ghostSprite = this.add
      .image(0, 0, item.texture)
      .setOrigin(0.5, 0.5)
      .setScale((item.category === 'pen' ? (item.buildingKey === 'sheep_pasture' ? 0.72 : scale * 0.78) : scale) * 1.035)
      .setFlipX(item.flipped)
      .setAngle(item.rotation)
      .setAlpha(0.84);
    ghostSprite.setY(this.getBuildingSpriteOffsetY(item, ghostSprite.displayHeight));
    const ghostContainer = this.add.container(startX, startY, [ghostBox, ghostHandles, ghostSprite]).setDepth(2600);

    // Hide original visual while dragging it
    const existingVis = this.buildingVisuals.get(item.id);
    if (existingVis && !isNewFromInventory) {
      existingVis.container.setAlpha(0.28);
      existingVis.groundGfx?.setAlpha(0.28);
      existingVis.backFenceGfx?.setAlpha(0.28);
      existingVis.frontFenceGfx?.setAlpha(0.28);
    }

    this.placement = {
      active: true,
      buildingId: item.id,
      item,
      isNewFromInventory,
      x: startX,
      y: startY,
      rotation: item.rotation,
      flipped: item.flipped,
      valid: false,
      ghostContainer,
      ghostBox,
      ghostHandles,
      ghostSprite,
      origX: item.worldX,
      origY: item.worldY,
      origRot: item.rotation,
      origFlip: item.flipped,
    };

    this.gridOverlayGfx?.setVisible(true);
    this.updatePlacementPreview(startX, startY);
  }

  private updatePlacementPreview(rawX: number, rawY: number): void {
    const pl = this.placement;
    if (!pl) return;
    const placedBuildings = this.latestSnapshot?.worldBuildings ?? [];
    const check = validateBuildingPlacement({
      x: rawX,
      y: rawY,
      footprintW: pl.item.footprintW,
      footprintH: pl.item.footprintH,
      rotation: pl.rotation,
      ignoreId: pl.buildingId,
      placedBuildings,
    });
    pl.x = check.snappedX;
    pl.y = check.snappedY;
    pl.valid = check.valid;
    pl.reason = check.reason;

    const fp = getRotatedFootprint(pl.item.footprintW, pl.item.footprintH, pl.rotation);
    const spriteY = this.getBuildingSpriteOffsetY(
      { ...pl.item, rotation: pl.rotation },
      pl.ghostSprite.displayHeight
    );
    pl.ghostContainer.setPosition(check.snappedX, check.snappedY);
    pl.ghostBox
      .setSize(fp.w, fp.h)
      .setFillStyle(check.valid ? 0x45c46f : 0xe55e6a, 0.26)
      .setStrokeStyle(3, check.valid ? 0x2f9e55 : 0xc93b4b, 0.95);
    const hg = pl.ghostHandles;
    hg.clear();
    const hColor = check.valid ? 0x248244 : 0xb82b3a;
    const hw = fp.w / 2;
    const hh = fp.h / 2;
    const arm = Math.min(18, fp.w * 0.22, fp.h * 0.22);
    hg.lineStyle(4, 0xffffff, 0.95);
    const signs: ReadonlyArray<readonly [number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sy] of signs) {
      hg.beginPath();
      hg.moveTo(sx * hw, sy * (hh - arm));
      hg.lineTo(sx * hw, sy * hh);
      hg.lineTo(sx * (hw - arm), sy * hh);
      hg.strokePath();
    }
    hg.fillStyle(0xffffff, 1);
    hg.lineStyle(2.5, hColor, 1);
    const cornerPts: ReadonlyArray<readonly [number, number]> = [
      [-hw, -hh],
      [hw, -hh],
      [-hw, hh],
      [hw, hh],
    ];
    for (const [cx, cy] of cornerPts) {
      hg.fillCircle(cx, cy, 5.5);
      hg.strokeCircle(cx, cy, 5.5);
    }
    pl.ghostSprite.setY(spriteY).setFlipX(pl.flipped).setAngle(pl.rotation);
  }

  private confirmPlacement(): void {
    const pl = this.placement;
    if (!pl) return;
    if (!pl.valid) {
      engineEvents.emit('toast', { kind: 'error', text: pl.reason ?? 'Vị trí không hợp lệ!' });
      return;
    }
    const { buildingId, item, x, y, rotation, flipped } = pl;
    this.teardownPlacementVisuals(false);
    soundEngine.playPlace();
    engineEvents.emit('building:moved', {
      id: buildingId,
      buildingKey: item.buildingKey,
      x,
      y,
      rotation,
      flipped,
    });
    engineEvents.emit('building:placementResult', { placed: true, buildingId });
    engineEvents.emit('building:selected', null);
  }

  private cancelPlacement(): void {
    if (!this.placement) return;
    this.teardownPlacementVisuals(true);
    engineEvents.emit('building:placementResult', { placed: false });
    engineEvents.emit('building:selected', null);
  }

  private teardownPlacementVisuals(restoreAlpha: boolean): void {
    const pl = this.placement;
    if (!pl) return;
    const existingVis = this.buildingVisuals.get(pl.buildingId);
    if (existingVis) {
      existingVis.container.setAlpha(1);
      existingVis.groundGfx?.setAlpha(1);
      existingVis.backFenceGfx?.setAlpha(1);
      existingVis.frontFenceGfx?.setAlpha(1);
      if (restoreAlpha) {
        this.positionBuildingVisual(existingVis);
      }
    }
    pl.ghostContainer.destroy(true);
    this.placement = null;
    this.isDraggingGhost = false;
    this.placementTapCandidate = null;
    if (!this.buildEditMode) {
      this.gridOverlayGfx?.setVisible(false);
    }
  }

  private syncFactoryBadges(): void {
    const factories = this.latestSnapshot?.factories ?? [];
    for (const vis of this.buildingVisuals.values()) {
      if (vis.item.category !== 'factory' || !vis.badge) continue;
      const fId = vis.item.buildingKey as FactoryId;
      const def = FACTORY_CATALOG.find((f) => f.id === fId);
      const st = factories.find((x) => x.id === fId);
      if (!def) continue;

      const built = Boolean(st?.isBuilt);
      if (!built) {
        vis.sprite.setAlpha(0.54).setTint(0xd9d2cc);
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
      } else if (!st?.activeRecipeId || !st.readyAt) {
        vis.badge.setText(`Chế biến (0/${slots})`);
        vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
        vis.badge.setVisible(true);
      } else {
        const rem = getRemainingSeconds(st.readyAt);
        if (rem === 0) {
          vis.badge.setText('Nhận ngay! ✨');
          vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.96)' });
        } else {
          const qTxt = jobs.length > 1 ? ` • ${jobs.length}/${slots}` : '';
          vis.badge.setText(`⏳ ${formatCountdown(rem)}${qTxt}`);
          vis.badge.setStyle({ backgroundColor: 'rgba(226, 155, 56, 0.94)' });
        }
        vis.badge.setVisible(true);
      }
    }
  }

  private syncPenBadges(): void {
    const animals = this.latestSnapshot?.farmAnimals ?? [];
    for (const vis of this.buildingVisuals.values()) {
      if (vis.item.category !== 'pen' || !vis.badge) continue;
      const penAnimals = animals.filter((a) => getPenForSpecies(a.species).id === vis.item.buildingKey);
      const ready = penAnimals.filter((a) => a.product_ready_at && getRemainingSeconds(a.product_ready_at) === 0).length;
      const hungry = penAnimals.filter((a) => !a.product_ready_at).length;

      if (penAnimals.length === 0) {
        vis.badge.setText('Trống — Mua thêm');
        vis.badge.setStyle({ backgroundColor: 'rgba(130, 110, 96, 0.86)' });
        vis.badge.setVisible(true);
      } else if (ready > 0) {
        vis.badge.setText(`✨ ${ready} sẵn sàng`);
        vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.95)' });
        vis.badge.setVisible(true);
      } else if (hungry > 0) {
        vis.badge.setText(`🥣 ${hungry} đói`);
        vis.badge.setStyle({ backgroundColor: 'rgba(226, 155, 56, 0.94)' });
        vis.badge.setVisible(true);
      } else {
        vis.badge.setText(`${penAnimals.length} đang tạo`);
        vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
        vis.badge.setVisible(true);
      }
    }
  }

  private getPenBounds(penId: PenId): { x: number; y: number; w: number; h: number } {
    for (const bv of this.buildingVisuals.values()) {
      if (bv.item.category === 'pen' && bv.item.buildingKey === penId) {
        const fp = getRotatedFootprint(bv.item.footprintW, bv.item.footprintH, bv.item.rotation);
        return { x: bv.item.worldX - fp.w * 0.5, y: bv.item.worldY - fp.h * 0.5, w: fp.w, h: fp.h };
      }
    }
    const def = getPenById(penId);
    const w = def?.width ?? 256;
    const h = def?.height ?? 160;
    const cx = def?.defaultX ?? 1280;
    const cy = def?.defaultY ?? 256;
    return { x: cx - w * 0.5, y: cy - h * 0.5, w, h };
  }

  private randomPointInPen(penId: PenId): { x: number; y: number } {
    const b = this.getPenBounds(penId);
    // Strictly keep animals in the open front meadow lane so they NEVER overlap the barn/coop roof or door
    const leftPad = 68;
    const rightPad = 42;
    const frontTop = b.y + Math.round(b.h * 0.62);
    const frontBot = b.y + b.h - 22;
    return {
      x: b.x + leftPad + Math.random() * Math.max(24, b.w - leftPad - rightPad),
      y: frontTop + Math.random() * Math.max(18, frontBot - frontTop),
    };
  }

  // ============================================================
  // DELIVERY TRUCK & FARM PLOTS
  // ============================================================
  private buildDeliveryTruck(): void {
    this.truckShadow = createDirectionalShadow(
      this,
      DELIVERY_TRUCK_SPOT.x,
      DELIVERY_TRUCK_SPOT.y - 2,
      78,
      16,
      DELIVERY_TRUCK_SPOT.y - 4,
      0.28,
      'building'
    );
    this.deliveryTruck = this.add
      .image(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y, 'prop_delivery_truck')
      .setOrigin(0.5, 0.9)
      .setScale(0.68)
      .setDepth(DELIVERY_TRUCK_SPOT.y);
    this.deliveryTruck.setInteractive({ useHandCursor: true });
    this.deliveryTruck.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      if (this.placement || this.buildEditMode) return;
      this.deliveryTruck?.setTint(0xfff4df);
    });
    this.deliveryTruck.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      this.deliveryTruck?.clearTint();
    });
    this.deliveryTruck.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
        if (this.placement || this.buildEditMode) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        if (this.deliveryTruck) this.pulseSprite(this.deliveryTruck);
        engineEvents.emit('orders:open', undefined);
      }
    );
  }

  private buildAmbientLifeAndForeground(): void {
    this.ambientButterflies = [];
    this.foregroundBoughs = [];

    // 4 gentle pastel butterflies drifting near flower gardens & lotus pond
    const zones: ReadonlyArray<[number, number, number, number, number]> = [
      [520, 440, 62, 34, 0xffd2e2], // cottage garden
      [1040, 820, 74, 42, 0xfff0a8], // fountain heart
      [250, 860, 68, 38, 0xc8eeff], // lotus pond bank
      [1310, 1100, 56, 32, 0xe8d4ff], // farm flower border
    ];
    for (let i = 0; i < zones.length; i++) {
      const [hx, hy, rx, ry, tint] = zones[i]!;
      const b = this.add.image(hx, hy, 'tg_butterfly').setScale(0.72).setTint(tint).setDepth(1760).setAlpha(0.9);
      this.ambientButterflies.push({
        sprite: b,
        homeX: hx,
        homeY: hy,
        radiusX: rx,
        radiusY: ry,
        speed: 0.00075 + i * 0.00018,
        phase: i * 1.9,
      });
    }

    // Rare gliding garden songbird
    this.ambientBird = this.add
      .image(-60, 320, 'tg_songbird')
      .setScale(0.95)
      .setDepth(1820)
      .setAlpha(0.78)
      .setVisible(false);
    this.birdCooldownMs = 3500;

    // Subtle drifting sunlit cloud shadows (gentle Ghibli valley depth!)
    this.cloudShadows = [];
    if (this.textures.exists('tg_cloud_dapple')) {
      const seeds: ReadonlyArray<[number, number, number, number]> = [
        [420, 460, 2.2, 16],
        [1480, 680, 2.6, 12],
        [2040, 1120, 2.1, 18],
      ];
      for (const [cx, cy, sc, spd] of seeds) {
        const cs = this.add
          .image(cx, cy, 'tg_cloud_dapple')
          .setScale(sc)
          .setAlpha(0.14)
          .setDepth(1740);
        this.cloudShadows.push({ sprite: cs, speed: spd });
      }
    }

    // Subtle foreground leafy corner boughs (Layer 5 framing — zero gameplay obstruction!)
    if (this.textures.exists('tg_fg_bough')) {
      const corners: ReadonlyArray<[number, number, boolean, boolean, number]> = [
        [0, 0, false, false, 0.72],
        [YARD_WIDTH, 0, true, false, 0.72],
        [0, YARD_HEIGHT, false, true, 0.65],
        [YARD_WIDTH, YARD_HEIGHT, true, true, 0.65],
      ];
      for (const [cx, cy, fx, fy, a] of corners) {
        const bough = this.add
          .image(cx, cy, 'tg_fg_bough')
          .setOrigin(fx ? 1 : 0, fy ? 1 : 0)
          .setFlip(fx, fy)
          .setScale(1.15)
          .setAlpha(a)
          .setDepth(1880);
        this.foregroundBoughs.push(bough);
      }
    }
  }

  private setGateOpenAmount(amount: number): void {
    const clamped = Phaser.Math.Clamp(amount, 0, 1);
    this.gateOpenProgress = clamped;
    // Swings both wooden gate leaves smoothly outward away from the road!
    if (this.gateLeftLeaf) {
      this.gateLeftLeaf.setScale(1 - clamped * 0.72, 1);
      this.gateLeftLeaf.setAngle(clamped * 68);
      this.gateLeftLeaf.setAlpha(1 - clamped * 0.15);
    }
    if (this.gateRightLeaf) {
      this.gateRightLeaf.setScale(1 - clamped * 0.72, 1);
      this.gateRightLeaf.setAngle(-clamped * 68);
      this.gateRightLeaf.setAlpha(1 - clamped * 0.15);
    }
  }

  private updateGateProximity(truckX: number, truckY: number): void {
    const dist = Math.hypot(truckX - MAIN_GATE.x, truckY - MAIN_GATE.y);
    const targetOpen = dist < 175 ? 1 : 0;
    const next = this.gateOpenProgress + (targetOpen - this.gateOpenProgress) * 0.18;
    if (Math.abs(next - this.gateOpenProgress) > 0.004) {
      this.setGateOpenAmount(next);
    }
  }

  private followTruckSpline(
    waypoints: ReadonlyArray<{ x: number; y: number }>,
    durationMs: number,
    ease: string,
    onDone: () => void
  ): void {
    if (!this.deliveryTruck || !this.truckShadow || this.isShuttingDown) return;
    const truck = this.deliveryTruck;
    const shadow = this.truckShadow;
    const pts = waypoints.map((p) => new Phaser.Math.Vector2(p.x, p.y));
    const spline = new Phaser.Curves.Spline(pts);
    const progress = { t: 0 };
    const sample = new Phaser.Math.Vector2();
    const prev = spline.getPoint(0);

    this.truckDustTimer = 0;
    this.truckRouteTween?.stop();
    this.truckRouteTween = this.tweens.add({
      targets: progress,
      t: 1,
      duration: durationMs,
      ease,
      onUpdate: () => {
        if (!this.deliveryTruck || !this.truckShadow || this.isShuttingDown) return;
        spline.getPoint(progress.t, sample);
        const dx = sample.x - prev.x;
        const dy = sample.y - prev.y;

        truck.setPosition(sample.x, sample.y + Math.sin(progress.t * 42) * 1.4);
        shadow.setPosition(sample.x, sample.y - 2);
        truck.setDepth(sample.y);
        shadow.setDepth(sample.y - 4);

        // Smooth natural facing & subtle tilt (never flips upside down!)
        if (Math.hypot(dx, dy) > 0.4) {
          const movingLeft = dx < -0.35;
          truck.setFlipX(movingLeft);
          const rawTilt = Math.atan2(dy, Math.abs(dx) + 0.001) * (180 / Math.PI);
          const clampedTilt = Phaser.Math.Clamp(rawTilt * 0.24, -10, 10);
          truck.setAngle(movingLeft ? -clampedTilt : clampedTilt);
        }

        // Subtle exhaust/dust puff behind rear bumper
        this.truckDustTimer += 1;
        if (!this.lowPerfMode && this.truckDustTimer % 9 === 0 && sample.x > -40 && sample.x < YARD_WIDTH + 40) {
          const rearX = sample.x + (truck.flipX ? 66 : -66);
          const dust = this.add.circle(rearX, sample.y - 10, 6 + Math.random() * 4, 0xf6ebd4, 0.65).setDepth(sample.y - 3);
          this.tweens.add({
            targets: dust,
            x: rearX + (truck.flipX ? 18 : -18),
            y: sample.y - 22,
            scale: 1.8,
            alpha: 0,
            duration: 520,
            ease: 'Sine.easeOut',
            onComplete: () => dust.destroy(),
          });
        }

        this.updateGateProximity(sample.x, sample.y);
        prev.copy(sample);
      },
      onComplete: () => {
        this.truckRouteTween = null;
        onDone();
      },
    });
  }

  private runTruckDeliveryAnimation(): void {
    if (!this.deliveryTruck || !this.truckShadow || this.truckBusy || this.isShuttingDown) return;
    this.truckBusy = true;
    const truck = this.deliveryTruck;
    const shadow = this.truckShadow;
    soundEngine.playTruckDeliver();

    // Step 1: Tiny joyful rev bounce at parking bay
    this.tweens.add({
      targets: truck,
      y: DELIVERY_TRUCK_SPOT.y - 8,
      duration: 140,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (this.isShuttingDown) {
          this.truckBusy = false;
          return;
        }
        // Step 2: Drive curved driveway -> open Main Gate -> Eastbound country road off-screen
        this.followTruckSpline(TRUCK_OUTBOUND_WAYPOINTS, 4200, 'Sine.easeInOut', () => {
          this.setGateOpenAmount(0);
          // Step 3: Natural off-screen delivery turnaround pause
          this.truckWaitTimer = this.time.delayedCall(650, () => {
            this.truckWaitTimer = null;
            if (this.isShuttingDown || !this.deliveryTruck || !this.truckShadow) {
              this.truckBusy = false;
              return;
            }
            const firstRet = TRUCK_RETURN_WAYPOINTS[0]!;
            truck.setPosition(firstRet.x, firstRet.y).setFlipX(true).setAngle(0);
            shadow.setPosition(firstRet.x, firstRet.y - 2);

            // Step 4: Return Westbound -> open Main Gate -> curved driveway -> park smoothly facing RIGHT
            this.followTruckSpline(TRUCK_RETURN_WAYPOINTS, 4400, 'Sine.easeInOut', () => {
              truck.setPosition(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y).setFlipX(false).setAngle(0);
              shadow.setPosition(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y - 2);
              truck.setDepth(DELIVERY_TRUCK_SPOT.y);
              shadow.setDepth(DELIVERY_TRUCK_SPOT.y - 4);
              this.setGateOpenAmount(0);
              this.spawnSparkleAt(DELIVERY_TRUCK_SPOT.x, DELIVERY_TRUCK_SPOT.y - 42);
              this.truckBusy = false;
            });
          });
        });
      },
    });
  }

  private buildFarmPlots(): void {
    const dryTex = this.textures.exists('tg_plot_dry') ? 'tg_plot_dry' : 'plot_dry';
    for (const coord of FARM_PLOT_COORDS) {
      const soil = this.add.image(coord.x, coord.y, dryTex);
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

      soil.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
        if (this.placement || this.buildEditMode) return;
        soil.setTint(0xfff2d8);
      });
      soil.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
        soil.clearTint();
      });
      soil.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          if (this.placement || this.buildEditMode || this.activeTool !== 'select') return;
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

  // Flying item juice toward Silo crate or Barn Storage!
  private spawnFlyingItemToCrate(
    x: number,
    y: number,
    textureKey: string,
    labelText?: string,
    targetObjId: 'farm_storage' | 'barn_storage' = 'farm_storage'
  ): void {
    const crate = this.objectSprites.get(targetObjId) ?? this.objectSprites.get('farm_storage');
    const tx = crate?.x ?? (targetObjId === 'barn_storage' ? 2070 : 1320);
    const ty = (crate?.y ?? (targetObjId === 'barn_storage' ? 1215 : 1355)) - 28;
    if (this.textures.exists(textureKey)) {
      const icon = this.add.image(x, y - 16, textureKey).setScale(0.75).setDepth(2400);
      this.tweens.add({
        targets: icon,
        x: tx,
        y: ty,
        scale: 0.35,
        duration: 620,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          icon.destroy();
          if (crate) this.pulseSprite(crate);
        },
      });
    }
    if (labelText) {
      const txt = this.add
        .text(x, y - 36, labelText, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#2e6e44',
          stroke: '#fffaf5',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(2450);
      this.tweens.add({
        targets: txt,
        y: y - 72,
        alpha: 0,
        duration: 900,
        ease: 'Quad.easeOut',
        onComplete: () => txt.destroy(),
      });
    }
  }

  private applyFarmBrushAt(worldX: number, worldY: number): void {
    const tool = this.activeTool;
    if (tool === 'select' || tool === 'build_edit') return;

    const snap = this.latestSnapshot;
    if (!snap) return;

    if (tool === 'seed' || tool === 'harvest' || tool === 'water') {
      for (const coord of FARM_PLOT_COORDS) {
        if (Math.hypot(worldX - coord.x, worldY - coord.y) > 48) continue;
        const plot = snap.farmPlots.find((p) => p.plot_index === coord.plotIndex);
        if (!plot || !plot.is_unlocked || this.paintedIds.has(plot.id)) continue;

        if (tool === 'seed' && !plot.crop_id) {
          const cropDef = snap.crops.find((c) => c.id === this.selectedSeedCropId);
          if (!cropDef) return;
          const have = snap.inventories[cropDef.seed_item_id] ?? 0;
          if (have <= this.paintedCount) {
            if (this.paintedCount === 0) {
              engineEvents.emit('toast', { kind: 'info', text: `Hết hạt ${cropDef.name_vi}! Mua thêm ở Cửa hàng nhé.` });
            }
            return;
          }
          this.paintedIds.add(plot.id);
          this.paintedCount++;
          soundEngine.playPlace();
          this.spawnPlantPuff(coord.x, coord.y - 6);
          this.spawnSparkleAt(coord.x, coord.y - 10);
          this.myAvatar?.playActionAnim('pickup');
          engineEvents.emit('plot:interactRequest', {
            plotId: plot.id,
            action: 'plant',
            cropId: cropDef.id,
            plotIndex: coord.plotIndex,
            silentBatch: true,
          });
          // Instant optimistic sprout preview
          const vis = this.plotVisuals.get(coord.plotIndex);
          if (vis) {
            vis.crop.setTexture('crop_sprout').setScale(0.86).setVisible(true);
            this.pulseSprite(vis.soil);
          }
          return;
        }

        if (tool === 'harvest' && plot.crop_id && getRemainingSeconds(plot.ready_at) === 0) {
          const storage = computeStorageSummary(
            snap.inventories,
            snap.items,
            snap.siloLevel ?? 1,
            snap.barnLevel ?? 1
          );
          if (storage.siloUsed + 3 > storage.siloCapacity) {
            if (this.paintedCount === 0) {
              engineEvents.emit('toast', {
                kind: 'error',
                text: `Kho Silo đã đầy (${storage.siloUsed}/${storage.siloCapacity})! Hãy bán bớt nông sản hoặc nâng cấp kho.`,
              });
            }
            return;
          }
          this.paintedIds.add(plot.id);
          this.paintedCount++;
          soundEngine.playHarvest();
          const texKey = CROP_TEX_MAP[plot.crop_id] ?? 'crop_strawberry';
          this.spawnSparkleAt(coord.x, coord.y - 18);
          this.myAvatar?.playActionAnim('harvest');
          const cropDefH = snap.crops.find((c) => c.id === plot.crop_id);
          this.spawnFlyingItemToCrate(coord.x, coord.y, texKey, `+${cropDefH?.yield_min ?? 2}`);
          engineEvents.emit('plot:interactRequest', {
            plotId: plot.id,
            action: 'harvest',
            plotIndex: coord.plotIndex,
            silentBatch: true,
          });
          return;
        }

        if (tool === 'water' && plot.crop_id && !plot.watered_at && getRemainingSeconds(plot.ready_at) > 0) {
          this.paintedIds.add(plot.id);
          this.paintedCount++;
          soundEngine.playWater();
          this.spawnWaterAt(coord.x, coord.y - 12);
          this.myAvatar?.playActionAnim('water');
          engineEvents.emit('plot:interactRequest', {
            plotId: plot.id,
            action: 'water',
            plotIndex: coord.plotIndex,
            silentBatch: true,
          });
          return;
        }
      }
      return;
    }

    if (tool === 'feed_poultry' || tool === 'feed_cattle') {
      for (const av of this.animalVisuals.values()) {
        if (Math.hypot(worldX - av.sprite.x, worldY - (av.sprite.y - 24)) > 52) continue;
        if (this.paintedIds.has(av.id)) continue;
        const animal = snap.farmAnimals.find((a) => a.id === av.id);
        if (!animal || animal.product_ready_at) continue;
        const pen = getPenForSpecies(animal.species);
        if (pen.feedItemId !== tool) continue;

        const feedHave = snap.inventories[pen.feedItemId] ?? 0;
        if (feedHave <= this.paintedCount) {
          if (this.paintedCount === 0) {
            engineEvents.emit('toast', {
              kind: 'error',
              text: `Đã hết ${pen.feedLabelVi}! Hãy chế biến thêm tại Máy Xay Cám.`,
            });
          }
          return;
        }

        this.paintedIds.add(animal.id);
        this.paintedCount++;
        soundEngine.playEat();
        this.pulseSprite(av.sprite);
        this.spawnSparkleAt(av.sprite.x, av.sprite.y - 32);
        engineEvents.emit('animal:interactRequest', {
          animalId: animal.id,
          action: 'feed',
          feedItemId: pen.feedItemId,
          silentBatch: true,
        });
        return;
      }
      return;
    }

    if (
      tool === 'collect_egg' ||
      tool === 'collect_milk' ||
      tool === 'collect_wool' ||
      tool === 'collect_pork'
    ) {
      for (const drop of this.dropVisuals.values()) {
        if (Math.hypot(worldX - drop.x, worldY - drop.y) > 46) continue;
        if (this.paintedIds.has(drop.animalId)) continue;
        const animal = snap.farmAnimals.find((a) => a.id === drop.animalId);
        if (!animal || !animal.product_ready_at || getRemainingSeconds(animal.product_ready_at) > 0) continue;
        const pen = getPenForSpecies(animal.species);
        if (pen.collectTool !== tool) continue;

        const storage = computeStorageSummary(
          snap.inventories,
          snap.items,
          snap.siloLevel ?? 1,
          snap.barnLevel ?? 1
        );
        if (storage.barnUsed + 1 > storage.barnCapacity) {
          if (this.paintedCount === 0) {
            engineEvents.emit('toast', {
              kind: 'error',
              text: `Kho Nông Trại đã đầy (${storage.barnUsed}/${storage.barnCapacity})! Sản phẩm vẫn nằm ở chuồng — hãy bán bớt hoặc nâng cấp kho.`,
            });
          }
          return;
        }

        this.paintedIds.add(drop.animalId);
        this.paintedCount++;
        soundEngine.playHarvest();
        this.pulseSprite(drop.sprite);
        this.spawnSparkleAt(drop.x, drop.y - 12);
        this.spawnFlyingItemToCrate(
          drop.x,
          drop.y,
          PRODUCT_TEX_MAP[animal.product_item_id] ?? 'drop_egg',
          '+1',
          'barn_storage'
        );
        engineEvents.emit('animal:interactRequest', {
          animalId: animal.id,
          action: 'collect',
          silentBatch: true,
        });
        return;
      }
    }
  }

  private buildCoupleAvatars(): void {
    const snap = this.latestSnapshot;
    const myHash = (snap?.userId ?? '').split('').reduce((a, c) => (a + c.charCodeAt(0)) | 0, 0);
    const spawnX = snap?.isDemoMode ? 656 : myHash % 2 === 0 ? 654 : 728;
    const spawnY = 565;
    this.myAvatar = new CoupleAvatarEntity(this, {
      x: spawnX,
      y: spawnY,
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
      x: 865,
      y: 660,
      avatarKey: snap?.partnerAvatarKey ?? 'bear_honey',
      displayName: snap?.partnerName || 'Người yêu',
      isPartner: true,
      navGrid: this.navGrid,
      onTap: () => {
        soundEngine.unlock();
        const close =
          this.myAvatar &&
          this.partnerAvatar &&
          Phaser.Math.Distance.Between(this.myAvatar.x, this.myAvatar.y, this.partnerAvatar.x, this.partnerAvatar.y) < 130;
        if (!close && this.myAvatar && this.partnerAvatar) {
          if (this.teaDate.phase === 'active') this.leaveTeaDate(true);
          this.myAvatar.walkTo(this.partnerAvatar.x - 52, this.partnerAvatar.y + 4);
        }
        this.triggerLocalEmote(close ? 'hug' : 'heart');
      },
    });
    this.partnerAvatar.setVisible(Boolean(snap?.isDemoMode));

    // Soft warm glow ring beneath the outdoor tea table during Co-op Tea Date
    const tableDef = YARD_OBJECTS.find((o) => o.id === 'picnic_table');
    if (tableDef) {
      this.teaDate.auraRing = this.add
        .ellipse(tableDef.x, tableDef.y + 4, 168, 72, 0xffd5e5, 0.24)
        .setStrokeStyle(2.5, 0xf27c9c, 0.55)
        .setDepth(tableDef.y - 35)
        .setVisible(false);
    }

    this.proximityHeartGfx = this.add.graphics().setDepth(1810);
    this.proximityHeartIcon = this.add
      .text(0, 0, '💞', { fontSize: '18px' })
      .setOrigin(0.5, 0.5)
      .setDepth(2250)
      .setVisible(false);
  }

  // ============================================================
  // CO-OP TEA DATE AT OUTDOOR PICNIC TABLE (Zero DB migration!)
  // Uses existing Realtime channel (`coop_activity` broadcast)
  // Full lifecycle: invite -> accept/decline -> A* seat -> steam -> complete/cancel/disconnect
  // ============================================================
  private emitTeaDateState(): void {
    engineEvents.emit('coop:activityState', {
      phase: this.teaDate.phase,
      sessionId: this.teaDate.sessionId,
      spotId: 'picnic_table',
      partnerName: this.latestSnapshot?.partnerName ?? 'Người yêu',
      remainingSec: Math.max(0, Math.ceil(this.teaDate.remainingSec)),
      isHost: this.teaDate.isHost,
    });
  }

  private getTeaSeats(): { left: { x: number; y: number }; right: { x: number; y: number }; tableX: number; tableY: number } {
    const tableDef = YARD_OBJECTS.find((o) => o.id === 'picnic_table');
    const tx = tableDef?.x ?? 775;
    const ty = tableDef?.y ?? 695;
    return {
      tableX: tx,
      tableY: ty,
      left: { x: tx - 56, y: ty + 14 },
      right: { x: tx + 56, y: ty + 14 },
    };
  }

  private startTeaDateInvite(): void {
    if (!this.myAvatar || !this.partnerAvatar) return;
    if (this.teaDate.phase === 'active' || this.teaDate.phase === 'inviting') {
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: this.teaDate.phase === 'active' ? '☕ Hai bạn đang thưởng trà cùng nhau rồi!' : '☕ Đang chờ người yêu nhận lời mời uống trà...',
      });
      return;
    }

    const isDemo = Boolean(this.latestSnapshot?.isDemoMode);
    if (!isDemo && !this.partnerAvatar.visible && !this.latestSnapshot?.partnerOnline) {
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: '☕ Khi người yêu online, hai bạn có thể mời nhau uống trà nhé!',
      });
      return;
    }

    const sessionId = `tea_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.teaDate.phase = 'inviting';
    this.teaDate.sessionId = sessionId;
    this.teaDate.isHost = true;
    this.teaDate.inviteTimeoutMs = 25000;
    this.teaDate.remainingSec = 12;
    this.teaDate.seenSessionIds.add(sessionId);

    const seats = this.getTeaSeats();
    this.cameras.main.pan(seats.tableX, seats.tableY - 24, 340, 'Sine.easeOut', true);
    this.myAvatar.walkTo(seats.left.x, seats.left.y, {
      onArrive: () => {
        if (this.teaDate.phase === 'inviting' || this.teaDate.phase === 'active') {
          this.myAvatar?.setSeated(true, this.teaDate.phase === 'active', 'right');
          this.myAvatar?.setDepthBias(8);
        }
      },
    });
    soundEngine.playTeaChime();

    const evt: CoopActivityEvent = {
      sessionId,
      type: 'tea_date',
      action: 'invite',
      actorId: this.latestSnapshot?.userId ?? 'me',
      actorName: this.latestSnapshot?.displayName ?? 'Bạn',
      scene: 'yard',
      spotId: 'picnic_table',
      ts: Date.now(),
    };
    engineEvents.emit('coop:activityLocal', evt);
    this.emitTeaDateState();

    engineEvents.emit('toast', {
      kind: 'info',
      replaceKey: 'tea_date',
      text: isDemo
        ? '☕ Đang rủ người yêu ghé bàn trà đôi...'
        : '☕ Đã gửi lời mời ngồi uống trà đôi!',
    });

    if (isDemo) {
      this.teaDate.partnerReplyTimer?.remove(false);
      this.teaDate.partnerReplyTimer = this.time.delayedCall(1200, () => {
        if (this.isShuttingDown || this.teaDate.sessionId !== sessionId || this.teaDate.phase !== 'inviting') return;
        this.beginActiveTeaDate(sessionId, true);
      });
    }
  }

  private respondTeaDate(accept: boolean): void {
    const sessionId = this.teaDate.sessionId;
    if (this.teaDate.phase !== 'invited' || !sessionId) return;

    const evt: CoopActivityEvent = {
      sessionId,
      type: 'tea_date',
      action: accept ? 'accept' : 'decline',
      actorId: this.latestSnapshot?.userId ?? 'me',
      actorName: this.latestSnapshot?.displayName ?? 'Bạn',
      scene: 'yard',
      spotId: 'picnic_table',
      ts: Date.now(),
    };
    engineEvents.emit('coop:activityLocal', evt);

    if (!accept) {
      this.resetTeaDateState();
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: 'Đã hẹn người yêu lần sau cùng uống trà.',
      });
      return;
    }

    this.beginActiveTeaDate(sessionId, false);
  }

  private beginActiveTeaDate(sessionId: string, isHost: boolean): void {
    if (!this.myAvatar || !this.partnerAvatar) return;
    this.teaDate.phase = 'active';
    this.teaDate.sessionId = sessionId;
    this.teaDate.isHost = isHost;
    this.teaDate.remainingSec = 12;
    this.teaDate.countdownAccumMs = 0;
    this.teaDate.steamTimer = 0;

    const seats = this.getTeaSeats();
    const mySeat = isHost ? seats.left : seats.right;
    const partnerSeat = isHost ? seats.right : seats.left;
    const myFace = isHost ? 'right' : 'left';
    const partnerFace = isHost ? 'left' : 'right';

    this.partnerAvatar.setVisible(true);
    this.myAvatar.walkTo(mySeat.x, mySeat.y, {
      onArrive: () => {
        if (this.teaDate.phase === 'active') {
          this.myAvatar?.setSeated(true, true, myFace);
          this.myAvatar?.setDepthBias(8);
        }
      },
    });
    this.partnerAvatar.walkTo(partnerSeat.x, partnerSeat.y, {
      onArrive: () => {
        if (this.teaDate.phase === 'active') {
          this.partnerAvatar?.setSeated(true, true, partnerFace);
          this.partnerAvatar?.setDepthBias(8);
        }
      },
    });
    this.teaDate.auraRing?.setVisible(true).setAlpha(0.24);
    soundEngine.playTeaChime();
    this.cameras.main.pan(seats.tableX, seats.tableY - 24, 340, 'Sine.easeOut', true);
    this.spawnTeaSteamPuff(seats.tableX, seats.tableY - 40, true);
    this.emitTeaDateState();

    // Update presence with seated state
    engineEvents.emit('presence:update', {
      scene: 'yard',
      x: Math.round(mySeat.x),
      y: Math.round(mySeat.y),
      facing: myFace,
      isMoving: false,
      sittingAt: 'picnic_table',
      seq: ++this.presenceSeq,
    });
  }

  private leaveTeaDate(broadcast: boolean, reasonText?: string): void {
    const sid = this.teaDate.sessionId;
    if (this.teaDate.phase === 'idle') return;

    if (broadcast && sid) {
      engineEvents.emit('coop:activityLocal', {
        sessionId: sid,
        type: 'tea_date',
        action: 'leave',
        actorId: this.latestSnapshot?.userId ?? 'me',
        actorName: this.latestSnapshot?.displayName ?? 'Bạn',
        scene: 'yard',
        spotId: 'picnic_table',
        ts: Date.now(),
      });
    }
    this.resetTeaDateState();
    if (reasonText) {
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: reasonText,
      });
    }
  }

  private completeTeaDate(): void {
    const sid = this.teaDate.sessionId;
    const seats = this.getTeaSeats();
    this.spawnTeaSteamPuff(seats.tableX, seats.tableY - 42, true);
    this.triggerCoupleDuoBurst('heart');
    soundEngine.playHeart();
    if (sid) {
      engineEvents.emit('coop:activityLocal', {
        sessionId: sid,
        type: 'tea_date',
        action: 'complete',
        actorId: this.latestSnapshot?.userId ?? 'me',
        actorName: this.latestSnapshot?.displayName ?? 'Bạn',
        scene: 'yard',
        spotId: 'picnic_table',
        ts: Date.now(),
      });
    }
    this.resetTeaDateState();
    engineEvents.emit('toast', {
      kind: 'success',
      replaceKey: 'tea_date',
      text: `☕ Khoảnh khắc trà chiều thật ấm áp cùng ${this.latestSnapshot?.partnerName || 'người yêu'}!`,
    });
  }

  private resetTeaDateState(): void {
    this.teaDate.partnerReplyTimer?.remove(false);
    this.teaDate.partnerReplyTimer = null;
    this.teaDate.phase = 'idle';
    this.teaDate.sessionId = null;
    this.teaDate.isHost = false;
    this.teaDate.remainingSec = 0;
    this.teaDate.inviteTimeoutMs = 0;
    this.teaDate.auraRing?.setVisible(false);
    if (this.myAvatar?.getIsSeated()) {
      this.myAvatar.setSeated(false);
      this.myAvatar.setDepthBias(0);
    }
    if (this.partnerAvatar?.getIsSeated()) {
      this.partnerAvatar.setSeated(false);
      this.partnerAvatar.setDepthBias(0);
    }
    this.emitTeaDateState();
    if (this.myAvatar) {
      engineEvents.emit('presence:update', {
        scene: 'yard',
        x: Math.round(this.myAvatar.x),
        y: Math.round(this.myAvatar.y),
        facing: this.myAvatar.getFacing(),
        isMoving: false,
        sittingAt: null,
        seq: ++this.presenceSeq,
      });
    }
  }

  private handleRemoteCoopActivity(evt: CoopActivityEvent): void {
    if (evt.scene !== 'yard' || evt.type !== 'tea_date') return;
    if (evt.action === 'invite') {
      // Deduplicate repeated invite packets
      if (this.teaDate.seenSessionIds.has(evt.sessionId)) return;
      this.teaDate.seenSessionIds.add(evt.sessionId);
      if (this.teaDate.phase === 'active') return;
      this.teaDate.phase = 'invited';
      this.teaDate.sessionId = evt.sessionId;
      this.teaDate.isHost = false;
      this.teaDate.inviteTimeoutMs = 25000;
      soundEngine.playTeaChime();
      this.emitTeaDateState();
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: `☕ ${evt.actorName || 'Người yêu'} mời bạn ngồi uống trà đôi!`,
      });
      return;
    }

    if (evt.sessionId !== this.teaDate.sessionId) return;

    if (evt.action === 'accept' && this.teaDate.phase === 'inviting') {
      this.beginActiveTeaDate(evt.sessionId, true);
    } else if (evt.action === 'decline' && this.teaDate.phase === 'inviting') {
      this.resetTeaDateState();
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: `☕ ${evt.actorName || 'Người yêu'} hẹn bạn lần sau nhé!`,
      });
    } else if (evt.action === 'leave' && (this.teaDate.phase === 'active' || this.teaDate.phase === 'invited')) {
      this.resetTeaDateState();
      engineEvents.emit('toast', {
        kind: 'info',
        replaceKey: 'tea_date',
        text: `☕ ${evt.actorName || 'Người yêu'} đã rời bàn trà.`,
      });
    } else if (evt.action === 'complete' && this.teaDate.phase === 'active') {
      this.triggerCoupleDuoBurst('heart');
      this.resetTeaDateState();
    }
  }

  private spawnTeaSteamPuff(x: number, y: number, withHearts = false): void {
    const count = withHearts ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const symbol = withHearts && i > 0 ? (i % 2 === 0 ? '💕' : '✨') : '☁️';
      const p = this.add
        .text(x + (Math.random() - 0.5) * 26, y, symbol, {
          fontSize: symbol === '☁️' ? '12px' : '14px',
        })
        .setOrigin(0.5, 0.5)
        .setAlpha(symbol === '☁️' ? 0.55 : 0.9)
        .setDepth(y + 180);
      this.tweens.add({
        targets: p,
        y: y - 42 - Math.random() * 20,
        x: p.x + (Math.random() - 0.5) * 22,
        alpha: 0,
        scale: symbol === '☁️' ? 1.35 : 1.15,
        duration: 1400 + Math.random() * 350,
        ease: 'Sine.easeOut',
        onComplete: () => p.destroy(),
      });
    }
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
      scene: 'yard',
      x: Math.round(this.myAvatar.x),
      y: Math.round(this.myAvatar.y),
      ts: now,
    });

    const isDemo = Boolean(this.latestSnapshot?.isDemoMode);
    if (isDemo && this.partnerAvatar?.visible) {
      this.time.delayedCall(420, () => {
        if (!this.partnerAvatar || this.isShuttingDown) return;
        const reply: CoupleEmoteType = emote === 'hug' ? 'hug' : emote === 'kiss' ? 'heart' : emote === 'wave' ? 'wave' : 'heart';
        this.partnerAvatar.playEmote(reply);
        this.lastPartnerEmoteAt = Date.now();
        if (emote === 'hug' || emote === 'heart' || emote === 'kiss') {
          this.triggerCoupleDuoBurst(emote);
        }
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
    for (let i = 0; i < 14; i++) {
      const symbol = i % 3 === 0 ? '🌸' : i % 2 === 0 ? '💞' : '✨';
      const p = this.add
        .text(midX + (Math.random() - 0.5) * 64, midY + (Math.random() - 0.5) * 28, symbol, {
          fontSize: `${16 + Math.floor(Math.random() * 8)}px`,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(2300);
      this.tweens.add({
        targets: p,
        x: p.x + (Math.random() - 0.5) * 90,
        y: p.y - 72 - Math.random() * 44,
        alpha: { from: 1, to: 0 },
        scale: { from: 0.7, to: 1.4 },
        duration: 1300 + Math.random() * 500,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
    engineEvents.emit('couple:duoBurst', {
      scene: 'yard',
      emote,
      partnerName: this.latestSnapshot?.partnerName ?? 'Người yêu',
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
    const resetGestures = () => {
      this.touchTracker.clear();
      this.isDraggingCam = false;
      this.isDraggingGhost = false;
      this.isPainting = false;
      this.paintedIds.clear();
      this.paintedCount = 0;
      this.placementTapCandidate = null;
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

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const overHud = this.isPointerOverHud(pointer);
      this.touchTracker.onDown(pointer.id, pointer.x, pointer.y, overHud);
      if (overHud) return;
      soundEngine.unlock();
      if (this.touchTracker.isPinching()) {
        this.isDraggingCam = false;
        this.isPainting = false;
        this.isDraggingGhost = false;
        this.placementTapCandidate = null;
        return;
      }

      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

      // Placement mode: drag ON the ghost to move it; drag OUTSIDE to pan camera; tap OUTSIDE to jump ghost
      if (this.placement) {
        const pl = this.placement;
        const fp = getRotatedFootprint(pl.item.footprintW, pl.item.footprintH, pl.rotation);
        const touchPad = 32;
        const onGhost =
          Math.abs(worldPt.x - pl.x) <= fp.w * 0.5 + touchPad &&
          Math.abs(worldPt.y - pl.y) <= fp.h * 0.5 + touchPad;
        if (onGhost) {
          this.isDraggingGhost = true;
          this.placementTapCandidate = null;
          this.isDraggingCam = false;
          this.updatePlacementPreview(worldPt.x, worldPt.y);
        } else {
          this.isDraggingGhost = false;
          this.placementTapCandidate = { sx: pointer.x, sy: pointer.y, wx: worldPt.x, wy: worldPt.y };
          this.isDraggingCam = true;
          this.dragStartX = pointer.x;
          this.dragStartY = pointer.y;
          this.camStartScrollX = this.cameras.main.scrollX;
          this.camStartScrollY = this.cameras.main.scrollY;
        }
        return;
      }

      // Farm drag-brush painting (zero conflict with camera pan!)
      if (this.activeTool !== 'select' && this.activeTool !== 'build_edit') {
        this.isPainting = true;
        this.paintedIds.clear();
        this.paintedCount = 0;
        this.brushCursor?.setPosition(worldPt.x, worldPt.y).setVisible(true);
        this.applyFarmBrushAt(worldPt.x, worldPt.y);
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
      const isTracked = this.touchTracker.onMove(pointer.id, pointer.x, pointer.y);
      if (this.touchTracker.isPinching()) {
        const ratio = this.touchTracker.consumePinchRatio();
        if (ratio !== null) {
          cam.setZoom(Phaser.Math.Clamp(cam.zoom * ratio, this.minZoom, this.maxZoom));
        }
        return;
      }

      const worldPt = cam.getWorldPoint(pointer.x, pointer.y);

      if (this.placement && pointer.isDown && isTracked && this.isDraggingGhost) {
        this.updatePlacementPreview(worldPt.x, worldPt.y);
        return;
      }
      if (this.placement && this.placementTapCandidate && pointer.isDown && isTracked) {
        if (Math.hypot(pointer.x - this.placementTapCandidate.sx, pointer.y - this.placementTapCandidate.sy) > 12) {
          this.placementTapCandidate = null;
        } else {
          return;
        }
      }

      if (this.activeTool !== 'select' && this.activeTool !== 'build_edit') {
        this.brushCursor?.setPosition(worldPt.x, worldPt.y).setVisible(true);
        if (this.isPainting && pointer.isDown && isTracked) {
          this.applyFarmBrushAt(worldPt.x, worldPt.y);
        }
        return;
      }

      if (this.isDraggingCam && pointer.isDown && isTracked) {
        const dx = (pointer.x - this.dragStartX) / cam.zoom;
        const dy = (pointer.y - this.dragStartY) / cam.zoom;
        if (Math.hypot(pointer.x - this.dragStartX, pointer.y - this.dragStartY) > 10) {
          engineEvents.emit('wheel:close', undefined);
        }
        cam.setScroll(this.camStartScrollX - dx, this.camStartScrollY - dy);
      }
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
          // Smooth 2 -> 1 finger handoff: re-anchor pan without camera jump or accidental tap!
          this.dragStartX = remaining.x;
          this.dragStartY = remaining.y;
          this.camStartScrollX = this.cameras.main.scrollX;
          this.camStartScrollY = this.cameras.main.scrollY;
          this.isDraggingCam = this.activeTool === 'select' && !this.placement;
          return;
        }
        if (this.isPainting && this.activeTool !== 'select' && this.activeTool !== 'build_edit') {
          const count = this.paintedCount;
          if (count > 0) {
            const actionMap: Record<string, 'plant' | 'harvest' | 'water' | 'feed'> = {
              seed: 'plant',
              harvest: 'harvest',
              water: 'water',
              feed_poultry: 'feed',
              feed_cattle: 'feed',
              collect_egg: 'harvest',
              collect_milk: 'harvest',
              collect_wool: 'harvest',
              collect_pork: 'harvest',
            };
            const act = actionMap[this.activeTool];
            if (act) engineEvents.emit('farm:toolResult', { action: act, count });
          }
        }
        this.isPainting = false;
        this.paintedIds.clear();
        this.paintedCount = 0;
        this.isDraggingCam = false;
        this.isDraggingGhost = false;
        if (wasPinching) return;

        if (this.placement && this.placementTapCandidate) {
          const tap = this.placementTapCandidate;
          this.placementTapCandidate = null;
          if (!this.isPointerOverHud(pointer)) {
            this.updatePlacementPreview(tap.wx, tap.wy);
          }
          return;
        }
        this.placementTapCandidate = null;

        if (this.placement || this.buildEditMode || this.activeTool !== 'select') return;
        if (this.isPointerOverHud(pointer) || currentlyOver.length > 0 || pointer.getDistance() > 14) return;
        if (pointer.rightButtonReleased()) {
          engineEvents.emit('wheel:close', undefined);
          return;
        }
        engineEvents.emit('wheel:close', undefined);
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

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
        if (this.selectedPetId) {
          this.commandPetMoveTo(worldPt.x, worldPt.y);
        } else if (this.myAvatar) {
          if (this.teaDate.phase === 'active' || this.teaDate.phase === 'inviting') {
            this.leaveTeaDate(true);
          }
          const avX = Phaser.Math.Clamp(worldPt.x, 90, YARD_WIDTH - 90);
          const avY = Phaser.Math.Clamp(worldPt.y, 150, YARD_SOUTH_FENCE_Y - 30);
          this.myAvatar.walkTo(avX, avY);
          const dest = this.myAvatar.getDestination() ?? { x: avX, y: avY };
          const nowTs = Date.now();
          if (nowTs - this.lastPresenceEmitAt > 450) {
            this.lastPresenceEmitAt = nowTs;
            engineEvents.emit('presence:update', {
              scene: 'yard',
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
      (pointer: Phaser.Input.Pointer, _over: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        if (this.isPointerOverHud(pointer)) return;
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
      uiEvents.on('farm:setTool', ({ tool, cropId }) => {
        this.activeTool = tool;
        if (tool === 'select' || tool === 'build_edit') {
          this.isPainting = false;
          this.paintedIds.clear();
          this.paintedCount = 0;
        }
        if (cropId) this.selectedSeedCropId = cropId;
        this.brushCursor?.setVisible(tool !== 'select' && tool !== 'build_edit');
        const getCropCenter = () => {
          const first = FARM_PLOT_COORDS[0]!;
          const last = FARM_PLOT_COORDS[FARM_PLOT_COORDS.length - 1]!;
          return { x: (first.x + last.x) * 0.5, y: (first.y + last.y) * 0.5 };
        };
        if (tool === 'seed') {
          const c = getCropCenter();
          this.brushCursor?.setFillStyle(0x7ccf6e, 0.22).setStrokeStyle(2.5, 0x3b8c42, 0.9);
          this.cameras.main.pan(c.x, c.y, 320, 'Sine.easeOut', true);
        } else if (tool === 'harvest') {
          const c = getCropCenter();
          this.brushCursor?.setFillStyle(0xf5c542, 0.24).setStrokeStyle(2.5, 0xd48e1a, 0.9);
          this.cameras.main.pan(c.x, c.y, 320, 'Sine.easeOut', true);
        } else if (tool === 'water') {
          const c = getCropCenter();
          this.brushCursor?.setFillStyle(0x63c0e6, 0.24).setStrokeStyle(2.5, 0x2c83ad, 0.9);
          this.cameras.main.pan(c.x, c.y, 320, 'Sine.easeOut', true);
        } else if (tool === 'feed_poultry') {
          this.brushCursor?.setFillStyle(0xf2a65a, 0.24).setStrokeStyle(2.5, 0xc76d1e, 0.9);
          const b = this.getPenBounds('chicken_coop');
          this.cameras.main.pan(b.x + b.w * 0.5, b.y + b.h * 0.5, 340, 'Sine.easeOut', true);
        } else if (tool === 'feed_cattle') {
          this.brushCursor?.setFillStyle(0xf2a65a, 0.24).setStrokeStyle(2.5, 0xc76d1e, 0.9);
          const b = this.getPenBounds('cow_pasture');
          this.cameras.main.pan(b.x + b.w * 0.5, b.y + b.h * 0.5, 340, 'Sine.easeOut', true);
        } else if (tool === 'collect_egg') {
          this.brushCursor?.setFillStyle(0xf7dc6f, 0.24).setStrokeStyle(2.5, 0xb7950b, 0.9);
          const b = this.getPenBounds('chicken_coop');
          this.cameras.main.pan(b.x + b.w * 0.5, b.y + b.h * 0.5, 320, 'Sine.easeOut', true);
        } else if (tool === 'collect_milk') {
          this.brushCursor?.setFillStyle(0x85c1e9, 0.24).setStrokeStyle(2.5, 0x2e86c1, 0.9);
          const b = this.getPenBounds('cow_pasture');
          this.cameras.main.pan(b.x + b.w * 0.5, b.y + b.h * 0.5, 320, 'Sine.easeOut', true);
        } else if (tool === 'collect_wool') {
          this.brushCursor?.setFillStyle(0xf5b7b1, 0.24).setStrokeStyle(2.5, 0xc0392b, 0.9);
          const b = this.getPenBounds('sheep_pasture');
          this.cameras.main.pan(b.x + b.w * 0.5, b.y + b.h * 0.5, 320, 'Sine.easeOut', true);
        } else if (tool === 'collect_pork') {
          this.brushCursor?.setFillStyle(0xf1948a, 0.24).setStrokeStyle(2.5, 0xb03a2e, 0.9);
          const b = this.getPenBounds('pig_pasture');
          this.cameras.main.pan(b.x + b.w * 0.5, b.y + b.h * 0.5, 320, 'Sine.easeOut', true);
        }
      }),
      uiEvents.on('pet:focus', ({ petId, careAction }) => {
        const pet = this.pets.get(petId) ?? this.getActivePet();
        if (!pet) return;
        this.selectPet(pet.petId);
        this.cameras.main.pan(pet.x, pet.y - 30, 380, 'Sine.easeOut', true);
        this.spawnSparkleAt(pet.x, pet.y - 48);
        if (careAction) {
          if (careAction === 'feed') this.sendPetToObjectAndRun(pet, 'food_bowl', 'feed_quick');
          else if (careAction === 'bathe') this.sendPetToObjectAndRun(pet, 'pet_bath', 'bathe_pet');
          else if (careAction === 'sleep') this.sendPetToObjectAndRun(pet, 'pet_bed_yard', 'sleep_pet');
        }
      }),
      uiEvents.on('farm:focusPlot', ({ plotId, plotIndex }) => {
        let targetIdx = plotIndex;
        if (targetIdx === undefined && plotId) {
          const matched = this.latestSnapshot?.farmPlots?.find((p) => p.id === plotId);
          targetIdx = matched?.plot_index;
        }
        const coord =
          targetIdx !== undefined ? FARM_PLOT_COORDS[targetIdx] : FARM_PLOT_COORDS[0];
        if (!coord) return;
        this.cameras.main.pan(coord.x, coord.y - 20, 380, 'Sine.easeOut', true);
        this.spawnSparkleAt(coord.x, coord.y - 30);
      }),
      uiEvents.on('pen:focus', ({ penId, animalId }) => {
        let targetPenId = penId;
        if (!targetPenId && animalId) {
          const animal = this.latestSnapshot?.farmAnimals?.find((a) => a.id === animalId);
          if (animal) targetPenId = getPenForSpecies(animal.species).id;
        }
        if (targetPenId) {
          for (const bv of this.buildingVisuals.values()) {
            if (bv.item.buildingKey === targetPenId) {
              this.cameras.main.pan(bv.item.worldX, bv.item.worldY - 20, 380, 'Sine.easeOut', true);
              this.spawnSparkleAt(bv.item.worldX, bv.item.worldY - 36);
              return;
            }
          }
          const def = getPenById(targetPenId);
          if (def) {
            this.cameras.main.pan(def.defaultX, def.defaultY - 20, 380, 'Sine.easeOut', true);
            this.spawnSparkleAt(def.defaultX, def.defaultY - 36);
          }
        }
      }),
      uiEvents.on('factory:focus', ({ factoryId }) => {
        for (const bv of this.buildingVisuals.values()) {
          if (bv.item.buildingKey === factoryId) {
            this.cameras.main.pan(bv.item.worldX, bv.item.worldY - 20, 380, 'Sine.easeOut', true);
            this.spawnSparkleAt(bv.item.worldX, bv.item.worldY - 40);
            return;
          }
        }
      }),
      uiEvents.on('settings:theme', () => {
        // World lighting is driven strictly by synchronized Day/Night cycle, NOT UI Dark Mode!
        this.applyWorldLighting(false);
      }),
      uiEvents.on('world:setTimeOverride', ({ phase }) => {
        setWorldTimeOverride(phase);
        this.applyWorldLighting(true);
      }),
      uiEvents.on('coop:startTeaDate', () => {
        this.startTeaDateInvite();
      }),
      uiEvents.on('coop:respondTeaDate', ({ accept }) => {
        this.respondTeaDate(accept);
      }),
      uiEvents.on('coop:leaveTeaDate', () => {
        this.leaveTeaDate(true, 'Đã rời bàn trà đôi.');
      }),
      uiEvents.on('remote:coopActivity', (evt) => {
        this.handleRemoteCoopActivity(evt);
      }),
      uiEvents.on('world:toggleBuildEdit', ({ enabled }) => {
        this.buildEditMode = enabled;
        this.activeTool = enabled ? 'build_edit' : 'select';
        this.gridOverlayGfx?.setVisible(enabled || Boolean(this.placement));
        if (!enabled) {
          this.cancelPlacement();
          engineEvents.emit('building:selected', null);
        }
        engineEvents.emit('toast', {
          kind: 'info',
          replaceKey: 'mode_edit',
          text: enabled
            ? 'Chế độ sắp xếp: chạm nhà máy, chuồng trại hoặc decor để kéo thả/xoay!'
            : 'Đã khóa bố cục nông trại.',
        });
      }),
      uiEvents.on('world:startPlacement', ({ buildingId }) => {
        const item = this.latestSnapshot?.worldBuildings?.find((b) => b.id === buildingId);
        if (!item) return;
        this.buildEditMode = true;
        this.activeTool = 'build_edit';
        this.beginPlacement(item, item.status === 'inventory');
        if (item.status === 'placed') {
          this.cameras.main.pan(item.worldX, item.worldY, 320, 'Sine.easeOut', true);
        }
      }),
      uiEvents.on('world:confirmPlacement', () => {
        this.confirmPlacement();
      }),
      uiEvents.on('world:cancelPlacement', () => {
        this.cancelPlacement();
      }),
      uiEvents.on('world:rotateActive', ({ flip }) => {
        const pl = this.placement;
        if (!pl) return;
        if (flip) pl.flipped = !pl.flipped;
        else pl.rotation = normalizeRotation(pl.rotation + 90);
        this.updatePlacementPreview(pl.x, pl.y);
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
        if (this.fishing.phase === 'idle' || this.fishing.sessionId !== null) {
          if (!this.latestSnapshot?.isDemoMode && sessionId !== this.fishing.sessionId) {
            engineEvents.emit('fishing:cancelRequest', { sessionId });
          }
          return;
        }
        this.fishing.sessionId = sessionId;
        this.fishing.awaitingServerSession = false;
        this.fishing.serverBiteDelayMs = Math.max(1200, Math.min(8000, biteDelayMs));
        if (this.fishing.phase === 'waiting' && this.fishing.waitTimerMs > 10000) {
          this.fishing.waitTimerMs = this.fishing.serverBiteDelayMs;
        }
      }),
      uiEvents.on('fishing:sessionFailed', ({ message }) => {
        if (this.fishing.phase !== 'idle') this.cancelFishing(false);
        if (message) engineEvents.emit('toast', { kind: 'error', text: message });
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
          const pt = this.navGrid.getRandomWalkablePoint(300, 1200, 480, 1260);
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
        else this.cameras.main.pan(1200, 860, 320, 'Sine.easeOut', true);
      }),
      uiEvents.on('settings:perf', ({ lowPerfMode, tier }) => {
        const nextTier: PerformanceTier = tier ?? (lowPerfMode ? 'low' : 'high');
        this.perfTier = nextTier;
        this.lowPerfMode = nextTier === 'low';
        this.windSystem.setTier(nextTier);
        this.myAvatar?.setLowPerfMode(this.lowPerfMode);
        this.partnerAvatar?.setLowPerfMode(this.lowPerfMode);
        if (this.lowPerfMode) {
          for (const cs of this.cloudShadows) cs.sprite.setVisible(false);
        }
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
        if (!this.partnerAvatar) return;
        if (p) {
          this.partnerAvatar.setProfile(p.displayName || 'Người yêu', p.avatarKey);
          const myAv = this.myAvatar;
          const overlapsDefault =
            !p.isMoving &&
            p.sittingAt !== 'picnic_table' &&
            myAv &&
            Math.hypot(myAv.x - p.x, myAv.y - p.y) < 42;
          const displayX = overlapsDefault ? p.x + 66 : p.x;
          const displayY = p.y;
          if (!this.partnerAvatar.visible) {
            this.partnerAvatar.resetRemoteSequence();
            this.partnerAvatar.setVisible(true).walkTo(displayX, displayY, { instant: true });
            if (p.sittingAt === 'picnic_table') {
              this.partnerAvatar.setSeated(true, true, p.facing ?? 'left');
            }
          } else if (this.partnerAvatar.acceptRemotePacket(p.seq, p.updatedAt)) {
            if (p.sittingAt === 'picnic_table' && this.teaDate.phase === 'active') {
              return;
            }
            this.partnerAvatar.walkTo(displayX, displayY, { fromNetwork: true });
            if (p.sittingAt === 'picnic_table') {
              this.partnerAvatar.setSeated(true, true, p.facing ?? 'left');
            }
          }
        } else if (!this.latestSnapshot?.isDemoMode) {
          this.partnerAvatar.setVisible(false);
          this.partnerAvatar.resetRemoteSequence();
          if (this.teaDate.phase !== 'idle') {
            this.resetTeaDateState();
            engineEvents.emit('toast', {
              kind: 'info',
              replaceKey: 'tea_date',
              text: '☕ Người yêu vừa rời sân vườn, buổi trà tạm khép lại nhé.',
            });
          }
        }
      }),
      uiEvents.on('couple:sendEmote', ({ emote }) => {
        this.triggerLocalEmote(emote);
      }),
      uiEvents.on('remote:coupleEmote', (evt) => {
        if (evt.scene !== 'yard' || !this.partnerAvatar) return;
        this.partnerAvatar.setVisible(true);
        if (Math.hypot(this.partnerAvatar.x - evt.x, this.partnerAvatar.y - evt.y) > 40) {
          this.partnerAvatar.walkTo(evt.x, evt.y);
        }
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

  private applySnapshot(snap: WorldSnapshotForEngine): void {
    if (!this.scene || this.isShuttingDown || this.isTransitioning) return;
    this.lowPerfMode = snap.lowPerfMode;
    soundEngine.setEnabled(snap.soundEnabled);
    this.myAvatar?.setProfile(snap.displayName || 'Bạn', snap.avatarKey);
    if (this.partnerAvatar) {
      this.partnerAvatar.setProfile(snap.partnerName || 'Người yêu', snap.partnerAvatarKey);
      if (snap.isDemoMode) this.partnerAvatar.setVisible(true);
    }

    // 1. Sync movable world buildings (4 pens, 4 factories, free decor) FIRST so pens exist before animals
    if (snap.worldBuildings) {
      this.syncWorldBuildings(snap.worldBuildings);
    }

    // 2. Strictly render ONLY pets belonging to 'yard' (zero duplicate ghost pets across scenes!)
    const defaultPositions: ReadonlyArray<[number, number]> = [
      [660, 545],
      [760, 575],
      [560, 590],
      [845, 565],
    ];
    const yardPets = snap.pets.filter((p) => (p.world_scene ?? 'yard') === 'yard');
    const aliveIds = new Set(yardPets.map((p) => p.id));
    for (const [id, ent] of this.pets) {
      if (!aliveIds.has(id)) {
        ent.destroy();
        this.pets.delete(id);
      }
    }

    yardPets.forEach((p, idx) => {
      const displayStats = computeDisplayPetStats(p);
      const existing = this.pets.get(p.id);
      if (existing) {
        existing.syncStats({
          name: p.name,
          colorVariant: p.color_variant,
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
          colorVariant: p.color_variant,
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
        if (!displayStats.isSleeping && spawn.action !== 'idle') {
          entity.playAnim(spawn.action, true);
        }
        entity.setWorldObjects(YARD_OBJECTS);
        this.pets.set(p.id, entity);
      }
    });

    // Preserve explicit Chibi mode (selectedPetId === null); only clear if the selected pet no longer exists in scene
    if (this.selectedPetId !== null && !this.pets.has(this.selectedPetId)) {
      this.selectPet(null);
    }

    // 3. Sync crop plots
    for (const plot of snap.farmPlots) {
      this.renderPlotState(plot);
    }

    // 4. Sync farm animals inside their SEPARATE species pens
    this.syncFarmAnimals(snap.farmAnimals);
    this.syncFactoryBadges();
    this.syncPenBadges();

    // 5. Order board badge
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
    if (!this.scene || this.isShuttingDown) return;
    const vis = this.plotVisuals.get(plot.plot_index);
    if (!vis || !vis.soil.active || !vis.soil.scene) return;
    vis.plotId = plot.id;

    if (!plot.is_unlocked) {
      this.cropPlotStates.set(plot.plot_index, 'empty');
      vis.crop.setAngle(0);
      vis.soil.setTexture(this.textures.exists('tg_plot_locked') ? 'tg_plot_locked' : 'plot_locked');
      vis.crop.setVisible(false);
      vis.badge.setText('Mở khóa');
      vis.badge.setStyle({ backgroundColor: 'rgba(130, 120, 110, 0.85)' });
      vis.badge.setVisible(true);
      return;
    }

    vis.soil.setTexture(
      plot.watered_at
        ? this.textures.exists('tg_plot_wet')
          ? 'tg_plot_wet'
          : 'plot_wet'
        : this.textures.exists('tg_plot_dry')
          ? 'tg_plot_dry'
          : 'plot_dry'
    );

    if (!plot.crop_id) {
      this.cropPlotStates.set(plot.plot_index, 'empty');
      vis.crop.setAngle(0);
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
      const candidate = CROP_TEX_MAP[plot.crop_id] ?? 'crop_strawberry';
      const texKey = this.textures.exists(candidate) ? candidate : 'crop_strawberry';
      vis.crop.setTexture(texKey).setScale(0.95);
      this.cropPlotStates.set(plot.plot_index, 'mature');
      vis.badge.setText('Thu hoạch!');
      vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.94)' });
      vis.badge.setVisible(true);
    } else if (progress < 0.42) {
      vis.crop.setTexture('crop_sprout').setScale(0.88);
      this.cropPlotStates.set(plot.plot_index, 'sprout');
      vis.badge.setText(formatCountdown(rem));
      vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
      vis.badge.setVisible(true);
    } else {
      vis.crop.setTexture('crop_growing').setScale(0.94);
      this.cropPlotStates.set(plot.plot_index, 'growing');
      vis.badge.setText(formatCountdown(rem));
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

    for (let i = 0; i < animals.length; i++) {
      const a = animals[i]!;
      const pen = getPenForSpecies(a.species);
      const rem = a.product_ready_at ? getRemainingSeconds(a.product_ready_at) : 999;
      const existing = this.animalVisuals.get(a.id);
      if (existing) {
        if (rem === 0) {
          // Ground drop below already sparkles — hide duplicate wide text pill to avoid covering animal faces!
          existing.badge.setVisible(false);
        } else if (!a.product_ready_at) {
          existing.badge.setText('🥣');
          existing.badge.setStyle({ backgroundColor: 'rgba(232, 162, 58, 0.92)', padding: { x: 4, y: 2 } });
          existing.badge.setVisible(true);
        } else {
          // Happily producing — keep view clean & cozy (pen summary badge tracks counts!)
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
      const pt = this.randomPointInPen(pen.id);

      const scaleMap: Record<FarmAnimal['species'], number> = {
        chicken: 0.78,
        duck: 0.82,
        cow: 0.76,
        pig: 0.82,
        sheep: 0.78,
        goat: 0.8,
      };
      const shadow = createDirectionalShadow(this, pt.x, pt.y + 2, 22, 7.5, pt.y - 2, 0.24, 'oval');
      const sprite = this.add.image(pt.x, pt.y, texKey).setOrigin(0.5, 0.92).setScale(scaleMap[a.species] ?? 0.8);
      sprite.setDepth(pt.y);
      sprite.setInteractive({ useHandCursor: true });
      sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
        if (this.placement || this.buildEditMode || this.activeTool !== 'select') return;
        sprite.setTint(0xfff4df);
      });
      sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
        sprite.clearTint();
      });

      const badgeOffset = this.getAnimalBadgeOffset(a.species);
      const badge = this.add
        .text(pt.x, pt.y - badgeOffset, '🥣', {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '12px',
          backgroundColor: 'rgba(232, 162, 58, 0.92)',
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(pt.y + 20)
        .setVisible(!a.product_ready_at);

      sprite.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          if (this.placement || this.buildEditMode || this.activeTool !== 'select') return;
          event.stopPropagation();
          soundEngine.unlock();
          this.pulseSprite(sprite);
          const fresh = this.latestSnapshot?.farmAnimals.find((x) => x.id === a.id) ?? a;
          const nowRem = fresh.product_ready_at ? getRemainingSeconds(fresh.product_ready_at) : 999;
          const action = nowRem === 0 ? 'collect' : 'feed';
          if (action === 'collect') {
            const snap = this.latestSnapshot;
            if (snap) {
              const storage = computeStorageSummary(
                snap.inventories,
                snap.items,
                snap.siloLevel ?? 1,
                snap.barnLevel ?? 1
              );
              if (storage.barnUsed + 1 > storage.barnCapacity) {
                engineEvents.emit('toast', {
                  kind: 'error',
                  text: `Kho Nông Trại đã đầy (${storage.barnUsed}/${storage.barnCapacity})! Sản phẩm vẫn nằm ở chuồng — hãy bán bớt hoặc nâng cấp kho.`,
                });
                return;
              }
            }
            soundEngine.playHarvest();
            this.spawnFlyingItemToCrate(
              sprite.x,
              sprite.y,
              PRODUCT_TEX_MAP[fresh.product_item_id] ?? 'drop_egg',
              '+1',
              'barn_storage'
            );
          }
          const aPen = getPenForSpecies(fresh.species);
          if (action === 'feed') {
            const feedHave = this.latestSnapshot?.inventories[aPen.feedItemId] ?? 0;
            if (feedHave < 1) {
              engineEvents.emit('toast', {
                kind: 'error',
                text: `Đã hết ${aPen.feedLabelVi}! Hãy chế biến thêm tại Máy Xay Cám.`,
              });
              return;
            }
            soundEngine.playEat();
          }
          engineEvents.emit('animal:interactRequest', {
            animalId: fresh.id,
            action,
            feedItemId: action === 'feed' ? aPen.feedItemId : undefined,
          });
        }
      );

      this.animalVisuals.set(a.id, {
        id: a.id,
        species: a.species,
        penId: pen.id,
        sprite,
        shadow,
        badge,
        groundX: pt.x,
        groundY: pt.y,
        targetX: pt.x,
        targetY: pt.y,
        waitMs: 1500 + Math.random() * 2500,
      });
    }

    this.syncGroundDrops(animals);
  }

  /**
   * Computes a deterministic, non-overlapping ground position inside a pen
   * from `animal.id` + `product_ready_at` so BOTH partners see the exact same
   * eggs/milk/wool/pork and reload never moves or duplicates them.
   */
  private getStableDropPosition(
    animal: FarmAnimal,
    penId: PenId,
    usedSpots: Array<{ x: number; y: number }>
  ): { x: number; y: number } {
    const b = this.getPenBounds(penId);
    const seedStr = `${animal.id}:${animal.product_ready_at ?? ''}`;
    let hash = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      hash ^= seedStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const minX = b.x + 76;
    const maxX = b.x + b.w - 30;
    const minY = b.y + Math.round(b.h * 0.68);
    const maxY = b.y + b.h - 18;
    const spanX = Math.max(30, maxX - minX);
    const spanY = Math.max(24, maxY - minY);

    for (let attempt = 0; attempt < 16; attempt++) {
      const h1 = Math.abs(Math.imul(hash + attempt * 2654435761, 1597334677)) >>> 0;
      const h2 = Math.abs(Math.imul(hash ^ (attempt * 2246822519), 3266489917)) >>> 0;
      const x = Math.round(minX + ((h1 % 1000) / 1000) * spanX);
      const y = Math.round(minY + ((h2 % 1000) / 1000) * spanY);
      const overlaps = usedSpots.some((u) => Math.hypot(u.x - x, u.y - y) < 34);
      if (!overlaps) return { x, y };
    }
    // Clean grid fallback when pen is packed
    const idx = usedSpots.length;
    return {
      x: minX + (idx % 4) * 38,
      y: minY + Math.floor(idx / 4) * 28,
    };
  }

  private syncGroundDrops(animals: FarmAnimal[]): void {
    const activeReadyKeys = new Map<string, string>();
    const penSpots = new Map<PenId, Array<{ x: number; y: number }>>();

    for (const a of animals) {
      if (a.product_ready_at && getRemainingSeconds(a.product_ready_at) === 0) {
        activeReadyKeys.set(a.id, `${a.id}:${a.product_ready_at}`);
      }
    }

    // Remove drops that were collected or no longer ready
    for (const [id, vis] of this.dropVisuals) {
      if (activeReadyKeys.get(id) !== vis.readyKey) {
        vis.sprite.destroy();
        vis.shadow.destroy();
        vis.badge.destroy();
        this.dropVisuals.delete(id);
      } else {
        const list = penSpots.get(vis.penId) ?? [];
        list.push({ x: vis.x, y: vis.y });
        penSpots.set(vis.penId, list);
      }
    }

    // Spawn new stable drops for ready products
    for (const a of animals) {
      const readyKey = activeReadyKeys.get(a.id);
      if (!readyKey || this.dropVisuals.has(a.id)) continue;

      const pen = getPenForSpecies(a.species);
      const used = penSpots.get(pen.id) ?? [];
      const pt = this.getStableDropPosition(a, pen.id, used);
      used.push(pt);
      penSpots.set(pen.id, used);

      const texKey = PRODUCT_TEX_MAP[a.product_item_id] ?? 'drop_egg';
      const safeTex = this.textures.exists(texKey) ? texKey : 'prop_crate';

      const shadow = createDirectionalShadow(this, pt.x, pt.y + 4, 15, 5.5, pt.y - 3, 0.25, 'drop');
      const sprite = this.add
        .image(pt.x, pt.y, safeTex)
        .setOrigin(0.5, 0.85)
        .setScale(0.95)
        .setDepth(pt.y + 4);
      sprite.setInteractive({ useHandCursor: true });

      const badge = this.add
        .text(pt.x, pt.y - 30, pen.collectToolEmoji, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '12px',
          backgroundColor: 'rgba(255, 250, 240, 0.92)',
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(pt.y + 18);

      // Gentle alive bobbing sparkle
      this.tweens.add({
        targets: [sprite, badge],
        y: '-=4',
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      sprite.on(
        Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
        (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          if (this.isPointerOverHud(pointer) || pointer.getDistance() > 14) return;
          if (this.placement || this.buildEditMode || this.activeTool !== 'select') return;
          event.stopPropagation();
          soundEngine.unlock();
          const fresh = this.latestSnapshot?.farmAnimals.find((x) => x.id === a.id);
          if (!fresh || !fresh.product_ready_at || getRemainingSeconds(fresh.product_ready_at) > 0) return;

          const snap = this.latestSnapshot;
          if (snap) {
            const storage = computeStorageSummary(
              snap.inventories,
              snap.items,
              snap.siloLevel ?? 1,
              snap.barnLevel ?? 1
            );
            if (storage.barnUsed + 1 > storage.barnCapacity) {
              engineEvents.emit('toast', {
                kind: 'error',
                text: `Kho Nông Trại đã đầy (${storage.barnUsed}/${storage.barnCapacity})! Sản phẩm vẫn nằm ở chuồng — hãy bán bớt hoặc nâng cấp kho.`,
              });
              return;
            }
          }

          soundEngine.playHarvest();
          this.pulseSprite(sprite);
          this.spawnSparkleAt(pt.x, pt.y - 12);
          this.spawnFlyingItemToCrate(pt.x, pt.y, safeTex, '+1', 'barn_storage');
          engineEvents.emit('animal:interactRequest', {
            animalId: fresh.id,
            action: 'collect',
          });
        }
      );

      this.dropVisuals.set(a.id, {
        animalId: a.id,
        penId: pen.id,
        productItemId: a.product_item_id,
        readyKey,
        x: pt.x,
        y: pt.y,
        sprite,
        shadow,
        badge,
      });
    }
  }

  // ============================================================
  // LUSH BATHING ANIMATION SEQUENCE (Tub + Sponge + Duck + Bubbles)
  // ============================================================
  private runBathSequence(pet: PetEntity): void {
    if (this.isBathingActive) return;
    const bathUses = this.latestSnapshot?.couple?.bath_sponge_uses ?? 5;
    if (bathUses <= 0) {
      pet.playAnim(pet.isSleeping ? 'sleep' : 'idle', true);
      engineEvents.emit('toast', {
        kind: 'error',
        text: 'Đã hết lượt bông tắm! Hãy mua thêm Bông Tắm tại Cửa Hàng.',
      });
      engineEvents.emit('farmShop:open', { tab: 'care' });
      return;
    }
    this.isBathingActive = true;
    engineEvents.emit('bath:started', { petId: pet.petId });

    const tub = this.objectSprites.get('pet_bath');
    const tubX = tub?.x ?? pet.x;
    const tubY = tub?.y ?? pet.y;
    const origX = pet.x;
    const origY = pet.y;

    this.cameras.main.pan(tubX, tubY - 24, 340, 'Sine.easeOut', true);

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

        const bubbleEvent = this.time.addEvent({
          delay: 300,
          repeat: 8,
          callback: () => {
            pet.emitBurst('bubble', 2);
            soundEngine.playBubble();
            if (Math.random() > 0.5) soundEngine.playScrub();
          },
        });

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
            y: origY,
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
  // FISHING MINI-GAME & ANIMATION
  // ============================================================
  private startFishingCommand(): void {
    const pet = this.getActivePet();
    if (!pet) return;
    if (this.fishing.phase !== 'idle') return;
    if (this.isBathingActive) {
      engineEvents.emit('toast', { kind: 'info', text: 'Chờ bé tắm xong đã nhé!' });
      return;
    }
    const rodUses = this.latestSnapshot?.couple?.fishing_rod_uses ?? 5;
    if (rodUses <= 0) {
      engineEvents.emit('toast', {
        kind: 'error',
        text: 'Cần câu đã hết lượt! Hãy mua Cần Câu Gỗ mới tại Cửa Hàng Nông Trại.',
      });
      engineEvents.emit('farmShop:open', { tab: 'fish' });
      return;
    }
    this.cleanupFishingVisuals();
    this.fishing.phase = 'walking';
    this.fishing.petId = pet.petId;
    this.fishing.sessionId = null;
    this.fishing.serverBiteDelayMs = null;
    // Defer server fishing session (and rod charge consumption!) until pet reaches the dock and actually casts.
    this.fishing.awaitingServerSession = false;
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
    if (!this.latestSnapshot?.isDemoMode && this.fishing.sessionId === null && !this.fishing.awaitingServerSession) {
      this.fishing.awaitingServerSession = true;
      engineEvents.emit('fishing:sessionStartRequest', undefined);
    }
    engineEvents.emit('fishing:state', { phase: 'casting' });
    this.cameras.main.pan(FISHING_DOCK.x - 110, FISHING_DOCK.y - 10, 360, 'Sine.easeOut', true);

    this.fishing.rodGraphics = this.add.graphics().setDepth(FISHING_DOCK.petStandY + 25);
    const startX = FISHING_DOCK.petStandX - 24;
    const startY = FISHING_DOCK.petStandY - 52;
    this.fishing.bobber = this.add.image(startX, startY, 'prop_bobber').setScale(0.95).setDepth(FISHING_DOCK.bobberY + 10);

    soundEngine.playFishCast();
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

  private selectPet(petId: string | null): void {
    this.selectedPetId = petId;
    for (const [id, entity] of this.pets) {
      entity.setSelectedHighlight(Boolean(petId && id === petId));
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
    const padX = Math.min(126, Math.max(88, this.scale.width * 0.25));
    const minY = Math.min(180, Math.max(96, this.scale.height * 0.34));
    const maxY = Math.max(minY, this.scale.height - Math.min(130, Math.max(52, this.scale.height * 0.22)));

    engineEvents.emit('wheel:open', {
      kind: 'pet',
      targetId: pet.petId,
      title: pet.petName,
      subtitle: `No ${pet.hunger}% • Vui ${pet.happiness}% • Sạch ${pet.hygiene}% • NL ${pet.energy}%`,
      screenX: Phaser.Math.Clamp(screenX, padX, Math.max(padX, this.scale.width - padX)),
      screenY: Phaser.Math.Clamp(screenY, minY, maxY),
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
    const padX = Math.min(126, Math.max(88, this.scale.width * 0.25));
    const minY = Math.min(180, Math.max(96, this.scale.height * 0.34));
    const maxY = Math.max(minY, this.scale.height - Math.min(130, Math.max(52, this.scale.height * 0.22)));
    engineEvents.emit('wheel:open', {
      kind: 'object',
      targetId: def.id,
      title: def.label,
      screenX: Phaser.Math.Clamp(screenX, padX, Math.max(padX, this.scale.width - padX)),
      screenY: Phaser.Math.Clamp(screenY, minY, maxY),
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
    else if (actionId === 'invite_tea_date') this.startTeaDateInvite();
    else if (actionId === 'open_orders') engineEvents.emit('orders:open', undefined);
    else if (actionId === 'open_seeds') engineEvents.emit('farmShop:open', { tab: 'seeds' });
    else if (actionId === 'open_sell') engineEvents.emit('farmShop:open', { tab: 'sell' });
    else if (actionId === 'open_animals') engineEvents.emit('farmShop:open', { tab: 'animals' });
    else if (actionId === 'open_shop') engineEvents.emit('farmShop:open', { tab: 'seeds' });
    else if (actionId === 'open_decor_shop') engineEvents.emit('farmShop:open', { tab: 'decor' });
    else if (actionId === 'open_farm_station') engineEvents.emit('station:open', { kind: 'farm' });
    else if (actionId === 'open_storage') engineEvents.emit('storage:open', undefined);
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
      scene: 'yard',
      facing: pet.getFacing(),
    });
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
      const sig = `${pet.petId}|yard|${Math.round(px / 12)}|${Math.round(py / 12)}|${facing}|${action}`;
      if (!force && sig === this.lastCheckpointSigs.get(pet.petId)) continue;
      this.lastCheckpointSigs.set(pet.petId, sig);
      engineEvents.emit('pet:positionCheckpoint', {
        petId: pet.petId,
        scene: 'yard',
        x: px,
        y: py,
        facing,
        action,
      });
      const idx = nextPets.findIndex((x) => x.id === pet.petId);
      if (idx >= 0) {
        nextPets[idx] = {
          ...nextPets[idx]!,
          world_scene: 'yard',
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
      const snap = this.latestSnapshot;
      if (snap) {
        const storage = computeStorageSummary(
          snap.inventories,
          snap.items,
          snap.siloLevel ?? 1,
          snap.barnLevel ?? 1
        );
        if (storage.siloUsed + 3 > storage.siloCapacity) {
          engineEvents.emit('toast', {
            kind: 'error',
            text: `Kho Silo đã đầy (${storage.siloUsed}/${storage.siloCapacity})! Hãy bán bớt nông sản hoặc nâng cấp kho.`,
          });
          return;
        }
      }
      soundEngine.playHarvest();
      const texKey = CROP_TEX_MAP[plot.crop_id] ?? 'crop_strawberry';
      const cropDefH = this.latestSnapshot?.crops?.find((c) => c.id === plot.crop_id);
      this.spawnSparkleAt(FARM_PLOT_COORDS[plotIndex]!.x, FARM_PLOT_COORDS[plotIndex]!.y - 18);
      this.myAvatar?.playActionAnim('harvest');
      this.spawnFlyingItemToCrate(
        FARM_PLOT_COORDS[plotIndex]!.x,
        FARM_PLOT_COORDS[plotIndex]!.y,
        texKey,
        `+${cropDefH?.yield_min ?? 2}`
      );
      engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'harvest', plotIndex });
      return;
    }
    if (!plot.watered_at) {
      soundEngine.playWater();
      this.spawnWaterAt(FARM_PLOT_COORDS[plotIndex]!.x, FARM_PLOT_COORDS[plotIndex]!.y - 12);
      this.myAvatar?.playActionAnim('water');
      engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'water', plotIndex });
      return;
    }
    if (plot.fertilized_at) {
      engineEvents.emit('toast', { kind: 'info', text: `Cây đang lớn — còn ${formatCountdown(rem)} nữa sẽ chín!` });
      return;
    }
    if ((this.latestSnapshot?.inventories.fertilizer_organic ?? 0) < 1) {
      engineEvents.emit('toast', { kind: 'info', text: `Cây đang lớn (${formatCountdown(rem)}). Mua thêm Phân Bón Hữu Cơ để thúc chín nhanh!` });
      return;
    }
    engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'fertilize', plotIndex });
  }

  private enterHouse(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.cancelFishing();
    this.cancelPlacement();
    this.truckRouteTween?.stop();
    this.truckRouteTween = null;
    this.truckWaitTimer?.remove(false);
    this.truckWaitTimer = null;
    this.truckBusy = false;
    engineEvents.emit('wheel:close', undefined);

    // Move active pet (or all pets currently in yard) safely into 'house' BEFORE transition!
    let updatedSnap = this.latestSnapshot;
    const enteringPet = this.getActivePet();
    const enteringPetId = enteringPet?.petId;

    if (updatedSnap && enteringPetId) {
      const nextPets = updatedSnap.pets.map((p) => {
        if (p.id !== enteringPetId) {
          // Persist yard positions of pets remaining outside
          const yPet = this.pets.get(p.id);
          if (yPet) {
            engineEvents.emit('pet:positionCheckpoint', {
              petId: p.id,
              scene: 'yard',
              x: Math.round(yPet.x),
              y: Math.round(yPet.y),
              facing: yPet.getFacing(),
              action: yPet.getAnimState(),
            });
            return {
              ...p,
              world_scene: 'yard' as const,
              world_x: Math.round(yPet.x),
              world_y: Math.round(yPet.y),
              facing: yPet.getFacing(),
              current_action: yPet.getAnimState(),
            };
          }
          return p;
        }
        // Keep exact saved house coordinates if pet was already saved in house; else spawn at doorway!
        const hx = p.world_scene === 'house' && typeof p.world_x === 'number' ? p.world_x : 520;
        const hy = p.world_scene === 'house' && typeof p.world_y === 'number' ? p.world_y : 590;
        const facing = enteringPet.getFacing();
        const action = enteringPet.getAnimState();
        engineEvents.emit('pet:positionCheckpoint', {
          petId: p.id,
          scene: 'house',
          x: hx,
          y: hy,
          facing,
          action,
        });
        return {
          ...p,
          world_scene: 'house' as const,
          world_x: hx,
          world_y: hy,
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
      this.scene.start('HouseScene', { snapshot: updatedSnap, enteringPetId });
    });
  }

  private spawnSakuraBurst(x: number, y: number, count: number): void {
    if (!this.textures.exists('fx_petal')) return;
    const budget = this.windSystem.getParticleBudget();
    const wind = this.windSystem.getSample();
    const allowed = Math.max(0, Math.min(count, budget - this.activeAmbientParticles));
    for (let i = 0; i < allowed; i++) {
      this.activeAmbientParticles++;
      const p = this.add.image(x + (Math.random() - 0.5) * 90, y + (Math.random() - 0.5) * 30, 'fx_petal');
      p.setDepth(y + 180).setScale(0.75 + Math.random() * 0.45);
      this.tweens.add({
        targets: p,
        x: p.x + wind.driftSpeedX * 2.2 + Math.random() * 34,
        y: p.y + 115 + Math.random() * 68,
        angle: 180 + Math.random() * 180,
        alpha: 0,
        duration: 1850 + Math.random() * 900,
        ease: 'Sine.easeIn',
        onComplete: () => {
          this.activeAmbientParticles = Math.max(0, this.activeAmbientParticles - 1);
          p.destroy();
        },
      });
    }
  }

  private spawnPlantPuff(x: number, y: number): void {
    const tex = this.textures.exists('tg_dust_puff') ? 'tg_dust_puff' : null;
    for (let i = 0; i < 4; i++) {
      const ox = (Math.random() - 0.5) * 36;
      const puff = tex
        ? this.add.image(x + ox, y, tex).setDisplaySize(14, 10).setAlpha(0.72).setDepth(y + 90)
        : this.add.circle(x + ox, y, 5, 0xc9a374, 0.7).setDepth(y + 90);
      this.tweens.add({
        targets: puff,
        x: x + ox * 1.45,
        y: y - 16 - Math.random() * 10,
        scaleX: puff.scaleX * 1.5,
        scaleY: puff.scaleY * 1.4,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  private spawnSparkleAt(x: number, y: number): void {
    const count = this.perfTier === 'low' ? 3 : 6;
    for (let i = 0; i < count; i++) {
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
    const hasDrop = this.textures.exists('tg_water_drop');
    const count = this.perfTier === 'low' ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.8 + (i / Math.max(1, count - 1)) * Math.PI * 0.6;
      const p = this.add
        .image(x + (Math.random() - 0.5) * 14, y - 18, hasDrop ? 'tg_water_drop' : 'fx_bubble')
        .setDepth(y + 100)
        .setScale(hasDrop ? 0.62 : 0.8);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(ang) * 34,
        y: y + 6 + Math.sin(ang) * 20,
        alpha: 0,
        duration: 540,
        delay: i * 38,
        ease: 'Quad.easeIn',
        onComplete: () => p.destroy(),
      });
    }
    // Crisp soft damp water ring pulsing on the soil surface
    const ring = this.add
      .ellipse(x, y + 6, 18, 8, 0x92daf6, 0.35)
      .setStrokeStyle(2, 0xe8f9ff, 0.72)
      .setDepth(y + 5);
    this.tweens.add({
      targets: ring,
      scaleX: 3.1,
      scaleY: 2.5,
      alpha: 0,
      duration: 520,
      ease: 'Sine.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private spawnChimneySmoke(x: number, y: number): void {
    if (this.activeAmbientParticles >= this.windSystem.getParticleBudget()) return;
    this.activeAmbientParticles++;
    const wind = this.windSystem.getSample();
    const puff = this.textures.exists('tg_smoke_puff')
      ? this.add.image(x, y, 'tg_smoke_puff').setDisplaySize(22, 22).setAlpha(0.68).setDepth(y + 20)
      : this.add.circle(x, y, 7 + Math.random() * 4, 0xfffaf5, 0.72).setDepth(y + 20);
    this.tweens.add({
      targets: puff,
      x: x + 16 + wind.driftSpeedX * 0.75 + Math.random() * 12,
      y: y - 52,
      scaleX: puff.scaleX * 2.15,
      scaleY: puff.scaleY * 1.95,
      alpha: 0,
      duration: 1650,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.activeAmbientParticles = Math.max(0, this.activeAmbientParticles - 1);
        puff.destroy();
      },
    });
  }

  private pulseSprite(obj: Phaser.GameObjects.Image): void {
    // Cache baseline scale while idle so spam-clicking never compounds squash/stretch distortion.
    if (!obj.getData('__isPulsing')) {
      obj.setData('__baseScaleX', obj.scaleX);
      obj.setData('__baseScaleY', obj.scaleY);
    }
    const baseX = (obj.getData('__baseScaleX') as number) ?? obj.scaleX;
    const baseY = (obj.getData('__baseScaleY') as number) ?? obj.scaleY;
    obj.setData('__isPulsing', true);
    this.tweens.killTweensOf(obj);
    obj.setScale(baseX, baseY);
    this.tweens.add({
      targets: obj,
      scaleX: baseX * 1.07,
      scaleY: baseY * 0.94,
      duration: 100,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        obj.setData('__isPulsing', false);
        if (obj.active) obj.setScale(baseX, baseY);
      },
    });
  }

  private updateResponsiveZoomBounds(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.minZoom = Math.max(w / YARD_WIDTH, h / YARD_HEIGHT, 0.42);
    this.maxZoom = 1.9;
  }

  private getAnimalBadgeOffset(species: FarmAnimal['species']): number {
    switch (species) {
      case 'cow':
        return 76;
      case 'goat':
        return 68;
      case 'sheep':
        return 64;
      case 'pig':
        return 62;
      default:
        return 56;
    }
  }

  private getIdealZoom(): number {
    const w = this.scale.width;
    const h = this.scale.height;
    const isPortrait = h > w;
    if (isPortrait) {
      return Phaser.Math.Clamp(0.49, this.minZoom, this.maxZoom);
    }
    // Frame cottage, heart courtyard, pens & all 4 factories comfortably on desktop 1280x800+
    const targetDesktopZoom = w < 1360 ? 0.52 : 0.58;
    return Phaser.Math.Clamp(targetDesktopZoom, this.minZoom, this.maxZoom);
  }

  private onResize(): void {
    if (this.isShuttingDown || !this.cameras?.main || !this.scale) return;
    const w = this.scale.width;
    const h = this.scale.height;
    if (w <= 0 || h <= 0) return;

    const prevW = this.lastViewportSize.width || w;
    const prevH = this.lastViewportSize.height || h;
    const sizeChanged = Math.abs(w - prevW) > 1 || Math.abs(h - prevH) > 1;
    const majorResize = Math.abs(w - prevW) > 32 || Math.abs(h - prevH) > 32;

    // Reset active pinch delta so resize never causes a sudden zoom spike
    this.touchTracker.clear();
    if (majorResize) {
      engineEvents.emit('wheel:close', undefined);
    }

    const cam = this.cameras.main;
    this.updateResponsiveZoomBounds();
    const clampedZoom = Phaser.Math.Clamp(cam.zoom, this.minZoom, this.maxZoom);
    if (Math.abs(clampedZoom - cam.zoom) > 0.001) {
      cam.setZoom(clampedZoom);
    }
    cam.setBounds(0, 0, YARD_WIDTH, YARD_HEIGHT);

    // Keep the previously viewed world center anchored across orientation/size changes
    if (sizeChanged) {
      const targetX = this.lastCamMid.x || this.getActivePet()?.x || (h > w ? 860 : 1200);
      const targetY = this.lastCamMid.y || this.getActivePet()?.y || (h > w ? 780 : 860);
      cam.centerOn(targetX, targetY);
      this.lastCamMid = { x: cam.midPoint.x, y: cam.midPoint.y };
    }
    this.lastViewportSize = { width: w, height: h };
  }

  override update(time: number, rawDelta: number): void {
    const delta = Math.min(Math.max(0, rawDelta), 100);
    const activeCam = this.cameras.main;
    if (activeCam && activeCam.width > 0 && activeCam.height > 0) {
      this.lastCamMid = { x: activeCam.midPoint.x, y: activeCam.midPoint.y };
    }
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

    // 0. Centralized WindSystem & camera worldView for offscreen animation culling
    this.windSystem.update(delta);
    const camView = activeCam?.worldView;

    // Collect foreground actor ground positions ONCE per frame for peek-occlusion checks
    const occluderActors: Array<{ x: number; y: number }> = [];
    if (this.myAvatar?.visible) occluderActors.push({ x: this.myAvatar.x, y: this.myAvatar.y });
    if (this.partnerAvatar?.visible) occluderActors.push({ x: this.partnerAvatar.x, y: this.partnerAvatar.y });
    for (const pet of this.pets.values()) {
      pet.update(time, delta);
      occluderActors.push({ x: pet.x, y: pet.y });
    }

    // Smooth WindSystem canopy sway (trunks stay firmly planted!) + peek-through occlusion
    for (let i = 0; i < this.treeCanopies.length; i++) {
      const tc = this.treeCanopies[i]!;
      if (camView && !isInCameraView(camView, tc.x, tc.y, 260)) continue;
      if (this.windSystem.shouldAnimateAmbient()) {
        const sway = this.windSystem.getSwayAngle(tc.x, tc.y, tc.sensitivity, tc.phase);
        const pulse = this.windSystem.getCanopyScalePulse(tc.x, tc.y, 0.012);
        const baseScale = tc.trunk.scaleX;
        tc.canopy.setAngle(sway).setScale(baseScale * pulse, baseScale);
      } else {
        tc.canopy.setAngle(0).setScale(tc.trunk.scaleX);
      }
      const targetA = computePeekOcclusionAlpha(occluderActors, tc.x, tc.y, tc.halfW, tc.height, 0.56);
      const nextA = tc.canopy.alpha + (targetA - tc.canopy.alpha) * 0.16;
      if (Math.abs(nextA - tc.canopy.alpha) > 0.005) tc.canopy.setAlpha(nextA);
    }

    // Gentle synchronized flower/bush meadow breeze wave (culled offscreen)
    if (this.windSystem.shouldAnimateAmbient()) {
      for (let i = 0; i < this.floraSwayers.length; i++) {
        const fl = this.floraSwayers[i]!;
        if (camView && !isInCameraView(camView, fl.x, fl.y, 120)) continue;
        fl.sprite.setAngle(this.windSystem.getSwayAngle(fl.x, fl.y, fl.sensitivity, fl.phase));
      }
      // Subtle synchronized crop breeze sway (differentiated by sprout / growing / mature!)
      for (const [plotIdx, stage] of this.cropPlotStates) {
        if (stage === 'empty') continue;
        const vis = this.plotVisuals.get(plotIdx);
        if (!vis || !vis.crop.visible) continue;
        if (camView && !isInCameraView(camView, vis.x, vis.y, 100)) continue;
        const sens =
          stage === 'mature'
            ? WIND_SENSITIVITY.CROP_MATURE
            : stage === 'growing'
              ? WIND_SENSITIVITY.CROP_GROWING
              : WIND_SENSITIVITY.CROP_SPROUT;
        vis.crop.setAngle(this.windSystem.getSwayAngle(vis.x, vis.y, sens, plotIdx * 0.43));
      }
    }

    // Soft peek-through occlusion on the Main Gate flower archway
    if (this.gateArchSprite) {
      const archActors = [...occluderActors];
      if (this.deliveryTruck) archActors.push({ x: this.deliveryTruck.x, y: this.deliveryTruck.y });
      const targetA = computePeekOcclusionAlpha(archActors, MAIN_GATE.x, MAIN_GATE.y + 8, 92, 130, 0.72);
      const nextA = this.gateArchSprite.alpha + (targetA - this.gateArchSprite.alpha) * 0.14;
      if (Math.abs(nextA - this.gateArchSprite.alpha) > 0.005) this.gateArchSprite.setAlpha(nextA);
    }

    // Layered watercolor pond ripples, undulating fish shadows, caustic glints & periodic fish splash rings
    const pCx = YARD_POND.x + YARD_POND.w * 0.5;
    const pCy = YARD_POND.y + YARD_POND.h * 0.5;
    const pondVisible = !camView || isInCameraView(camView, pCx, pCy, 320);
    if (pondVisible) {
      if (this.fishShadowGraphics) {
        this.fishShadowGraphics.clear();
        this.fishShadowGraphics.fillStyle(0x215d78, 0.28);
        for (let i = 0; i < 3; i++) {
          const a = time * 0.00042 + i * 2.15;
          const fx = pCx - 20 + Math.cos(a) * (92 - i * 18);
          const fy = pCy + Math.sin(a * 1.32) * (56 - i * 9);
          const tx = -Math.sin(a) * 14;
          const ty = Math.cos(a * 1.32) * 10;
          const wag = Math.sin(time * 0.0085 + i * 2.0) * 4;
          this.fishShadowGraphics.fillEllipse(fx, fy, 20, 7.5);
          this.fishShadowGraphics.fillTriangle(
            fx - tx * 0.7,
            fy - ty * 0.7,
            fx - tx * 1.35 + wag,
            fy - ty * 1.35 - 3,
            fx - tx * 1.35 - wag,
            fy - ty * 1.35 + 3
          );
        }
      }
      if (this.rippleGraphics) {
        this.rippleGraphics.clear();
        // 3 gentle offset expanding water ripples
        for (let i = 0; i < 3; i++) {
          const p = (time * 0.00072 + i * 0.34) % 1;
          const rx0 = i === 0 ? pCx - 58 : i === 1 ? pCx + 36 : pCx - 8;
          const ry0 = i === 0 ? pCy - 20 : i === 1 ? pCy + 28 : pCy - 56;
          this.rippleGraphics.lineStyle(1.6, 0xe8fbff, (1 - p) * 0.28);
          this.rippleGraphics.strokeEllipse(rx0, ry0, 22 + p * 64, 10 + p * 26);
        }
        // Soft curved sunlit caustic shimmer arcs (replaces flat blinking straight dashes!)
        const shimmerA = 0.14 + Math.abs(Math.sin(time * 0.0018)) * 0.24;
        this.rippleGraphics.lineStyle(2.2, 0xfff8dc, shimmerA);
        this.rippleGraphics.beginPath();
        this.rippleGraphics.arc(pCx - 74, pCy - 46, 26, -0.5, 0.55);
        this.rippleGraphics.strokePath();
        const shimmerB = 0.12 + Math.abs(Math.cos(time * 0.0015 + 1.2)) * 0.22;
        this.rippleGraphics.lineStyle(2.0, 0xfff8dc, shimmerB);
        this.rippleGraphics.beginPath();
        this.rippleGraphics.arc(pCx + 18, pCy - 18, 22, 0.2, 1.3);
        this.rippleGraphics.strokePath();
        // Periodic soft shoreline ripple breath strictly inside the elliptical pond basin
        const foam = 0.14 + Math.sin(time * 0.0014) * 0.06;
        this.rippleGraphics.lineStyle(2.0, 0xe6fbff, foam);
        this.rippleGraphics.beginPath();
        const foamRx = YARD_POND.w * 0.42;
        const foamRy = YARD_POND.h * 0.41;
        for (let step = 0; step <= 14; step++) {
          const ang = Math.PI * 0.96 + (step / 14) * Math.PI * 0.48;
          const fx = pCx + Math.cos(ang) * foamRx;
          const fy = pCy + Math.sin(ang) * foamRy;
          if (step === 0) this.rippleGraphics.moveTo(fx, fy);
          else this.rippleGraphics.lineTo(fx, fy);
        }
        this.rippleGraphics.strokePath();

        // Occasional fish-jump ripple splashes
        if (this.windSystem.shouldAnimateAmbient()) {
          this.fishSplashTimer -= delta;
          if (this.fishSplashTimer <= 0 && this.fishSplashes.length < 2) {
            this.fishSplashTimer = 4200 + Math.random() * 4800;
            this.fishSplashes.push({
              x: pCx + (Math.random() - 0.5) * 170,
              y: pCy + (Math.random() - 0.5) * 90,
              bornAt: time,
              duration: 1350,
            });
          }
        }
        for (let i = this.fishSplashes.length - 1; i >= 0; i--) {
          const sp = this.fishSplashes[i]!;
          const t = (time - sp.bornAt) / sp.duration;
          if (t >= 1) {
            this.fishSplashes.splice(i, 1);
            continue;
          }
          this.rippleGraphics.lineStyle(2, 0xffffff, (1 - t) * 0.58);
          this.rippleGraphics.strokeEllipse(sp.x, sp.y, 12 + t * 56, 6 + t * 24);
          if (t > 0.2) {
            const t2 = (t - 0.2) / 0.8;
            this.rippleGraphics.lineStyle(1.4, 0xd8f6ff, (1 - t2) * 0.42);
            this.rippleGraphics.strokeEllipse(sp.x, sp.y, 8 + t2 * 38, 4 + t2 * 16);
          }
        }
      }
    }

    // Fishing timers & rod drawing
    if (this.fishing.phase === 'waiting') {
      if (this.fishing.awaitingServerSession && !this.latestSnapshot?.isDemoMode) {
        // Hold timer slightly while slow server creates the fishing session
        this.fishing.waitTimerMs = Math.max(this.fishing.waitTimerMs, 2500);
      } else {
        this.fishing.waitTimerMs -= delta;
        if (this.fishing.waitTimerMs <= 0) this.triggerFishBite();
      }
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
      g.lineStyle(4, 0x8b5a34, 1);
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(tipX, tipY);
      g.strokePath();
      g.lineStyle(1.6, 0xfff8f2, 0.9);
      g.beginPath();
      g.moveTo(tipX, tipY);
      g.lineTo(this.fishing.bobber.x, this.fishing.bobber.y - 6);
      g.strokePath();
    }

    // Windmill sails & active factory smoke
    for (const vis of this.buildingVisuals.values()) {
      if (vis.item.category !== 'factory') continue;
      const fId = vis.item.buildingKey as FactoryId;
      const st = this.latestSnapshot?.factories?.find((x) => x.id === fId);
      const isWorking = Boolean(st?.isBuilt && st.activeRecipeId && st.readyAt && getRemainingSeconds(st.readyAt) > 0);
      if (vis.sails && st?.isBuilt) {
        vis.sails.angle += (isWorking ? 0.095 : 0.024) * delta;
      }
      if (isWorking && !this.lowPerfMode && vis.item.buildingKey !== 'feed_mill') {
        vis.smokeTimer += delta;
        if (vis.smokeTimer > 780) {
          vis.smokeTimer = 0;
          this.spawnChimneySmoke(vis.item.worldX + 28, vis.item.worldY - 110);
        }
      }
    }

    // Gentle wandering of farm animals strictly inside their OWN species pen!
    // IMPORTANT: Keep true ground anchor (groundX/groundY) strictly separate from visual waddle offset
    // so animals NEVER drift upward frame-by-frame!
    for (const av of this.animalVisuals.values()) {
      const dx = av.targetX - av.groundX;
      const dy = av.targetY - av.groundY;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const step = Math.min(dist, (24 * delta) / 1000);
        av.groundX += (dx / dist) * step;
        av.groundY += (dy / dist) * step;
        const waddle = Math.sin(time * 0.011 + av.groundY * 0.05) * 1.4;
        const hopY = Math.abs(waddle);
        av.sprite.setPosition(av.groundX, av.groundY - hopY).setAngle(waddle * 1.8).setDepth(av.groundY).setFlipX(dx < 0);
        av.shadow.setPosition(av.groundX, av.groundY + 2).setScale(1 - hopY * 0.03, 1).setDepth(av.groundY - 2);
        av.badge.setPosition(av.groundX, av.groundY - this.getAnimalBadgeOffset(av.species)).setDepth(av.groundY + 20);
      } else {
        // Firmly grounded idle breathing & occasional pecking/head-bob
        const breath = Math.sin(time * 0.003 + av.targetX * 0.02);
        av.sprite.setPosition(av.groundX, av.groundY).setAngle(breath * 1.6).setDepth(av.groundY);
        av.shadow.setPosition(av.groundX, av.groundY + 2).setScale(1, 1).setDepth(av.groundY - 2);
        av.badge.setPosition(av.groundX, av.groundY - this.getAnimalBadgeOffset(av.species)).setDepth(av.groundY + 20);
        av.waitMs -= delta;
        if (av.waitMs <= 0) {
          av.waitMs = 2800 + Math.random() * 3400;
          const next = this.randomPointInPen(av.penId);
          av.targetX = next.x;
          av.targetY = next.y;
        }
      }
    }

    // Falling sakura petals, golden oak leaves, cottage chimney smoke, butterflies & songbirds
    if (!this.lowPerfMode) {
      this.cottageSmokeTimer += delta;
      if (this.cottageSmokeTimer > 1250) {
        this.cottageSmokeTimer = 0;
        // Cozy gentle smoke curling directly from main cottage brick chimney
        this.spawnChimneySmoke(584, 108);
      }
      this.petalTimer += delta;
      if (this.petalTimer > (this.perfTier === 'medium' ? 2500 : 1700)) {
        this.petalTimer = 0;
        const sources: ReadonlyArray<[number, number]> = [
          [1020, 125],
          [195, 1280],
          [2395, 585],
        ];
        const [sx, sy] = sources[Math.floor(Math.random() * sources.length)]!;
        if (!camView || isInCameraView(camView, sx, sy, 220)) {
          this.spawnSakuraBurst(sx, sy, 1);
        }
      }

      this.oakLeafTimer += delta;
      if (
        this.oakLeafTimer > (this.perfTier === 'medium' ? 4200 : 2800) &&
        this.textures.exists('tg_leaf_oak') &&
        this.activeAmbientParticles < this.windSystem.getParticleBudget()
      ) {
        this.oakLeafTimer = 0;
        const oakSources: ReadonlyArray<[number, number]> = [
          [245, 175],
          [425, 1315],
          [2345, 1185],
        ];
        const [ox, oy] = oakSources[Math.floor(Math.random() * oakSources.length)]!;
        if (!camView || isInCameraView(camView, ox, oy, 220)) {
          this.activeAmbientParticles++;
          const wind = this.windSystem.getSample();
          const leaf = this.add.image(ox + (Math.random() - 0.5) * 80, oy, 'tg_leaf_oak').setDepth(oy + 190).setScale(0.8);
          this.tweens.add({
            targets: leaf,
            x: leaf.x + wind.driftSpeedX * 2.4 + Math.random() * 44,
            y: leaf.y + 115 + Math.random() * 48,
            angle: 140 + Math.random() * 140,
            alpha: 0,
            duration: 2800,
            ease: 'Sine.easeInOut',
            onComplete: () => {
              this.activeAmbientParticles = Math.max(0, this.activeAmbientParticles - 1);
              leaf.destroy();
            },
          });
        }
      }

      // Soft wind-carried sunlit golden pollen motes across visible viewport
      this.pollenTimer += delta;
      if (
        this.pollenTimer > (this.perfTier === 'medium' ? 2100 : 1200) &&
        this.textures.exists('tg_pollen_mote') &&
        this.activeAmbientParticles < this.windSystem.getParticleBudget()
      ) {
        this.pollenTimer = 0;
        const vx = camView ? camView.x + Math.random() * camView.width : 260 + Math.random() * (YARD_WIDTH - 520);
        const vy = camView ? camView.y + Math.random() * camView.height : 220 + Math.random() * (YARD_HEIGHT - 420);
        const wind = this.windSystem.getSample();
        this.activeAmbientParticles++;
        const mote = this.add
          .image(vx, vy, 'tg_pollen_mote')
          .setDisplaySize(10 + Math.random() * 6, 10 + Math.random() * 6)
          .setAlpha(0)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(DEPTH_LAYERS.POLLEN_MOTES);
        this.tweens.add({
          targets: mote,
          x: vx + wind.driftSpeedX * 1.9,
          y: vy - 28 + Math.random() * 24,
          alpha: { from: 0.65, to: 0 },
          duration: 2800 + Math.random() * 1200,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            this.activeAmbientParticles = Math.max(0, this.activeAmbientParticles - 1);
            mote.destroy();
          },
        });
      }

      // Fluttering butterflies
      for (const bf of this.ambientButterflies) {
        const a = time * bf.speed + bf.phase;
        const nx = bf.homeX + Math.cos(a) * bf.radiusX;
        const ny = bf.homeY + Math.sin(a * 2) * bf.radiusY * 0.55;
        bf.sprite.setPosition(nx, ny);
        bf.sprite.setScale(0.65 + Math.abs(Math.sin(time * 0.015 + bf.phase)) * 0.25, 0.72);
        bf.sprite.setFlipX(Math.sin(a) > 0);
      }

      // Occasional gliding songbird across the warm sunlit valley
      if (this.ambientBird) {
        if (!this.ambientBird.visible) {
          this.birdCooldownMs -= delta;
          if (this.birdCooldownMs <= 0) {
            this.birdCooldownMs = 11000 + Math.random() * 8000;
            const startY = 210 + Math.random() * 680;
            this.ambientBird.setPosition(-50, startY).setVisible(true).setAlpha(0.76);
            this.tweens.add({
              targets: this.ambientBird,
              x: YARD_WIDTH + 60,
              y: startY + (Math.random() - 0.5) * 180,
              duration: 9500 + Math.random() * 2500,
              ease: 'Sine.easeInOut',
              onComplete: () => this.ambientBird?.setVisible(false),
            });
          }
        } else {
          this.ambientBird.setScale(0.95, 0.78 + Math.sin(time * 0.012) * 0.24);
        }
      }

      // Drifting sunlit cloud shadows across meadow (modulated by WorldTimeCycle!)
      const lightingNow = computeWorldLighting();
      for (const cs of this.cloudShadows) {
        if (lightingNow.sunCloudAlpha < 0.01) {
          cs.sprite.setVisible(false);
        } else {
          cs.sprite.setVisible(true).setAlpha(lightingNow.sunCloudAlpha);
          cs.sprite.x += (cs.speed * delta) / 1000;
          if (cs.sprite.x > YARD_WIDTH + 480) cs.sprite.x = -480;
        }
      }

      // Night fireflies & gentle stars (emerge automatically in Sunset / Night!)
      if (lightingNow.nightLifeIntensity > 0.02) {
        for (const ff of this.nightFireflies) {
          const a = time * ff.speed + ff.phase;
          const twinkle = 0.25 + Math.abs(Math.sin(time * 0.0028 + ff.phase)) * 0.75;
          ff.sprite
            .setVisible(true)
            .setPosition(ff.homeX + Math.cos(a) * ff.rx, ff.homeY + Math.sin(a * 1.6) * ff.ry)
            .setAlpha(twinkle * lightingNow.nightLifeIntensity * 0.9);
        }
        for (const st of this.nightStars) {
          const tw = 0.2 + Math.abs(Math.sin(time * st.speed + st.phase)) * 0.7;
          st.sprite.setVisible(true).setAlpha(tw * lightingNow.nightLifeIntensity * 0.75);
        }
      }

      // Subtle flora rustle when either avatar walks past wildflowers or bushes
      const walkerAvatars = [this.myAvatar, this.partnerAvatar].filter(
        (av): av is CoupleAvatarEntity => Boolean(av && av.visible && av.isWalking())
      );
      if (walkerAvatars.length > 0) {
        for (const def of YARD_OBJECTS) {
          if (def.texture !== 'nature_flower_cluster' && def.texture !== 'nature_bush') continue;
          const lastAt = this.lastFloraRustleAt.get(def.id) ?? 0;
          if (time - lastAt < 2200) continue;
          const near = walkerAvatars.some((av) => Math.hypot(av.x - def.x, av.y - def.y) < 52);
          if (!near) continue;
          this.lastFloraRustleAt.set(def.id, time);
          const sp = this.objectSprites.get(def.id);
          if (sp) {
            this.pulseSprite(sp);
            this.spawnSakuraBurst(def.x, def.y - 18, 1);
          }
        }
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

    // Update Chibi Couple Avatars, demo strolling & proximity heart glow
    this.myAvatar?.tick(time, delta);
    this.partnerAvatar?.tick(time, delta);
    if (this.latestSnapshot?.isDemoMode && this.partnerAvatar?.visible && this.teaDate.phase === 'idle') {
      this.demoPartnerTimer += delta;
      if (this.demoPartnerTimer > 5500 && !this.partnerAvatar.isWalking()) {
        this.demoPartnerTimer = 0;
        const spots: ReadonlyArray<readonly [number, number]> = [
          [860, 665],
          [780, 610],
          [945, 765],
          [735, 745],
        ];
        const [tx, ty] = spots[Math.floor(Math.random() * spots.length)]!;
        this.partnerAvatar.walkTo(tx, ty);
      }
    }

    // Co-op Tea Date lifecycle timer, steam & gentle aura pulse
    if (this.teaDate.phase === 'inviting' || this.teaDate.phase === 'invited') {
      this.teaDate.inviteTimeoutMs -= delta;
      if (this.teaDate.inviteTimeoutMs <= 0) {
        this.resetTeaDateState();
        engineEvents.emit('toast', {
          kind: 'info',
          replaceKey: 'tea_date',
          text: '☕ Lời mời uống trà đôi đã hết hạn.',
        });
      }
    } else if (this.teaDate.phase === 'active') {
      if (this.teaDate.auraRing) {
        const pulse = 0.2 + Math.sin(time * 0.004) * 0.08;
        this.teaDate.auraRing.setAlpha(pulse).setScale(1 + Math.sin(time * 0.003) * 0.04);
      }
      this.teaDate.steamTimer += delta;
      if (this.teaDate.steamTimer >= 1650 && !this.lowPerfMode) {
        this.teaDate.steamTimer = 0;
        const seats = this.getTeaSeats();
        this.spawnTeaSteamPuff(seats.tableX, seats.tableY - 36, Math.random() > 0.45);
      }
      this.teaDate.countdownAccumMs += delta;
      if (this.teaDate.countdownAccumMs >= 1000) {
        this.teaDate.countdownAccumMs -= 1000;
        this.teaDate.remainingSec -= 1;
        if (this.teaDate.remainingSec <= 0) {
          this.completeTeaDate();
        } else {
          this.emitTeaDateState();
        }
      }
    }

    // Smooth periodic world day/night lighting update (zero DB writes!)
    this.worldTimeRefreshTimer += delta;
    if (this.worldTimeRefreshTimer >= 500) {
      this.worldTimeRefreshTimer = 0;
      this.applyWorldLighting(false);
    }
    if (this.proximityHeartGfx && this.proximityHeartIcon) {
      this.proximityHeartGfx.clear();
      if (this.myAvatar && this.partnerAvatar?.visible) {
        const dist = Phaser.Math.Distance.Between(
          this.myAvatar.x,
          this.myAvatar.y,
          this.partnerAvatar.x,
          this.partnerAvatar.y
        );
        if (dist < 125) {
          const pulse = 0.45 + Math.sin(time * 0.006) * 0.25;
          this.proximityHeartGfx.lineStyle(3, 0xf27c9c, pulse * 0.75);
          this.proximityHeartGfx.lineBetween(
            this.myAvatar.x,
            this.myAvatar.y - 26,
            this.partnerAvatar.x,
            this.partnerAvatar.y - 26
          );
          const mx = (this.myAvatar.x + this.partnerAvatar.x) * 0.5;
          const my = (this.myAvatar.y + this.partnerAvatar.y) * 0.5 - 64 - Math.sin(time * 0.005) * 4;
          this.proximityHeartIcon.setVisible(true).setPosition(mx, my).setAlpha(0.75 + pulse * 0.25);
        } else {
          this.proximityHeartIcon.setVisible(false);
        }
      } else {
        this.proximityHeartIcon.setVisible(false);
      }
    }

    // Subtle multi-plane parallax drift on foreground leafy boughs (depth without enlarging map)
    if (this.foregroundBoughs.length > 0 && this.cameras?.main) {
      const mid = this.cameras.main.midPoint;
      const offX = ((mid.x - YARD_WIDTH * 0.5) / (YARD_WIDTH * 0.5)) * 18;
      const offY = ((mid.y - YARD_HEIGHT * 0.5) / (YARD_HEIGHT * 0.5)) * 12;
      const anchors: ReadonlyArray<[number, number]> = [
        [0, 0],
        [YARD_WIDTH, 0],
        [0, YARD_HEIGHT],
        [YARD_WIDTH, YARD_HEIGHT],
      ];
      for (let i = 0; i < this.foregroundBoughs.length && i < anchors.length; i++) {
        const b = this.foregroundBoughs[i]!;
        const [ax, ay] = anchors[i]!;
        b.setPosition(ax - offX, ay - offY);
      }
    }

    this.cropRefreshTimer += delta;
    if (this.cropRefreshTimer >= 1000 && this.latestSnapshot) {
      this.cropRefreshTimer = 0;
      for (const plot of this.latestSnapshot.farmPlots) {
        if (plot.crop_id) this.renderPlotState(plot);
      }
      this.syncFactoryBadges();
      this.syncPenBadges();
      this.syncFarmAnimals(this.latestSnapshot.farmAnimals);
    }

    this.checkpointTimer += delta;
    if (this.checkpointTimer >= 6000) {
      this.checkpointTimer = 0;
      this.emitPetCheckpoints(false);
    }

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
    this.isShuttingDown = true;
    if (!this.isTransitioning) {
      this.emitPetCheckpoints(true);
    }
    if (this.onPageHideBound && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.onPageHideBound);
      this.onPageHideBound = null;
    }
    this.cancelPlacement();
    this.truckRouteTween?.stop();
    this.truckRouteTween = null;
    this.truckWaitTimer?.remove(false);
    this.truckWaitTimer = null;
    this.truckBusy = false;
    if (this.fishing.phase !== 'idle' && this.fishing.sessionId && !this.latestSnapshot?.isDemoMode) {
      engineEvents.emit('fishing:cancelRequest', { sessionId: this.fishing.sessionId });
    }
    this.isBathingActive = false;
    this.cleanupTouchListeners?.();
    this.cleanupTouchListeners = null;
    this.touchTracker.clear();
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    for (const unsub of this.unsubs) unsub();
    this.unsubs = [];
    this.cleanupFishingVisuals();
    this.fishing.phase = 'idle';
    this.fishing.sessionId = null;
    this.fishing.awaitingServerSession = false;
    this.fishing.serverBiteDelayMs = null;
    this.pets.clear();
    this.objectSprites.clear();
    this.plotVisuals.clear();
    this.animalVisuals.clear();
    this.buildingVisuals.clear();
    this.dropVisuals.clear();
    this.treeCanopies = [];
    this.floraSwayers = [];
    this.groundShadows = [];
    this.cropPlotStates.clear();
    this.fishSplashes = [];
    this.gateArchSprite = null;
    this.activeAmbientParticles = 0;
    this.teaDate.partnerReplyTimer?.remove(false);
    this.teaDate.partnerReplyTimer = null;
    if (this.teaDate.phase === 'active' || this.teaDate.phase === 'inviting') {
      this.leaveTeaDate(true);
    } else {
      this.teaDate.phase = 'idle';
      this.teaDate.sessionId = null;
      this.teaDate.isHost = false;
      this.teaDate.remainingSec = 0;
      this.teaDate.inviteTimeoutMs = 0;
    }
    this.teaDate.auraRing?.destroy();
    this.teaDate.auraRing = null;
    for (const g of this.twilightGlows) g.destroy();
    this.twilightGlows = [];
    for (const g of this.buildingGlows) g.destroy();
    this.buildingGlows = [];
    for (const f of this.nightFireflies) f.sprite.destroy();
    this.nightFireflies = [];
    for (const s of this.nightStars) s.sprite.destroy();
    this.nightStars = [];
    this.pondMoonGlow?.destroy();
    this.pondMoonGlow = null;
    for (const bf of this.ambientButterflies) bf.sprite.destroy();
    this.ambientButterflies = [];
    this.ambientBird?.destroy();
    this.ambientBird = null;
    for (const b of this.foregroundBoughs) b.destroy();
    this.foregroundBoughs = [];
  }
}
