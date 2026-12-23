import React, { useState } from 'react';
import { BellRing, Check, LogOut, RefreshCw, Smartphone, User, X } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { subscribeWebPush, getPushSupportState } from '@/lib/push';
import { COUPLE_AVATARS } from '@/components/illustrations/GameArt';
import { detectPlatform } from '@/platform/adapter';

export const NotificationsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const notifications = useGameStore((s) => s.notifications);
  const markRead = useGameStore((s) => s.markNotificationRead);
  const requestFocusPet = useGameStore((s) => s.requestFocusPet);

  const handleOpenNotif = (n: (typeof notifications)[number]) => {
    void markRead(n.id);
    const petId = typeof n.metadata?.pet_id === 'string' ? n.metadata.pet_id : undefined;
    const rawCare = n.metadata?.care_action;
    const careAction =
      rawCare === 'feed' || rawCare === 'bathe' || rawCare === 'sleep' ? rawCare : undefined;
    if (petId) {
      requestFocusPet(petId, careAction);
      onClose();
    }
  };

  return (
    <div className="tg-modal-backdrop">
      <div className="w-full max-w-sm card-cozy p-4 sm:p-5 space-y-3 anim-pop tg-modal-panel">
        <div className="flex items-center justify-between shrink-0">
          <h2 className="text-base font-extrabold">Thông báo</h2>
          <button onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto space-y-2 flex-1 min-h-0 pr-0.5">
          {notifications.map((n) => (
            <button
              key={n.id}
              onClick={() => handleOpenNotif(n)}
              className={`w-full text-left p-3 rounded-2xl border text-xs space-y-0.5 ${
                n.is_read
                  ? 'bg-[var(--bg-surface-soft)] border-transparent opacity-75'
                  : 'bg-[var(--bg-surface)] border-[var(--accent-pink)]'
              }`}
            >
              <p className="font-extrabold flex items-center justify-between gap-2">
                <span>{n.title_vi}</span>
                {typeof n.metadata?.pet_id === 'string' && (
                  <span className="text-[10px] font-bold text-[var(--accent-pink)]">Xem bé →</span>
                )}
              </p>
              <p className="text-[var(--text-secondary)]">{n.body_vi}</p>
              <p className="text-[10px] text-[var(--text-muted)]">
                {new Date(n.created_at).toLocaleString('vi-VN')}
              </p>
            </button>
          ))}
          {notifications.length === 0 && (
            <p className="text-xs text-center text-[var(--text-muted)] py-8">Chưa có thông báo mới.</p>
          )}
        </div>
        <p className="text-[10px] text-center text-[var(--text-muted)] pt-1 border-t border-[var(--border-soft)]">
          Thông báo trong ứng dụng đồng bộ Realtime khi đang mở app. Thông báo nền khi đóng hẳn app cần cấu hình Web Push (miễn phí VAPID).
        </p>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const user = useGameStore((s) => s.user);
  const profile = useGameStore((s) => s.profile);
  const couple = useGameStore((s) => s.couple);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const refreshBootstrap = useGameStore((s) => s.refreshBootstrap);
  const flushOfflineQueue = useGameStore((s) => s.flushOfflineQueue);
  const getPendingOfflineCount = useGameStore((s) => s.getPendingOfflineCount);
  const signOut = useGameStore((s) => s.signOut);

  const [name, setName] = useState(profile?.display_name ?? '');
  const [avatar, setAvatar] = useState(profile?.avatar_key ?? COUPLE_AVATARS[0]!.key);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const pendingOfflineCount = getPendingOfflineCount();
  const platform = detectPlatform();
  const pushState = getPushSupportState();

  const handleLogoutClick = () => {
    if (pendingOfflineCount > 0) {
      setConfirmLogout(true);
      return;
    }
    void signOut();
  };

  const handleEnablePush = async () => {
    if (!user?.id || !couple?.id) return;
    const res = await subscribeWebPush(user.id, couple.id);
    setPushMsg(res.message);
  };

  return (
    <div className="tg-modal-backdrop">
      <div className="w-full max-w-sm card-cozy p-4 sm:p-5 anim-pop tg-modal-panel">
        <div className="flex items-center justify-between shrink-0 pb-3">
          <h2 className="text-base font-extrabold">Cài đặt &amp; Tài khoản</h2>
          <button onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-surface-soft)]" aria-label="Đóng">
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
            onClick={() => void updateProfile({ display_name: name.trim(), avatar_key: avatar })}
            className="w-full btn-soft py-2 text-xs inline-flex items-center justify-center gap-1"
          >
            <Check className="w-3.5 h-3.5" />
            Lưu hồ sơ
          </button>
        </div>

        {/* Push Notifications */}
        <div className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] space-y-2">
          <p className="text-xs font-extrabold flex items-center gap-1.5">
            <BellRing className="w-4 h-4 text-[var(--accent-pink)]" />
            Thông báo đẩy (Web Push)
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {pushState === 'needs-ios-install'
              ? 'iPhone: Hãy chọn Chia sẻ → Thêm vào Màn hình chính trước khi bật thông báo.'
              : pushState === 'missing-vapid'
                ? 'Đang ở chế độ thông báo trong app. Bổ sung VAPID key để bật thông báo nền.'
                : 'Nhận thông báo khi người yêu gửi thư, chăm thú cưng hoặc cây chín.'}
          </p>
          <button onClick={handleEnablePush} className="w-full btn-primary py-2 text-xs">
            Bật thông báo trên thiết bị này
          </button>
          {pushMsg && <p className="text-[11px] font-bold text-[var(--accent-mint)]">{pushMsg}</p>}
        </div>

        {/* PWA Install hint */}
        <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] text-[11px] space-y-1">
          <p className="font-extrabold flex items-center gap-1.5 text-[var(--accent-mint)]">
            <Smartphone className="w-3.5 h-3.5" />
            Chế độ ứng dụng: {platform}
          </p>
          <p className="text-[var(--text-secondary)]">
            Android: Menu Chrome → <strong>Cài đặt ứng dụng</strong>. iPhone: Safari → <strong>Chia sẻ</strong> →{' '}
            <strong>Thêm vào MH chính</strong>.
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

        <p className="text-[10px] text-center text-[var(--text-muted)]">
          Together Garden v{import.meta.env.VITE_APP_VERSION ?? '0.5.0'} • Capacitor-ready PWA
        </p>
        </div>
      </div>
    </div>
  );
};
