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
} from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { formatCountdown, getRemainingSeconds } from '@/lib/serverTime';
import { ANIMAL_META, CROP_EMOJI, ITEM_EMOJI } from '@/components/illustrations/GameArt';
import { ANIMAL_ECONOMY, getPlotUnlockCost } from '@/game/core/economyConfig';
import { EmptyState, ModalSheet, SegmentedTabs } from '@/components/common/StorybookUI';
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

  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const sellableEntries = items.filter((i) => i.sell_price > 0 && (inventories[i.id] ?? 0) > 0);
  const buyableItems = items.filter((i) => i.buy_price > 0);
  const readyCropCount = plots.filter((p) => p.crop_id && getRemainingSeconds(p.ready_at) === 0).length;
  const readyOrderCount = orders.filter((o) => o.requirements.every((r) => (inventories[r.item_id] ?? 0) >= r.qty)).length;

  return (
    <div className="max-w-2xl mx-auto px-3.5 safe-px pt-3 tg-page-pb space-y-4">
      {/* Sub-navigation — stays single-row on desktop */}
      <div className="flex flex-wrap sm:flex-nowrap gap-1.5 sm:justify-center pb-0.5">
        {(
          [
            { key: 'crops', label: 'Trồng trọt', icon: Sprout, badge: readyCropCount },
            { key: 'animals', label: 'Chuồng trại', icon: PackageCheck },
            { key: 'shop', label: 'Cửa hàng', icon: ShoppingBag },
            { key: 'orders', label: 'Đơn hàng', icon: Truck, badge: readyOrderCount },
            { key: 'craft', label: 'Chế biến', icon: ChefHat },
          ] as const
        ).map(({ key, label, icon: Icon, ...rest }) => {
          const badge = 'badge' in rest ? rest.badge : 0;
          const active = subTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`shrink-0 px-3 py-2 rounded-2xl text-xs font-extrabold border-2 inline-flex items-center gap-1.5 transition-all ${
                active
                  ? 'bg-[var(--accent-mint-soft)] border-[var(--accent-mint)] text-[var(--accent-mint)] shadow-[0_2px_0_rgba(58,129,82,0.28)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-soft)] text-[var(--text-secondary)] shadow-[0_2px_0_var(--wood-edge)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
              {badge > 0 && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent-pink)] text-white text-[9px] font-black grid place-items-center tabular-nums">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* CROPS TAB */}
      {subTab === 'crops' && (
        <section className="card-parchment p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-lg font-extrabold leading-tight">
                {farm?.name ?? 'Nông Trại Chung'}
              </h1>
              <p className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">
                Đã mở {farm?.unlocked_plots ?? 4}/16 ô đất • Đã thu hoạch {farm?.total_harvests ?? 0} lần
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubTab('shop')}
              className="btn-soft px-3 py-1.5 text-xs shrink-0"
            >
              + Mua hạt
            </button>
          </div>

          <div className="p-2.5 rounded-3xl bg-[#ebd5b7]/55 dark:bg-[#2f231b]/70 border-2 border-[#d4b594] dark:border-[#554032]">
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
                      type="button"
                      key={plot.id}
                      disabled={pending}
                      onClick={() => void unlockPlot(plot.plot_index)}
                      className="aspect-square rounded-2xl border-2 border-dashed border-[#c9a986] dark:border-[#5d4739] bg-[var(--bg-surface-soft)]/70 flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold text-[var(--text-muted)] active:scale-95 transition-transform tabular-nums"
                    >
                      <Lock className="w-4 h-4 opacity-75" />
                      <span>{unlockCost} xu</span>
                    </button>
                  );
                }

                return (
                  <button
                    type="button"
                    key={plot.id}
                    disabled={pending}
                    onClick={() => {
                      if (ready) void harvestPlot(plot.id);
                      else setSelectedPlotId(plot.id);
                    }}
                    className={`relative aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 p-1 transition-all active:scale-95 ${
                      ready
                        ? 'bg-[#e3f7e5] dark:bg-[#213b2b] border-[var(--accent-mint)] shadow-[0_3px_0_rgba(58,129,82,0.32)] ring-2 ring-[#8fd4a0]/45'
                        : crop
                          ? 'bg-[#e9d2b5] dark:bg-[#3a2f26] border-[#c49f78] dark:border-[#5e4a38] shadow-inner'
                          : 'bg-[#f0dec6] dark:bg-[#322820] border-[#d3b796] dark:border-[#534234]'
                    }`}
                  >
                    {pending ? (
                      <span className="text-[10px] font-extrabold">Lưu...</span>
                    ) : crop ? (
                      <>
                        <span className={`text-2xl ${ready ? 'anim-sway' : ''}`}>
                          {ready ? CROP_EMOJI[crop.id] ?? '🌿' : '🌱'}
                        </span>
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded-full tabular-nums ${
                            ready
                              ? 'bg-[var(--accent-mint)] text-white shadow-sm'
                              : 'bg-white/90 dark:bg-black/40 text-[var(--text-primary)]'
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
                        <Sprout className="w-5 h-5 text-[#8d6b4e] opacity-75" />
                        <span className="text-[9px] font-extrabold text-[#7d5f45]">Gieo hạt</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] font-semibold text-center text-[var(--text-muted)]">
            Chạm ô đất trống để gieo hạt • Chạm cây chín để thu hoạch • Thời gian theo giờ UTC máy chủ.
          </p>
        </section>
      )}

      {/* ANIMALS TAB */}
      {subTab === 'animals' && (
        <div className="space-y-4">
          <section className="card-cozy p-4 space-y-3">
            <h2 className="font-display text-base font-extrabold tabular-nums">
              Đàn vật nuôi ({animals.length}/{farm?.barn_capacity ?? 4})
            </h2>
            {animals.length === 0 ? (
              <EmptyState
                emoji="🐔"
                title="Chuồng đang trống"
                description="Chọn loài vật nuôi bên dưới để bắt đầu thu hoạch trứng, sữa, len nhé!"
              />
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {animals.map((a) => {
                  const meta = ANIMAL_META[a.species];
                  const rem = a.product_ready_at ? getRemainingSeconds(a.product_ready_at) : -1;
                  const ready = a.product_ready_at && rem === 0;
                  const pending = Boolean(pendingKeys[`animal:${a.id}`]);
                  return (
                    <div
                      key={a.id}
                      className={`p-3 rounded-2xl border-2 flex flex-col items-center gap-1.5 text-center ${
                        ready
                          ? 'bg-[var(--bg-surface-mint)] border-[var(--accent-mint)]'
                          : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]'
                      }`}
                    >
                      <span className={`text-3xl ${ready ? 'anim-breathe' : ''}`}>{meta.emoji}</span>
                      <p className="text-xs font-extrabold">{a.name}</p>
                      <p className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                        {ready
                          ? `${meta.productLabel} đã sẵn sàng!`
                          : a.product_ready_at
                            ? formatCountdown(rem)
                            : 'Đang đói — cần cho ăn'}
                      </p>
                      <button
                        type="button"
                        disabled={pending || (Boolean(a.product_ready_at) && !ready)}
                        onClick={() => void interactAnimal(a.id, ready ? 'collect' : 'feed')}
                        className={`w-full py-1.5 rounded-xl text-[11px] font-extrabold ${
                          ready
                            ? 'btn-mint'
                            : !a.product_ready_at
                              ? 'btn-soft'
                              : 'bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-muted)]'
                        }`}
                      >
                        {ready
                          ? `Thu ${meta.productLabel}`
                          : !a.product_ready_at
                            ? `Cho ăn (${ANIMAL_ECONOMY[a.species].feedItemId === 'feed_poultry' ? 'Cám Gà' : 'Cám Bò'})`
                            : 'Đang tạo...'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card-cozy p-4 space-y-3">
            <h2 className="font-display text-sm font-extrabold">Mua thêm vật nuôi</h2>
            <input
              type="text"
              maxLength={24}
              value={animalName}
              onChange={(e) => setAnimalName(e.target.value)}
              placeholder="Đặt tên cho vật nuôi..."
              className="tg-input w-full px-3.5 py-2 text-xs font-bold"
            />
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(ANIMAL_META) as AnimalSpecies[]).map((sp) => {
                const m = ANIMAL_META[sp];
                const econ = ANIMAL_ECONOMY[sp];
                return (
                  <button
                    type="button"
                    key={sp}
                    disabled={animals.length >= (farm?.barn_capacity ?? 4) || Boolean(pendingKeys[`buy_animal:${sp}`])}
                    onClick={() => void buyAnimal(sp, animalName.trim() || m.label)}
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border-2 border-[var(--border-soft)] text-center space-y-0.5 active:scale-95 transition-transform disabled:opacity-50"
                  >
                    <span className="text-2xl">{m.emoji}</span>
                    <p className="text-[11px] font-extrabold">{m.label}</p>
                    <p className="text-[10px] font-black text-[var(--accent-amber)] tabular-nums">{m.cost} xu</p>
                    <p className="text-[9px] font-bold text-[var(--text-muted)] tabular-nums">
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
          <SegmentedTabs
            ariaLabel="Mua hoặc bán"
            value={shopFilter}
            onChange={setShopFilter}
            accent={shopFilter === 'sell' ? 'mint' : 'pink'}
            items={[
              { key: 'buy', label: 'Mua vật phẩm' },
              { key: 'sell', label: `Bán nông sản (${sellableEntries.length})` },
            ]}
          />

          <div className="space-y-2">
            {shopFilter === 'buy'
              ? buyableItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-soft)] grid place-items-center text-xl shrink-0">
                        {ITEM_EMOJI[it.id] ?? '📦'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {it.name_vi}{' '}
                          <span className="text-[var(--text-muted)] font-bold tabular-nums">
                            (Kho: {inventories[it.id] ?? 0})
                          </span>
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)] truncate">{it.description_vi}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void buyItem(it.id, 1)}
                      disabled={Boolean(pendingKeys[`buy:${it.id}`])}
                      className="btn-primary px-3 py-1.5 text-xs shrink-0 tabular-nums"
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
                        <span className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-soft)] grid place-items-center text-xl shrink-0">
                          {ITEM_EMOJI[it.id] ?? '📦'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">
                            {it.name_vi} <span className="text-[var(--accent-pink)] tabular-nums">x{qty}</span>
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            Giá thu mua: {it.sell_price} xu/cái
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(pendingKeys[`sell:${it.id}`])}
                        onClick={() => void sellItem(it.id, 1)}
                        className="btn-soft px-3 py-1.5 text-xs shrink-0 text-[var(--accent-mint)] disabled:opacity-50 tabular-nums"
                      >
                        Bán 1 (+{it.sell_price})
                      </button>
                    </div>
                  );
                })}
            {shopFilter === 'sell' && sellableEntries.length === 0 && (
              <EmptyState
                emoji="🧺"
                title="Kho chưa có nông sản để bán"
                description="Hãy thu hoạch cây trồng hoặc sản phẩm chuồng trại trước nhé!"
              />
            )}
          </div>
        </section>
      )}

      {/* ORDERS TAB */}
      {subTab === 'orders' && (
        <section className="space-y-3">
          {orders.map((order) => {
            const canFulfill = order.requirements.every((r) => (inventories[r.item_id] ?? 0) >= r.qty);
            return (
              <div
                key={order.id}
                className={`card-cozy p-4 space-y-2.5 ${
                  canFulfill ? 'border-[var(--accent-mint)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-sm font-extrabold">🛍️ {order.customer_name}</p>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-butter)] border border-[#ebd09c] dark:border-[#6e552c] text-[10.5px] font-black text-[var(--accent-amber)] tabular-nums shrink-0">
                    +{order.reward_coins} xu • +{order.reward_hearts} tim • +{order.reward_xp} XP
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {order.requirements.map((r) => {
                    const have = inventories[r.item_id] ?? 0;
                    const enough = have >= r.qty;
                    return (
                      <span
                        key={r.item_id}
                        className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border tabular-nums ${
                          enough
                            ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-emerald-800'
                            : 'bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] border-[var(--border-soft)]'
                        }`}
                      >
                        {ITEM_EMOJI[r.item_id] ?? '📦'} {itemsById[r.item_id]?.name_vi ?? r.item_id} ({have}/{r.qty})
                      </span>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={!canFulfill || Boolean(pendingKeys[`order:${order.id}`])}
                  onClick={() => void fulfillOrder(order.id)}
                  className={`w-full py-2.5 text-xs ${canFulfill ? 'btn-mint' : 'btn-soft'}`}
                >
                  {canFulfill ? 'Giao đơn hàng ngay 🚚' : 'Chưa đủ nguyên liệu'}
                </button>
              </div>
            );
          })}
          {orders.length === 0 && (
            <EmptyState emoji="🚚" title="Chưa có đơn hàng nào" description="Xe tải đang chuẩn bị đơn hàng mới!" />
          )}
        </section>
      )}

      {/* CRAFTING TAB */}
      {subTab === 'craft' && (
        <section className="space-y-3">
          {recipes.map((rec) => {
            const enough = rec.ingredients.every((i) => (inventories[i.item_id] ?? 0) >= i.qty);
            return (
              <div key={rec.id} className="card-cozy p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-11 h-11 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] grid place-items-center text-2xl shrink-0">
                      {ITEM_EMOJI[rec.output_item_id] ?? '🍰'}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-extrabold truncate">{rec.name_vi}</p>
                      <p className="text-[10.5px] font-bold text-[var(--text-muted)] tabular-nums">
                        Phí bếp: {rec.coin_cost} xu • +{rec.xp_reward} XP
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!enough || Boolean(pendingKeys[`craft:${rec.id}`])}
                    onClick={() => void craftRecipe(rec.id)}
                    className="btn-primary px-3.5 py-2 text-xs shrink-0"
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
                        className={`px-2 py-1 rounded-xl text-[11px] font-extrabold border tabular-nums ${
                          have >= ing.qty
                            ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-emerald-800'
                            : 'bg-[var(--bg-surface-soft)] text-[var(--text-muted)] border-[var(--border-soft)]'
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
        <ModalSheet
          title={`Ô đất #${selectedPlot.plot_index + 1}`}
          onClose={() => setSelectedPlotId(null)}
        >
          {selectedPlot.crop_id ? (
            <div className="space-y-3">
              <div className="text-center py-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]">
                <span className="text-4xl inline-block anim-sway">
                  {CROP_EMOJI[selectedPlot.crop_id] ?? '🌱'}
                </span>
                <p className="font-display text-base font-extrabold mt-1">
                  {cropsById[selectedPlot.crop_id]?.name_vi ?? selectedPlot.crop_id}
                </p>
                <p className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                  Còn lại: {formatCountdown(getRemainingSeconds(selectedPlot.ready_at))}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(selectedPlot.watered_at) || Boolean(pendingKeys[`plot:${selectedPlot.id}`])}
                  onClick={async () => {
                    await tendPlot(selectedPlot.id, 'water');
                    setSelectedPlotId(null);
                  }}
                  className="btn-soft py-2.5 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <Droplets className="w-4 h-4 text-[var(--accent-sky)]" />
                  {selectedPlot.watered_at ? 'Đã tưới' : 'Tưới nước'}
                </button>
                <button
                  type="button"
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
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[var(--text-secondary)]">Chọn hạt giống để gieo:</p>
              {crops.map((c) => {
                const qty = inventories[c.seed_item_id] ?? 0;
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-2xl shrink-0">{CROP_EMOJI[c.id] ?? '🌱'}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">
                          {c.name_vi} <span className="text-[var(--accent-pink)] tabular-nums">x{qty}</span>
                        </p>
                        <p className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                          {formatCountdown(c.growth_seconds)} • +{c.xp_reward} XP
                        </p>
                      </div>
                    </div>
                    {qty > 0 ? (
                      <button
                        type="button"
                        disabled={Boolean(pendingKeys[`plot:${selectedPlot.id}`])}
                        onClick={async () => {
                          await plantCrop(selectedPlot.id, c.id);
                          setSelectedPlotId(null);
                        }}
                        className="btn-mint px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                      >
                        Gieo
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(pendingKeys[`buy:${c.seed_item_id}`])}
                        onClick={() => void buyItem(c.seed_item_id, 1)}
                        className="btn-soft px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
                      >
                        Mua hạt
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </ModalSheet>
      )}
    </div>
  );
};
