import React, { useState } from 'react';
import { Check, Copy, HeartHandshake, LogOut, Sparkles, UserPlus } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { getLocalDateString } from '@/lib/serverTime';
import { SegmentedTabs } from '@/components/common/StorybookUI';

export const CoupleLinkScreen: React.FC = () => {
  const user = useGameStore((s) => s.user);
  const profile = useGameStore((s) => s.profile);
  const couple = useGameStore((s) => s.couple);
  const members = useGameStore((s) => s.members);
  const loading = useGameStore((s) => s.coupleLoading);
  const createSpace = useGameStore((s) => s.createCoupleSpace);
  const joinByCode = useGameStore((s) => s.joinByInviteCode);
  const generateCode = useGameStore((s) => s.generateInviteCode);
  const confirmPartner = useGameStore((s) => s.confirmPartner);
  const leaveCoupleSpace = useGameStore((s) => s.leaveCoupleSpace);
  const getPendingOfflineCount = useGameStore((s) => s.getPendingOfflineCount);
  const signOut = useGameStore((s) => s.signOut);

  const handleSafeSignOut = () => {
    const count = getPendingOfflineCount();
    if (count > 0 && typeof window !== 'undefined') {
      const ok = window.confirm(
        `Còn ${count} thao tác ngoại tuyến chưa đồng bộ. Khi đăng xuất, ứng dụng sẽ GIỮ LẠI hàng đợi này cho tài khoản hiện tại. Bạn có muốn tiếp tục đăng xuất?`
      );
      if (!ok) return;
    }
    void signOut({ clearQueue: false });
  };

  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [spaceName, setSpaceName] = useState('Khu Vườn Của Hai Đứa');
  const [loveDate, setLoveDate] = useState(() => getLocalDateString());
  const [codeInput, setCodeInput] = useState('');
  const [inviteInfo, setInviteInfo] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pendingMember = members.find((m) => m.status === 'pending_confirm');
  const isOwner = members.some((m) => m.user_id === user?.id && m.role === 'owner');
  const amIPending = pendingMember?.user_id === user?.id;

  // Case 1: Pending two-sided confirmation
  if (couple && pendingMember) {
    return (
      <div className="min-h-dvh px-4 py-8 flex items-center justify-center bg-[var(--bg-page)]">
        <div className="max-w-sm w-full card-parchment p-6 text-center space-y-4 anim-pop">
          <div className="w-16 h-16 mx-auto rounded-[22px] bg-[var(--accent-pink-soft)] border-2 border-[var(--border-soft)] shadow-[0_3px_0_var(--wood-edge)] grid place-items-center text-3xl anim-float">
            💌
          </div>
          <h2 className="font-display text-2xl font-extrabold">{couple.name}</h2>
          {amIPending ? (
            <>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Bạn đã nhập mã thành công! Đang chờ người yêu mở ứng dụng và nhấn <strong>Xác nhận</strong> để
                bảo mật không gian hai người.
              </p>
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] border border-[#b7e2c1] dark:border-emerald-800 text-xs font-extrabold text-[var(--accent-mint)]">
                Màn hình sẽ tự động vào khu vườn ngay khi đối phương đồng ý ✨
              </div>
              <button
                type="button"
                disabled={loading || confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await leaveCoupleSpace();
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className="w-full py-2.5 rounded-2xl bg-[#fff1f2] dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border-2 border-rose-200 dark:border-rose-900 text-xs font-extrabold disabled:opacity-50"
              >
                {confirmBusy ? 'Đang hủy...' : 'Hủy yêu cầu ghép đôi'}
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                <strong>{pendingMember.profile?.display_name ?? 'Người ấy'}</strong> muốn kết nối vào không gian{' '}
                <strong>{couple.name}</strong>. Bạn có xác nhận đây là người yêu của mình không?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={async () => {
                    setConfirmBusy(true);
                    try {
                      await confirmPartner(false);
                    } finally {
                      setConfirmBusy(false);
                    }
                  }}
                  className="btn-soft py-3 text-sm disabled:opacity-50"
                >
                  Từ chối
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={async () => {
                    setConfirmBusy(true);
                    try {
                      await confirmPartner(true);
                    } finally {
                      setConfirmBusy(false);
                    }
                  }}
                  className="btn-primary py-3 text-sm disabled:opacity-50"
                >
                  {confirmBusy ? 'Đang xử lý...' : 'Xác nhận 💕'}
                </button>
              </div>
            </>
          )}
          <button
            type="button"
            onClick={handleSafeSignOut}
            className="text-xs text-[var(--text-muted)] font-bold hover:text-[var(--text-primary)]"
          >
            Đăng xuất tài khoản
          </button>
        </div>
      </div>
    );
  }

  // Case 2: Already created space, waiting for partner to enter 6-digit code
  if (couple && members.length === 1 && isOwner) {
    const handleGen = async () => {
      if (genBusy) return;
      setGenBusy(true);
      setErr(null);
      try {
        const res = await generateCode();
        if (!res.ok) setErr(res.error ?? 'Không thể sinh mã.');
        else if (res.code && res.expiresAt) setInviteInfo({ code: res.code, expiresAt: res.expiresAt });
      } finally {
        setGenBusy(false);
      }
    };

    const handleCopy = async () => {
      if (!inviteInfo) return;
      try {
        await navigator.clipboard.writeText(inviteInfo.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        setErr('Không thể tự sao chép, vui lòng chép mã thủ công.');
      }
    };

    return (
      <div className="min-h-dvh px-4 py-8 flex items-center justify-center bg-[var(--bg-page)]">
        <div className="max-w-sm w-full card-parchment p-6 space-y-5 anim-pop">
          <div className="text-center space-y-1.5">
            <div className="w-16 h-16 mx-auto rounded-[22px] bg-[var(--accent-pink-soft)] border-2 border-[var(--border-soft)] shadow-[0_3px_0_var(--wood-edge)] grid place-items-center text-3xl">
              💕
            </div>
            <h2 className="font-display text-2xl font-extrabold">{couple.name}</h2>
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Gửi mã mời 6 chữ số (có hiệu lực 15 phút) cho người yêu của bạn nhé!
            </p>
          </div>

          {inviteInfo ? (
            <div className="p-4 rounded-2xl bg-[var(--bg-surface-soft)] border-2 border-dashed border-[var(--border-strong)] text-center space-y-3">
              <div className="text-3xl font-black tracking-[0.28em] text-[var(--accent-pink)] font-mono tabular-nums">
                {inviteInfo.code}
              </div>
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                Hết hạn lúc{' '}
                {new Date(inviteInfo.expiresAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="btn-soft px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[var(--accent-mint)]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Đã sao chép mã!' : 'Sao chép mã mời'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={genBusy}
              onClick={() => void handleGen()}
              className="w-full btn-primary py-3 text-sm disabled:opacity-50"
            >
              {genBusy ? 'Đang tạo mã...' : 'Tạo mã mời 6 chữ số'}
            </button>
          )}

          {err && (
            <p role="alert" className="text-xs text-rose-600 font-bold text-center">
              {err}
            </p>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => useGameStore.setState({ activeTab: 'home' })}
              className="w-full btn-soft py-2.5 text-xs"
            >
              Vào khám phá khu vườn trước trong khi chờ người yêu →
            </button>
            {inviteInfo && (
              <button
                disabled={genBusy}
                onClick={() => void handleGen()}
                className="w-full text-xs text-[var(--text-muted)] font-bold py-1 disabled:opacity-50"
              >
                {genBusy ? 'Đang tạo mã...' : 'Đổi mã mới (mã cũ sẽ bị vô hiệu)'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Case 3: No Couple Space yet -> Create or Join
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const trimmed = spaceName.trim();
    if (trimmed.length < 2) {
      setErr('Tên khu vườn cần tối thiểu 2 ký tự.');
      return;
    }
    const res = await createSpace(trimmed, loveDate);
    if (!res.ok) setErr(res.error ?? 'Không thể tạo không gian.');
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const clean = codeInput.replace(/\D/g, '');
    if (clean.length !== 6) {
      setErr('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    const res = await joinByCode(clean);
    if (!res.ok) setErr(res.error ?? 'Không thể ghép đôi.');
  };

  return (
    <div className="min-h-dvh px-4 py-8 flex items-center justify-center bg-[var(--bg-page)]">
      <div className="max-w-sm w-full card-parchment p-6 space-y-5 anim-pop">
        <div className="text-center space-y-1.5">
          <div className="w-15 h-15 mx-auto rounded-[22px] bg-[var(--accent-pink-soft)] border-2 border-[var(--border-soft)] shadow-[0_3px_0_var(--wood-edge)] grid place-items-center text-[var(--accent-pink)]">
            <HeartHandshake className="w-7 h-7" />
          </div>
          <h2 className="font-display text-2xl font-extrabold">
            Xin chào, {profile?.display_name ?? 'bạn'}!
          </h2>
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Tạo Couple Space mới hoặc nhập mã 6 số từ người yêu. Tối đa 2 thành viên.
          </p>
        </div>

        <SegmentedTabs
          ariaLabel="Tạo hoặc ghép đôi"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setErr(null);
          }}
          items={[
            { key: 'create', label: 'Tạo không gian', icon: Sparkles },
            { key: 'join', label: 'Nhập mã ghép đôi', icon: UserPlus },
          ]}
        />

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-[var(--text-secondary)]">Tên khu vườn chung</label>
              <input
                type="text"
                required
                maxLength={60}
                value={spaceName}
                onChange={(e) => setSpaceName(e.target.value)}
                className="tg-input w-full px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-[var(--text-secondary)]">Ngày bắt đầu yêu nhau</label>
              <input
                type="date"
                required
                value={loveDate}
                onChange={(e) => setLoveDate(e.target.value)}
                className="tg-input w-full px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>
            {err && (
              <p role="alert" className="text-xs text-rose-600 font-bold">
                {err}
              </p>
            )}
            <button type="submit" disabled={loading} className="w-full btn-primary py-3 text-sm">
              {loading ? 'Đang khởi tạo...' : 'Tạo Couple Space'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-extrabold text-[var(--text-secondary)]">Mã mời 6 chữ số</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="tg-input w-full px-3 py-3 text-center text-2xl font-black tracking-[0.3em] font-mono tabular-nums"
              />
            </div>
            {err && (
              <p role="alert" className="text-xs text-rose-600 font-bold">
                {err}
              </p>
            )}
            <button type="submit" disabled={loading} className="w-full btn-primary py-3 text-sm">
              {loading ? 'Đang xác thực...' : 'Gửi yêu cầu ghép đôi'}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={handleSafeSignOut}
          className="w-full text-xs text-[var(--text-muted)] font-bold inline-flex items-center justify-center gap-1 pt-1 hover:text-[var(--text-primary)]"
        >
          <LogOut className="w-3.5 h-3.5" />
          Đăng xuất
        </button>
      </div>
    </div>
  );
};
