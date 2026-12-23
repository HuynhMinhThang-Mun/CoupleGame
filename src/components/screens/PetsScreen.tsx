import React, { useEffect, useRef, useState } from 'react';
import { Bath, Cookie, Heart, Moon, Pencil, Plus, Sparkles, Sun, Gamepad2, X } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { computeDisplayPetStats } from '@/lib/serverTime';
import { soundEngine } from '@/game/audio/SoundEngine';
import {
  ITEM_EMOJI,
  PET_COLOR_OPTIONS,
  PET_SPECIES_META,
  PetAvatar,
} from '@/components/illustrations/GameArt';
import type { PetSpecies } from '@/types/game';
import { BATH_SPONGE_COST, BATH_SPONGE_MAX_USES, BATH_SPONGE_USES_PER_BUY } from '@/game/core/economyConfig';

const STAT_BARS = [
  { key: 'hunger' as const, label: 'Độ no', color: '#f29559', emoji: '🍖' },
  { key: 'happiness' as const, label: 'Vui vẻ', color: '#f07195', emoji: '💖' },
  { key: 'hygiene' as const, label: 'Sạch sẽ', color: '#5ca9d6', emoji: '🫧' },
  { key: 'energy' as const, label: 'Năng lượng', color: '#61b57e', emoji: '⚡' },
];

type PetStageAction = 'idle' | 'pet' | 'feed' | 'bathe' | 'play' | 'sleep';

export const PetsScreen: React.FC = () => {
  const pets = useGameStore((s) => s.pets);
  const couple = useGameStore((s) => s.couple);
  const inventories = useGameStore((s) => s.inventories);
  const items = useGameStore((s) => s.items);
  const pendingKeys = useGameStore((s) => s.pendingKeys);
  const adoptPet = useGameStore((s) => s.adoptPet);
  const petAction = useGameStore((s) => s.petAction);
  const stylePet = useGameStore((s) => s.stylePet);
  const buyItem = useGameStore((s) => s.buyItem);
  const buyBathSponge = useGameStore((s) => s.buyBathSponge);
  const pushToast = useGameStore((s) => s.pushToast);
  const bathUses = couple?.bath_sponge_uses ?? 5;

  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [showAdopt, setShowAdopt] = useState(false);
  const [showStyle, setShowStyle] = useState(false);
  const [showFeedPicker, setShowFeedPicker] = useState(false);
  const [heartBurst, setHeartBurst] = useState<number>(0);

  // Interactive care animation state
  const [stageAction, setStageAction] = useState<PetStageAction>('idle');
  const [actionCaption, setActionCaption] = useState<string>('');
  const [actionFoodEmoji, setActionFoodEmoji] = useState<string>('🍪');
  const [bathProgress, setBathProgress] = useState<number>(0);
  const [animKey, setAnimKey] = useState<number>(0);
  const actionTimerRef = useRef<number | null>(null);
  const bathIntervalRef = useRef<number | null>(null);

  // Adopt form
  const [newSpecies, setNewSpecies] = useState<PetSpecies>('bunny');
  const [newColor, setNewColor] = useState('cream');
  const [newName, setNewName] = useState('Bông Kem');

  // Style form
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('cream');
  const [editAcc, setEditAcc] = useState('');

  // Gentle 60s re-render for UTC-based decay display (NO polling!)
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => {
      clearInterval(id);
      if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
      if (bathIntervalRef.current) window.clearInterval(bathIntervalRef.current);
    };
  }, []);

  const activePet = pets.find((p) => p.id === selectedPetId) ?? pets[0] ?? null;
  const stats = activePet ? computeDisplayPetStats(activePet) : null;
  void tick;

  const foodItems = items.filter((i) => i.category === 'pet_food');
  const accessoryItems = items.filter((i) => i.category === 'accessory');

  const clearActionTimers = () => {
    if (actionTimerRef.current) {
      window.clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
    }
    if (bathIntervalRef.current) {
      window.clearInterval(bathIntervalRef.current);
      bathIntervalRef.current = null;
    }
  };

  const triggerStageAnim = (action: PetStageAction, caption: string, durationMs = 2400) => {
    clearActionTimers();
    setStageAction(action);
    setActionCaption(caption);
    setAnimKey((n) => n + 1);
    if (action !== 'sleep') {
      actionTimerRef.current = window.setTimeout(() => {
        setStageAction('idle');
        setActionCaption('');
        setBathProgress(0);
      }, durationMs);
    }
  };

  const handleAdopt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const ok = await adoptPet(newSpecies, newName.trim(), newColor);
    if (ok) {
      setShowAdopt(false);
      setNewName('');
    }
  };

  const openStyle = () => {
    if (!activePet) return;
    setEditName(activePet.name);
    setEditColor(activePet.color_variant);
    setEditAcc(activePet.active_accessory ?? '');
    setShowStyle(true);
  };

  const handleSaveStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet) return;
    const ok = await stylePet(activePet.id, {
      name: editName.trim(),
      color_variant: editColor,
      accessory: editAcc,
    });
    if (ok) setShowStyle(false);
  };

  const handleTapPet = () => {
    if (!activePet) return;
    soundEngine.unlock();
    soundEngine.playHeart();
    setHeartBurst((n) => n + 1);
    if (stageAction === 'bathe') {
      // Extra interactive scrubbing speed-up during bath!
      soundEngine.playBubble();
      setBathProgress((p) => Math.min(100, p + 25));
      return;
    }
    triggerStageAnim('pet', `${activePet.name} thích được vuốt ve lắm! 💕`, 1800);
    void petAction(activePet.id, 'pet');
  };

  const handleFeed = async (foodId: string | null, emoji = '🍪', label = 'món ngon') => {
    if (!activePet) return;
    soundEngine.unlock();
    soundEngine.playEat();
    setActionFoodEmoji(emoji);
    setShowFeedPicker(false);
    triggerStageAnim('feed', `Măm măm! ${activePet.name} đang ăn ${label} 😋`, 2500);
    const ok = await petAction(activePet.id, 'feed', foodId);
    if (!ok) {
      clearActionTimers();
      setStageAction('idle');
      setActionCaption('');
    }
  };

  const handleBathe = async () => {
    if (!activePet) return;
    if (bathUses <= 0) {
      pushToast('error', `Đã hết lượt bông tắm! Hãy mua thêm Bông Tắm (${BATH_SPONGE_COST} xu / +${BATH_SPONGE_USES_PER_BUY} lượt).`);
      return;
    }
    soundEngine.unlock();
    soundEngine.playWater();
    clearActionTimers();
    setStageAction('bathe');
    setBathProgress(10);
    setActionCaption(`Đang kỳ cọ bong bóng cho ${activePet.name}... (chạm bé để chà nhanh!) 🫧`);
    setAnimKey((n) => n + 1);

    bathIntervalRef.current = window.setInterval(() => {
      soundEngine.playBubble();
      setBathProgress((prev) => {
        const next = Math.min(100, prev + 22);
        if (next >= 100 && bathIntervalRef.current) {
          window.clearInterval(bathIntervalRef.current);
          bathIntervalRef.current = null;
          soundEngine.playHeart();
          setActionCaption(`Sạch bong kin kít! ${activePet.name} thơm tho lắm ✨`);
          actionTimerRef.current = window.setTimeout(() => {
            setStageAction('idle');
            setActionCaption('');
            setBathProgress(0);
          }, 1300);
        }
        return next;
      });
    }, 520);

    const ok = await petAction(activePet.id, 'bathe');
    if (!ok) {
      clearActionTimers();
      setStageAction('idle');
      setActionCaption('');
      setBathProgress(0);
    }
  };

  const handlePlay = async () => {
    if (!activePet) return;
    soundEngine.unlock();
    soundEngine.playBounce();
    triggerStageAnim('play', `${activePet.name} đang đuổi bắt bóng thật vui! 🎾`, 2600);
    const ok = await petAction(activePet.id, 'play');
    if (!ok) {
      clearActionTimers();
      setStageAction('idle');
      setActionCaption('');
    }
  };

  const handleSleepToggle = async () => {
    if (!activePet || !stats) return;
    soundEngine.unlock();
    const goingToSleep = !stats.isSleeping;
    if (goingToSleep) {
      soundEngine.playSleep();
      triggerStageAnim('sleep', `Chúc ${activePet.name} ngủ thật ngon nhé! 🌙`, 2800);
    } else {
      soundEngine.playHeart();
      triggerStageAnim('pet', `${activePet.name} thức dậy tràn đầy năng lượng! ☀️`, 2000);
    }
    const ok = await petAction(activePet.id, 'sleep');
    if (!ok) {
      clearActionTimers();
      setStageAction('idle');
      setActionCaption('');
    }
  };

  if (pets.length === 0 || showAdopt) {
    return (
      <div className="max-w-lg mx-auto px-3.5 safe-px pt-4 tg-page-pb space-y-4">
        <div className="card-cozy p-5 space-y-4 anim-pop">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold">
                {pets.length === 0 ? 'Đón bé thú cưng đầu tiên' : 'Nhận nuôi thêm bé mới'}
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                {pets.length === 0
                  ? 'Miễn phí 100% cho cặp đôi mới!'
                  : 'Chi phí nhận nuôi thêm: 300 xu chung. Bé sẽ xuất hiện ngay trong Vườn 2D!'}
              </p>
            </div>
            {pets.length > 0 && (
              <button
                onClick={() => setShowAdopt(false)}
                className="w-8 h-8 rounded-full bg-[var(--bg-surface-soft)] grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex justify-center py-2 rounded-3xl bg-gradient-to-b from-[#fff3f6] to-[#eef8f0] dark:from-[#362433] dark:to-[#203028]">
            <PetAvatar species={newSpecies} colorVariant={newColor} size={156} />
          </div>

          <form onSubmit={handleAdopt} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Chọn loài</label>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(PET_SPECIES_META) as PetSpecies[]).map((sp) => (
                  <button
                    type="button"
                    key={sp}
                    onClick={() => setNewSpecies(sp)}
                    className={`p-2 rounded-2xl border text-xs font-bold flex flex-col items-center gap-0.5 ${
                      newSpecies === sp
                        ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                        : 'bg-[var(--bg-surface-soft)] border-transparent'
                    }`}
                  >
                    <PetAvatar species={sp} size={46} />
                    <span>{PET_SPECIES_META[sp].label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Màu lông</label>
              <div className="flex gap-2">
                {PET_COLOR_OPTIONS.map((c) => (
                  <button
                    type="button"
                    key={c.key}
                    onClick={() => setNewColor(c.key)}
                    className={`w-9 h-9 rounded-full border-2 transition-transform ${
                      newColor === c.key ? 'border-[var(--accent-pink)] scale-110' : 'border-white shadow-sm'
                    }`}
                    style={{ backgroundColor: c.swatch }}
                    title={c.label}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[var(--text-secondary)]">Đặt tên đáng yêu</label>
              <input
                type="text"
                required
                maxLength={24}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ví dụ: Mochi, Bông, Kem..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm focus:outline-none focus:border-[var(--accent-pink)]"
              />
            </div>

            <button type="submit" disabled={Boolean(pendingKeys.adopt_pet)} className="w-full btn-primary py-3 text-sm">
              {pendingKeys.adopt_pet ? 'Đang đón bé...' : pets.length === 0 ? 'Nhận nuôi miễn phí 💕' : 'Nhận nuôi (300 xu)'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isSleepMode = Boolean(stats?.isSleeping || stageAction === 'sleep');
  const stageBgClass =
    stageAction === 'bathe'
      ? 'from-[#dcf3ff] via-[#eefaff] to-[#dff5fa] dark:from-[#1d3442] dark:via-[#1e2c36] dark:to-[#183038]'
      : isSleepMode
        ? 'from-[#2f2854] via-[#3c3468] to-[#262042] text-white'
        : stageAction === 'play'
          ? 'from-[#fff0f4] via-[#fff8e6] to-[#e4f7ea] dark:from-[#3d2534] dark:via-[#342e22] dark:to-[#1e3428]'
          : 'from-[#fff2f6] via-[#fffaf5] to-[#ebf7ee] dark:from-[#392434] dark:via-[#2a202a] dark:to-[#1e3127]';

  return (
    <div className="max-w-lg mx-auto px-3.5 safe-px pt-3 tg-page-pb space-y-4">
      {/* Multi-pet switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {pets.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              setSelectedPetId(p.id);
              clearActionTimers();
              setStageAction('idle');
              setActionCaption('');
            }}
            className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-extrabold border inline-flex items-center gap-1.5 ${
              p.id === activePet?.id
                ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-soft)] text-[var(--text-secondary)]'
            }`}
          >
            <span>{PET_SPECIES_META[p.species].emoji}</span>
            <span>{p.name}</span>
            <span className="opacity-70">Lv.{p.level}</span>
          </button>
        ))}
        {pets.length < 4 && (
          <button
            onClick={() => setShowAdopt(true)}
            className="shrink-0 px-3 py-2 rounded-2xl text-xs font-bold border border-dashed border-[var(--border-soft)] text-[var(--text-muted)] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm bé
          </button>
        )}
      </div>

      {activePet && stats && (
        <>
          {/* Animated Interactive Pet Stage Card */}
          <section className={`card-cozy p-5 bg-gradient-to-b ${stageBgClass} relative overflow-hidden transition-colors duration-500`}>
            <div className="flex items-start justify-between relative z-10">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black">{activePet.name}</h1>
                  <span className="px-2 py-0.5 rounded-full bg-white/85 dark:bg-black/30 text-[11px] font-extrabold text-[var(--accent-pink)]">
                    Lv.{activePet.level}
                  </span>
                </div>
                <p className={`text-xs ${isSleepMode ? 'text-purple-100/90' : 'text-[var(--text-secondary)]'}`}>
                  {PET_SPECIES_META[activePet.species].label} • XP {activePet.xp}/{activePet.level * 80}
                </p>
                {PET_SPECIES_META[activePet.species].trait && (
                  <p className={`text-[10px] mt-0.5 font-semibold ${isSleepMode ? 'text-purple-200/85' : 'text-[var(--accent-pink)]'}`}>
                    ✨ {PET_SPECIES_META[activePet.species].trait}
                  </p>
                )}
              </div>
              <button
                onClick={openStyle}
                className="btn-soft px-3 py-1.5 text-xs inline-flex items-center gap-1 text-[var(--text-primary)]"
              >
                <Pencil className="w-3.5 h-3.5" />
                Tùy chỉnh
              </button>
            </div>

            {/* Interactive Animated Pet Illustration Stage */}
            <div className="relative flex flex-col items-center justify-center py-4 min-h-[218px]">
              {/* Night stars & moon when sleeping */}
              {isSleepMode && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  <span className="absolute top-3 left-8 text-2xl anim-twinkle">🌙</span>
                  <span className="absolute top-6 right-12 text-sm anim-twinkle" style={{ animationDelay: '0.4s' }}>⭐</span>
                  <span className="absolute top-16 left-20 text-xs anim-twinkle" style={{ animationDelay: '0.9s' }}>✨</span>
                  <span className="absolute top-14 right-6 text-sm anim-twinkle" style={{ animationDelay: '1.2s' }}>💫</span>
                </div>
              )}

              {/* Heart fountain */}
              {(heartBurst > 0 || stageAction === 'pet') && (
                <div key={`heart-${heartBurst}-${animKey}`} className="absolute top-4 pointer-events-none text-2xl anim-heart z-20">
                  💕
                </div>
              )}

              {/* Feed flying treat + cozy bowl */}
              {stageAction === 'feed' && (
                <>
                  <span
                    key={`toss-${animKey}`}
                    className="pointer-events-none absolute top-14 left-1/2 -ml-4 text-3xl anim-food-toss z-20"
                  >
                    {actionFoodEmoji}
                  </span>
                  <div className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 text-3xl z-20">
                    🥣
                  </div>
                </>
              )}

              {/* Play bouncing toy ball + music notes */}
              {stageAction === 'play' && (
                <div className="pointer-events-none absolute inset-x-0 bottom-12 flex justify-center z-20">
                  <span className="text-3xl anim-ball-bounce">🎾</span>
                  <span className="absolute -top-12 right-14 text-xl anim-heart">♪</span>
                  <span className="absolute -top-8 left-14 text-lg anim-heart" style={{ animationDelay: '0.25s' }}>★</span>
                </div>
              )}

              {/* Bath rising bubbles + animated sponge */}
              {stageAction === 'bathe' && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
                  <span className="absolute top-8 left-1/3 text-2xl anim-bubble-rise" style={{ animationDelay: '0s' }}>🫧</span>
                  <span className="absolute top-12 right-1/3 text-xl anim-bubble-rise" style={{ animationDelay: '0.35s' }}>🫧</span>
                  <span className="absolute top-16 left-1/2 text-2xl anim-bubble-rise" style={{ animationDelay: '0.7s' }}>🫧</span>
                  <span className="absolute top-10 right-1/4 text-lg anim-bubble-rise" style={{ animationDelay: '1.0s' }}>✨</span>
                  <img
                    src="./game-assets/sprites/prop_sponge.png"
                    alt=""
                    className="w-12 h-10 object-contain anim-sponge drop-shadow-md -mt-8"
                  />
                  <img
                    src="./game-assets/sprites/prop_rubber_duck.png"
                    alt=""
                    className="w-9 h-9 object-contain absolute bottom-14 right-1/4 animate-bounce drop-shadow"
                  />
                </div>
              )}

              <button
                onClick={handleTapPet}
                disabled={Boolean(pendingKeys[`pet:${activePet.id}:pet`])}
                className="relative z-10 focus:outline-none active:scale-95 transition-transform"
                aria-label="Vuốt ve thú cưng"
              >
                <PetAvatar
                  species={activePet.species}
                  colorVariant={activePet.color_variant}
                  accessory={activePet.active_accessory}
                  sleeping={isSleepMode}
                  happy={stats.happiness >= 40}
                  action={stageAction}
                  size={172}
                />
              </button>

              {/* Wooden Bath Tub foreground rim during bath */}
              {stageAction === 'bathe' && (
                <div className="pointer-events-none relative -mt-16 z-20 w-52 h-14 rounded-b-[40px] rounded-t-xl border-[3px] border-[#624030] bg-gradient-to-b from-[#d8a675] to-[#a97248] shadow-lg flex items-center justify-center overflow-hidden">
                  <div className="absolute -top-3 inset-x-0 flex justify-around">
                    <span className="w-9 h-7 rounded-full bg-white/95 shadow-sm" />
                    <span className="w-11 h-8 rounded-full bg-white shadow-sm" />
                    <span className="w-9 h-7 rounded-full bg-white/95 shadow-sm" />
                    <span className="w-10 h-8 rounded-full bg-white shadow-sm" />
                  </div>
                  <div className="absolute bottom-2 inset-x-4 h-2 rounded-full bg-[#6e462d]/45" />
                </div>
              )}

              {/* Bath progress bar */}
              {stageAction === 'bathe' && (
                <div className="mt-2 w-48 h-2.5 rounded-full bg-white/80 border border-[#9acde6] overflow-hidden z-20">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#64c5f0] to-[#3c9bd1] transition-all duration-300"
                    style={{ width: `${bathProgress}%` }}
                  />
                </div>
              )}

              {/* Interactive 2.5D Studio Props — tap props directly to interact! */}
              <div className="pointer-events-auto relative z-10 flex items-end justify-center gap-4 -mt-3 mb-1">
                <button
                  type="button"
                  onClick={() => setShowFeedPicker(true)}
                  className="group flex flex-col items-center focus:outline-none active:scale-90 transition-transform"
                  title="Chạm bát để cho ăn"
                  aria-label="Chạm bát để cho ăn"
                >
                  <img
                    src="./game-assets/sprites/prop_food_bowl.png"
                    alt="Bát ăn"
                    className="w-10 h-8 object-contain drop-shadow-sm group-hover:-translate-y-0.5 transition-transform"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handlePlay()}
                  className="group flex flex-col items-center focus:outline-none active:scale-90 transition-transform"
                  title="Chạm bóng để chơi"
                  aria-label="Chạm bóng để chơi"
                >
                  <img
                    src="./game-assets/sprites/prop_ball.png"
                    alt="Bóng đồ chơi"
                    className="w-8 h-8 object-contain drop-shadow-sm group-hover:-translate-y-1 transition-transform"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleBathe()}
                  className="group flex flex-col items-center focus:outline-none active:scale-90 transition-transform"
                  title="Chạm bồn tắm để tắm"
                  aria-label="Chạm bồn tắm để tắm"
                >
                  <img
                    src="./game-assets/sprites/prop_bath.png"
                    alt="Bồn tắm"
                    className="w-10 h-9 object-contain drop-shadow-sm group-hover:-translate-y-0.5 transition-transform"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSleepToggle()}
                  className="group flex flex-col items-center focus:outline-none active:scale-90 transition-transform"
                  title="Chạm nệm để đi ngủ"
                  aria-label="Chạm nệm để đi ngủ"
                >
                  <img
                    src="./game-assets/sprites/prop_pet_bed.png"
                    alt="Nệm ngủ"
                    className="w-11 h-8 object-contain drop-shadow-sm group-hover:-translate-y-0.5 transition-transform"
                  />
                </button>
              </div>

              <span
                className={`mt-1 px-3 py-1 rounded-full text-[11px] font-bold relative z-20 ${
                  isSleepMode
                    ? 'bg-white/15 text-purple-100'
                    : 'bg-[var(--bg-surface)]/85 text-[var(--text-secondary)]'
                }`}
              >
                {actionCaption ||
                  (stats.isSleeping
                    ? '💤 Bé đang ngủ nạp năng lượng...'
                    : 'Chạm vào bé để vuốt ve 💖')}
              </span>
            </div>

            {/* Server-UTC Stats */}
            <div className="grid grid-cols-2 gap-2.5 mt-2 relative z-10">
              {STAT_BARS.map((st) => {
                const val = stats[st.key];
                return (
                  <div
                    key={st.key}
                    className={`p-2.5 rounded-2xl border ${
                      isSleepMode
                        ? 'bg-white/12 border-white/15 text-white'
                        : 'bg-[var(--bg-surface)]/85 border-[var(--border-soft)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-extrabold mb-1">
                      <span>
                        {st.emoji} {st.label}
                      </span>
                      <span>{val}%</span>
                    </div>
                    <div className={`h-2 rounded-full overflow-hidden ${isSleepMode ? 'bg-white/20' : 'bg-[var(--bg-surface-soft)]'}`}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${val}%`, backgroundColor: st.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Animated Care Actions */}
          <section className="grid grid-cols-4 gap-2">
            <button
              onClick={() => setShowFeedPicker((v) => !v)}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:feed`])}
              className={`card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform ${
                stageAction === 'feed' ? 'ring-2 ring-[#e68a4b]' : ''
              }`}
            >
              <Cookie className="w-5 h-5 text-[#e68a4b]" />
              <span className="text-[11px] font-extrabold">Cho ăn</span>
            </button>

            <button
              onClick={() => void handleBathe()}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:bathe`])}
              className={`card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform ${
                stageAction === 'bathe' ? 'ring-2 ring-[#5ca9d6]' : bathUses <= 0 ? 'opacity-65' : ''
              }`}
            >
              <Bath className="w-5 h-5 text-[#5ca9d6]" />
              <span className="text-[11px] font-extrabold">Tắm ({bathUses})</span>
            </button>

            <button
              onClick={() => void handlePlay()}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:play`])}
              className={`card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform ${
                stageAction === 'play' ? 'ring-2 ring-[var(--accent-pink)]' : ''
              }`}
            >
              <Gamepad2 className="w-5 h-5 text-[var(--accent-pink)]" />
              <span className="text-[11px] font-extrabold">Chơi đùa</span>
            </button>

            <button
              onClick={() => void handleSleepToggle()}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:sleep`])}
              className={`card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform ${
                isSleepMode ? 'ring-2 ring-[#8a76c7]' : ''
              }`}
            >
              {stats.isSleeping ? (
                <Sun className="w-5 h-5 text-[var(--accent-amber)]" />
              ) : (
                <Moon className="w-5 h-5 text-[#8a76c7]" />
              )}
              <span className="text-[11px] font-extrabold">{stats.isSleeping ? 'Gọi dậy' : 'Đi ngủ'}</span>
            </button>
          </section>

          {bathUses <= 0 && (
            <button
              onClick={() => void buyBathSponge()}
              disabled={bathUses + BATH_SPONGE_USES_PER_BUY > BATH_SPONGE_MAX_USES || Boolean(pendingKeys['buy:bath_sponge'])}
              className="w-full btn-primary py-2.5 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              🫧 {pendingKeys['buy:bath_sponge'] ? 'Đang mua bông tắm...' : `Mua Bông Tắm Bong Bóng (+${BATH_SPONGE_USES_PER_BUY} lượt • ${BATH_SPONGE_COST} xu)`}
            </button>
          )}

          {/* Feed Food Picker */}
          {showFeedPicker && (
            <section className="card-cozy p-4 space-y-2.5 anim-pop">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold">Chọn thức ăn trong kho chung</h2>
                <button onClick={() => setShowFeedPicker(false)} className="text-xs text-[var(--text-muted)]">
                  Đóng
                </button>
              </div>
              <div className="space-y-2">
                {foodItems.map((food) => {
                  const qty = inventories[food.id] ?? 0;
                  const em = ITEM_EMOJI[food.id] ?? '🍪';
                  return (
                    <div
                      key={food.id}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">{em}</span>
                        <div>
                          <p className="text-xs font-extrabold">
                            {food.name_vi} <span className="text-[var(--accent-pink)]">x{qty}</span>
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">{food.description_vi}</p>
                        </div>
                      </div>
                      {qty > 0 ? (
                        <button
                          onClick={() => void handleFeed(food.id, em, food.name_vi)}
                          className="btn-primary px-3 py-1.5 text-xs"
                        >
                          Cho ăn
                        </button>
                      ) : (
                        <button
                          onClick={() => void buyItem(food.id, 1)}
                          className="btn-soft px-3 py-1.5 text-xs"
                        >
                          Mua {food.buy_price} xu
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  onClick={() => void handleFeed(null, '🍪', 'bánh quy nhẹ')}
                  className="w-full btn-soft py-2 text-xs"
                >
                  Cho ăn nhẹ miễn phí (+14 độ no)
                </button>
              </div>
            </section>
          )}

          {/* Accessories hint */}
          <section className="card-cozy p-4 space-y-2">
            <h2 className="text-xs font-extrabold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[var(--accent-amber)]" />
              Phụ kiện thú cưng (tự mở khóa khi lên cấp)
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {accessoryItems.map((acc) => {
                const unlocked = activePet.unlocked_accessories.includes(acc.id);
                const equipped = activePet.active_accessory === acc.id;
                return (
                  <button
                    key={acc.id}
                    disabled={!unlocked}
                    onClick={() => void stylePet(activePet.id, { accessory: equipped ? '' : acc.id })}
                    className={`p-2.5 rounded-2xl border text-center space-y-0.5 ${
                      equipped
                        ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)]'
                        : unlocked
                          ? 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]'
                          : 'bg-[var(--bg-surface-soft)] border-transparent opacity-55'
                    }`}
                  >
                    <div className="text-xl">{ITEM_EMOJI[acc.id] ?? '🎀'}</div>
                    <p className="text-[11px] font-bold truncate">{acc.name_vi}</p>
                    <p className="text-[9px] text-[var(--text-muted)]">
                      {equipped ? 'Đang đeo' : unlocked ? 'Chạm để đeo' : 'Khóa'}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <p className="text-[11px] text-center text-[var(--text-muted)] flex items-center justify-center gap-1">
            <Heart className="w-3 h-3 text-[var(--accent-pink)]" />
            Chỉ số thú cưng tính bằng thời gian UTC máy chủ — hai điện thoại luôn đồng bộ chính xác.
          </p>
        </>
      )}

      {/* Customize Modal */}
      {showStyle && activePet && (
        <div className="tg-modal-backdrop">
          <form onSubmit={handleSaveStyle} className="w-full max-w-sm card-cozy p-4 sm:p-5 space-y-4 anim-pop tg-modal-panel overflow-y-auto">
            <div className="flex items-center justify-between shrink-0">
              <h2 className="text-base font-extrabold">Tùy chỉnh {activePet.name}</h2>
              <button type="button" onClick={() => setShowStyle(false)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]" aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex justify-center">
              <PetAvatar
                species={activePet.species}
                colorVariant={editColor}
                accessory={editAcc || null}
                size={120}
              />
            </div>
            <input
              type="text"
              required
              maxLength={24}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm"
            />
            <div className="flex gap-2 justify-center flex-wrap">
              {PET_COLOR_OPTIONS.map((c) => (
                <button
                  type="button"
                  key={c.key}
                  onClick={() => setEditColor(c.key)}
                  className={`w-8 h-8 rounded-full border-2 ${
                    editColor === c.key ? 'border-[var(--accent-pink)] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.swatch }}
                  title={c.label}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 justify-center">
              <button
                type="button"
                onClick={() => setEditAcc('')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                  editAcc === ''
                    ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                    : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]'
                }`}
              >
                Không phụ kiện
              </button>
              {accessoryItems.map((acc) => {
                const unlocked = activePet.unlocked_accessories.includes(acc.id);
                return (
                  <button
                    type="button"
                    key={acc.id}
                    disabled={!unlocked}
                    onClick={() => setEditAcc(acc.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                      editAcc === acc.id
                        ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                        : unlocked
                          ? 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]'
                          : 'bg-[var(--bg-surface-soft)] border-transparent opacity-45'
                    }`}
                  >
                    {ITEM_EMOJI[acc.id] ?? '🎀'} {acc.name_vi}
                  </button>
                );
              })}
            </div>
            <button type="submit" className="w-full btn-primary py-2.5 text-sm">
              Lưu thay đổi
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
