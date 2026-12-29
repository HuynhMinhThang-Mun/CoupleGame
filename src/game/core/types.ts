import type {
  Couple,
  Decoration,
  FarmAnimal,
  FarmPlot,
  ItemCatalog,
  CropCatalog,
  Pet,
  PetActionType,
  PetSpecies,
} from '@/types/game';

export type WorldSceneKey = 'BootScene' | 'PreloadScene' | 'YardScene' | 'HouseScene';

export type FarmToolMode =
  | 'select'
  | 'seed'
  | 'harvest'
  | 'water'
  | 'feed_poultry'
  | 'feed_cattle'
  | 'collect_egg'
  | 'collect_milk'
  | 'collect_wool'
  | 'collect_pork'
  | 'build_edit';

export type PetAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'sleep'
  | 'eat'
  | 'play'
  | 'happy'
  | 'sad'
  | 'petting'
  | 'jump'
  | 'bathe'
  | 'fish';

export type FacingDir = 'left' | 'right' | 'up' | 'down';

export type InteractableCategory =
  | 'pet_object'
  | 'home_object'
  | 'farm_object'
  | 'animal'
  | 'door'
  | 'mailbox'
  | 'fishing_dock'
  | 'factory'
  | 'decor_slot';

export interface InteractionActionDef {
  id: string;
  label: string;
  requiresPetMove: boolean;
  petAnim?: PetAnimState;
  petActionType?: PetActionType;
  requiresItemCategory?: string;
}

export interface WorldObjectDef {
  id: string;
  texture: string;
  label: string;
  category: InteractableCategory;
  x: number;
  y: number; // ground anchor (foot position for depth sorting)
  scale?: number;
  collider?: { ox: number; oy: number; w: number; h: number; kind?: 'rect' | 'ellipse' };
  interactOffset?: { x: number; y: number }; // where the pet walks to interact
  shadow?: { rx: number; ry: number; oy?: number; alpha?: number };
  actions: InteractionActionDef[];
  decorationSlot?: number;
  room?: Decoration['room'];
}

export type CoupleEmoteType = 'wave' | 'heart' | 'hug' | 'kiss' | 'blossom' | 'cheer';

export type WorldTimePhase = 'morning' | 'day' | 'sunset' | 'night';

export type CoopActivityType = 'tea_date';

export interface CoopActivityEvent {
  sessionId: string;
  type: CoopActivityType;
  action: 'invite' | 'accept' | 'decline' | 'leave' | 'complete';
  actorId: string;
  actorName: string;
  targetUserId?: string;
  scene: 'yard' | 'house';
  spotId: string;
  ts: number;
}

export interface CoupleEmoteEvent {
  actorId: string;
  actorName: string;
  emote: CoupleEmoteType;
  scene: 'yard' | 'house';
  x: number;
  y: number;
  ts: number;
}

export interface RemotePresenceState {
  userId: string;
  displayName: string;
  avatarKey: string;
  scene: 'yard' | 'house';
  x: number;
  y: number;
  facing?: FacingDir;
  activePetId?: string;
  isMoving?: boolean;
  sittingAt?: string | null;
  seq?: number;
  updatedAt: number;
}

export interface RemotePetEvent {
  petId: string;
  actorId: string;
  scene: 'yard' | 'house';
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  anim: PetAnimState;
  facing: FacingDir;
  actionId?: string;
  ts: number;
}

export interface InteractionWheelState {
  kind: 'pet' | 'object' | 'plot';
  targetId: string;
  title: string;
  subtitle?: string;
  screenX: number;
  screenY: number;
  actions: {
    id: string;
    label: string;
    badge?: string;
    disabled?: boolean;
  }[];
}

export interface WorldSnapshotForEngine {
  isDemoMode: boolean;
  userId: string;
  displayName: string;
  avatarKey?: string;
  partnerName: string | null;
  partnerAvatarKey?: string | null;
  couple: Couple | null;
  pets: Pet[];
  farmPlots: FarmPlot[];
  farmAnimals: FarmAnimal[];
  siloLevel?: number;
  barnLevel?: number;
  inventories: Record<string, number>;
  decorations: Decoration[];
  items: ItemCatalog[];
  crops: CropCatalog[];
  unreadMessages: number;
  lowPerfMode: boolean;
  soundEnabled: boolean;
  factories?: import('./catalogV3').FactoryRuntimeState[];
  yardDecor?: import('./catalogV3').YardPlacedDecor[];
  worldBuildings?: import('./placementGrid').WorldBuildingItem[];
  ordersCount?: number;
  ordersReadyCount?: number;
  partnerOnline?: boolean;
}

export interface PetHUDState {
  id: string;
  name: string;
  species: PetSpecies;
  level: number;
  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  isSleeping: boolean;
  currentAction: PetAnimState;
}

export interface EngineToUIEvents {
  'scene:changed': { scene: 'yard' | 'house' };
  'load:progress': { progress: number };
  'load:ready': { ready: true };
  'wheel:open': InteractionWheelState;
  'wheel:close': undefined;
  'pet:selected': { petId: string | null };
  'pet:statsChanged': { pets: PetHUDState[] };
  'toast': { kind: 'success' | 'error' | 'info'; text: string; replaceKey?: string };
  'modal:open': { modal: 'mailbox' | 'shop' | 'bag' | 'missions' | 'couple' | 'pet_style' | 'seed_picker' | 'food_picker' | 'furniture_picker'; targetId?: string; slotIndex?: number };
  'pet:actionRequest': { petId: string; action: PetActionType; itemId?: string | null; worldX: number; worldY: number; scene: 'yard' | 'house'; facing: FacingDir };
  'pet:positionCheckpoint': { petId: string; scene: 'yard' | 'house'; x: number; y: number; facing: FacingDir; action: PetAnimState };
  'plot:interactRequest': { plotId: string; action: 'water' | 'fertilize' | 'harvest' | 'plant' | 'unlock'; cropId?: string; plotIndex: number; silentBatch?: boolean };
  'animal:interactRequest': { animalId: string; action: 'feed' | 'collect'; feedItemId?: string; useFallbackCoins?: boolean; silentBatch?: boolean };
  'decoration:moved': { requestId: string; room: Decoration['room']; itemId: string; slotIndex: number; x: number; y: number; flipped: boolean; rotation: number };
  'house:selectedFurniture': { furnId: string; label: string; flipped: boolean; rotation: number } | null;
  'building:moved': { id: string; buildingKey: string; x: number; y: number; rotation: number; flipped: boolean };
  'building:placementResult': { placed: boolean; buildingId?: string; reason?: string };
  'building:selected': { id: string; buildingKey: string; nameVi: string; category: 'factory' | 'pen' | 'decor'; rotation: number; flipped: boolean; essential?: boolean } | null;
  'farm:toolResult': { action: 'plant' | 'harvest' | 'water' | 'feed'; count: number };
  'broadcast:petMove': RemotePetEvent;
  'broadcast:playerCursor': { x: number; y: number; scene: 'yard' | 'house' };
  'fps:update': { fps: number; renderer: string };
  'fishing:state': { phase: 'idle' | 'walking' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught' | 'missed'; fishName?: string; fishEmoji?: string };
  'fishing:catch': import('./catalogV3').RolledCatch;
  'fishing:sessionStartRequest': undefined;
  'fishing:reelRequest': { sessionId: string };
  'fishing:cancelRequest': { sessionId: string };
  'factory:open': { factoryId: import('./catalogV3').FactoryId };
  'factory:collect': { factoryId: import('./catalogV3').FactoryId };
  'decor:slotTapped': { slotIndex: number };
  'orders:open': undefined;
  'farmShop:open': { tab?: 'seeds' | 'sell' | 'animals' | 'decor' | 'factories' | 'fish' | 'care' };
  'station:open': { kind: 'farm' | 'pen'; penId?: string };
  'storage:open': undefined;
  'coop:open': undefined;
  'presence:update': {
    scene: 'yard' | 'house';
    x: number;
    y: number;
    facing?: FacingDir;
    isMoving?: boolean;
    sittingAt?: string | null;
    seq?: number;
  };
  'bath:started': { petId: string };
  'couple:emoteLocal': CoupleEmoteEvent;
  'couple:duoBurst': { scene: 'yard' | 'house'; emote: CoupleEmoteType; partnerName: string };
  'coop:activityLocal': CoopActivityEvent;
  'coop:activityState': {
    phase: 'idle' | 'inviting' | 'invited' | 'active' | 'completed';
    sessionId: string | null;
    spotId: string;
    partnerName: string;
    remainingSec: number;
    isHost: boolean;
  };
  'world:timeChanged': {
    phase: WorldTimePhase;
    labelVi: string;
    emoji: string;
    progress: number;
  };
}

export interface UIToEngineEvents {
  'world:snapshot': WorldSnapshotForEngine;
  'world:switchScene': { scene: 'yard' | 'house' };
  'pet:select': { petId: string | null };
  'pet:command': { petId: string; command: 'feed' | 'water' | 'play' | 'sleep' | 'pet' | 'bathe' | 'scratch' | 'wander' | 'fish'; itemId?: string | null };
  'fishing:start': { petId?: string };
  'fishing:reel': undefined;
  'fishing:cancel': undefined;
  'fishing:sessionReady': { sessionId: string; biteDelayMs: number };
  'fishing:sessionFailed': { message?: string };
  'fishing:serverResult': { missed: boolean; rolled?: import('./catalogV3').RolledCatch };
  'truck:deliver': { orderId?: string };
  'coop:synergyBurst': { plotIndex: number };
  'plot:plantSelected': { plotId: string; cropId: string };
  'camera:zoom': { delta: number; absolute?: number };
  'camera:reset': undefined;
  'house:toggleEditMode': { enabled: boolean };
  'house:placeFurniture': { itemId: string; slotIndex?: number };
  'house:transformSelected': { flip?: boolean; rotateDelta?: number; reset?: boolean };
  'decoration:saveResult': { requestId: string; ok: boolean; decoration?: Decoration; error?: string };
  'farm:setTool': { tool: FarmToolMode; cropId?: string };
  'pet:focus': { petId: string; careAction?: 'feed' | 'bathe' | 'sleep' };
  'farm:focusPlot': { plotId?: string; plotIndex?: number };
  'pen:focus': { penId?: string; animalId?: string };
  'factory:focus': { factoryId: import('./catalogV3').FactoryId };
  'world:toggleBuildEdit': { enabled: boolean };
  'world:startPlacement': { buildingId: string };
  'world:cancelPlacement': undefined;
  'world:confirmPlacement': undefined;
  'world:rotateActive': { flip?: boolean };
  'world:storeActive': { buildingId?: string };
  'settings:audio': { enabled: boolean };
  'settings:perf': { lowPerfMode: boolean; tier?: 'high' | 'medium' | 'low' };
  'settings:theme': { dark: boolean };
  'remote:petEvent': RemotePetEvent;
  'remote:presence': { partners: RemotePresenceState[] };
  'remote:coupleEmote': CoupleEmoteEvent;
  'couple:sendEmote': { emote: CoupleEmoteType };
  'remote:coopActivity': CoopActivityEvent;
  'coop:startTeaDate': undefined;
  'coop:respondTeaDate': { accept: boolean };
  'coop:leaveTeaDate': undefined;
  'world:setTimeOverride': { phase: WorldTimePhase | null };
}
