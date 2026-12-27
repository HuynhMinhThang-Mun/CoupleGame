import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { getAffordability } from '@/game/core/economyConfig';

export interface ModalSheetProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  stopCanvasEvents?: React.HTMLAttributes<HTMLDivElement>;
}

const SIZE_MAP: Record<NonNullable<ModalSheetProps['size']>, string> = {
  xs: 'max-w-xs',
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

/**
 * Composable Storybook bottom-sheet (mobile portrait) / centered dialog (desktop & landscape).
 * Handles Escape key, backdrop click dismiss, drag handle, and WCAG dialog semantics.
 */
export const ModalSheet: React.FC<ModalSheetProps> = ({
  title,
  subtitle,
  onClose,
  closeLabel = 'Đóng',
  size = 'sm',
  headerRight,
  footer,
  children,
  className = '',
  stopCanvasEvents,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      {...stopCanvasEvents}
      className="tg-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${SIZE_MAP[size]} card-cozy p-4 sm:p-5 anim-pop tg-modal-panel ${className}`}>
        <div className="tg-modal-handle" aria-hidden="true" />
        <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-[var(--border-soft)] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold leading-tight text-[var(--text-primary)] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] font-bold text-[var(--text-secondary)] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="w-8 h-8 rounded-full grid place-items-center bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-3">{children}</div>
        {footer && (
          <div className="pt-3 mt-3 border-t border-[var(--border-soft)] shrink-0">{footer}</div>
        )}
      </div>
    </div>
  );
};

export interface SegmentedTabItem<T extends string> {
  key: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  accent = 'pink',
}: {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  accent?: 'pink' | 'mint';
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="tg-tab-rail flex gap-1 overflow-x-auto no-scrollbar"
    >
      {items.map(({ key, label, icon: Icon, badge }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={`flex-1 shrink-0 min-h-[38px] px-2.5 py-1.5 rounded-[14px] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
              active
                ? accent === 'mint'
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-mint)] border border-[var(--border-soft)] shadow-[0_2px_0_rgba(196,165,134,0.35)]'
                  : 'tg-tab-active'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
            <span>{label}</span>
            {typeof badge === 'number' && badge > 0 && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent-pink)] text-white text-[9px] font-black grid place-items-center tabular-nums">
                {badge > 99 ? '99+' : badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const EmptyState: React.FC<{
  emoji: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ emoji, title, description, action }) => (
  <div className="text-center py-8 px-4 rounded-2xl bg-[var(--bg-surface-soft)]/70 border border-dashed border-[var(--border-soft)] space-y-2">
    <div className="text-3xl anim-float inline-block" aria-hidden="true">
      {emoji}
    </div>
    <p className="font-display text-sm font-extrabold text-[var(--text-primary)]">{title}</p>
    {description && (
      <p className="text-xs text-[var(--text-secondary)] max-w-[260px] mx-auto leading-relaxed">
        {description}
      </p>
    )}
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const ProgressMeter: React.FC<{
  value: number;
  max: number;
  colorClass?: string;
  styleColor?: string;
  heightClass?: string;
  trackClass?: string;
}> = ({
  value,
  max,
  colorClass = 'bg-gradient-to-r from-[#ee6b8e] to-[#f3ae52]',
  styleColor,
  heightClass = 'h-2.5',
  trackClass = 'bg-[var(--bg-surface-soft)]',
}) => {
  const pct = Math.max(0, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
  return (
    <div className={`w-full ${heightClass} rounded-full ${trackClass} border border-[var(--border-soft)]/60 overflow-hidden`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${styleColor ? '' : colorClass}`}
        style={{ width: `${pct}%`, ...(styleColor ? { backgroundColor: styleColor } : {}) }}
      />
    </div>
  );
};

export interface AffordButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  coins: number;
  cost: number;
  label: React.ReactNode;
  missingLabel?: (missing: number) => React.ReactNode;
  variant?: 'primary' | 'mint' | 'soft';
  showMissingInline?: boolean;
}

/**
 * Unified purchase/upgrade button that consistently renders muted disabled state
 * and shortage feedback ("Thiếu X xu") whenever coins < cost.
 */
export const AffordButton: React.FC<AffordButtonProps> = ({
  coins,
  cost,
  label,
  missingLabel,
  variant = 'primary',
  showMissingInline = true,
  disabled,
  className = '',
  title,
  ...rest
}) => {
  const { canAfford, missing } = getAffordability(coins, cost);
  const isDisabled = Boolean(disabled) || !canAfford;
  const activeClass = variant === 'mint' ? 'btn-mint' : variant === 'soft' ? 'btn-soft' : 'btn-primary';
  const resolvedClass = !canAfford || isDisabled ? 'btn-soft opacity-65' : activeClass;
  const resolvedTitle = !canAfford ? (title ?? `Thiếu ${missing} xu`) : title;

  return (
    <button
      type="button"
      disabled={isDisabled}
      title={resolvedTitle}
      className={`${resolvedClass} tabular-nums ${className}`}
      {...rest}
    >
      {!canAfford && showMissingInline ? (
        missingLabel ? (
          missingLabel(missing)
        ) : (
          <span className="inline-flex flex-col items-center leading-tight">
            <span>{label}</span>
            <span className="text-[9.5px] font-bold text-[var(--text-muted)]">Thiếu {missing} xu</span>
          </span>
        )
      ) : (
        label
      )}
    </button>
  );
};
