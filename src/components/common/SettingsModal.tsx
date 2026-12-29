import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  LogOut,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import {
  getPushDiagnostics,
  sendTestPushToSelf,
  subscribeWebPush,
  unsubscribeWebPush,
  type PushDiagnostics,
} from '@/lib/push';
import {
  formatRelativeTimeVi,
  getNotificationPresentation,
  resolveNotificationTarget,
} from '@/lib/notifications';
import { COUPLE_AVATARS } from '@/components/illustrations/GameArt';
import { EmptyState, ModalSheet } from '@/components/common/StorybookUI';
import { detectPlatform } from '@/platform/adapter';
import { parseServerUtcMs } from '@/lib/serverTime';

export const NotificationsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const notifications = useGameStore((s) => s.notifications);
  const members = useGameStore((s) => s.members);
  const navigateFromNotification = useGameStore((s) => s.navigateFromNotification);
  const markAllRead = useGameStore((s) => s.markAllNotificationsRead);

  const coupleComplete = useMemo(
    () => members.filter((m) => m.status === 'active').length >= 2,
    [members]
  );

  const sorted = useMemo(
    () =>
      notifications
        .filter((n) => !(coupleComplete && n.kind === 'partner_join_requested'))
        .sort((a, b) => parseServerUtcMs(b.created_at) - parseServerUtcMs(a.created_at)),
    [notifications, coupleComplete]
  );
  const unreadCount = useMemo(
    () => sorted.filter((n) => !n.is_read).length,
    [sorted]
  );

  const handleOpenNotif = (n: (typeof sorted)[number]) => {
    navigateFromNotification(n);
    onClose();
  };

  return (
    <ModalSheet
      title={
        <span className="inline-flex items-center gap-2">
          <span>Thông báo</span>
          {unreadCount > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--accent-pink)] text-white text-[10px] font-black grid place-items-center tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </span>
      }
      onClose={onClose}
      headerRight={
        unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="px-2.5 py-1.5 rounded-full text-[10px] font-extrabold bg-[var(--bg-surface-blush)] hover:bg-[var(--accent-pink-soft)] text-[var(--accent-pink)] border border-[var(--border-soft)] inline-flex items-center gap-1"
            title="Đánh dấu tất cả đã đọc"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Đọc hết
          </button>
        ) : undefined
      }
      footer={
        <p className="text-[10px] text-center text-[var(--text-muted)] font-semibold">
          Tự động đồng bộ giữa hai máy khi mở ứng dụng và gửi thông báo khi có tin mới.
        </p>
      }
    >
      {sorted.map((n) => {
        const pres = getNotificationPresentation(n.kind, n.metadata);
        const target = resolveNotificationTarget(n);
        return (
          <button
            type="button"
            key={n.id}
            onClick={() => handleOpenNotif(n)}
            className={`w-full text-left p-3 rounded-2xl border-2 transition-all active:scale-[0.99] ${
              n.is_read
                ? 'bg-[var(--bg-surface-soft)] border-transparent opacity-80'
                : 'bg-[var(--bg-surface)] border-[var(--accent-pink)] shadow-[0_2px_0_rgba(217,79,117,0.22)]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`w-9 h-9 rounded-2xl grid place-items-center text-base shrink-0 border border-[var(--border-soft)]/70 ${pres.accentClass}`}
                aria-hidden="true"
              >
                {pres.emoji}
              </span>
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold truncate flex items-center gap-1.5">
                    {!n.is_read && (
                      <span
                        className="w-2 h-2 rounded-full bg-[var(--accent-pink)] shrink-0"
                        aria-label="Chưa đọc"
                      />
                    )}
                    <span className="truncate">{n.title_vi}</span>
                  </p>
                  <span className="text-[10px] font-bold text-[var(--text-muted)] shrink-0">
                    {formatRelativeTimeVi(n.created_at)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                  {n.body_vi}
                </p>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-[10px] font-bold text-[var(--text-muted)]">
                    {pres.labelVi}
                  </span>
                  <span className="text-[10px] font-extrabold text-[var(--accent-pink)]">
                    {target.actionLabelVi}
                  </span>
                </div>
              </div>
            </div>
          </button>
        );
      })}
      {sorted.length === 0 && (
        <EmptyState
          emoji="🌿"
          title="Chưa có thông báo nào"
          description="Thư tình, cảnh báo thú cưng, cây chín và nhà máy hoàn thành sẽ hiện tại đây."
        />
      )}
    </ModalSheet>
  );
};

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const user = useGameStore((s) => s.user);
  const profile = useGameStore((s) => s.profile);
  const couple = useGameStore((s) => s.couple);
  const members = useGameStore((s) => s.members);
  const coupleLoading = useGameStore((s) => s.coupleLoading);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const refreshBootstrap = useGameStore((s) => s.refreshBootstrap);
  const flushOfflineQueue = useGameStore((s) => s.flushOfflineQueue);
  const getPendingOfflineCount = useGameStore((s) => s.getPendingOfflineCount);
  const deleteCoupleSpace = useGameStore((s) => s.deleteCoupleSpace);
  const leaveCoupleSpace = useGameStore((s) => s.leaveCoupleSpace);
  const signOut = useGameStore((s) => s.signOut);

  const [name, setName] = useState(profile?.display_name ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatar, setAvatar] = useState(profile?.avatar_key ?? COUPLE_AVATARS[0]!.key);
  const [pushMsg, setPushMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [diag, setDiag] = useState<PushDiagnostics | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [showCoupleDanger, setShowCoupleDanger] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [coupleActionError, setCoupleActionError] = useState<string | null>(null);
  const myMember = members.find((m) => m.user_id === user?.id);
  const isOwner = myMember?.role === 'owner' && myMember?.status === 'active';
  const pendingOfflineCount = getPendingOfflineCount();
  const platform = detectPlatform();

  const refreshDiagnostics = useCallback(async () => {
    const d = await getPushDiagnostics(user?.id);
    setDiag(d);
  }, [user?.id]);

  useEffect(() => {
    void refreshDiagnostics();
  }, [refreshDiagnostics]);

  const handleLogoutClick = () => {
    if (pendingOfflineCount > 0) {
      setConfirmLogout(true);
      return;
    }
    void signOut();
  };

  const handleEnablePush = async () => {
    if (!user?.id || !couple?.id || pushBusy) return;
    setPushBusy(true);
    setPushMsg(null);
    try {
      const res = await subscribeWebPush(user.id, couple.id);
      setPushMsg({ ok: res.ok && res.backendSynced, text: res.message });
      await refreshDiagnostics();
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    if (!user?.id || pushBusy) return;
    setPushBusy(true);
    setPushMsg(null);
    try {
      const res = await unsubscribeWebPush(user.id);
      setPushMsg({ ok: res.ok, text: res.message });
      await refreshDiagnostics();
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushMsg(null);
    try {
      const res = await sendTestPushToSelf(diag?.endpoint);
      setPushMsg({ ok: res.ok, text: res.message });
    } finally {
      setPushBusy(false);
    }
  };

  const isPushActiveOnBackend = Boolean(
    diag?.hasLocalSubscription && diag?.backendSynced && diag?.permission === 'granted'
  );

  return (
    <ModalSheet
      title="Cài đặt & Tài khoản"
      subtitle={couple ? `${couple.name} • Cấp ${couple.level}` : undefined}
      onClose={onClose}
      footer={
        <p className="text-[10px] font-bold text-center text-[var(--text-muted)]">
          Together Garden v{import.meta.env.VITE_APP_VERSION ?? '0.7.3'}
        </p>
      }
    >
      {/* Profile */}
      <div className="tg-inset p-3.5 space-y-2.5">
        <p className="text-xs font-extrabold flex items-center gap-1.5 text-[var(--text-secondary)]">
          <User className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Hồ sơ cá nhân ({user?.email})</span>
        </p>
        <input
          type="text"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="tg-input w-full px-3 py-2 text-xs font-bold !bg-[var(--bg-surface)]"
        />
        <div className="grid grid-cols-6 gap-1.5">
          {COUPLE_AVATARS.map((a) => (
            <button
              type="button"
              key={a.key}
              onClick={() => setAvatar(a.key)}
              aria-label={a.label}
              aria-pressed={avatar === a.key}
              className={`aspect-square rounded-2xl text-lg grid place-items-center border-2 transition-all ${
                avatar === a.key
                  ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] scale-105'
                  : 'bg-[var(--bg-surface)] border-[var(--border-soft)]/70'
              }`}
            >
              {a.emoji}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={savingProfile || name.trim().length < 2}
          onClick={async () => {
            if (savingProfile || name.trim().length < 2) return;
            setSavingProfile(true);
            try {
              await updateProfile({ display_name: name.trim(), avatar_key: avatar });
            } finally {
              setSavingProfile(false);
            }
          }}
          className="w-full btn-soft py-2 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5" />
          {savingProfile ? 'Đang lưu...' : 'Lưu hồ sơ'}
        </button>
      </div>

      {/* Push Notifications */}
      <div className="tg-inset p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold flex items-center gap-1.5">
            {isPushActiveOnBackend ? (
              <BellRing className="w-4 h-4 text-[var(--accent-mint)]" />
            ) : (
              <BellOff className="w-4 h-4 text-[var(--accent-pink)]" />
            )}
            Thông báo trên thiết bị
          </p>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
              isPushActiveOnBackend
                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-emerald-800'
                : 'bg-[var(--bg-surface-butter)] text-[var(--accent-amber)] border-[#ebd09c] dark:border-amber-800'
            }`}
          >
            {isPushActiveOnBackend ? 'Đã bật' : 'Chưa bật'}
          </span>
        </div>

        <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
          {diag?.guidanceVi ?? 'Đang kiểm tra trạng thái thông báo...'}
        </p>

        {isPushActiveOnBackend ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleTestPush}
              disabled={pushBusy}
              className="btn-primary py-2 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi thử
            </button>
            <button
              type="button"
              onClick={handleDisablePush}
              disabled={pushBusy}
              className="btn-soft py-2 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-60"
            >
              <BellOff className="w-3.5 h-3.5" />
              Tắt thông báo
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleEnablePush}
            disabled={
              pushBusy ||
              diag?.supportState === 'needs-ios-install' ||
              diag?.supportState === 'ios-version-too-old' ||
              diag?.supportState === 'missing-vapid' ||
              diag?.supportState === 'sw-unavailable' ||
              diag?.supportState === 'unsupported'
            }
            className="w-full btn-primary py-2 text-xs disabled:opacity-50"
          >
            {pushBusy
              ? 'Đang xử lý...'
              : diag?.permission === 'granted' && !diag?.backendSynced
                ? 'Kích hoạt lại thông báo'
                : 'Bật thông báo trên thiết bị này'}
          </button>
        )}

        {pushMsg && (
          <p
            className={`text-[11px] font-bold leading-snug ${
              pushMsg.ok ? 'text-[var(--accent-mint)]' : 'text-rose-600 dark:text-rose-300'
            }`}
          >
            {pushMsg.text}
          </p>
        )}

        {diag && (
          <details className="pt-1 border-t border-[var(--border-soft)]/70">
            <summary className="text-[10px] font-bold text-[var(--text-muted)] cursor-pointer select-none">
              Thông tin kỹ thuật (nâng cao)
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
              {[
                {
                  label: 'Quyền',
                  value:
                    diag.permission === 'granted'
                      ? 'Đã cấp'
                      : diag.permission === 'denied'
                        ? 'Bị chặn'
                        : diag.permission === 'default'
                          ? 'Chưa hỏi'
                          : 'Không hỗ trợ',
                },
                { label: 'SW', value: diag.swReady ? 'Sẵn sàng' : 'Chưa chạy' },
                { label: 'VAPID', value: diag.vapidConfigured ? 'Đã có' : 'Thiếu' },
                { label: 'Máy chủ', value: diag.backendSynced ? 'Đã lưu' : 'Chưa lưu' },
                {
                  label: 'Nền tảng',
                  value: `${platform}${diag.iosVersion ? ` (iOS ${diag.iosVersion})` : ''}`,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-soft)]/70 flex items-center justify-between gap-1"
                >
                  <span className="text-[var(--text-muted)] font-bold">{row.label}:</span>
                  <span className="font-extrabold">{row.value}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>

      {/* PWA Install hint */}
      <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-mint)] border border-[#b7e2c1] dark:border-emerald-800 text-[11px] space-y-1">
        <p className="font-extrabold flex items-center gap-1.5 text-[var(--accent-mint)]">
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          Cài đặt lên màn hình chính
        </p>
        <p className="text-[var(--text-secondary)] leading-snug">
          Android: Menu Chrome → <strong>Cài đặt ứng dụng</strong>. iPhone (iOS 16.4+): Safari →{' '}
          <strong>Chia sẻ</strong> → <strong>Thêm vào MH chính</strong>.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void refreshBootstrap(undefined, false)}
          className="btn-soft py-2.5 text-xs inline-flex items-center justify-center gap-1"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Đồng bộ ngay
        </button>
        <button
          type="button"
          onClick={handleLogoutClick}
          className="py-2.5 rounded-2xl bg-[#fff1f2] dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 font-extrabold text-xs inline-flex items-center justify-center gap-1 border-2 border-rose-200 dark:border-rose-900 shadow-[0_2px_0_rgba(225,29,72,0.18)] active:translate-y-[1px]"
        >
          <LogOut className="w-3.5 h-3.5" />
          Đăng xuất
        </button>
      </div>

      {confirmLogout && (
        <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-butter)] border-2 border-[#e5c17d] dark:border-amber-800 space-y-2.5 text-xs">
          <p className="font-extrabold text-[var(--accent-amber)]">
            Còn {pendingOfflineCount} thao tác chưa đồng bộ lên máy chủ!
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Để tránh mất dữ liệu trên thiết bị dùng chung, bạn có thể đồng bộ trước hoặc đăng xuất và giữ nguyên hàng đợi cho tài khoản này.
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={async () => {
                await flushOfflineQueue();
                setConfirmLogout(false);
              }}
              className="btn-primary py-2 text-xs"
            >
              Đồng bộ ngay trước khi đăng xuất
            </button>
            <button
              type="button"
              onClick={() => void signOut({ clearQueue: false })}
              className="btn-soft py-2 text-xs"
            >
              Đăng xuất &amp; giữ lại hàng đợi chờ đồng bộ
            </button>
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className="py-1.5 text-[11px] font-bold text-[var(--text-muted)]"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {couple && (
        <div className="p-3.5 rounded-2xl bg-[#fff1f2]/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/70 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" />
              {isOwner ? 'Xóa không gian cặp đôi' : 'Rời khỏi cặp đôi'}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowCoupleDanger((v) => !v);
                setCoupleActionError(null);
                setDeleteConfirmText('');
              }}
              className="text-[11px] font-extrabold text-rose-600 dark:text-rose-300 underline"
            >
              {showCoupleDanger ? 'Ẩn' : isOwner ? 'Xóa cặp đôi' : 'Rời cặp đôi'}
            </button>
          </div>
          {showCoupleDanger && (
            <div className="space-y-2 pt-1 text-[11px]">
              {isOwner ? (
                <>
                  <p className="text-rose-700 dark:text-rose-200 leading-snug">
                    Hành động này sẽ <strong>xóa vĩnh viễn</strong> không gian <strong>{couple.name}</strong> cùng toàn bộ thú cưng, nông trại, thư tình và nhật ký của cả hai. Hai tài khoản vẫn được giữ nguyên để ghép cặp mới.
                  </p>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder='Nhập "XOA" để xác nhận'
                    className="tg-input w-full px-3 py-2 text-xs font-mono !bg-[var(--bg-surface)] !border-rose-300 dark:!border-rose-800"
                  />
                  {coupleActionError && (
                    <p role="alert" className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
                      {coupleActionError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={coupleLoading || deleteConfirmText.trim().toUpperCase() !== 'XOA'}
                    onClick={async () => {
                      setCoupleActionError(null);
                      const res = await deleteCoupleSpace(deleteConfirmText);
                      if (!res.ok) {
                        setCoupleActionError(res.error ?? 'Không thể xóa cặp đôi.');
                        return;
                      }
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-2xl bg-rose-600 text-white font-extrabold text-xs disabled:opacity-50"
                  >
                    {coupleLoading ? 'Đang xóa...' : 'Xóa vĩnh viễn cặp đôi'}
                  </button>
                </>
              ) : (
                <>
                  <p className="text-rose-700 dark:text-rose-200 leading-snug">
                    Bạn sẽ ngắt kết nối khỏi <strong>{couple.name}</strong> để tự do tạo hoặc ghép cặp đôi mới. Dữ liệu chung vẫn được giữ an toàn cho chủ phòng.
                  </p>
                  {coupleActionError && (
                    <p role="alert" className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
                      {coupleActionError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={coupleLoading}
                    onClick={async () => {
                      setCoupleActionError(null);
                      const res = await leaveCoupleSpace();
                      if (!res.ok) {
                        setCoupleActionError(res.error ?? 'Không thể rời cặp đôi.');
                        return;
                      }
                      onClose();
                    }}
                    className="w-full py-2.5 rounded-2xl bg-rose-600 text-white font-extrabold text-xs disabled:opacity-50"
                  >
                    {coupleLoading ? 'Đang xử lý...' : 'Xác nhận rời cặp đôi'}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </ModalSheet>
  );
};
