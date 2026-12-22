import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Coins,
  Compass,
  Factory,
  Fish,
  Heart,
  Home,
  Mail,
  Maximize2,
  Minus,
  Paintbrush,
  Plus,
  ShoppingBag,
  Sparkles,
  Sprout,
  Trees,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  createTogetherGardenGame,
  destroyTogetherGardenGame,
  pauseTogetherGardenGame,
  resumeTogetherGardenGame,
} from '@/game/core/GameEngine';
import { engineEvents, setLatestWorldSnapshot, uiEvents } from '@/game/core/eventBus';
import {
  createDefaultDemoWorld,
  loadDemoWorld,
  saveDemoWorld,
  type DemoWorldState,
} from '@/game/core/demoWorld';
import {
  FACTORY_CATALOG,
  FISH_CATALOG,
  YARD_DECOR_CATALOG,
  YARD_DECOR_SLOTS,
  type FactoryId,
  type FactoryRuntimeState,
  type RolledCatch,
} from '@/game/core/catalogV3';
import { loadWorldExtras, saveWorldExtras, type LocalWorldExtras } from '@/game/core/localProgress';
import type { InteractionWheelState, WorldSnapshotForEngine } from '@/game/core/types';
import { useGameStore } from '@/stores/useGameStore';
import { soundEngine } from '@/game/audio/SoundEngine';
import { getRemainingSeconds } from '@/lib/serverTime';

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

  // Real Supabase store state
  const user = useGameStore((s) => s.user);
  const profile = useGameStore((s) => s.profile);
  const members = useGameStore((s) => s.members);
  const couple = useGameStore((s) => s.couple);
  const pets = useGameStore((s) => s.pets);
  const farmPlots = useGameStore((s) => s.farmPlots);
  const farmAnimals = useGameStore((s) => s.farmAnimals);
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
  const broadcastPetMove = useGameStore((s) => s.broadcastPetMove);
  const savePetWorldPosition = useGameStore((s) => s.savePetWorldPosition);
  const saveDecorationLayout = useGameStore((s) => s.saveDecorationLayout);
  const pushToast = useGameStore((s) => s.pushToast);

  // Local demo sandbox state (ONLY active if demoOnly=true)
  const [demoState, setDemoState] = useState<DemoWorldState>(() =>
    demoOnly ? loadDemoWorld() : createDefaultDemoWorld()
  );

  // Live couple extras (factories, garden decor slots, fish collection) persisted locally per couple
  const extrasScope = demoOnly ? 'demo' : couple?.id ?? 'guest';
  const [liveExtras, setLiveExtras] = useState<LocalWorldExtras>(() => loadWorldExtras(extrasScope));
  useEffect(() => {
    if (!demoOnly) setLiveExtras(loadWorldExtras(extrasScope));
  }, [demoOnly, extrasScope]);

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
  const [fpsInfo, setFpsInfo] = useState<{ fps: number; renderer: string } | null>(null);
  const [seedModalPlotId, setSeedModalPlotId] = useState<string | null>(null);
  const [foodModalPetId, setFoodModalPetId] = useState<string | null>(null);
  const [demoToast, setDemoToast] = useState<string | null>(null);

  // v0.3.0 Modals & Fishing HUD
  const [fishingPhase, setFishingPhase] = useState<'idle' | 'walking' | 'casting' | 'waiting' | 'bite' | 'caught' | 'missed'>('idle');
  const [caughtResult, setCaughtResult] = useState<RolledCatch | null>(null);
  const [openFactoryId, setOpenFactoryId] = useState<FactoryId | null>(null);
  const [showShopModal, setShowShopModal] = useState(false);
  const [shopTab, setShopTab] = useState<'decor' | 'factories' | 'fish'>('decor');
  const [selectedDecorSlot, setSelectedDecorSlot] = useState<number>(0);
  const [, setTick] = useState(0);

  // Lightweight 1s tick ONLY while factory modal is open
  useEffect(() => {
    if (!openFactoryId && !showShopModal) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [openFactoryId, showShopModal]);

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

  const mutateExtras = (fn: (prev: LocalWorldExtras) => LocalWorldExtras) => {
    if (demoOnly) {
      mutateDemo((s) => {
        const nextEx = fn({
          factories: s.factories,
          yardDecor: s.yardDecor,
          fishCollection: s.fishCollection,
        });
        return { ...s, ...nextEx };
      });
    } else {
      setLiveExtras((prev) => {
        const next = fn(prev);
        saveWorldExtras(extrasScope, next);
        return next;
      });
    }
  };

  const currentExtras: LocalWorldExtras = demoOnly
    ? {
        factories: demoState.factories,
        yardDecor: demoState.yardDecor,
        fishCollection: demoState.fishCollection,
      }
    : liveExtras;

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
        inventories: demoState.inventories,
        decorations: demoState.decorations,
        items: demoState.items,
        crops: demoState.crops,
        unreadMessages: 1,
        lowPerfMode: lowPerf,
        soundEnabled: soundOn,
        factories: demoState.factories,
        yardDecor: demoState.yardDecor,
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
      inventories,
      decorations,
      items,
      crops,
      unreadMessages: messages.filter((m) => !m.is_read && m.sender_id !== user?.id).length,
      lowPerfMode: lowPerf,
      soundEnabled: soundOn,
      factories: liveExtras.factories,
      yardDecor: liveExtras.yardDecor,
    };
  }, [demoOnly, demoState, liveExtras, user, profile, members, couple, pets, farmPlots, farmAnimals, inventories, decorations, items, crops, messages, lowPerf, soundOn]);

  const activeWorldRef = useRef(activeWorld);
  activeWorldRef.current = activeWorld;

  // Always cache freshest snapshot in eventBus so newly started scenes never miss it
  useEffect(() => {
    setLatestWorldSnapshot(activeWorld);
    if (ready) {
      uiEvents.emit('world:snapshot', activeWorld);
    }
  }, [activeWorld, ready]);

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
        setWheel(null);
        uiEvents.emit('world:snapshot', activeWorldRef.current);
      }),
      engineEvents.on('wheel:open', (w) => setWheel(w)),
      engineEvents.on('wheel:close', () => setWheel(null)),
      engineEvents.on('pet:selected', ({ petId }) => setSelectedPetId(petId)),
      engineEvents.on('fps:update', (info) => setFpsInfo(info)),
      engineEvents.on('toast', ({ kind, text }) => notify(kind, text)),
      engineEvents.on('fishing:state', ({ phase }) => setFishingPhase(phase)),
      engineEvents.on('fishing:catch', (rolled) => {
        setCaughtResult(rolled);
        mutateExtras((ex) => {
          const existing = ex.fishCollection.find((f) => f.fishId === rolled.fish.id);
          const fishCollection = existing
            ? ex.fishCollection.map((f) =>
                f.fishId === rolled.fish.id
                  ? { ...f, count: f.count + 1, bestCm: Math.max(f.bestCm, rolled.sizeCm) }
                  : f
              )
            : [...ex.fishCollection, { fishId: rolled.fish.id, count: 1, bestCm: rolled.sizeCm }];
          return { ...ex, fishCollection };
        });
        if (demoOnly) {
          mutateDemo((s) => ({
            ...s,
            couple: {
              ...s.couple,
              coins: s.couple.coins + rolled.rewardCoins,
              xp: s.couple.xp + rolled.rewardXp,
            },
          }));
        }
      }),
      engineEvents.on('factory:open', ({ factoryId }) => setOpenFactoryId(factoryId)),
      engineEvents.on('factory:collect', ({ factoryId }) => handleCollectFactory(factoryId)),
      engineEvents.on('decor:slotTapped', ({ slotIndex }) => {
        if (slotIndex >= 0) setSelectedDecorSlot(slotIndex);
        setShopTab('decor');
        setShowShopModal(true);
      }),
      engineEvents.on('broadcast:petMove', (evt) => {
        if (!demoOnly) broadcastPetMove(evt);
      }),
      engineEvents.on('pet:positionCheckpoint', (cp) => {
        if (!demoOnly) {
          void savePetWorldPosition(cp.petId, cp.scene, cp.x, cp.y, cp.facing, cp.action);
        }
      }),
      engineEvents.on('decoration:moved', (d) => {
        if (!demoOnly) {
          void saveDecorationLayout(d.room, d.itemId, d.slotIndex, d.x, d.y, d.flipped);
        }
      }),
      engineEvents.on('modal:open', ({ modal, targetId }) => {
        if (modal === 'seed_picker' && targetId) setSeedModalPlotId(targetId);
        else if (modal === 'food_picker') setFoodModalPetId(targetId ?? selectedPetId);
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
          mutateDemo((s) => {
            const now = new Date().toISOString();
            const inv = { ...s.inventories };
            if (req.action === 'feed' && req.itemId && (inv[req.itemId] ?? 0) > 0) {
              inv[req.itemId] = (inv[req.itemId] ?? 1) - 1;
            }
            return {
              ...s,
              inventories: inv,
              couple: { ...s.couple, hearts: s.couple.hearts + 1, xp: s.couple.xp + 5 },
              pets: s.pets.map((p) => {
                if (p.id !== req.petId) return p;
                if (req.action === 'feed') return { ...p, hunger: Math.min(100, p.hunger + (req.itemId ? 28 : 16)), happiness: Math.min(100, p.happiness + 8), last_stat_sync_at: now };
                if (req.action === 'play') return { ...p, happiness: Math.min(100, p.happiness + 18), energy: Math.max(0, p.energy - 8), last_stat_sync_at: now };
                if (req.action === 'bathe') return { ...p, hygiene: 100, happiness: Math.min(100, p.happiness + 12), last_stat_sync_at: now };
                if (req.action === 'sleep') return { ...p, is_sleeping: !p.is_sleeping, energy: !p.is_sleeping ? p.energy : Math.min(100, p.energy + 18), last_stat_sync_at: now };
                return { ...p, happiness: Math.min(100, p.happiness + 10), last_stat_sync_at: now };
              }),
            };
          });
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
          mutateDemo((s) => {
            const now = new Date().toISOString();
            const inv = { ...s.inventories };
            let coins = s.couple.coins;
            const plots = s.farmPlots.map((p) => {
              if (p.id !== req.plotId) return p;
              if (req.action === 'unlock' && coins >= 60) {
                coins -= 60;
                return { ...p, is_unlocked: true };
              }
              if (req.action === 'water') {
                return { ...p, watered_at: now, ready_at: new Date(Date.now() + 8000).toISOString() };
              }
              if (req.action === 'harvest' && p.crop_id) {
                const key = `crop_${p.crop_id}`;
                inv[key] = (inv[key] ?? 0) + 2;
                coins += 28;
                return { ...p, crop_id: null, planted_at: null, watered_at: null, fertilized_at: null, ready_at: null };
              }
              if (req.action === 'fertilize' && (inv.fertilizer_organic ?? 0) > 0) {
                inv.fertilizer_organic = (inv.fertilizer_organic ?? 1) - 1;
                return { ...p, fertilized_at: now, ready_at: new Date(Date.now() - 1000).toISOString() };
              }
              return p;
            });
            return { ...s, inventories: inv, couple: { ...s.couple, coins }, farmPlots: plots };
          });
          notify('success', req.action === 'harvest' ? 'Thu hoạch thành công! +28 xu' : req.action === 'water' ? 'Đã tưới nước mát cho cây!' : req.action === 'unlock' ? 'Đã mở khóa ô đất mới!' : 'Đã bón phân hữu cơ!');
        } else {
          if (req.action === 'unlock') void unlockPlot(req.plotIndex);
          else if (req.action === 'harvest') void harvestPlot(req.plotId);
          else if (req.action === 'water' || req.action === 'fertilize') void tendPlot(req.plotId, req.action);
        }
      }),
      engineEvents.on('animal:interactRequest', (req) => {
        if (demoOnly) {
          mutateDemo((s) => {
            const now = new Date().toISOString();
            let coins = s.couple.coins;
            const inv = { ...s.inventories };
            const animals = s.farmAnimals.map((a) => {
              if (a.id !== req.animalId) return a;
              if (req.action === 'collect') {
                inv[a.product_item_id] = (inv[a.product_item_id] ?? 0) + 1;
                coins += 35;
                return { ...a, total_collected: a.total_collected + 1, product_ready_at: new Date(Date.now() + 25000).toISOString() };
              }
              return { ...a, fed_at: now, happiness: Math.min(100, a.happiness + 10) };
            });
            return { ...s, couple: { ...s.couple, coins }, inventories: inv, farmAnimals: animals };
          });
          notify('success', req.action === 'collect' ? 'Đã thu hoạch nông sản chuồng trại (+35 xu)!' : 'Đã cho vật nuôi ăn!');
        } else {
          void interactAnimal(req.animalId, req.action);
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

  // ---- Factory Actions ----
  const handleBuildFactory = (factoryId: FactoryId) => {
    const def = FACTORY_CATALOG.find((f) => f.id === factoryId);
    if (!def) return;
    const coins = activeWorld.couple?.coins ?? 0;
    if (demoOnly && coins < def.buildCost) {
      notify('error', `Cần ${def.buildCost} xu để xây ${def.nameVi}!`);
      return;
    }
    soundEngine.playFactoryBuild();
    if (demoOnly) {
      mutateDemo((s) => ({
        ...s,
        couple: { ...s.couple, coins: s.couple.coins - def.buildCost, xp: s.couple.xp + 30 },
        factories: s.factories.map((f) => (f.id === factoryId ? { ...f, isBuilt: true } : f)),
      }));
    } else {
      mutateExtras((ex) => ({
        ...ex,
        factories: ex.factories.map((f) => (f.id === factoryId ? { ...f, isBuilt: true } : f)),
      }));
    }
    notify('success', `🏗️ Đã xây xong ${def.nameVi}! Chạm để bắt đầu sản xuất.`);
  };

  const handleStartCraft = (factoryId: FactoryId, recipeId: string) => {
    const def = FACTORY_CATALOG.find((f) => f.id === factoryId);
    const rec = def?.recipes.find((r) => r.id === recipeId);
    if (!def || !rec) return;
    if (demoOnly) {
      const hasAll = rec.ingredients.every((ing) => (demoState.inventories[ing.itemId] ?? 0) >= ing.qty);
      if (!hasAll) {
        notify('error', 'Chưa đủ nguyên liệu trong kho!');
        return;
      }
      const now = new Date().toISOString();
      const readyAt = new Date(Date.now() + rec.durationSec * 1000).toISOString();
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        for (const ing of rec.ingredients) {
          inv[ing.itemId] = Math.max(0, (inv[ing.itemId] ?? 0) - ing.qty);
        }
        return {
          ...s,
          inventories: inv,
          factories: s.factories.map((f) =>
            f.id === factoryId ? { ...f, activeRecipeId: recipeId, startedAt: now, readyAt } : f
          ),
        };
      });
    } else {
      const now = new Date().toISOString();
      const readyAt = new Date(Date.now() + rec.durationSec * 1000).toISOString();
      mutateExtras((ex) => ({
        ...ex,
        factories: ex.factories.map((f) =>
          f.id === factoryId ? { ...f, activeRecipeId: recipeId, startedAt: now, readyAt } : f
        ),
      }));
    }
    soundEngine.playPlace();
    notify('success', `${rec.emoji} Đang chế biến ${rec.nameVi} (${rec.durationSec}s)!`);
  };

  const handleCollectFactory = (factoryId: FactoryId) => {
    const def = FACTORY_CATALOG.find((f) => f.id === factoryId);
    const fState: FactoryRuntimeState | undefined = currentExtras.factories.find((x) => x.id === factoryId);
    const rec = def?.recipes.find((r) => r.id === fState?.activeRecipeId);
    if (!def || !fState || !rec) return;
    soundEngine.playHarvest();
    if (demoOnly) {
      mutateDemo((s) => {
        const inv = { ...s.inventories };
        inv[rec.outputItemId] = (inv[rec.outputItemId] ?? 0) + rec.outputQty;
        return {
          ...s,
          inventories: inv,
          couple: { ...s.couple, coins: s.couple.coins + rec.coinBonus, xp: s.couple.xp + rec.xpReward },
          factories: s.factories.map((f) =>
            f.id === factoryId
              ? { ...f, activeRecipeId: null, startedAt: null, readyAt: null, totalProduced: f.totalProduced + 1 }
              : f
          ),
        };
      });
    } else {
      mutateExtras((ex) => ({
        ...ex,
        factories: ex.factories.map((f) =>
          f.id === factoryId
            ? { ...f, activeRecipeId: null, startedAt: null, readyAt: null, totalProduced: f.totalProduced + 1 }
            : f
        ),
      }));
    }
    notify('success', `✨ Đã nhận ${rec.outputQty}x ${rec.nameVi} (+${rec.coinBonus} xu)!`);
  };

  // ---- Garden Decor Purchase & Placement ----
  const handlePlaceYardDecor = (decorId: string) => {
    const def = YARD_DECOR_CATALOG.find((d) => d.id === decorId);
    if (!def) return;
    if (demoOnly && (demoState.couple.coins < def.cost)) {
      notify('error', `Cần ${def.cost} xu để mua ${def.nameVi}!`);
      return;
    }
    soundEngine.playPlace();
    if (demoOnly) {
      mutateDemo((s) => {
        const nextDecor = [
          ...s.yardDecor.filter((d) => d.slotIndex !== selectedDecorSlot),
          { slotIndex: selectedDecorSlot, decorId },
        ];
        return {
          ...s,
          couple: { ...s.couple, coins: s.couple.coins - def.cost, xp: s.couple.xp + 20 },
          yardDecor: nextDecor,
        };
      });
    } else {
      mutateExtras((ex) => ({
        ...ex,
        yardDecor: [
          ...ex.yardDecor.filter((d) => d.slotIndex !== selectedDecorSlot),
          { slotIndex: selectedDecorSlot, decorId },
        ],
      }));
    }
    const slotLabel = YARD_DECOR_SLOTS.find((sl) => sl.slotIndex === selectedDecorSlot)?.label ?? 'sân vườn';
    notify('success', `${def.emoji} Đã đặt ${def.nameVi} tại ${slotLabel}!`);
    setShowShopModal(false);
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
    } else if (actionId === 'open_shop') {
      setShopTab('decor');
      setShowShopModal(true);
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
  const openFactoryState = openFactoryId ? currentExtras.factories.find((x) => x.id === openFactoryId) : null;

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-[#88bf68] ${demoOnly ? 'h-dvh' : 'h-[calc(100dvh-56px)]'}`}
      style={{ touchAction: 'none' }}
    >
      {/* Full-viewport Phaser 4.3.0 Canvas */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Initial Loading Overlay */}
      {(!ready || !worldHydrated) && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#fff8f2] gap-3">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#fbd0dc] to-[#dff2e5] grid place-items-center shadow-md">
            <Sprout className="w-8 h-8 text-[#4b8a5b]" />
          </div>
          <p className="text-base font-extrabold text-[#442c38]">Đang mở khu vườn 2D...</p>
          <div className="w-52 h-2.5 rounded-full bg-[#f2dce2] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f27c9c] to-[#5ca674] transition-all"
              style={{ width: `${Math.max(10, loadPct)}%` }}
            />
          </div>
          <p className="text-xs font-bold text-[#8a6a78]">{loadPct}%</p>
        </div>
      )}

      {/* Demo Toast */}
      {demoToast && (
        <div className="fixed top-20 inset-x-4 z-50 flex justify-center pointer-events-none">
          <div className="px-4 py-2 rounded-2xl bg-[#fffaf5]/95 border border-[#f2dce2] shadow-lg text-xs font-extrabold text-[#442c38]">
            {demoToast}
          </div>
        </div>
      )}

      {/* Compact Top Floating HUD */}
      <div className="absolute top-3 inset-x-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
        <div {...stopCanvasEvent} className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {demoOnly && (
            <>
              <button
                onClick={onExitDemo}
                className="px-2.5 py-1.5 rounded-full bg-[#fff5e4]/95 border border-[#eccb96] text-[11px] font-black text-[#a66718] shadow-sm backdrop-blur whitespace-nowrap shrink-0"
                title="Quay lại hướng dẫn kết nối Supabase"
              >
                DEMO • Thoát
              </button>
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fffaf5]/92 border border-[#f2dce2] text-xs font-extrabold text-[#c87d1a] shadow-sm backdrop-blur">
                <Coins className="w-3.5 h-3.5" />
                <span>{activeWorld.couple?.coins ?? 0}</span>
              </div>
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fffaf5]/92 border border-[#f2dce2] text-xs font-extrabold text-[#e55e82] shadow-sm backdrop-blur">
                <Heart className="w-3.5 h-3.5 fill-current" />
                <span>{activeWorld.couple?.hearts ?? 0}</span>
              </div>
            </>
          )}
          {fpsInfo && (
            <span className="hidden sm:inline-flex px-2 py-1 rounded-full bg-[#2a2026]/65 text-white text-[10px] font-bold">
              {fpsInfo.fps} FPS • {fpsInfo.renderer}
            </span>
          )}
        </div>

        {/* Shop/Build + Scene Switch + Audio + Low Perf */}
        <div {...stopCanvasEvent} className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          {activeScene === 'yard' && (
            <button
              onClick={() => {
                setShopTab('decor');
                setShowShopModal(true);
              }}
              className="px-3 py-1.5 rounded-full bg-[#fff2e6]/96 border border-[#f0c79e] shadow-sm text-xs font-extrabold text-[#9a5318] flex items-center gap-1 whitespace-nowrap active:scale-95 transition-transform"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>Xây &amp; Decor</span>
            </button>
          )}

          <button
            onClick={() => uiEvents.emit('world:switchScene', { scene: activeScene === 'yard' ? 'house' : 'yard' })}
            className="px-3 py-1.5 rounded-full bg-[#fffaf5]/94 border border-[#f2dce2] shadow-sm text-xs font-extrabold text-[#442c38] flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
          >
            {activeScene === 'yard' ? <Home className="w-3.5 h-3.5 text-[#e55e82] shrink-0" /> : <Trees className="w-3.5 h-3.5 text-[#4f9966] shrink-0" />}
            <span>{activeScene === 'yard' ? 'Vào nhà' : 'Ra vườn'}</span>
          </button>

          {activeScene === 'house' && (
            <button
              onClick={() => {
                const next = !editHouse;
                setEditHouse(next);
                uiEvents.emit('house:toggleEditMode', { enabled: next });
              }}
              className={`px-3 py-1.5 rounded-full border shadow-sm text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-transform ${
                editHouse
                  ? 'bg-[#e55e82] border-[#e55e82] text-white'
                  : 'bg-[#fffaf5]/94 border-[#f2dce2] text-[#442c38]'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span>{editHouse ? 'Xong' : 'Bài trí'}</span>
            </button>
          )}

          <button
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              soundEngine.setEnabled(next);
              soundEngine.unlock();
            }}
            className="w-8 h-8 rounded-full bg-[#fffaf5]/92 border border-[#f2dce2] shadow-sm grid place-items-center text-[#442c38]"
            aria-label="Bật tắt âm thanh"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-50" />}
          </button>

          <button
            onClick={() => {
              const next = !lowPerf;
              setLowPerf(next);
              uiEvents.emit('settings:perf', { lowPerfMode: next });
              notify('info', next ? 'Đã bật chế độ tiết kiệm pin.' : 'Đã bật hiệu ứng đầy đủ.');
            }}
            className={`w-8 h-8 rounded-full border shadow-sm grid place-items-center ${
              lowPerf ? 'bg-[#dff2e5] border-[#5ca674] text-[#357a4c]' : 'bg-[#fffaf5]/92 border-[#f2dce2] text-[#442c38]'
            }`}
            aria-label="Chế độ tiết kiệm pin"
          >
            <BatteryCharging className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive Fishing Action Banner */}
      {(fishingPhase === 'walking' || fishingPhase === 'casting' || fishingPhase === 'waiting' || fishingPhase === 'bite') && (
        <div {...stopCanvasEvent} className="absolute top-16 inset-x-4 z-30 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#fffaf5]/96 border-2 border-[#7dc4e0] shadow-xl anim-pop">
            {fishingPhase === 'bite' ? (
              <button
                onClick={() => uiEvents.emit('fishing:reel', undefined)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#f27c9c] to-[#f29e44] text-white text-sm font-black shadow-md animate-bounce"
              >
                🎣 CÁ CẮN CÂU! Kéo cần ngay!
              </button>
            ) : (
              <span className="text-xs font-extrabold text-[#2f6d8c]">
                {fishingPhase === 'walking'
                  ? '🐾 Bé đang chạy ra bến câu cá...'
                  : fishingPhase === 'casting'
                    ? '🎣 Đang vung cần thả phao...'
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

      {/* Pet Switcher & Quick Care Controls (bottom-left floating) */}
      <div {...stopCanvasEvent} className={`absolute left-3 z-20 flex flex-col gap-1.5 pointer-events-auto ${demoOnly ? 'bottom-14' : 'bottom-20'}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {activePets.map((p) => {
            const active = p.id === activePetId;
            const icon = p.species === 'bunny' ? '🐰' : p.species === 'panda' ? '🐼' : p.species === 'fox' ? '🦊' : p.species === 'dog' || p.species === 'shiba' ? '🐶' : '🐱';
            return (
              <button
                key={p.id}
                onClick={() => {
                  setSelectedPetId(p.id);
                  uiEvents.emit('pet:select', { petId: p.id });
                  uiEvents.emit('camera:reset', undefined);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold border shadow-sm flex items-center gap-1 transition-all ${
                  active
                    ? 'bg-[#e55e82] text-white border-[#e55e82] scale-105'
                    : 'bg-[#fffaf5]/92 text-[#442c38] border-[#f2dce2]'
                }`}
              >
                <span>{icon}</span>
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>

        {activePet && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'feed' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#fffaf5]/92 border border-[#f2dce2] text-[11px] font-extrabold text-[#442c38] shadow-sm active:scale-95"
            >
              Cho ăn
            </button>
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'bathe' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#e6f6ff]/95 border border-[#b2dcf2] text-[11px] font-extrabold text-[#2a6f94] shadow-sm active:scale-95"
            >
              🫧 Tắm
            </button>
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'play' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#fffaf5]/92 border border-[#f2dce2] text-[11px] font-extrabold text-[#442c38] shadow-sm active:scale-95"
            >
              Chơi bóng
            </button>
            {activeScene === 'yard' && (
              <button
                onClick={() => uiEvents.emit('fishing:start', { petId: activePet.id })}
                className="px-2.5 py-1.5 rounded-xl bg-[#eef8f0]/95 border border-[#a9d9b7] text-[11px] font-extrabold text-[#36754b] shadow-sm active:scale-95"
              >
                🎣 Câu cá
              </button>
            )}
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'sleep' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#fffaf5]/92 border border-[#f2dce2] text-[11px] font-extrabold text-[#442c38] shadow-sm active:scale-95"
            >
              Ngủ
            </button>
          </div>
        )}
      </div>

      {/* Camera Zoom Controls (mid-right floating) */}
      <div {...stopCanvasEvent} className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5 pointer-events-auto">
        <button
          onClick={() => uiEvents.emit('camera:zoom', { delta: 0.22 })}
          className="w-9 h-9 rounded-full bg-[#fffaf5]/92 border border-[#f2dce2] shadow-sm grid place-items-center text-[#442c38] active:scale-95"
          aria-label="Phóng to"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          onClick={() => uiEvents.emit('camera:zoom', { delta: -0.22 })}
          className="w-9 h-9 rounded-full bg-[#fffaf5]/92 border border-[#f2dce2] shadow-sm grid place-items-center text-[#442c38] active:scale-95"
          aria-label="Thu nhỏ"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          onClick={() => uiEvents.emit('camera:reset', undefined)}
          className="w-9 h-9 rounded-full bg-[#fffaf5]/92 border border-[#f2dce2] shadow-sm grid place-items-center text-[#442c38] active:scale-95"
          aria-label="Căn giữa thú cưng"
        >
          <Compass className="w-4 h-4" />
        </button>
      </div>

      {/* Tiny Demo Hint Bar */}
      {demoOnly && (
        <div className="absolute bottom-2 inset-x-3 z-20 flex items-center justify-center pointer-events-none">
          <div className="pointer-events-auto px-3 py-1.5 rounded-2xl bg-[#fffaf5]/92 border border-[#f2dce2] shadow-md text-[10px] sm:text-[11px] font-bold text-[#5a3b48] flex items-center gap-2.5">
            <span>Kéo để tham quan Nhà • Chuồng Bò • Nhà Máy Hay Day • Hồ Câu Cá • Ruộng Hoa</span>
            <button
              onClick={() => notify('info', 'Hãy kết nối Supabase để mở Hộp thư & đồng bộ 2 máy!')}
              className="hidden sm:inline-flex items-center gap-1 text-[#e55e82] font-extrabold"
            >
              <Mail className="w-3.5 h-3.5" />
              Hộp thư
            </button>
          </div>
        </div>
      )}

      {/* Floating Interaction Wheel */}
      {wheel && (
        <div
          {...stopCanvasEvent}
          className="absolute z-30 -translate-x-1/2 -translate-y-full pointer-events-auto anim-pop"
          style={{ left: wheel.screenX, top: wheel.screenY }}
        >
          <div className="min-w-[196px] max-w-[250px] rounded-2xl bg-[#fffaf5]/96 border border-[#f2dce2] shadow-xl p-2.5 backdrop-blur-md">
            <div className="flex items-start justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#f2dce2]">
              <div className="min-w-0">
                <p className="text-xs font-black text-[#442c38] truncate">{wheel.title}</p>
                {wheel.subtitle && <p className="text-[10px] font-bold text-[#8a6a78]">{wheel.subtitle}</p>}
              </div>
              <button onClick={() => setWheel(null)} className="text-[#8a6a78] p-0.5" aria-label="Đóng menu">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {wheel.actions.map((act) => (
                <button
                  key={act.id}
                  onClick={() => handleWheelAction(act.id)}
                  disabled={act.disabled}
                  className="px-2.5 py-2 rounded-xl bg-[#fdf0f3] hover:bg-[#fbd8e1] text-[11px] font-extrabold text-[#442c38] active:scale-95 transition-transform"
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
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="w-full max-w-xs card-cozy p-5 text-center space-y-3 anim-pop">
            <div className={`inline-flex px-3 py-1 rounded-full text-[11px] font-black ${RARITY_BADGE[caughtResult.fish.rarity] ?? ''}`}>
              {caughtResult.fish.rarityLabelVi}
            </div>
            <div className="flex justify-center py-2">
              <img
                src={`./game-assets/sprites/${caughtResult.fish.spriteKey}.png`}
                alt={caughtResult.fish.nameVi}
                className="w-28 h-20 object-contain drop-shadow-md animate-bounce"
              />
            </div>
            <h2 className="text-lg font-black text-[var(--text-primary)]">
              {caughtResult.fish.emoji} {caughtResult.fish.nameVi}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">{caughtResult.fish.descriptionVi}</p>
            <div className="flex items-center justify-center gap-3 text-xs font-extrabold">
              <span className="px-2.5 py-1 rounded-xl bg-[#e6f3fc] text-[#2c729c]">📏 {caughtResult.sizeCm} cm</span>
              <span className="px-2.5 py-1 rounded-xl bg-[#fff3d6] text-[#b87114]">+{caughtResult.rewardCoins} xu</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => setCaughtResult(null)}
                className="btn-soft py-2.5 text-xs"
              >
                Cất vào giỏ
              </button>
              <button
                onClick={() => {
                  setCaughtResult(null);
                  uiEvents.emit('fishing:start', { petId: activePetId });
                }}
                className="btn-primary py-2.5 text-xs"
              >
                Câu tiếp 🎣
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hay Day Factory Production Modal */}
      {openFactoryDef && openFactoryState && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-sm card-cozy p-5 space-y-3.5 anim-pop">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img
                  src={`./game-assets/sprites/${openFactoryDef.texture}.png`}
                  alt={openFactoryDef.nameVi}
                  className="w-12 h-12 object-contain"
                />
                <div>
                  <h2 className="text-base font-black">{openFactoryDef.nameVi}</h2>
                  <p className="text-[10px] text-[var(--text-secondary)]">{openFactoryDef.descriptionVi}</p>
                </div>
              </div>
              <button onClick={() => setOpenFactoryId(null)} aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>

            {!openFactoryState.isBuilt ? (
              <div className="p-4 rounded-2xl bg-[#fff6eb] border border-[#f0d0ab] text-center space-y-3">
                <p className="text-xs font-bold text-[#7c512a]">
                  Mở khóa nhà máy này để tự động chế biến sản phẩm bán giá cao!
                </p>
                <button
                  onClick={() => handleBuildFactory(openFactoryDef.id)}
                  className="w-full btn-primary py-2.5 text-sm"
                >
                  🏗️ Xây dựng ngay ({openFactoryDef.buildCost} xu)
                </button>
              </div>
            ) : openFactoryState.activeRecipeId && openFactoryState.readyAt ? (
              (() => {
                const rec = openFactoryDef.recipes.find((r) => r.id === openFactoryState.activeRecipeId);
                const rem = getRemainingSeconds(openFactoryState.readyAt);
                return (
                  <div className="p-4 rounded-2xl bg-[var(--bg-surface-mint)] border border-[var(--border-soft)] text-center space-y-2.5">
                    <span className="text-4xl inline-block anim-breathe">{rec?.emoji ?? '✨'}</span>
                    <p className="text-sm font-black">{rec?.nameVi}</p>
                    <p className="text-xs font-bold text-[var(--text-secondary)]">
                      {rem === 0 ? 'Đã hoàn thành! Nhận ngay nhé ✨' : `Đang sản xuất... còn ${rem}s`}
                    </p>
                    {rem === 0 && (
                      <button
                        onClick={() => {
                          handleCollectFactory(openFactoryDef.id);
                          setOpenFactoryId(null);
                        }}
                        className="w-full btn-primary py-2.5 text-xs"
                      >
                        Nhận +{rec?.outputQty} sản phẩm &amp; +{rec?.coinBonus} xu
                      </button>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {openFactoryDef.recipes.map((rec) => {
                  const enough =
                    !demoOnly ||
                    rec.ingredients.every((ing) => (activeWorld.inventories[ing.itemId] ?? 0) >= ing.qty);
                  return (
                    <div
                      key={rec.id}
                      className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold">
                          {rec.emoji} {rec.nameVi} <span className="text-[var(--accent-pink)]">x{rec.outputQty}</span>
                        </p>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          {rec.ingredients
                            .map((ing) => `${ing.labelVi} ${activeWorld.inventories[ing.itemId] ?? 0}/${ing.qty}`)
                            .join(' • ')}{' '}
                          • {rec.durationSec}s
                        </p>
                      </div>
                      <button
                        disabled={!enough}
                        onClick={() => handleStartCraft(openFactoryDef.id, rec.id)}
                        className="btn-primary px-3 py-1.5 text-xs shrink-0"
                      >
                        Làm
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded Garden Decor, Factories & Fish Collection Modal */}
      {showShopModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md card-cozy p-4 space-y-3 anim-pop max-h-[85dvh] flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent-amber)]" />
                Mở rộng khu vườn
              </h2>
              <button onClick={() => setShowShopModal(false)} aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]">
              <button
                onClick={() => setShopTab('decor')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 ${
                  shopTab === 'decor' ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm' : 'text-[var(--text-muted)]'
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5" />
                Decor
              </button>
              <button
                onClick={() => setShopTab('factories')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 ${
                  shopTab === 'factories' ? 'bg-[var(--bg-surface)] text-[var(--accent-amber)] shadow-sm' : 'text-[var(--text-muted)]'
                }`}
              >
                <Factory className="w-3.5 h-3.5" />
                Nhà máy
              </button>
              <button
                onClick={() => setShopTab('fish')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 ${
                  shopTab === 'fish' ? 'bg-[var(--bg-surface)] text-[#2c729c] shadow-sm' : 'text-[var(--text-muted)]'
                }`}
              >
                <Fish className="w-3.5 h-3.5" />
                Sổ cá
              </button>
            </div>

            <div className="overflow-y-auto pr-1 space-y-2.5 flex-1">
              {shopTab === 'decor' && (
                <>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {YARD_DECOR_SLOTS.map((sl) => (
                      <button
                        key={sl.slotIndex}
                        onClick={() => setSelectedDecorSlot(sl.slotIndex)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          selectedDecorSlot === sl.slotIndex
                            ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                            : 'bg-[var(--bg-surface-soft)] border-transparent text-[var(--text-secondary)]'
                        }`}
                      >
                        #{sl.slotIndex + 1} {sl.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {YARD_DECOR_CATALOG.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => handlePlaceYardDecor(d.id)}
                        className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex flex-col items-center gap-1 text-center active:scale-95 transition-transform"
                      >
                        <img
                          src={`./game-assets/sprites/${d.texture}.png`}
                          alt={d.nameVi}
                          className="w-16 h-14 object-contain"
                        />
                        <p className="text-xs font-extrabold">{d.nameVi}</p>
                        <p className="text-[10px] font-bold text-[var(--accent-amber)]">{d.cost} xu</p>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {shopTab === 'factories' &&
                FACTORY_CATALOG.map((f) => {
                  const st = currentExtras.factories.find((x) => x.id === f.id);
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
                          <p className="text-xs font-extrabold truncate">{f.nameVi}</p>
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

              {shopTab === 'fish' && (
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      setShowShopModal(false);
                      uiEvents.emit('fishing:start', { petId: activePetId });
                    }}
                    className="w-full btn-primary py-2.5 text-xs"
                  >
                    🎣 Đi ra bến câu cá ngay!
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    {FISH_CATALOG.map((fish) => {
                      const entry = currentExtras.fishCollection.find((c) => c.fishId === fish.id);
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

      {/* Seed Picker Modal */}
      {seedModalPlotId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-sm card-cozy p-4 space-y-3 anim-pop">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black">Chọn hạt giống để gieo</h2>
              <button onClick={() => setSeedModalPlotId(null)} aria-label="Đóng">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {activeWorld.crops.map((crop) => {
                const qty = activeWorld.inventories[crop.seed_item_id] ?? 0;
                return (
                  <button
                    key={crop.id}
                    disabled={qty < 1}
                    onClick={() => handlePlantSeed(crop.id)}
                    className={`p-3 rounded-2xl border text-left space-y-1 ${
                      qty > 0
                        ? 'bg-[var(--bg-surface-mint)] border-[var(--border-soft)] active:scale-95'
                        : 'bg-[var(--bg-surface-soft)] opacity-50'
                    }`}
                  >
                    <p className="text-xs font-extrabold">{crop.name_vi}</p>
                    <p className="text-[10px] font-bold text-[var(--text-secondary)]">
                      Trong kho: {qty} • {crop.growth_seconds}s
                    </p>
                  </button>
                );
              })}
            </div>
            {!demoOnly && activeWorld.crops.every((c) => (activeWorld.inventories[c.seed_item_id] ?? 0) < 1) && (
              <button
                onClick={() => {
                  setSeedModalPlotId(null);
                  setActiveTab('farm');
                }}
                className="w-full btn-primary py-2.5 text-xs"
              >
                Hết hạt giống — Mở Cửa hàng Nông trại
              </button>
            )}
          </div>
        </div>
      )}

      {/* Food Picker Modal */}
      {foodModalPetId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-sm card-cozy p-4 space-y-3 anim-pop">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black">Chọn món cho thú cưng</h2>
              <button onClick={() => setFoodModalPetId(null)} aria-label="Đóng">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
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

      {/* Fullscreen helper badge on desktop */}
      {!demoOnly && (
        <button
          {...stopCanvasEvent}
          onClick={() => {
            if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
            else void document.exitFullscreen?.().catch(() => {});
          }}
          className="hidden sm:grid absolute right-3 top-14 z-20 w-8 h-8 rounded-full bg-[#fffaf5]/90 border border-[#f2dce2] shadow-sm place-items-center text-[#442c38]"
          title="Toàn màn hình"
          aria-label="Toàn màn hình"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
