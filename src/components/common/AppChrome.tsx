import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  CloudOff,
  Coins,
  Heart,
  Home,
  Moon,
  PawPrint,
  RefreshCw,
  Settings,
  Sparkles,
  Sprout,
  Sun,
  Trees,
  Wifi,
  X,
} from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { getRemainingSeconds, xpNeededForLevel } from '@/lib/serverTime';
import type { AppTab } from '@/types/game';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const TopHeader: React.FC<{
  compact?: boolean;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
}> = ({ compact = false, onOpenNotifications, onOpenSettings }) => {
  const couple = useGameStore((s) => s.couple);
  const syncStatus = useGameStore((s) => s.syncStatus);
  const queueLen = useGameStore((s) => s.offlineQueue.length);
  const pendingCount = useGameStore((s) => Object.keys(s.pendingKeys).length);
  const unreadNotifs = useGameStore((s) => {
    const coupleComplete = s.members.filter((m) => m.status === 'active').length >= 2;
    return s.notifications.filter(
      (n) => !n.is_read && !(coupleComplete && n.kind === 'partner_join_requested')
    ).length;
  });
  const themeMode = useGameStore((s) => s.themeMode);
  const setThemeMode = useGameStore((s) => s.setThemeMode);

  const cycleTheme = () => {
    setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  };

  const level = couple?.level ?? 1;
  const xpNeed = xpNeededForLevel(level);
  const xpPct = Math.min(100, Math.round(((couple?.xp ?? 0) / Math.max(1, xpNeed)) * 100));

  return (
    <header
      className={`sticky top-0 z-30 shrink-0 safe-pt safe-px backdrop-blur-md border-b-2 border-[var(--border-soft)] ${
        compact ? 'tg-world-header pb-1.5' : 'pb-2'
      }`}
      style={{
        backgroundColor: 'var(--bg-glass)',
        boxShadow: '0 4px 16px -10px rgba(107, 69, 46, 0.22)',
      }}
    >
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
        {/* Economy & Level Cluster */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] text-xs font-black text-[var(--accent-amber)] shadow-[0_2px_0_rgba(207,174,141,0.45)] tabular-nums"
            title="Xu chung của hai đứa"
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>{couple?.coins ?? 0}</span>
          </div>
          <div
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-blush)] border border-[var(--border-soft)] text-xs font-black text-[var(--accent-pink)] shadow-[0_2px_0_rgba(207,174,141,0.45)] tabular-nums"
            title="Tim yêu thương"
          >
            <Heart className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{couple?.hearts ?? 0}</span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface-mint)] border border-[var(--border-soft)] text-[11px] font-black text-[var(--accent-mint)] shadow-[0_2px_0_rgba(207,174,141,0.45)] hover:brightness-98 active:translate-y-[1px] transition-all tabular-nums"
            title={`Cấp ${level} — ${couple?.xp ?? 0}/${xpNeed} XP`}
          >
            <span className="font-display">Lv.{level}</span>
            <span className="w-10 h-1.5 rounded-full bg-white/75 dark:bg-black/25 overflow-hidden">
              <span
                className="block h-full rounded-full bg-[var(--accent-mint)] transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </span>
          </button>
        </div>

        {/* Status & Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-colors ${
              syncStatus === 'live'
                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-[#346144]'
                : syncStatus === 'offline'
                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[#ebd09c] dark:border-[#6e552c]'
                  : syncStatus === 'error'
                    ? 'bg-[#fff1f2] dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                    : 'bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] border-[var(--border-soft)]'
            }`}
            title={
              syncStatus === 'live'
                ? 'Đồng bộ trực tuyến'
                : syncStatus === 'offline'
                  ? 'Ngoại tuyến — dữ liệu lưu cục bộ'
                  : syncStatus === 'error'
                    ? 'Đồng bộ gặp lỗi — chạm "Đồng bộ ngay" trong Cài đặt để thử lại'
                    : 'Đang đồng bộ'
            }
          >
            {syncStatus === 'offline' ? (
              <CloudOff className="w-3 h-3 shrink-0" />
            ) : syncStatus === 'error' ? (
              <AlertCircle className="w-3 h-3 shrink-0" />
            ) : syncStatus === 'syncing' || pendingCount > 0 ? (
              <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
            ) : (
              <Wifi className="w-3 h-3 shrink-0" />
            )}
            <span>
              {syncStatus === 'error' && queueLen > 0
                ? `${queueLen} lỗi`
                : queueLen > 0
                  ? `${queueLen} chờ`
                  : pendingCount > 0
                    ? 'Đang lưu'
                    : syncStatus === 'live'
                      ? 'Trực tuyến'
                      : syncStatus === 'offline'
                        ? 'Ngoại tuyến'
                        : syncStatus === 'error'
                          ? 'Lỗi đồng bộ'
                          : 'Đang nối'}
            </span>
          </span>

          <button
            type="button"
            onClick={cycleTheme}
            className="w-9 h-9 sm:w-8 sm:h-8 tg-touch-target rounded-full grid place-items-center bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-secondary)] shadow-[0_2px_0_var(--wood-edge)] active:translate-y-[1px] shrink-0"
            aria-label="Đổi giao diện sáng/tối"
            title={themeMode === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4 text-[var(--accent-amber)]" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative w-9 h-9 sm:w-8 sm:h-8 tg-touch-target rounded-full grid place-items-center bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-secondary)] shadow-[0_2px_0_var(--wood-edge)] active:translate-y-[1px] shrink-0"
            aria-label="Thông báo"
            title="Trung tâm thông báo"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--accent-pink)] text-white text-[9.5px] font-black grid place-items-center border border-[var(--bg-surface)] shadow-sm tabular-nums">
                {unreadNotifs > 9 ? '9+' : unreadNotifs}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-9 h-9 sm:w-8 sm:h-8 tg-touch-target rounded-full grid place-items-center bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-secondary)] shadow-[0_2px_0_var(--wood-edge)] active:translate-y-[1px] shrink-0"
            aria-label="Cài đặt & Tài khoản"
            title="Cài đặt & Tài khoản"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};

const TABS: { key: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'world', label: 'Vườn 2D', icon: Trees },
  { key: 'home', label: 'Tổng quan', icon: Sparkles },
  { key: 'pet', label: 'Thú cưng', icon: PawPrint },
  { key: 'farm', label: 'Nông trại', icon: Sprout },
  { key: 'couple', label: 'Đôi ta', icon: Heart },
  { key: 'house', label: 'Nhà', icon: Home },
];

export const BottomNav: React.FC<{ docked?: boolean }> = ({ docked = false }) => {
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const unreadMsg = useGameStore(
    (s) => s.messages.filter((m) => !m.is_read && m.sender_id !== s.user?.id).length
  );
  const claimableMissions = useGameStore(
    (s) => s.missions.filter((m) => !m.claimed && m.progress >= m.target).length
  );
  const readyFarmCount = useGameStore(
    (s) =>
      s.farmPlots.filter((p) => p.crop_id && getRemainingSeconds(p.ready_at) === 0).length +
      s.farmAnimals.filter((a) => a.product_ready_at && getRemainingSeconds(a.product_ready_at) === 0).length
  );

  return (
    <nav
      className={`${
        docked ? 'relative shrink-0' : 'fixed bottom-0 inset-x-0'
      } z-30 safe-pb safe-px border-t-2 border-[var(--border-soft)] backdrop-blur-md`}
      style={{
        backgroundColor: 'var(--bg-glass)',
        boxShadow: '0 -4px 18px -12px rgba(107, 69, 46, 0.24)',
      }}
      aria-label="Điều hướng chính"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-6 gap-1 pt-1.5">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          const badge =
            key === 'couple'
              ? unreadMsg
              : key === 'home'
                ? claimableMissions
                : key === 'farm'
                  ? readyFarmCount
                  : 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`tg-world-nav-item relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-2xl transition-all min-w-0 min-h-[46px] ${
                active
                  ? 'text-[var(--accent-pink)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <span
                className={`tg-world-nav-icon-wrap relative px-2.5 py-1 rounded-2xl transition-all ${
                  active
                    ? 'bg-[var(--accent-pink-soft)] border border-[var(--accent-pink)]/35 shadow-[0_2px_0_rgba(217,79,117,0.22)] -translate-y-0.5'
                    : ''
                }`}
              >
                <Icon className="w-4 h-4 sm:w-[19px] sm:h-[19px]" />
                {badge > 0 && (
                  <span
                    className={`absolute -top-0.5 right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full text-white text-[8.5px] font-black grid place-items-center border border-[var(--bg-surface)] tabular-nums ${
                      key === 'farm' ? 'bg-[var(--accent-mint)]' : 'bg-[var(--accent-pink)]'
                    }`}
                  >
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] leading-tight truncate max-w-full ${
                  active ? 'font-black' : 'font-bold'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const ToastStack: React.FC<{ inWorld?: boolean }> = ({ inWorld = false }) => {
  const toasts = useGameStore((s) => s.toasts);
  const dismiss = useGameStore((s) => s.dismissToast);
  if (toasts.length === 0) return null;

  const visibleToasts = inWorld ? toasts.slice(-2) : toasts;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed ${
        inWorld ? 'tg-toast-world-offset' : 'tg-toast-offset'
      } z-50 flex flex-col items-center gap-1.5 pointer-events-none`}
    >
      {visibleToasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto anim-pop ${
            inWorld ? 'max-w-xs px-3 py-1.5 rounded-full text-[11px]' : 'max-w-sm px-3.5 py-2.5 rounded-2xl text-xs'
          } w-fit max-w-[min(22rem,calc(100vw-1.5rem))] flex items-center gap-2 border-2 font-extrabold shadow-[var(--shadow-float)] backdrop-blur-md ${
            t.kind === 'error'
              ? 'bg-[#fff1f2]/95 dark:bg-rose-950/95 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
              : t.kind === 'success'
                ? 'bg-[#edf9f0]/95 dark:bg-emerald-950/95 text-[#27603c] dark:text-emerald-200 border-[#a9d9b7] dark:border-emerald-700'
                : 'bg-[var(--bg-glass)] text-[var(--text-primary)] border-[var(--border-soft)]'
          }`}
        >
          <span
            className={`w-6 h-6 rounded-full grid place-items-center shrink-0 ${
              t.kind === 'error'
                ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300'
                : t.kind === 'success'
                  ? 'bg-[#d4f0dc] dark:bg-emerald-900/60 text-[var(--accent-mint)]'
                  : 'bg-[var(--bg-surface-soft)] text-[var(--accent-amber)]'
            }`}
          >
            {t.kind === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="w-6 h-6 rounded-full grid place-items-center opacity-60 hover:opacity-100 hover:bg-black/5"
            aria-label="Đóng"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const LoadingSkeleton: React.FC = () => (
  <div className="max-w-lg mx-auto p-4 space-y-4">
    <div className="h-32 skeleton rounded-3xl" />
    <div className="grid grid-cols-3 gap-2.5">
      <div className="h-24 skeleton rounded-2xl" />
      <div className="h-24 skeleton rounded-2xl" />
      <div className="h-24 skeleton rounded-2xl" />
    </div>
    <div className="h-44 skeleton rounded-3xl" />
  </div>
);

export const PwaUpdateBanner: React.FC = () => {
  const [show, setShow] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Gracefully ignore in unsupported / test environments
    },
  });

  useEffect(() => {
    setShow(needRefresh);
  }, [needRefresh]);

  if (!show) return null;

  return (
    <div className="fixed tg-pwa-banner-offset z-50 max-w-md mx-auto card-cozy p-3 flex items-center justify-between gap-3 border-[var(--accent-pink)] anim-pop">
      <div className="text-xs">
        <p className="font-display text-sm font-extrabold text-[var(--text-primary)]">
          Có phiên bản mới ✨
        </p>
        <p className="text-[var(--text-secondary)]">Cập nhật để nhận tính năng mới (không mất dữ liệu).</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setNeedRefresh(false);
            setShow(false);
          }}
          className="btn-soft px-2.5 py-1.5 text-xs"
        >
          Sau
        </button>
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="btn-primary px-3 py-1.5 text-xs"
        >
          Cập nhật
        </button>
      </div>
    </div>
  );
};
