import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Play, User, ShieldCheck } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { COUPLE_AVATARS } from '@/components/illustrations/GameArt';

type Mode = 'login' | 'register' | 'forgot';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AuthScreen: React.FC<{ onEnterDemo?: () => void }> = ({ onEnterDemo }) => {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarKey, setAvatarKey] = useState(COUPLE_AVATARS[0]!.key);
  const [showPass, setShowPass] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const authLoading = useGameStore((s) => s.authLoading);
  const signIn = useGameStore((s) => s.signIn);
  const signUp = useGameStore((s) => s.signUp);
  const sendPasswordReset = useGameStore((s) => s.sendPasswordReset);

  const switchMode = (next: Mode) => {
    setMode(next);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const trimmedEmail = email.trim();
    if (mode === 'register' && displayName.trim().length < 2) {
      setFeedback({ kind: 'error', text: 'Vui lòng nhập tên hiển thị (tối thiểu 2 ký tự).' });
      return;
    }
    if (!trimmedEmail) {
      setFeedback({ kind: 'error', text: 'Vui lòng nhập địa chỉ email của bạn.' });
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setFeedback({ kind: 'error', text: 'Email chưa đúng định dạng. Vui lòng kiểm tra lại.' });
      return;
    }
    if (mode !== 'forgot' && password.length < 6) {
      setFeedback({ kind: 'error', text: 'Mật khẩu cần tối thiểu 6 ký tự.' });
      return;
    }

    if (mode === 'login') {
      const res = await signIn(trimmedEmail, password);
      if (!res.ok) setFeedback({ kind: 'error', text: res.error ?? 'Đăng nhập thất bại.' });
    } else if (mode === 'register') {
      const res = await signUp(trimmedEmail, password, displayName, avatarKey);
      if (!res.ok) {
        setFeedback({ kind: 'error', text: res.error ?? 'Đăng ký thất bại.' });
      } else if (res.needsConfirm) {
        setFeedback({
          kind: 'success',
          text: 'Đăng ký thành công! Hãy mở email của bạn để xác nhận tài khoản rồi đăng nhập nhé.',
        });
        setMode('login');
      }
    } else {
      const res = await sendPasswordReset(trimmedEmail);
      if (!res.ok) setFeedback({ kind: 'error', text: res.error ?? 'Không thể gửi email khôi phục.' });
      else
        setFeedback({
          kind: 'success',
          text: 'Đã gửi liên kết đặt lại mật khẩu vào email của bạn. Hãy kiểm tra hộp thư nhé!',
        });
    }
  };

  return (
    <div className="min-h-dvh px-4 py-8 flex flex-col items-center justify-center bg-gradient-to-b from-[#fff5f7] via-[var(--bg-page)] to-[#eff8f1] dark:from-[#261b28] dark:via-[var(--bg-page)] dark:to-[#1a2420]">
      <div className="max-w-sm w-full card-cozy p-6 space-y-5 anim-pop">
        <div className="text-center space-y-1.5">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-[#f9b6c7] to-[#f4dab8] grid place-items-center text-3xl shadow-md">
            🌱
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Together Garden</h1>
          <p className="text-xs text-[var(--text-secondary)] text-balance">
            Mỗi người một tài khoản riêng — cùng chung một khu vườn nhỏ 💕
          </p>
        </div>

        {/* Mode tabs */}
        {mode !== 'forgot' && (
          <div
            role="tablist"
            aria-label="Chế độ xác thực"
            className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`py-2 rounded-xl text-xs font-extrabold transition-all ${
                mode === 'login'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`py-2 rounded-xl text-xs font-extrabold transition-all ${
                mode === 'register'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-pink)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Tạo tài khoản
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {mode === 'register' && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="auth-display-name" className="text-xs font-bold text-[var(--text-secondary)]">
                  Tên hiển thị của bạn
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="auth-display-name"
                    type="text"
                    required
                    maxLength={40}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Bé Bông / Anh Mây"
                    className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm focus:outline-none focus:border-[var(--accent-pink)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Chọn hình đại diện</label>
                <div role="group" aria-label="Chọn hình đại diện" className="grid grid-cols-6 gap-1.5">
                  {COUPLE_AVATARS.map((av) => (
                    <button
                      type="button"
                      key={av.key}
                      onClick={() => setAvatarKey(av.key)}
                      aria-label={av.label}
                      aria-pressed={avatarKey === av.key}
                      className={`aspect-square rounded-xl text-xl grid place-items-center border transition-all ${
                        avatarKey === av.key
                          ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] scale-105'
                          : 'bg-[var(--bg-surface-soft)] border-transparent'
                      }`}
                      title={av.label}
                    >
                      {av.emoji}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs font-bold text-[var(--text-secondary)]">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@email.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm focus:outline-none focus:border-[var(--accent-pink)]"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="text-xs font-bold text-[var(--text-secondary)]">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="auth-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full pl-9 pr-10 py-2.5 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-sm focus:outline-none focus:border-[var(--accent-pink)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-label={showPass ? 'Ẩn ký tự' : 'Hiện ký tự'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              aria-live="polite"
              className={`p-3 rounded-2xl text-xs font-semibold ${
                feedback.kind === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button type="submit" disabled={authLoading} className="w-full btn-primary py-3 text-sm">
            {authLoading
              ? 'Đang xử lý...'
              : mode === 'login'
                ? 'Vào khu vườn'
                : mode === 'register'
                  ? 'Tạo tài khoản riêng'
                  : 'Gửi email khôi phục'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          {mode === 'login' ? (
            <button type="button" onClick={() => switchMode('forgot')} className="hover:text-[var(--accent-pink)] font-semibold">
              Quên mật khẩu?
            </button>
          ) : (
            <button type="button" onClick={() => switchMode('login')} className="hover:text-[var(--accent-pink)] font-semibold">
              ← Quay lại đăng nhập
            </button>
          )}
          <span className="flex items-center gap-1 text-[11px] text-[var(--accent-mint)] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Lưu phiên bền vững
          </span>
        </div>

        {onEnterDemo && (
          <button
            type="button"
            onClick={onEnterDemo}
            className="w-full btn-soft py-2.5 px-4 text-xs flex items-center justify-center gap-1.5 text-[var(--accent-pink)]"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Chơi thử Khu Vườn 2D (Demo cục bộ)
          </button>
        )}
      </div>
    </div>
  );
};
