import React from 'react';
import { Database, ExternalLink, Play, ShieldCheck, Smartphone } from 'lucide-react';

export const SetupGuideScreen: React.FC<{ onEnterDemo?: () => void }> = ({ onEnterDemo }) => {
  return (
    <div className="min-h-dvh px-4 py-8 flex flex-col items-center justify-center bg-[var(--bg-page)]">
      <div className="max-w-md w-full card-parchment p-6 sm:p-7 space-y-5 anim-pop">
        <div className="text-center space-y-2">
          <div className="w-18 h-18 mx-auto rounded-[24px] bg-gradient-to-br from-[#fce0e8] via-[#fff4d9] to-[#d9f0dc] border-2 border-[var(--border-soft)] shadow-[0_4px_0_var(--wood-edge)] grid place-items-center text-4xl">
            🌱
          </div>
          <h1 className="font-display text-[28px] font-extrabold tracking-tight leading-tight">
            Together Garden
          </h1>
          <p className="text-sm font-semibold text-[var(--text-secondary)]">
            Không gian tình yêu, thú cưng &amp; nông trại chung riêng tư cho hai người.
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-surface-butter)] border-2 border-[#ebd09c] dark:border-[#6e552c] p-3.5 text-xs text-[var(--text-primary)] space-y-1.5">
          <p className="font-extrabold flex items-center gap-1.5">
            <Database className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
            Trạng thái kết nối Backend: Chưa gắn khóa Supabase
          </p>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Ứng dụng sử dụng 100% backend thực (Supabase Auth + PostgreSQL + Realtime + RLS), không dùng dữ
            liệu giả. Chỉ cần kết nối dự án Supabase miễn phí của bạn là hai điện thoại chơi đồng bộ ngay.
          </p>
        </div>

        <ol className="space-y-2.5 text-xs text-[var(--text-secondary)]">
          {[
            <>
              Tạo dự án miễn phí tại <strong>supabase.com</strong> và chạy đầy đủ các file SQL (0001–0020) trong thư mục{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-soft)]">
                supabase/migrations/
              </code>
              .
            </>,
            <>
              Sao chép{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-soft)]">
                .env.example
              </code>{' '}
              thành{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-soft)]">
                .env.local
              </code>{' '}
              (hoặc khai báo trên Cloudflare Pages) với 2 biến công khai:{' '}
              <code className="font-bold">VITE_SUPABASE_URL</code> và{' '}
              <code className="font-bold">VITE_SUPABASE_ANON_KEY</code>.
            </>,
            <>
              Chạy lại{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-soft)]">
                npm run build
              </code>{' '}
              và triển khai lên Cloudflare Pages để cài PWA lên Android &amp; iPhone.
            </>,
          ].map((step, i) => (
            <li
              key={i}
              className="flex gap-2.5 p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)]"
            >
              <span className="w-6 h-6 shrink-0 rounded-full bg-[var(--accent-pink)] text-white font-black grid place-items-center shadow-[0_2px_0_var(--accent-pink-dark)]">
                {i + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>

        <div className="grid grid-cols-2 gap-2.5 text-[11px] font-extrabold">
          <div className="p-2.5 rounded-2xl bg-[var(--bg-surface-mint)] border border-[#b7e2c1] dark:border-emerald-800 text-[var(--accent-mint)] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            RLS &amp; Anti-Cheat sẵn sàng
          </div>
          <div className="p-2.5 rounded-2xl bg-[var(--bg-surface-blush)] border border-[var(--border-soft)] text-[var(--accent-pink)] flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 shrink-0" />
            PWA Android &amp; iOS
          </div>
        </div>

        {onEnterDemo && (
          <button
            type="button"
            onClick={onEnterDemo}
            className="w-full btn-primary py-3 px-4 text-sm flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            Chơi thử Khu Vườn 2D ngay (Demo cục bộ)
          </button>
        )}

        <p className="text-[11px] text-center text-[var(--text-muted)] font-semibold flex items-center justify-center gap-1">
          <ExternalLink className="w-3.5 h-3.5" />
          Xem chi tiết trong <code className="font-bold">docs/SETUP_AND_DEPLOY.md</code>
        </p>
      </div>
    </div>
  );
};
