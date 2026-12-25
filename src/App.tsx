import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useGameStore } from '@/stores/useGameStore';
import { SetupGuideScreen } from '@/components/auth/SetupGuideScreen';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { CoupleLinkScreen } from '@/components/auth/CoupleLinkScreen';
import {
  BottomNav,
  LoadingSkeleton,
  PwaUpdateBanner,
  ToastStack,
  TopHeader,
} from '@/components/common/AppChrome';
import { NotificationsModal, SettingsModal } from '@/components/common/SettingsModal';
import { getSupabase } from '@/lib/supabase';
import { parseNotificationUrl } from '@/lib/notifications';

const GameWorldScreen = lazy(() =>
  import('@/game/ui/GameWorldScreen').then((m) => ({ default: m.GameWorldScreen }))
);
const HomeDashboard = lazy(() =>
  import('@/components/screens/HomeDashboard').then((m) => ({ default: m.HomeDashboard }))
);
const PetsScreen = lazy(() =>
  import('@/components/screens/PetsScreen').then((m) => ({ default: m.PetsScreen }))
);
const FarmScreen = lazy(() =>
  import('@/components/screens/FarmScreen').then((m) => ({ default: m.FarmScreen }))
);
const CoupleScreen = lazy(() =>
  import('@/components/screens/CoupleScreen').then((m) => ({ default: m.CoupleScreen }))
);
const HouseScreen = lazy(() =>
  import('@/components/screens/HouseScreen').then((m) => ({ default: m.HouseScreen }))
);

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh p-6 flex items-center justify-center bg-[var(--bg-page)]">
          <div className="max-w-sm card-cozy p-6 text-center space-y-3">
            <div className="text-4xl">🌧️</div>
            <h1 className="text-lg font-extrabold">Ôi, khu vườn gặp chút trục trặc</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Dữ liệu của bạn vẫn an toàn trên máy chủ. Hãy tải lại ứng dụng nhé.
            </p>
            <button onClick={() => window.location.reload()} className="btn-primary px-5 py-2.5 text-sm">
              Tải lại
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const configured = useGameStore((s) => s.configured);
  const initialized = useGameStore((s) => s.initialized);
  const session = useGameStore((s) => s.session);
  const couple = useGameStore((s) => s.couple);
  const members = useGameStore((s) => s.members);
  const activeTab = useGameStore((s) => s.activeTab);
  const passwordRecovery = useGameStore((s) => s.passwordRecovery);
  const authLoading = useGameStore((s) => s.authLoading);
  const updatePassword = useGameStore((s) => s.updatePassword);
  const dismissPasswordRecovery = useGameStore((s) => s.dismissPasswordRecovery);
  const initialize = useGameStore((s) => s.initialize);
  const setOnline = useGameStore((s) => s.setOnline);
  const refreshBootstrap = useGameStore((s) => s.refreshBootstrap);

  const hasPendingConfirm = members.some((m) => m.status === 'pending_confirm');

  const [showNotifs, setShowNotifs] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [worldMounted, setWorldMounted] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  // Keep Phaser canvas mounted once visited so switching tabs is instant & never loses WebGL context
  useEffect(() => {
    if (couple && !hasPendingConfirm && activeTab === 'world' && !worldMounted) {
      setWorldMounted(true);
    }
  }, [activeTab, couple, hasPendingConfirm, worldMounted]);

  useEffect(() => {
    void initialize();

    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const sb = getSupabase();
        if (sb && navigator.onLine) {
          // Silently ensure session & fresh delta when reopening PWA from background
          void sb.auth.getSession();
          const state = useGameStore.getState();
          const cid = state.couple?.id;
          if (cid) {
            const chState = state._channel?.state;
            if (!state._channel || (chState !== 'joined' && chState !== 'joining')) {
              state.subscribeRealtime(cid);
            }
            void refreshBootstrap(cid, true);
          }
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    // Handle notification navigation messages sent from Service Worker when app is open
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        payload?: { url?: string; notification_id?: string };
      } | null;
      if (!data || data.type !== 'NOTIFICATION_NAVIGATE' || !data.payload) return;
      if (data.payload.notification_id) {
        void useGameStore.getState().markNotificationRead(data.payload.notification_id);
      }
      if (typeof data.payload.url === 'string') {
        const target = parseNotificationUrl(data.payload.url);
        if (target) useGameStore.getState().applyResolvedNotificationTarget(target);
      }
    };
    navigator.serviceWorker?.addEventListener?.('message', handleSwMessage);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
    };
  }, [initialize, setOnline, refreshBootstrap]);

  // Handle notification deep-link query params when app opens from closed state
  useEffect(() => {
    if (!couple || hasPendingConfirm) return;
    const target = parseNotificationUrl(window.location.search);
    if (!target) return;
    useGameStore.getState().applyResolvedNotificationTarget(target);
    const url = new URL(window.location.href);
    for (const key of [
      'notif_route',
      'pet_id',
      'care_action',
      'plot_id',
      'plot_index',
      'pen_id',
      'animal_id',
      'factory_id',
      'job_id',
      'message_id',
    ]) {
      url.searchParams.delete(key);
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [couple, hasPendingConfirm]);

  const handlePasswordRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    if (newPassword.length < 6) {
      setRecoveryError('Mật khẩu mới cần tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setRecoveryError('Hai mật khẩu chưa khớp nhau.');
      return;
    }
    const res = await updatePassword(newPassword);
    if (!res.ok) {
      setRecoveryError(res.error ?? 'Không thể đặt lại mật khẩu.');
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <ErrorBoundary>
      <ToastStack inWorld={activeTab === 'world'} />
      <PwaUpdateBanner />

      {passwordRecovery && session && (
        <div className="tg-modal-backdrop z-[60]">
          <form
            onSubmit={handlePasswordRecoverySubmit}
            className="w-full max-w-sm card-cozy p-5 space-y-4 anim-pop"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold">Đặt lại mật khẩu mới</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Hãy nhập mật khẩu mới cho tài khoản <strong>{session.user.email}</strong>.
              </p>
            </div>
            <div className="space-y-2.5">
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm"
              />
            </div>
            {recoveryError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                {recoveryError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={dismissPasswordRecovery}
                className="btn-soft py-2.5 text-xs"
              >
                Để sau
              </button>
              <button
                type="submit"
                disabled={authLoading}
                className="btn-primary py-2.5 text-xs disabled:opacity-60"
              >
                {authLoading ? 'Đang lưu...' : 'Lưu mật khẩu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {!initialized ? (
        <div className="min-h-dvh bg-[var(--bg-page)] pt-6">
          <LoadingSkeleton />
        </div>
      ) : !configured ? (
        demoMode ? (
          <Suspense fallback={<LoadingSkeleton />}>
            <GameWorldScreen demoOnly onExitDemo={() => setDemoMode(false)} />
          </Suspense>
        ) : (
          <SetupGuideScreen onEnterDemo={() => setDemoMode(true)} />
        )
      ) : !session ? (
        demoMode ? (
          <Suspense fallback={<LoadingSkeleton />}>
            <GameWorldScreen demoOnly onExitDemo={() => setDemoMode(false)} />
          </Suspense>
        ) : (
          <AuthScreen onEnterDemo={() => setDemoMode(true)} />
        )
      ) : !couple || hasPendingConfirm ? (
        <CoupleLinkScreen />
      ) : (
        <div
          className={
            activeTab === 'world'
              ? 'tg-world-app-shell bg-[var(--bg-page)]'
              : 'tg-app-shell bg-[var(--bg-page)]'
          }
        >
          <TopHeader
            compact={activeTab === 'world'}
            onOpenNotifications={() => setShowNotifs(true)}
            onOpenSettings={() => setShowSettings(true)}
          />

          <main className={activeTab === 'world' ? 'flex-1 min-h-0 relative' : undefined}>
            <Suspense fallback={<LoadingSkeleton />}>
              {(worldMounted || activeTab === 'world') && (
                <div
                  className={activeTab === 'world' ? 'w-full h-full' : 'hidden pointer-events-none'}
                  aria-hidden={activeTab !== 'world'}
                >
                  <GameWorldScreen isActive={activeTab === 'world'} />
                </div>
              )}
              {activeTab === 'home' && <HomeDashboard />}
              {activeTab === 'pet' && <PetsScreen />}
              {activeTab === 'farm' && <FarmScreen />}
              {activeTab === 'couple' && <CoupleScreen />}
              {activeTab === 'house' && <HouseScreen />}
            </Suspense>
          </main>

          <BottomNav docked={activeTab === 'world'} />

          {showNotifs && <NotificationsModal onClose={() => setShowNotifs(false)} />}
          {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
        </div>
      )}
    </ErrorBoundary>
  );
};

export default App;
