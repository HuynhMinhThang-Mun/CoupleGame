import React, { useState } from 'react';
import { getBuildingUpgradeCost } from '@/game/core/economyConfig';
import { ArrowUpCircle, Box, Home, Sparkles, X } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { ITEM_EMOJI } from '@/components/illustrations/GameArt';
import type { Building, Decoration } from '@/types/game';

const BUILDING_META: Record<Building['building_type'], { label: string; emoji: string; perk: string }> = {
  house: { label: 'Ngôi Nhà Chung', emoji: '🏡', perk: 'Mở rộng tổ ấm & điểm phong cách' },
  pet_room: { label: 'Phòng Thú Cưng', emoji: '🐾', perk: 'Không gian ấm áp riêng cho thú cưng' },
  barn: { label: 'Chuồng Trại', emoji: '🏠', perk: '+2 sức chứa vật nuôi mỗi cấp' },
  greenhouse: { label: 'Nhà Kính', emoji: '🌿', perk: 'Giảm 5% thời gian lớn của cây mỗi cấp' },
  kitchen: { label: 'Bếp Bánh', emoji: '🍰', perk: 'Chế biến món ngon & đơn hàng' },
};

const ROOMS: { key: Decoration['room']; label: string; emoji: string; bg: string }[] = [
  { key: 'living_room', label: 'Phòng khách', emoji: '🛋️', bg: 'from-[#fff2e6] to-[#fde9ef] dark:from-[#38272f] dark:to-[#2b2029]' },
  { key: 'pet_room', label: 'Phòng thú cưng', emoji: '🐾', bg: 'from-[#e9f5ff] to-[#fdf0f6] dark:from-[#212b38] dark:to-[#332433]' },
  { key: 'garden', label: 'Sân vườn', emoji: '🌳', bg: 'from-[#e5f6e8] to-[#f4f8e6] dark:from-[#1f3326] dark:to-[#2b301f]' },
];

export const HouseScreen: React.FC = () => {
  const buildings = useGameStore((s) => s.buildings);
  const decorations = useGameStore((s) => s.decorations);
  const items = useGameStore((s) => s.items);
  const inventories = useGameStore((s) => s.inventories);
  const pendingKeys = useGameStore((s) => s.pendingKeys);
  const upgradeBuilding = useGameStore((s) => s.upgradeBuilding);
  const placeDecoration = useGameStore((s) => s.placeDecoration);
  const buyItem = useGameStore((s) => s.buyItem);

  const [room, setRoom] = useState<Decoration['room']>('living_room');
  const [slotModal, setSlotModal] = useState<number | null>(null);
  const [tab, setTab] = useState<'rooms' | 'upgrade' | 'bag'>('rooms');

  const decoItems = items.filter((i) => i.category === 'furniture' || i.category === 'decoration');
  const ownedBag = items.filter((i) => (inventories[i.id] ?? 0) > 0);
  const currentRoomMeta = ROOMS.find((r) => r.key === room)!;

  return (
    <div className="max-w-lg mx-auto px-3.5 safe-px pt-3 tg-page-pb space-y-4">
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]">
        {(
          [
            { key: 'rooms', label: 'Bài trí', icon: Home },
            { key: 'upgrade', label: 'Nâng cấp', icon: ArrowUpCircle },
            { key: 'bag', label: 'Kho đồ', icon: Box },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 ${
              tab === key ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm' : 'text-[var(--text-muted)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'rooms' && (
        <section className="card-cozy p-4 space-y-3">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {ROOMS.map((r) => (
              <button
                key={r.key}
                onClick={() => setRoom(r.key)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  room === r.key
                    ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                    : 'bg-[var(--bg-surface-soft)] border-transparent text-[var(--text-secondary)]'
                }`}
              >
                {r.emoji} {r.label}
              </button>
            ))}
          </div>

          <div className={`p-4 rounded-3xl bg-gradient-to-br ${currentRoomMeta.bg} border border-[var(--border-soft)]`}>
            <div className="grid grid-cols-3 gap-2.5">
              {Array.from({ length: 6 }).map((_, slotIdx) => {
                const placed = decorations.find((d) => d.room === room && d.slot_index === slotIdx);
                const item = placed ? items.find((i) => i.id === placed.item_id) : null;
                return (
                  <button
                    key={slotIdx}
                    onClick={() => setSlotModal(slotIdx)}
                    className={`aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-1 p-2 transition-transform active:scale-95 ${
                      placed
                        ? 'bg-[var(--bg-surface)]/90 border-[var(--border-soft)] shadow-sm'
                        : 'border-dashed border-[var(--border-soft)] bg-white/40 dark:bg-black/15'
                    }`}
                  >
                    {placed ? (
                      <>
                        <span className="text-3xl">{ITEM_EMOJI[placed.item_id] ?? '🪑'}</span>
                        <span className="text-[9px] font-bold text-[var(--text-secondary)] truncate w-full text-center">
                          {item?.name_vi ?? placed.item_id}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-[var(--text-muted)] opacity-60" />
                        <span className="text-[9px] font-bold text-[var(--text-muted)]">Góc #{slotIdx + 1}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] text-center text-[var(--text-muted)]">
            Chạm vào từng góc để đặt nội thất &amp; đồ trang trí đã sở hữu.
          </p>
        </section>
      )}

      {tab === 'upgrade' && (
        <section className="space-y-2.5">
          {buildings.map((b) => {
            const meta = BUILDING_META[b.building_type];
            const cost = getBuildingUpgradeCost(b.level);
            const icon = meta.emoji;
            return (
              <div key={b.id} className="card-cozy p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface-soft)] grid place-items-center text-2xl shrink-0">
                    {icon}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold">
                      {meta.label}{' '}
                      <span className="text-[var(--accent-pink)] text-xs">Lv.{b.level}</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{meta.perk}</p>
                  </div>
                </div>
                <button
                  disabled={b.level >= 10 || Boolean(pendingKeys[`upgrade:${b.building_type}`])}
                  onClick={() => void upgradeBuilding(b.building_type)}
                  className="btn-primary px-3 py-2 text-xs shrink-0"
                >
                  {b.level >= 10 ? 'Tối đa' : `${cost} xu`}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {tab === 'bag' && (
        <section className="card-cozy p-4 space-y-2.5">
          <h2 className="text-sm font-extrabold">Kho vật phẩm chung ({ownedBag.length})</h2>
          <div className="grid grid-cols-3 gap-2">
            {ownedBag.map((it) => (
              <div
                key={it.id}
                className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-center space-y-0.5"
              >
                <span className="text-2xl">{ITEM_EMOJI[it.id] ?? '📦'}</span>
                <p className="text-[10px] font-extrabold truncate">{it.name_vi}</p>
                <p className="text-[11px] font-black text-[var(--accent-pink)]">x{inventories[it.id]}</p>
              </div>
            ))}
          </div>
          {ownedBag.length === 0 && (
            <p className="text-xs text-center text-[var(--text-muted)] py-6">Kho đồ đang trống.</p>
          )}
        </section>
      )}

      {slotModal !== null && (
        <div className="tg-modal-backdrop">
          <div className="w-full max-w-sm card-cozy p-4 sm:p-5 space-y-3 anim-pop tg-modal-panel">
            <div className="flex items-center justify-between shrink-0">
              <h2 className="text-base font-extrabold">Chọn đồ đặt vào Góc #{slotModal + 1}</h2>
              <button onClick={() => setSlotModal(null)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]" aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
              {decoItems.map((it) => {
                const owned = inventories[it.id] ?? 0;
                return (
                  <div key={it.id} className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--bg-surface-soft)]">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{ITEM_EMOJI[it.id] ?? '🪑'}</span>
                      <div>
                        <p className="text-xs font-extrabold">
                          {it.name_vi} <span className="text-[var(--accent-pink)]">x{owned}</span>
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">{it.description_vi}</p>
                      </div>
                    </div>
                    {owned > 0 ? (
                      <button
                        disabled={Boolean(pendingKeys[`deco:${room}:${slotModal}`])}
                        onClick={async () => {
                          await placeDecoration(it.id, room, slotModal);
                          setSlotModal(null);
                        }}
                        className="btn-primary px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        Đặt
                      </button>
                    ) : (
                      <button
                        disabled={Boolean(pendingKeys[`buy:${it.id}`])}
                        onClick={() => void buyItem(it.id, 1)}
                        className="btn-soft px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        {it.buy_price} xu
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
