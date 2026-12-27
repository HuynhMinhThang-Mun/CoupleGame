import React, { useState } from 'react';
import { getBuildingUpgradeCost } from '@/game/core/economyConfig';
import { ArrowUpCircle, Box, Home, Sparkles } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { ITEM_EMOJI } from '@/components/illustrations/GameArt';
import { AffordButton, EmptyState, ModalSheet, SegmentedTabs } from '@/components/common/StorybookUI';
import type { Building, Decoration } from '@/types/game';

const BUILDING_META: Record<Building['building_type'], { label: string; emoji: string; perk: string }> = {
  house: { label: 'Ngôi Nhà Chung', emoji: '🏡', perk: 'Mở rộng tổ ấm & điểm phong cách' },
  pet_room: { label: 'Phòng Thú Cưng', emoji: '🐾', perk: 'Không gian ấm áp riêng cho thú cưng' },
  barn: { label: 'Chuồng Trại', emoji: '🏠', perk: '+2 sức chứa vật nuôi mỗi cấp' },
  greenhouse: { label: 'Nhà Kính', emoji: '🌿', perk: 'Giảm 5% thời gian lớn của cây mỗi cấp' },
  kitchen: { label: 'Bếp Bánh', emoji: '🍰', perk: 'Chế biến món ngon & đơn hàng' },
};

const ROOMS: { key: Decoration['room']; label: string; emoji: string; bg: string }[] = [
  { key: 'living_room', label: 'Phòng khách', emoji: '🛋️', bg: 'from-[#fceddc] to-[#fbe4ea] dark:from-[#38272f] dark:to-[#2b2029]' },
  { key: 'pet_room', label: 'Phòng thú cưng', emoji: '🐾', bg: 'from-[#e4f3fc] to-[#fbeaf3] dark:from-[#212b38] dark:to-[#332433]' },
  { key: 'garden', label: 'Sân vườn', emoji: '🌳', bg: 'from-[#e3f5e3] to-[#f5f3dc] dark:from-[#1f3326] dark:to-[#2b301f]' },
];

export const HouseScreen: React.FC = () => {
  const couple = useGameStore((s) => s.couple);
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
      <SegmentedTabs
        ariaLabel="Quản lý ngôi nhà"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'rooms', label: 'Bài trí', icon: Home },
          { key: 'upgrade', label: 'Nâng cấp', icon: ArrowUpCircle },
          { key: 'bag', label: 'Kho đồ', icon: Box },
        ]}
      />

      {tab === 'rooms' && (
        <section className="card-parchment p-4 space-y-3.5">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {ROOMS.map((r) => (
              <button
                type="button"
                key={r.key}
                onClick={() => setRoom(r.key)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border-2 transition-all ${
                  room === r.key
                    ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)]'
                    : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)] text-[var(--text-secondary)]'
                }`}
              >
                {r.emoji} {r.label}
              </button>
            ))}
          </div>

          <div
            className={`p-4 rounded-3xl bg-gradient-to-br ${currentRoomMeta.bg} border-2 border-[var(--border-soft)] shadow-inner`}
          >
            <div className="grid grid-cols-3 gap-2.5">
              {Array.from({ length: 6 }).map((_, slotIdx) => {
                const placed = decorations.find((d) => d.room === room && d.slot_index === slotIdx);
                const item = placed ? items.find((i) => i.id === placed.item_id) : null;
                return (
                  <button
                    type="button"
                    key={slotIdx}
                    onClick={() => setSlotModal(slotIdx)}
                    className={`aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-1 p-2 transition-transform active:scale-95 ${
                      placed
                        ? 'bg-[var(--bg-surface)]/95 border-[var(--border-strong)] shadow-[0_3px_0_var(--wood-edge)]'
                        : 'border-dashed border-[var(--border-strong)] bg-white/45 dark:bg-black/15'
                    }`}
                  >
                    {placed ? (
                      <>
                        <span className="text-3xl">{ITEM_EMOJI[placed.item_id] ?? '🪑'}</span>
                        <span className="text-[9.5px] font-extrabold text-[var(--text-secondary)] truncate w-full text-center">
                          {item?.name_vi ?? placed.item_id}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-[var(--text-muted)] opacity-65" />
                        <span className="text-[9.5px] font-extrabold text-[var(--text-muted)]">
                          Góc #{slotIdx + 1}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] font-semibold text-center text-[var(--text-muted)]">
            Chạm vào từng góc để đặt nội thất &amp; đồ trang trí đã sở hữu.
          </p>
        </section>
      )}

      {tab === 'upgrade' && (
        <section className="space-y-2.5">
          {buildings.map((b) => {
            const meta = BUILDING_META[b.building_type];
            const cost = getBuildingUpgradeCost(b.level);
            return (
              <div key={b.id} className="card-cozy p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] grid place-items-center text-2xl shrink-0">
                    {meta.emoji}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="font-display text-sm font-extrabold leading-tight">
                      {meta.label}{' '}
                      <span className="text-[var(--accent-pink)] text-xs tabular-nums">Lv.{b.level}</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{meta.perk}</p>
                    <div className="flex gap-0.5" aria-label={`Cấp ${b.level} trên 10`}>
                      {Array.from({ length: 10 }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-1.5 rounded-full ${
                            i < b.level ? 'bg-[var(--accent-mint)]' : 'bg-[var(--border-soft)]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                {b.level >= 10 ? (
                  <button
                    type="button"
                    disabled
                    className="btn-soft px-3.5 py-2 text-xs shrink-0 opacity-60"
                  >
                    Tối đa
                  </button>
                ) : (
                  <AffordButton
                    coins={couple?.coins ?? 0}
                    cost={cost}
                    disabled={Boolean(pendingKeys[`upgrade:${b.building_type}`])}
                    onClick={() => void upgradeBuilding(b.building_type)}
                    className="px-3.5 py-2 text-xs shrink-0"
                    label={`${cost} xu`}
                  />
                )}
              </div>
            );
          })}
        </section>
      )}

      {tab === 'bag' && (
        <section className="card-cozy p-4 space-y-3">
          <h2 className="font-display text-base font-extrabold tabular-nums">
            Kho vật phẩm chung ({ownedBag.length})
          </h2>
          {ownedBag.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {ownedBag.map((it) => (
                <div
                  key={it.id}
                  className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-center space-y-0.5"
                >
                  <span className="text-2xl">{ITEM_EMOJI[it.id] ?? '📦'}</span>
                  <p className="text-[10px] font-extrabold truncate">{it.name_vi}</p>
                  <p className="text-[11px] font-black text-[var(--accent-pink)] tabular-nums">
                    x{inventories[it.id]}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState emoji="📦" title="Kho đồ đang trống" description="Hãy ghé cửa hàng hoặc thu hoạch nông sản nhé!" />
          )}
        </section>
      )}

      {slotModal !== null && (
        <ModalSheet
          title={`Chọn đồ đặt vào Góc #${slotModal + 1}`}
          subtitle={currentRoomMeta.label}
          onClose={() => setSlotModal(null)}
        >
          {decoItems.map((it) => {
            const owned = inventories[it.id] ?? 0;
            const placedCount = decorations.filter((d) => d.item_id === it.id).length;
            return (
              <div
                key={it.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-2xl shrink-0">{ITEM_EMOJI[it.id] ?? '🪑'}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold flex flex-wrap items-center gap-1">
                      <span className="truncate">{it.name_vi}</span>
                      {owned > 0 && (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] tabular-nums">
                          Đã có x{owned}
                        </span>
                      )}
                      {placedCount > 0 && (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-[var(--accent-pink-soft)] text-[var(--accent-pink)] tabular-nums">
                          Đã đặt ({placedCount})
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)] line-clamp-1">{it.description_vi}</p>
                  </div>
                </div>
                {owned > 0 ? (
                  <button
                    type="button"
                    disabled={Boolean(pendingKeys[`deco:${room}:${slotModal}`])}
                    onClick={async () => {
                      await placeDecoration(it.id, room, slotModal);
                      setSlotModal(null);
                    }}
                    className="btn-primary px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                  >
                    Đặt
                  </button>
                ) : (
                  <AffordButton
                    coins={couple?.coins ?? 0}
                    cost={it.buy_price}
                    variant="soft"
                    disabled={Boolean(pendingKeys[`buy:${it.id}`])}
                    onClick={() => void buyItem(it.id, 1)}
                    className="px-3 py-1.5 text-xs shrink-0"
                    label={`${it.buy_price} xu`}
                  />
                )}
              </div>
            );
          })}
        </ModalSheet>
      )}
    </div>
  );
};
