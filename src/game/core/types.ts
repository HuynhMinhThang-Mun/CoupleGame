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

export interface RemotePresenceState {
  userId: string;
  displayName: string;
  avatarKey: string;
  scene: 'yard' | 'house';
  x: number;
  y: number;
  activePetId?: string;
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
  partnerName: string | null;
  couple: Couple | null;
  pets: Pet[];
  farmPlots: FarmPlot[];
  farmAnimals: FarmAnimal[];
  inventories: Record<string, number>;
  decorations: Decoration[];
  items: ItemCatalog[];
  crops: CropCatalog[];
  unreadMessages: number;
  lowPerfMode: boolean;
  soundEnabled: boolean;
  factories?: import('./catalogV3').FactoryRuntimeState[];
  yardDecor?: import('./catalogV3').YardPlacedDecor[];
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
  'pet:selected': { petId: string };
  'pet:statsChanged': { pets: PetHUDState[] };
  'toast': { kind: 'success' | 'error' | 'info'; text: string };
  'modal:open': { modal: 'mailbox' | 'shop' | 'bag' | 'missions' | 'couple' | 'pet_style' | 'seed_picker' | 'food_picker' | 'furniture_picker'; targetId?: string; slotIndex?: number };
  'pet:actionRequest': { petId: string; action: PetActionType; itemId?: string | null; worldX: number; worldY: number; scene: 'yard' | 'house'; facing: FacingDir };
  'pet:positionCheckpoint': { petId: string; scene: 'yard' | 'house'; x: number; y: number; facing: FacingDir; action: PetAnimState };
  'plot:interactRequest': { plotId: string; action: 'water' | 'fertilize' | 'harvest' | 'plant' | 'unlock'; cropId?: string; plotIndex: number };
  'animal:interactRequest': { animalId: string; action: 'feed' | 'collect' };
  'decoration:moved': { room: Decoration['room']; itemId: string; slotIndex: number; x: number; y: number; flipped: boolean };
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
  'farmShop:open': { tab?: 'seeds' | 'sell' | 'animals' | 'decor' | 'factories' | 'fish' };
  'coop:open': undefined;
  'presence:update': { scene: 'yard' | 'house'; x: number; y: number };
  'bath:started': { petId: string };
}

export interface UIToEngineEvents {
  'world:snapshot': WorldSnapshotForEngine;
  'world:switchScene': { scene: 'yard' | 'house' };
  'pet:select': { petId: string };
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
  'settings:audio': { enabled: boolean };
  'settings:perf': { lowPerfMode: boolean };
  'remote:petEvent': RemotePetEvent;
  'remote:presence': { partners: RemotePresenceState[] };
}
