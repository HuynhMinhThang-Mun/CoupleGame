import Phaser from 'phaser';
import { engineEvents, getLatestWorldSnapshot, uiEvents } from '../core/eventBus';
import type {
  RemotePetEvent,
  RemotePresenceState,
  WorldObjectDef,
  WorldSnapshotForEngine,
} from '../core/types';
import {
  HOUSE_DEFAULT_FURNITURE,
  HOUSE_HEIGHT,
  HOUSE_WIDTH,
} from '../core/worldConfig';
import { NavigationGrid, type WorldCollider } from '../pathfinding/NavigationGrid';
import { PetEntity } from '../pets/PetEntity';
import { buildHouseInteriorTexture } from '../world/TerrainGenerator';
import { soundEngine } from '../audio/SoundEngine';
import { computeDisplayPetStats } from '@/lib/serverTime';
import { resolveFurniturePosition, resolvePetSpawnPosition } from '../core/worldPersistence';

interface FurnitureVisual {
  def: WorldObjectDef;
  sprite: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
}

const HOUSE_DB_ITEM_MAP: Record<string, string> = {
  furn_sofa: 'deco_sofa_cloud',
  furn_lamp: 'deco_lamp_moon',
  pet_bed_house: 'deco_pet_bed',
};

export class HouseScene extends Phaser.Scene {
  private navGrid!: NavigationGrid;
  private pets = new Map<string, PetEntity>();
  private selectedPetId: string | null = null;
  private furnVisuals = new Map<string, FurnitureVisual>();
  private latestSnapshot: WorldSnapshotForEngine | null = null;
  private editMode = false;
  private isDraggingFurniture = false;
  private lampWarm = true;
  private warmOverlay: Phaser.GameObjects.Rectangle | null = null;
  private partnerMarker: Phaser.GameObjects.Container | null = null;
  private unsubs: Array<() => void> = [];
  private isTransitioning = false;
  private minZoom = 0.65;
  private maxZoom = 1.9;
  private isDraggingCam = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private camStartScrollX = 0;
  private camStartScrollY = 0;

  constructor() {
    super('HouseScene');
  }

  create(data?: { snapshot?: WorldSnapshotForEngine | null }): void {
    this.isTransitioning = false;
    this.editMode = false;
    this.latestSnapshot = data?.snapshot ?? getLatestWorldSnapshot() ?? this.latestSnapshot;

    this.navGrid = new NavigationGrid(HOUSE_WIDTH, HOUSE_HEIGHT, 28);

    // 1. Cozy interior walls & honey-oak floor
    const bgKey = buildHouseInteriorTexture(this);
    this.add.image(0, 0, bgKey).setOrigin(0, 0).setDepth(-100);

    // Ambient warm lamp lighting layer
    this.warmOverlay = this.add
      .rectangle(HOUSE_WIDTH / 2, HOUSE_HEIGHT / 2, HOUSE_WIDTH, HOUSE_HEIGHT, 0x1c1428, 0)
      .setDepth(1500);

    // 2. Spawn interactive furniture (clone defs so we never mutate shared module constants!)
    for (const rawDef of HOUSE_DEFAULT_FURNITURE) {
      this.spawnFurniture({ ...rawDef });
    }

    // 3. Exit hint label on mat
    this.add
      .text(520, 646, 'Ra sân vườn', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#5a3642',
        backgroundColor: 'rgba(255,248,240,0.92)',
        padding: { x: 8, y: 2 },
      })
      .setOrigin(0.5, 0.5)
      .setDepth(900);

    this.rebuildNavColliders();

    // 4. Camera setup — center room cleanly on wide screens, clamp on small mobile screens
    const cam = this.cameras.main;
    cam.setBackgroundColor('#33242b');
    this.updateZoomBounds();
    cam.setZoom(this.getIdealZoom());
    this.applyCameraBounds();
    cam.centerOn(HOUSE_WIDTH / 2, HOUSE_HEIGHT / 2 + 8);
    cam.fadeIn(360, 255, 248, 242);

    // 5. Partner cursor
    const ring = this.add.circle(0, 0, 12, 0xf27c9c, 0.3).setStrokeStyle(2, 0xe55e82);
    this.partnerMarker = this.add.container(520, 400, [ring]).setDepth(1800).setVisible(false);

    // 6. Input & Drag-and-Drop setup
    this.setupInput();
    this.wireUIEvents();

    if (this.latestSnapshot) {
      this.applySnapshot(this.latestSnapshot);
    }

    engineEvents.emit('scene:changed', { scene: 'house' });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
  }

  private spawnFurniture(def: WorldObjectDef): void {
    const shadow = def.shadow
      ? this.add
          .ellipse(
            def.x,
            def.y + (def.shadow.oy ?? 0),
            def.shadow.rx * 2,
            def.shadow.ry * 2,
            0x3a2a1d,
            def.shadow.alpha ?? 0.18
          )
          .setDepth(def.y - 2)
      : undefined;

    const sprite = this.add.image(def.x, def.y, def.texture);
    sprite.setOrigin(0.5, 0.9);
    sprite.setScale(def.scale ?? 1);
    sprite.setDepth(def.y);
    sprite.setInteractive({ useHandCursor: true, draggable: true });
    sprite.setData('defId', def.id);

    sprite.on(
      Phaser.Input.Events.GAMEOBJECT_POINTER_UP,
      (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (this.isPointerOverHud(pointer) || this.editMode) return;
        if (pointer.getDistance() > 14) return;
        event.stopPropagation();
        soundEngine.unlock();
        soundEngine.playTap();
        this.onFurnitureTapped(def);
      }
    );

    sprite.on(Phaser.Input.Events.GAMEOBJECT_DRAG, (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      if (!this.editMode || def.category === 'door') return;
      this.isDraggingFurniture = true;
      const cx = Phaser.Math.Clamp(dragX, 135, HOUSE_WIDTH - 135);
      const cy = Phaser.Math.Clamp(dragY, 255, HOUSE_HEIGHT - 105);
      sprite.setPosition(cx, cy).setDepth(cy);
      if (shadow) shadow.setPosition(cx, cy + (def.shadow?.oy ?? 0)).setDepth(cy - 2);
    });

    sprite.on(Phaser.Input.Events.GAMEOBJECT_DRAG_END, () => {
      if (!this.editMode || def.category === 'door') return;
      this.isDraggingFurniture = false;
      def.x = Math.round(sprite.x);
      def.y = Math.round(sprite.y);
      this.rebuildNavColliders();
      soundEngine.playPlace();
      const dbItemId = HOUSE_DB_ITEM_MAP[def.id];
      if (dbItemId && def.decorationSlot !== undefined && def.room) {
        engineEvents.emit('decoration:moved', {
          room: def.room,
          itemId: dbItemId,
          slotIndex: def.decorationSlot,
          x: def.x,
          y: def.y,
          flipped: sprite.flipX,
        });
        // Success/error toast is emitted by saveDecorationLayout after server responds
      } else {
        engineEvents.emit('toast', {
          kind: 'info',
          text: `Đã di chuyển "${def.label}" trong phiên này.`,
        });
      }
    });

    this.furnVisuals.set(def.id, { def, sprite, shadow });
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
        cols.push({
          id: fv.def.id,
          x: fv.def.x + fv.def.collider.ox,
          y: fv.def.y + fv.def.collider.oy,
          w: fv.def.collider.w,
          h: fv.def.collider.h,
          kind: fv.def.collider.kind,
        });
      }
    }
    this.navGrid.rebuild(cols, 10, 0);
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
      if (!this.editMode) {
        this.isDraggingCam = true;
        this.dragStartX = pointer.x;
        this.dragStartY = pointer.y;
        this.camStartScrollX = this.cameras.main.scrollX;
        this.camStartScrollY = this.cameras.main.scrollY;
      }
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (this.editMode || !this.isDraggingCam || !pointer.isDown) return;
      const cam = this.cameras.main;
      const dx = (pointer.x - this.dragStartX) / cam.zoom;
      const dy = (pointer.y - this.dragStartY) / cam.zoom;
      cam.setScroll(this.camStartScrollX - dx, this.camStartScrollY - dy);
    });

    this.input.on(
      Phaser.Input.Events.POINTER_UP,
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        this.isDraggingCam = false;
        if (this.isPointerOverHud(pointer)) return;
        if (this.editMode || currentlyOver.length > 0 || pointer.getDistance() > 14) return;
        engineEvents.emit('wheel:close', undefined);
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const pet = this.getActivePet();
        if (pet) pet.walkTo(worldPt.x, worldPt.y, { playerControlled: true });
      }
    );

    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_p: Phaser.Input.Pointer, _o: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        const cam = this.cameras.main;
        cam.setZoom(Phaser.Math.Clamp(cam.zoom - dy * 0.001, this.minZoom, this.maxZoom));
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
      uiEvents.on('house:toggleEditMode', ({ enabled }) => {
        this.editMode = enabled;
        for (const fv of this.furnVisuals.values()) {
          if (fv.def.category === 'door') continue;
          if (enabled) fv.sprite.setTint(0xfff1cc);
          else fv.sprite.clearTint();
        }
        engineEvents.emit('toast', {
          kind: 'info',
          text: enabled
            ? 'Chế độ bài trí: kéo thả tự do đồ nội thất để sắp xếp!'
            : 'Đã khóa bố cục phòng.',
        });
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
          this.sendPetToFurn(pet, 'indoor_bowl', 'feed_quick');
        } else if (command === 'play') {
          this.sendPetToFurn(pet, 'indoor_ball', 'play_ball');
        } else if (command === 'sleep') {
          this.sendPetToFurn(pet, 'pet_bed_house', 'sleep_pet');
        } else if (command === 'bathe') {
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
        }
      }),
      uiEvents.on('remote:presence', ({ partners }: { partners: RemotePresenceState[] }) => {
        const p = partners.find((x) => x.scene === 'house');
        if (!this.partnerMarker) return;
        if (p) {
          this.partnerMarker.setVisible(true).setPosition(p.x, p.y);
        } else {
          this.partnerMarker.setVisible(false);
        }
      })
    );
  }

  private hydrateFurniturePositions(snap: WorldSnapshotForEngine): void {
    if (this.isDraggingFurniture || !snap.decorations?.length) return;
    let moved = false;
    for (const fv of this.furnVisuals.values()) {
      const dbItemId = HOUSE_DB_ITEM_MAP[fv.def.id];
      if (!dbItemId || fv.def.decorationSlot === undefined || !fv.def.room) continue;
      const row = snap.decorations.find(
        (d) =>
          d.room === fv.def.room &&
          d.slot_index === fv.def.decorationSlot &&
          d.item_id === dbItemId
      );
      if (!row) continue;
      const resolved = resolveFurniturePosition(row, fv.def.x, fv.def.y);
      if (resolved.hydrated && (resolved.x !== fv.def.x || resolved.y !== fv.def.y || resolved.flipped !== fv.sprite.flipX)) {
        fv.def.x = resolved.x;
        fv.def.y = resolved.y;
        fv.sprite.setPosition(resolved.x, resolved.y).setDepth(resolved.y).setFlipX(resolved.flipped);
        if (fv.shadow) {
          fv.shadow
            .setPosition(resolved.x, resolved.y + (fv.def.shadow?.oy ?? 0))
            .setDepth(resolved.y - 2);
        }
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
    if (!this.scene || !this.sys?.isActive()) return;
    soundEngine.setEnabled(snap.soundEnabled);
    this.hydrateFurniturePositions(snap);
    const spawns: ReadonlyArray<[number, number]> = [
      [480, 560],
      [580, 540],
    ];
    const currentDefs = Array.from(this.furnVisuals.values(), (fv) => fv.def);
    snap.pets.forEach((p, idx) => {
      const stats = computeDisplayPetStats(p);
      const existing = this.pets.get(p.id);
      if (existing) {
        existing.syncStats({ name: p.name, ...stats });
        return;
      }
      const [fx, fy] = spawns[idx % spawns.length]!;
      const spawn = resolvePetSpawnPosition(p, 'house', fx, fy);
      const entity = new PetEntity(this, {
        id: p.id,
        name: p.name,
        species: p.species,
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
      entity.setWorldObjects(currentDefs);
      this.pets.set(p.id, entity);
    });

    if (!this.selectedPetId && snap.pets[0]) this.selectedPetId = snap.pets[0].id;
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
      this.tweens.add({
        targets: this.warmOverlay,
        fillAlpha: this.lampWarm ? 0 : 0.34,
        duration: 300,
      });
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

  private sendPetToFurn(pet: PetEntity, furnId: string, actionId: string): void {
    const fv = this.furnVisuals.get(furnId);
    if (!fv) return;
    const tx = fv.def.x + (fv.def.interactOffset?.x ?? 0);
    const ty = fv.def.y + (fv.def.interactOffset?.y ?? 24);
    if (Math.hypot(pet.x - tx, pet.y - ty) < 42) {
      this.handleArrival(pet, actionId, furnId);
      return;
    }
    pet.walkTo(tx, ty, { playerControlled: true, onArrive: { objectId: furnId, actionId } });
  }

  private handleArrival(pet: PetEntity, actionId: string, _objectId: string): void {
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
      this.emitPetAction(pet, 'feed');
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
    const cam = this.cameras.main;
    cam.fadeOut(340, 255, 248, 242);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('YardScene', { fromHouse: true });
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
    } else {
      cam.setBounds(0, 0, HOUSE_WIDTH, HOUSE_HEIGHT);
    }
  }

  private onResize(): void {
    this.updateZoomBounds();
    if (this.cameras.main.zoom < this.minZoom) this.cameras.main.setZoom(this.minZoom);
    this.applyCameraBounds();
  }

  override update(time: number, delta: number): void {
    for (const pet of this.pets.values()) {
      pet.update(time, delta);
    }
  }

  private onShutdown(): void {
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    for (const unsub of this.unsubs) unsub();
    this.unsubs = [];
    this.pets.clear();
    this.furnVisuals.clear();
  }
}
