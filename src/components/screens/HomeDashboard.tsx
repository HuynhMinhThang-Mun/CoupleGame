import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarHeart,
  Check,
  Copy,
  Flame,
  Gift,
  Heart,
  Mail,
  PawPrint,
  Sprout,
  Trees,
} from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import {
  computeDisplayPetStats,
  daysSinceDate,
  getRemainingSeconds,
  getServerUtcDateString,
  xpNeededForLevel,
} from '@/lib/serverTime';
import { getAvatarEmoji, MOOD_META } from '@/components/illustrations/GameArt';
import { EmptyState, ProgressMeter } from '@/components/common/StorybookUI';

export const HomeDashboard: React.FC = () => {
  const user = useGameStore((s) => s.user);
  const couple = useGameStore((s) => s.couple);
  const members = useGameStore((s) => s.members);
  const pets = useGameStore((s) => s.pets);
  const farmPlots = useGameStore((s) => s.farmPlots);
  const farmAnimals = useGameStore((s) => s.farmAnimals);
  const moods = useGameStore((s) => s.moods);
  const messages = useGameStore((s) => s.messages);
  const missions = useGameStore((s) => s.missions);
  const achievements = useGameStore((s) => s.achievements);
  const pendingKeys = useGameStore((s) => s.pendingKeys);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const dailyCheckIn = useGameStore((s) => s.dailyCheckIn);
  const claimMission = useGameStore((s) => s.claimMission);
  const generateInviteCode = useGameStore((s) => s.generateInviteCode);

  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteExpiresAt, setInviteExpiresAt] = useState<string | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const loveDays = useMemo(() => daysSinceDate(couple?.love_start_date), [couple?.love_start_date, tick]);
  const readyCrops = useMemo(
    () => farmPlots.filter((p) => p.crop_id && getRemainingSeconds(p.ready_at) === 0).length,
    [farmPlots, tick]
  );
  const readyProducts = useMemo(
    () => farmAnimals.filter((a) => a.product_ready_at && getRemainingSeconds(a.product_ready_at) === 0).length,
    [farmAnimals, tick]
  );
  const unreadLetters = useMemo(
    () => messages.filter((m) => !m.is_read && m.sender_id !== user?.id).length,
    [messages, user?.id]
  );

  const me = members.find((m) => m.user_id === user?.id);
  const partner = members.find((m) => m.user_id !== user?.id);
  const partnerMood = moods.find((m) => m.user_id === partner?.user_id);
  const mainPet = pets[0];
  const petStats = mainPet ? computeDisplayPetStats(mainPet) : null;

  const todayUtc = getServerUtcDateString();
  void tick;
  const checkedInToday = couple?.last_streak_date === todayUtc;
  const xpNeed = xpNeededForLevel(couple?.level ?? 1);
  const doneMissionsCount = missions.filter((m) => m.claimed || m.progress >= m.target).length;

  const handleGenInvite = async () => {
    if (inviteLoading) return;
    setInviteLoading(true);
    setInviteError(null);
    try {
      const res = await generateInviteCode();
      if (res.ok && res.code) {
        setInviteCode(res.code);
        setInviteExpiresAt(res.expiresAt ?? null);
      } else {
        setInviteError(res.error ?? 'Không thể sinh mã ghép đôi lúc này. Vui lòng thử lại.');
      }
    } finally {
      setInviteLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-3.5 safe-px pt-3 tg-page-pb space-y-4">
      {/* Love Counter Storybook Hero */}
      <section className="card-parchment p-5 bg-gradient-to-br from-[#fce5ec] via-[#fff6e9] to-[#e6f5e6] dark:from-[#3e2636] dark:via-[#2c2228] dark:to-[#1f3328] relative overflow-hidden">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-pink)] flex items-center gap-1">
              <CalendarHeart className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{couple?.name ?? 'Together Garden'}</span>
            </p>
            <h1 className="font-display text-4xl font-extrabold tracking-tight mt-0.5 leading-none tabular-nums">
              {loveDays}{' '}
              <span className="text-base font-extrabold text-[var(--text-secondary)]">
                ngày bên nhau
              </span>
            </h1>
          </div>
          <div className="flex items-center -space-x-2.5 shrink-0">
            <div className="w-12 h-12 rounded-full bg-[var(--bg-surface)] border-2 border-[var(--border-soft)] grid place-items-center text-2xl shadow-[0_3px_0_var(--wood-edge)]">
              {getAvatarEmoji(me?.profile?.avatar_key)}
            </div>
            <div className="w-12 h-12 rounded-full bg-[var(--bg-surface)] border-2 border-[var(--border-soft)] grid place-items-center text-2xl shadow-[0_3px_0_var(--wood-edge)]">
              {partner ? getAvatarEmoji(partner.profile?.avatar_key) : '➕'}
            </div>
          </div>
        </div>

        {/* Partner mood or invite hint */}
        {partner ? (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface)]/85 border border-[var(--border-soft)] text-xs shadow-sm">
            <span className="font-extrabold truncate">
              {partner.profile?.display_name ?? 'Người yêu'}:{' '}
              {partnerMood ? (
                <span className="text-[var(--text-secondary)] font-bold">
                  {MOOD_META[partnerMood.mood_key].emoji} {MOOD_META[partnerMood.mood_key].label}
                  {partnerMood.note ? ` — "${partnerMood.note}"` : ''}
                </span>
              ) : (
                <span className="text-[var(--text-muted)] font-semibold">chưa chia sẻ tâm trạng</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('couple')}
              className="btn-soft px-2.5 py-1 text-[11px] text-[var(--accent-pink)] shrink-0"
            >
              Nhắn
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)]/92 border border-[var(--border-soft)] space-y-2">
            <p className="text-xs font-extrabold text-[var(--text-primary)]">
              Chưa có người yêu tham gia không gian này
            </p>
            {inviteCode ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xl font-black tracking-[0.25em] text-[var(--accent-pink)] tabular-nums">
                    {inviteCode}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard?.writeText(inviteCode);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      } catch {
                        setInviteError('Không thể tự sao chép, vui lòng chép mã thủ công.');
                      }
                    }}
                    className="btn-soft px-3 py-1.5 text-xs inline-flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[var(--accent-mint)]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-[var(--text-muted)]">
                  <span>
                    {inviteExpiresAt
                      ? `Hết hạn lúc ${new Date(inviteExpiresAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Có hiệu lực trong 15 phút'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleGenInvite()}
                    disabled={inviteLoading}
                    className="font-extrabold text-[var(--accent-pink)] disabled:opacity-50"
                  >
                    {inviteLoading ? 'Đang tạo...' : 'Đổi mã mới'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleGenInvite()}
                disabled={inviteLoading}
                className="btn-primary px-3.5 py-2 text-xs disabled:opacity-60"
              >
                {inviteLoading ? 'Đang sinh mã...' : 'Sinh mã ghép đôi 6 chữ số'}
              </button>
            )}
            {inviteError && (
              <p role="alert" className="text-[11px] font-bold text-rose-600 dark:text-rose-300 leading-snug">
                {inviteError}
              </p>
            )}
          </div>
        )}

        {/* Couple XP & Daily Check-in */}
        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-extrabold tabular-nums">
              <span className="font-display text-xs">Cấp {couple?.level ?? 1}</span>
              <span className="text-[var(--text-secondary)]">
                {couple?.xp ?? 0}/{xpNeed} XP
              </span>
            </div>
            <ProgressMeter
              value={couple?.xp ?? 0}
              max={xpNeed}
              trackClass="bg-white/75 dark:bg-black/25"
            />
          </div>

          <button
            type="button"
            onClick={() => void dailyCheckIn()}
            disabled={checkedInToday || Boolean(pendingKeys.checkin)}
            className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 ${
              checkedInToday
                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] border border-[#b7e2c1] dark:border-emerald-800'
                : 'btn-primary'
            }`}
          >
            {checkedInToday ? (
              <>
                <Flame className="w-3.5 h-3.5" />
                <span className="tabular-nums">{couple?.streak_count ?? 1} ngày</span>
              </>
            ) : (
              <>
                <Gift className="w-3.5 h-3.5" />
                Điểm danh
              </>
            )}
          </button>
        </div>

        {/* Direct 1-tap enter 2D Garden */}
        <button
          type="button"
          onClick={() => setActiveTab('world')}
          className="mt-3 w-full btn-mint py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
        >
          <Trees className="w-4 h-4" />
          Ra khu vườn 2D ngay
        </button>
      </section>

      {/* Quick Action Overview */}
      <section className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveTab('pet')}
          className="card-cozy p-3 text-left space-y-1 active:translate-y-[2px] transition-transform min-w-0"
        >
          <div className="w-9 h-9 rounded-2xl bg-[var(--accent-pink-soft)] border border-[var(--border-soft)] text-[var(--accent-pink)] grid place-items-center">
            <PawPrint className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-[var(--text-muted)]">Thú cưng</p>
          <p className="text-xs font-extrabold leading-tight truncate">
            {mainPet ? mainPet.name : 'Nhận nuôi'}
          </p>
          {mainPet && (
            <p className="text-[10px] font-bold text-[var(--accent-pink)] leading-none tabular-nums">
              No {petStats?.hunger ?? 0}%
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('farm')}
          className="card-cozy p-3 text-left space-y-1.5 active:translate-y-[2px] transition-transform"
        >
          <div className="w-9 h-9 rounded-2xl bg-[var(--accent-mint-soft)] border border-[var(--border-soft)] text-[var(--accent-mint)] grid place-items-center">
            <Sprout className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-[var(--text-muted)]">Nông trại</p>
          <p
            className={`text-xs font-extrabold leading-tight truncate tabular-nums ${
              readyCrops + readyProducts > 0 ? 'text-[var(--accent-mint)]' : ''
            }`}
          >
            {readyCrops + readyProducts > 0 ? `${readyCrops + readyProducts} chờ thu` : 'Đang lớn'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('couple')}
          className="card-cozy p-3 text-left space-y-1.5 active:translate-y-[2px] transition-transform"
        >
          <div className="w-9 h-9 rounded-2xl bg-[var(--accent-amber-soft)] border border-[var(--border-soft)] text-[var(--accent-amber)] grid place-items-center">
            <Mail className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-[var(--text-muted)]">Hộp thư</p>
          <p
            className={`text-xs font-extrabold leading-tight truncate tabular-nums ${
              unreadLetters > 0 ? 'text-[var(--accent-pink)]' : ''
            }`}
          >
            {unreadLetters > 0 ? `${unreadLetters} thư mới` : `${messages.length} thư`}
          </p>
        </button>
      </section>

      {/* Daily & Shared Missions */}
      <section className="card-cozy p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold flex items-center gap-1.5">
            <Heart className="w-4 h-4 text-[var(--accent-pink)] fill-current" />
            Nhiệm vụ chung
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] text-[10.5px] font-extrabold text-[var(--text-secondary)] tabular-nums">
            {doneMissionsCount}/{missions.length} • Chuỗi {couple?.streak_count ?? 0}d
          </span>
        </div>

        <div className="space-y-2.5">
          {missions.map((m) => {
            const done = m.progress >= m.target;
            return (
              <div
                key={m.id}
                className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center gap-3"
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-md border ${
                        m.scope === 'shared'
                          ? 'bg-[var(--bg-surface-blush)] text-[var(--accent-pink)] border-[var(--border-soft)]'
                          : m.scope === 'weekly'
                            ? 'bg-[var(--bg-surface-butter)] text-[var(--accent-amber)] border-[var(--border-soft)]'
                            : 'bg-[var(--bg-surface-mint)] text-[var(--accent-mint)] border-[var(--border-soft)]'
                      }`}
                    >
                      {m.scope === 'weekly' ? 'Tuần' : m.scope === 'shared' ? 'Đôi' : 'Ngày'}
                    </span>
                    <p className="text-xs font-extrabold truncate">{m.title_vi}</p>
                  </div>
                  <ProgressMeter
                    value={m.progress}
                    max={m.target}
                    heightClass="h-2"
                    colorClass="bg-[var(--accent-mint)]"
                    trackClass="bg-[var(--bg-surface)]"
                  />
                  <p className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">
                    {m.progress}/{m.target} • Thưởng {m.reward_coins} xu, {m.reward_hearts} tim
                  </p>
                </div>

                {m.claimed ? (
                  <span className="text-[11px] font-extrabold text-[var(--accent-mint)] px-2.5 py-1.5 rounded-xl bg-[var(--accent-mint-soft)] border border-[#b7e2c1] dark:border-emerald-800 shrink-0">
                    Đã nhận
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!done || Boolean(pendingKeys[`mission:${m.id}`])}
                    onClick={() => void claimMission(m.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${
                      done
                        ? 'btn-primary'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-soft)] text-[var(--text-muted)]'
                    }`}
                  >
                    Nhận
                  </button>
                )}
              </div>
            );
          })}
          {missions.length === 0 && (
            <EmptyState
              emoji="📜"
              title="Chưa có nhiệm vụ hôm nay"
              description="Hãy đồng bộ lại để nhận nhiệm vụ mới cho cả hai nhé!"
            />
          )}
        </div>
      </section>

      {/* Achievements */}
      {achievements.length > 0 && (
        <section className="card-cozy p-4 space-y-2.5">
          <h2 className="font-display text-base font-extrabold flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[var(--accent-amber)]" />
            Thành tích đã mở khóa ({achievements.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {achievements.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[#ebd09c] dark:border-[#6e552c]"
              >
                <p className="text-xs font-extrabold leading-tight">🏆 {a.title_vi}</p>
                <p className="text-[10px] text-[var(--text-secondary)] mt-1 leading-snug">
                  {a.description_vi}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
