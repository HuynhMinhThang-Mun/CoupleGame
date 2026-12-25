import React, { useEffect, useState } from 'react';
import {
  Bell,
  CloudOff,
  Coins,
  Heart,
  Home,
  Moon,
  PawPrint,
  RefreshCw,
  Settings,
  Sprout,
  Sun,
  Wifi,
  Sparkles,
  Trees,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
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
  const unreadNotifs = useGameStore((s) => s.notifications.filter((n) => !n.is_read).length);
  const themeMode = useGameStore((s) => s.themeMode);
  const setThemeMode = useGameStore((s) => s.setThemeMode);

  const cycleTheme = () => {
    setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  };

  return (
    <header
      className={`sticky top-0 z-30 shrink-0 safe-pt safe-px backdrop-blur-md border-b border-[var(--border-soft)] ${
        compact ? 'tg-world-header pb-1.5' : 'pb-2.5'
      }`}
      style={{ backgroundColor: 'var(--bg-glass)' }}
    >
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
        {/* Economy & Level */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-butter)] border border-[var(--border-soft)] text-xs font-extrabold text-[var(--accent-amber)]">
            <Coins className="w-3.5 h-3.5" />
            <span>{couple?.coins ?? 0}</span>
          </div>
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-xs font-extrabold text-[var(--accent-pink)]">
            <Heart className="w-3.5 h-3.5 fill-current" />
            <span>{couple?.hearts ?? 0}</span>
          </div>
          <button
            onClick={onOpenSettings}
            className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--bg-surface-mint)] text-xs font-bold text-[var(--accent-mint)]"
            title="Cấp độ cặp đôi"
          >
            Lv.{couple?.level ?? 1}
          </button>
        </div>

        {/* Status & Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold border ${
              syncStatus === 'live'
                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-transparent'
                : syncStatus === 'offline'
                  ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-transparent'
                  : 'bg-[var(--bg-surface-soft)] text-[var(--text-secondary)] border-[var(--border-soft)]'
            }`}
            title={
              syncStatus === 'live'
                ? 'Đồng bộ trực tuyến'
                : syncStatus === 'offline'
                  ? 'Ngoại tuyến — dữ liệu lưu cục bộ'
                  : 'Đang đồng bộ'
            }
          >
            {syncStatus === 'offline' ? (
              <CloudOff className="w-3 h-3" />
            ) : syncStatus === 'syncing' || pendingCount > 0 ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <Wifi className="w-3 h-3" />
            )}
            <span>
              {queueLen > 0
                ? `${queueLen} chờ`
                : pendingCount > 0
                  ? 'Đang lưu'
                  : syncStatus === 'live'
                    ? 'Live'
                    : syncStatus === 'offline'
                      ? 'Offline'
                      : 'Sync'}
            </span>
          </span>

          <button
            onClick={cycleTheme}
            className="w-9 h-9 sm:w-8 sm:h-8 tg-touch-target rounded-full grid place-items-center bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-secondary)] shrink-0"
            aria-label="Đổi giao diện sáng/tối"
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenNotifications}
            className="relative w-9 h-9 sm:w-8 sm:h-8 tg-touch-target rounded-full grid place-items-center bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-secondary)] shrink-0"
            aria-label="Thông báo"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent-pink)] text-white text-[10px] font-bold grid place-items-center">
                {unreadNotifs > 9 ? '9+' : unreadNotifs}
              </span>
            )}
          </button>

          <button
            onClick={onOpenSettings}
            className="w-9 h-9 sm:w-8 sm:h-8 tg-touch-target rounded-full grid place-items-center bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-secondary)] shrink-0"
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

  return (
    <nav
      className={`${
        docked ? 'relative shrink-0' : 'fixed bottom-0 inset-x-0'
      } z-30 safe-pb safe-px border-t border-[var(--border-soft)] backdrop-blur-md`}
      style={{ backgroundColor: 'var(--bg-glass)' }}
      aria-label="Điều hướng chính"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-6 gap-0.5 pt-1">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`tg-world-nav-item relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-2xl transition-colors min-w-0 min-h-[44px] ${
                active ? 'text-[var(--accent-pink)]' : 'text-[var(--text-muted)]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <span
                className={`tg-world-nav-icon-wrap relative p-1.5 rounded-2xl transition-all ${
                  active ? 'bg-[var(--accent-pink-soft)] scale-105' : ''
                }`}
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                {key === 'couple' && unreadMsg > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[var(--accent-pink)]" />
                )}
              </span>
              <span className={`text-[10px] leading-none truncate max-w-full ${active ? 'font-extrabold' : 'font-semibold'}`}>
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

  return (
    <div
      className={`fixed ${
        inWorld ? 'tg-toast-world-offset' : 'tg-toast-offset'
      } z-50 flex flex-col items-center gap-2 pointer-events-none`}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto anim-pop max-w-sm w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border shadow-lg text-xs font-bold ${
            t.kind === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
              : t.kind === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-soft)]'
          }`}
        >
          {t.kind === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--accent-mint)]" />
          )}
          <span className="flex-1">{t.text}</span>
          <button onClick={() => dismiss(t.id)} className="opacity-60 hover:opacity-100" aria-label="Đóng">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const LoadingSkeleton: React.FC = () => (
  <div className="max-w-lg mx-auto p-4 space-y-4">
    <div className="h-28 skeleton rounded-3xl" />
    <div className="grid grid-cols-2 gap-3">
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
        <p className="font-extrabold text-[var(--text-primary)]">Có phiên bản mới ✨</p>
        <p className="text-[var(--text-secondary)]">Cập nhật để nhận tính năng mới (không mất dữ liệu).</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => {
            setNeedRefresh(false);
            setShow(false);
          }}
          className="btn-soft px-2.5 py-1.5 text-xs"
        >
          Sau
        </button>
        <button onClick={() => void updateServiceWorker(true)} className="btn-primary px-3 py-1.5 text-xs">
          Cập nhật
        </button>
      </div>
    </div>
  );
};
