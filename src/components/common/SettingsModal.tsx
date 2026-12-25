import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BellOff, BellRing, Check, CheckCheck, LogOut, RefreshCw, Send, Smartphone, Trash2, User, X } from 'lucide-react';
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
import { detectPlatform } from '@/platform/adapter';

export const NotificationsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const notifications = useGameStore((s) => s.notifications);
  const navigateFromNotification = useGameStore((s) => s.navigateFromNotification);
  const markAllRead = useGameStore((s) => s.markAllNotificationsRead);

  const sorted = useMemo(
    () =>
      [...notifications].sort(
        (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
      ),
    [notifications]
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
    <div className="tg-modal-backdrop">
      <div className="w-full max-w-sm card-cozy p-4 sm:p-5 space-y-3 anim-pop tg-modal-panel">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base font-extrabold">Thông báo</h2>
            {unreadCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--accent-pink)] text-white text-[10px] font-extrabold grid place-items-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={() => void markAllRead()}
                className="px-2.5 py-1.5 rounded-full text-[10px] font-bold bg-[var(--bg-surface-soft)] hover:bg-[var(--accent-pink-soft)] text-[var(--accent-pink)] inline-flex items-center gap-1"
                title="Đánh dấu tất cả đã đọc"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Đọc hết
              </button>
            )}
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto space-y-2 flex-1 min-h-0 pr-0.5">
          {sorted.map((n) => {
            const pres = getNotificationPresentation(n.kind, n.metadata);
            const target = resolveNotificationTarget(n);
            return (
              <button
                key={n.id}
                onClick={() => handleOpenNotif(n)}
                className={`w-full text-left p-3 rounded-2xl border transition-colors ${
                  n.is_read
                    ? 'bg-[var(--bg-surface-soft)] border-transparent opacity-75'
                    : 'bg-[var(--bg-surface)] border-[var(--accent-pink)] shadow-sm'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`w-8 h-8 rounded-xl grid place-items-center text-base shrink-0 ${pres.accentClass}`}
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
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0">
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
            <div className="text-center py-10 space-y-1.5">
              <div className="text-3xl opacity-60">🌿</div>
              <p className="text-xs font-bold text-[var(--text-secondary)]">Chưa có thông báo nào</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Thư tình, cảnh báo thú cưng, cây chín và nhà máy hoàn thành sẽ hiện tại đây.
              </p>
            </div>
          )}
        </div>
        <p className="text-[10px] text-center text-[var(--text-muted)] pt-1 border-t border-[var(--border-soft)]">
          Đồng bộ Realtime hai máy khi mở app. Thông báo nền khi đóng app dùng Web Push (VAPID miễn phí).
        </p>
      </div>
    </div>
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

  const isPushActiveOnBackend = Boolean(diag?.hasLocalSubscription && diag?.backendSynced && diag?.permission === 'granted');

  return (
    <div className="tg-modal-backdrop">
      <div className="w-full max-w-sm card-cozy p-4 sm:p-5 anim-pop tg-modal-panel">
        <div className="flex items-center justify-between shrink-0 pb-3">
          <h2 className="text-base font-extrabold">Cài đặt &amp; Tài khoản</h2>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 min-h-0 space-y-4 pr-0.5">

          {/* Profile */}
          <div className="space-y-2.5">
            <p className="text-xs font-extrabold flex items-center gap-1.5 text-[var(--text-secondary)]">
              <User className="w-3.5 h-3.5" />
              Hồ sơ cá nhân ({user?.email})
            </p>
            <input
              type="text"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-xs"
            />
            <div className="grid grid-cols-6 gap-1.5">
              {COUPLE_AVATARS.map((a) => (
                <button
                  key={a.key}
                  onClick={() => setAvatar(a.key)}
                  className={`aspect-square rounded-xl text-lg grid place-items-center border ${
                    avatar === a.key ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)]' : 'bg-[var(--bg-surface-soft)] border-transparent'
                  }`}
                >
                  {a.emoji}
                </button>
              ))}
            </div>
            <button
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
          <div className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold flex items-center gap-1.5">
                {isPushActiveOnBackend ? (
                  <BellRing className="w-4 h-4 text-[var(--accent-mint)]" />
                ) : (
                  <BellOff className="w-4 h-4 text-[var(--accent-pink)]" />
                )}
                Thông báo đẩy (Web Push)
              </p>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  isPushActiveOnBackend
                    ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)]'
                    : 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isPushActiveOnBackend ? 'Đã bật' : 'Chưa bật'}
              </span>
            </div>

            {diag && (
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <div className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] flex items-center justify-between gap-1">
                  <span className="text-[var(--text-muted)]">Quyền:</span>
                  <span className="font-bold">
                    {diag.permission === 'granted'
                      ? 'Đã cấp'
                      : diag.permission === 'denied'
                        ? 'Bị chặn'
                        : diag.permission === 'default'
                          ? 'Chưa hỏi'
                          : 'Không hỗ trợ'}
                  </span>
                </div>
                <div className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] flex items-center justify-between gap-1">
                  <span className="text-[var(--text-muted)]">SW:</span>
                  <span className="font-bold">{diag.swReady ? 'Sẵn sàng' : 'Chưa chạy'}</span>
                </div>
                <div className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] flex items-center justify-between gap-1">
                  <span className="text-[var(--text-muted)]">VAPID:</span>
                  <span className="font-bold">{diag.vapidConfigured ? 'Đã có' : 'Thiếu'}</span>
                </div>
                <div className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] flex items-center justify-between gap-1">
                  <span className="text-[var(--text-muted)]">Máy chủ:</span>
                  <span className="font-bold">{diag.backendSynced ? 'Đã lưu' : 'Chưa lưu'}</span>
                </div>
              </div>
            )}

            <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
              {diag?.guidanceVi ?? 'Đang kiểm tra trạng thái thông báo đẩy...'}
            </p>

            {isPushActiveOnBackend ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={handleTestPush}
                  disabled={pushBusy}
                  className="btn-primary py-2 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  Gửi thử
                </button>
                <button
                  onClick={handleDisablePush}
                  disabled={pushBusy}
                  className="btn-soft py-2 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-60"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  Tắt Push
                </button>
              </div>
            ) : (
              <button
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
                    ? 'Đồng bộ đăng ký lên máy chủ'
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
          </div>

          {/* PWA Install hint */}
          <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] text-[11px] space-y-1">
            <p className="font-extrabold flex items-center gap-1.5 text-[var(--accent-mint)]">
              <Smartphone className="w-3.5 h-3.5" />
              Chế độ ứng dụng: {platform}
              {diag?.iosVersion ? ` (iOS ${diag.iosVersion})` : ''}
            </p>
            <p className="text-[var(--text-secondary)]">
              Android: Menu Chrome → <strong>Cài đặt ứng dụng</strong>. iPhone (iOS 16.4+): Safari →{' '}
              <strong>Chia sẻ</strong> → <strong>Thêm vào MH chính</strong>.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => void refreshBootstrap(undefined, false)}
              className="btn-soft py-2.5 text-xs inline-flex items-center justify-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Đồng bộ ngay
            </button>
            <button
              onClick={handleLogoutClick}
              className="py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 font-bold text-xs inline-flex items-center justify-center gap-1 border border-rose-200 dark:border-rose-900"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>

          {confirmLogout && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2.5 text-xs">
              <p className="font-extrabold text-amber-800 dark:text-amber-200">
                Còn {pendingOfflineCount} thao tác chưa đồng bộ lên máy chủ!
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Để tránh mất dữ liệu trên thiết bị dùng chung, bạn có thể đồng bộ trước hoặc đăng xuất và giữ nguyên hàng đợi cho tài khoản này.
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  onClick={async () => {
                    await flushOfflineQueue();
                    setConfirmLogout(false);
                  }}
                  className="btn-primary py-2 text-xs"
                >
                  Đồng bộ ngay trước khi đăng xuất
                </button>
                <button
                  onClick={() => void signOut({ clearQueue: false })}
                  className="btn-soft py-2 text-xs"
                >
                  Đăng xuất &amp; giữ lại hàng đợi chờ đồng bộ
                </button>
                <button
                  onClick={() => setConfirmLogout(false)}
                  className="py-1.5 text-[11px] font-bold text-[var(--text-muted)]"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {couple && (
            <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/70 space-y-2">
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
                  className="text-[11px] font-bold text-rose-600 dark:text-rose-300 underline"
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
                        className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-rose-300 dark:border-rose-800 text-xs font-mono"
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
                        className="w-full py-2 rounded-xl bg-rose-600 text-white font-extrabold text-xs disabled:opacity-50"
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
                        className="w-full py-2 rounded-xl bg-rose-600 text-white font-extrabold text-xs disabled:opacity-50"
                      >
                        {coupleLoading ? 'Đang xử lý...' : 'Xác nhận rời cặp đôi'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <p className="text-[10px] text-center text-[var(--text-muted)]">
            Together Garden v{import.meta.env.VITE_APP_VERSION ?? '0.7.3'} • Capacitor-ready PWA
          </p>
        </div>
      </div>
    </div>
  );
};
