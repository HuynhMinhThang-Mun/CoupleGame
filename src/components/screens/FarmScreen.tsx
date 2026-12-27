import React, { useEffect, useMemo, useState } from 'react';
import {
  ChefHat,
  Clock,
  Droplets,
  Factory,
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
import {
  ANIMAL_ECONOMY,
  computeStorageSummary,
  getPlotUnlockCost,
} from '@/game/core/economyConfig';
import {
  buildFactoryRuntimeStates,
  FACTORY_CATALOG,
  type FactoryId,
} from '@/game/core/catalogV3';
import { getBuildableDef, type WorldBuildingItem } from '@/game/core/placementGrid';
import { uiEvents } from '@/game/core/eventBus';
import { AffordButton, EmptyState, ModalSheet } from '@/components/common/StorybookUI';
import {
  UnifiedFarmShopContent,
  type UnifiedShopTab,
} from '@/components/common/UnifiedFarmShop';
import type { AnimalSpecies } from '@/types/game';

type FarmSubTab = 'crops' | 'animals' | 'shop' | 'orders' | 'craft';

// Recipe outputs already covered by the timed Hay Day factories
const FACTORY_OUTPUT_IDS = new Set(
  FACTORY_CATALOG.flatMap((f) => f.recipes.map((r) => r.outputItemId))
);

export const FarmScreen: React.FC = () => {
  const couple = useGameStore((s) => s.couple);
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
  const farmFactories = useGameStore((s) => s.farmFactories);
  const factoryJobs = useGameStore((s) => s.factoryJobs);
  const fishCollection = useGameStore((s) => s.fishCollection);
  const decorations = useGameStore((s) => s.decorations);
  const worldBuildings = useGameStore((s) => s.worldBuildings);
  const pendingKeys = useGameStore((s) => s.pendingKeys);

  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const pushToast = useGameStore((s) => s.pushToast);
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
  const buildFactory = useGameStore((s) => s.buildFactory);
  const startFactoryJob = useGameStore((s) => s.startFactoryJob);
  const collectFactoryJob = useGameStore((s) => s.collectFactoryJob);
  const buyWorldBuilding = useGameStore((s) => s.buyWorldBuilding);
  const placeYardDecor = useGameStore((s) => s.placeYardDecor);
  const buyBathSponge = useGameStore((s) => s.buyBathSponge);
  const buyFishingRod = useGameStore((s) => s.buyFishingRod);

  const [subTab, setSubTab] = useState<FarmSubTab>('crops');
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const selectedPlot = selectedPlotId ? plots.find((p) => p.id === selectedPlotId) ?? null : null;
  const [shopTab, setShopTab] = useState<UnifiedShopTab>('seeds');
  const [selectedDecorSlot, setSelectedDecorSlot] = useState<number>(0);
  const [animalName, setAnimalName] = useState('Bé Ú');

  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const coins = couple?.coins ?? 0;
  const level = couple?.level ?? 1;
  const barnCapacity = farm?.barn_capacity ?? 4;
  const bathUses = couple?.bath_sponge_uses ?? 5;
  const rodUses = couple?.fishing_rod_uses ?? 5;

  const liveFactories = useMemo(
    () => buildFactoryRuntimeStates(farmFactories, factoryJobs),
    [farmFactories, factoryJobs]
  );

  const liveFishCollection = useMemo(
    () =>
      fishCollection.map((f) => ({
        fishId: f.fish_id,
        count: f.catch_count,
        bestCm: Number(f.best_cm),
      })),
    [fishCollection]
  );

  const liveYardDecor = useMemo(
    () =>
      decorations
        .filter((d) => d.room === 'garden')
        .map((d) => ({ slotIndex: d.slot_index, decorId: d.item_id })),
    [decorations]
  );

  const inventoryBuildings: WorldBuildingItem[] = useMemo(
    () =>
      worldBuildings
        .filter((b) => b.status === 'inventory')
        .map((row) => {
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
    [worldBuildings]
  );

  const storageSummary = useMemo(
    () =>
      computeStorageSummary(
        inventories,
        items,
        farm?.silo_level ?? 1,
        farm?.storage_barn_level ?? 1
      ),
    [inventories, items, farm?.silo_level, farm?.storage_barn_level]
  );

  const readyCropCount = plots.filter((p) => p.crop_id && getRemainingSeconds(p.ready_at) === 0).length;
  const readyOrderCount = orders.filter((o) =>
    o.requirements.every((r) => (inventories[r.item_id] ?? 0) >= r.qty)
  ).length;
  const readyCraftCount = liveFactories.reduce(
    (sum, f) => sum + f.jobs.filter((j) => getRemainingSeconds(j.readyAt) === 0).length,
    0
  );

  // Extra non-factory workshop recipes (e.g., Bó Hoa Nắng Hồng)
  const extraWorkshopRecipes = useMemo(
    () => recipes.filter((r) => !FACTORY_OUTPUT_IDS.has(r.output_item_id)),
    [recipes]
  );

  const openFactoryInWorld = (factoryId: FactoryId) => {
    setActiveTab('world');
    window.setTimeout(() => {
      uiEvents.emit('factory:focus', { factoryId });
    }, 180);
  };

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
            { key: 'craft', label: 'Chế biến', icon: ChefHat, badge: readyCraftCount },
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
              onClick={() => {
                setShopTab('seeds');
                setSubTab('shop');
              }}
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
                const canAffordUnlock = coins >= unlockCost;

                if (!plot.is_unlocked) {
                  return (
                    <button
                      type="button"
                      key={plot.id}
                      disabled={pending || !canAffordUnlock}
                      title={
                        canAffordUnlock
                          ? `Mở ô đất với ${unlockCost} xu`
                          : `Thiếu ${unlockCost - coins} xu`
                      }
                      onClick={() => void unlockPlot(plot.plot_index)}
                      className={`aspect-square rounded-2xl border-2 border-dashed border-[#c9a986] dark:border-[#5d4739] bg-[var(--bg-surface-soft)]/70 flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold text-[var(--text-muted)] transition-transform tabular-nums ${
                        canAffordUnlock
                          ? 'active:scale-95 hover:border-[var(--accent-pink)]'
                          : 'opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <Lock className="w-4 h-4 opacity-75" />
                      <span>{unlockCost} xu</span>
                      {!canAffordUnlock && (
                        <span className="text-[8.5px] opacity-80">Thiếu {unlockCost - coins}</span>
                      )}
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
            Chạm ô đất trống để gieo hạt • Chạm cây chín để thu hoạch • Cây lớn tự động cả khi đóng ứng dụng.
          </p>
        </section>
      )}

      {/* ANIMALS TAB */}
      {subTab === 'animals' && (
        <div className="space-y-4">
          <section className="card-cozy p-4 space-y-3">
            <h2 className="font-display text-base font-extrabold tabular-nums">
              Đàn vật nuôi ({animals.length}/{barnCapacity})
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
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(ANIMAL_META) as AnimalSpecies[]).map((sp) => {
                const m = ANIMAL_META[sp];
                const econ = ANIMAL_ECONOMY[sp];
                const barnFull = animals.length >= barnCapacity;
                return (
                  <div
                    key={sp}
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border-2 border-[var(--border-soft)] flex flex-col items-center gap-1 text-center"
                  >
                    <span className="text-2xl">{m.emoji}</span>
                    <p className="text-[11px] font-extrabold">{m.label}</p>
                    <p className="text-[9.5px] font-bold text-[var(--text-muted)] tabular-nums">
                      {formatCountdown(econ.productionSecondsLive)}
                    </p>
                    <AffordButton
                      coins={coins}
                      cost={m.cost}
                      disabled={barnFull || Boolean(pendingKeys[`buy_animal:${sp}`])}
                      onClick={() => void buyAnimal(sp, animalName.trim() || m.label)}
                      className="w-full py-1.5 px-2 text-[10.5px] mt-auto"
                      label={barnFull ? 'Chuồng đầy' : `${m.cost} xu`}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* UNIFIED 8-TAB SHOP (same UI as in-world Shop modal) */}
      {subTab === 'shop' && (
        <section className="card-parchment p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
                Cửa Hàng &amp; Mở Rộng
              </h2>
              <p className="text-[10.5px] font-bold text-[var(--text-secondary)] tabular-nums">
                🌾 Kho nông sản: {storageSummary.siloUsed}/{storageSummary.siloCapacity} • 🧺 Kho thành phẩm: {storageSummary.barnUsed}/{storageSummary.barnCapacity}
              </p>
            </div>
          </div>

          <UnifiedFarmShopContent
            shopTab={shopTab}
            onTabChange={setShopTab}
            coins={coins}
            level={level}
            barnCapacity={barnCapacity}
            animalsCount={animals.length}
            items={items}
            inventories={inventories}
            factories={liveFactories}
            inventoryBuildings={inventoryBuildings}
            fishCollection={liveFishCollection}
            yardDecor={liveYardDecor}
            selectedDecorSlot={selectedDecorSlot}
            onSelectDecorSlot={setSelectedDecorSlot}
            newAnimalName={animalName}
            onNewAnimalNameChange={setAnimalName}
            bathUses={bathUses}
            rodUses={rodUses}
            pendingKeys={pendingKeys}
            onBuyItem={(id, qty = 1) => void buyItem(id, qty)}
            onSellItem={(id, qty = 1) => void sellItem(id, qty)}
            onBuyAnimal={(sp, name) => void buyAnimal(sp, name.trim() || ANIMAL_META[sp].label)}
            onBuyBuildable={(key) => void buyWorldBuilding(key)}
            onStartPlaceBuilding={(buildingId) => {
              setActiveTab('world');
              window.setTimeout(() => {
                uiEvents.emit('world:startPlacement', { buildingId });
              }, 180);
            }}
            onPlaceYardDecor={(decorId) => void placeYardDecor(decorId, selectedDecorSlot)}
            onOpenFactory={(factoryId) => openFactoryInWorld(factoryId)}
            onBuyBathSponge={() => void buyBathSponge()}
            onBuyFishingRod={() => void buyFishingRod()}
            onGoFishing={() => {
              if (rodUses <= 0) {
                pushToast('error', 'Cần câu đã hết lượt! Hãy mua thêm cần câu nhé.');
                return;
              }
              setActiveTab('world');
              window.setTimeout(() => {
                uiEvents.emit('fishing:start', {});
              }, 220);
            }}
          />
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
                className={`card-cozy p-4 space-y-2.5 ${canFulfill ? 'border-[var(--accent-mint)]' : ''}`}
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

      {/* CRAFTING / FACTORIES TAB */}
      {subTab === 'craft' && (
        <section className="space-y-3">
          {FACTORY_CATALOG.map((factory) => {
            const st = liveFactories.find((x) => x.id === factory.id);
            const built = Boolean(st?.isBuilt);
            const queueJobs = st?.jobs ?? [];
            const slotCount = st?.slotCount ?? 2;
            const queueFull = queueJobs.length >= slotCount;

            return (
              <div key={factory.id} className="card-cozy p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5 pb-2 border-b border-[var(--border-soft)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={`./game-assets/sprites/${factory.texture}.png`}
                      alt={factory.nameVi}
                      className="w-11 h-11 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-sm font-extrabold">{factory.nameVi}</h3>
                        {built ? (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border border-[#b7e2c1] dark:border-emerald-800 text-[10px] font-black tabular-nums">
                            Đã xây • {queueJobs.length}/{slotCount} ô
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-butter)] text-[var(--accent-amber)] border border-[#ebd09c] dark:border-[#6e552c] text-[10px] font-black tabular-nums">
                            Chưa xây ({factory.buildCost} xu)
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-[var(--text-secondary)] leading-snug mt-0.5">
                        {factory.descriptionVi}
                      </p>
                    </div>
                  </div>

                  {built ? (
                    <button
                      type="button"
                      onClick={() => openFactoryInWorld(factory.id)}
                      className="btn-soft px-2.5 py-1.5 text-[10.5px] shrink-0 inline-flex items-center gap-1"
                    >
                      <Factory className="w-3 h-3" />
                      Vườn 2D
                    </button>
                  ) : (
                    <AffordButton
                      coins={coins}
                      cost={factory.buildCost}
                      disabled={Boolean(pendingKeys[`build_factory:${factory.id}`])}
                      onClick={() => void buildFactory(factory.id)}
                      className="px-3 py-1.5 text-[10.5px] shrink-0"
                      label={`Xây ${factory.buildCost} xu`}
                    />
                  )}
                </div>

                {/* Active Queue */}
                {built && queueJobs.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {queueJobs.map((job) => {
                      const rec = factory.recipes.find((r) => r.id === job.recipeId);
                      const rem = getRemainingSeconds(job.readyAt);
                      const ready = rem === 0;
                      return (
                        <button
                          type="button"
                          key={job.id}
                          disabled={!ready || Boolean(pendingKeys[`craft_collect:${job.id}`])}
                          onClick={() => void collectFactoryJob(job.id)}
                          className={`p-2 rounded-xl border-2 text-left transition-all ${
                            ready
                              ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] active:scale-95'
                              : 'bg-[var(--bg-surface-mint)] border-[var(--border-soft)]'
                          }`}
                        >
                          <p className="text-[11px] font-extrabold truncate">
                            {rec?.emoji ?? '✨'} {rec?.nameVi ?? 'Sản phẩm'}
                          </p>
                          <p
                            className={`text-[10px] font-black tabular-nums ${
                              ready ? 'text-[var(--accent-pink)]' : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {ready ? `Chạm nhận x${job.outputQty}!` : formatCountdown(rem)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Factory Recipes */}
                <div className="space-y-2">
                  {factory.recipes.map((rec) => {
                    const hasAll = rec.ingredients.every(
                      (ing) => (inventories[ing.itemId] ?? 0) >= ing.qty
                    );
                    const disabled =
                      !built || !hasAll || queueFull || Boolean(pendingKeys[`craft_start:${factory.id}`]);
                    return (
                      <div
                        key={rec.id}
                        className={`p-2.5 rounded-2xl border space-y-2 ${
                          built
                            ? 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]'
                            : 'bg-[var(--bg-surface-soft)]/55 border-dashed border-[var(--border-soft)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-soft)] grid place-items-center text-lg shrink-0">
                              {rec.emoji}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold truncate">
                                {rec.nameVi}{' '}
                                <span className="text-[var(--accent-pink)] tabular-nums">x{rec.outputQty}</span>
                              </p>
                              <p className="text-[10px] font-bold text-[var(--text-muted)] flex flex-wrap items-center gap-1.5 tabular-nums">
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="w-3 h-3" />
                                  {formatCountdown(rec.durationSec)}
                                </span>
                                <span>• +{rec.xpReward} XP</span>
                                <span>• +{rec.coinBonus} xu</span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => void startFactoryJob(factory.id, rec.id)}
                            className={`px-3 py-1.5 text-[11px] shrink-0 ${
                              !disabled ? 'btn-primary' : 'btn-soft opacity-65'
                            }`}
                          >
                            {!built ? 'Chưa xây' : queueFull ? 'Đầy ô' : hasAll ? 'Chế biến' : 'Thiếu đồ'}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {rec.ingredients.map((ing) => {
                            const have = inventories[ing.itemId] ?? 0;
                            const ok = have >= ing.qty;
                            return (
                              <span
                                key={ing.itemId}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border tabular-nums ${
                                  ok
                                    ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-emerald-800'
                                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-soft)]'
                                }`}
                              >
                                {ITEM_EMOJI[ing.itemId] ?? '📦'} {ing.labelVi} {have}/{ing.qty}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Extra Workshop Recipes not tied to the 4 timed factories (e.g., Bó Hoa Nắng Hồng) */}
          {extraWorkshopRecipes.length > 0 && (
            <div className="card-cozy p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-soft)]">
                <div>
                  <h3 className="font-display text-sm font-extrabold">💐 Bàn Thủ Công</h3>
                  <p className="text-[10.5px] text-[var(--text-secondary)]">
                    Chế tác nhanh không cần xây nhà máy
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] text-[10px] font-black">
                  Làm ngay
                </span>
              </div>
              {extraWorkshopRecipes.map((rec) => {
                const enough = rec.ingredients.every(
                  (i) => (inventories[i.item_id] ?? 0) >= i.qty
                );
                return (
                  <div
                    key={rec.id}
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] grid place-items-center text-lg shrink-0">
                          {ITEM_EMOJI[rec.output_item_id] ?? '💐'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">{rec.name_vi}</p>
                          <p className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                            Phí: {rec.coin_cost} xu • +{rec.xp_reward} XP
                          </p>
                        </div>
                      </div>
                      <AffordButton
                        coins={coins}
                        cost={rec.coin_cost}
                        disabled={!enough || Boolean(pendingKeys[`craft:${rec.id}`])}
                        onClick={() => void craftRecipe(rec.id)}
                        className="px-3 py-1.5 text-[11px] shrink-0"
                        label={enough ? 'Chế biến' : 'Thiếu đồ'}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {rec.ingredients.map((ing) => {
                        const have = inventories[ing.item_id] ?? 0;
                        return (
                          <span
                            key={ing.item_id}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border tabular-nums ${
                              have >= ing.qty
                                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-emerald-800'
                                : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-soft)]'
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
            </div>
          )}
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
                const seedCost = itemsById[c.seed_item_id]?.buy_price ?? 0;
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
                      <AffordButton
                        coins={coins}
                        cost={seedCost}
                        variant="soft"
                        disabled={Boolean(pendingKeys[`buy:${c.seed_item_id}`])}
                        onClick={() => void buyItem(c.seed_item_id, 1)}
                        className="px-3 py-1.5 text-xs shrink-0"
                        label={seedCost > 0 ? `Mua ${seedCost} xu` : 'Mua hạt'}
                      />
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
