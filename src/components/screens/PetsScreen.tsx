import React, { useEffect, useState } from 'react';
import { Bath, Cookie, Heart, Moon, Pencil, Plus, Sparkles, Sun, Gamepad2, X } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { computeDisplayPetStats } from '@/lib/serverTime';
import {
  ITEM_EMOJI,
  PET_COLOR_OPTIONS,
  PET_SPECIES_META,
  PetAvatar,
} from '@/components/illustrations/GameArt';
import type { PetSpecies } from '@/types/game';

const STAT_BARS = [
  { key: 'hunger' as const, label: 'Độ no', color: '#f29559', emoji: '🍖' },
  { key: 'happiness' as const, label: 'Vui vẻ', color: '#f07195', emoji: '💖' },
  { key: 'hygiene' as const, label: 'Sạch sẽ', color: '#5ca9d6', emoji: '🫧' },
  { key: 'energy' as const, label: 'Năng lượng', color: '#61b57e', emoji: '⚡' },
];

export const PetsScreen: React.FC = () => {
  const pets = useGameStore((s) => s.pets);
  const inventories = useGameStore((s) => s.inventories);
  const items = useGameStore((s) => s.items);
  const pendingKeys = useGameStore((s) => s.pendingKeys);
  const adoptPet = useGameStore((s) => s.adoptPet);
  const petAction = useGameStore((s) => s.petAction);
  const stylePet = useGameStore((s) => s.stylePet);
  const buyItem = useGameStore((s) => s.buyItem);

  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [showAdopt, setShowAdopt] = useState(false);
  const [showStyle, setShowStyle] = useState(false);
  const [showFeedPicker, setShowFeedPicker] = useState(false);
  const [heartBurst, setHeartBurst] = useState<number>(0);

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
    return () => clearInterval(id);
  }, []);

  const activePet = pets.find((p) => p.id === selectedPetId) ?? pets[0] ?? null;
  const stats = activePet ? computeDisplayPetStats(activePet) : null;
  void tick;

  const foodItems = items.filter((i) => i.category === 'pet_food');
  const accessoryItems = items.filter((i) => i.category === 'accessory');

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
    setHeartBurst((n) => n + 1);
    void petAction(activePet.id, 'pet');
  };

  if (pets.length === 0 || showAdopt) {
    return (
      <div className="max-w-lg mx-auto px-3.5 pt-4 pb-24 space-y-4">
        <div className="card-cozy p-5 space-y-4 anim-pop">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold">
                {pets.length === 0 ? 'Đón bé thú cưng đầu tiên' : 'Nhận nuôi thêm bé mới'}
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                {pets.length === 0 ? 'Miễn phí 100% cho cặp đôi mới!' : 'Chi phí nhận nuôi thêm: 300 xu chung.'}
              </p>
            </div>
            {pets.length > 0 && (
              <button onClick={() => setShowAdopt(false)} className="w-8 h-8 rounded-full bg-[var(--bg-surface-soft)] grid place-items-center">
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
                    <span className="text-xl">{PET_SPECIES_META[sp].emoji}</span>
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

  return (
    <div className="max-w-lg mx-auto px-3.5 pt-3 pb-24 space-y-4">
      {/* Multi-pet switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {pets.map((p) => (
          <button
            key={p.id}
            onClick={() => setSelectedPetId(p.id)}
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
          {/* Pet Stage Card */}
          <section className="card-cozy p-5 bg-gradient-to-b from-[#fff2f6] via-[#fffaf5] to-[#ebf7ee] dark:from-[#392434] dark:via-[#2a202a] dark:to-[#1e3127] relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black">{activePet.name}</h1>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[11px] font-extrabold text-[var(--accent-pink)]">
                    Lv.{activePet.level}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {PET_SPECIES_META[activePet.species].label} • XP {activePet.xp}/{activePet.level * 80}
                </p>
              </div>
              <button
                onClick={openStyle}
                className="btn-soft px-3 py-1.5 text-xs inline-flex items-center gap-1"
              >
                <Pencil className="w-3.5 h-3.5" />
                Tùy chỉnh
              </button>
            </div>

            {/* Interactive Pet Illustration */}
            <div className="relative flex flex-col items-center justify-center py-3">
              {heartBurst > 0 && (
                <div key={heartBurst} className="absolute top-6 pointer-events-none text-2xl anim-heart">
                  💕
                </div>
              )}
              <button
                onClick={handleTapPet}
                disabled={Boolean(pendingKeys[`pet:${activePet.id}:pet`])}
                className="focus:outline-none active:scale-95 transition-transform"
                aria-label="Vuốt ve thú cưng"
              >
                <PetAvatar
                  species={activePet.species}
                  colorVariant={activePet.color_variant}
                  accessory={activePet.active_accessory}
                  sleeping={stats.isSleeping}
                  happy={stats.happiness >= 40}
                  size={172}
                />
              </button>
              <span className="mt-1 px-3 py-1 rounded-full bg-[var(--bg-surface)]/80 text-[11px] font-bold text-[var(--text-secondary)]">
                {stats.isSleeping ? '💤 Bé đang ngủ nạp năng lượng...' : 'Chạm vào bé để vuốt ve 💖'}
              </span>
            </div>

            {/* Server-UTC Stats */}
            <div className="grid grid-cols-2 gap-2.5 mt-2">
              {STAT_BARS.map((st) => {
                const val = stats[st.key];
                return (
                  <div key={st.key} className="p-2.5 rounded-2xl bg-[var(--bg-surface)]/85 border border-[var(--border-soft)]">
                    <div className="flex items-center justify-between text-[11px] font-extrabold mb-1">
                      <span>
                        {st.emoji} {st.label}
                      </span>
                      <span>{val}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-surface-soft)] overflow-hidden">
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

          {/* Care Actions */}
          <section className="grid grid-cols-4 gap-2">
            <button
              onClick={() => setShowFeedPicker((v) => !v)}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:feed`])}
              className="card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform"
            >
              <Cookie className="w-5 h-5 text-[#e68a4b]" />
              <span className="text-[11px] font-extrabold">Cho ăn</span>
            </button>

            <button
              onClick={() => void petAction(activePet.id, 'bathe')}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:bathe`])}
              className="card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform"
            >
              <Bath className="w-5 h-5 text-[#5ca9d6]" />
              <span className="text-[11px] font-extrabold">Tắm</span>
            </button>

            <button
              onClick={() => void petAction(activePet.id, 'play')}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:play`])}
              className="card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform"
            >
              <Gamepad2 className="w-5 h-5 text-[var(--accent-pink)]" />
              <span className="text-[11px] font-extrabold">Chơi đùa</span>
            </button>

            <button
              onClick={() => void petAction(activePet.id, 'sleep')}
              disabled={Boolean(pendingKeys[`pet:${activePet.id}:sleep`])}
              className="card-cozy p-3 flex flex-col items-center gap-1 active:scale-95 transition-transform"
            >
              {stats.isSleeping ? (
                <Sun className="w-5 h-5 text-[var(--accent-amber)]" />
              ) : (
                <Moon className="w-5 h-5 text-[#8a76c7]" />
              )}
              <span className="text-[11px] font-extrabold">{stats.isSleeping ? 'Gọi dậy' : 'Đi ngủ'}</span>
            </button>
          </section>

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
                  return (
                    <div
                      key={food.id}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">{ITEM_EMOJI[food.id] ?? '🍪'}</span>
                        <div>
                          <p className="text-xs font-extrabold">
                            {food.name_vi} <span className="text-[var(--accent-pink)]">x{qty}</span>
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">{food.description_vi}</p>
                        </div>
                      </div>
                      {qty > 0 ? (
                        <button
                          onClick={async () => {
                            await petAction(activePet.id, 'feed', food.id);
                            setShowFeedPicker(false);
                          }}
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
                  onClick={async () => {
                    await petAction(activePet.id, 'feed', null);
                    setShowFeedPicker(false);
                  }}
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
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3">
          <form onSubmit={handleSaveStyle} className="w-full max-w-sm card-cozy p-5 space-y-4 anim-pop">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">Tùy chỉnh {activePet.name}</h2>
              <button type="button" onClick={() => setShowStyle(false)}>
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
            <div className="flex gap-2 justify-center">
              {PET_COLOR_OPTIONS.map((c) => (
                <button
                  type="button"
                  key={c.key}
                  onClick={() => setEditColor(c.key)}
                  className={`w-8 h-8 rounded-full border-2 ${
                    editColor === c.key ? 'border-[var(--accent-pink)] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.swatch }}
                />
              ))}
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
