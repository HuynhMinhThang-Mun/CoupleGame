import Phaser from 'phaser';
import { engineEvents, uiEvents } from '../core/eventBus';
import type {
  PetAnimState,
  RemotePetEvent,
  RemotePresenceState,
  WorldObjectDef,
  WorldSnapshotForEngine,
} from '../core/types';
import {
  ANIMAL_PEN_RECT,
  FARM_PLOT_COORDS,
  YARD_HEIGHT,
  YARD_OBJECTS,
  YARD_POND,
  YARD_WIDTH,
} from '../core/worldConfig';
import { NavigationGrid, type WorldCollider } from '../pathfinding/NavigationGrid';
import { PetEntity } from '../pets/PetEntity';
import { buildYardTerrainTexture } from '../world/TerrainGenerator';
import { soundEngine } from '../audio/SoundEngine';
import { computeDisplayPetStats, getRemainingSeconds } from '@/lib/serverTime';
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

export class YardScene extends Phaser.Scene {
  private navGrid!: NavigationGrid;
  private pets = new Map<string, PetEntity>();
  private selectedPetId: string | null = null;
  private objectSprites = new Map<string, Phaser.GameObjects.Image>();
  private plotVisuals = new Map<number, PlotVisual>();
  private animalVisuals = new Map<string, AnimalVisual>();
  private partnerMarker: Phaser.GameObjects.Container | null = null;
  private partnerLabel: Phaser.GameObjects.Text | null = null;
  private rippleGraphics: Phaser.GameObjects.Graphics | null = null;
  private latestSnapshot: WorldSnapshotForEngine | null = null;

  // Camera gesture state
  private isDraggingCam = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartScrollX = 0;
  private camStartScrollY = 0;
  private lastPinchDist: number | null = null;
  private minZoom = 0.55;
  private maxZoom = 1.95;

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

  create(data?: { fromHouse?: boolean }): void {
    this.isTransitioning = false;
    this.navGrid = new NavigationGrid(YARD_WIDTH, YARD_HEIGHT, 32);

    // 1. Ground terrain layer
    const terrainKey = buildYardTerrainTexture(this);
    this.add.image(0, 0, terrainKey).setOrigin(0, 0).setDepth(-100);

    // 2. Animated water ripples on pond
    this.rippleGraphics = this.add.graphics().setDepth(-80);

    // 3. Build decorative fences around animal pen & garden perimeter
    this.buildFencesAndColliders();

    // 4. Spawn all static & interactive world objects
    for (const def of YARD_OBJECTS) {
      this.spawnWorldObject(def);
    }

    // 5. Build 16 interactive farm crop plots
    this.buildFarmPlots();

    // 6. Setup camera bounds & cozy initial framing
    const cam = this.cameras.main;
    cam.setBounds(0, 0, YARD_WIDTH, YARD_HEIGHT);
    this.updateResponsiveZoomBounds();
    cam.setZoom(this.getIdealZoom());
    const isPortrait = this.scale.height > this.scale.width;
    cam.centerOn(isPortrait ? 520 : 620, isPortrait ? 500 : 510);
    if (data?.fromHouse) {
      cam.fadeIn(360, 255, 248, 242);
    }

    // 7. Partner live presence marker
    this.buildPartnerMarker();

    // 8. Wire unified touch/mouse input & camera gestures
    this.setupInput();

    // 9. Wire UI event bridges
    this.wireUIEvents();

    // 10. Announce active scene & sync any cached snapshot from React store
    engineEvents.emit('scene:changed', { scene: 'yard' });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);

    // Ensure at least a fallback snapshot isn't missed
    if (this.latestSnapshot) {
      this.applySnapshot(this.latestSnapshot);
    }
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

    // Decorative wooden fences along top/sides of yard + animal pen front rail
    const addFence = (x: number, y: number, w = 132, withCollider = true) => {
      const f = this.add.image(x, y, 'prop_fence').setOrigin(0.5, 0.9);
      f.setScale(w / 145, 0.92);
      f.setDepth(y);
      if (withCollider) {
        colliders.push({ id: `fence_${x}_${y}`, x: x - w * 0.48, y: y - 22, w: w * 0.96, h: 24 });
      }
    };

    // North yard fences
    for (let x = 260; x <= 690; x += 140) addFence(x, 120, 140, false);
    for (let x = 940; x <= 1480; x += 140) addFence(x, 120, 140, false);

    // Animal pen bottom fence (leaving an open gate on the left)
    addFence(ANIMAL_PEN_RECT.x + 175, ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h + 6, 130, true);
    addFence(ANIMAL_PEN_RECT.x + 315, ANIMAL_PEN_RECT.y + ANIMAL_PEN_RECT.h + 6, 130, true);

    // Low cozy fence framing south-west corner
    addFence(150, 1020, 140, false);
    addFence(310, 1020, 140, false);
    addFence(760, 1020, 140, false);
    addFence(920, 1020, 140, false);

    this.navGrid.rebuild(colliders, 12, 1);
  }

  private spawnWorldObject(def: WorldObjectDef): void {
    // Contact shadow under sprite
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
    img.setOrigin(0.5, 0.92);
    img.setScale(def.scale ?? 1);
    img.setDepth(def.y);

    // Gentle sway animation for trees & bushes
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

    // Subtle floating glow label cue on door & mailbox
    if (def.id === 'house_main') {
      const tag = this.add.text(def.x - 62, def.y - 12, 'Vào nhà', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#5a3642',
        backgroundColor: 'rgba(255, 248, 240, 0.92)',
        padding: { x: 8, y: 3 },
      });
      tag.setOrigin(0.5, 0.5).setDepth(def.y + 8);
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

      const badge = this.add.text(coord.x, coord.y - 44, '', {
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
          if (pointer.getDistance() > 14) return;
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
    this.partnerLabel = this.add.text(0, -24, 'Người yêu', {
      fontFamily: 'Nunito, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#b83c63',
      backgroundColor: 'rgba(255,245,248,0.92)',
      padding: { x: 6, y: 2 },
    }).setOrigin(0.5, 0.5);

    this.partnerMarker = this.add.container(600, 500, [ring, dot, this.partnerLabel]);
    this.partnerMarker.setDepth(2000).setVisible(false);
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
    // Pointer down: start camera drag tracking or pinch zoom tracking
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

      // Two-finger pinch zoom (mobile)
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
        const dist = Phaser.Math.Distance.Between(
          this.input.pointer1.x,
          this.input.pointer1.y,
          this.input.pointer2.x,
          this.input.pointer2.y
        );
        if (this.lastPinchDist && this.lastPinchDist > 8) {
          const factor = dist / this.lastPinchDist;
          cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, this.minZoom, this.maxZoom));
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

    // Pointer up on ground: tap-to-move active pet
    this.input.on(
      Phaser.Input.Events.POINTER_UP,
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        this.isDraggingCam = false;
        this.lastPinchDist = null;

        if (this.isPointerOverHud(pointer)) return;
        if (currentlyOver.length > 0) return;
        if (pointer.getDistance() > 14) return;
        if (pointer.rightButtonReleased()) {
          engineEvents.emit('wheel:close', undefined);
          return;
        }

        engineEvents.emit('wheel:close', undefined);
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        this.commandPetMoveTo(worldPt.x, worldPt.y);
      }
    );

    // Mouse wheel zoom (desktop)
    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_pointer: Phaser.Input.Pointer, _over: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        const cam = this.cameras.main;
        const nextZoom = Phaser.Math.Clamp(cam.zoom - dy * 0.0011, this.minZoom, this.maxZoom);
        cam.setZoom(nextZoom);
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
        if (scene === 'house') this.enterHouse();
      }),
      uiEvents.on('pet:select', ({ petId }) => {
        this.selectPet(petId);
      }),
      uiEvents.on('pet:command', ({ petId, command, itemId }) => {
        const pet = this.pets.get(petId) ?? this.getActivePet();
        if (!pet) return;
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
        } else if (command === 'wander') {
          const pt = this.navGrid.getRandomWalkablePoint(220, 920, 380, 900);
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
        else this.cameras.main.pan(610, 520, 320, 'Sine.easeOut', true);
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
          if (Math.hypot(pet.x - evt.x, pet.y - evt.y) > 90) {
            pet.setPosition(evt.x, evt.y);
          }
          pet.setFacing(evt.facing);
          if (evt.anim !== 'walk' && evt.anim !== 'run') {
            pet.playAnim(evt.anim);
          }
        }
      }),
      uiEvents.on('remote:presence', ({ partners }: { partners: RemotePresenceState[] }) => {
        const p = partners.find((x) => x.scene === 'yard');
        if (!this.partnerMarker) return;
        if (p) {
          this.partnerMarker.setVisible(true);
          this.partnerMarker.setPosition(p.x, p.y);
          this.partnerLabel?.setText(p.displayName || 'Người yêu');
        } else {
          this.partnerMarker.setVisible(false);
        }
      })
    );
  }

  private applySnapshot(snap: WorldSnapshotForEngine): void {
    if (!this.scene || !this.sys?.isActive()) return;
    this.lowPerfMode = snap.lowPerfMode;
    soundEngine.setEnabled(snap.soundEnabled);

    // Sync pets (spawn missing, update existing)
    const defaultPositions: ReadonlyArray<[number, number]> = [
      [505, 510],
      [625, 540],
      [440, 580],
      [690, 560],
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
        const entity = new PetEntity(this, {
          id: p.id,
          name: p.name,
          species: p.species,
          x: dx,
          y: dy,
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
        entity.setWorldObjects(YARD_OBJECTS);
        this.pets.set(p.id, entity);
      }
    });

    if (!this.selectedPetId && snap.pets[0]) {
      this.selectPet(snap.pets[0].id);
    }

    // Sync farm plots
    for (const plot of snap.farmPlots) {
      this.renderPlotState(plot);
    }

    // Sync farm animals in pen
    this.syncFarmAnimals(snap.farmAnimals);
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
    vis.crop.setVisible(true);
    if (rem === 0) {
      const texKey =
        plot.crop_id === 'carrot'
          ? 'crop_carrot'
          : plot.crop_id === 'wheat'
            ? 'crop_wheat'
            : plot.crop_id === 'sunflower'
              ? 'crop_sunflower'
              : 'crop_strawberry';
      vis.crop.setTexture(texKey).setScale(0.92);
      vis.badge.setText('Thu hoạch!');
      vis.badge.setStyle({ backgroundColor: 'rgba(229, 94, 130, 0.94)' });
      vis.badge.setVisible(true);
    } else if (rem > 12) {
      vis.crop.setTexture('crop_sprout').setScale(0.88);
      vis.badge.setText(`${rem}s`);
      vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
      vis.badge.setVisible(true);
    } else {
      vis.crop.setTexture('crop_growing').setScale(0.9);
      vis.badge.setText(`${rem}s`);
      vis.badge.setStyle({ backgroundColor: 'rgba(92, 166, 116, 0.9)' });
      vis.badge.setVisible(true);
    }
  }

  private syncFarmAnimals(animals: FarmAnimal[]): void {
    const pad = 42;
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i]!;
      const rem = a.product_ready_at ? getRemainingSeconds(a.product_ready_at) : 999;
      const existing = this.animalVisuals.get(a.id);
      if (existing) {
        if (rem === 0) {
          existing.badge.setText('Thu hoạch!');
          existing.badge.setVisible(true);
        } else {
          existing.badge.setVisible(false);
        }
        continue;
      }

      const texKey =
        a.species === 'cow'
          ? 'animal_cow'
          : a.species === 'sheep'
            ? 'animal_sheep'
            : 'animal_chicken';
      const ax = ANIMAL_PEN_RECT.x + pad + (i % 3) * 115 + Math.random() * 24;
      const ay = ANIMAL_PEN_RECT.y + 85 + Math.floor(i / 3) * 85;

      const shadow = this.add.ellipse(ax, ay + 2, 46, 14, 0x3b2a1e, 0.2).setDepth(ay - 2);
      const sprite = this.add.image(ax, ay, texKey).setOrigin(0.5, 0.92).setScale(a.species === 'cow' ? 0.72 : 0.76);
      sprite.setDepth(ay);
      sprite.setInteractive({ useHandCursor: true });

      const badge = this.add.text(ax, ay - 62, 'Thu hoạch!', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: 'rgba(226, 155, 56, 0.95)',
        padding: { x: 6, y: 2 },
      }).setOrigin(0.5, 0.5).setDepth(ay + 20).setVisible(rem === 0);

      sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (pointer.getDistance() > 14) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playHarvest();
        this.pulseSprite(sprite);
        const nowRem = a.product_ready_at ? getRemainingSeconds(a.product_ready_at) : 999;
        engineEvents.emit('animal:interactRequest', {
          animalId: a.id,
          action: nowRem === 0 ? 'collect' : 'feed',
        });
      });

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
    const pet = this.getActivePet();
    if (!pet) return;

    // Show soft cozy destination ripple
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
      subtitle: `No ${pet.hunger}% • Vui ${pet.happiness}% • NL ${pet.energy}%`,
      screenX: Phaser.Math.Clamp(screenX, 128, Math.max(128, this.scale.width - 128)),
      screenY: Phaser.Math.Clamp(screenY, 210, Math.max(210, this.scale.height - 170)),
      actions: [
        { id: 'pet', label: 'Vuốt ve' },
        { id: 'feed', label: 'Cho ăn' },
        { id: 'play', label: 'Chơi bóng' },
        { id: 'bathe', label: 'Tắm' },
        { id: 'sleep', label: pet.isSleeping ? 'Gọi dậy' : 'Đi ngủ' },
        { id: 'style', label: 'Phụ kiện' },
      ],
    });
  }

  private onObjectTapped(def: WorldObjectDef): void {
    engineEvents.emit('wheel:close', undefined);

    // Direct single-action cozy shortcuts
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

    // Multi-action wheel
    const cam = this.cameras.main;
    const screenX = (def.x - cam.worldView.x) * cam.zoom;
    const screenY = (def.y - 46 - cam.worldView.y) * cam.zoom;
    engineEvents.emit('wheel:open', {
      kind: 'object',
      targetId: def.id,
      title: def.label,
      screenX: Phaser.Math.Clamp(screenX, 128, Math.max(128, this.scale.width - 128)),
      screenY: Phaser.Math.Clamp(screenY, 210, Math.max(210, this.scale.height - 170)),
      actions: def.actions.map((a) => ({ id: a.id, label: a.label })),
    });
  }

  private sendPetToObjectAndRun(pet: PetEntity, objectId: string, actionId: string, itemId?: string | null): void {
    const def = YARD_OBJECTS.find((o) => o.id === objectId);
    if (!def) return;
    const tx = def.x + (def.interactOffset?.x ?? 0);
    const ty = def.y + (def.interactOffset?.y ?? 28);

    // Store optional itemId on data manager
    pet.setData('pendingItemId', itemId ?? null);
    const dist = Math.hypot(pet.x - tx, pet.y - ty);
    if (dist < 42) {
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
    else if (actionId === 'open_shop') engineEvents.emit('modal:open', { modal: 'shop' });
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
            x: ball.x + (Math.random() - 0.5) * 90,
            y: ball.y - 38,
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
        pet.playAnim('happy', true);
        pet.emitBurst('bubble', 8);
        soundEngine.playWater();
        this.emitPetAction(pet, 'bathe');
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

    engineEvents.emit('plot:interactRequest', { plotId: plot.id, action: 'fertilize', plotIndex });
  }

  private enterHouse(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    engineEvents.emit('wheel:close', undefined);
    const cam = this.cameras.main;
    cam.fadeOut(340, 255, 248, 242);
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
      const p = this.add.image(x + (Math.random() - 0.5) * 36, y, 'fx_sparkle').setDepth(y + 100);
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
    for (let i = 0; i < 5; i++) {
      const p = this.add.image(x + (Math.random() - 0.5) * 30, y - 16, 'fx_bubble').setDepth(y + 90).setScale(0.75);
      this.tweens.add({
        targets: p,
        y: y + 10,
        alpha: 0,
        duration: 500,
        delay: i * 65,
        onComplete: () => p.destroy(),
      });
    }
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
    this.minZoom = Math.max(w / YARD_WIDTH, h / YARD_HEIGHT, 0.52);
    this.maxZoom = 1.9;
  }

  private getIdealZoom(): number {
    const isPortrait = this.scale.height > this.scale.width;
    return Phaser.Math.Clamp(isPortrait ? 0.84 : 0.96, this.minZoom, this.maxZoom);
  }

  private onResize(): void {
    this.updateResponsiveZoomBounds();
    const cam = this.cameras.main;
    if (cam.zoom < this.minZoom) cam.setZoom(this.minZoom);
  }

  override update(time: number, delta: number): void {
    // 1. Update animated pets (FSM + A* walking)
    for (const pet of this.pets.values()) {
      pet.update(time, delta);
    }

    // 2. Ambient water ripples on pond
    if (this.rippleGraphics) {
      this.rippleGraphics.clear();
      const phase = (time * 0.0012) % 1;
      const pCx = YARD_POND.x + YARD_POND.w * 0.5;
      const pCy = YARD_POND.y + YARD_POND.h * 0.5;
      this.rippleGraphics.lineStyle(2, 0xffffff, (1 - phase) * 0.38);
      this.rippleGraphics.strokeEllipse(pCx - 24, pCy - 8, 36 + phase * 65, 16 + phase * 28);
      const phase2 = (phase + 0.5) % 1;
      this.rippleGraphics.lineStyle(2, 0xffffff, (1 - phase2) * 0.32);
      this.rippleGraphics.strokeEllipse(pCx + 42, pCy + 14, 24 + phase2 * 48, 12 + phase2 * 22);
    }

    // 3. Gentle wandering of farm animals inside their fenced pen
    for (const av of this.animalVisuals.values()) {
      const dx = av.targetX - av.sprite.x;
      const dy = av.targetY - av.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const step = (30 * delta) / 1000;
        const nx = av.sprite.x + (dx / dist) * step;
        const ny = av.sprite.y + (dy / dist) * step;
        av.sprite.setPosition(nx, ny).setDepth(ny).setFlipX(dx < 0);
        av.shadow.setPosition(nx, ny + 2).setDepth(ny - 2);
        av.badge.setPosition(nx, ny - 62).setDepth(ny + 20);
      } else {
        av.waitMs -= delta;
        if (av.waitMs <= 0) {
          av.waitMs = 2600 + Math.random() * 3400;
          av.targetX = ANIMAL_PEN_RECT.x + 56 + Math.random() * (ANIMAL_PEN_RECT.w - 112);
          av.targetY = ANIMAL_PEN_RECT.y + 72 + Math.random() * (ANIMAL_PEN_RECT.h - 115);
        }
      }
    }

    // 4. Falling sakura petals (skipped in lowPerfMode)
    if (!this.lowPerfMode) {
      this.petalTimer += delta;
      if (this.petalTimer > 1900) {
        this.petalTimer = 0;
        this.spawnSakuraBurst(790, 120, 1);
      }
    }

    // 5. Refresh crop countdown badges once per second
    this.cropRefreshTimer += delta;
    if (this.cropRefreshTimer >= 1000 && this.latestSnapshot) {
      this.cropRefreshTimer = 0;
      for (const plot of this.latestSnapshot.farmPlots) {
        if (plot.crop_id) this.renderPlotState(plot);
      }
    }

    // 6. Save position checkpoint periodically (never every frame!)
    this.checkpointTimer += delta;
    if (this.checkpointTimer >= 8000) {
      this.checkpointTimer = 0;
      const pet = this.getActivePet();
      if (pet) {
        engineEvents.emit('pet:positionCheckpoint', {
          petId: pet.petId,
          scene: 'yard',
          x: Math.round(pet.x),
          y: Math.round(pet.y),
          facing: pet.getFacing(),
          action: pet.getAnimState() as PetAnimState,
        });
      }
    }

    // 7. FPS readout throttled every 1.5s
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
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    for (const unsub of this.unsubs) unsub();
    this.unsubs = [];
    this.pets.clear();
    this.objectSprites.clear();
    this.plotVisuals.clear();
    this.animalVisuals.clear();
  }
}
