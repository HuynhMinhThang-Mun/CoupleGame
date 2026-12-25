import React, { useEffect, useState } from 'react';
import {
  ChefHat,
  Droplets,
  Lock,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Truck,
  X,
} from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { formatCountdown, getRemainingSeconds } from '@/lib/serverTime';
import { ANIMAL_META, CROP_EMOJI, ITEM_EMOJI } from '@/components/illustrations/GameArt';
import { ANIMAL_ECONOMY, getPlotUnlockCost } from '@/game/core/economyConfig';
import type { AnimalSpecies } from '@/types/game';

type FarmSubTab = 'crops' | 'animals' | 'shop' | 'orders' | 'craft';

export const FarmScreen: React.FC = () => {
  const farm = useGameStore((s) => s.farm);
  const plots = useGameStore((s) => s.farmPlots);
  const animals = useGameStore((s) => s.farmAnimals);
  const crops = useGameStore((s) => s.crops);
  const cropsById = useGameStore((s) => s.cropsById);
  const items = useGameStore((s) => s.items);
  const itemsById = useGameStore((s) => s.itemsById);
  const inventories = useGameStore((s) => s.inventories);
  const orders = useGameStore((s) => s.orders);
  const recipes = useGameStore((s) => s.recipes);
  const pendingKeys = useGameStore((s) => s.pendingKeys);

  const unlockPlot = useGameStore((s) => s.unlockPlot);
  const plantCrop = useGameStore((s) => s.plantCrop);
  const tendPlot = useGameStore((s) => s.tendPlot);
  const harvestPlot = useGameStore((s) => s.harvestPlot);
  const buyItem = useGameStore((s) => s.buyItem);
  const sellItem = useGameStore((s) => s.sellItem);
  const buyAnimal = useGameStore((s) => s.buyAnimal);
  const interactAnimal = useGameStore((s) => s.interactAnimal);
  const fulfillOrder = useGameStore((s) => s.fulfillOrder);
  const craftRecipe = useGameStore((s) => s.craftRecipe);

  const [subTab, setSubTab] = useState<FarmSubTab>('crops');
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const selectedPlot = selectedPlotId ? plots.find((p) => p.id === selectedPlotId) ?? null : null;
  const [shopFilter, setShopFilter] = useState<'buy' | 'sell'>('buy');
  const [animalName, setAnimalName] = useState('Bé Ú');

  // Lightweight 1-second local countdown tick (uses server UTC offset, never calls backend!)
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const sellableEntries = items.filter((i) => i.sell_price > 0 && (inventories[i.id] ?? 0) > 0);
  const buyableItems = items.filter((i) => i.buy_price > 0);

  return (
    <div className="max-w-xl mx-auto px-3.5 safe-px pt-3 tg-page-pb space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap sm:flex-nowrap gap-1.5 sm:overflow-x-auto pb-0.5">
        {(
          [
            { key: 'crops', label: 'Trồng trọt', icon: Sprout },
            { key: 'animals', label: 'Chuồng trại', icon: PackageCheck },
            { key: 'shop', label: 'Cửa hàng', icon: ShoppingBag },
            { key: 'orders', label: 'Đơn hàng', icon: Truck },
            { key: 'craft', label: 'Chế biến', icon: ChefHat },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-extrabold border inline-flex items-center gap-1.5 ${
              subTab === key
                ? 'bg-[var(--accent-mint-soft)] border-[var(--accent-mint)] text-[var(--accent-mint)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-soft)] text-[var(--text-secondary)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* CROPS TAB */}
      {subTab === 'crops' && (
        <section className="card-cozy p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-sm font-extrabold">{farm?.name ?? 'Nông Trại Chung'}</h1>
              <p className="text-[11px] text-[var(--text-muted)]">
                Đã mở {farm?.unlocked_plots ?? 4}/16 ô đất • Đã thu hoạch {farm?.total_harvests ?? 0} lần
              </p>
            </div>
            <button onClick={() => setSubTab('shop')} className="btn-soft px-3 py-1.5 text-xs">
              + Mua hạt
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {plots.map((plot) => {
              const crop = plot.crop_id ? cropsById[plot.crop_id] : null;
              const rem = crop ? getRemainingSeconds(plot.ready_at) : 0;
              const ready = Boolean(crop && rem === 0);
              const pending = Boolean(pendingKeys[`plot:${plot.id}`] || pendingKeys[`unlock:${plot.plot_index}`]);
              const unlockCost = getPlotUnlockCost(plot.plot_index);

              if (!plot.is_unlocked) {
                return (
                  <button
                    key={plot.id}
                    disabled={pending}
                    onClick={() => void unlockPlot(plot.plot_index)}
                    className="aspect-square rounded-2xl border-2 border-dashed border-[var(--border-soft)] bg-[var(--bg-surface-soft)]/60 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[var(--text-muted)] active:scale-95 transition-transform"
                  >
                    <Lock className="w-4 h-4 opacity-70" />
                    <span>{unlockCost} xu</span>
                  </button>
                );
              }

              return (
                <button
                  key={plot.id}
                  disabled={pending}
                  onClick={() => {
                    if (ready) {
                      void harvestPlot(plot.id);
                    } else {
                      setSelectedPlotId(plot.id);
                    }
                  }}
                  className={`relative aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 p-1 transition-all active:scale-95 ${
                    ready
                      ? 'bg-[#e6f7ea] dark:bg-[#213b2b] border-[var(--accent-mint)] shadow-sm'
                      : crop
                        ? 'bg-[#f4e6d8] dark:bg-[#3a2f26] border-[#d8bea5] dark:border-[#5e4a38]'
                        : 'bg-[#efe0d0] dark:bg-[#322820] border-[#dbc6b0] dark:border-[#534234]'
                  }`}
                >
                  {pending ? (
                    <span className="text-[10px] font-bold">Đang lưu...</span>
                  ) : crop ? (
                    <>
                      <span className={`text-2xl ${ready ? 'anim-sway' : ''}`}>
                        {ready ? CROP_EMOJI[crop.id] ?? '🌿' : '🌱'}
                      </span>
                      <span
                        className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                          ready
                            ? 'bg-[var(--accent-mint)] text-white'
                            : 'bg-white/80 dark:bg-black/35 text-[var(--text-primary)]'
                        }`}
                      >
                        {formatCountdown(rem)}
                      </span>
                      {plot.watered_at && !ready && (
                        <span className="absolute top-1 right-1 text-[10px]" title="Đã tưới">
                          💧
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <Sprout className="w-5 h-5 text-[#9a7c62] opacity-70" />
                      <span className="text-[9px] font-bold text-[#8a6f56]">Gieo hạt</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-center text-[var(--text-muted)]">
            Chạm ô đất trống để gieo hạt • Chạm cây chín để thu hoạch • Thời gian tính theo giờ UTC máy chủ.
          </p>
        </section>
      )}

      {/* ANIMALS TAB */}
      {subTab === 'animals' && (
        <div className="space-y-4">
          <section className="card-cozy p-4 space-y-3">
            <h2 className="text-sm font-extrabold">
              Đàn vật nuôi ({animals.length}/{farm?.barn_capacity ?? 4})
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {animals.map((a) => {
                const meta = ANIMAL_META[a.species];
                const rem = a.product_ready_at ? getRemainingSeconds(a.product_ready_at) : -1;
                const ready = a.product_ready_at && rem === 0;
                const pending = Boolean(pendingKeys[`animal:${a.id}`]);
                return (
                  <div
                    key={a.id}
                    className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex flex-col items-center gap-1.5 text-center"
                  >
                    <span className={`text-3xl ${ready ? 'anim-breathe' : ''}`}>{meta.emoji}</span>
                    <p className="text-xs font-extrabold">{a.name}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {ready
                        ? `${meta.productLabel} đã sẵn sàng!`
                        : a.product_ready_at
                          ? formatCountdown(rem)
                          : 'Đang đói — cần cho ăn'}
                    </p>
                    <button
                      disabled={pending || (Boolean(a.product_ready_at) && !ready)}
                      onClick={() => void interactAnimal(a.id, ready ? 'collect' : 'feed')}
                      className={`w-full py-1.5 rounded-xl text-[11px] font-extrabold ${
                        ready
                          ? 'btn-primary'
                          : !a.product_ready_at
                            ? 'btn-soft'
                            : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      {ready ? `Thu ${meta.productLabel}` : !a.product_ready_at ? `Cho ăn (${ANIMAL_ECONOMY[a.species].feedItemId === 'feed_poultry' ? 'Cám Gà' : 'Cám Bò'})` : 'Đang tạo...'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card-cozy p-4 space-y-3">
            <h2 className="text-xs font-extrabold">Mua thêm vật nuôi</h2>
            <input
              type="text"
              maxLength={24}
              value={animalName}
              onChange={(e) => setAnimalName(e.target.value)}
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
                    disabled={animals.length >= (farm?.barn_capacity ?? 4) || Boolean(pendingKeys[`buy_animal:${sp}`])}
                    onClick={() => void buyAnimal(sp, animalName.trim() || m.label)}
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-center space-y-0.5 active:scale-95 transition-transform disabled:opacity-50"
                  >
                    <span className="text-2xl">{m.emoji}</span>
                    <p className="text-[11px] font-extrabold">{m.label}</p>
                    <p className="text-[10px] font-bold text-[var(--accent-amber)]">{m.cost} xu</p>
                    <p className="text-[9px] font-bold text-[var(--text-muted)]">
                      {formatCountdown(econ.productionSecondsLive)}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SHOP TAB */}
      {subTab === 'shop' && (
        <section className="card-cozy p-4 space-y-3">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]">
            <button
              onClick={() => setShopFilter('buy')}
              className={`py-2 rounded-xl text-xs font-extrabold ${
                shopFilter === 'buy' ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              Mua vật phẩm
            </button>
            <button
              onClick={() => setShopFilter('sell')}
              className={`py-2 rounded-xl text-xs font-extrabold ${
                shopFilter === 'sell' ? 'bg-[var(--bg-surface)] text-[var(--accent-mint)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              Bán nông sản ({sellableEntries.length})
            </button>
          </div>

          <div className="space-y-2">
            {shopFilter === 'buy'
              ? buyableItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-2xl">{ITEM_EMOJI[it.id] ?? '📦'}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {it.name_vi}{' '}
                          <span className="text-[var(--text-muted)] font-semibold">
                            (Kho: {inventories[it.id] ?? 0})
                          </span>
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)] truncate">{it.description_vi}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => void buyItem(it.id, 1)}
                      disabled={Boolean(pendingKeys[`buy:${it.id}`])}
                      className="btn-primary px-3 py-1.5 text-xs shrink-0"
                    >
                      {it.buy_price} xu
                    </button>
                  </div>
                ))
              : sellableEntries.map((it) => {
                  const qty = inventories[it.id] ?? 0;
                  return (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-2xl">{ITEM_EMOJI[it.id] ?? '📦'}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">
                            {it.name_vi} <span className="text-[var(--accent-pink)]">x{qty}</span>
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">Giá thu mua: {it.sell_price} xu/cái</p>
                        </div>
                      </div>
                      <button
                        disabled={Boolean(pendingKeys[`sell:${it.id}`])}
                        onClick={() => void sellItem(it.id, 1)}
                        className="btn-soft px-3 py-1.5 text-xs shrink-0 text-[var(--accent-mint)] disabled:opacity-50"
                      >
                        Bán 1 (+{it.sell_price})
                      </button>
                    </div>
                  );
                })}
            {shopFilter === 'sell' && sellableEntries.length === 0 && (
              <p className="text-xs text-center text-[var(--text-muted)] py-6">
                Kho chưa có nông sản để bán. Hãy thu hoạch cây trồng trước nhé!
              </p>
            )}
          </div>
        </section>
      )}

      {/* ORDERS TAB */}
      {subTab === 'orders' && (
        <section className="space-y-3">
          {orders.map((order) => {
            const canFulfill = order.requirements.every(
              (r) => (inventories[r.item_id] ?? 0) >= r.qty
            );
            return (
              <div key={order.id} className="card-cozy p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-extrabold">🛍️ {order.customer_name}</p>
                  <span className="text-xs font-extrabold text-[var(--accent-amber)]">
                    +{order.reward_coins} xu • +{order.reward_hearts} tim • +{order.reward_xp} XP
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {order.requirements.map((r) => {
                    const have = inventories[r.item_id] ?? 0;
                    const enough = have >= r.qty;
                    return (
                      <span
                        key={r.item_id}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${
                          enough
                            ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-transparent'
                            : 'bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] border-[var(--border-soft)]'
                        }`}
                      >
                        {ITEM_EMOJI[r.item_id] ?? '📦'} {itemsById[r.item_id]?.name_vi ?? r.item_id} ({have}/{r.qty})
                      </span>
                    );
                  })}
                </div>
                <button
                  disabled={!canFulfill || Boolean(pendingKeys[`order:${order.id}`])}
                  onClick={() => void fulfillOrder(order.id)}
                  className="w-full btn-primary py-2.5 text-xs"
                >
                  {canFulfill ? 'Giao đơn hàng ngay 🚚' : 'Chưa đủ nguyên liệu'}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* CRAFTING TAB */}
      {subTab === 'craft' && (
        <section className="space-y-3">
          {recipes.map((rec) => {
            const enough = rec.ingredients.every((i) => (inventories[i.item_id] ?? 0) >= i.qty);
            return (
              <div key={rec.id} className="card-cozy p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{ITEM_EMOJI[rec.output_item_id] ?? '🍰'}</span>
                    <div>
                      <p className="text-sm font-extrabold">{rec.name_vi}</p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        Phí bếp: {rec.coin_cost} xu • +{rec.xp_reward} XP
                      </p>
                    </div>
                  </div>
                  <button
                    disabled={!enough || Boolean(pendingKeys[`craft:${rec.id}`])}
                    onClick={() => void craftRecipe(rec.id)}
                    className="btn-primary px-3.5 py-2 text-xs"
                  >
                    Chế biến
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rec.ingredients.map((ing) => {
                    const have = inventories[ing.item_id] ?? 0;
                    return (
                      <span
                        key={ing.item_id}
                        className={`px-2 py-1 rounded-xl text-[11px] font-bold ${
                          have >= ing.qty
                            ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)]'
                            : 'bg-[var(--bg-surface-soft)] text-[var(--text-muted)]'
                        }`}
                      >
                        {ITEM_EMOJI[ing.item_id]} {itemsById[ing.item_id]?.name_vi ?? ing.item_id} {have}/{ing.qty}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Plot Interaction Sheet */}
      {selectedPlot && (
        <div className="tg-modal-backdrop">
          <div className="w-full max-w-sm card-cozy p-4 sm:p-5 space-y-3.5 anim-pop tg-modal-panel">
            <div className="flex items-center justify-between shrink-0">
              <h2 className="text-base font-extrabold">Ô đất #{selectedPlot.plot_index + 1}</h2>
              <button onClick={() => setSelectedPlotId(null)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]" aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedPlot.crop_id ? (
              <div className="space-y-3">
                <div className="text-center py-2">
                  <span className="text-4xl">{CROP_EMOJI[selectedPlot.crop_id] ?? '🌱'}</span>
                  <p className="text-sm font-extrabold mt-1">
                    {cropsById[selectedPlot.crop_id]?.name_vi ?? selectedPlot.crop_id}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Còn lại: {formatCountdown(getRemainingSeconds(selectedPlot.ready_at))}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={Boolean(selectedPlot.watered_at) || Boolean(pendingKeys[`plot:${selectedPlot.id}`])}
                    onClick={async () => {
                      await tendPlot(selectedPlot.id, 'water');
                      setSelectedPlotId(null);
                    }}
                    className="btn-soft py-2.5 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <Droplets className="w-4 h-4 text-[#5ca9d6]" />
                    {selectedPlot.watered_at ? 'Đã tưới' : 'Tưới nước'}
                  </button>
                  <button
                    disabled={
                      Boolean(selectedPlot.fertilized_at) ||
                      (inventories.fertilizer_organic ?? 0) < 1 ||
                      Boolean(pendingKeys[`plot:${selectedPlot.id}`])
                    }
                    onClick={async () => {
                      await tendPlot(selectedPlot.id, 'fertilize');
                      setSelectedPlotId(null);
                    }}
                    className="btn-soft py-2.5 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--accent-amber)]" />
                    {selectedPlot.fertilized_at ? 'Đã bón' : `Bón (${inventories.fertilizer_organic ?? 0})`}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                <p className="text-xs font-bold text-[var(--text-secondary)]">Chọn hạt giống để gieo:</p>
                {crops.map((c) => {
                  const qty = inventories[c.seed_item_id] ?? 0;
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-[var(--bg-surface-soft)]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{CROP_EMOJI[c.id] ?? '🌱'}</span>
                        <div>
                          <p className="text-xs font-extrabold">
                            {c.name_vi} <span className="text-[var(--accent-pink)]">x{qty}</span>
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            {formatCountdown(c.growth_seconds)} • +{c.xp_reward} XP
                          </p>
                        </div>
                      </div>
                      {qty > 0 ? (
                        <button
                          disabled={Boolean(pendingKeys[`plot:${selectedPlot.id}`])}
                          onClick={async () => {
                            await plantCrop(selectedPlot.id, c.id);
                            setSelectedPlotId(null);
                          }}
                          className="btn-primary px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          Gieo
                        </button>
                      ) : (
                        <button
                          disabled={Boolean(pendingKeys[`buy:${c.seed_item_id}`])}
                          onClick={() => void buyItem(c.seed_item_id, 1)}
                          className="btn-soft px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          Mua hạt
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
