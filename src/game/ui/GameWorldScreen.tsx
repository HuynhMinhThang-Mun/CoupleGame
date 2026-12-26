import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Check,
  Coins,
  Compass,
  Droplets,
  Factory,
  Fish,
  FlipHorizontal2,
  Hammer,
  Heart,
  Home,
  Mail,
  Maximize2,
  Minus,
  MousePointer2,
  Package,
  Paintbrush,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  ShoppingBag,
  Sparkles,
  Sprout,
  Trees,
  Truck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  createTogetherGardenGame,
  destroyTogetherGardenGame,
  pauseTogetherGardenGame,
  resizeTogetherGardenGame,
  resumeTogetherGardenGame,
} from '@/game/core/GameEngine';
import { useViewportLayout } from './useViewportLayout';
import { engineEvents, setLatestWorldSnapshot, uiEvents } from '@/game/core/eventBus';
import {
  createDefaultDemoWorld,
  createReplacementDemoOrder,
  loadDemoWorld,
  saveDemoWorld,
  type DemoWorldState,
} from '@/game/core/demoWorld';
import {
  FACTORY_CATALOG,
  FISH_CATALOG,
  YARD_DECOR_CATALOG,
  YARD_DECOR_SLOTS,
  buildFactoryRuntimeStates,
  type FactoryId,
  type FactoryJobState,
  type FactoryRuntimeState,
  type RolledCatch,
} from '@/game/core/catalogV3';
import {
  BUILDABLE_CATALOG,
  getBuildableDef,
  type WorldBuildingItem,
} from '@/game/core/placementGrid';
import {
  BATH_SPONGE_COST,
  BATH_SPONGE_MAX_USES,
  BATH_SPONGE_USES_PER_BUY,
  FISHING_ROD_COST,
  FISHING_ROD_MAX_USES,
  FISHING_ROD_USES_PER_BUY,
  PET_ALERT_THRESHOLDS,
  computeStorageSummary,
  getFactorySlotUpgradeCost,
  getItemStorageType,
  getPenById,
  getPenForSpecies,
  getStorageUpgradeCost,
  getPlotUnlockCost,
  ANIMAL_ECONOMY,
  type PenId,
} from '@/game/core/economyConfig';
import { ANIMAL_META, CROP_EMOJI, ITEM_EMOJI } from '@/components/illustrations/GameArt';
import type { AnimalSpecies, OrderItem } from '@/types/game';
import type { FarmToolMode, InteractionWheelState, WorldSnapshotForEngine } from '@/game/core/types';
import { useGameStore } from '@/stores/useGameStore';
import { soundEngine } from '@/game/audio/SoundEngine';
import { computeDisplayPetStats, formatCountdown, getRemainingSeconds } from '@/lib/serverTime';

interface GameWorldScreenProps {
  demoOnly?: boolean;
  isActive?: boolean;
  onExitDemo?: () => void;
}

const RARITY_BADGE: Record<string, string> = {
  common: 'bg-[#e6f3ea] text-[#3f7a53]',
  uncommon: 'bg-[#e0f1fa] text-[#2c729c]',
  rare: 'bg-[#f4e4fb] text-[#7a3f9c]',
  legendary: 'bg-[#fff2cf] text-[#b87114]',
};

export const GameWorldScreen: React.FC<GameWorldScreenProps> = ({
  demoOnly = false,
  isActive = true,
  onExitDemo,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hydrateTimerRef = useRef<number | null>(null);
  const viewport = useViewportLayout();
  const isCompactLandscape = viewport.isCompactLandscape;

  // Real Supabase store state
  const user = useGameStore((s) => s.user);
  const profile = useGameStore((s) => s.profile);
  const members = useGameStore((s) => s.members);
  const couple = useGameStore((s) => s.couple);
  const pets = useGameStore((s) => s.pets);
  const farmPlots = useGameStore((s) => s.farmPlots);
  const farmAnimals = useGameStore((s) => s.farmAnimals);
  const farmFactories = useGameStore((s) => s.farmFactories);
  const factoryJobs = useGameStore((s) => s.factoryJobs);
  const fishCollectionRows = useGameStore((s) => s.fishCollection);
  const sharedMemories = useGameStore((s) => s.sharedMemories);
  const recentEvents = useGameStore((s) => s.recentEvents);
  const worldBuildingRows = useGameStore((s) => s.worldBuildings);
  const missions = useGameStore((s) => s.missions);
  const claimMission = useGameStore((s) => s.claimMission);
  const partnerOnline = useGameStore((s) => s.partnerOnline);
  const broadcastPresence = useGameStore((s) => s.broadcastPresence);
  const orders = useGameStore((s) => s.orders);
  const inventories = useGameStore((s) => s.inventories);
  const decorations = useGameStore((s) => s.decorations);
  const items = useGameStore((s) => s.items);
  const crops = useGameStore((s) => s.crops);
  const messages = useGameStore((s) => s.messages);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const petAction = useGameStore((s) => s.petAction);
  const plantCrop = useGameStore((s) => s.plantCrop);
  const tendPlot = useGameStore((s) => s.tendPlot);
  const harvestPlot = useGameStore((s) => s.harvestPlot);
  const unlockPlot = useGameStore((s) => s.unlockPlot);
  const interactAnimal = useGameStore((s) => s.interactAnimal);
  const buyItem = useGameStore((s) => s.buyItem);
  const sellItem = useGameStore((s) => s.sellItem);
  const buyAnimal = useGameStore((s) => s.buyAnimal);
  const fulfillOrder = useGameStore((s) => s.fulfillOrder);
  const buildFactory = useGameStore((s) => s.buildFactory);
  const upgradeFactorySlots = useGameStore((s) => s.upgradeFactorySlots);
  const startFactoryJob = useGameStore((s) => s.startFactoryJob);
  const collectFactoryJob = useGameStore((s) => s.collectFactoryJob);
  const startFishingSession = useGameStore((s) => s.startFishingSession);
  const reelFishingSession = useGameStore((s) => s.reelFishingSession);
  const cancelFishingSession = useGameStore((s) => s.cancelFishingSession);
  const placeYardDecor = useGameStore((s) => s.placeYardDecor);
  const broadcastPetMove = useGameStore((s) => s.broadcastPetMove);
  const savePetWorldPosition = useGameStore((s) => s.savePetWorldPosition);
  const saveDecorationLayout = useGameStore((s) => s.saveDecorationLayout);
  const buyWorldBuilding = useGameStore((s) => s.buyWorldBuilding);
  const placeWorldBuilding = useGameStore((s) => s.placeWorldBuilding);
  const storeWorldBuilding = useGameStore((s) => s.storeWorldBuilding);
  const farm = useGameStore((s) => s.farm);
  const buyFishingRod = useGameStore((s) => s.buyFishingRod);
  const buyBathSponge = useGameStore((s) => s.buyBathSponge);
  const upgradeStorage = useGameStore((s) => s.upgradeStorage);
  const syncPetCareAlerts = useGameStore((s) => s.syncPetCareAlerts);
  const focusPetRequest = useGameStore((s) => s.focusPetRequest);
  const clearFocusPetRequest = useGameStore((s) => s.clearFocusPetRequest);
  const notificationNavRequest = useGameStore((s) => s.notificationNavRequest);
  const clearNotificationNavRequest = useGameStore((s) => s.clearNotificationNavRequest);
  const pendingKeys = useGameStore((s) => s.pendingKeys);
  const pushToast = useGameStore((s) => s.pushToast);

  // Local demo sandbox state (ONLY active if demoOnly=true)
  const [demoState, setDemoState] = useState<DemoWorldState>(() =>
    demoOnly ? loadDemoWorld() : createDefaultDemoWorld()
  );
  const demoStateRef = useRef(demoState);
  demoStateRef.current = demoState;

  // Authoritative live extras derived directly from Supabase store (zero localStorage split-brain!)
  const liveFactories = useMemo(
    () => buildFactoryRuntimeStates(farmFactories, factoryJobs),
    [farmFactories, factoryJobs]
  );
  const liveYardDecor = useMemo(
    () =>
      decorations
        .filter((d) => d.room === 'garden')
        .map((d) => ({ slotIndex: d.slot_index, decorId: d.item_id })),
    [decorations]
  );
  const liveFishCollection = useMemo(
    () =>
      fishCollectionRows.map((f) => ({
        fishId: f.fish_id,
        count: f.catch_count,
        bestCm: Number(f.best_cm),
      })),
    [fishCollectionRows]
  );

  const liveWorldBuildings: WorldBuildingItem[] = useMemo(
    () =>
      worldBuildingRows.map((row) => {
        const def = getBuildableDef(row.building_key);
        return {
          id: row.id,
          buildingKey: row.building_key,
          nameVi: def?.nameVi ?? row.building_key,
          category: row.category,
          texture: def?.texture ?? 'deco_flower_bed',
          status: row.status,
          worldX: Number(row.world_x),
          worldY: Number(row.world_y),
          footprintW: Number(row.footprint_w),
          footprintH: Number(row.footprint_h),
          rotation: Number(row.rotation ?? 0),
          flipped: Boolean(row.flipped),
          level: row.level ?? 1,
          essential: Boolean(row.essential),
        };
      }),
    [worldBuildingRows]
  );

  // Engine HUD UI state
  const [loadPct, setLoadPct] = useState(0);
  const [ready, setReady] = useState(false);
  const [worldHydrated, setWorldHydrated] = useState(false);
  const [activeScene, setActiveScene] = useState<'yard' | 'house'>('yard');
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [wheel, setWheel] = useState<InteractionWheelState | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [lowPerf, setLowPerf] = useState(false);
  const [editHouse, setEditHouse] = useState(false);
  const [selectedHouseFurn, setSelectedHouseFurn] = useState<{ furnId: string; label: string; flipped: boolean; rotation: number } | null>(null);
  const [buildEditYard, setBuildEditYard] = useState(false);
  const [selectedYardBuilding, setSelectedYardBuilding] = useState<{ id: string; buildingKey: string; nameVi: string; category: 'factory' | 'pen' | 'decor'; rotation: number; flipped: boolean; essential?: boolean } | null>(null);
  const [placingBuildingId, setPlacingBuildingId] = useState<string | null>(null);
  const [farmTool, setFarmTool] = useState<FarmToolMode>('select');
  const [activeSeedCropId, setActiveSeedCropId] = useState<string>('wheat');
  const [fpsInfo, setFpsInfo] = useState<{ fps: number; renderer: string } | null>(null);
  const showDebugFps = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch {
      return false;
    }
  }, []);
  const [seedModalPlotId, setSeedModalPlotId] = useState<string | null>(null);
  const [foodModalPetId, setFoodModalPetId] = useState<string | null>(null);
  const [demoToast, setDemoToast] = useState<string | null>(null);

  // v0.4.0 Modals & Fishing HUD
  const [fishingPhase, setFishingPhase] = useState<'idle' | 'walking' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught' | 'missed'>('idle');
  const [caughtResult, setCaughtResult] = useState<RolledCatch | null>(null);
  const [openFactoryId, setOpenFactoryId] = useState<FactoryId | null>(null);
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [showCoopModal, setShowCoopModal] = useState(false);
  const [coopTab, setCoopTab] = useState<'activity' | 'missions' | 'memories'>('activity');
  const [showShopModal, setShowShopModal] = useState(false);
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [stationTray, setStationTray] = useState<{ kind: 'farm' | 'pen'; penId?: PenId } | null>(null);
  const [shopTab, setShopTab] = useState<'seeds' | 'sell' | 'animals' | 'build' | 'decor' | 'factories' | 'fish' | 'care'>('seeds');
  const [selectedDecorSlot, setSelectedDecorSlot] = useState<number>(0);
  const [newAnimalName, setNewAnimalName] = useState('Bé Ú');
  const [, setTick] = useState(0);

  // Lightweight 1s tick ONLY while factory / orders modal is open
  useEffect(() => {
    if (!openFactoryId && !showShopModal && !showOrdersModal) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [openFactoryId, showShopModal, showOrdersModal]);

  // Escape key closes whichever in-world modal/sheet or wheel is topmost
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (foodModalPetId) setFoodModalPetId(null);
      else if (seedModalPlotId) setSeedModalPlotId(null);
      else if (caughtResult) setCaughtResult(null);
      else if (showStorageModal) setShowStorageModal(false);
      else if (showOrdersModal) setShowOrdersModal(false);
      else if (showCoopModal) setShowCoopModal(false);
      else if (openFactoryId) setOpenFactoryId(null);
      else if (showShopModal) setShowShopModal(false);
      else if (stationTray) setStationTray(null);
      else if (wheel) setWheel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    foodModalPetId,
    seedModalPlotId,
    caughtResult,
    showStorageModal,
    showOrdersModal,
    showCoopModal,
    openFactoryId,
    showShopModal,
    stationTray,
    wheel,
  ]);

  // Consume tap-to-focus pet requests from NotificationsModal
  useEffect(() => {
    if (!focusPetRequest) return;
    setSelectedPetId(focusPetRequest.petId);
    setActiveScene('yard');
    uiEvents.emit('world:switchScene', { scene: 'yard' });
    uiEvents.emit('pet:focus', {
      petId: focusPetRequest.petId,
      careAction: focusPetRequest.careAction,
    });
    clearFocusPetRequest();
  }, [focusPetRequest, clearFocusPetRequest]);

  // Consume generalized notification navigation requests (farm plot, pen, factory, orders)
  useEffect(() => {
    if (!notificationNavRequest || notificationNavRequest.tab !== 'world') return;
    const req = notificationNavRequest;
    setActiveScene('yard');
    uiEvents.emit('world:switchScene', { scene: 'yard' });

    if (req.route === 'farm_plot') {
      uiEvents.emit('farm:focusPlot', {
        plotId: req.plotId,
        plotIndex: req.plotIndex,
      });
    } else if (req.route === 'animal_pen') {
      uiEvents.emit('pen:focus', {
        penId: req.penId,
        animalId: req.animalId,
      });
      if (req.penId) {
        setStationTray({ kind: 'pen', penId: req.penId as PenId });
      }
    } else if (req.route === 'factory' && req.factoryId) {
      uiEvents.emit('factory:focus', { factoryId: req.factoryId });
      setOpenFactoryId(req.factoryId);
    } else if (req.route === 'orders' || req.openOrders) {
      setShowOrdersModal(true);
    }

    clearNotificationNavRequest();
  }, [notificationNavRequest, clearNotificationNavRequest]);

  // Periodic server-side anti-spam pet care alert sync (both partners notified once per cycle)
  useEffect(() => {
    if (demoOnly) {
      const checkDemoAlerts = () => {
        for (const p of demoStateRef.current.pets) {
          const st = computeDisplayPetStats(p);
          const a = p.alert_state ?? {};
          if (st.hunger <= PET_ALERT_THRESHOLDS.hunger && !a.hunger_alerted) {
            notify('info', `${p.name} đang đói, hãy cho bé ăn!`);
          } else if (st.hygiene <= PET_ALERT_THRESHOLDS.hygiene && !a.hygiene_alerted) {
            notify('info', `${p.name} cần được tắm rửa!`);
          } else if (st.energy <= PET_ALERT_THRESHOLDS.energy && !a.energy_alerted && !st.isSleeping) {
            notify('info', `${p.name} đang buồn ngủ, hãy đưa bé đi nghỉ ngơi!`);
          }
        }
      };
      const id = window.setInterval(checkDemoAlerts, 60_000);
      return () => window.clearInterval(id);
    }
    void syncPetCareAlerts();
    const id = window.setInterval(() => void syncPetCareAlerts(), 60_000);
    return () => window.clearInterval(id);
  }, [demoOnly, syncPetCareAlerts]);

  const stopCanvasEvent = {
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onPointerUp: (e: React.PointerEvent) => e.stopPropagation(),
    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
    onMouseUp: (e: React.MouseEvent) => e.stopPropagation(),
    onTouchStart: (e: React.TouchEvent) => e.stopPropagation(),
    onTouchEnd: (e: React.TouchEvent) => e.stopPropagation(),
  };

  const notify = (kind: 'success' | 'error' | 'info', text: string) => {
    if (demoOnly) {
      setDemoToast(text);
      setTimeout(() => setDemoToast((cur) => (cur === text ? null : cur)), 2600);
    } else {
      pushToast(kind, text);
    }
  };

  const mutateDemo = (fn: (prev: DemoWorldState) => DemoWorldState) => {
    setDemoState((prev) => {
      const next = fn(prev);
      saveDemoWorld(next);
      return next;
    });
  };

  const activeOrders: OrderItem[] = demoOnly ? demoState.orders : orders;
  const activeFactories: FactoryRuntimeState[] = demoOnly ? demoState.factories : liveFactories;
  const activeYardDecor = demoOnly ? demoState.yardDecor : liveYardDecor;
  const activeWorldBuildings: WorldBuildingItem[] = demoOnly ? demoState.worldBuildings : liveWorldBuildings;
  const inventoryBuildings = useMemo(
    () => activeWorldBuildings.filter((b) => b.status === 'inventory'),
    [activeWorldBuildings]
  );
  const activeFishCollection = demoOnly ? demoState.fishCollection : liveFishCollection;
  const activeInventories = demoOnly ? demoState.inventories : inventories;
  const activeSiloLevel = demoOnly ? (demoState.siloLevel ?? 1) : (farm?.silo_level ?? 1);
  const activeBarnLevel = demoOnly ? (demoState.barnLevel ?? 1) : (farm?.storage_barn_level ?? 1);
  const storageSummary = useMemo(
    () => computeStorageSummary(activeInventories, demoOnly ? demoState.items : items, activeSiloLevel, activeBarnLevel),
    [activeInventories, demoOnly, demoState.items, items, activeSiloLevel, activeBarnLevel]
  );
  const activeRodUses = demoOnly ? (demoState.couple.fishing_rod_uses ?? 5) : (couple?.fishing_rod_uses ?? 5);
  const activeBathUses = demoOnly ? (demoState.couple.bath_sponge_uses ?? 5) : (couple?.bath_sponge_uses ?? 5);

  const ordersReadyCount = useMemo(
    () => activeOrders.filter((o) => o.requirements.every((r) => (activeInventories[r.item_id] ?? 0) >= r.qty)).length,
    [activeOrders, activeInventories]
  );

  const activeWorld: WorldSnapshotForEngine = useMemo(() => {
    const partner = members.find((m) => m.user_id !== user?.id);
    if (demoOnly) {
      return {
        isDemoMode: true,
        userId: 'demo-user-a',
        displayName: 'Bạn',
        partnerName: 'Người yêu (Demo)',
        couple: demoState.couple,
        pets: demoState.pets,
        farmPlots: demoState.farmPlots,
        farmAnimals: demoState.farmAnimals,
        siloLevel: demoState.siloLevel ?? 1,
        barnLevel: demoState.barnLevel ?? 1,
        inventories: demoState.inventories,
        decorations: demoState.decorations,
        items: demoState.items,
        crops: demoState.crops,
        unreadMessages: 1,
        lowPerfMode: lowPerf,
        soundEnabled: soundOn,
        factories: demoState.factories,
        yardDecor: demoState.yardDecor,
        worldBuildings: demoState.worldBuildings,
        ordersCount: demoState.orders.length,
        ordersReadyCount,
        partnerOnline: false,
      };
    }
    return {
      isDemoMode: false,
      userId: user?.id ?? 'guest',
      displayName: profile?.display_name ?? 'Bạn',
      partnerName: partner?.profile?.display_name ?? null,
      couple,
      pets,
      farmPlots,
      farmAnimals,
      siloLevel: farm?.silo_level ?? 1,
      barnLevel: farm?.storage_barn_level ?? 1,
      inventories,
      decorations,
      items,
      crops,
      unreadMessages: messages.filter((m) => !m.is_read && m.sender_id !== user?.id).length,
      lowPerfMode: lowPerf,
      soundEnabled: soundOn,
      factories: liveFactories,
      yardDecor: liveYardDecor,
      worldBuildings: liveWorldBuildings,
      ordersCount: orders.length,
      ordersReadyCount,
      partnerOnline,
    };
  }, [demoOnly, demoState, liveFactories, liveYardDecor, liveWorldBuildings, orders, ordersReadyCount, partnerOnline, user, profile, members, couple, pets, farmPlots, farmAnimals, inventories, decorations, items, crops, messages, lowPerf, soundOn]);

  const activeWorldRef = useRef(activeWorld);
  activeWorldRef.current = activeWorld;
  const activeFactoriesRef = useRef(activeFactories);
  activeFactoriesRef.current = activeFactories;
  const activePetIdRef = useRef(selectedPetId);
  activePetIdRef.current = selectedPetId;
  const lastPresenceRef = useRef<{ scene: 'yard' | 'house'; x: number; y: number }>({
    scene: 'yard',
    x: 665,
    y: 575,
  });

  // Always cache freshest snapshot in eventBus so newly started scenes never miss it
  useEffect(() => {
    setLatestWorldSnapshot(activeWorld);
    if (ready) {
      uiEvents.emit('world:snapshot', activeWorld);
    }
  }, [activeWorld, ready]);

  // Always broadcast live Presence when active, switching scenes, returning from background, or on heartbeat!
  useEffect(() => {
    if (demoOnly || !couple?.id || !user?.id) return;
    lastPresenceRef.current = { ...lastPresenceRef.current, scene: activeScene };
    const ping = () =>
      broadcastPresence(activeScene, lastPresenceRef.current.x, lastPresenceRef.current.y);
    ping();
    const onVis = () => {
      if (document.visibilityState === 'visible') ping();
    };
    const hb = window.setInterval(ping, 25000);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(hb);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [demoOnly, couple?.id, user?.id, activeScene, isActive, broadcastPresence]);

  // Pause/Resume Phaser loop cleanly when switching between React tabs!
  useEffect(() => {
    if (!ready) return;
    if (isActive) {
      resumeTogetherGardenGame(containerRef.current);
      uiEvents.emit('world:snapshot', activeWorldRef.current);
    } else {
      setWheel(null);
      pauseTogetherGardenGame();
    }
  }, [isActive, ready]);

  // Keep Phaser canvas synchronized with container size, orientation changes & dynamic mobile viewports
  useEffect(() => {
    if (!ready || !isActive) return;
    const el = containerRef.current;
    if (!el) return;

    let rafId = 0;
    let settleTimer = 0;
    const syncSize = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        resizeTogetherGardenGame(el);
      });
    };

    const onOrientationChange = () => {
      syncSize();
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => resizeTogetherGardenGame(el, true), 180);
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncSize()) : null;
    observer?.observe(el);

    window.addEventListener('orientationchange', onOrientationChange, { passive: true });
    window.addEventListener('resize', syncSize, { passive: true });
    window.visualViewport?.addEventListener('resize', syncSize, { passive: true });

    syncSize();

    return () => {
      observer?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (settleTimer) window.clearTimeout(settleTimer);
      window.removeEventListener('orientationchange', onOrientationChange);
      window.removeEventListener('resize', syncSize);
      window.visualViewport?.removeEventListener('resize', syncSize);
    };
  }, [ready, isActive]);

  // Mount Phaser 4.3.0 Game once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setLatestWorldSnapshot(activeWorldRef.current);
    createTogetherGardenGame(el);

    const markHydrated = () => {
      setReady(true);
      setLatestWorldSnapshot(activeWorldRef.current);
      uiEvents.emit('world:snapshot', activeWorldRef.current);
      if (hydrateTimerRef.current) window.clearTimeout(hydrateTimerRef.current);
      hydrateTimerRef.current = window.setTimeout(() => setWorldHydrated(true), 180);
    };

    // Safety fallback so loading screen can never stall
    const safetyTimer = window.setTimeout(() => {
      setReady(true);
      setWorldHydrated(true);
    }, 6000);

    const unsubs = [
      engineEvents.on('load:progress', ({ progress }) => setLoadPct(progress)),
      engineEvents.on('load:ready', markHydrated),
      engineEvents.on('scene:changed', ({ scene }) => {
        setActiveScene(scene);
        setEditHouse(false);
        setSelectedHouseFurn(null);
        setBuildEditYard(false);
        setSelectedYardBuilding(null);
        setPlacingBuildingId(null);
        setFarmTool('select');
        setWheel(null);
        uiEvents.emit('world:snapshot', activeWorldRef.current);
      }),
      engineEvents.on('house:selectedFurniture', (sel) => {
        setSelectedHouseFurn(sel);
      }),
      engineEvents.on('building:selected', (sel) => {
        setSelectedYardBuilding(sel);
        if (sel) setPlacingBuildingId(sel.id);
      }),
      engineEvents.on('building:placementResult', ({ placed }) => {
        setPlacingBuildingId(null);
        if (!placed) setSelectedYardBuilding(null);
      }),
      engineEvents.on('building:moved', (b) => {
        if (demoOnly) {
          mutateDemo((s) => ({
            ...s,
            worldBuildings: s.worldBuildings.map((wb) =>
              wb.id === b.id
                ? { ...wb, status: 'placed', worldX: b.x, worldY: b.y, rotation: b.rotation, flipped: b.flipped }
                : wb
            ),
          }));
          notify('success', 'Đã đặt & lưu vị trí công trình!');
        } else {
          void placeWorldBuilding(b.id, b.x, b.y, b.rotation, b.flipped);
        }
      }),
      engineEvents.on('farm:toolResult', ({ action, count }) => {
        const labels = {
          plant: `Đã gieo ${count} ô đất liên tiếp!`,
          harvest: `Đã thu hoạch ${count} ô chín (kèm hạt giống hoàn lại)!`,
          water: `Đã tưới nước ${count} ô đất!`,
          feed: `Đã cho ${count} vật nuôi ăn no!`,
        };
        notify('success', labels[action]);
      }),
      engineEvents.on('wheel:open', (w) => setWheel(w)),
      engineEvents.on('wheel:close', () => setWheel(null)),
      engineEvents.on('pet:selected', ({ petId }) => setSelectedPetId(petId)),
      engineEvents.on('fps:update', (info) => setFpsInfo(info)),
      engineEvents.on('toast', ({ kind, text }) => notify(kind, text)),
      engineEvents.on('fishing:state', ({ phase }) => {
        setFishingPhase(phase);
        if (demoOnly && phase === 'casting') {
          mutateDemo((s) => ({
            ...s,
            couple: {
              ...s.couple,
              fishing_rod_uses: Math.max(0, (s.couple.fishing_rod_uses ?? 5) - 1),
            },
          }));
        }
      }),
      engineEvents.on('fishing:sessionStartRequest', () => {
        if (demoOnly) return;
        void startFishingSession().then((res) => {
          if (res.ok && res.sessionId) {
            uiEvents.emit('fishing:sessionReady', {
              sessionId: res.sessionId,
              biteDelayMs: res.biteDelayMs ?? 2800,
            });
          } else {
            uiEvents.emit('fishing:sessionFailed', { message: res.error });
          }
        });
      }),
      engineEvents.on('fishing:reelRequest', ({ sessionId }) => {
        if (demoOnly) return;
        void reelFishingSession(sessionId).then((res) => {
          if (!res.ok) {
            uiEvents.emit('fishing:sessionFailed', { message: res.error });
            return;
          }
          uiEvents.emit('fishing:serverResult', {
            missed: Boolean(res.missed),
            rolled: res.rolled,
          });
        });
      }),
      engineEvents.on('fishing:cancelRequest', ({ sessionId }) => {
        if (!demoOnly) void cancelFishingSession(sessionId);
      }),
      engineEvents.on('fishing:catch', (rolled) => {
        setCaughtResult(rolled);
        if (demoOnly) {
          mutateDemo((s) => {
            const existing = s.fishCollection.find((f) => f.fishId === rolled.fish.id);
            const fishCollection = existing
              ? s.fishCollection.map((f) =>
                  f.fishId === rolled.fish.id
                    ? { ...f, count: f.count + 1, bestCm: Math.max(f.bestCm, rolled.sizeCm) }
                    : f
                )
              : [...s.fishCollection, { fishId: rolled.fish.id, count: 1, bestCm: rolled.sizeCm }];
            return {
              ...s,
              fishCollection,
              couple: {
                ...s.couple,
                coins: s.couple.coins + rolled.rewardCoins,
                xp: s.couple.xp + rolled.rewardXp,
              },
            };
          });
        }
      }),
      engineEvents.on('factory:open', ({ factoryId }) => setOpenFactoryId(factoryId)),
      engineEvents.on('factory:collect', ({ factoryId }) => handleCollectFactory(factoryId)),
      engineEvents.on('orders:open', () => setShowOrdersModal(true)),
      engineEvents.on('station:open', ({ kind, penId }) => {
        setStationTray({ kind, penId: penId as PenId | undefined });
      }),
      engineEvents.on('storage:open', () => setShowStorageModal(true)),
      engineEvents.on('coop:open', () => setShowCoopModal(true)),
      engineEvents.on('presence:update', ({ scene, x, y }) => {
        lastPresenceRef.current = { scene, x, y };
        if (!demoOnly) broadcastPresence(scene, x, y);
      }),
      engineEvents.on('farmShop:open', ({ tab }) => {
        setShopTab(tab ?? 'seeds');
        setShowShopModal(true);
      }),
      engineEvents.on('decor:slotTapped', ({ slotIndex }) => {
        if (slotIndex >= 0) setSelectedDecorSlot(slotIndex);
        setShopTab('decor');
        setShowShopModal(true);
      }),
      engineEvents.on('broadcast:petMove', (evt) => {
        if (!demoOnly) broadcastPetMove(evt);
      }),
      engineEvents.on('pet:positionCheckpoint', (cp) => {
        if (demoOnly) {
          mutateDemo((s) => ({
            ...s,
            pets: s.pets.map((p) =>
              p.id === cp.petId
                ? { ...p, world_scene: cp.scene, world_x: cp.x, world_y: cp.y, facing: cp.facing, current_action: cp.action }
                : p
            ),
          }));
        } else {
          void savePetWorldPosition(cp.petId, cp.scene, cp.x, cp.y, cp.facing, cp.action);
        }
      }),
      engineEvents.on('decoration:moved', (d) => {
        if (demoOnly) {
          mutateDemo((s) => {
            const idx = s.decorations.findIndex((row) => row.room === d.room && row.slot_index === d.slotIndex);
            const nextRow = {
              id: idx >= 0 ? s.decorations[idx]!.id : `demo-deco-${d.room}-${d.slotIndex}`,
              couple_id: 'demo-couple-local',
              item_id: d.itemId,
              room: d.room,
              slot_index: d.slotIndex,
              placed_by: 'demo-user-a',
              pos_x: d.x,
              pos_y: d.y,
              rotation: d.rotation,
              flipped: d.flipped,
            };
            const list = [...s.decorations];
            if (idx >= 0) list[idx] = nextRow;
            else list.push(nextRow);
            return { ...s, decorations: list };
          });
          uiEvents.emit('decoration:saveResult', { requestId: d.requestId, ok: true });
          notify('success', 'Đã lưu vị trí nội thất!');
        } else {
          void saveDecorationLayout(d.room, d.itemId, d.slotIndex, d.x, d.y, d.flipped, d.rotation).then((res) => {
            uiEvents.emit('decoration:saveResult', {
              requestId: d.requestId,
              ok: res.ok,
              decoration: res.decoration,
              error: res.error,
            });
          });
        }
      }),
      engineEvents.on('modal:open', ({ modal, targetId }) => {
        if (modal === 'seed_picker' && targetId) setSeedModalPlotId(targetId);
        else if (modal === 'food_picker') setFoodModalPetId(targetId ?? (activePetIdRef.current || activeWorldRef.current.pets[0]?.id || ''));
        else if (!demoOnly) {
          if (modal === 'mailbox' || modal === 'couple') setActiveTab('couple');
          else if (modal === 'shop') setActiveTab('farm');
          else if (modal === 'bag') setActiveTab('house');
          else if (modal === 'pet_style') setActiveTab('pet');
        } else {
          notify('info', modal === 'mailbox' ? 'Hộp thư tình yêu (kết nối Supabase để gửi thư thật).' : 'Tính năng đầy đủ mở khóa khi kết nối Supabase.');
        }
      }),
      engineEvents.on('pet:actionRequest', (req) => {
        if (demoOnly) {
          let blockedMsg: string | null = null;
          mutateDemo((s) => {
            const now = new Date().toISOString();
            const inv = { ...s.inventories };
            let bathUses = s.couple.bath_sponge_uses ?? 5;
            if (req.action === 'bathe') {
              if (bathUses <= 0) {
                blockedMsg = `Đã hết lượt bông tắm! Hãy mua thêm Bông Tắm (${BATH_SPONGE_COST} xu / +${BATH_SPONGE_USES_PER_BUY} lượt).`;
                return s;
              }
              bathUses -= 1;
            }
            if (req.action === 'feed' && req.itemId && (inv[req.itemId] ?? 0) > 0) {
              inv[req.itemId] = (inv[req.itemId] ?? 1) - 1;
            }
            return {
              ...s,
              inventories: inv,
              couple: { ...s.couple, bath_sponge_uses: bathUses, hearts: s.couple.hearts + 1, xp: s.couple.xp + 5 },
              pets: s.pets.map((p) => {
                if (p.id !== req.petId) return p;
                if (req.action === 'feed') {
                  const foodBoost =
                    req.itemId === 'food_gourmet'
                      ? { hunger: 48, happiness: 18, energy: 0 }
                      : req.itemId === 'food_biscuit'
                        ? { hunger: 32, happiness: 10, energy: 0 }
                        : req.itemId === 'food_milk'
                          ? { hunger: 26, happiness: 8, energy: 16 }
                          : { hunger: 16, happiness: 8, energy: 0 };
                  return {
                    ...p,
                    hunger: Math.min(100, p.hunger + foodBoost.hunger),
                    happiness: Math.min(100, p.happiness + foodBoost.happiness),
                    energy: Math.min(100, p.energy + foodBoost.energy),
                    last_stat_sync_at: now,
                  };
                }
                if (req.action === 'play') return { ...p, happiness: Math.min(100, p.happiness + 18), energy: Math.max(0, p.energy - 8), last_stat_sync_at: now };
                if (req.action === 'bathe') return { ...p, hygiene: 100, happiness: Math.min(100, p.happiness + 12), last_stat_sync_at: now };
                if (req.action === 'sleep') return { ...p, is_sleeping: !p.is_sleeping, energy: !p.is_sleeping ? p.energy : Math.min(100, p.energy + 18), last_stat_sync_at: now };
                return { ...p, happiness: Math.min(100, p.happiness + 10), last_stat_sync_at: now };
              }),
            };
          });
          if (blockedMsg) {
            notify('error', blockedMsg);
            return;
          }
          // YardScene already displays a cozy completion toast after the tub animation
          if (req.action === 'bathe' && req.scene === 'yard') return;
          notify(
            'success',
            req.action === 'feed'
              ? 'Măm măm! Độ no đã tăng lên.'
              : req.action === 'bathe'
                ? 'Sạch bong kin kít! Độ sạch 100%.'
                : req.action === 'sleep'
                  ? 'Đã đổi trạng thái nghỉ ngơi!'
                  : 'Bé rất vui khi chơi cùng bạn!'
          );
        } else {
          void petAction(req.petId, req.action, req.itemId ?? null);
        }
      }),
      engineEvents.on('plot:interactRequest', (req) => {
        if (demoOnly) {
          let blockedMsg: string | null = null;
          mutateDemo((s) => {
            const now = new Date().toISOString();
            const inv = { ...s.inventories };
            let coins = s.couple.coins;
            let xp = s.couple.xp;
            const plots = s.farmPlots.map((p) => {
              if (p.id !== req.plotId) return p;
              if (req.action === 'unlock') {
                const unlockCost = getPlotUnlockCost(p.plot_index);
                if (coins >= unlockCost) {
                  coins -= unlockCost;
                  return { ...p, is_unlocked: true };
                }
                blockedMsg = `Cần ${unlockCost} xu để mở ô đất này!`;
                return p;
              }
              if (req.action === 'plant' && req.cropId && !p.crop_id) {
                const cropDef = s.crops.find((c) => c.id === req.cropId);
                if (!cropDef) return p;
                if ((inv[cropDef.seed_item_id] ?? 0) < 1) {
                  blockedMsg = `Đã hết hạt ${cropDef.name_vi}!`;
                  return p;
                }
                inv[cropDef.seed_item_id] = (inv[cropDef.seed_item_id] ?? 1) - 1;
                const readyAt = new Date(Date.now() + cropDef.growth_seconds * 1000).toISOString();
                return { ...p, crop_id: cropDef.id, planted_at: now, ready_at: readyAt, watered_at: null, fertilized_at: null };
              }
              if (req.action === 'water') {
                if (!p.crop_id || !p.ready_at || p.watered_at) return p;
                const remMs = Date.parse(p.ready_at) - Date.now();
                if (remMs <= 0) return p;
                const cropDef = s.crops.find((c) => c.id === p.crop_id);
                const boostMs = (cropDef?.water_boost_seconds ?? 8) * 1000;
                const nextReadyMs = Math.max(Date.now(), Date.parse(p.ready_at) - boostMs);
                return { ...p, watered_at: now, ready_at: new Date(nextReadyMs).toISOString() };
              }
              if (req.action === 'harvest' && p.crop_id) {
                if (getRemainingSeconds(p.ready_at) > 0) {
                  blockedMsg = 'Cây chưa chín, hãy đợi thêm nhé!';
                  return p;
                }
                const cropDef = s.crops.find((c) => c.id === p.crop_id);
                const key = `crop_${p.crop_id}`;
                const st = computeStorageSummary(inv, s.items, s.siloLevel ?? 1, s.barnLevel ?? 1);
                if (st.siloUsed + 3 > st.siloCapacity) {
                  blockedMsg = `Kho Silo đã đầy (${st.siloUsed}/${st.siloCapacity})! Hãy bán bớt nông sản hoặc nâng cấp kho.`;
                  return p;
                }
                inv[key] = (inv[key] ?? 0) + 2;
                // Strictly 1 replacement seed: prevents seed duplication loop & soft-locks
                if (cropDef) {
                  inv[cropDef.seed_item_id] = (inv[cropDef.seed_item_id] ?? 0) + 1;
                  xp += cropDef.xp_reward;
                }
                return { ...p, crop_id: null, planted_at: null, watered_at: null, fertilized_at: null, ready_at: null };
              }
              if (req.action === 'fertilize') {
                if (!p.crop_id) return p;
                if (p.fertilized_at) {
                  blockedMsg = 'Ô đất này đã được bón phân rồi!';
                  return p;
                }
                if ((inv.fertilizer_organic ?? 0) < 1) {
                  blockedMsg = 'Đã hết phân bón hữu cơ! Hãy mua thêm ở Cửa hàng nhé.';
                  return p;
                }
                inv.fertilizer_organic = (inv.fertilizer_organic ?? 1) - 1;
                return { ...p, fertilized_at: now, ready_at: new Date(Date.now() - 1000).toISOString() };
              }
              return p;
            });
            return { ...s, inventories: inv, couple: { ...s.couple, coins, xp }, farmPlots: plots };
          });
          if (blockedMsg) {
            notify('error', blockedMsg);
          } else if (!req.silentBatch) {
            notify(
              'success',
              req.action === 'harvest'
                ? 'Thu hoạch thành công! +2 nông sản & +1 hạt giống'
                : req.action === 'water'
                  ? 'Đã tưới nước mát cho cây!'
                  : req.action === 'plant'
                    ? 'Đã gieo hạt!'
                    : req.action === 'unlock'
                      ? 'Đã mở khóa ô đất mới!'
                      : 'Đã bón phân hữu cơ!'
            );
          }
        } else {
          if (req.action === 'unlock') void unlockPlot(req.plotIndex);
          else if (req.action === 'plant' && req.cropId) void plantCrop(req.plotId, req.cropId);
          else if (req.action === 'harvest') void harvestPlot(req.plotId);
          else if (req.action === 'water' || req.action === 'fertilize') void tendPlot(req.plotId, req.action);
        }
      }),
      engineEvents.on('animal:interactRequest', (req) => {
        if (demoOnly) {
          let feedMsg: string | null = null;
          let blockedMsg: string | null = null;
          mutateDemo((s) => {
            const now = new Date().toISOString();
            let coins = s.couple.coins;
            const inv = { ...s.inventories };
            const animals = s.farmAnimals.map((a) => {
              if (a.id !== req.animalId) return a;
              if (req.action === 'collect') {
                const st = computeStorageSummary(inv, s.items, s.siloLevel ?? 1, s.barnLevel ?? 1);
                if (st.barnUsed + 1 > st.barnCapacity) {
                  blockedMsg = `Kho Nông Trại đã đầy (${st.barnUsed}/${st.barnCapacity})! Sản phẩm vẫn nằm ở chuồng — hãy bán bớt hoặc nâng cấp kho.`;
                  return a;
                }
                inv[a.product_item_id] = (inv[a.product_item_id] ?? 0) + 1;
                return { ...a, total_collected: a.total_collected + 1, product_ready_at: null, fed_at: null };
              }
              const pen = getPenForSpecies(a.species);
              const feedId = req.feedItemId ?? pen.feedItemId;
              if ((inv[feedId] ?? 0) >= 1) {
                inv[feedId] = (inv[feedId] ?? 1) - 1;
                feedMsg = `Đã cho ${a.name} ăn ${pen.feedLabelVi}!`;
              } else {
                blockedMsg = `Đã hết ${pen.feedLabelVi}! Thức ăn chăn nuôi chỉ được chế biến tại Máy Xay Cám.`;
                return a;
              }
              return {
                ...a,
                fed_at: now,
                product_ready_at: a.product_ready_at ?? new Date(Date.now() + a.production_seconds * 1000).toISOString(),
                happiness: Math.min(100, a.happiness + 10),
              };
            });
            return { ...s, couple: { ...s.couple, coins }, inventories: inv, farmAnimals: animals };
          });
          if (blockedMsg) {
            notify('error', blockedMsg);
          } else if (!req.silentBatch) {
            notify('success', req.action === 'collect' ? 'Đã thu hoạch sản phẩm vào Kho Nông Trại!' : feedMsg ?? 'Đã cho vật nuôi ăn!');
          }
        } else {
          void interactAnimal(req.animalId, req.action, req.feedItemId);
        }
      }),
    ];

    return () => {
      window.clearTimeout(safetyTimer);
      if (hydrateTimerRef.current) window.clearTimeout(hydrateTimerRef.current);
      for (const u of unsubs) u();
      destroyTogetherGardenGame();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Factory Actions (Server-Authoritative in Live Mode!) ----
  const handleBuildFactory = async (factoryId: FactoryId) => {
    const def = FACTORY_CATALOG.find((f) => f.id === factoryId);
    if (!def) return;
    if (demoOnly) {
      if ((demoState.couple.coins ?? 0) < def.buildCost) {
        notify('error', `Cần ${def.buildCost} xu để xây ${def.nameVi}!`);
        return;
      }
      soundEngine.playFactoryBuild();
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - def.buildCost, xp: s.couple.xp + 35 },
        factories: s.factories.map((f) => (f.id === factoryId ? { ...f, isBuilt: true } : f)),
      }));
      notify('success', `🏗️ Đã xây xong ${def.nameVi}! Chạm để bắt đầu sản xuất.`);
    } else {
      const ok = await buildFactory(factoryId);
      if (ok) soundEngine.playFactoryBuild();
    }
  };

  const handleUpgradeFactorySlots = async (factoryId: FactoryId) => {
    const st = activeFactories.find((f) => f.id === factoryId);
    if (!st) return;
    const cost = getFactorySlotUpgradeCost(st.slotCount);
    if (demoOnly) {
      if (demoState.couple.coins < cost) {
        notify('error', `Cần ${cost} xu để mở thêm ô sản xuất!`);
        return;
      }
      soundEngine.playFactoryBuild();
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - cost, xp: s.couple.xp + 20 },
        factories: s.factories.map((f) =>
          f.id === factoryId ? { ...f, slotCount: Math.min(5, f.slotCount + 1), level: Math.min(5, f.level + 1) } : f
        ),
      }));
      notify('success', `✨ Đã mở thêm ô hàng đợi (${Math.min(5, st.slotCount + 1)}/5)!`);
    } else {
      const ok = await upgradeFactorySlots(factoryId);
      if (ok) soundEngine.playFactoryBuild();
    }
  };

  const handleStartCraft = async (factoryId: FactoryId, recipeId: string) => {
    const def = FACTORY_CATALOG.find((f) => f.id === factoryId);
    const rec = def?.recipes.find((r) => r.id === recipeId);
    if (!def || !rec) return;
    if (demoOnly) {
      const curFactory = demoState.factories.find((f) => f.id === factoryId);
      if (!curFactory) return;
      if (curFactory.jobs.length >= curFactory.slotCount) {
        notify('error', `Hàng đợi đã đầy (${curFactory.jobs.length}/${curFactory.slotCount})! Hãy thu hoạch hoặc mở thêm ô.`);
        return;
      }
      const hasAll = rec.ingredients.every((ing) => (demoState.inventories[ing.itemId] ?? 0) >= ing.qty);
      if (!hasAll) {
        notify('error', 'Chưa đủ nguyên liệu trong kho!');
        return;
      }
      const lastReadyMs = curFactory.jobs.reduce((max, j) => Math.max(max, Date.parse(j.readyAt)), Date.now());
      const startMs = Math.max(Date.now(), lastReadyMs);
      const startedAt = new Date(startMs).toISOString();
      const readyAt = new Date(startMs + rec.durationSec * 1000).toISOString();
      const newJob: FactoryJobState = {
        id: `demo-job-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        recipeId: rec.id,
        outputItemId: rec.outputItemId,
        outputQty: rec.outputQty,
        coinBonus: rec.coinBonus,
        xpReward: rec.xpReward,
        startedAt,
        readyAt,
      };
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        for (const ing of rec.ingredients) {
          inv[ing.itemId] = Math.max(0, (inv[ing.itemId] ?? 0) - ing.qty);
        }
        return {
          ...s,
          inventories: inv,
          factories: s.factories.map((f) => {
            if (f.id !== factoryId) return f;
            const nextJobs = [...f.jobs, newJob].sort((a, b) => Date.parse(a.readyAt) - Date.parse(b.readyAt));
            const head = nextJobs[0] ?? null;
            return {
              ...f,
              jobs: nextJobs,
              activeRecipeId: head?.recipeId ?? null,
              startedAt: head?.startedAt ?? null,
              readyAt: head?.readyAt ?? null,
            };
          }),
        };
      });
      soundEngine.playPlace();
      notify('success', `${rec.emoji} Đã xếp ${rec.nameVi} vào hàng đợi (${formatCountdown(rec.durationSec)})!`);
    } else {
      const ok = await startFactoryJob(factoryId, recipeId);
      if (ok) soundEngine.playPlace();
    }
  };

  const handleCollectJob = async (factoryId: FactoryId, job: FactoryJobState) => {
    const def = FACTORY_CATALOG.find((f) => f.id === factoryId);
    const rec = def?.recipes.find((r) => r.id === job.recipeId);
    if (demoOnly) {
      const st = computeStorageSummary(
        demoState.inventories,
        demoState.items,
        demoState.siloLevel ?? 1,
        demoState.barnLevel ?? 1
      );
      if (st.barnUsed + job.outputQty > st.barnCapacity) {
        notify(
          'error',
          `Kho Nông Trại đã đầy (${st.barnUsed}/${st.barnCapacity})! Hãy bán bớt vật phẩm hoặc nâng cấp kho.`
        );
        return;
      }
      soundEngine.playHarvest();
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        inv[job.outputItemId] = (inv[job.outputItemId] ?? 0) + job.outputQty;
        return {
          ...s,
          inventories: inv,
          couple: { ...s.couple, coins: s.couple.coins + job.coinBonus, xp: s.couple.xp + job.xpReward },
          factories: s.factories.map((f) => {
            if (f.id !== factoryId) return f;
            const nextJobs = f.jobs.filter((j) => j.id !== job.id);
            const head = nextJobs[0] ?? null;
            return {
              ...f,
              jobs: nextJobs,
              activeRecipeId: head?.recipeId ?? null,
              startedAt: head?.startedAt ?? null,
              readyAt: head?.readyAt ?? null,
              totalProduced: f.totalProduced + job.outputQty,
            };
          }),
        };
      });
      notify('success', `✨ Đã nhận ${job.outputQty}x ${rec?.nameVi ?? 'sản phẩm'} (+${job.coinBonus} xu)!`);
    } else {
      const ok = await collectFactoryJob(job.id);
      if (ok) soundEngine.playHarvest();
    }
  };

  const handleCollectFactory = (factoryId: FactoryId) => {
    const fState = activeFactoriesRef.current.find((x) => x.id === factoryId);
    const readyJob = fState?.jobs.find((j) => getRemainingSeconds(j.readyAt) === 0);
    if (readyJob) {
      void handleCollectJob(factoryId, readyJob);
    } else {
      setOpenFactoryId(factoryId);
    }
  };

  const handleBuyBathSponge = async () => {
    if (demoOnly) {
      const curUses = demoState.couple.bath_sponge_uses ?? 5;
      if (curUses + BATH_SPONGE_USES_PER_BUY > BATH_SPONGE_MAX_USES) {
        notify('info', `Bông tắm đã đạt tối đa ${BATH_SPONGE_MAX_USES} lượt dự trữ.`);
        return;
      }
      if (demoState.couple.coins < BATH_SPONGE_COST) {
        notify('error', `Cần ${BATH_SPONGE_COST} xu để mua Bông Tắm Bong Bóng!`);
        return;
      }
      soundEngine.playPlace();
      mutateDemo((s) => ({
        ...s,
        couple: {
          ...s.couple,
          coins: s.couple.coins - BATH_SPONGE_COST,
          bath_sponge_uses: Math.min(BATH_SPONGE_MAX_USES, (s.couple.bath_sponge_uses ?? 5) + BATH_SPONGE_USES_PER_BUY),
        },
      }));
      notify('success', `🫧 Đã mua Bông Tắm (+${BATH_SPONGE_USES_PER_BUY} lượt tắm)!`);
    } else {
      await buyBathSponge();
    }
  };

  const handleBuyFishingRod = async () => {
    if (demoOnly) {
      const curUses = demoState.couple.fishing_rod_uses ?? 5;
      if (curUses + FISHING_ROD_USES_PER_BUY > FISHING_ROD_MAX_USES) {
        notify('info', `Cần câu đã đạt tối đa ${FISHING_ROD_MAX_USES} lượt dự trữ.`);
        return;
      }
      if (demoState.couple.coins < FISHING_ROD_COST) {
        notify('error', `Cần ${FISHING_ROD_COST} xu để mua Cần Câu Gỗ!`);
        return;
      }
      soundEngine.playPlace();
      mutateDemo((s) => ({
        ...s,
        couple: {
          ...s.couple,
          coins: s.couple.coins - FISHING_ROD_COST,
          fishing_rod_uses: Math.min(FISHING_ROD_MAX_USES, (s.couple.fishing_rod_uses ?? 5) + FISHING_ROD_USES_PER_BUY),
        },
      }));
      notify('success', `🎣 Đã mua Cần Câu Gỗ (+${FISHING_ROD_USES_PER_BUY} lượt câu)!`);
    } else {
      await buyFishingRod();
    }
  };

  const handleUpgradeStorage = async (storageType: 'silo' | 'barn') => {
    if (demoOnly) {
      const curLv = storageType === 'silo' ? (demoState.siloLevel ?? 1) : (demoState.barnLevel ?? 1);
      const cost = getStorageUpgradeCost(curLv);
      if (demoState.couple.coins < cost) {
        notify('error', `Cần ${cost} xu để nâng cấp ${storageType === 'silo' ? 'Silo' : 'Kho Nông Trại'}!`);
        return;
      }
      soundEngine.playFactoryBuild();
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - cost, xp: s.couple.xp + 35 },
        siloLevel: storageType === 'silo' ? (s.siloLevel ?? 1) + 1 : (s.siloLevel ?? 1),
        barnLevel: storageType === 'barn' ? (s.barnLevel ?? 1) + 1 : (s.barnLevel ?? 1),
      }));
      notify(
        'success',
        storageType === 'silo' ? '🌾 Đã nâng cấp Silo (+30 chỗ)!' : '🏚️ Đã nâng cấp Kho Nông Trại (+25 chỗ)!'
      );
    } else {
      await upgradeStorage(storageType);
    }
  };

  // ---- Order Board & Delivery Truck Action ----
  const handleFulfillOrder = async (order: OrderItem) => {
    const canFulfill = order.requirements.every((r) => (activeInventories[r.item_id] ?? 0) >= r.qty);
    if (!canFulfill) {
      notify('error', 'Chưa đủ nguyên liệu để giao đơn này!');
      return;
    }
    if (demoOnly) {
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        for (const r of order.requirements) {
          inv[r.item_id] = Math.max(0, (inv[r.item_id] ?? 0) - r.qty);
        }
        const remaining = s.orders.filter((o) => o.id !== order.id);
        return {
          ...s,
          inventories: inv,
          orders: [...remaining, createReplacementDemoOrder(Date.now() + remaining.length, s.couple.level)],
          couple: {
            ...s.couple,
            coins: s.couple.coins + order.reward_coins,
            hearts: s.couple.hearts + order.reward_hearts,
            xp: s.couple.xp + order.reward_xp,
          },
        };
      });
      setShowOrdersModal(false);
      uiEvents.emit('truck:deliver', { orderId: order.id });
      notify('success', `🚚 Xe tải đang giao đơn ${order.customer_name}! (+${order.reward_coins} xu)`);
    } else {
      const ok = await fulfillOrder(order.id);
      if (ok) {
        setShowOrdersModal(false);
        uiEvents.emit('truck:deliver', { orderId: order.id });
      }
    }
  };

  // ---- Quick Shop Actions (Seeds / Sell / Animals) ----
  const handleQuickBuyItem = async (itemId: string, qty = 1) => {
    const item = activeWorld.items.find((i) => i.id === itemId);
    if (!item || item.buy_price <= 0) return;
    if (demoOnly) {
      const cost = item.buy_price * qty;
      if (demoState.couple.coins < cost) {
        notify('error', `Không đủ xu (cần ${cost} xu)!`);
        return;
      }
      const st = computeStorageSummary(
        demoState.inventories,
        demoState.items,
        demoState.siloLevel ?? 1,
        demoState.barnLevel ?? 1
      );
      const storageType = getItemStorageType(item.category);
      if (storageType === 'silo' && st.siloUsed + qty > st.siloCapacity) {
        notify('error', `Kho Silo đã đầy (${st.siloUsed}/${st.siloCapacity})! Hãy bán bớt hoặc nâng cấp kho.`);
        return;
      }
      if (storageType === 'barn' && st.barnUsed + qty > st.barnCapacity) {
        notify('error', `Kho Nông Trại đã đầy (${st.barnUsed}/${st.barnCapacity})! Hãy bán bớt hoặc nâng cấp kho.`);
        return;
      }
      soundEngine.playPlace();
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - cost },
        inventories: { ...s.inventories, [itemId]: (s.inventories[itemId] ?? 0) + qty },
      }));
      notify('success', `Đã mua ${qty}x ${item.name_vi}!`);
    } else {
      await buyItem(itemId, qty);
    }
  };

  const handleQuickSellItem = async (itemId: string, qty = 1) => {
    const item = activeWorld.items.find((i) => i.id === itemId);
    if (!item || item.sell_price <= 0) return;
    if (demoOnly) {
      if ((demoState.inventories[itemId] ?? 0) < qty) return;
      const earned = item.sell_price * qty;
      soundEngine.playHarvest();
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        inv[itemId] = Math.max(0, (inv[itemId] ?? 0) - qty);
        if (inv[itemId] === 0) delete inv[itemId];
        return {
          ...s,
          // v0.7.3 Hay Day trade-off: direct sale = 100% coins, 0 XP
          couple: { ...s.couple, coins: s.couple.coins + earned },
          inventories: inv,
        };
      });
      notify('success', `Đã bán ${qty}x ${item.name_vi} (+${earned} xu)!`);
    } else {
      await sellItem(itemId, qty);
    }
  };

  const handleQuickBuyAnimal = async (species: AnimalSpecies, name: string) => {
    const meta = ANIMAL_META[species];
    const econ = ANIMAL_ECONOMY[species];
    if (demoOnly) {
      if (demoState.farmAnimals.length >= 12) {
        notify('error', 'Chuồng trại Demo đã đầy (tối đa 12 vật nuôi)!');
        return;
      }
      if (demoState.couple.coins < econ.cost) {
        notify('error', `Cần ${econ.cost} xu để mua ${meta.label}!`);
        return;
      }
      soundEngine.playFactoryBuild();
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - econ.cost, xp: s.couple.xp + 25 },
        farmAnimals: [
          ...s.farmAnimals,
          {
            id: `demo-animal-${Date.now()}`,
            couple_id: 'demo-couple-local',
            farm_id: 'demo-farm-local',
            species,
            name: name.trim() || meta.label,
            product_item_id: econ.productItemId,
            production_seconds: econ.productionSecondsDemo,
            fed_at: null,
            product_ready_at: null,
            happiness: 85,
            total_collected: 0,
          },
        ],
      }));
      notify('success', `Chào mừng ${name || meta.label} về chuồng trại!`);
    } else {
      await buyAnimal(species, name.trim() || meta.label);
    }
  };

  // ---- P2: Free Building Buy / Place / Store ----
  const handleBuyBuildable = async (buildingKey: string) => {
    const def = getBuildableDef(buildingKey);
    if (!def) return;
    if (demoOnly) {
      if (demoState.couple.coins < def.cost) {
        notify('error', `Cần ${def.cost} xu để mua ${def.nameVi}!`);
        return;
      }
      if (demoState.couple.level < def.unlockLevel) {
        notify('error', `Cần đạt cấp ${def.unlockLevel} để mở khóa ${def.nameVi}!`);
        return;
      }
      soundEngine.playFactoryBuild();
      const newBuilding: WorldBuildingItem = {
        id: `wb-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        buildingKey: def.buildingKey,
        nameVi: def.nameVi,
        category: def.category,
        texture: def.texture,
        status: 'inventory',
        worldX: 960,
        worldY: 700,
        footprintW: def.footprintW,
        footprintH: def.footprintH,
        rotation: 0,
        flipped: false,
        level: 1,
        essential: false,
      };
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - def.cost, xp: s.couple.xp + 25 },
        worldBuildings: [...s.worldBuildings, newBuilding],
      }));
      notify('success', `${def.emoji} Đã mua ${def.nameVi}! Bấm "Đặt vào vườn" để chọn vị trí.`);
    } else {
      const res = await buyWorldBuilding(buildingKey);
      if (res.ok) soundEngine.playFactoryBuild();
    }
  };

  const handleStartPlaceBuilding = (buildingId: string) => {
    const target = activeWorldBuildings.find((b) => b.id === buildingId);
    if (target) {
      setSelectedYardBuilding({
        id: target.id,
        buildingKey: target.buildingKey,
        nameVi: target.nameVi,
        category: target.category,
        rotation: target.rotation,
        flipped: target.flipped,
        essential: target.essential,
      });
    }
    setShowShopModal(false);
    setBuildEditYard(true);
    setPlacingBuildingId(buildingId);
    setFarmTool('build_edit');
    uiEvents.emit('world:startPlacement', { buildingId });
  };

  const handleStoreBuilding = async (buildingId: string) => {
    const target = activeWorldBuildings.find((b) => b.id === buildingId);
    if (!target || target.essential) {
      notify('info', 'Công trình thiết yếu không thể cất kho.');
      return;
    }
    if (demoOnly) {
      mutateDemo((s) => ({
        ...s,
        worldBuildings: s.worldBuildings.map((b) => (b.id === buildingId ? { ...b, status: 'inventory' } : b)),
      }));
      uiEvents.emit('world:cancelPlacement', undefined);
      setPlacingBuildingId(null);
      setSelectedYardBuilding(null);
      notify('info', `Đã cất "${target.nameVi}" vào Kho xây dựng.`);
    } else {
      const res = await storeWorldBuilding(buildingId);
      if (res.ok) {
        uiEvents.emit('world:cancelPlacement', undefined);
        setPlacingBuildingId(null);
        setSelectedYardBuilding(null);
      }
    }
  };

  // ---- Garden Decor Purchase & Placement (Server-Authoritative!) ----
  const handlePlaceYardDecor = async (decorId: string) => {
    const def = YARD_DECOR_CATALOG.find((d) => d.id === decorId);
    if (!def) return;
    if (demoOnly) {
      if (demoState.couple.coins < def.cost) {
        notify('error', `Cần ${def.cost} xu để mua ${def.nameVi}!`);
        return;
      }
      soundEngine.playPlace();
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - def.cost, xp: s.couple.xp + 20 },
        yardDecor: [
          ...s.yardDecor.filter((d) => d.slotIndex !== selectedDecorSlot),
          { slotIndex: selectedDecorSlot, decorId },
        ],
      }));
      const slotLabel = YARD_DECOR_SLOTS.find((sl) => sl.slotIndex === selectedDecorSlot)?.label ?? 'sân vườn';
      notify('success', `${def.emoji} Đã đặt ${def.nameVi} tại ${slotLabel}!`);
      setShowShopModal(false);
    } else {
      const ok = await placeYardDecor(decorId, selectedDecorSlot);
      if (ok) {
        soundEngine.playPlace();
        setShowShopModal(false);
      }
    }
  };

  const handleWheelAction = (actionId: string) => {
    if (!wheel) return;
    const pid = wheel.kind === 'pet' ? wheel.targetId : selectedPetId || activeWorld.pets[0]?.id || '';
    if (actionId === 'fish') {
      uiEvents.emit('fishing:start', { petId: pid });
    } else if (actionId === 'pet' || actionId === 'feed' || actionId === 'play' || actionId === 'bathe' || actionId === 'sleep' || actionId === 'feed_quick' || actionId === 'play_ball' || actionId === 'sleep_pet') {
      const cmd = actionId.replace('_quick', '').replace('_ball', '').replace('_pet', '') as 'pet' | 'feed' | 'play' | 'bathe' | 'sleep';
      uiEvents.emit('pet:command', { petId: pid, command: cmd });
    } else if (actionId === 'pick_food') {
      setFoodModalPetId(pid);
    } else if (actionId === 'style') {
      if (!demoOnly) setActiveTab('pet');
      else notify('info', 'Tùy chỉnh phụ kiện mở khóa khi kết nối Supabase.');
    } else if (actionId === 'open_shop' || actionId === 'open_seeds') {
      setShopTab('seeds');
      setShowShopModal(true);
    } else if (actionId === 'open_sell') {
      setShopTab('sell');
      setShowShopModal(true);
    } else if (actionId === 'open_animals') {
      setShopTab('animals');
      setShowShopModal(true);
    } else if (actionId === 'open_orders') {
      setShowOrdersModal(true);
    } else if (actionId === 'open_storage') {
      setShowStorageModal(true);
    } else if (actionId === 'open_farm_station') {
      setStationTray({ kind: 'farm' });
    } else if (actionId === 'open_decor_shop') {
      setShopTab('decor');
      setShowShopModal(true);
    } else if (actionId === 'open_bag') {
      if (!demoOnly) setActiveTab('house');
      else notify('info', 'Kho đồ chung mở khóa khi kết nối Supabase.');
    } else if (actionId === 'open_couple') {
      if (!demoOnly) setActiveTab('couple');
    } else if (actionId === 'feed_animals') {
      notify('success', 'Hãy chạm trực tiếp vào gà/bò/cừu trong chuồng để thu hoạch nhé!');
    } else if (actionId === 'sit_tea') {
      uiEvents.emit('pet:command', { petId: pid, command: 'pet' });
    }
    setWheel(null);
  };

  const handlePlantSeed = (cropId: string) => {
    if (!seedModalPlotId) return;
    const crop = activeWorld.crops.find((c) => c.id === cropId);
    if (!crop) return;
    if (demoOnly) {
      if ((activeInventories[crop.seed_item_id] ?? 0) < 1) {
        notify('error', `Đã hết hạt ${crop.name_vi}! Hãy mua thêm nhé.`);
        return;
      }
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        if ((inv[crop.seed_item_id] ?? 0) < 1) return s;
        inv[crop.seed_item_id] = (inv[crop.seed_item_id] ?? 1) - 1;
        const now = new Date().toISOString();
        const readyAt = new Date(Date.now() + crop.growth_seconds * 1000).toISOString();
        return {
          ...s,
          inventories: inv,
          farmPlots: s.farmPlots.map((p) =>
            p.id === seedModalPlotId ? { ...p, crop_id: crop.id, planted_at: now, ready_at: readyAt, watered_at: null } : p
          ),
        };
      });
      notify('success', `Đã gieo hạt ${crop.name_vi}! Chạm lại để tưới nước.`);
    } else {
      void plantCrop(seedModalPlotId, crop.id);
    }
    setSeedModalPlotId(null);
  };

  const activePets = activeWorld.pets;
  const activePetId = selectedPetId || activePets[0]?.id || '';
  const activePet = activePets.find((p) => p.id === activePetId) ?? activePets[0];
  const foodItems = activeWorld.items.filter((i) => i.category === 'pet_food');
  const openFactoryDef = openFactoryId ? FACTORY_CATALOG.find((f) => f.id === openFactoryId) : null;
  const openFactoryState = openFactoryId ? activeFactories.find((x) => x.id === openFactoryId) : null;
  const seedItems = activeWorld.items.filter((i) => i.category === 'seed' && i.buy_price > 0);
  const sellableItems = activeWorld.items.filter((i) => i.sell_price > 0 && (activeInventories[i.id] ?? 0) > 0);

  const hudSafeClass = demoOnly ? 'tg-hud-safe-inset' : 'tg-hud-safe-x py-1.5 sm:py-2';
  const showDesktopLabels = !isCompactLandscape && viewport.width >= 640;
  const isTwoRowPortraitTop = !isCompactLandscape && viewport.width < 560;
  const showDemoHint = demoOnly && !isCompactLandscape && viewport.height >= 600;
  const isWheelOpen = Boolean(wheel);

  const renderStationTrayPanel = (compact = false) => {
    if (stationTray?.kind === 'farm') {
      return (
        <div
          className={`p-3 rounded-2xl bg-[var(--bg-glass)] border-2 border-[#a4d4ab] shadow-[var(--shadow-float)] backdrop-blur-md space-y-2 anim-pop overflow-y-auto ${
            compact
              ? 'w-[228px] max-w-[40vw] max-h-full'
              : 'w-full sm:w-auto sm:max-w-[348px] max-h-[38dvh] ml-auto'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-xs font-extrabold text-[var(--accent-mint)] truncate">
              🧰 Trạm Dụng Cụ Nông Trại
            </p>
            <button
              onClick={() => setStationTray(null)}
              aria-label="Đóng trạm"
              className="w-8 h-8 -my-1 -mr-1 rounded-full grid place-items-center bg-[var(--bg-surface-mint)] hover:opacity-85 shrink-0"
            >
              <X className="w-4 h-4 text-[var(--text-primary)]" />
            </button>
          </div>
          {/* Seed Shelf */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {activeWorld.crops.map((crop) => {
              const qty = activeInventories[crop.seed_item_id] ?? 0;
              const active = farmTool === 'seed' && activeSeedCropId === crop.id;
              return (
                <button
                  key={crop.id}
                  onClick={() => {
                    setActiveSeedCropId(crop.id);
                    setFarmTool('seed');
                    uiEvents.emit('farm:setTool', { tool: 'seed', cropId: crop.id });
                  }}
                  className={`shrink-0 min-w-[44px] min-h-[44px] px-2 py-1 rounded-xl text-[10px] font-black flex flex-col items-center justify-center border-2 transition-all tabular-nums ${
                    active
                      ? 'bg-[var(--accent-pink)] border-[var(--accent-pink-dark)] text-white shadow-[0_2px_0_var(--accent-pink-dark)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-soft)] text-[var(--text-primary)]'
                  }`}
                >
                  <span className="text-sm leading-tight">{CROP_EMOJI[crop.id] ?? '🌱'}</span>
                  <span className="leading-tight">{qty}</span>
                </button>
              );
            })}
          </div>
          {/* Tools Row */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setFarmTool('harvest');
                uiEvents.emit('farm:setTool', { tool: 'harvest' });
              }}
              className={`flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 border-2 transition-all ${
                farmTool === 'harvest'
                  ? 'bg-[var(--accent-pink)] text-white border-[var(--accent-pink-dark)] shadow-[0_2px_0_var(--accent-pink-dark)]'
                  : 'bg-[var(--bg-surface-butter)] text-[var(--accent-amber)] border-[#ebd09c]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5 shrink-0" /> Liềm
            </button>
            <button
              onClick={() => {
                setFarmTool('water');
                uiEvents.emit('farm:setTool', { tool: 'water' });
              }}
              className={`flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 border-2 transition-all ${
                farmTool === 'water'
                  ? 'bg-[var(--accent-pink)] text-white border-[var(--accent-pink-dark)] shadow-[0_2px_0_var(--accent-pink-dark)]'
                  : 'bg-[var(--bg-surface-sky)] text-[var(--accent-sky)] border-[#aad6ee]'
              }`}
            >
              <Droplets className="w-3.5 h-3.5 shrink-0" /> Tưới
            </button>
            <button
              onClick={() => {
                setFarmTool('select');
                uiEvents.emit('farm:setTool', { tool: 'select' });
              }}
              aria-label="Chế độ di chuyển camera"
              className={`min-w-[38px] min-h-[38px] px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold border-2 grid place-items-center transition-all ${
                farmTool === 'select'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-soft)]'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      );
    }

    if (stationTray?.kind === 'pen' && stationTray.penId) {
      const pen = getPenById(stationTray.penId);
      if (!pen) return null;
      const feedQty = activeInventories[pen.feedItemId] ?? 0;
      return (
        <div
          className={`p-3 rounded-2xl bg-[var(--bg-glass)] border-2 border-[#e6bcc9] shadow-[var(--shadow-float)] backdrop-blur-md space-y-2 anim-pop overflow-y-auto ${
            compact
              ? 'w-[228px] max-w-[40vw] max-h-full'
              : 'w-full sm:w-auto sm:max-w-[328px] max-h-[38dvh] ml-auto'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-xs font-extrabold text-[var(--text-primary)] truncate">
              {pen.emoji} Trạm Chăm Sóc — {pen.nameVi}
            </p>
            <button
              onClick={() => setStationTray(null)}
              aria-label="Đóng trạm chuồng"
              className="w-8 h-8 -my-1 -mr-1 rounded-full grid place-items-center bg-[var(--bg-surface-blush)] hover:opacity-85 shrink-0"
            >
              <X className="w-4 h-4 text-[var(--text-primary)]" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => {
                setFarmTool(pen.feedItemId);
                uiEvents.emit('farm:setTool', { tool: pen.feedItemId });
              }}
              className={`min-h-[46px] px-2 py-1.5 rounded-xl text-[10px] font-extrabold border-2 flex flex-col items-center justify-center gap-0.5 tabular-nums transition-all ${
                farmTool === pen.feedItemId
                  ? 'bg-[var(--accent-pink)] text-white border-[var(--accent-pink-dark)] shadow-[0_2px_0_var(--accent-pink-dark)]'
                  : 'bg-[var(--bg-surface-butter)] text-[var(--accent-amber)] border-[#ebd09c]'
              }`}
            >
              <span className="text-sm">🌾</span>
              <span className="truncate max-w-full">
                {pen.feedLabelVi} ({feedQty})
              </span>
            </button>
            <button
              onClick={() => {
                setFarmTool(pen.collectTool);
                uiEvents.emit('farm:setTool', { tool: pen.collectTool });
              }}
              className={`min-h-[46px] px-2 py-1.5 rounded-xl text-[10px] font-extrabold border-2 flex flex-col items-center justify-center gap-0.5 transition-all ${
                farmTool === pen.collectTool
                  ? 'bg-[var(--accent-pink)] text-white border-[var(--accent-pink-dark)] shadow-[0_2px_0_var(--accent-pink-dark)]'
                  : 'bg-[var(--bg-surface-mint)] text-[var(--accent-mint)] border-[#a4d4ab]'
              }`}
            >
              <span className="text-sm">{pen.collectToolEmoji}</span>
              <span className="truncate max-w-full">{pen.collectToolLabelVi}</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              onClick={() => {
                setShopTab('animals');
                setShowShopModal(true);
              }}
              className="text-[10.5px] font-extrabold text-[var(--accent-pink)] underline py-1"
            >
              + Mua thêm vật nuôi
            </button>
            <button
              onClick={() => {
                setFarmTool('select');
                uiEvents.emit('farm:setTool', { tool: 'select' });
              }}
              className="btn-soft px-2.5 py-1 text-[10px]"
            >
              Di chuyển camera
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const renderPetSelectorButtons = (vertical = false) =>
    activePets.map((p) => {
      const active = p.id === activePetId;
      const icon =
        p.species === 'bunny'
          ? '🐰'
          : p.species === 'panda'
            ? '🐼'
            : p.species === 'fox'
              ? '🦊'
              : p.species === 'dog' || p.species === 'shiba'
                ? '🐶'
                : '🐱';
      return (
        <button
          key={p.id}
          onClick={() => {
            setSelectedPetId(p.id);
            uiEvents.emit('pet:select', { petId: p.id });
            uiEvents.emit('camera:reset', undefined);
          }}
          className={`shrink-0 ${
            vertical ? 'px-2 py-1 min-h-[30px]' : 'px-3 py-1.5 min-h-[38px] tg-touch-target'
          } rounded-full text-[11px] sm:text-xs font-extrabold border-2 flex items-center gap-1 whitespace-nowrap transition-all ${
            active
              ? 'bg-[var(--accent-pink)] text-white border-[var(--accent-pink-dark)] shadow-[0_2px_0_var(--accent-pink-dark)]'
              : 'hud-pill'
          }`}
        >
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{p.name}</span>
        </button>
      );
    });

  const renderQuickCareButtons = (compact = false) => {
    if (!activePet) return null;
    const isNarrow = compact || viewport.isNarrow;
    const baseBtn = compact
      ? 'shrink-0 min-h-[30px] px-2 py-1 rounded-xl text-[10px] font-extrabold border active:translate-y-[1px] flex items-center justify-center gap-1 whitespace-nowrap shadow-[var(--shadow-hud)] backdrop-blur-md'
      : isNarrow
        ? 'shrink-0 min-h-[38px] px-2 py-1.5 rounded-xl text-[10px] font-extrabold border-2 active:translate-y-[1px] whitespace-nowrap shadow-[var(--shadow-hud)] backdrop-blur-md tabular-nums'
        : 'shrink-0 min-h-[38px] tg-touch-target px-2.5 py-1.5 rounded-xl text-[10.5px] sm:text-[11px] font-extrabold border-2 active:translate-y-[1px] whitespace-nowrap shadow-[var(--shadow-hud)] backdrop-blur-md tabular-nums';
    return (
      <>
        <button
          onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'feed' })}
          className={`${baseBtn} bg-[var(--bg-glass)] border-[var(--border-soft)] text-[var(--text-primary)]`}
        >
          {isNarrow ? '🍖 Ăn' : 'Cho ăn'}
        </button>
        <button
          onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'bathe' })}
          className={`${baseBtn} ${
            activeBathUses > 0
              ? 'bg-[var(--bg-surface-sky)]/95 border-[#9ed0ea] text-[var(--accent-sky)]'
              : 'bg-[#fff1f2]/95 border-rose-300 text-rose-600'
          }`}
        >
          {isNarrow ? `🫧 ${activeBathUses}` : `🫧 Tắm (${activeBathUses})`}
        </button>
        <button
          onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'play' })}
          className={`${baseBtn} bg-[var(--bg-glass)] border-[var(--border-soft)] text-[var(--text-primary)]`}
        >
          {isNarrow ? '⚽ Chơi' : 'Chơi bóng'}
        </button>
        {activeScene === 'yard' && (
          <button
            onClick={() => uiEvents.emit('fishing:start', { petId: activePet.id })}
            className={`${baseBtn} ${
              activeRodUses > 0
                ? 'bg-[var(--bg-surface-mint)]/95 border-[#9fd4a8] text-[var(--accent-mint)]'
                : 'bg-[#fff1f2]/95 border-rose-300 text-rose-600'
            }`}
          >
            {isNarrow ? `🎣 ${activeRodUses}` : `🎣 Câu cá (${activeRodUses})`}
          </button>
        )}
        <button
          onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'sleep' })}
          className={`${baseBtn} bg-[var(--bg-glass)] border-[var(--border-soft)] text-[var(--text-primary)]`}
        >
          {isNarrow ? '💤 Ngủ' : 'Ngủ'}
        </button>
      </>
    );
  };

  const renderZoomButtons = (compact = false) => {
    const sizeCls = compact
      ? 'w-9 h-9 tg-touch-target'
      : 'w-10 h-10 sm:w-9 sm:h-9 tg-touch-target';
    return (
      <>
        <button
          onClick={() => uiEvents.emit('camera:zoom', { delta: 0.22 })}
          className={`${sizeCls} hud-pill rounded-full grid place-items-center`}
          aria-label="Phóng to"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          onClick={() => uiEvents.emit('camera:zoom', { delta: -0.22 })}
          className={`${sizeCls} hud-pill rounded-full grid place-items-center`}
          aria-label="Thu nhỏ"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          onClick={() => uiEvents.emit('camera:reset', undefined)}
          className={`${sizeCls} hud-pill rounded-full grid place-items-center`}
          aria-label="Căn giữa thú cưng"
        >
          <Compass className="w-4 h-4" />
        </button>
      </>
    );
  };

  // Clamp interaction wheel safely within the active container (never clips off-screen on 360px height)
  const wheelStyle: React.CSSProperties | undefined = wheel
    ? {
        left: `${Math.max(
          112,
          Math.min(
            (containerRef.current?.clientWidth || viewport.width) - 112,
            wheel.screenX
          )
        )}px`,
        top: `${Math.max(
          isCompactLandscape ? 54 : 64,
          Math.min(
            (containerRef.current?.clientHeight || viewport.height) - 12,
            wheel.screenY
          )
        )}px`,
        maxHeight: 'calc(100% - 76px)',
      }
    : undefined;

  return (
    <div
      data-layout-mode={isCompactLandscape ? 'landscape' : 'portrait'}
      className={`relative w-full overflow-hidden select-none bg-[#88bf68] ${
        demoOnly ? 'tg-world-viewport' : 'h-full'
      }`}
      style={{ touchAction: 'none' }}
    >
      {/* Full-viewport Phaser 4.3.0 Canvas */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Initial Loading Overlay */}
      {(!ready || !worldHydrated) && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[var(--bg-page)] gap-3">
          <div className="w-18 h-18 rounded-[24px] bg-gradient-to-br from-[#fce0e8] via-[#fff4d9] to-[#d9f0dc] border-2 border-[var(--border-soft)] shadow-[0_4px_0_var(--wood-edge)] grid place-items-center anim-float">
            <Sprout className="w-9 h-9 text-[var(--accent-mint)]" />
          </div>
          <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
            Đang mở khu vườn 2D...
          </p>
          <div className="w-52 h-3 rounded-full bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#ee6b8e] to-[#4f9e69] transition-all"
              style={{ width: `${Math.max(10, loadPct)}%` }}
            />
          </div>
          <p className="text-xs font-extrabold text-[var(--text-muted)] tabular-nums">{loadPct}%</p>
        </div>
      )}

      {/* Unified Non-Blocking Responsive HUD Overlay (Portrait & Landscape) */}
      <div className={`absolute inset-0 z-20 flex flex-col justify-between pointer-events-none ${hudSafeClass}`}>
        {/* ═══ TOP HUD BAR + CONTEXTUAL BANNERS (zero overlapping fixed offsets) ═══ */}
        <div className="shrink-0 flex flex-col gap-1.5 min-w-0">
          <div
            className={
              isTwoRowPortraitTop
                ? 'flex flex-col gap-1 min-w-0'
                : 'flex items-center justify-between gap-1.5 min-w-0'
            }
          >
            {/* Left status cluster */}
            <div
              {...stopCanvasEvent}
              className="flex items-center justify-between sm:justify-start gap-1 pointer-events-auto min-w-0 shrink"
            >
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
                {demoOnly && (
                  <>
                    <button
                      onClick={onExitDemo}
                      className={`shrink-0 ${
                        isCompactLandscape ? 'min-h-[32px] px-2' : 'min-h-[34px] px-2.5'
                      } rounded-full bg-[#fff5e4]/95 border border-[#eccb96] text-[10px] sm:text-[11px] font-black text-[#a66718] shadow-sm backdrop-blur whitespace-nowrap flex items-center`}
                      title="Quay lại hướng dẫn kết nối Supabase"
                    >
                      DEMO
                    </button>
                    <div
                      className={`shrink-0 ${
                        isCompactLandscape ? 'min-h-[32px] px-2' : 'min-h-[34px] px-2.5'
                      } flex items-center gap-1 rounded-full bg-[var(--bg-surface-butter)]/95 border-2 border-[#e3c396] text-[11px] font-black text-[var(--accent-amber)] shadow-[var(--shadow-hud)] backdrop-blur-md tabular-nums`}
                    >
                      <Coins className="w-3.5 h-3.5 shrink-0" />
                      <span>{activeWorld.couple?.coins ?? 0}</span>
                    </div>
                    <div
                      className={`shrink-0 ${
                        isCompactLandscape ? 'min-h-[32px] px-2' : 'min-h-[34px] px-2.5'
                      } flex items-center gap-1 rounded-full bg-[var(--bg-surface-blush)]/95 border-2 border-[#e8bcc9] text-[11px] font-black text-[var(--accent-pink)] shadow-[var(--shadow-hud)] backdrop-blur-md tabular-nums`}
                    >
                      <Heart className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{activeWorld.couple?.hearts ?? 0}</span>
                    </div>
                  </>
                )}
                {!demoOnly && (
                  <button
                    onClick={() => {
                      setCoopTab('activity');
                      setShowCoopModal(true);
                    }}
                    className={`shrink-0 ${
                      isCompactLandscape ? 'min-h-[32px] px-2.5' : 'min-h-[34px] px-2.5'
                    } flex items-center gap-1.5 rounded-full border-2 text-[11px] font-extrabold shadow-[var(--shadow-hud)] backdrop-blur-md active:translate-y-[1px] transition-all whitespace-nowrap ${
                      partnerOnline
                        ? 'bg-[var(--bg-surface-mint)]/95 border-[#8fd4a7] text-[var(--accent-mint)]'
                        : 'hud-pill'
                    }`}
                    title="Xem hoạt động đôi, nhiệm vụ & kỷ niệm chung"
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${partnerOnline ? 'bg-[#3db868] animate-pulse' : 'bg-[var(--border-strong)]'}`} />
                    <span className="truncate max-w-[130px] sm:max-w-none">
                      {partnerOnline
                        ? `${activeWorld.partnerName ? activeWorld.partnerName : 'Online'}`
                        : viewport.isNarrow
                          ? 'Đợi'
                          : 'Đợi người yêu'}
                    </span>
                    {missions.some((m) => !m.claimed && m.progress >= m.target) && (
                      <span
                        className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[var(--accent-pink)] text-white text-[9px] font-black leading-none shrink-0 tabular-nums"
                        title="Có thưởng nhiệm vụ chờ nhận"
                      >
                        🎁 {missions.filter((m) => !m.claimed && m.progress >= m.target).length}
                      </span>
                    )}
                  </button>
                )}
                {demoOnly && (
                  <button
                    onClick={() => {
                      setCoopTab('memories');
                      setShowCoopModal(true);
                    }}
                    className={`shrink-0 ${
                      isCompactLandscape ? 'min-h-[32px] px-2' : 'min-h-[34px] px-2.5'
                    } rounded-full bg-[#fff0f4]/95 border border-[#f2c4d2] text-[11px] font-extrabold text-[#b83d62] shadow-sm backdrop-blur whitespace-nowrap`}
                  >
                    {isCompactLandscape || isTwoRowPortraitTop ? '💞 Đôi' : '💞 Kỷ niệm đôi'}
                  </button>
                )}
                {showDebugFps && fpsInfo && !isCompactLandscape && (
                  <span className="hidden md:inline-flex shrink-0 px-2 py-1 rounded-full bg-[#2a2026]/65 text-white text-[10px] font-bold">
                    {fpsInfo.fps} FPS • {fpsInfo.renderer}
                  </span>
                )}
              </div>

              {/* Sound toggle sits neatly on top-right of Row 1 in two-row portrait mode */}
              {isTwoRowPortraitTop && (
                <button
                  onClick={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    soundEngine.setEnabled(next);
                    soundEngine.unlock();
                  }}
                  className="hud-pill shrink-0 w-[34px] h-[34px] rounded-full grid place-items-center"
                  aria-label="Bật tắt âm thanh"
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-50" />}
                </button>
              )}
            </div>

            {/* Right action cluster — fits 100% visibly on 2-row narrow portrait OR single scrollable row on landscape/tablet */}
            <div
              {...stopCanvasEvent}
              className={`flex items-center gap-1 overflow-x-auto no-scrollbar pointer-events-auto shrink-0 pr-0.5 pb-0.5 ${
                isTwoRowPortraitTop ? 'justify-end w-full' : 'py-0.5'
              }`}
            >
              {activeScene === 'yard' && (
                <>
                  <button
                    onClick={() => setShowStorageModal(true)}
                    aria-label="Kho Nông Trại"
                    className={`shrink-0 ${
                      isCompactLandscape ? 'min-h-[34px] px-2' : 'min-h-[36px] px-2 sm:px-2.5'
                    } rounded-full bg-[var(--bg-surface-butter)]/96 border-2 border-[#e3c396] shadow-[var(--shadow-hud)] text-xs font-extrabold text-[var(--accent-amber)] flex items-center gap-1 whitespace-nowrap active:translate-y-[1px] transition-all tabular-nums`}
                    title={`Silo: ${storageSummary.siloUsed}/${storageSummary.siloCapacity} • Kho Barn: ${storageSummary.barnUsed}/${storageSummary.barnCapacity}`}
                  >
                    <span>🏚️</span>
                    {showDesktopLabels && <span>Kho</span>}
                    <span className="text-[10px] opacity-85">
                      {storageSummary.barnUsed}/{storageSummary.barnCapacity}
                    </span>
                  </button>
                  <button
                    onClick={() => setShowOrdersModal(true)}
                    aria-label="Đơn hàng"
                    className={`relative shrink-0 ${
                      isCompactLandscape ? 'min-h-[34px] min-w-[34px] px-2' : 'min-h-[36px] min-w-[36px] px-2 sm:px-2.5'
                    } rounded-full bg-[var(--bg-surface-mint)]/96 border-2 border-[#9fd4a8] shadow-[var(--shadow-hud)] text-xs font-extrabold text-[var(--accent-mint)] flex items-center justify-center gap-1 whitespace-nowrap active:translate-y-[1px] transition-all`}
                  >
                    <Truck className="w-3.5 h-3.5 shrink-0" />
                    {showDesktopLabels && <span>Đơn hàng</span>}
                    {ordersReadyCount > 0 && (
                      <span className="ml-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--accent-pink)] text-white text-[9px] font-black grid place-items-center shadow-sm tabular-nums">
                        {ordersReadyCount}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      const next = !buildEditYard;
                      setBuildEditYard(next);
                      setFarmTool(next ? 'build_edit' : 'select');
                      uiEvents.emit('world:toggleBuildEdit', { enabled: next });
                    }}
                    aria-label={buildEditYard ? 'Xong sắp xếp' : 'Sắp xếp nông trại'}
                    className={`shrink-0 ${
                      isCompactLandscape ? 'min-h-[34px] min-w-[34px] px-2' : 'min-h-[36px] min-w-[36px] px-2 sm:px-2.5'
                    } rounded-full border-2 shadow-[var(--shadow-hud)] text-xs font-extrabold flex items-center justify-center gap-1 whitespace-nowrap active:translate-y-[1px] transition-all ${
                      buildEditYard
                        ? 'bg-[var(--accent-pink)] border-[var(--accent-pink-dark)] text-white'
                        : 'hud-pill'
                    }`}
                    title="Sắp xếp & di chuyển nhà máy, chuồng trại, decor"
                  >
                    <Hammer className="w-3.5 h-3.5 shrink-0" />
                    {showDesktopLabels && <span>{buildEditYard ? 'Xong' : 'Sắp xếp'}</span>}
                  </button>
                  <button
                    onClick={() => {
                      setShopTab(inventoryBuildings.length > 0 ? 'build' : 'seeds');
                      setShowShopModal(true);
                    }}
                    aria-label="Cửa hàng"
                    className={`relative shrink-0 ${
                      isCompactLandscape ? 'min-h-[34px] min-w-[34px] px-2' : 'min-h-[36px] min-w-[36px] px-2 sm:px-3'
                    } rounded-full bg-[var(--bg-surface-blush)]/96 border-2 border-[#e8bcc9] shadow-[var(--shadow-hud)] text-xs font-extrabold text-[var(--accent-pink)] flex items-center justify-center gap-1 whitespace-nowrap active:translate-y-[1px] transition-all`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                    {showDesktopLabels && <span>Cửa hàng</span>}
                    {inventoryBuildings.length > 0 && (
                      <span className="ml-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--accent-mint)] text-white text-[9px] font-black grid place-items-center shadow-sm tabular-nums">
                        {inventoryBuildings.length}
                      </span>
                    )}
                  </button>
                </>
              )}

              <button
                onClick={() => uiEvents.emit('world:switchScene', { scene: activeScene === 'yard' ? 'house' : 'yard' })}
                className={`shrink-0 ${
                  isCompactLandscape ? 'min-h-[34px] px-2.5' : 'min-h-[36px] px-2.5 sm:px-3'
                } hud-pill rounded-full text-[11px] sm:text-xs font-extrabold flex items-center gap-1 whitespace-nowrap`}
              >
                {activeScene === 'yard' ? (
                  <Home className="w-3.5 h-3.5 text-[#e55e82] shrink-0" />
                ) : (
                  <Trees className="w-3.5 h-3.5 text-[#4f9966] shrink-0" />
                )}
                <span>{activeScene === 'yard' ? 'Vào nhà' : 'Ra vườn'}</span>
              </button>

              {activeScene === 'house' && (
                <button
                  onClick={() => {
                    const next = !editHouse;
                    setEditHouse(next);
                    uiEvents.emit('house:toggleEditMode', { enabled: next });
                  }}
                  className={`shrink-0 ${
                    isCompactLandscape ? 'min-h-[34px] px-2.5' : 'min-h-[36px] px-2.5 sm:px-3'
                  } rounded-full border shadow-sm text-xs font-extrabold flex items-center gap-1 whitespace-nowrap active:scale-95 transition-transform ${
                    editHouse
                      ? 'bg-[#e55e82] border-[#e55e82] text-white'
                      : 'hud-pill'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5 shrink-0" />
                  <span>{editHouse ? 'Xong' : 'Bài trí'}</span>
                </button>
              )}

              {!isTwoRowPortraitTop && (
                <button
                  onClick={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    soundEngine.setEnabled(next);
                    soundEngine.unlock();
                  }}
                  className={`shrink-0 ${
                    isCompactLandscape ? 'w-[34px] h-[34px]' : 'w-9 h-9'
                  } hud-pill rounded-full grid place-items-center`}
                  aria-label="Bật tắt âm thanh"
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-50" />}
                </button>
              )}

              <button
                onClick={() => {
                  const next = !lowPerf;
                  setLowPerf(next);
                  uiEvents.emit('settings:perf', { lowPerfMode: next });
                  notify('info', next ? 'Đã bật chế độ tiết kiệm pin.' : 'Đã bật hiệu ứng đầy đủ.');
                }}
                className={`hidden md:grid shrink-0 w-9 h-9 rounded-full border shadow-sm place-items-center ${
                  lowPerf ? 'bg-[var(--accent-mint-soft)] border-[var(--accent-mint)] text-[var(--accent-mint)]' : 'hud-pill'
                }`}
                aria-label="Chế độ tiết kiệm pin"
              >
                <BatteryCharging className="w-4 h-4" />
              </button>

              {!demoOnly && (
                <button
                  onClick={() => {
                    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
                    else void document.exitFullscreen?.().catch(() => {});
                  }}
                  className={`hidden sm:grid shrink-0 ${
                    isCompactLandscape ? 'w-[34px] h-[34px]' : 'w-9 h-9'
                  } hud-pill rounded-full place-items-center`}
                  title="Toàn màn hình"
                  aria-label="Toàn màn hình"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Stacked contextual banners directly below top bar (never overlap top bar or each other!) */}
          {(activeScene === 'yard' && !buildEditYard && farmTool !== 'select') && (
            <div className="flex justify-center pointer-events-none">
              <div
                {...stopCanvasEvent}
                className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e55e82] text-white text-[11px] font-extrabold shadow-lg anim-pop max-w-full"
              >
                <span className="truncate">
                  {farmTool === 'seed'
                    ? `Đang kéo gieo ${CROP_EMOJI[activeSeedCropId] ?? '🌱'}`
                    : farmTool === 'harvest'
                      ? 'Đang kéo liềm gặt'
                      : farmTool === 'water'
                        ? 'Đang kéo bình tưới'
                        : farmTool === 'feed_poultry'
                          ? 'Kéo cám gà vào gà/vịt'
                          : farmTool === 'feed_cattle'
                            ? 'Kéo cám bò vào bò/cừu/heo'
                            : farmTool === 'collect_egg'
                              ? 'Kéo giỏ qua trứng'
                              : farmTool === 'collect_milk'
                                ? 'Kéo xô qua sữa'
                                : farmTool === 'collect_wool'
                                  ? 'Kéo kéo qua len'
                                  : 'Kéo khay qua thịt heo'}
                </span>
                <button
                  onClick={() => {
                    setFarmTool('select');
                    uiEvents.emit('farm:setTool', { tool: 'select' });
                  }}
                  className="shrink-0 px-2 py-0.5 rounded-full bg-white/25 hover:bg-white/35 text-[10px]"
                >
                  Xong
                </button>
              </div>
            </div>
          )}

          {(fishingPhase === 'walking' || fishingPhase === 'casting' || fishingPhase === 'waiting' || fishingPhase === 'bite' || fishingPhase === 'reeling') && (
            <div className="flex justify-center pointer-events-none">
              <div
                {...stopCanvasEvent}
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-[var(--bg-glass)] border-2 border-[#7dc4e0] shadow-[var(--shadow-float)] backdrop-blur-md anim-pop max-w-full"
              >
                {fishingPhase === 'bite' ? (
                  <button
                    onClick={() => uiEvents.emit('fishing:reel', undefined)}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#f27c9c] to-[#f29e44] text-white text-xs sm:text-sm font-black shadow-md animate-pulse ring-2 ring-[#f6b15c]/70"
                  >
                    🎣 CÁ CẮN CÂU! Kéo cần ngay!
                  </button>
                ) : (
                  <span className="text-[11px] sm:text-xs font-extrabold text-[#2f6d8c]">
                    {fishingPhase === 'walking'
                      ? '🐾 Bé đang chạy ra bến câu cá...'
                      : fishingPhase === 'casting'
                        ? '🎣 Đang vung cần thả phao...'
                        : fishingPhase === 'reeling'
                          ? '✨ Đang kéo cần & xác minh với máy chủ...'
                          : '🫧 Đang chờ cá cắn câu... (chờ dấu "!")'}
                  </span>
                )}
                <button
                  onClick={() => uiEvents.emit('fishing:cancel', undefined)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f3e6ea] text-[11px] font-bold text-[#6e4a56]"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {activeScene === 'house' && editHouse && selectedHouseFurn && (
            <div className="flex justify-center pointer-events-none">
              <div
                {...stopCanvasEvent}
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[var(--bg-glass)] border-2 border-[var(--border-soft)] shadow-[var(--shadow-float)] backdrop-blur-md anim-pop max-w-full"
              >
                <span className="font-display text-xs font-extrabold text-[var(--text-primary)] pr-1 max-w-[120px] truncate">
                  {selectedHouseFurn.label}
                </span>
                <button
                  onClick={() => uiEvents.emit('house:transformSelected', { flip: true })}
                  className="btn-soft px-2.5 py-1.5 text-[11px] flex items-center gap-1 min-h-[34px]"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Lật
                </button>
                <button
                  onClick={() => uiEvents.emit('house:transformSelected', { rotateDelta: 90 })}
                  className="btn-soft px-2.5 py-1.5 text-[11px] flex items-center gap-1 min-h-[34px]"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Xoay
                </button>
                <button
                  onClick={() => uiEvents.emit('house:transformSelected', { reset: true })}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f3ece4] text-[#6e5242] text-[11px] font-extrabold flex items-center gap-1 min-h-[34px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Gốc
                </button>
              </div>
            </div>
          )}

          {activeScene === 'yard' && placingBuildingId && (
            <div className="flex justify-center pointer-events-none">
              <div
                {...stopCanvasEvent}
                className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[var(--bg-glass)] border-2 border-[var(--accent-mint)] shadow-[var(--shadow-float)] backdrop-blur-md max-w-full"
              >
                <span className="text-[11px] font-black text-[#2e6e44] pr-1">
                  {selectedYardBuilding?.nameVi ?? 'Đặt công trình'}
                </span>
                <button
                  onClick={() => uiEvents.emit('world:rotateActive', {})}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f3ece4] text-[#5e4434] text-[11px] font-extrabold flex items-center gap-1 min-h-[34px]"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Xoay
                </button>
                <button
                  onClick={() => uiEvents.emit('world:rotateActive', { flip: true })}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f3ece4] text-[#5e4434] text-[11px] font-extrabold flex items-center gap-1 min-h-[34px]"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Lật
                </button>
                {selectedYardBuilding && !selectedYardBuilding.essential && (
                  <button
                    onClick={() => void handleStoreBuilding(selectedYardBuilding.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#fff2e6] text-[#9a5318] text-[11px] font-extrabold flex items-center gap-1 min-h-[34px]"
                  >
                    <Package className="w-3.5 h-3.5" />
                    Cất kho
                  </button>
                )}
                <button
                  onClick={() => uiEvents.emit('world:cancelPlacement', undefined)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f3e6ea] text-[#6e4a56] text-[11px] font-extrabold min-h-[34px]"
                >
                  Hủy
                </button>
                <button
                  onClick={() => uiEvents.emit('world:confirmPlacement', undefined)}
                  className="px-3 py-1.5 rounded-xl bg-[#5ca674] text-white text-[11px] font-black flex items-center gap-1 shadow-sm min-h-[34px]"
                >
                  <Check className="w-3.5 h-3.5" />
                  Đặt ngay
                </button>
              </div>
            </div>
          )}

          {/* Demo Toast rendered in-flow beneath top HUD & contextual toolbars (zero overlap!) */}
          {demoToast && !placingBuildingId && !(activeScene === 'house' && editHouse && selectedHouseFurn) && (
            <div className="flex justify-center pointer-events-none">
              <div className="px-3.5 py-1.5 rounded-2xl bg-[var(--bg-glass)] border-2 border-[var(--border-soft)] shadow-[var(--shadow-float)] backdrop-blur-md text-[11px] sm:text-xs font-extrabold text-[var(--text-primary)] max-w-sm text-center">
                {demoToast}
              </div>
            </div>
          )}
        </div>

        {/* ═══ MIDDLE PLAY AREA: Landscape sleek bottom strip OR Portrait zoom control ═══ */}
        {isCompactLandscape ? (
          <div className="flex-1 min-h-0 flex flex-col justify-end gap-1.5 pt-1">
            {/* Open unobstructed upper/middle play area */}
            <div className="flex-1 min-h-0 flex items-end justify-end">
              {activeScene === 'yard' && !buildEditYard && stationTray && (
                <div {...stopCanvasEvent} className="pointer-events-auto mr-1.5 max-h-full flex items-end">
                  {renderStationTrayPanel(true)}
                </div>
              )}
              <div
                {...stopCanvasEvent}
                className="pointer-events-auto flex flex-col gap-1 items-end shrink-0"
              >
                {renderZoomButtons(true)}
              </div>
            </div>

            {/* Sleek single horizontal dock at very bottom (NEVER blocks Lotus Pond!) */}
            <div
              {...stopCanvasEvent}
              className="pointer-events-auto flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 max-w-full"
            >
              <div className="flex items-center gap-1 shrink-0">{renderPetSelectorButtons(true)}</div>
              {activePet && (
                <>
                  <span className="w-px h-5 bg-[#d9c0c8] shrink-0 mx-0.5" />
                  <div className="flex items-center gap-1 shrink-0">{renderQuickCareButtons(true)}</div>
                </>
              )}
            </div>
          </div>
        ) : (
          /* PORTRAIT & DESKTOP: open center with compact bottom-right zoom buttons */
          <div className="flex-1 min-h-0 flex items-end justify-end pointer-events-none py-2">
            <div {...stopCanvasEvent} className="pointer-events-auto flex flex-col gap-1.5">
              {renderZoomButtons(viewport.isNarrow)}
            </div>
          </div>
        )}

        {/* ═══ BOTTOM DOCK (Portrait & Desktop ONLY; zero magic offsets!) ═══ */}
        {!isCompactLandscape && (
          <div className="shrink-0 flex flex-col gap-1.5 min-w-0">
            {/* Open station tray docked cleanly above bottom controls */}
            {activeScene === 'yard' && !buildEditYard && stationTray && (
              <div {...stopCanvasEvent} className="pointer-events-auto">
                {renderStationTrayPanel(false)}
              </div>
            )}

            <div className="flex items-end justify-between gap-2 min-w-0">
              {/* Pet selector + Quick care scrollable rows */}
              <div
                {...stopCanvasEvent}
                className="pointer-events-auto flex flex-col gap-1.5 flex-1 min-w-0"
              >
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {renderPetSelectorButtons(false)}
                </div>
                {activePet && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {renderQuickCareButtons(false)}
                  </div>
                )}
              </div>
            </div>

            {showDemoHint && (
              <div className="flex items-center justify-center pointer-events-none pt-0.5">
                <div className="pointer-events-auto px-3 py-1 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border-soft)] shadow-[var(--shadow-hud)] backdrop-blur-md text-[10px] sm:text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-2 max-w-full">
                  <span className="truncate">
                    {activeScene === 'house'
                      ? viewport.isCompactPortrait
                        ? 'Kéo dạo nhà • Bật Bài trí để xoay đồ'
                        : 'Kéo để dạo quanh nhà • Bật Bài trí để kéo thả & xoay nội thất • Chạm thảm cửa để ra vườn'
                      : viewport.isCompactPortrait
                        ? 'Kéo dạo vườn • Chạm vật thể để tương tác'
                        : 'Kéo để tham quan Nhà • Chuồng Thú • Xưởng Thủ Công • Hồ Sen • Vườn Hoa'}
                  </span>
                  {activeScene === 'yard' && (
                    <button
                      onClick={() => notify('info', 'Hãy kết nối Supabase để mở Hộp thư & đồng bộ 2 máy!')}
                      className="hidden sm:inline-flex items-center gap-1 text-[#e55e82] font-extrabold shrink-0"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Hộp thư
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Interaction Wheel */}
      {isWheelOpen && wheel && (
        <div
          {...stopCanvasEvent}
          className="absolute z-30 -translate-x-1/2 -translate-y-full pointer-events-auto anim-pop flex flex-col"
          style={wheelStyle}
        >
          <div className="min-w-[200px] max-w-[min(264px,calc(100vw-24px))] rounded-2xl bg-[var(--bg-glass)] border-2 border-[var(--border-soft)] shadow-[var(--shadow-float)] p-2.5 backdrop-blur-md overflow-y-auto">
            <div className="flex items-start justify-between gap-2 pb-1.5 mb-2 border-b border-[var(--border-soft)]">
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold text-[var(--text-primary)] truncate leading-tight">
                  {wheel.title}
                </p>
                {wheel.subtitle && (
                  <p className="text-[10px] font-bold text-[var(--text-secondary)]">{wheel.subtitle}</p>
                )}
              </div>
              <button
                onClick={() => setWheel(null)}
                className="w-6 h-6 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                aria-label="Đóng menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {wheel.actions.map((act) => (
                <button
                  key={act.id}
                  onClick={() => handleWheelAction(act.id)}
                  disabled={act.disabled}
                  className="btn-soft min-h-[36px] px-2.5 py-1.5 text-[11px] leading-tight"
                >
                  {act.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fishing Catch Result Celebration Modal */}
      {caughtResult && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCaughtResult(null);
          }}
        >
          <div className="w-full max-w-xs card-parchment p-5 text-center space-y-2.5 anim-pop tg-modal-panel overflow-y-auto">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className={`inline-flex px-3 py-1 rounded-full text-[11px] font-black border border-[var(--border-soft)] ${RARITY_BADGE[caughtResult.fish.rarity] ?? ''}`}>
              {caughtResult.fish.rarityLabelVi}
            </div>
            <div className="flex justify-center py-2">
              <img
                src={`./game-assets/sprites/${caughtResult.fish.spriteKey}.png`}
                alt={caughtResult.fish.nameVi}
                className="w-28 h-20 object-contain drop-shadow-md anim-float"
              />
            </div>
            <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
              {caughtResult.fish.emoji} {caughtResult.fish.nameVi}
            </h2>
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              {caughtResult.fish.descriptionVi}
            </p>
            <div className="flex items-center justify-center gap-2 text-xs font-black tabular-nums">
              <span className="px-2.5 py-1 rounded-xl bg-[var(--bg-surface-sky)] text-[var(--accent-sky)] border border-[#aad6ee]">
                📏 {caughtResult.sizeCm} cm
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-[var(--bg-surface-butter)] text-[var(--accent-amber)] border border-[#ebd09c]">
                +{caughtResult.rewardCoins} xu
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button onClick={() => setCaughtResult(null)} className="btn-soft py-2.5 text-xs">
                Cất vào giỏ
              </button>
              <button
                onClick={() => {
                  setCaughtResult(null);
                  uiEvents.emit('fishing:start', { petId: activePetId });
                }}
                className="btn-mint py-2.5 text-xs"
              >
                Câu tiếp 🎣
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Board & Delivery Truck Modal */}
      {showCoopModal && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCoopModal(false);
          }}
        >
          <div className="w-full max-w-md card-parchment p-4 space-y-3 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-soft)]">
              <h2 className="font-display text-lg font-extrabold flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-[var(--accent-pink)] fill-current" />
                Không Gian Hợp Tác Đôi Ta
              </h2>
              <button
                onClick={() => setShowCoopModal(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]">
              {(
                [
                  { key: 'activity', label: 'Hoạt động' },
                  { key: 'missions', label: `Nhiệm vụ (${missions.filter((m) => !m.claimed && m.progress >= m.target).length})` },
                  { key: 'memories', label: 'Kỷ niệm' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  onClick={() => setCoopTab(t.key)}
                  className={`py-2 rounded-xl text-[11px] font-extrabold ${
                    coopTab === t.key ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto pr-1 space-y-2 flex-1">
              {coopTab === 'activity' && (
                <>
                  <div className={`p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                    partnerOnline
                      ? 'bg-[#e6f8ed] border-[#96dab0] text-[#286c40]'
                      : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)] text-[var(--text-secondary)]'
                  }`}>
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${partnerOnline ? 'bg-[#3db868] animate-pulse' : 'bg-[#c9b4bc]'}`} />
                    <span>
                      {demoOnly
                        ? 'Chế độ Demo: Kết nối Supabase để thấy hoạt động Realtime của người yêu!'
                        : partnerOnline
                          ? `${activeWorld.partnerName ?? 'Người yêu'} đang cùng mở khu vườn với bạn! Tưới cây hộ nhau để nhận +2 tim & tăng tốc +25% 💞`
                          : 'Người yêu chưa mở khu vườn. Mọi thao tác của bạn vẫn được lưu và sẽ hiện ngay khi người yêu vào!'}
                    </span>
                  </div>
                  {recentEvents.length === 0 ? (
                    <p className="text-xs text-center text-[var(--text-muted)] py-6">
                      Chưa có hoạt động nào gần đây. Hãy gieo hạt, giao đơn hoặc chăm thú cưng nhé!
                    </p>
                  ) : (
                    recentEvents.map((ev) => {
                      const isMe = ev.actor_id === user?.id;
                      const who = isMe ? 'Bạn' : activeWorld.partnerName ?? 'Người yêu';
                      const labelMap: Record<string, string> = {
                        crop_planted: '🌱 vừa gieo hạt mới',
                        crop_harvested: '🌾 vừa thu hoạch nông sản',
                        coop_water: '💞 vừa tưới cây đồng lòng (+2 tim!)',
                        order_completed: '🚚 vừa giao đơn hàng xe tải',
                        factory_built: '🏗️ vừa xây nhà máy chế biến mới',
                        pet_feed: '🍪 vừa cho thú cưng ăn',
                        pet_bathe: '🫧 vừa tắm bong bóng cho bé',
                        pet_play: '🎾 vừa chơi đùa cùng thú cưng',
                        pet_pet: '💖 vừa vuốt ve thú cưng',
                        pet_adopted: '🐾 vừa đón thú cưng mới về nhà',
                        message_sent: '💌 vừa gửi thư tình mới',
                      };
                      const desc = labelMap[ev.event_type] ?? `✨ ${ev.event_type}`;
                      const timeStr = new Date(ev.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                      return (
                        <div key={ev.id} className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center justify-between gap-2">
                          <p className="text-xs font-bold">
                            <span className={isMe ? 'text-[var(--accent-pink)]' : 'text-[var(--accent-mint)]'}>{who}</span> {desc}
                          </p>
                          <span className="text-[10px] font-bold text-[var(--text-muted)] shrink-0">{timeStr}</span>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {coopTab === 'missions' && (
                demoOnly || missions.length === 0 ? (
                  <p className="text-xs text-center text-[var(--text-muted)] py-6">
                    Nhiệm vụ ngày / tuần / đôi mở khóa khi kết nối Supabase!
                  </p>
                ) : (
                  missions.map((m) => {
                    const done = m.progress >= m.target;
                    const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                    return (
                      <div key={m.id} className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold">{m.title_vi}</p>
                          <span className="text-[10px] font-black text-[var(--accent-amber)] shrink-0">
                            +{m.reward_coins} xu • +{m.reward_hearts} tim
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#f27c9c] to-[#5ca674] transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-[var(--text-secondary)]">{m.progress}/{m.target}</span>
                          {m.claimed ? (
                            <span className="text-[10px] font-extrabold text-[var(--accent-mint)]">Đã nhận ✓</span>
                          ) : done ? (
                            <button onClick={() => void claimMission(m.id)} className="btn-primary px-3 py-1 text-[10px]">
                              Nhận thưởng
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold text-[var(--text-muted)]">Đang làm...</span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              )}

              {coopTab === 'memories' && (
                (demoOnly ? [
                  { id: 'dm-1', icon_emoji: '🌱', title_vi: 'Khởi Đầu Khu Vườn', description_vi: 'Chào mừng hai đứa tới nông trại chung!', unlocked_at: new Date().toISOString() },
                  { id: 'dm-2', icon_emoji: '🚚', title_vi: 'Chuyến Xe Giao Hàng', description_vi: 'Thử giao một đơn hàng ngay để xem xe tải rời bến!', unlocked_at: new Date().toISOString() },
                ] : sharedMemories).length === 0 ? (
                  <p className="text-xs text-center text-[var(--text-muted)] py-6">
                    Các cột mốc đáng nhớ (Mùa gặt đầu, Nhà máy đầu, Chuyến xe đầu, Cá huyền thoại...) sẽ tự động lưu tại đây!
                  </p>
                ) : (
                  (demoOnly ? [
                    { id: 'dm-1', icon_emoji: '🌱', title_vi: 'Khởi Đầu Khu Vườn', description_vi: 'Chào mừng hai đứa tới nông trại chung!', unlocked_at: new Date().toISOString() },
                    { id: 'dm-2', icon_emoji: '🚚', title_vi: 'Chuyến Xe Giao Hàng', description_vi: 'Thử giao một đơn hàng ngay để xem xe tải rời bến!', unlocked_at: new Date().toISOString() },
                  ] : sharedMemories).map((mem) => (
                    <div key={mem.id} className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-start gap-2.5">
                      <span className="text-2xl shrink-0">{mem.icon_emoji}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-black">{mem.title_vi}</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">{mem.description_vi}</p>
                        <p className="text-[10px] font-bold text-[var(--text-muted)] mt-0.5">
                          {new Date(mem.unlocked_at).toLocaleDateString('vi-VN')}
                        </p>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>
          </div>
        </div>
      )}

      {showOrdersModal && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowOrdersModal(false);
          }}
        >
          <div className="w-full max-w-md card-parchment p-4 space-y-3 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-soft)]">
              <h2 className="font-display text-lg font-extrabold flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[var(--accent-mint)]" />
                Bảng Đơn Hàng Xe Tải
              </h2>
              <button
                onClick={() => setShowOrdersModal(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto pr-1 space-y-2.5 flex-1">
              {activeOrders.length === 0 && (
                <p className="text-xs text-center text-[var(--text-muted)] py-6">
                  Hiện chưa có đơn hàng nào đang mở.
                </p>
              )}
              {activeOrders.map((order) => {
                const canFulfill = order.requirements.every((r) => (activeInventories[r.item_id] ?? 0) >= r.qty);
                return (
                  <div key={order.id} className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black">🛍️ {order.customer_name}</p>
                      <span className="text-[11px] font-extrabold text-[var(--accent-amber)]">
                        +{order.reward_coins} xu • +{order.reward_hearts} tim • +{order.reward_xp} XP
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {order.requirements.map((r) => {
                        const have = activeInventories[r.item_id] ?? 0;
                        const enough = have >= r.qty;
                        const itemDef = activeWorld.items.find((it) => it.id === r.item_id);
                        return (
                          <span
                            key={r.item_id}
                            className={`px-2 py-1 rounded-xl text-[11px] font-bold ${
                              enough
                                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)]'
                                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-soft)]'
                            }`}
                          >
                            {ITEM_EMOJI[r.item_id] ?? '📦'} {itemDef?.name_vi ?? r.item_id} {have}/{r.qty}
                          </span>
                        );
                      })}
                    </div>
                    <button
                      disabled={!canFulfill || (!demoOnly && Boolean(pendingKeys[`order:${order.id}`]))}
                      onClick={() => void handleFulfillOrder(order)}
                      className={`w-full py-2 text-xs ${canFulfill ? 'btn-mint' : 'btn-soft'}`}
                    >
                      {canFulfill ? '🚚 Giao hàng bằng xe tải ngay!' : 'Chưa đủ nguyên liệu'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Hay Day Multi-Slot Factory Production Modal */}
      {openFactoryDef && openFactoryState && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenFactoryId(null);
          }}
        >
          <div className="w-full max-w-sm card-parchment p-4 space-y-3 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-soft)]">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={`./game-assets/sprites/${openFactoryDef.texture}.png`}
                  alt={openFactoryDef.nameVi}
                  className="w-12 h-12 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-extrabold truncate leading-tight">
                    {openFactoryDef.nameVi}
                  </h2>
                  <p className="text-[10.5px] font-bold text-[var(--text-secondary)] tabular-nums">
                    Hàng đợi: {openFactoryState.jobs.length}/{openFactoryState.slotCount} ô • Đã làm {openFactoryState.totalProduced}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpenFactoryId(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!openFactoryState.isBuilt ? (
              <div className="p-4 rounded-2xl bg-[#fff6eb] border border-[#f0d0ab] text-center space-y-3">
                <p className="text-xs font-bold text-[#7c512a]">
                  {openFactoryDef.descriptionVi}
                </p>
                <button
                  disabled={!demoOnly && Boolean(pendingKeys[`build_factory:${openFactoryDef.id}`])}
                  onClick={() => void handleBuildFactory(openFactoryDef.id)}
                  className="w-full btn-primary py-2.5 text-sm disabled:opacity-50"
                >
                  🏗️ Xây dựng ngay ({openFactoryDef.buildCost} xu)
                </button>
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                {/* Active Queue Slots */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-black text-[var(--text-secondary)]">Hàng đợi sản xuất</p>
                    {openFactoryState.slotCount < 5 && (
                      <button
                        disabled={!demoOnly && Boolean(pendingKeys[`upgrade_factory:${openFactoryDef.id}`])}
                        onClick={() => void handleUpgradeFactorySlots(openFactoryDef.id)}
                        className="text-[10px] font-extrabold text-[var(--accent-pink)] disabled:opacity-50"
                      >
                        + Mở ô ({getFactorySlotUpgradeCost(openFactoryState.slotCount)} xu)
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {Array.from({ length: openFactoryState.slotCount }).map((_, idx) => {
                      const job = openFactoryState.jobs[idx];
                      if (!job) {
                        return (
                          <div key={idx} className="p-2.5 rounded-xl border border-dashed border-[var(--border-soft)] bg-[var(--bg-surface-soft)]/50 text-center text-[10px] font-bold text-[var(--text-muted)]">
                            Ô trống #{idx + 1}
                          </div>
                        );
                      }
                      const rec = openFactoryDef.recipes.find((r) => r.id === job.recipeId);
                      const rem = getRemainingSeconds(job.readyAt);
                      const ready = rem === 0;
                      return (
                        <button
                          key={job.id}
                          disabled={!ready || (!demoOnly && Boolean(pendingKeys[`craft_collect:${job.id}`]))}
                          onClick={() => void handleCollectJob(openFactoryDef.id, job)}
                          className={`p-2 rounded-xl border text-center space-y-0.5 ${
                            ready
                              ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] active:scale-95'
                              : 'bg-[var(--bg-surface-mint)] border-[var(--border-soft)]'
                          }`}
                        >
                          <p className="text-xs font-black">{rec?.emoji ?? '✨'} {rec?.nameVi ?? 'Sản phẩm'}</p>
                          <p className={`text-[10px] font-extrabold ${ready ? 'text-[var(--accent-pink)]' : 'text-[var(--text-secondary)]'}`}>
                            {ready ? `Nhận x${job.outputQty}!` : formatCountdown(rem)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Recipe List */}
                <div className="space-y-2">
                  <p className="text-[11px] font-black text-[var(--text-secondary)]">Chọn món để xếp hàng</p>
                  {openFactoryDef.recipes.map((rec) => {
                    const hasAll = rec.ingredients.every((ing) => (activeInventories[ing.itemId] ?? 0) >= ing.qty);
                    const queueFull = openFactoryState.jobs.length >= openFactoryState.slotCount;
                    return (
                      <div
                        key={rec.id}
                        className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold">
                            {rec.emoji} {rec.nameVi} <span className="text-[var(--accent-pink)]">x{rec.outputQty}</span>
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)]">
                            {rec.ingredients
                              .map((ing) => `${ing.labelVi} ${activeInventories[ing.itemId] ?? 0}/${ing.qty}`)
                              .join(' • ')}{' '}
                            • {formatCountdown(rec.durationSec)}
                          </p>
                        </div>
                        <button
                          disabled={!hasAll || queueFull || (!demoOnly && Boolean(pendingKeys[`craft_start:${openFactoryDef.id}`]))}
                          onClick={() => void handleStartCraft(openFactoryDef.id, rec.id)}
                          className="btn-primary px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                        >
                          {queueFull ? 'Đầy' : 'Làm'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified Farm Shop, Factories, Garden Decor & Fish Log Modal */}
      {showShopModal && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowShopModal(false);
          }}
        >
          <div className="w-full max-w-lg card-parchment p-4 space-y-2.5 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-soft)] shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-extrabold flex items-center gap-1.5 leading-tight">
                  <Sparkles className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
                  <span className="truncate">Cửa Hàng &amp; Mở Rộng</span>
                </h2>
                <p className="text-[10.5px] font-bold text-[var(--text-secondary)] tabular-nums">
                  🌾 Kho nông sản: {storageSummary.siloUsed}/{storageSummary.siloCapacity} • 🧺 Kho thành phẩm: {storageSummary.barnUsed}/{storageSummary.barnCapacity}
                </p>
              </div>
              <button
                onClick={() => setShowShopModal(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-1 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] shrink-0">
              {(
                [
                  { key: 'seeds', label: 'Hạt giống', icon: Sprout },
                  { key: 'sell', label: 'Bán hàng', icon: Coins },
                  { key: 'animals', label: 'Vật nuôi', icon: Heart },
                  { key: 'build', label: `Xây dựng${inventoryBuildings.length > 0 ? ` (${inventoryBuildings.length})` : ''}`, icon: Hammer },
                  { key: 'factories', label: 'Nhà máy', icon: Factory },
                  { key: 'decor', label: 'Decor', icon: Paintbrush },
                  { key: 'fish', label: 'Sổ cá', icon: Fish },
                  { key: 'care', label: 'Dụng cụ', icon: ShoppingBag },
                ] as const
              ).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setShopTab(key)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 ${
                    shopTab === key
                      ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto pr-1 space-y-2 flex-1">
              {shopTab === 'seeds' &&
                seedItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl">{ITEM_EMOJI[it.id] ?? '🌱'}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {it.name_vi} <span className="text-[var(--text-muted)]">(Kho: {activeInventories[it.id] ?? 0})</span>
                        </p>
                        <p className="text-[10px] text-[var(--text-secondary)] truncate">{it.description_vi}</p>
                      </div>
                    </div>
                    <button
                      disabled={!demoOnly && Boolean(pendingKeys[`buy:${it.id}`])}
                      onClick={() => void handleQuickBuyItem(it.id, 1)}
                      className="btn-primary px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                    >
                      {it.buy_price} xu
                    </button>
                  </div>
                ))}

              {shopTab === 'sell' && (
                <>
                  {sellableItems.length === 0 ? (
                    <p className="text-xs text-center text-[var(--text-muted)] py-6">
                      Kho chưa có nông sản để bán. Hãy thu hoạch cây trồng nhé!
                    </p>
                  ) : (
                    sellableItems.map((it) => {
                      const qty = activeInventories[it.id] ?? 0;
                      return (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xl">{ITEM_EMOJI[it.id] ?? '📦'}</span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold truncate">
                                {it.name_vi} <span className="text-[var(--accent-pink)]">x{qty}</span>
                              </p>
                              <p className="text-[10px] text-[var(--text-secondary)]">Thu mua: {it.sell_price} xu/cái</p>
                            </div>
                          </div>
                          <button
                            disabled={!demoOnly && Boolean(pendingKeys[`sell:${it.id}`])}
                            onClick={() => void handleQuickSellItem(it.id, 1)}
                            className="btn-soft px-3 py-1.5 text-xs shrink-0 text-[var(--accent-mint)] disabled:opacity-50"
                          >
                            Bán 1 (+{it.sell_price})
                          </button>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {shopTab === 'animals' && (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    maxLength={24}
                    value={newAnimalName}
                    onChange={(e) => setNewAnimalName(e.target.value)}
                    placeholder="Đặt tên cho vật nuôi..."
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-xs"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(ANIMAL_META) as AnimalSpecies[]).map((sp) => {
                      const m = ANIMAL_META[sp];
                      const econ = ANIMAL_ECONOMY[sp];
                      return (
                        <button
                          key={sp}
                          disabled={!demoOnly && Boolean(pendingKeys[`buy_animal:${sp}`])}
                          onClick={() => void handleQuickBuyAnimal(sp, newAnimalName)}
                          className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-center space-y-0.5 active:scale-95 transition-transform disabled:opacity-50"
                        >
                          <span className="text-2xl">{m.emoji}</span>
                          <p className="text-[11px] font-extrabold">{m.label}</p>
                          <p className="text-[10px] font-bold text-[var(--accent-amber)]">{m.cost} xu</p>
                          <p className="text-[9px] font-bold text-[var(--text-muted)]">
                            {formatCountdown(demoOnly ? econ.productionSecondsDemo : econ.productionSecondsLive)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {shopTab === 'build' && (
                <div className="space-y-3">
                  {inventoryBuildings.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-black text-[var(--accent-mint)]">
                        📦 Kho xây dựng ({inventoryBuildings.length} chưa đặt)
                      </p>
                      {inventoryBuildings.map((b) => (
                        <div
                          key={b.id}
                          className="p-2.5 rounded-2xl bg-[#eef8f0] border border-[#a9d9b7] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img src={`./game-assets/sprites/${b.texture}.png`} alt={b.nameVi} className="w-10 h-10 object-contain shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold truncate">{b.nameVi}</p>
                              <p className="text-[10px] text-[#2e6e44]">Chạm để kéo thả vào vườn 2D</p>
                            </div>
                          </div>
                          <button
                            onClick={() => handleStartPlaceBuilding(b.id)}
                            className="btn-primary px-3 py-1.5 text-xs shrink-0"
                          >
                            Đặt ngay
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-black text-[var(--text-secondary)]">
                      Mua công trình tự do (Cấp hiện tại: {activeWorld.couple?.level ?? 1})
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {BUILDABLE_CATALOG.filter((d) => d.cost > 0).map((def) => {
                        const locked = (activeWorld.couple?.level ?? 1) < def.unlockLevel;
                        return (
                          <div
                            key={def.buildingKey}
                            className={`p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex flex-col items-center gap-1 text-center ${
                              locked ? 'opacity-65' : ''
                            }`}
                          >
                            <img
                              src={`./game-assets/sprites/${def.texture}.png`}
                              alt={def.nameVi}
                              className="w-14 h-12 object-contain"
                            />
                            <p className="text-[11px] font-extrabold leading-tight">{def.nameVi}</p>
                            <p className="text-[9px] text-[var(--text-secondary)] line-clamp-2">{def.descriptionVi}</p>
                            <button
                              disabled={locked || (!demoOnly && Boolean(pendingKeys[`buy_wb:${def.buildingKey}`]))}
                              onClick={() => void handleBuyBuildable(def.buildingKey)}
                              className="w-full btn-primary py-1.5 text-[10px] mt-auto disabled:opacity-50"
                            >
                              {locked ? `Cần cấp ${def.unlockLevel}` : `Mua ${def.cost} xu`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {shopTab === 'decor' && (
                <>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {YARD_DECOR_SLOTS.map((sl) => {
                      const has = activeYardDecor.some((d) => d.slotIndex === sl.slotIndex);
                      return (
                        <button
                          key={sl.slotIndex}
                          onClick={() => setSelectedDecorSlot(sl.slotIndex)}
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            selectedDecorSlot === sl.slotIndex
                              ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                              : 'bg-[var(--bg-surface-soft)] border-transparent text-[var(--text-secondary)]'
                          }`}
                        >
                          {has ? '● ' : ''}#{sl.slotIndex + 1} {sl.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {YARD_DECOR_CATALOG.map((d) => {
                      const dbItem = activeWorld.items.find((it) => it.id === d.id);
                      const owned = activeInventories[d.id] ?? 0;
                      const displayCost = !demoOnly && dbItem && dbItem.buy_price > 0 ? dbItem.buy_price : d.cost;
                      return (
                        <button
                          key={d.id}
                          disabled={!demoOnly && Boolean(pendingKeys[`yard_decor:${selectedDecorSlot}`])}
                          onClick={() => void handlePlaceYardDecor(d.id)}
                          className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex flex-col items-center gap-1 text-center active:scale-95 transition-transform disabled:opacity-50"
                        >
                          <img
                            src={`./game-assets/sprites/${d.texture}.png`}
                            alt={d.nameVi}
                            className="w-16 h-14 object-contain"
                          />
                          <p className="text-xs font-extrabold">{d.nameVi}</p>
                          <p className={`text-[10px] font-bold ${owned > 0 && !demoOnly ? 'text-[var(--accent-mint)]' : 'text-[var(--accent-amber)]'}`}>
                            {owned > 0 && !demoOnly ? `Có sẵn x${owned} (Đặt miễn phí)` : `${displayCost} xu`}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {shopTab === 'factories' &&
                FACTORY_CATALOG.map((f) => {
                  const st = activeFactories.find((x) => x.id === f.id);
                  const built = Boolean(st?.isBuilt);
                  return (
                    <div
                      key={f.id}
                      className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={`./game-assets/sprites/${f.texture}.png`}
                          alt={f.nameVi}
                          className="w-12 h-12 object-contain shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">
                            {f.nameVi} {built && <span className="text-[var(--accent-mint)]">({st?.jobs.length ?? 0}/{st?.slotCount ?? 2})</span>}
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)] truncate">{f.descriptionVi}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setShowShopModal(false);
                          setOpenFactoryId(f.id);
                        }}
                        className={built ? 'btn-soft px-3 py-1.5 text-xs shrink-0' : 'btn-primary px-3 py-1.5 text-xs shrink-0'}
                      >
                        {built ? 'Mở' : `${f.buildCost} xu`}
                      </button>
                    </div>
                  );
                })}

              {shopTab === 'care' && (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-2xl bg-[#e6f6ff] border border-[#b2dcf2] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-[#235d7d]">🫧 Bông Tắm Bong Bóng (Dùng chung)</p>
                      <p className="text-[11px] text-[#3d6b85]">
                        Còn <strong className={activeBathUses > 0 ? 'text-[#2e7a48]' : 'text-rose-600'}>{activeBathUses}/{BATH_SPONGE_MAX_USES}</strong> lượt tắm thú cưng
                      </p>
                    </div>
                    <button
                      onClick={() => void handleBuyBathSponge()}
                      disabled={activeBathUses + BATH_SPONGE_USES_PER_BUY > BATH_SPONGE_MAX_USES || (!demoOnly && Boolean(pendingKeys['buy:bath_sponge']))}
                      className="btn-primary px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                    >
                      +{BATH_SPONGE_USES_PER_BUY} lượt ({BATH_SPONGE_COST} xu)
                    </button>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black">🎣 Cần Câu Gỗ (Dùng chung)</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Còn <strong className={activeRodUses > 0 ? 'text-[var(--accent-mint)]' : 'text-rose-500'}>{activeRodUses}/{FISHING_ROD_MAX_USES}</strong> lượt câu
                      </p>
                    </div>
                    <button
                      onClick={() => void handleBuyFishingRod()}
                      disabled={activeRodUses + FISHING_ROD_USES_PER_BUY > FISHING_ROD_MAX_USES || (!demoOnly && Boolean(pendingKeys['buy:fishing_rod']))}
                      className="btn-primary px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                    >
                      +{FISHING_ROD_USES_PER_BUY} lượt ({FISHING_ROD_COST} xu)
                    </button>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] border border-[var(--border-soft)] text-[11px] text-[var(--text-secondary)]">
                    🌾 <strong>Thức ăn chăn nuôi</strong> (Cám Gà Vàng, Cám Bò Sữa) không bán trong cửa hàng — hãy trồng nguyên liệu và chế biến tại <strong>Máy Xay Cám</strong>!
                  </div>
                </div>
              )}

              {shopTab === 'fish' && (
                <div className="space-y-2">
                  {/* Shared Fishing Rod Status & Purchase Card */}
                  <div className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black">🎣 Cần Câu Gỗ (Dùng chung)</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Còn <strong className={activeRodUses > 0 ? 'text-[var(--accent-mint)]' : 'text-rose-500'}>{activeRodUses}/{FISHING_ROD_MAX_USES}</strong> lượt câu
                      </p>
                    </div>
                    <button
                      onClick={() => void handleBuyFishingRod()}
                      disabled={activeRodUses + FISHING_ROD_USES_PER_BUY > FISHING_ROD_MAX_USES || (!demoOnly && Boolean(pendingKeys['buy:fishing_rod']))}
                      className="btn-primary px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                    >
                      +{FISHING_ROD_USES_PER_BUY} lượt ({FISHING_ROD_COST} xu)
                    </button>
                  </div>
                  <button
                    onClick={() => {
                      if (activeRodUses <= 0) {
                        notify('error', 'Cần câu đã hết lượt! Hãy mua thêm cần câu ở trên.');
                        return;
                      }
                      setShowShopModal(false);
                      uiEvents.emit('fishing:start', { petId: activePetId });
                    }}
                    disabled={activeRodUses <= 0}
                    className="w-full btn-soft py-2.5 text-xs font-extrabold disabled:opacity-50"
                  >
                    {activeRodUses > 0 ? '🎣 Đi ra bến câu cá ngay!' : 'Hết lượt câu — mua cần câu trước nhé'}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    {FISH_CATALOG.map((fish) => {
                      const entry = activeFishCollection.find((c) => c.fishId === fish.id);
                      return (
                        <div
                          key={fish.id}
                          className={`p-2.5 rounded-2xl border text-center space-y-1 ${
                            entry ? 'bg-[var(--bg-surface)] border-[var(--border-soft)]' : 'bg-[var(--bg-surface-soft)] border-transparent opacity-60'
                          }`}
                        >
                          <img
                            src={`./game-assets/sprites/${fish.spriteKey}.png`}
                            alt={fish.nameVi}
                            className={`w-14 h-10 object-contain mx-auto ${entry ? '' : 'grayscale'}`}
                          />
                          <p className="text-[11px] font-extrabold">{entry ? fish.nameVi : '???'}</p>
                          <p className="text-[9px] text-[var(--text-secondary)]">
                            {entry ? `Đã câu: ${entry.count} • ${entry.bestCm} cm` : fish.rarityLabelVi}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Enhanced Seed Picker Modal (shows icons, stock, growth time + instant Buy!) */}
      {seedModalPlotId && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSeedModalPlotId(null);
          }}
        >
          <div className="w-full max-w-sm card-parchment p-4 space-y-3 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-soft)] shrink-0">
              <h2 className="font-display text-base font-extrabold">Chọn hạt giống để gieo</h2>
              <button
                onClick={() => setSeedModalPlotId(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 flex-1 min-h-0 overflow-y-auto pr-1">
              {activeWorld.crops.map((crop) => {
                const qty = activeInventories[crop.seed_item_id] ?? 0;
                const seedItem = activeWorld.items.find((i) => i.id === crop.seed_item_id);
                return (
                  <div
                    key={crop.id}
                    className={`p-2.5 rounded-2xl border space-y-1.5 ${
                      qty > 0
                        ? 'bg-[var(--bg-surface-mint)] border-[var(--border-soft)]'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]'
                    }`}
                  >
                    <p className="text-xs font-extrabold flex items-center gap-1">
                      <span>{CROP_EMOJI[crop.id] ?? '🌱'}</span>
                      <span className="truncate">{crop.name_vi}</span>
                    </p>
                    <p className="text-[10px] font-bold text-[var(--text-secondary)]">
                      Kho: {qty} • {formatCountdown(crop.growth_seconds)}
                    </p>
                    {qty > 0 ? (
                      <button
                        onClick={() => handlePlantSeed(crop.id)}
                        className="w-full btn-primary py-1.5 text-[11px]"
                      >
                        Gieo hạt
                      </button>
                    ) : (
                      <button
                        onClick={() => void handleQuickBuyItem(crop.seed_item_id, 1)}
                        className="w-full btn-soft py-1.5 text-[11px]"
                      >
                        Mua ({seedItem?.buy_price ?? 15} xu)
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Food Picker Modal */}
      {foodModalPetId && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFoodModalPetId(null);
          }}
        >
          <div className="w-full max-w-sm card-parchment p-4 space-y-3 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-soft)] shrink-0">
              <h2 className="font-display text-base font-extrabold">Chọn món cho thú cưng</h2>
              <button
                onClick={() => setFoodModalPetId(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-0.5">
              {foodItems.map((food) => {
                const qty = activeWorld.inventories[food.id] ?? 0;
                return (
                  <button
                    key={food.id}
                    disabled={qty < 1}
                    onClick={() => {
                      uiEvents.emit('pet:command', { petId: foodModalPetId, command: 'feed', itemId: food.id });
                      setFoodModalPetId(null);
                    }}
                    className="w-full p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center justify-between disabled:opacity-50"
                  >
                    <div className="text-left">
                      <p className="text-xs font-extrabold">{food.name_vi}</p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{food.description_vi}</p>
                    </div>
                    <span className="text-xs font-black text-[var(--accent-pink)]">x{qty}</span>
                  </button>
                );
              })}
              <button
                onClick={() => {
                  uiEvents.emit('pet:command', { petId: foodModalPetId, command: 'feed' });
                  setFoodModalPetId(null);
                }}
                className="w-full btn-soft py-2 text-xs"
              >
                Cho ăn nhẹ miễn phí (+14 độ no)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Silo & Barn Storage Management Modal (Kho Nông Trại) */}
      {showStorageModal && (
        <div
          {...stopCanvasEvent}
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowStorageModal(false);
          }}
        >
          <div className="w-full max-w-md card-parchment p-4 space-y-3 anim-pop tg-modal-panel">
            <div className="tg-modal-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-soft)] shrink-0">
              <h2 className="font-display text-lg font-extrabold flex items-center gap-1.5">
                🏚️ Kho Nông Trại &amp; Silo
              </h2>
              <button
                onClick={() => setShowStorageModal(false)}
                aria-label="Đóng kho"
                className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto pr-1 space-y-3 flex-1">
              {/* SILO CARD (Seeds & Crops) */}
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] border border-[var(--border-soft)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-[#2c6e40]">🌾 Silo (Hạt giống &amp; Nông sản)</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Cấp {activeSiloLevel} • <strong>{storageSummary.siloUsed}/{storageSummary.siloCapacity}</strong> chỗ
                    </p>
                  </div>
                  <button
                    disabled={!demoOnly && Boolean(pendingKeys['upgrade_storage:silo'])}
                    onClick={() => void handleUpgradeStorage('silo')}
                    className="btn-primary px-3 py-1.5 text-[11px] shrink-0 disabled:opacity-50"
                  >
                    +30 chỗ ({getStorageUpgradeCost(activeSiloLevel)} xu)
                  </button>
                </div>
                <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      storageSummary.siloUsed >= storageSummary.siloCapacity ? 'bg-rose-500' : 'bg-[#5ca674]'
                    }`}
                    style={{ width: `${Math.min(100, Math.round((storageSummary.siloUsed / Math.max(1, storageSummary.siloCapacity)) * 100))}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeWorld.items
                    .filter((it) => getItemStorageType(it.category) === 'silo' && (activeInventories[it.id] ?? 0) > 0)
                    .map((it) => (
                      <span
                        key={it.id}
                        className="px-2 py-1 rounded-xl bg-white/85 text-[10px] font-bold text-[#3f2c27] border border-[#cde0cb]"
                      >
                        {ITEM_EMOJI[it.id] ?? '🌱'} {it.name_vi}: <strong>{activeInventories[it.id]}</strong>
                      </span>
                    ))}
                </div>
              </div>

              {/* BARN CARD (Animal Products, Crafted Goods, Feed, Pet Food) */}
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-[#824424]">🏚️ Kho Nông Trại (Barn)</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Cấp {activeBarnLevel} • <strong>{storageSummary.barnUsed}/{storageSummary.barnCapacity}</strong> chỗ
                    </p>
                  </div>
                  <button
                    disabled={!demoOnly && Boolean(pendingKeys['upgrade_storage:barn'])}
                    onClick={() => void handleUpgradeStorage('barn')}
                    className="btn-primary px-3 py-1.5 text-[11px] shrink-0 disabled:opacity-50"
                  >
                    +25 chỗ ({getStorageUpgradeCost(activeBarnLevel)} xu)
                  </button>
                </div>
                <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      storageSummary.barnUsed >= storageSummary.barnCapacity ? 'bg-rose-500' : 'bg-[#d98a3c]'
                    }`}
                    style={{ width: `${Math.min(100, Math.round((storageSummary.barnUsed / Math.max(1, storageSummary.barnCapacity)) * 100))}%` }}
                  />
                </div>
                <p className="text-[10px] text-[var(--text-muted)]">
                  Chứa trứng, sữa, len, thịt, cám, thành phẩm nhà máy &amp; đồ ăn thú cưng. Khi kho đầy, sản phẩm sẽ nằm lại ở chuồng cho tới khi có chỗ chứa!
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeWorld.items
                    .filter((it) => getItemStorageType(it.category) === 'barn' && (activeInventories[it.id] ?? 0) > 0)
                    .map((it) => (
                      <span
                        key={it.id}
                        className="px-2 py-1 rounded-xl bg-white/85 text-[10px] font-bold text-[#3f2c27] border border-[#ebd2b4]"
                      >
                        {ITEM_EMOJI[it.id] ?? '📦'} {it.name_vi}: <strong>{activeInventories[it.id]}</strong>
                      </span>
                    ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setShowStorageModal(false);
                setShopTab('sell');
                setShowShopModal(true);
              }}
              className="w-full btn-soft py-2.5 text-xs font-extrabold"
            >
              💰 Bán bớt vật phẩm để giải phóng kho
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
