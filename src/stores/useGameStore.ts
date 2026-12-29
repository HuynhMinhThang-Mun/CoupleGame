import { create } from 'zustand';
import type { RealtimeChannel, Session, User } from '@supabase/supabase-js';
import { formatErrorVi, getSupabase, isMissingRpcError, isNetworkError, isSupabaseConfigured } from '@/lib/supabase';
import {
  clearOfflineQueueForUser,
  clearSnapshotsAndMeta,
  enqueueOfflineMutation,
  getMeta,
  getOfflineQueue,
  loadSnapshotCache,
  removeOfflineMutation,
  saveSnapshotCache,
  setMeta,
  updateOfflineMutation,
} from '@/lib/db';
import { createIdempotencyKey } from '@/lib/idempotency';
import { parseServerUtcMs, syncServerTime } from '@/lib/serverTime';
import { isOnline, safeStorageGet, safeStorageSet, triggerHaptic } from '@/platform/adapter';
import { resolveNotificationTarget, type ResolvedNotificationTarget } from '@/lib/notifications';
import { deactivateWebPushOnSignOut } from '@/lib/push';
import type {
  Achievement,
  AppNotification,
  AppTab,
  BootstrapPayload,
  Building,
  Couple,
  CoupleMember,
  CoupleQuestion,
  CropCatalog,
  DailyMission,
  Decoration,
  DiaryEntry,
  Farm,
  FarmAnimal,
  FarmFactoryRow,
  FarmPlot,
  NotificationNavigationRequest,
  FactoryJobRow,
  FishCollectionRow,
  GameEventRow,
  InventoryItem,
  ItemCatalog,
  LoveMessage,
  MoodEntry,
  MoodKey,
  OfflineMutation,
  OrderItem,
  Pet,
  PetActionType,
  PetSpecies,
  Profile,
  QuestionAnswer,
  RecipeCatalog,
  SharedMemoryRow,
  ToastMessage,
  WorldBuildingRow,
} from '@/types/game';
import { clearLatestWorldSnapshot, uiEvents } from '@/game/core/eventBus';
import { FISH_CATALOG, type RolledCatch } from '@/game/core/catalogV3';
import type {
  CoopActivityEvent,
  CoupleEmoteEvent,
  CoupleEmoteType,
  FacingDir,
  RemotePetEvent,
  RemotePresenceState,
} from '@/game/core/types';

export type SyncStatus = 'idle' | 'syncing' | 'live' | 'offline' | 'error';
export type ThemeMode = 'system' | 'light' | 'dark';

interface GameStoreState {
  // Connection & App
  configured: boolean;
  initialized: boolean;
  online: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  activeTab: AppTab;
  themeMode: ThemeMode;
  toasts: ToastMessage[];
  pendingKeys: Record<string, string>; // key -> labelVi
  offlineQueue: OfflineMutation[];

  // Auth
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  authLoading: boolean;
  coupleLoading: boolean;
  passwordRecovery: boolean;

  // World Snapshot
  couple: Couple | null;
  members: CoupleMember[];
  pets: Pet[];
  farm: Farm | null;
  farmPlots: FarmPlot[];
  farmAnimals: FarmAnimal[];
  farmFactories: FarmFactoryRow[];
  factoryJobs: FactoryJobRow[];
  fishCollection: FishCollectionRow[];
  sharedMemories: SharedMemoryRow[];
  recentEvents: GameEventRow[];
  worldBuildings: WorldBuildingRow[];
  partnerOnline: boolean;
  inventories: Record<string, number>;
  orders: OrderItem[];
  buildings: Building[];
  decorations: Decoration[];
  missions: DailyMission[];
  achievements: Achievement[];
  moods: MoodEntry[];
  messages: LoveMessage[];
  diaries: DiaryEntry[];
  questionAnswers: QuestionAnswer[];
  notifications: AppNotification[];
  focusPetRequest: { petId: string; careAction?: 'feed' | 'bathe' | 'sleep'; ts: number } | null;
  notificationNavRequest: NotificationNavigationRequest | null;

  // Catalog
  itemsById: Record<string, ItemCatalog>;
  items: ItemCatalog[];
  cropsById: Record<string, CropCatalog>;
  crops: CropCatalog[];
  recipes: RecipeCatalog[];
  questions: CoupleQuestion[];

  // Internal
  _channel: RealtimeChannel | null;
  demoMode: boolean;

  // Actions
  setActiveTab: (tab: AppTab) => void;
  setDemoMode: (val: boolean) => void;
  broadcastPetMove: (evt: RemotePetEvent) => void;
  broadcastCoupleEmote: (emote: CoupleEmoteType, scene: 'yard' | 'house', x: number, y: number) => void;
  broadcastCoopActivity: (evt: CoopActivityEvent) => void;
  broadcastPresence: (
    scene: 'yard' | 'house',
    x: number,
    y: number,
    meta?: { facing?: FacingDir; isMoving?: boolean; sittingAt?: string | null; seq?: number }
  ) => void;
  savePetWorldPosition: (petId: string, scene: 'yard' | 'house', x: number, y: number, facing: string, action: string) => Promise<{ ok: boolean; error?: string }>;
  saveDecorationLayout: (room: Decoration['room'], itemId: string, slotIndex: number, x: number, y: number, flipped: boolean, rotation?: number) => Promise<{ ok: boolean; decoration?: Decoration; error?: string }>;
  buyWorldBuilding: (buildingKey: string) => Promise<{ ok: boolean; building?: WorldBuildingRow; error?: string }>;
  placeWorldBuilding: (buildingId: string, x: number, y: number, rotation: number, flipped: boolean) => Promise<{ ok: boolean; building?: WorldBuildingRow; error?: string }>;
  storeWorldBuilding: (buildingId: string) => Promise<{ ok: boolean; error?: string }>;
  setThemeMode: (mode: ThemeMode) => void;
  pushToast: (kind: ToastMessage['kind'], text: string, replaceKey?: string) => void;
  dismissToast: (id: string) => void;
  clearToasts: (prefix?: string) => void;
  setOnline: (val: boolean) => void;

  // Lifecycle & Auth
  initialize: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    avatarKey: string
  ) => Promise<{ ok: boolean; error?: string; needsConfirm?: boolean }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  dismissPasswordRecovery: () => void;
  signOut: (options?: { clearQueue?: boolean }) => Promise<void>;
  getPendingOfflineCount: () => number;
  updateProfile: (patch: Partial<Pick<Profile, 'display_name' | 'avatar_key' | 'bio'>>) => Promise<boolean>;

  // Couple Linking
  createCoupleSpace: (name: string, loveStartDate: string) => Promise<{ ok: boolean; error?: string }>;
  generateInviteCode: () => Promise<{ ok: boolean; code?: string; expiresAt?: string; error?: string }>;
  joinByInviteCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  confirmPartner: (accept: boolean) => Promise<{ ok: boolean; error?: string }>;
  deleteCoupleSpace: (confirmText: string) => Promise<{ ok: boolean; error?: string }>;
  leaveCoupleSpace: () => Promise<{ ok: boolean; error?: string }>;

  // Sync & Queue
  refreshBootstrap: (coupleId?: string, silent?: boolean) => Promise<void>;
  flushOfflineQueue: () => Promise<void>;
  subscribeRealtime: (coupleId: string) => void;
  unsubscribeRealtime: () => void;

  // Core RPC executor (idempotent + offline queue safe)
  runRpc: (
    rpcName: string,
    args: Record<string, unknown>,
    options: { labelVi: string; queueIfOffline?: boolean; pendingKey?: string; idempotencyKey?: string }
  ) => Promise<{ ok: boolean; data?: Record<string, unknown>; queued?: boolean; error?: string }>;

  // Gameplay Actions
  adoptPet: (species: PetSpecies, name: string, colorVariant: string) => Promise<boolean>;
  petAction: (petId: string, action: PetActionType, itemId?: string | null) => Promise<boolean>;
  stylePet: (petId: string, patch: { name?: string; color_variant?: string; accessory?: string }) => Promise<boolean>;
  unlockPlot: (plotIndex: number) => Promise<boolean>;
  plantCrop: (plotId: string, cropId: string) => Promise<boolean>;
  tendPlot: (plotId: string, action: 'water' | 'fertilize') => Promise<boolean>;
  harvestPlot: (plotId: string) => Promise<boolean>;
  buyItem: (itemId: string, qty?: number) => Promise<boolean>;
  sellItem: (itemId: string, qty?: number) => Promise<boolean>;
  craftRecipe: (recipeId: string) => Promise<boolean>;
  fulfillOrder: (orderId: string) => Promise<boolean>;
  buyAnimal: (species: FarmAnimal['species'], name: string) => Promise<boolean>;
  interactAnimal: (animalId: string, action: 'feed' | 'collect', feedItemId?: string) => Promise<boolean>;
  upgradeBuilding: (buildingType: Building['building_type']) => Promise<boolean>;
  placeDecoration: (itemId: string, room: Decoration['room'], slotIndex: number) => Promise<boolean>;
  buildFactory: (factoryId: FarmFactoryRow['factory_id']) => Promise<boolean>;
  upgradeFactorySlots: (factoryId: FarmFactoryRow['factory_id']) => Promise<boolean>;
  startFactoryJob: (factoryId: FarmFactoryRow['factory_id'], recipeId: string) => Promise<boolean>;
  collectFactoryJob: (jobId: string) => Promise<boolean>;
  startFishingSession: () => Promise<{ ok: boolean; sessionId?: string; biteDelayMs?: number; error?: string }>;
  reelFishingSession: (sessionId: string) => Promise<{ ok: boolean; missed?: boolean; rolled?: RolledCatch; error?: string }>;
  cancelFishingSession: (sessionId: string) => Promise<void>;
  placeYardDecor: (decorId: string, slotIndex: number) => Promise<boolean>;
  dailyCheckIn: () => Promise<boolean>;
  claimMission: (missionId: string) => Promise<boolean>;
  startMinigameSession: (gameKey: 'memory_match' | 'harvest_catch' | 'love_quiz') => Promise<{
    ok: boolean;
    sessionId?: string;
    cardCount?: number;
    rewardPlaysRemaining?: number;
    error?: string;
  }>;
  flipMemoryPair: (sessionId: string, firstIndex: number, secondIndex: number) => Promise<{
    ok: boolean;
    matched?: boolean;
    firstIcon?: string;
    secondIcon?: string;
    movesCount?: number;
    matchedIndices?: number[];
    completed?: boolean;
    score?: number;
    coinsAwarded?: number;
    error?: string;
  }>;

  // Couple Space direct RLS actions
  setMood: (moodKey: MoodKey, note: string) => Promise<boolean>;
  sendLoveMessage: (body: string, stamp?: string) => Promise<boolean>;
  markMessagesRead: () => Promise<void>;
  createDiary: (entry: { title: string; content: string; mood_key: string; memory_date: string }) => Promise<boolean>;
  deleteDiary: (id: string) => Promise<boolean>;
  answerQuestion: (questionId: string, answer: string) => Promise<boolean>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  buyFishingRod: () => Promise<boolean>;
  buyBathSponge: () => Promise<boolean>;
  upgradeStorage: (storageType: 'silo' | 'barn') => Promise<boolean>;
  syncPetCareAlerts: () => Promise<void>;
  requestFocusPet: (petId: string, careAction?: 'feed' | 'bathe' | 'sleep') => void;
  clearFocusPetRequest: () => void;
  applyResolvedNotificationTarget: (target: ResolvedNotificationTarget) => void;
  navigateFromNotification: (notif: AppNotification) => void;
  clearNotificationNavRequest: () => void;
}

const THEME_KEY = 'tg-theme-mode';

function applyThemeClass(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
}

function indexInventories(list: InventoryItem[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const row of list) {
    if (row.quantity > 0) map[row.item_id] = row.quantity;
  }
  return map;
}

function filterObsoleteNotifications(
  notifications: AppNotification[],
  members: CoupleMember[]
): AppNotification[] {
  const coupleComplete = members.filter((m) => m.status === 'active').length >= 2;
  if (!coupleComplete) return notifications;
  return notifications.map((n) =>
    n.kind === 'partner_join_requested' && !n.is_read ? { ...n, is_read: true } : n
  );
}

function applySnapshotToState(payload: BootstrapPayload, syncClock = true) {
  if (syncClock) {
    syncServerTime(payload.server_time);
  }
  const itemsById: Record<string, ItemCatalog> = {};
  for (const item of payload.catalog.items) itemsById[item.id] = item;
  const cropsById: Record<string, CropCatalog> = {};
  for (const crop of payload.catalog.crops) cropsById[crop.id] = crop;
  const members = payload.members ?? [];
  const notifications = filterObsoleteNotifications(payload.notifications ?? [], members);

  return {
    couple: payload.couple,
    members,
    pets: payload.pets ?? [],
    farm: payload.farm ?? null,
    farmPlots: payload.farm_plots ?? [],
    farmAnimals: payload.farm_animals ?? [],
    farmFactories: payload.farm_factories ?? [],
    factoryJobs: payload.factory_jobs ?? [],
    fishCollection: payload.fish_collection ?? [],
    sharedMemories: payload.shared_memories ?? [],
    recentEvents: payload.recent_events ?? [],
    worldBuildings: payload.world_buildings ?? [],
    inventories: indexInventories(payload.inventories ?? []),
    orders: payload.orders ?? [],
    buildings: payload.buildings ?? [],
    decorations: payload.decorations ?? [],
    missions: payload.missions ?? [],
    achievements: payload.achievements ?? [],
    moods: payload.moods ?? [],
    messages: payload.messages ?? [],
    diaries: payload.diaries ?? [],
    questionAnswers: payload.question_answers ?? [],
    notifications,
    items: payload.catalog.items ?? [],
    itemsById,
    crops: payload.catalog.crops ?? [],
    cropsById,
    recipes: payload.catalog.recipes ?? [],
    questions: payload.catalog.questions ?? [],
    lastSyncedAt: payload.server_time,
  };
}

let authUnsubscribe: (() => void) | null = null;
let themeMqCleanup: (() => void) | null = null;
let ordersRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let presenceTrackTimer: ReturnType<typeof setTimeout> | null = null;
let partnerStaleTimer: ReturnType<typeof setTimeout> | null = null;
let lastPresenceTrackAt = 0;
let lastPresenceTrackSig = '';
let lastPosBroadcastAt = 0;
let channelSubscribed = false;
const PRESENCE_MIN_INTERVAL_MS = 2600;
const POS_BROADCAST_MIN_INTERVAL_MS = 160;
const PARTNER_STALE_TIMEOUT_MS = 45_000;
const DEFAULT_PRESENCE = {
  scene: 'yard' as const,
  x: 665,
  y: 575,
  seq: 0,
};
let lastKnownPresence: {
  scene: 'yard' | 'house';
  x: number;
  y: number;
  facing?: FacingDir;
  isMoving?: boolean;
  sittingAt?: string | null;
  seq?: number;
} = { ...DEFAULT_PRESENCE };
let flushingQueue = false;

export const useGameStore = create<GameStoreState>((set, get) => ({
  configured: isSupabaseConfigured,
  initialized: false,
  online: isOnline(),
  syncStatus: isOnline() ? 'idle' : 'offline',
  lastSyncedAt: null,
  activeTab: 'world',
  themeMode: ((safeStorageGet(THEME_KEY) as ThemeMode | null) ?? 'system'),
  toasts: [],
  pendingKeys: {},
  offlineQueue: [],

  session: null,
  user: null,
  profile: null,
  authLoading: false,
  coupleLoading: false,
  passwordRecovery: false,

  couple: null,
  members: [],
  pets: [],
  farm: null,
  farmPlots: [],
  farmAnimals: [],
  farmFactories: [],
  factoryJobs: [],
  fishCollection: [],
  sharedMemories: [],
  recentEvents: [],
  worldBuildings: [],
  partnerOnline: false,
  inventories: {},
  orders: [],
  buildings: [],
  decorations: [],
  missions: [],
  achievements: [],
  moods: [],
  messages: [],
  diaries: [],
  questionAnswers: [],
  notifications: [],
  focusPetRequest: null,
  notificationNavRequest: null,

  itemsById: {},
  items: [],
  cropsById: {},
  crops: [],
  recipes: [],
  questions: [],

  _channel: null,
  demoMode: false,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setDemoMode: (val) => set({ demoMode: val }),

  broadcastPetMove: (evt) => {
    const ch = get()._channel;
    if (!ch || !channelSubscribed || get().demoMode) return;
    void ch.send({ type: 'broadcast', event: 'pet_move', payload: evt });
  },

  broadcastCoupleEmote: (emote, scene, x, y) => {
    const ch = get()._channel;
    const u = get().user;
    if (!ch || !channelSubscribed || !u || get().demoMode) return;
    const payload: CoupleEmoteEvent = {
      actorId: u.id,
      actorName: get().profile?.display_name ?? 'Người yêu',
      emote,
      scene,
      x: Math.round(x),
      y: Math.round(y),
      ts: Date.now(),
    };
    void ch.send({ type: 'broadcast', event: 'couple_emote', payload });
  },

  broadcastCoopActivity: (evt) => {
    const ch = get()._channel;
    if (!ch || !channelSubscribed || get().demoMode) return;
    void ch.send({ type: 'broadcast', event: 'coop_activity', payload: evt });
  },

  broadcastPresence: (scene, x, y, meta) => {
    const nextSeq = meta?.seq ?? (lastKnownPresence.seq ?? 0) + 1;
    lastKnownPresence = {
      scene,
      x: Math.round(x),
      y: Math.round(y),
      facing: meta?.facing ?? lastKnownPresence.facing,
      isMoving: meta?.isMoving ?? false,
      sittingAt: meta?.sittingAt !== undefined ? meta.sittingAt : lastKnownPresence.sittingAt ?? null,
      seq: nextSeq,
    };
    const ch = get()._channel;
    const u = get().user;
    if (!ch || !channelSubscribed || !u || get().demoMode) return;

    const payload: RemotePresenceState = {
      userId: u.id,
      displayName: get().profile?.display_name ?? 'Người yêu',
      avatarKey: get().profile?.avatar_key ?? 'bunny_peach',
      scene: lastKnownPresence.scene,
      x: lastKnownPresence.x,
      y: lastKnownPresence.y,
      facing: lastKnownPresence.facing,
      isMoving: lastKnownPresence.isMoving,
      sittingAt: lastKnownPresence.sittingAt,
      seq: lastKnownPresence.seq,
      updatedAt: Date.now(),
    };

    // Fast ephemeral broadcast for crisp movement updates without exhausting Presence rate limits
    const now = Date.now();
    if (now - lastPosBroadcastAt >= POS_BROADCAST_MIN_INTERVAL_MS) {
      lastPosBroadcastAt = now;
      void ch.send({ type: 'broadcast', event: 'player_pos', payload });
    }

    // Throttle & dedupe ch.track() strictly to prevent "Client presence rate limit exceeded"
    const sig = `${payload.scene}|${Math.round(payload.x / 8)}|${Math.round(payload.y / 8)}|${payload.facing ?? ''}|${payload.isMoving ? 1 : 0}|${payload.sittingAt ?? ''}`;
    const unchanged = sig === lastPresenceTrackSig && now - lastPresenceTrackAt < 24_000;
    if (unchanged && lastPresenceTrackAt > 0) return;

    const flushTrack = () => {
      presenceTrackTimer = null;
      const curCh = get()._channel;
      const curU = get().user;
      if (!curCh || !curU || !channelSubscribed || get().demoMode) return;
      const latestPayload: RemotePresenceState = {
        userId: curU.id,
        displayName: get().profile?.display_name ?? 'Người yêu',
        avatarKey: get().profile?.avatar_key ?? 'bunny_peach',
        scene: lastKnownPresence.scene,
        x: lastKnownPresence.x,
        y: lastKnownPresence.y,
        facing: lastKnownPresence.facing,
        isMoving: lastKnownPresence.isMoving,
        sittingAt: lastKnownPresence.sittingAt,
        seq: lastKnownPresence.seq,
        updatedAt: Date.now(),
      };
      const latestSig = `${latestPayload.scene}|${Math.round(latestPayload.x / 8)}|${Math.round(latestPayload.y / 8)}|${latestPayload.facing ?? ''}|${latestPayload.isMoving ? 1 : 0}|${latestPayload.sittingAt ?? ''}`;
      lastPresenceTrackAt = Date.now();
      lastPresenceTrackSig = latestSig;
      void curCh.track(latestPayload);
    };

    const elapsed = now - lastPresenceTrackAt;
    if (elapsed >= PRESENCE_MIN_INTERVAL_MS) {
      if (presenceTrackTimer) {
        clearTimeout(presenceTrackTimer);
        presenceTrackTimer = null;
      }
      flushTrack();
    } else if (!presenceTrackTimer) {
      presenceTrackTimer = setTimeout(flushTrack, PRESENCE_MIN_INTERVAL_MS - elapsed);
    }
  },

  savePetWorldPosition: async (petId, scene, x, y, facing, action) => {
    const sb = getSupabase();
    if (!sb || get().demoMode) return { ok: false, error: 'Offline' };
    // Optimistically keep local Zustand pets consistent so scene transitions never spawn stale coords!
    set((s) => ({
      pets: s.pets.map((p) =>
        p.id === petId
          ? {
              ...p,
              world_scene: scene,
              world_x: x,
              world_y: y,
              facing: (facing === 'left' || facing === 'right' || facing === 'up' || facing === 'down' ? facing : p.facing) as Pet['facing'],
              current_action: action,
            }
          : p
      ),
    }));
    if (!isOnline()) return { ok: false, error: 'Offline' };
    try {
      const { data, error } = await sb.rpc('save_pet_world_position', {
        p_pet_id: petId,
        p_world_scene: scene,
        p_world_x: x,
        p_world_y: y,
        p_facing: facing,
        p_current_action: action,
      });
      if (error) {
        if (!isMissingRpcError(error) && !isNetworkError(error)) {
          console.warn('[savePetWorldPosition]', error.message);
        }
        return { ok: false, error: formatErrorVi(error) };
      }
      const savedPet = (data as { pet?: Pet } | null)?.pet;
      if (savedPet?.id) {
        set((s) => ({
          pets: s.pets.map((p) => (p.id === savedPet.id ? savedPet : p)),
        }));
      }
      return { ok: true };
    } catch (err) {
      if (!isNetworkError(err)) {
        console.warn('[savePetWorldPosition]', err);
      }
      return { ok: false, error: formatErrorVi(err) };
    }
  },

  saveDecorationLayout: async (room, itemId, slotIndex, x, y, flipped, rotation = 0) => {
    const cid = get().couple?.id;
    const sb = getSupabase();
    if (!sb || !cid || !isOnline() || get().demoMode) {
      const msg = 'Cần kết nối mạng để lưu vị trí nội thất lên máy chủ.';
      get().pushToast('error', msg);
      return { ok: false, error: msg };
    }
    try {
      const { data, error } = await sb.rpc('save_decoration_layout', {
        p_couple_id: cid,
        p_room: room,
        p_item_id: itemId,
        p_slot_index: slotIndex,
        p_pos_x: x,
        p_pos_y: y,
        p_flipped: flipped,
        p_rotation: rotation,
        p_idempotency_key: createIdempotencyKey('deco_layout'),
      });
      if (error) {
        const msg = formatErrorVi(error);
        get().pushToast('error', msg);
        return { ok: false, error: msg };
      }
      const payload = (data ?? {}) as {
        decoration?: Decoration;
        item_id?: string | null;
        item_qty?: number | null;
        refunded_item_id?: string | null;
        refunded_item_qty?: number | null;
      };
      if (payload.decoration) {
        const d = payload.decoration;
        set((s) => {
          const idx = s.decorations.findIndex((row) => row.room === d.room && row.slot_index === d.slot_index);
          const list = [...s.decorations];
          if (idx >= 0) list[idx] = d;
          else list.push(d);
          const nextInv = { ...s.inventories };
          if (typeof payload.item_id === 'string' && typeof payload.item_qty === 'number') {
            if (payload.item_qty > 0) nextInv[payload.item_id] = payload.item_qty;
            else delete nextInv[payload.item_id];
          }
          if (typeof payload.refunded_item_id === 'string' && typeof payload.refunded_item_qty === 'number') {
            if (payload.refunded_item_qty > 0) nextInv[payload.refunded_item_id] = payload.refunded_item_qty;
            else delete nextInv[payload.refunded_item_id];
          }
          return { decorations: list, inventories: nextInv };
        });
      }
      get().pushToast('success', 'Đã lưu bố cục nội thất lên máy chủ!');
      return { ok: true, decoration: payload.decoration };
    } catch (err) {
      const msg = formatErrorVi(err);
      get().pushToast('error', msg);
      return { ok: false, error: msg };
    }
  },

  buyWorldBuilding: async (buildingKey) => {
    const cid = get().couple?.id;
    if (!cid) return { ok: false, error: 'Chưa có không gian cặp đôi.' };
    const res = await get().runRpc(
      'buy_world_building',
      { p_couple_id: cid, p_building_key: buildingKey },
      { labelVi: 'Mua công trình', pendingKey: `buy_wb:${buildingKey}` }
    );
    if (!res.ok) return { ok: false, error: res.error };
    const building = res.data?.building as WorldBuildingRow | undefined;
    if (building) {
      set((s) => ({
        worldBuildings: [...s.worldBuildings.filter((b) => b.id !== building.id), building],
      }));
    }
    get().pushToast('success', 'Đã mua công trình! Mở Kho xây dựng để đặt vào vườn.');
    return { ok: true, building };
  },

  placeWorldBuilding: async (buildingId, x, y, rotation, flipped) => {
    const cid = get().couple?.id;
    if (!cid) return { ok: false, error: 'Chưa có không gian cặp đôi.' };
    const res = await get().runRpc(
      'place_world_building',
      {
        p_couple_id: cid,
        p_building_id: buildingId,
        p_world_x: x,
        p_world_y: y,
        p_rotation: rotation,
        p_flipped: flipped,
      },
      { labelVi: 'Đặt công trình', pendingKey: `place_wb:${buildingId}` }
    );
    if (!res.ok) return { ok: false, error: res.error };
    const building = res.data?.building as WorldBuildingRow | undefined;
    if (building) {
      set((s) => ({
        worldBuildings: [...s.worldBuildings.filter((b) => b.id !== building.id), building],
      }));
    }
    get().pushToast('success', 'Đã lưu vị trí công trình lên máy chủ!');
    return { ok: true, building };
  },

  storeWorldBuilding: async (buildingId) => {
    const cid = get().couple?.id;
    if (!cid) return { ok: false, error: 'Chưa có không gian cặp đôi.' };
    const res = await get().runRpc(
      'store_world_building',
      { p_couple_id: cid, p_building_id: buildingId },
      { labelVi: 'Cất công trình vào kho', pendingKey: `store_wb:${buildingId}` }
    );
    if (!res.ok) return { ok: false, error: res.error };
    const building = res.data?.building as WorldBuildingRow | undefined;
    if (building) {
      set((s) => ({
        worldBuildings: [...s.worldBuildings.filter((b) => b.id !== building.id), building],
      }));
    }
    get().pushToast('info', 'Đã cất công trình vào Kho xây dựng.');
    return { ok: true };
  },

  setThemeMode: (mode) => {
    safeStorageSet(THEME_KEY, mode);
    applyThemeClass(mode);
    set({ themeMode: mode });
  },

  pushToast: (kind, text, replaceKey) => {
    const id = replaceKey ? `toast:${replaceKey}` : createIdempotencyKey('toast');
    set((s) => {
      const filtered = replaceKey
        ? s.toasts.filter((t) => t.id !== id)
        : s.toasts.filter((t) => t.text !== text);
      return { toasts: [...filtered.slice(-2), { id, kind, text }] };
    });
    setTimeout(() => {
      get().dismissToast(id);
    }, kind === 'error' ? 4200 : 2800);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  clearToasts: (prefix) =>
    set((s) => ({
      toasts: prefix ? s.toasts.filter((t) => !t.id.startsWith(prefix)) : [],
    })),

  setOnline: (val) => {
    set((s) => ({
      online: val,
      syncStatus: val ? 'syncing' : 'offline',
      partnerOnline: val ? s.partnerOnline : false,
    }));
    if (val) {
      const sb = getSupabase();
      if (sb) {
        sb.auth.getSession().then(({ data }) => {
          if (data.session) {
            set({ session: data.session, user: data.session.user });
          }
        }).catch(() => {});
      }
      const cid = get().couple?.id;
      const ch = get()._channel;
      if (cid && (!ch || ch.state !== 'joined')) {
        get().subscribeRealtime(cid);
      }
      void get().flushOfflineQueue().then(() => {
        const activeCid = get().couple?.id;
        if (activeCid) void get().refreshBootstrap(activeCid, true);
      });
    }
  },

  initialize: async () => {
    applyThemeClass(get().themeMode);
    if (typeof window !== 'undefined' && window.matchMedia) {
      themeMqCleanup?.();
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onThemeChange = () => {
        if (get().themeMode === 'system') applyThemeClass('system');
      };
      mq.addEventListener?.('change', onThemeChange);
      themeMqCleanup = () => mq.removeEventListener?.('change', onThemeChange);
    }

    // Load offline queue immediately
    const queue = await getOfflineQueue().catch(() => []);
    set({ offlineQueue: queue });

    const sb = getSupabase();
    if (!sb) {
      set({ configured: false, initialized: true, syncStatus: 'idle' });
      return;
    }

    // Subscribe to auth state changes (NEVER clear couple/cache on transient network error)
    authUnsubscribe?.();
    const { data: listener } = sb.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        get().unsubscribeRealtime();
        clearLatestWorldSnapshot();
        set({
          session: null,
          user: null,
          profile: null,
          couple: null,
          members: [],
          pets: [],
          farm: null,
          farmPlots: [],
          farmAnimals: [],
          farmFactories: [],
          factoryJobs: [],
          fishCollection: [],
          sharedMemories: [],
          recentEvents: [],
          worldBuildings: [],
          partnerOnline: false,
          inventories: {},
          orders: [],
          buildings: [],
          decorations: [],
          missions: [],
          achievements: [],
          moods: [],
          messages: [],
          diaries: [],
          questionAnswers: [],
          notifications: [],
          syncStatus: 'idle',
        });
        return;
      }

      if (event === 'PASSWORD_RECOVERY') {
        set({ passwordRecovery: true });
      }

      if (session) {
        set({ session, user: session.user });
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          const cid = get().couple?.id;
          const ch = get()._channel;
          const needsSubscribe = !ch || ch.state !== 'joined';
          if (cid && get().online && needsSubscribe) {
            get().subscribeRealtime(cid);
          }
        }
      }
    });
    authUnsubscribe = () => listener.subscription.unsubscribe();

    try {
      const { data } = await sb.auth.getSession();
      const session = data.session;
      if (!session) {
        set({ initialized: true, session: null, user: null });
        return;
      }

      set({ session, user: session.user });

      // Step 1: Hydrate cached couple snapshot from IndexedDB ONLY if it belongs to this user
      const [cachedCoupleId, cachedOwnerId] = await Promise.all([
        getMeta('last_couple_id').catch(() => null),
        getMeta('last_user_id').catch(() => null),
      ]);
      if (cachedCoupleId && (!cachedOwnerId || cachedOwnerId === session.user.id)) {
        const cached = await loadSnapshotCache(cachedCoupleId).catch(() => null);
        const belongsToUser =
          cached?.payload?.members?.some((m) => m.user_id === session.user.id) ?? false;
        if (cached && belongsToUser) {
          // NEVER sync server clock from a stale IndexedDB cache snapshot!
          set({ ...applySnapshotToState(cached.payload, false), initialized: true });
        }
      }

      // Step 2: Reconcile authoritatively with server if online
      if (isOnline()) {
        const { data: prof } = await sb
          .from('profiles')
          .select('id, display_name, avatar_key, bio, birthday, theme_pref')
          .eq('id', session.user.id)
          .maybeSingle();
        if (prof) set({ profile: prof as Profile });

        const { data: memberRow } = await sb
          .from('couple_members')
          .select('couple_id, status')
          .eq('user_id', session.user.id)
          .in('status', ['pending_confirm', 'active'])
          .maybeSingle();

        if (memberRow?.couple_id) {
          await Promise.all([
            setMeta('last_couple_id', memberRow.couple_id),
            setMeta('last_user_id', session.user.id),
          ]);
          await get().refreshBootstrap(memberRow.couple_id, true);
          get().subscribeRealtime(memberRow.couple_id);
          void get().flushOfflineQueue();
        } else {
          set({ couple: null, syncStatus: 'idle' });
        }
      } else {
        set({ syncStatus: 'offline' });
      }
    } catch (err) {
      // Never wipe session or logout on transient network failures!
      if (isNetworkError(err)) {
        set({ syncStatus: 'offline' });
      } else {
        set({ syncStatus: 'error' });
      }
    } finally {
      set({ initialized: true });
    }
  },

  signIn: async (email, password) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    set({ authLoading: true });
    try {
      const { data, error } = await sb.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { ok: false, error: formatErrorVi(error) };
      set({ session: data.session, user: data.user });
      await get().initialize();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ authLoading: false });
    }
  },

  signUp: async (email, password, displayName, avatarKey) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    set({ authLoading: true });
    try {
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { display_name: displayName.trim(), avatar_key: avatarKey },
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });
      if (error) return { ok: false, error: formatErrorVi(error) };
      if (!data.session) {
        return { ok: true, needsConfirm: true };
      }
      set({ session: data.session, user: data.user });
      await get().initialize();
      return { ok: true, needsConfirm: false };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ authLoading: false });
    }
  },

  sendPasswordReset: async (email) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    set({ authLoading: true });
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + window.location.pathname,
      });
      if (error) return { ok: false, error: formatErrorVi(error) };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ authLoading: false });
    }
  },

  updatePassword: async (newPassword) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    if (newPassword.length < 6) return { ok: false, error: 'Mật khẩu cần tối thiểu 6 ký tự.' };
    set({ authLoading: true });
    try {
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) return { ok: false, error: formatErrorVi(error) };
      set({ passwordRecovery: false });
      get().pushToast('success', 'Đã cập nhật mật khẩu mới thành công! 🔐');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ authLoading: false });
    }
  },

  dismissPasswordRecovery: () => set({ passwordRecovery: false }),

  getPendingOfflineCount: () => {
    const uid = get().user?.id;
    return get().offlineQueue.filter((m) => !uid || !m.ownerUserId || m.ownerUserId === uid).length;
  },

  signOut: async (options) => {
    const sb = getSupabase();
    const uid = get().user?.id;
    get().unsubscribeRealtime();
    clearLatestWorldSnapshot();
    // Preserve unsynced offlineQueue by default so users never lose offline work on logout or account switch!
    await clearSnapshotsAndMeta().catch(() => {});
    if (options?.clearQueue && uid) {
      await clearOfflineQueueForUser(uid).catch(() => {});
    }
    const remainingQueue = await getOfflineQueue().catch(() => get().offlineQueue);
    if (uid) {
      await deactivateWebPushOnSignOut(uid).catch(() => {});
    }
    if (sb) await sb.auth.signOut().catch(() => {});
    set({
      session: null,
      user: null,
      profile: null,
      couple: null,
      members: [],
      pets: [],
      farm: null,
      farmPlots: [],
      farmAnimals: [],
      farmFactories: [],
      factoryJobs: [],
      fishCollection: [],
      sharedMemories: [],
      recentEvents: [],
      worldBuildings: [],
      partnerOnline: false,
      inventories: {},
      orders: [],
      buildings: [],
      decorations: [],
      missions: [],
      achievements: [],
      moods: [],
      messages: [],
      diaries: [],
      questionAnswers: [],
      notifications: [],
      offlineQueue: remainingQueue,
      syncStatus: 'idle',
    });
  },

  updateProfile: async (patch) => {
    const sb = getSupabase();
    const uid = get().user?.id;
    if (!sb || !uid) return false;
    const { data, error } = await sb
      .from('profiles')
      .update(patch)
      .eq('id', uid)
      .select('id, display_name, avatar_key, bio, birthday, theme_pref')
      .single();
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    set({ profile: data as Profile });
    get().pushToast('success', 'Đã cập nhật hồ sơ cá nhân ✨');
    return true;
  },

  createCoupleSpace: async (name, loveStartDate) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    set({ coupleLoading: true });
    try {
      const { data, error } = await sb.rpc('create_couple_space', {
        p_name: name.trim(),
        p_love_start_date: loveStartDate,
      });
      if (error) return { ok: false, error: formatErrorVi(error) };
      const couple = (data as { couple: Couple }).couple;
      const uid = get().user?.id;
      await Promise.all([
        setMeta('last_couple_id', couple.id),
        ...(uid ? [setMeta('last_user_id', uid)] : []),
      ]);
      await get().refreshBootstrap(couple.id, false);
      get().subscribeRealtime(couple.id);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ coupleLoading: false });
    }
  },

  generateInviteCode: async () => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    if (!sb || !cid) {
      const msg = 'Chưa có không gian cặp đôi.';
      get().pushToast('error', msg);
      return { ok: false, error: msg };
    }
    try {
      const { data, error } = await sb.rpc('generate_couple_invite', { p_couple_id: cid });
      if (error) {
        const msg =
          error.code === '42883' || /gen_random_bytes|digest/i.test(error.message ?? '')
            ? 'Máy chủ chưa cập nhật hàm pgcrypto (hãy chạy migration 20261222000006_fix_invite_pgcrypto.sql trên Supabase).'
            : formatErrorVi(error);
        get().pushToast('error', msg);
        return { ok: false, error: msg };
      }
      const res = data as { code: string; expires_at: string };
      get().pushToast('success', `Đã tạo mã ghép đôi: ${res.code}`);
      return { ok: true, code: res.code, expiresAt: res.expires_at };
    } catch (err) {
      const msg = formatErrorVi(err);
      get().pushToast('error', msg);
      return { ok: false, error: msg };
    }
  },

  joinByInviteCode: async (code) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    set({ coupleLoading: true });
    try {
      const { data, error } = await sb.rpc('join_couple_invite', { p_code: code });
      if (error) return { ok: false, error: formatErrorVi(error) };
      const res = data as { couple_id: string };
      const uid = get().user?.id;
      await Promise.all([
        setMeta('last_couple_id', res.couple_id),
        ...(uid ? [setMeta('last_user_id', uid)] : []),
      ]);
      await get().refreshBootstrap(res.couple_id, false);
      get().subscribeRealtime(res.couple_id);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ coupleLoading: false });
    }
  },

  confirmPartner: async (accept) => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    if (!sb || !cid) return { ok: false, error: 'Không tìm thấy không gian.' };
    try {
      const { error } = await sb.rpc('confirm_couple_member', {
        p_couple_id: cid,
        p_accept: accept,
      });
      if (error) return { ok: false, error: formatErrorVi(error) };
      await get().refreshBootstrap(cid, true);
      get().pushToast('success', accept ? 'Đã xác nhận ghép đôi thành công! 💕' : 'Đã từ chối lời mời.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    }
  },

  deleteCoupleSpace: async (confirmText) => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid) return { ok: false, error: 'Không tìm thấy không gian cặp đôi.' };
    if (confirmText.trim().toUpperCase() !== 'XOA') {
      return { ok: false, error: 'Vui lòng nhập chính xác XOA để xác nhận xóa cặp đôi.' };
    }
    set({ coupleLoading: true });
    try {
      const { error } = await sb.rpc('delete_couple_space', {
        p_couple_id: cid,
        p_confirm_text: confirmText.trim().toUpperCase(),
      });
      if (error) return { ok: false, error: formatErrorVi(error) };

      get().unsubscribeRealtime();
      clearLatestWorldSnapshot();
      await clearSnapshotsAndMeta().catch(() => {});
      if (uid) await clearOfflineQueueForUser(uid).catch(() => {});
      const remainingQueue = await getOfflineQueue().catch(() => []);
      set({
        couple: null,
        members: [],
        pets: [],
        farm: null,
        farmPlots: [],
        farmAnimals: [],
        farmFactories: [],
        factoryJobs: [],
        fishCollection: [],
        sharedMemories: [],
        recentEvents: [],
        worldBuildings: [],
        partnerOnline: false,
        inventories: {},
        orders: [],
        buildings: [],
        decorations: [],
        missions: [],
        achievements: [],
        moods: [],
        messages: [],
        diaries: [],
        questionAnswers: [],
        notifications: [],
        focusPetRequest: null,
        notificationNavRequest: null,
        offlineQueue: remainingQueue,
        activeTab: 'world',
        syncStatus: 'idle',
      });
      get().pushToast('success', 'Đã xóa vĩnh viễn không gian cặp đôi.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ coupleLoading: false });
    }
  },

  leaveCoupleSpace: async () => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid) return { ok: false, error: 'Không tìm thấy không gian cặp đôi.' };
    set({ coupleLoading: true });
    try {
      const { data, error } = await sb.rpc('leave_couple_space', {
        p_couple_id: cid,
      });
      if (error) return { ok: false, error: formatErrorVi(error) };

      const prevStatus = (data as { previous_status?: string } | null)?.previous_status;
      get().unsubscribeRealtime();
      clearLatestWorldSnapshot();
      await clearSnapshotsAndMeta().catch(() => {});
      if (uid) await clearOfflineQueueForUser(uid).catch(() => {});
      const remainingQueue = await getOfflineQueue().catch(() => []);
      set({
        couple: null,
        members: [],
        pets: [],
        farm: null,
        farmPlots: [],
        farmAnimals: [],
        farmFactories: [],
        factoryJobs: [],
        fishCollection: [],
        sharedMemories: [],
        recentEvents: [],
        worldBuildings: [],
        partnerOnline: false,
        inventories: {},
        orders: [],
        buildings: [],
        decorations: [],
        missions: [],
        achievements: [],
        moods: [],
        messages: [],
        diaries: [],
        questionAnswers: [],
        notifications: [],
        focusPetRequest: null,
        notificationNavRequest: null,
        offlineQueue: remainingQueue,
        activeTab: 'world',
        syncStatus: 'idle',
      });
      get().pushToast(
        'info',
        prevStatus === 'pending_confirm'
          ? 'Đã hủy yêu cầu ghép đôi.'
          : 'Đã rời khỏi không gian cặp đôi.'
      );
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatErrorVi(err) };
    } finally {
      set({ coupleLoading: false });
    }
  },

  refreshBootstrap: async (coupleIdArg, silent = false) => {
    const sb = getSupabase();
    const cid = coupleIdArg ?? get().couple?.id;
    if (!sb || !cid) return;
    if (!isOnline()) {
      set({ syncStatus: 'offline' });
      return;
    }
    if (!silent) set({ coupleLoading: true });
    set({ syncStatus: 'syncing' });
    try {
      const { data, error } = await sb.rpc('get_couple_bootstrap', { p_couple_id: cid });
      if (error) {
        if (isNetworkError(error)) set({ syncStatus: 'offline' });
        else {
          set({ syncStatus: 'error' });
          get().pushToast('error', formatErrorVi(error));
        }
        return;
      }
      const payload = data as BootstrapPayload;
      set({ ...applySnapshotToState(payload), syncStatus: 'live' });
      await saveSnapshotCache(cid, payload).catch(() => {});
    } catch (err) {
      set({ syncStatus: isNetworkError(err) ? 'offline' : 'error' });
    } finally {
      if (!silent) set({ coupleLoading: false });
    }
  },

  subscribeRealtime: (coupleId) => {
    const sb = getSupabase();
    if (!sb) return;
    const existing = get()._channel;
    if (existing) {
      sb.removeChannel(existing);
    }

    const filter = `couple_id=eq.${coupleId}`;
    const myKey = get().user?.id ?? `anon-${Math.random().toString(36).slice(2, 8)}`;
    const channel = sb
      .channel(`couple-world:${coupleId}`, {
        config: {
          presence: { key: myKey },
          broadcast: { self: false },
        },
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'couples', filter: `id=eq.${coupleId}` }, (p) => {
        if (p.eventType === 'DELETE') {
          get().unsubscribeRealtime();
          clearLatestWorldSnapshot();
          void clearSnapshotsAndMeta().catch(() => {});
          set({
            couple: null,
            members: [],
            pets: [],
            farm: null,
            farmPlots: [],
            farmAnimals: [],
            farmFactories: [],
            factoryJobs: [],
            fishCollection: [],
            sharedMemories: [],
            recentEvents: [],
            worldBuildings: [],
            partnerOnline: false,
            inventories: {},
            orders: [],
            buildings: [],
            decorations: [],
            missions: [],
            achievements: [],
            moods: [],
            messages: [],
            diaries: [],
            questionAnswers: [],
            notifications: [],
            activeTab: 'world',
            syncStatus: 'idle',
          });
          get().pushToast('info', 'Không gian cặp đôi đã được xóa.');
          return;
        }
        const nextCouple = p.new as Couple | null;
        if (nextCouple?.id) {
          set({ couple: nextCouple });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'couple_members', filter }, (p) => {
        const myId = get().user?.id;
        const nextRow = p.new as Partial<CoupleMember> | null;
        const oldRow = p.old as Partial<CoupleMember> | null;
        const affectedSelfLeft =
          Boolean(myId) &&
          ((nextRow?.user_id === myId && nextRow?.status === 'left') ||
            (p.eventType === 'DELETE' && oldRow?.user_id === myId));
        if (affectedSelfLeft) {
          get().unsubscribeRealtime();
          clearLatestWorldSnapshot();
          void clearSnapshotsAndMeta().catch(() => {});
          set({
            couple: null,
            members: [],
            pets: [],
            farm: null,
            farmPlots: [],
            farmAnimals: [],
            farmFactories: [],
            factoryJobs: [],
            fishCollection: [],
            sharedMemories: [],
            recentEvents: [],
            worldBuildings: [],
            partnerOnline: false,
            inventories: {},
            orders: [],
            buildings: [],
            decorations: [],
            missions: [],
            achievements: [],
            moods: [],
            messages: [],
            diaries: [],
            questionAnswers: [],
            notifications: [],
            activeTab: 'world',
            syncStatus: 'idle',
          });
          get().pushToast('info', 'Bạn không còn thuộc không gian cặp đôi này.');
          return;
        }
        void get().refreshBootstrap(coupleId, true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pets', filter }, (p) => {
        const row = p.new as Pet;
        if (!row?.id) return;
        set((s) => {
          const exists = s.pets.some((x) => x.id === row.id);
          return {
            pets: exists ? s.pets.map((x) => (x.id === row.id ? row : x)) : [...s.pets, row],
          };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'farms', filter }, (p) => {
        const row = p.new as Farm;
        if (!row?.id) return;
        set({ farm: row });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'farm_plots', filter }, (p) => {
        const row = p.new as FarmPlot;
        if (!row?.id) return;
        set((s) => ({
          farmPlots: s.farmPlots.map((x) => (x.id === row.id ? row : x)),
        }));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'farm_animals', filter }, (p) => {
        if (p.eventType === 'DELETE') {
          const oldRow = p.old as Partial<FarmAnimal> | null;
          if (!oldRow?.id) return;
          set((s) => ({ farmAnimals: s.farmAnimals.filter((x) => x.id !== oldRow.id) }));
          return;
        }
        const row = p.new as FarmAnimal;
        if (!row?.id) return;
        set((s) => {
          const exists = s.farmAnimals.some((x) => x.id === row.id);
          return {
            farmAnimals: exists
              ? s.farmAnimals.map((x) => (x.id === row.id ? row : x))
              : [...s.farmAnimals, row],
          };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventories', filter }, (p) => {
        const row = p.new as InventoryItem;
        if (!row?.item_id) return;
        set((s) => {
          const next = { ...s.inventories };
          if (row.quantity > 0) next[row.item_id] = row.quantity;
          else delete next[row.item_id];
          return { inventories: next };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'decorations', filter }, (p) => {
        if (p.eventType === 'DELETE') {
          const oldRow = p.old as Partial<Decoration> | null;
          if (!oldRow?.id) return;
          set((s) => ({ decorations: s.decorations.filter((d) => d.id !== oldRow.id) }));
          return;
        }
        const row = p.new as Decoration;
        if (!row?.id) return;
        set((s) => {
          const idx = s.decorations.findIndex((d) => d.room === row.room && d.slot_index === row.slot_index);
          const next = [...s.decorations];
          if (idx >= 0) next[idx] = row;
          else next.push(row);
          return { decorations: next };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'farm_factories', filter }, (p) => {
        const row = p.new as FarmFactoryRow;
        if (!row?.factory_id) return;
        set((s) => {
          const exists = s.farmFactories.some((f) => f.factory_id === row.factory_id);
          return {
            farmFactories: exists
              ? s.farmFactories.map((f) => (f.factory_id === row.factory_id ? row : f))
              : [...s.farmFactories, row],
          };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'world_buildings', filter }, (p) => {
        if (p.eventType === 'DELETE') {
          const oldRow = p.old as Partial<WorldBuildingRow> | null;
          if (!oldRow?.id) return;
          set((s) => ({ worldBuildings: s.worldBuildings.filter((b) => b.id !== oldRow.id) }));
          return;
        }
        const row = p.new as WorldBuildingRow;
        if (!row?.id) return;
        set((s) => {
          const exists = s.worldBuildings.some((b) => b.id === row.id);
          return {
            worldBuildings: exists
              ? s.worldBuildings.map((b) => (b.id === row.id ? row : b))
              : [...s.worldBuildings, row],
          };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'factory_jobs', filter }, (p) => {
        const row = p.new as FactoryJobRow;
        if (!row?.id) return;
        set((s) => {
          if (row.status === 'collected') {
            return { factoryJobs: s.factoryJobs.filter((j) => j.id !== row.id) };
          }
          const exists = s.factoryJobs.some((j) => j.id === row.id);
          return {
            factoryJobs: exists
              ? s.factoryJobs.map((j) => (j.id === row.id ? row : j))
              : [...s.factoryJobs, row],
          };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_collection', filter }, (p) => {
        const row = p.new as FishCollectionRow;
        if (!row?.fish_id) return;
        set((s) => {
          const exists = s.fishCollection.some((f) => f.fish_id === row.fish_id);
          return {
            fishCollection: exists
              ? s.fishCollection.map((f) => (f.fish_id === row.fish_id ? row : f))
              : [...s.fishCollection, row],
          };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter }, () => {
        if (ordersRefreshTimer) clearTimeout(ordersRefreshTimer);
        ordersRefreshTimer = setTimeout(() => {
          ordersRefreshTimer = null;
          void get().refreshBootstrap(coupleId, true);
        }, 400);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_missions', filter }, (p) => {
        const row = p.new as DailyMission;
        if (!row?.id) return;
        set((s) => ({
          missions: s.missions.map((m) => (m.id === row.id ? row : m)),
        }));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'moods', filter }, (p) => {
        const row = p.new as MoodEntry;
        if (!row?.user_id) return;
        set((s) => {
          const idx = s.moods.findIndex((m) => m.user_id === row.user_id);
          const next = [...s.moods];
          if (idx >= 0) next[idx] = row;
          else next.push(row);
          return { moods: next };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter }, (p) => {
        const row = p.new as LoveMessage;
        if (!row?.id) return;
        set((s) => {
          if (s.messages.some((m) => m.id === row.id)) return s;
          return { messages: [row, ...s.messages].slice(0, 60) };
        });
        if (row.sender_id !== get().user?.id) {
          get().pushToast('info', '💌 Người yêu vừa gửi cho bạn một lá thư mới!');
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter }, (p) => {
        const row = p.new as LoveMessage;
        if (!row?.id) return;
        set((s) => ({
          messages: s.messages.map((m) => (m.id === row.id ? { ...m, ...row } : m)),
        }));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'diaries', filter }, (p) => {
        if (p.eventType === 'DELETE') {
          const oldRow = p.old as Partial<DiaryEntry> | null;
          if (!oldRow?.id) return;
          set((s) => ({ diaries: s.diaries.filter((d) => d.id !== oldRow.id) }));
          return;
        }
        const row = p.new as DiaryEntry;
        if (!row?.id) return;
        set((s) => {
          const exists = s.diaries.some((d) => d.id === row.id);
          const next = exists
            ? s.diaries.map((d) => (d.id === row.id ? row : d))
            : [row, ...s.diaries];
          return { diaries: next };
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'couple_question_answers', filter }, (p) => {
        const row = p.new as QuestionAnswer;
        if (!row?.id) return;
        set((s) => {
          const exists = s.questionAnswers.some((a) => a.id === row.id);
          return {
            questionAnswers: exists
              ? s.questionAnswers.map((a) => (a.id === row.id ? row : a))
              : [...s.questionAnswers, row],
          };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shared_memories', filter }, (p) => {
        const row = p.new as SharedMemoryRow;
        if (!row?.id) return;
        set((s) => {
          if (s.sharedMemories.some((m) => m.id === row.id)) return s;
          return { sharedMemories: [row, ...s.sharedMemories].slice(0, 30) };
        });
        get().pushToast('success', `${row.icon_emoji} Kỷ niệm mới: ${row.title_vi}!`);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'game_events', filter }, (p) => {
        const row = p.new as GameEventRow;
        if (!row?.id) return;
        set((s) => {
          if (s.recentEvents.some((e) => e.id === row.id)) return s;
          return { recentEvents: [row, ...s.recentEvents].slice(0, 20) };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter }, (p) => {
        const row = p.new as AppNotification;
        if (!row?.id || row.recipient_id !== get().user?.id) return;
        let isNew = false;
        set((s) => {
          if (s.notifications.some((n) => n.id === row.id)) return s;
          isNew = true;
          const next = [row, ...s.notifications].sort(
            (a, b) => parseServerUtcMs(b.created_at) - parseServerUtcMs(a.created_at)
          );
          return { notifications: next.slice(0, 40) };
        });
        if (isNew && row.kind !== 'message_sent' && typeof document !== 'undefined' && document.visibilityState === 'visible') {
          get().pushToast('info', `${row.title_vi}`);
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter }, (p) => {
        const row = p.new as AppNotification;
        if (!row?.id || row.recipient_id !== get().user?.id) return;
        set((s) => ({
          notifications: s.notifications.map((n) => (n.id === row.id ? { ...n, ...row } : n)),
        }));
      })
      .on('broadcast', { event: 'pet_move' }, (msg) => {
        const payload = msg.payload as RemotePetEvent | undefined;
        if (!payload?.petId || payload.actorId === get().user?.id) return;
        uiEvents.emit('remote:petEvent', payload);
      })
      .on('broadcast', { event: 'couple_emote' }, (msg) => {
        const payload = msg.payload as CoupleEmoteEvent | undefined;
        if (!payload?.emote || payload.actorId === get().user?.id) return;
        uiEvents.emit('remote:coupleEmote', payload);
      })
      .on('broadcast', { event: 'coop_activity' }, (msg) => {
        const payload = msg.payload as CoopActivityEvent | undefined;
        if (!payload?.sessionId || payload.actorId === get().user?.id) return;
        uiEvents.emit('remote:coopActivity', payload);
      })
      .on('broadcast', { event: 'player_pos' }, (msg) => {
        const payload = msg.payload as RemotePresenceState | undefined;
        if (!payload?.userId || payload.userId === get().user?.id) return;
        set({ partnerOnline: true });
        uiEvents.emit('remote:presence', { partners: [payload] });
        if (partnerStaleTimer) clearTimeout(partnerStaleTimer);
        partnerStaleTimer = setTimeout(() => {
          partnerStaleTimer = null;
          const activeCh = get()._channel;
          const myId = get().user?.id;
          if (!activeCh) return;
          const state = activeCh.presenceState<RemotePresenceState>();
          const alive: RemotePresenceState[] = [];
          for (const list of Object.values(state)) {
            for (const entry of list) {
              if (entry?.userId && entry.userId !== myId) alive.push(entry);
            }
          }
          if (alive.length === 0) {
            set({ partnerOnline: false });
            uiEvents.emit('remote:presence', { partners: [] });
          }
        }, PARTNER_STALE_TIMEOUT_MS);
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<RemotePresenceState>();
        const myId = get().user?.id;
        const partners: RemotePresenceState[] = [];
        for (const list of Object.values(state)) {
          for (const entry of list) {
            if (entry?.userId && entry.userId !== myId) partners.push(entry);
          }
        }
        set({ partnerOnline: partners.length > 0 });
        uiEvents.emit('remote:presence', { partners });
      })
      .on('presence', { event: 'join' }, ({ newPresences }) => {
        const myId = get().user?.id;
        const joinedPartner = (newPresences as unknown as RemotePresenceState[]).some(
          (entry) => entry?.userId && entry.userId !== myId
        );
        if (joinedPartner) {
          const state = channel.presenceState<RemotePresenceState>();
          const partners: RemotePresenceState[] = [];
          for (const list of Object.values(state)) {
            for (const entry of list) {
              if (entry?.userId && entry.userId !== myId) partners.push(entry);
            }
          }
          set({ partnerOnline: true });
          uiEvents.emit('remote:presence', { partners });
        }
      })
      .on('presence', { event: 'leave' }, () => {
        const state = channel.presenceState<RemotePresenceState>();
        const myId = get().user?.id;
        const partners: RemotePresenceState[] = [];
        for (const list of Object.values(state)) {
          for (const entry of list) {
            if (entry?.userId && entry.userId !== myId) partners.push(entry);
          }
        }
        set({ partnerOnline: partners.length > 0 });
        uiEvents.emit('remote:presence', { partners });
      })
      .on('system', {}, (payload: { status?: string; extension?: string; message?: string }) => {
        if (payload?.status === 'error') {
          console.error('[Realtime system error]', payload.extension, payload.message);
          if (payload.extension === 'postgres_changes') {
            set({ syncStatus: isOnline() ? 'error' : 'offline' });
          }
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          channelSubscribed = true;
          set({ syncStatus: 'live' });
          // Immediately announce presence using last known coordinates without resetting cursor!
          get().broadcastPresence(lastKnownPresence.scene, lastKnownPresence.x, lastKnownPresence.y, {
            facing: lastKnownPresence.facing,
            isMoving: lastKnownPresence.isMoving,
            sittingAt: lastKnownPresence.sittingAt,
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          channelSubscribed = false;
          if (status !== 'CLOSED') set({ syncStatus: isOnline() ? 'error' : 'offline' });
        }
      });

    set({ _channel: channel });
  },

  unsubscribeRealtime: () => {
    if (ordersRefreshTimer) {
      clearTimeout(ordersRefreshTimer);
      ordersRefreshTimer = null;
    }
    if (presenceTrackTimer) {
      clearTimeout(presenceTrackTimer);
      presenceTrackTimer = null;
    }
    if (partnerStaleTimer) {
      clearTimeout(partnerStaleTimer);
      partnerStaleTimer = null;
    }
    lastPresenceTrackAt = 0;
    lastPresenceTrackSig = '';
    lastPosBroadcastAt = 0;
    lastKnownPresence = { ...DEFAULT_PRESENCE };
    channelSubscribed = false;
    const sb = getSupabase();
    const ch = get()._channel;
    if (sb && ch) sb.removeChannel(ch);
    set({ _channel: null, partnerOnline: false });
  },

  runRpc: async (rpcName, args, options) => {
    const sb = getSupabase();
    if (!sb) return { ok: false, error: 'Chưa cấu hình Supabase.' };
    const idKey = options.idempotencyKey ?? createIdempotencyKey(rpcName);
    const pendingKey = options.pendingKey ?? idKey;
    const rpcArgs = { ...args, p_idempotency_key: idKey };

    if (!isOnline()) {
      if (options.queueIfOffline) {
        const mut: OfflineMutation = {
          id: idKey,
          rpcName,
          args: rpcArgs,
          labelVi: options.labelVi,
          createdAt: Date.now(),
          retries: 0,
          ownerUserId: get().user?.id,
          coupleId: get().couple?.id,
        };
        await enqueueOfflineMutation(mut);
        set((s) => ({ offlineQueue: [...s.offlineQueue, mut], syncStatus: 'offline' }));
        get().pushToast('info', `Đang ngoại tuyến — đã lưu "${options.labelVi}" chờ đồng bộ.`);
        return { ok: false, queued: true };
      }
      get().pushToast('error', 'Cần kết nối mạng để thực hiện thao tác này.');
      return { ok: false, error: 'Offline' };
    }

    if (options.pendingKey && get().pendingKeys[options.pendingKey]) {
      return { ok: false, error: 'Đang xử lý thao tác trước đó...' };
    }

    set((s) => ({ pendingKeys: { ...s.pendingKeys, [pendingKey]: options.labelVi } }));
    try {
      let data: unknown = null;
      let error: { message?: string; code?: string } | null = null;
      try {
        const res = await sb.rpc(rpcName, rpcArgs);
        data = res.data;
        error = res.error;
      } catch (thrown) {
        if (isNetworkError(thrown) && options.queueIfOffline) {
          const mut: OfflineMutation = {
            id: idKey,
            rpcName,
            args: rpcArgs,
            labelVi: options.labelVi,
            createdAt: Date.now(),
            retries: 0,
            ownerUserId: get().user?.id,
            coupleId: get().couple?.id,
          };
          await enqueueOfflineMutation(mut);
          set((s) => ({ offlineQueue: [...s.offlineQueue, mut], syncStatus: 'offline' }));
          get().pushToast('info', `Mạng chập chờn — đã xếp hàng "${options.labelVi}" tự gửi lại.`);
          return { ok: false, queued: true };
        }
        const msg = formatErrorVi(thrown);
        get().pushToast('error', msg);
        return { ok: false, error: msg };
      }
      if (error) {
        if (isNetworkError(error) && options.queueIfOffline) {
          const mut: OfflineMutation = {
            id: idKey,
            rpcName,
            args: rpcArgs,
            labelVi: options.labelVi,
            createdAt: Date.now(),
            retries: 0,
            ownerUserId: get().user?.id,
            coupleId: get().couple?.id,
          };
          await enqueueOfflineMutation(mut);
          set((s) => ({ offlineQueue: [...s.offlineQueue, mut], syncStatus: 'offline' }));
          get().pushToast('info', `Mạng chập chờn — đã xếp hàng "${options.labelVi}" tự gửi lại.`);
          return { ok: false, queued: true };
        }
        const msg = formatErrorVi(error);
        get().pushToast('error', msg);
        return { ok: false, error: msg };
      }

      const payload = (data ?? {}) as Record<string, unknown>;
      if (typeof payload.server_time === 'string') {
        syncServerTime(payload.server_time);
      }
      // Patch common returned entities atomically (no full DB refetch!)
      set((s) => {
        const next: Partial<GameStoreState> = {};
        if (payload.couple) next.couple = payload.couple as Couple;
        if (payload.farm) next.farm = payload.farm as Farm;
        if (payload.pet) {
          const pet = payload.pet as Pet;
          const exists = s.pets.some((x) => x.id === pet.id);
          next.pets = exists ? s.pets.map((x) => (x.id === pet.id ? pet : x)) : [...s.pets, pet];
        }
        if (payload.plot) {
          const plot = payload.plot as FarmPlot;
          next.farmPlots = s.farmPlots.map((x) => (x.id === plot.id ? plot : x));
        }
        if (payload.animal) {
          const animal = payload.animal as FarmAnimal;
          const exists = s.farmAnimals.some((x) => x.id === animal.id);
          next.farmAnimals = exists
            ? s.farmAnimals.map((x) => (x.id === animal.id ? animal : x))
            : [...s.farmAnimals, animal];
        }
        if (payload.building) {
          const b = payload.building as Building;
          next.buildings = s.buildings.map((x) => (x.id === b.id ? b : x));
        }
        if (payload.decoration) {
          const d = payload.decoration as Decoration;
          const idx = s.decorations.findIndex((x) => x.room === d.room && x.slot_index === d.slot_index);
          const list = [...s.decorations];
          if (idx >= 0) list[idx] = d;
          else list.push(d);
          next.decorations = list;
        }
        if (payload.mission) {
          const m = payload.mission as DailyMission;
          next.missions = s.missions.map((x) => (x.id === m.id ? m : x));
        }
        if (payload.factory) {
          const f = payload.factory as FarmFactoryRow;
          const exists = s.farmFactories.some((x) => x.factory_id === f.factory_id);
          next.farmFactories = exists
            ? s.farmFactories.map((x) => (x.factory_id === f.factory_id ? f : x))
            : [...s.farmFactories, f];
        }
        if (payload.job) {
          const j = payload.job as FactoryJobRow;
          if (j.status === 'collected') {
            next.factoryJobs = s.factoryJobs.filter((x) => x.id !== j.id);
          } else {
            const exists = s.factoryJobs.some((x) => x.id === j.id);
            next.factoryJobs = exists
              ? s.factoryJobs.map((x) => (x.id === j.id ? j : x))
              : [...s.factoryJobs, j];
          }
        }
        if (payload.fish_entry) {
          const fe = payload.fish_entry as FishCollectionRow;
          const exists = s.fishCollection.some((x) => x.fish_id === fe.fish_id);
          next.fishCollection = exists
            ? s.fishCollection.map((x) => (x.fish_id === fe.fish_id ? fe : x))
            : [...s.fishCollection, fe];
        }
        if (typeof payload.item_id === 'string' && typeof payload.item_qty === 'number') {
          const inv = { ...(next.inventories ?? s.inventories) };
          if (payload.item_qty > 0) inv[payload.item_id] = payload.item_qty;
          else delete inv[payload.item_id];
          next.inventories = inv;
        }
        if (typeof payload.refunded_item_id === 'string' && typeof payload.refunded_item_qty === 'number') {
          const inv = { ...(next.inventories ?? s.inventories) };
          if (payload.refunded_item_qty > 0) inv[payload.refunded_item_id] = payload.refunded_item_qty;
          else delete inv[payload.refunded_item_id];
          next.inventories = inv;
        }
        return next;
      });
      triggerHaptic(12);
      return { ok: true, data: payload };
    } finally {
      set((s) => {
        const nextPending = { ...s.pendingKeys };
        delete nextPending[pendingKey];
        return { pendingKeys: nextPending };
      });
    }
  },

  flushOfflineQueue: async () => {
    if (flushingQueue || !isOnline()) return;
    const sb = getSupabase();
    const currentUserId = get().user?.id;
    if (!sb || !currentUserId) return;
    flushingQueue = true;
    try {
      const queue = await getOfflineQueue();
      if (queue.length === 0) return;

      let synced = 0;
      let hadSyncFailure = false;
      const activeCoupleId = get().couple?.id ?? null;
      for (const mut of queue) {
        // Isolate queues on shared devices: never flush another account's pending mutations
        if (mut.ownerUserId && mut.ownerUserId !== currentUserId) {
          continue;
        }
        // Avoid sending stale queued mutations from a previous couple space
        if (activeCoupleId && mut.coupleId && mut.coupleId !== activeCoupleId) {
          continue;
        }
        try {
          const { error } = await sb.rpc(mut.rpcName, mut.args);
          if (!error) {
            await removeOfflineMutation(mut.id);
            synced++;
          } else if (isNetworkError(error)) {
            break; // Still offline; retry later without dropping action
          } else if (
            String(error.code ?? '').toUpperCase() === 'PGRST301' ||
            /jwt expired/i.test(String(error.message ?? ''))
          ) {
            await sb.auth.getSession().catch(() => {});
            break; // Refresh token and retry queued mutation on next flush without losing work
          } else {
            // Authoritative server rejection (e.g. item already used by partner)
            hadSyncFailure = true;
            const errText = formatErrorVi(error);
            if (mut.retries >= 1) {
              await removeOfflineMutation(mut.id);
              get().pushToast('error', `Bỏ qua "${mut.labelVi}": ${errText}`);
            } else {
              await updateOfflineMutation({ ...mut, retries: mut.retries + 1, lastError: errText });
              get().pushToast('error', `Đồng bộ "${mut.labelVi}" thất bại: ${errText}`);
            }
          }
        } catch {
          break;
        }
      }

      const remaining = await getOfflineQueue();
      set({
        offlineQueue: remaining,
        ...(hadSyncFailure ? { syncStatus: 'error' as SyncStatus } : {}),
      });
      if (synced > 0) {
        get().pushToast('success', `Đã đồng bộ bù ${synced} thao tác ngoại tuyến ✓`);
        const cid = get().couple?.id;
        if (cid) await get().refreshBootstrap(cid, true);
      }
    } finally {
      flushingQueue = false;
    }
  },

  // --- Gameplay Actions ---
  adoptPet: async (species, name, colorVariant) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'adopt_pet',
      { p_couple_id: cid, p_species: species, p_name: name, p_color_variant: colorVariant },
      { labelVi: 'Nhận nuôi thú cưng', pendingKey: 'adopt_pet' }
    );
    if (res.ok) get().pushToast('success', `Chào mừng bé ${name} về nhà! 🐾`);
    return res.ok;
  },

  petAction: async (petId, action, itemId = null) => {
    const labels: Record<PetActionType, string> = {
      feed: 'Cho thú cưng ăn',
      bathe: 'Tắm cho thú cưng',
      play: 'Chơi với thú cưng',
      pet: 'Vuốt ve thú cưng',
      sleep: 'Thay đổi giấc ngủ',
    };
    const res = await get().runRpc(
      'perform_pet_action',
      { p_pet_id: petId, p_action: action, p_item_id: itemId },
      { labelVi: labels[action], pendingKey: `pet:${petId}:${action}`, queueIfOffline: true }
    );
    if (res.ok) {
      get().pushToast('success', `${labels[action]} thành công ✨`);
    }
    return res.ok;
  },

  stylePet: async (petId, patch) => {
    const sb = getSupabase();
    if (!sb) return false;
    const { data, error } = await sb.rpc('update_pet_appearance', {
      p_pet_id: petId,
      p_name: patch.name ?? null,
      p_color_variant: patch.color_variant ?? null,
      p_accessory: patch.accessory ?? '__keep__',
    });
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    const pet = (data as { pet: Pet }).pet;
    set((s) => ({ pets: s.pets.map((p) => (p.id === pet.id ? pet : p)) }));
    get().pushToast('success', 'Đã lưu diện mạo mới cho bé!');
    return true;
  },

  unlockPlot: async (plotIndex) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'unlock_farm_plot',
      { p_couple_id: cid, p_plot_index: plotIndex },
      { labelVi: 'Mở khóa ô đất', pendingKey: `unlock:${plotIndex}` }
    );
    if (res.ok) get().pushToast('success', 'Đã mở thêm một ô đất mới! 🌱');
    return res.ok;
  },

  plantCrop: async (plotId, cropId) => {
    const res = await get().runRpc(
      'plant_crop',
      { p_plot_id: plotId, p_crop_id: cropId },
      { labelVi: 'Gieo hạt', pendingKey: `plot:${plotId}`, queueIfOffline: true }
    );
    if (res.ok) get().pushToast('success', 'Đã gieo hạt thành công! 🌿');
    return res.ok;
  },

  tendPlot: async (plotId, action) => {
    const res = await get().runRpc(
      'tend_plot',
      { p_plot_id: plotId, p_action: action },
      {
        labelVi: action === 'water' ? 'Tưới nước' : 'Bón phân',
        pendingKey: `plot:${plotId}`,
        queueIfOffline: true,
      }
    );
    if (res.ok) {
      const isCoop = Boolean(res.data?.coop_bonus);
      const plotRow = res.data?.plot as FarmPlot | undefined;
      if (isCoop && plotRow) {
        uiEvents.emit('coop:synergyBurst', { plotIndex: plotRow.plot_index });
        get().pushToast('success', '💞 Đồng lòng tưới cây! +2 tim & tăng tốc +25%');
      } else {
        get().pushToast('success', action === 'water' ? 'Đã tưới nước mát lành 💧' : 'Đã bón phân hữu cơ ✨');
      }
    }
    return res.ok;
  },

  harvestPlot: async (plotId) => {
    const res = await get().runRpc(
      'harvest_plot',
      { p_plot_id: plotId },
      { labelVi: 'Thu hoạch', pendingKey: `plot:${plotId}`, queueIfOffline: true }
    );
    if (res.ok) {
      const y = Number(res.data?.yield ?? 1);
      get().pushToast('success', `Thu hoạch thành công +${y} nông sản! 🎉`);
    }
    return res.ok;
  },

  buyItem: async (itemId, qty = 1) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const itemName = get().itemsById[itemId]?.name_vi ?? 'vật phẩm';
    const res = await get().runRpc(
      'buy_item',
      { p_couple_id: cid, p_item_id: itemId, p_qty: qty },
      { labelVi: `Mua ${itemName}`, pendingKey: `buy:${itemId}` }
    );
    if (res.ok) get().pushToast('success', `Đã mua ${qty}x ${itemName}`);
    return res.ok;
  },

  sellItem: async (itemId, qty = 1) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const itemName = get().itemsById[itemId]?.name_vi ?? 'nông sản';
    const res = await get().runRpc(
      'sell_item',
      { p_couple_id: cid, p_item_id: itemId, p_qty: qty },
      { labelVi: `Bán ${itemName}`, pendingKey: `sell:${itemId}` }
    );
    if (res.ok) {
      get().pushToast('success', `Đã bán ${qty}x ${itemName} (+${res.data?.coins_earned ?? 0} xu)`);
    }
    return res.ok;
  },

  craftRecipe: async (recipeId) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'craft_recipe',
      { p_couple_id: cid, p_recipe_id: recipeId },
      { labelVi: 'Chế biến', pendingKey: `craft:${recipeId}` }
    );
    if (res.ok) {
      await get().refreshBootstrap(cid, true);
      get().pushToast('success', 'Chế biến hoàn tất! 🍰');
    }
    return res.ok;
  },

  fulfillOrder: async (orderId) => {
    const res = await get().runRpc(
      'fulfill_order',
      { p_order_id: orderId },
      { labelVi: 'Giao đơn hàng', pendingKey: `order:${orderId}` }
    );
    if (res.ok) {
      const cid = get().couple?.id;
      if (cid) await get().refreshBootstrap(cid, true);
      get().pushToast('success', 'Đã giao đơn hàng thành công! 🚚');
    }
    return res.ok;
  },

  buyAnimal: async (species, name) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'buy_farm_animal',
      { p_couple_id: cid, p_species: species, p_name: name },
      { labelVi: 'Mua vật nuôi', pendingKey: `buy_animal:${species}` }
    );
    if (res.ok) get().pushToast('success', `Chào mừng ${name} về chuồng trại!`);
    return res.ok;
  },

  interactAnimal: async (animalId, action, feedItemId) => {
    const res = await get().runRpc(
      'interact_farm_animal',
      { p_animal_id: animalId, p_action: action, ...(feedItemId ? { p_feed_item_id: feedItemId } : {}) },
      {
        labelVi: action === 'feed' ? 'Cho vật nuôi ăn' : 'Thu thập sản phẩm',
        pendingKey: `animal:${animalId}`,
        queueIfOffline: true,
      }
    );
    if (res.ok) {
      get().pushToast('success', action === 'feed' ? 'Đã cho ăn ngon lành!' : 'Đã thu thập sản phẩm tươi! 🥚');
    }
    return res.ok;
  },

  upgradeBuilding: async (buildingType) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'upgrade_building',
      { p_couple_id: cid, p_building_type: buildingType },
      { labelVi: 'Nâng cấp công trình', pendingKey: `upgrade:${buildingType}` }
    );
    if (res.ok) get().pushToast('success', 'Nâng cấp công trình thành công! 🏡');
    return res.ok;
  },

  placeDecoration: async (itemId, room, slotIndex) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'place_decoration',
      { p_couple_id: cid, p_item_id: itemId, p_room: room, p_slot_index: slotIndex },
      { labelVi: 'Bài trí nội thất', pendingKey: `deco:${room}:${slotIndex}` }
    );
    if (res.ok) get().pushToast('success', 'Đã bài trí góc nhỏ xinh xắn!');
    return res.ok;
  },

  buildFactory: async (factoryId) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'build_factory',
      { p_couple_id: cid, p_factory_id: factoryId },
      { labelVi: 'Xây dựng nhà máy', pendingKey: `build_factory:${factoryId}` }
    );
    if (res.ok) get().pushToast('success', '🏗️ Đã xây xong nhà máy chung!');
    return res.ok;
  },

  upgradeFactorySlots: async (factoryId) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'upgrade_factory_slots',
      { p_couple_id: cid, p_factory_id: factoryId },
      { labelVi: 'Mở thêm ô sản xuất', pendingKey: `upgrade_factory:${factoryId}` }
    );
    if (res.ok) get().pushToast('success', '✨ Đã mở thêm 1 ô hàng đợi sản xuất!');
    return res.ok;
  },

  startFactoryJob: async (factoryId, recipeId) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'start_factory_job',
      { p_couple_id: cid, p_factory_id: factoryId, p_recipe_id: recipeId },
      { labelVi: 'Bắt đầu chế biến', pendingKey: `craft_start:${factoryId}`, queueIfOffline: true }
    );
    if (res.ok) {
      await get().refreshBootstrap(cid, true);
      get().pushToast('success', '⚙️ Đã thêm món vào hàng đợi sản xuất!');
    }
    return res.ok;
  },

  collectFactoryJob: async (jobId) => {
    const res = await get().runRpc(
      'collect_factory_job',
      { p_job_id: jobId },
      { labelVi: 'Thu hoạch thành phẩm', pendingKey: `craft_collect:${jobId}`, queueIfOffline: true }
    );
    if (res.ok) {
      const cid = get().couple?.id;
      if (cid) await get().refreshBootstrap(cid, true);
      get().pushToast('success', '✨ Đã nhận thành phẩm vào kho chung!');
    }
    return res.ok;
  },

  startFishingSession: async () => {
    const cid = get().couple?.id;
    if (!cid) return { ok: false, error: 'Chưa có không gian cặp đôi.' };
    const res = await get().runRpc(
      'start_fishing_session',
      { p_couple_id: cid },
      { labelVi: 'Thả cần câu cá', pendingKey: 'fish:start' }
    );
    if (!res.ok || !res.data) return { ok: false, error: res.error };
    if (res.data.couple) {
      set({ couple: res.data.couple as Couple });
    } else if (typeof res.data.fishing_rod_uses === 'number') {
      set((s) => (s.couple ? { couple: { ...s.couple, fishing_rod_uses: res.data!.fishing_rod_uses as number } } : {}));
    }
    const sessionId = String(res.data.session_id ?? '');
    const biteAt = parseServerUtcMs(String(res.data.bite_ready_at ?? ''));
    const srvNow = parseServerUtcMs(String(res.data.server_time ?? ''));
    const biteDelayMs = Number.isFinite(biteAt) && Number.isFinite(srvNow) ? Math.max(1500, biteAt - srvNow) : 2800;
    return { ok: true, sessionId, biteDelayMs };
  },

  reelFishingSession: async (sessionId) => {
    const res = await get().runRpc(
      'reel_fishing_session',
      { p_session_id: sessionId },
      { labelVi: 'Kéo cần câu cá', pendingKey: `fish:reel:${sessionId}` }
    );
    if (!res.ok || !res.data) return { ok: false, error: res.error };
    if (res.data.missed) {
      return { ok: true, missed: true };
    }
    const fishId = String(res.data.fish_id ?? '');
    const fishDef = FISH_CATALOG.find((f) => f.id === fishId) ?? FISH_CATALOG[0]!;
    const sizeCm = Number(res.data.size_cm ?? fishDef.minCm);
    const coinsEarned = Number(res.data.coins_earned ?? 0);
    const xpEarned = Number(res.data.xp_earned ?? 0);
    get().pushToast('success', `🎣 Đã lưu vào sổ cá chung (+${coinsEarned} xu)!`);
    return {
      ok: true,
      missed: false,
      rolled: {
        fish: fishDef,
        sizeCm,
        rewardCoins: coinsEarned,
        rewardXp: xpEarned,
      },
    };
  },

  cancelFishingSession: async (sessionId) => {
    const sb = getSupabase();
    if (!sb || !isOnline() || get().demoMode) return;
    try {
      const { error } = await sb.rpc('cancel_fishing_session', { p_session_id: sessionId });
      if (error && !isMissingRpcError(error) && !isNetworkError(error)) {
        console.warn('[cancelFishingSession]', error.message);
      }
    } catch (err) {
      if (!isNetworkError(err)) {
        console.warn('[cancelFishingSession]', err);
      }
    }
  },

  placeYardDecor: async (decorId, slotIndex) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'place_yard_decor',
      { p_couple_id: cid, p_decor_id: decorId, p_slot_index: slotIndex },
      { labelVi: 'Trang trí sân vườn', pendingKey: `yard_decor:${slotIndex}` }
    );
    if (res.ok) get().pushToast('success', '🌷 Đã đặt đồ trang trí sân vườn chung!');
    return res.ok;
  },

  dailyCheckIn: async () => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'daily_check_in',
      { p_couple_id: cid },
      { labelVi: 'Điểm danh hằng ngày', pendingKey: 'checkin' }
    );
    if (res.ok) {
      if (res.data?.already_checked_in) {
        get().pushToast('info', 'Hai đứa đã điểm danh hôm nay rồi ✨');
      } else {
        get().pushToast('success', `Điểm danh thành công +${res.data?.coins_earned ?? 0} xu!`);
      }
    }
    return res.ok;
  },

  claimMission: async (missionId) => {
    const res = await get().runRpc(
      'claim_mission_reward',
      { p_mission_id: missionId },
      { labelVi: 'Nhận thưởng nhiệm vụ', pendingKey: `mission:${missionId}` }
    );
    if (res.ok) get().pushToast('success', 'Đã nhận thưởng nhiệm vụ! 🎁');
    return res.ok;
  },

  startMinigameSession: async (gameKey) => {
    const cid = get().couple?.id;
    if (!cid) return { ok: false, error: 'Chưa có không gian cặp đôi.' };
    const res = await get().runRpc(
      'start_minigame_session',
      { p_couple_id: cid, p_game_key: gameKey },
      { labelVi: 'Bắt đầu mini-game', pendingKey: `game:start:${gameKey}` }
    );
    if (!res.ok || !res.data) return { ok: false, error: res.error };
    return {
      ok: true,
      sessionId: String(res.data.session_id ?? ''),
      cardCount: Number(res.data.card_count ?? 12),
      rewardPlaysRemaining: Number(res.data.reward_plays_remaining ?? 0),
    };
  },

  flipMemoryPair: async (sessionId, firstIndex, secondIndex) => {
    const sb = getSupabase();
    if (!sb || !isOnline()) {
      get().pushToast('error', 'Cần kết nối mạng để chơi mini-game nhận thưởng.');
      return { ok: false, error: 'Offline' };
    }
    const { data, error } = await sb.rpc('flip_memory_pair', {
      p_session_id: sessionId,
      p_first_index: firstIndex,
      p_second_index: secondIndex,
    });
    if (error) {
      const msg = formatErrorVi(error);
      get().pushToast('error', msg);
      return { ok: false, error: msg };
    }
    const payload = (data ?? {}) as Record<string, unknown>;
    if (typeof payload.server_time === 'string') syncServerTime(payload.server_time);
    if (payload.couple) {
      set({ couple: payload.couple as Couple });
    }
    const completed = Boolean(payload.completed);
    const coinsAwarded = typeof payload.coins_awarded === 'number' ? payload.coins_awarded : undefined;
    if (completed) {
      get().pushToast(
        'success',
        coinsAwarded && coinsAwarded > 0 ? `Tuyệt vời! +${coinsAwarded} xu thưởng 🎉` : 'Đã ghi nhận kết quả!'
      );
    }
    return {
      ok: true,
      matched: Boolean(payload.matched),
      firstIcon: String(payload.first_icon ?? ''),
      secondIcon: String(payload.second_icon ?? ''),
      movesCount: Number(payload.moves_count ?? 0),
      matchedIndices: Array.isArray(payload.matched_indices) ? (payload.matched_indices as number[]) : [],
      completed,
      score: typeof payload.score === 'number' ? payload.score : undefined,
      coinsAwarded,
    };
  },

  // --- Couple Space Direct RLS Actions ---
  setMood: async (moodKey, note) => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid || !uid) return false;
    const { data, error } = await sb
      .from('moods')
      .upsert({ couple_id: cid, user_id: uid, mood_key: moodKey, note: note.trim().slice(0, 100) })
      .select()
      .single();
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    const row = data as MoodEntry;
    set((s) => {
      const idx = s.moods.findIndex((m) => m.user_id === uid);
      const next = [...s.moods];
      if (idx >= 0) next[idx] = row;
      else next.push(row);
      return { moods: next };
    });
    get().pushToast('success', 'Đã chia sẻ tâm trạng với người yêu 💕');
    return true;
  },

  sendLoveMessage: async (body, stamp = 'heart') => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid || !uid) return false;
    const { data, error } = await sb
      .from('messages')
      .insert({ couple_id: cid, sender_id: uid, body: body.trim(), stamp })
      .select()
      .single();
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    const row = data as LoveMessage;
    set((s) => ({ messages: [row, ...s.messages.filter((m) => m.id !== row.id)] }));
    get().pushToast('success', 'Đã gửi thư vào hộp thư chung 💌');
    return true;
  },

  markMessagesRead: async () => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid || !uid) return;
    const prevMessages = get().messages;
    const hasUnread = prevMessages.some((m) => !m.is_read && m.sender_id !== uid);
    if (!hasUnread) return;
    set((s) => ({
      messages: s.messages.map((m) => (m.sender_id !== uid ? { ...m, is_read: true } : m)),
    }));
    const { error } = await sb
      .from('messages')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('couple_id', cid)
      .neq('sender_id', uid)
      .eq('is_read', false);
    if (error) {
      set({ messages: prevMessages });
      if (!isNetworkError(error)) console.warn('[markMessagesRead]', error.message);
    }
  },

  createDiary: async (entry) => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid || !uid) return false;
    const { data, error } = await sb
      .from('diaries')
      .insert({ ...entry, couple_id: cid, author_id: uid })
      .select()
      .single();
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    set((s) => ({ diaries: [data as DiaryEntry, ...s.diaries] }));
    get().pushToast('success', 'Đã lưu trang nhật ký kỷ niệm 📔');
    return true;
  },

  deleteDiary: async (id) => {
    const sb = getSupabase();
    if (!sb) return false;
    const { error } = await sb.from('diaries').delete().eq('id', id);
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    set((s) => ({ diaries: s.diaries.filter((d) => d.id !== id) }));
    return true;
  },

  answerQuestion: async (questionId, answer) => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    const uid = get().user?.id;
    if (!sb || !cid || !uid) return false;
    const { error } = await sb
      .from('couple_question_answers')
      .insert({ couple_id: cid, question_id: questionId, user_id: uid, answer: answer.trim() });
    if (error) {
      get().pushToast('error', formatErrorVi(error));
      return false;
    }
    // Refetch answers for this question so partner's answer reveals immediately if both answered
    const { data } = await sb
      .from('couple_question_answers')
      .select('*')
      .eq('couple_id', cid)
      .eq('question_id', questionId);
    if (data) {
      set((s) => ({
        questionAnswers: [
          ...s.questionAnswers.filter((a) => a.question_id !== questionId),
          ...(data as QuestionAnswer[]),
        ],
      }));
    }
    get().pushToast('success', 'Đã gửi câu trả lời của bạn 💬');
    return true;
  },

  markNotificationRead: async (id) => {
    const sb = getSupabase();
    if (!sb) return;
    const prev = get().notifications;
    const target = prev.find((n) => n.id === id);
    if (!target || target.is_read) return;
    set({
      notifications: prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
    });
    const { error } = await sb.from('notifications').update({ is_read: true }).eq('id', id);
    if (error) {
      set({ notifications: prev });
      if (!isNetworkError(error)) {
        console.warn('[markNotificationRead]', error.message);
        get().pushToast('error', 'Không thể cập nhật trạng thái thông báo.');
      }
    }
  },

  markAllNotificationsRead: async () => {
    const sb = getSupabase();
    const uid = get().user?.id;
    const prev = get().notifications;
    const unreadIds = prev.filter((n) => !n.is_read).map((n) => n.id);
    if (!sb || !uid || unreadIds.length === 0) return;
    set({
      notifications: prev.map((n) => ({ ...n, is_read: true })),
    });
    const { error } = await sb
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', uid)
      .eq('is_read', false);
    if (error) {
      set({ notifications: prev });
      if (!isNetworkError(error)) {
        console.warn('[markAllNotificationsRead]', error.message);
        get().pushToast('error', 'Không thể đánh dấu tất cả thông báo đã đọc.');
      }
    }
  },

  buyFishingRod: async () => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'buy_fishing_rod',
      { p_couple_id: cid },
      { labelVi: 'Mua cần câu gỗ', pendingKey: 'buy:fishing_rod' }
    );
    if (res.ok) {
      const uses = Number((res.data?.fishing_rod_uses as number | undefined) ?? get().couple?.fishing_rod_uses ?? 5);
      get().pushToast('success', `🎣 Đã mua Cần Câu Gỗ! Còn ${uses} lượt câu.`);
    }
    return res.ok;
  },

  buyBathSponge: async () => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'buy_bath_sponge',
      { p_couple_id: cid },
      { labelVi: 'Mua bông tắm thú cưng', pendingKey: 'buy:bath_sponge' }
    );
    if (res.ok) {
      const uses = Number((res.data?.bath_sponge_uses as number | undefined) ?? get().couple?.bath_sponge_uses ?? 5);
      get().pushToast('success', `🫧 Đã mua Bông Tắm! Còn ${uses} lượt tắm.`);
    }
    return res.ok;
  },

  upgradeStorage: async (storageType) => {
    const cid = get().couple?.id;
    if (!cid) return false;
    const res = await get().runRpc(
      'upgrade_storage',
      { p_couple_id: cid, p_storage_type: storageType },
      { labelVi: storageType === 'silo' ? 'Nâng cấp Silo' : 'Nâng cấp Kho Nông Trại', pendingKey: `upgrade_storage:${storageType}` }
    );
    if (res.ok) {
      const cap = Number(res.data?.new_capacity ?? 0);
      get().pushToast(
        'success',
        storageType === 'silo'
          ? `🌾 Đã nâng cấp Silo lên ${cap} chỗ!`
          : `🏚️ Đã nâng cấp Kho Nông Trại lên ${cap} chỗ!`
      );
    }
    return res.ok;
  },

  syncPetCareAlerts: async () => {
    const sb = getSupabase();
    const cid = get().couple?.id;
    if (!sb || !cid || !isOnline() || get().demoMode) return;
    try {
      const { error } = await sb.rpc('sync_pet_care_alerts', { p_couple_id: cid });
      if (error && !isMissingRpcError(error) && !isNetworkError(error)) {
        console.warn('[syncPetCareAlerts]', error.message);
      }
    } catch (err) {
      if (!isNetworkError(err)) console.warn('[syncPetCareAlerts]', err);
    }
  },

  requestFocusPet: (petId, careAction) => {
    set({ activeTab: 'world', focusPetRequest: { petId, careAction, ts: Date.now() } });
  },

  clearFocusPetRequest: () => {
    set({ focusPetRequest: null });
  },

  applyResolvedNotificationTarget: (target) => {
    const req: NotificationNavigationRequest = {
      ts: Date.now(),
      route: target.route,
      tab: target.tab,
      subTab: target.subTab,
      petId: target.petId,
      careAction: target.careAction,
      plotId: target.plotId,
      plotIndex: target.plotIndex,
      penId: target.penId,
      animalId: target.animalId,
      factoryId: target.factoryId,
      jobId: target.jobId,
      messageId: target.messageId,
      openOrders: target.openOrders,
    };
    set({
      activeTab: target.tab,
      notificationNavRequest: req,
      focusPetRequest:
        target.route === 'pet' && target.petId
          ? { petId: target.petId, careAction: target.careAction, ts: req.ts }
          : get().focusPetRequest,
    });
  },

  navigateFromNotification: (notif) => {
    void get().markNotificationRead(notif.id);
    const target = resolveNotificationTarget(notif);
    get().applyResolvedNotificationTarget(target);
  },

  clearNotificationNavRequest: () => {
    set({ notificationNavRequest: null });
  },
}));
