import React from 'react';
import {
  Coins,
  Factory,
  Fish,
  Hammer,
  Heart,
  Paintbrush,
  ShoppingBag,
  Sprout,
} from 'lucide-react';
import {
  FACTORY_CATALOG,
  FISH_CATALOG,
  YARD_DECOR_CATALOG,
  YARD_DECOR_SLOTS,
  type FactoryId,
  type FactoryRuntimeState,
  type FishingCollectionEntry,
  type YardPlacedDecor,
} from '@/game/core/catalogV3';
import {
  ANIMAL_ECONOMY,
  BATH_SPONGE_COST,
  BATH_SPONGE_MAX_USES,
  BATH_SPONGE_USES_PER_BUY,
  FISHING_ROD_COST,
  FISHING_ROD_MAX_USES,
  FISHING_ROD_USES_PER_BUY,
} from '@/game/core/economyConfig';
import { BUILDABLE_CATALOG, type WorldBuildingItem } from '@/game/core/placementGrid';
import { ANIMAL_META, ITEM_EMOJI } from '@/components/illustrations/GameArt';
import { AffordButton, EmptyState } from '@/components/common/StorybookUI';
import { formatCountdown } from '@/lib/serverTime';
import type { AnimalSpecies, ItemCatalog } from '@/types/game';

export type UnifiedShopTab =
  | 'seeds'
  | 'sell'
  | 'animals'
  | 'build'
  | 'factories'
  | 'decor'
  | 'fish'
  | 'care';

export interface UnifiedFarmShopProps {
  demoOnly?: boolean;
  shopTab: UnifiedShopTab;
  onTabChange: (tab: UnifiedShopTab) => void;
  coins: number;
  level: number;
  barnCapacity?: number;
  animalsCount: number;
  items: ItemCatalog[];
  inventories: Record<string, number>;
  factories: FactoryRuntimeState[];
  inventoryBuildings: WorldBuildingItem[];
  fishCollection: FishingCollectionEntry[];
  yardDecor: YardPlacedDecor[];
  selectedDecorSlot: number;
  onSelectDecorSlot: (slotIndex: number) => void;
  newAnimalName: string;
  onNewAnimalNameChange: (name: string) => void;
  bathUses: number;
  rodUses: number;
  pendingKeys?: Record<string, string>;
  onBuyItem: (itemId: string, qty?: number) => void;
  onSellItem: (itemId: string, qty?: number) => void;
  onBuyAnimal: (species: AnimalSpecies, name: string) => void;
  onBuyBuildable: (buildingKey: string) => void;
  onStartPlaceBuilding: (buildingId: string) => void;
  onPlaceYardDecor: (decorId: string) => void;
  onOpenFactory: (factoryId: FactoryId) => void;
  onBuyBathSponge: () => void;
  onBuyFishingRod: () => void;
  onGoFishing: () => void;
}

export const UnifiedFarmShopContent: React.FC<UnifiedFarmShopProps> = ({
  demoOnly = false,
  shopTab,
  onTabChange,
  coins,
  level,
  barnCapacity,
  animalsCount,
  items,
  inventories,
  factories,
  inventoryBuildings,
  fishCollection,
  yardDecor,
  selectedDecorSlot,
  onSelectDecorSlot,
  newAnimalName,
  onNewAnimalNameChange,
  bathUses,
  rodUses,
  pendingKeys = {},
  onBuyItem,
  onSellItem,
  onBuyAnimal,
  onBuyBuildable,
  onStartPlaceBuilding,
  onPlaceYardDecor,
  onOpenFactory,
  onBuyBathSponge,
  onBuyFishingRod,
  onGoFishing,
}) => {
  const seedItems = items.filter(
    (i) => (i.category === 'seed' || i.category === 'fertilizer') && i.buy_price > 0
  );
  const sellableItems = items.filter((i) => i.sell_price > 0 && (inventories[i.id] ?? 0) > 0);
  const barnFull = typeof barnCapacity === 'number' && animalsCount >= barnCapacity;

  const tabs: {
    key: UnifiedShopTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'seeds', label: 'Hạt giống', icon: Sprout },
    { key: 'sell', label: sellableItems.length > 0 ? `Bán (${sellableItems.length})` : 'Bán hàng', icon: Coins },
    { key: 'animals', label: 'Vật nuôi', icon: Heart },
    {
      key: 'build',
      label: `Xây dựng${inventoryBuildings.length > 0 ? ` (${inventoryBuildings.length})` : ''}`,
      icon: Hammer,
    },
    { key: 'factories', label: 'Nhà máy', icon: Factory },
    { key: 'decor', label: 'Decor', icon: Paintbrush },
    { key: 'fish', label: 'Sổ cá', icon: Fish },
    { key: 'care', label: 'Dụng cụ', icon: ShoppingBag },
  ];

  return (
    <>
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-0.5 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] shrink-0">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            type="button"
            key={key}
            onClick={() => onTabChange(key)}
            className={`shrink-0 px-1.5 sm:px-2 py-1.5 rounded-xl text-[10px] sm:text-[10.5px] font-extrabold flex items-center gap-1 whitespace-nowrap transition-colors ${
              shopTab === key
                ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="overflow-y-auto pr-1 space-y-2 flex-1 min-h-0">
        {shopTab === 'seeds' &&
          seedItems.map((it) => (
            <div
              key={it.id}
              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl shrink-0">{ITEM_EMOJI[it.id] ?? '🌱'}</span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">
                    {it.name_vi}{' '}
                    <span className="text-[var(--text-muted)] tabular-nums">
                      (Kho: {inventories[it.id] ?? 0})
                    </span>
                  </p>
                  <p className="text-[10px] text-[var(--text-secondary)] truncate">{it.description_vi}</p>
                </div>
              </div>
              <AffordButton
                coins={coins}
                cost={it.buy_price}
                disabled={!demoOnly && Boolean(pendingKeys[`buy:${it.id}`])}
                onClick={() => onBuyItem(it.id, 1)}
                className="px-3 py-1.5 text-xs shrink-0"
                label={`${it.buy_price} xu`}
              />
            </div>
          ))}

        {shopTab === 'sell' &&
          (sellableItems.length === 0 ? (
            <EmptyState
              emoji="🧺"
              title="Kho chưa có nông sản để bán"
              description="Hãy thu hoạch cây trồng hoặc sản phẩm chuồng trại trước nhé!"
            />
          ) : (
            sellableItems.map((it) => {
              const qty = inventories[it.id] ?? 0;
              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl shrink-0">{ITEM_EMOJI[it.id] ?? '📦'}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate">
                        {it.name_vi} <span className="text-[var(--accent-pink)] tabular-nums">x{qty}</span>
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                        Thu mua: {it.sell_price} xu/cái
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!demoOnly && Boolean(pendingKeys[`sell:${it.id}`])}
                    onClick={() => onSellItem(it.id, 1)}
                    className="btn-soft px-3 py-1.5 text-xs shrink-0 text-[var(--accent-mint)] disabled:opacity-50 tabular-nums"
                  >
                    Bán 1 (+{it.sell_price})
                  </button>
                </div>
              );
            })
          ))}

        {shopTab === 'animals' && (
          <div className="space-y-2.5">
            {barnFull && (
              <p className="px-3 py-2 rounded-2xl bg-[var(--bg-surface-butter)] border border-[#ebd09c] text-[11px] font-bold text-[var(--text-secondary)]">
                Chuồng trại đã đầy ({animalsCount}/{barnCapacity}). Hãy nâng cấp chuồng trong mục Nhà để nuôi thêm nhé!
              </p>
            )}
            <input
              type="text"
              maxLength={24}
              value={newAnimalName}
              onChange={(e) => onNewAnimalNameChange(e.target.value)}
              placeholder="Đặt tên cho vật nuôi..."
              className="tg-input w-full px-3 py-2 text-xs font-bold"
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(ANIMAL_META) as AnimalSpecies[]).map((sp) => {
                const m = ANIMAL_META[sp];
                const econ = ANIMAL_ECONOMY[sp];
                return (
                  <div
                    key={sp}
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex flex-col items-center gap-1 text-center"
                  >
                    <span className="text-2xl">{m.emoji}</span>
                    <p className="text-[11px] font-extrabold leading-tight">{m.label}</p>
                    <p className="text-[9.5px] font-bold text-[var(--text-muted)] tabular-nums">
                      {formatCountdown(demoOnly ? econ.productionSecondsDemo : econ.productionSecondsLive)}
                    </p>
                    <AffordButton
                      coins={coins}
                      cost={m.cost}
                      disabled={barnFull || (!demoOnly && Boolean(pendingKeys[`buy_animal:${sp}`]))}
                      onClick={() => onBuyAnimal(sp, newAnimalName)}
                      className="w-full py-1.5 px-2 text-[10.5px] mt-auto"
                      label={barnFull ? 'Chuồng đầy' : `${m.cost} xu`}
                    />
                  </div>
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
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-mint)] border border-[#a9d9b7] dark:border-emerald-800 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={`./game-assets/sprites/${b.texture}.png`}
                        alt={b.nameVi}
                        className="w-10 h-10 object-contain shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{b.nameVi}</p>
                        <p className="text-[10px] text-[var(--accent-mint)]">Chạm để kéo thả vào vườn 2D</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartPlaceBuilding(b.id)}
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
                Mua công trình tự do (Cấp hiện tại: {level})
              </p>
              <div className="grid grid-cols-2 gap-2">
                {BUILDABLE_CATALOG.filter((d) => d.cost > 0).map((def) => {
                  const locked = level < def.unlockLevel;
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
                      <p className="text-[9.5px] text-[var(--text-secondary)] line-clamp-2">
                        {def.descriptionVi}
                      </p>
                      {locked ? (
                        <button
                          type="button"
                          disabled
                          className="w-full btn-soft py-1.5 text-[10px] mt-auto opacity-65"
                        >
                          Cần cấp {def.unlockLevel}
                        </button>
                      ) : (
                        <AffordButton
                          coins={coins}
                          cost={def.cost}
                          disabled={!demoOnly && Boolean(pendingKeys[`buy_wb:${def.buildingKey}`])}
                          onClick={() => onBuyBuildable(def.buildingKey)}
                          className="w-full py-1.5 text-[10.5px] mt-auto"
                          label={`Mua ${def.cost} xu`}
                        />
                      )}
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
                const has = yardDecor.some((d) => d.slotIndex === sl.slotIndex);
                return (
                  <button
                    type="button"
                    key={sl.slotIndex}
                    onClick={() => onSelectDecorSlot(sl.slotIndex)}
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
                const dbItem = items.find((it) => it.id === d.id);
                const owned = inventories[d.id] ?? 0;
                const displayCost = !demoOnly && dbItem && dbItem.buy_price > 0 ? dbItem.buy_price : d.cost;
                const hasOwned = owned > 0 && !demoOnly;
                return (
                  <div
                    key={d.id}
                    className="p-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex flex-col items-center gap-1 text-center"
                  >
                    <img
                      src={`./game-assets/sprites/${d.texture}.png`}
                      alt={d.nameVi}
                      className="w-16 h-14 object-contain"
                    />
                    <p className="text-xs font-extrabold">{d.nameVi}</p>
                    {hasOwned ? (
                      <button
                        type="button"
                        disabled={!demoOnly && Boolean(pendingKeys[`yard_decor:${selectedDecorSlot}`])}
                        onClick={() => onPlaceYardDecor(d.id)}
                        className="w-full btn-mint py-1.5 text-[10.5px] mt-auto"
                      >
                        Đặt miễn phí (x{owned})
                      </button>
                    ) : (
                      <AffordButton
                        coins={coins}
                        cost={displayCost}
                        disabled={!demoOnly && Boolean(pendingKeys[`yard_decor:${selectedDecorSlot}`])}
                        onClick={() => onPlaceYardDecor(d.id)}
                        className="w-full py-1.5 text-[10.5px] mt-auto"
                        label={`${displayCost} xu`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {shopTab === 'factories' &&
          FACTORY_CATALOG.map((f) => {
            const st = factories.find((x) => x.id === f.id);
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
                      {f.nameVi}{' '}
                      {built && (
                        <span className="text-[var(--accent-mint)] tabular-nums">
                          ({st?.jobs.length ?? 0}/{st?.slotCount ?? 2})
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)] truncate">
                      {f.descriptionVi}
                    </p>
                  </div>
                </div>
                {built ? (
                  <button
                    type="button"
                    onClick={() => onOpenFactory(f.id)}
                    className="btn-soft px-3 py-1.5 text-xs shrink-0"
                  >
                    Mở
                  </button>
                ) : (
                  <AffordButton
                    coins={coins}
                    cost={f.buildCost}
                    onClick={() => onOpenFactory(f.id)}
                    className="px-3 py-1.5 text-xs shrink-0"
                    label={`${f.buildCost} xu`}
                  />
                )}
              </div>
            );
          })}

        {shopTab === 'care' && (
          <div className="space-y-2.5">
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-sky)] border border-[#b2dcf2] dark:border-sky-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-black text-[var(--accent-sky)]">
                  🫧 Bông Tắm Bong Bóng (Dùng chung)
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Còn{' '}
                  <strong className={bathUses > 0 ? 'text-[var(--accent-mint)]' : 'text-rose-600'}>
                    {bathUses}/{BATH_SPONGE_MAX_USES}
                  </strong>{' '}
                  lượt tắm thú cưng
                </p>
              </div>
              <AffordButton
                coins={coins}
                cost={BATH_SPONGE_COST}
                onClick={onBuyBathSponge}
                disabled={
                  bathUses + BATH_SPONGE_USES_PER_BUY > BATH_SPONGE_MAX_USES ||
                  (!demoOnly && Boolean(pendingKeys['buy:bath_sponge']))
                }
                className="px-3 py-1.5 text-xs shrink-0"
                label={`+${BATH_SPONGE_USES_PER_BUY} lượt (${BATH_SPONGE_COST} xu)`}
              />
            </div>
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-black">🎣 Cần Câu Gỗ (Dùng chung)</p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Còn{' '}
                  <strong className={rodUses > 0 ? 'text-[var(--accent-mint)]' : 'text-rose-500'}>
                    {rodUses}/{FISHING_ROD_MAX_USES}
                  </strong>{' '}
                  lượt câu
                </p>
              </div>
              <AffordButton
                coins={coins}
                cost={FISHING_ROD_COST}
                onClick={onBuyFishingRod}
                disabled={
                  rodUses + FISHING_ROD_USES_PER_BUY > FISHING_ROD_MAX_USES ||
                  (!demoOnly && Boolean(pendingKeys['buy:fishing_rod']))
                }
                className="px-3 py-1.5 text-xs shrink-0"
                label={`+${FISHING_ROD_USES_PER_BUY} lượt (${FISHING_ROD_COST} xu)`}
              />
            </div>
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] border border-[var(--border-soft)] text-[11px] text-[var(--text-secondary)]">
              🌾 <strong>Thức ăn chăn nuôi</strong> (Cám Gà Vàng, Cám Bò Sữa) không bán trong cửa hàng — hãy trồng nguyên liệu và chế biến tại <strong>Máy Xay Cám</strong>!
            </div>
          </div>
        )}

        {shopTab === 'fish' && (
          <div className="space-y-2">
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-black">🎣 Cần Câu Gỗ (Dùng chung)</p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Còn{' '}
                  <strong className={rodUses > 0 ? 'text-[var(--accent-mint)]' : 'text-rose-500'}>
                    {rodUses}/{FISHING_ROD_MAX_USES}
                  </strong>{' '}
                  lượt câu
                </p>
              </div>
              <AffordButton
                coins={coins}
                cost={FISHING_ROD_COST}
                onClick={onBuyFishingRod}
                disabled={
                  rodUses + FISHING_ROD_USES_PER_BUY > FISHING_ROD_MAX_USES ||
                  (!demoOnly && Boolean(pendingKeys['buy:fishing_rod']))
                }
                className="px-3 py-1.5 text-xs shrink-0"
                label={`+${FISHING_ROD_USES_PER_BUY} lượt (${FISHING_ROD_COST} xu)`}
              />
            </div>
            <button
              type="button"
              onClick={onGoFishing}
              disabled={rodUses <= 0}
              className="w-full btn-soft py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              {rodUses > 0 ? '🎣 Đi ra bến câu cá ngay!' : 'Hết lượt câu — mua cần câu trước nhé'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              {FISH_CATALOG.map((fish) => {
                const entry = fishCollection.find((c) => c.fishId === fish.id);
                return (
                  <div
                    key={fish.id}
                    className={`p-2.5 rounded-2xl border text-center space-y-1 ${
                      entry
                        ? 'bg-[var(--bg-surface)] border-[var(--border-soft)]'
                        : 'bg-[var(--bg-surface-soft)] border-transparent opacity-60'
                    }`}
                  >
                    <img
                      src={`./game-assets/sprites/${fish.spriteKey}.png`}
                      alt={fish.nameVi}
                      className={`w-14 h-10 object-contain mx-auto ${entry ? '' : 'grayscale'}`}
                    />
                    <p className="text-[11px] font-extrabold">{entry ? fish.nameVi : '???'}</p>
                    <p className="text-[9.5px] text-[var(--text-secondary)]">
                      {entry ? `Đã câu: ${entry.count} • ${entry.bestCm} cm` : fish.rarityLabelVi}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
