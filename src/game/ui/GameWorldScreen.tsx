import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Coins,
  Compass,
  Heart,
  Home,
  Mail,
  Maximize2,
  Minus,
  Paintbrush,
  PawPrint,
  Plus,
  ShoppingBag,
  Sprout,
  Trees,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { createTogetherGardenGame, destroyTogetherGardenGame } from '@/game/core/GameEngine';
import { engineEvents, uiEvents } from '@/game/core/eventBus';
import { createDefaultDemoWorld, loadDemoWorld, saveDemoWorld, type DemoWorldState } from '@/game/core/demoWorld';
import type { InteractionWheelState, WorldSnapshotForEngine } from '@/game/core/types';
import { useGameStore } from '@/stores/useGameStore';
import { soundEngine } from '@/game/audio/SoundEngine';

interface GameWorldScreenProps {
  demoOnly?: boolean;
  onExitDemo?: () => void;
}

export const GameWorldScreen: React.FC<GameWorldScreenProps> = ({ demoOnly = false, onExitDemo }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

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
  const [demoState, setDemoState] = useState<DemoWorldState>(() => (demoOnly ? loadDemoWorld() : createDefaultDemoWorld()));

  // Engine HUD UI state (React never runs in game loop!)
  const [loadPct, setLoadPct] = useState(0);
  const [ready, setReady] = useState(false);
  const [worldHydrated, setWorldHydrated] = useState(false);
  const [activeScene, setActiveScene] = useState<'yard' | 'house'>('yard');

  const stopCanvasEvent = {
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onPointerUp: (e: React.PointerEvent) => e.stopPropagation(),
    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
    onMouseUp: (e: React.MouseEvent) => e.stopPropagation(),
    onTouchStart: (e: React.TouchEvent) => e.stopPropagation(),
    onTouchEnd: (e: React.TouchEvent) => e.stopPropagation(),
  };
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [wheel, setWheel] = useState<InteractionWheelState | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [lowPerf, setLowPerf] = useState(false);
  const [editHouse, setEditHouse] = useState(false);
  const [fpsInfo, setFpsInfo] = useState<{ fps: number; renderer: string } | null>(null);
  const [seedModalPlotId, setSeedModalPlotId] = useState<string | null>(null);
  const [foodModalPetId, setFoodModalPetId] = useState<string | null>(null);
  const [demoToast, setDemoToast] = useState<string | null>(null);

  const notify = (kind: 'success' | 'error' | 'info', text: string) => {
    if (demoOnly) {
      setDemoToast(text);
      setTimeout(() => setDemoToast((cur) => (cur === text ? null : cur)), 2400);
    } else {
      pushToast(kind, text);
    }
  };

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
    };
  }, [demoOnly, demoState, user, profile, members, couple, pets, farmPlots, farmAnimals, inventories, decorations, items, crops, messages, lowPerf, soundOn]);

  // Apply local demo updates (atomic + persisted to localStorage)
  const mutateDemo = (fn: (prev: DemoWorldState) => DemoWorldState) => {
    setDemoState((prev) => {
      const next = fn(prev);
      saveDemoWorld(next);
      return next;
    });
  };

  // Mount Phaser 4.3.0 Game once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    createTogetherGardenGame(el);

    const unsubs = [
      engineEvents.on('load:progress', ({ progress }) => setLoadPct(progress)),
      engineEvents.on('load:ready', () => {
        setReady(true);
        uiEvents.emit('world:snapshot', activeWorld);
        setTimeout(() => setWorldHydrated(true), 220);
      }),
      engineEvents.on('scene:changed', ({ scene }) => {
        setActiveScene(scene);
        setEditHouse(false);
        setWheel(null);
      }),
      engineEvents.on('wheel:open', (w) => setWheel(w)),
      engineEvents.on('wheel:close', () => setWheel(null)),
      engineEvents.on('pet:selected', ({ petId }) => setSelectedPetId(petId)),
      engineEvents.on('fps:update', (info) => setFpsInfo(info)),
      engineEvents.on('toast', ({ kind, text }) => notify(kind, text)),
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
                if (req.action === 'bathe') return { ...p, hygiene: 100, happiness: Math.min(100, p.happiness + 10), last_stat_sync_at: now };
                if (req.action === 'sleep') return { ...p, is_sleeping: !p.is_sleeping, energy: !p.is_sleeping ? p.energy : Math.min(100, p.energy + 18), last_stat_sync_at: now };
                return { ...p, happiness: Math.min(100, p.happiness + 10), last_stat_sync_at: now };
              }),
            };
          });
          notify('success', req.action === 'feed' ? 'Măm măm! Độ no đã tăng lên.' : req.action === 'sleep' ? 'Đã đổi trạng thái nghỉ ngơi!' : 'Bé rất vui khi chơi cùng bạn!');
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
      for (const u of unsubs) u();
      destroyTogetherGardenGame();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push fresh snapshots to Phaser whenever React store / demo state changes
  useEffect(() => {
    if (ready) {
      uiEvents.emit('world:snapshot', activeWorld);
    }
  }, [activeWorld, ready]);

  const handleWheelAction = (actionId: string) => {
    if (!wheel) return;
    const pid = wheel.kind === 'pet' ? wheel.targetId : selectedPetId || activeWorld.pets[0]?.id || '';
    if (actionId === 'pet' || actionId === 'feed' || actionId === 'play' || actionId === 'bathe' || actionId === 'sleep' || actionId === 'feed_quick' || actionId === 'play_ball' || actionId === 'sleep_pet') {
      const cmd = actionId.replace('_quick', '').replace('_ball', '').replace('_pet', '') as 'pet' | 'feed' | 'play' | 'bathe' | 'sleep';
      uiEvents.emit('pet:command', { petId: pid, command: cmd });
    } else if (actionId === 'pick_food') {
      setFoodModalPetId(pid);
    } else if (actionId === 'style') {
      if (!demoOnly) setActiveTab('pet');
      else notify('info', 'Tùy chỉnh phụ kiện mở khóa khi kết nối Supabase.');
    } else if (actionId === 'open_shop') {
      if (!demoOnly) setActiveTab('farm');
      else notify('info', 'Cửa hàng đầy đủ mở khóa khi kết nối Supabase.');
    } else if (actionId === 'open_bag') {
      if (!demoOnly) setActiveTab('house');
      else notify('info', 'Kho đồ chung mở khóa khi kết nối Supabase.');
    } else if (actionId === 'open_couple') {
      if (!demoOnly) setActiveTab('couple');
    } else if (actionId === 'feed_animals') {
      uiEvents.emit('pet:command', { petId: pid, command: 'wander' });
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

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-[#88bf68] ${demoOnly ? 'h-dvh' : 'h-[calc(100dvh-56px)]'}`}
      style={{ touchAction: 'none' }}
    >
      {/* Full-viewport Phaser 4.3.0 Canvas */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Initial Loading Overlay (stays up briefly until first world snapshot renders) */}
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
                className="px-2.5 py-1.5 rounded-full bg-[#fff5e4]/95 border border-[#eccb96] text-[11px] font-black text-[#a66718] shadow-sm backdrop-blur"
                title="Quay lại hướng dẫn kết nối Supabase"
              >
                DEMO CỤC BỘ • Thoát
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

        {/* Scene Switch + Audio + Low Perf */}
        <div {...stopCanvasEvent} className="flex items-center gap-1.5 pointer-events-auto shrink-0">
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
              notify('info', next ? 'Đã bật chế độ tiết kiệm pin (giảm hiệu ứng).' : 'Đã bật hiệu ứng đầy đủ.');
            }}
            className={`w-8 h-8 rounded-full border shadow-sm grid place-items-center ${
              lowPerf ? 'bg-[#dff2e5] border-[#5ca674] text-[#357a4c]' : 'bg-[#fffaf5]/92 border-[#f2dce2] text-[#442c38]'
            }`}
            aria-label="Chế độ tiết kiệm pin"
            title="Chế độ tiết kiệm pin"
          >
            <BatteryCharging className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pet Switcher & Quick Controls (bottom-left floating) */}
      <div {...stopCanvasEvent} className="absolute left-3 bottom-20 z-20 flex flex-col gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-1.5">
          {activePets.map((p) => {
            const active = p.id === activePetId;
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
                <PawPrint className="w-3.5 h-3.5" />
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>

        {activePet && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'feed' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#fffaf5]/92 border border-[#f2dce2] text-[11px] font-extrabold text-[#442c38] shadow-sm active:scale-95"
            >
              Cho ăn
            </button>
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'play' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#fffaf5]/92 border border-[#f2dce2] text-[11px] font-extrabold text-[#442c38] shadow-sm active:scale-95"
            >
              Chơi bóng
            </button>
            <button
              onClick={() => uiEvents.emit('pet:command', { petId: activePet.id, command: 'sleep' })}
              className="px-2.5 py-1.5 rounded-xl bg-[#fffaf5]/92 border border-[#f2dce2] text-[11px] font-extrabold text-[#442c38] shadow-sm active:scale-95"
            >
              Ngủ
            </button>
          </div>
        )}
      </div>

      {/* Camera Zoom Controls (mid-right floating — stays clear of bottom farm plots) */}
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
        <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-center pointer-events-none">
          <div className="pointer-events-auto px-3.5 py-2 rounded-2xl bg-[#fffaf5]/92 border border-[#f2dce2] shadow-md text-[11px] font-bold text-[#5a3b48] flex items-center gap-3">
            <span>Chạm mặt đất để gọi bé • Chạm thú cưng / đồ vật để tương tác • Kéo để lia camera</span>
            <button
              onClick={() => notify('info', 'Hãy kết nối Supabase để mở Hộp thư & đồng bộ 2 máy!')}
              className="hidden sm:inline-flex items-center gap-1 text-[#e55e82] font-extrabold"
            >
              <Mail className="w-3.5 h-3.5" />
              Hộp thư
            </button>
            <button
              onClick={() => notify('info', 'Cửa hàng nông trại mở khóa đầy đủ khi gắn Supabase.')}
              className="hidden sm:inline-flex items-center gap-1 text-[#4f9966] font-extrabold"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Shop
            </button>
          </div>
        </div>
      )}

      {/* Floating Interaction Wheel when tapping pet or multi-action object */}
      {wheel && (
        <div
          {...stopCanvasEvent}
          className="absolute z-30 -translate-x-1/2 -translate-y-full pointer-events-auto anim-pop"
          style={{ left: wheel.screenX, top: wheel.screenY }}
        >
          <div className="min-w-[184px] max-w-[240px] rounded-2xl bg-[#fffaf5]/96 border border-[#f2dce2] shadow-xl p-2.5 backdrop-blur-md">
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
