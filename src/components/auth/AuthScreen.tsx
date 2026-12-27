import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Play, ShieldCheck, Sparkles, User } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { COUPLE_AVATARS } from '@/components/illustrations/GameArt';
import { SegmentedTabs } from '@/components/common/StorybookUI';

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
    <div
      className="relative min-h-dvh w-full px-4 py-6 sm:py-8 flex flex-col items-center justify-center overflow-x-clip bg-[var(--bg-page)]"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 90% 80% at 15% 15%, rgba(252, 224, 232, 0.72) 0%, transparent 65%), radial-gradient(ellipse 90% 80% at 85% 85%, rgba(215, 240, 218, 0.72) 0%, transparent 65%)',
      }}
    >
      {/* Subtle watercolor meadow accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden opacity-60 dark:opacity-25"
      >
        <div className="absolute top-1/3 right-10 text-4xl opacity-25 anim-float hidden sm:block">🌸</div>
        <div className="absolute bottom-1/4 left-12 text-4xl opacity-25 anim-sway hidden sm:block">🌿</div>
        <div className="absolute top-16 right-1/4 text-2xl opacity-25 anim-twinkle hidden md:block">✨</div>
      </div>

      <div className="relative max-w-sm w-full card-parchment p-6 sm:p-7 space-y-5 anim-pop">
        {/* Brand Emblem */}
        <div className="text-center space-y-1.5">
          <div className="relative w-18 h-18 mx-auto rounded-[24px] bg-gradient-to-br from-[#fce0e8] via-[#fff4d9] to-[#d9f0dc] border-2 border-[var(--border-soft)] shadow-[0_4px_0_var(--wood-edge),0_12px_24px_-12px_rgba(107,69,46,0.3)] grid place-items-center text-4xl">
            <span>🌱</span>
            <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[var(--bg-surface)] border border-[var(--border-soft)] grid place-items-center text-xs shadow-sm">
              💕
            </span>
          </div>
          <h1 className="font-display text-[28px] font-extrabold tracking-tight leading-tight pt-1">
            Together Garden
          </h1>
          <p className="text-xs font-bold text-[var(--text-secondary)] text-balance">
            Mỗi người một tài khoản riêng — cùng chung một khu vườn nhỏ
          </p>
        </div>

        {/* Mode tabs */}
        {mode !== 'forgot' && (
          <SegmentedTabs
            ariaLabel="Chế độ xác thực"
            value={mode}
            onChange={(next) => switchMode(next)}
            items={[
              { key: 'login', label: 'Đăng nhập' },
              { key: 'register', label: 'Tạo tài khoản' },
            ]}
          />
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {mode === 'register' && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="auth-display-name" className="text-xs font-extrabold text-[var(--text-secondary)]">
                  Tên hiển thị của bạn
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="auth-display-name"
                    type="text"
                    required
                    maxLength={40}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Bé Bông / Anh Mây"
                    className="tg-input w-full pl-10 pr-3.5 py-2.5 text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold text-[var(--text-secondary)]">
                  Chọn hình đại diện
                </span>
                <div role="group" aria-label="Chọn hình đại diện" className="grid grid-cols-6 gap-1.5">
                  {COUPLE_AVATARS.map((av) => (
                    <button
                      type="button"
                      key={av.key}
                      onClick={() => setAvatarKey(av.key)}
                      aria-label={av.label}
                      aria-pressed={avatarKey === av.key}
                      className={`aspect-square rounded-2xl text-xl grid place-items-center border-2 transition-all ${
                        avatarKey === av.key
                          ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] shadow-[0_2px_0_rgba(217,79,117,0.3)] scale-105'
                          : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]/70 hover:border-[var(--border-strong)]'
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
            <label htmlFor="auth-email" className="text-xs font-extrabold text-[var(--text-secondary)]">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@email.com"
                className="tg-input w-full pl-10 pr-3.5 py-2.5 text-sm font-semibold"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="text-xs font-extrabold text-[var(--text-secondary)]">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  id="auth-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
                  className="tg-input w-full pl-10 pr-10 py-2.5 text-sm font-semibold"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full grid place-items-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
              className={`p-3 rounded-2xl text-xs font-bold border ${
                feedback.kind === 'error'
                  ? 'bg-[#fff1f2] dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                  : 'bg-[var(--bg-surface-mint)] text-[var(--accent-mint)] border-[#b7e2c1] dark:border-emerald-800'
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
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className="hover:text-[var(--accent-pink)] font-bold"
            >
              Quên mật khẩu?
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="hover:text-[var(--accent-pink)] font-bold"
            >
              ← Quay lại đăng nhập
            </button>
          )}
          <span className="flex items-center gap-1 text-[11px] text-[var(--accent-mint)] font-extrabold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Tự động ghi nhớ
          </span>
        </div>

        {onEnterDemo && (
          <div className="pt-2 border-t border-dashed border-[var(--border-soft)]">
            <button
              type="button"
              onClick={onEnterDemo}
              className="w-full btn-soft py-2.5 px-4 text-xs flex items-center justify-center gap-1.5 text-[var(--accent-pink)]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Dạo thử khu vườn
            </button>
          </div>
        )}

        <p className="text-[10px] text-center text-[var(--text-muted)] font-bold flex items-center justify-center gap-1">
          <Sparkles className="w-3 h-3 text-[var(--accent-amber)]" />
          Khu vườn riêng chỉ dành cho hai bạn
        </p>
      </div>
    </div>
  );
};
