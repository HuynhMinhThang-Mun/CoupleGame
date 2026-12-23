import React, { useEffect, useMemo, useState } from 'react';
import { Award, CalendarHeart, Check, Copy, Flame, Gift, Heart, Mail, PawPrint, Sprout } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import {
  computeDisplayPetStats,
  daysSinceDate,
  getRemainingSeconds,
  getServerUtcDateString,
  xpNeededForLevel,
} from '@/lib/serverTime';
import { getAvatarEmoji, MOOD_META } from '@/components/illustrations/GameArt';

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

  // Refresh server-UTC day rollover, ready crops/products, and pet decay every 30s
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
  const xpPct = Math.min(100, Math.round(((couple?.xp ?? 0) / xpNeed) * 100));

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
      {/* Love Counter Hero */}
      <section className="card-cozy p-5 bg-gradient-to-br from-[#ffe5ec] via-[#fff5ec] to-[#e7f6ea] dark:from-[#3d2536] dark:via-[#2c212b] dark:to-[#1f3228] relative overflow-hidden">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-pink)] flex items-center gap-1">
              <CalendarHeart className="w-3.5 h-3.5" />
              {couple?.name ?? 'Together Garden'}
            </p>
            <h1 className="text-3xl font-black tracking-tight mt-0.5">
              {loveDays} <span className="text-base font-extrabold text-[var(--text-secondary)]">ngày bên nhau</span>
            </h1>
          </div>
          <div className="flex items-center -space-x-2">
            <div className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border-2 border-white dark:border-[#3d2536] grid place-items-center text-2xl shadow-sm">
              {getAvatarEmoji(me?.profile?.avatar_key)}
            </div>
            <div className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border-2 border-white dark:border-[#3d2536] grid place-items-center text-2xl shadow-sm">
              {partner ? getAvatarEmoji(partner.profile?.avatar_key) : '➕'}
            </div>
          </div>
        </div>

        {/* Partner mood or invite hint */}
        {partner ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-surface)]/80 border border-[var(--border-soft)] text-xs">
            <span className="font-bold truncate">
              {partner.profile?.display_name ?? 'Người yêu'}:{' '}
              {partnerMood ? (
                <span className="text-[var(--text-secondary)] font-semibold">
                  {MOOD_META[partnerMood.mood_key].emoji} {MOOD_META[partnerMood.mood_key].label}
                  {partnerMood.note ? ` — "${partnerMood.note}"` : ''}
                </span>
              ) : (
                <span className="text-[var(--text-muted)] font-normal">chưa chia sẻ tâm trạng</span>
              )}
            </span>
            <button onClick={() => setActiveTab('couple')} className="text-[var(--accent-pink)] font-extrabold shrink-0">
              Nhắn
            </button>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-[var(--bg-surface)]/90 border border-[var(--border-soft)] space-y-2">
            <p className="text-xs font-bold text-[var(--text-primary)]">Chưa có người yêu tham gia không gian này</p>
            {inviteCode ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-lg font-black tracking-[0.25em] text-[var(--accent-pink)]">
                    {inviteCode}
                  </span>
                  <button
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
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span>
                    {inviteExpiresAt
                      ? `Hết hạn lúc ${new Date(inviteExpiresAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Có hiệu lực trong 15 phút'}
                  </span>
                  <button
                    onClick={() => void handleGenInvite()}
                    disabled={inviteLoading}
                    className="font-bold text-[var(--accent-pink)] disabled:opacity-50"
                  >
                    {inviteLoading ? 'Đang tạo...' : 'Đổi mã mới'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => void handleGenInvite()}
                disabled={inviteLoading}
                className="btn-primary px-3.5 py-2 text-xs disabled:opacity-60"
              >
                {inviteLoading ? 'Đang sinh mã...' : 'Sinh mã ghép đôi 6 chữ số'}
              </button>
            )}
            {inviteError && (
              <p role="alert" className="text-[11px] font-semibold text-rose-600 dark:text-rose-300 leading-snug">
                {inviteError}
              </p>
            )}
          </div>
        )}

        {/* Couple XP & Daily Check-in */}
        <div className="mt-3.5 flex items-center gap-3">
          <div className="flex-1">
            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
              <span>Cấp {couple?.level ?? 1}</span>
              <span className="text-[var(--text-secondary)]">
                {couple?.xp ?? 0}/{xpNeed} XP
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/70 dark:bg-black/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f27c9c] to-[#f6b15c] transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          <button
            onClick={() => void dailyCheckIn()}
            disabled={checkedInToday || Boolean(pendingKeys.checkin)}
            className={`px-3 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1 shrink-0 ${
              checkedInToday
                ? 'bg-[var(--accent-mint-soft)] text-[var(--accent-mint)]'
                : 'btn-primary'
            }`}
          >
            {checkedInToday ? (
              <>
                <Flame className="w-3.5 h-3.5" />
                {couple?.streak_count ?? 1} ngày
              </>
            ) : (
              <>
                <Gift className="w-3.5 h-3.5" />
                Điểm danh
              </>
            )}
          </button>
        </div>
      </section>

      {/* Quick Action Overview */}
      <section className="grid grid-cols-3 gap-2.5">
        <button onClick={() => setActiveTab('pet')} className="card-cozy p-3 text-left space-y-1.5 active:scale-95 transition-transform">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-pink-soft)] text-[var(--accent-pink)] grid place-items-center">
            <PawPrint className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-[var(--text-muted)]">Thú cưng</p>
          <p className="text-[11px] font-extrabold leading-tight">
            {mainPet ? `${mainPet.name} (${petStats?.hunger ?? 0}%)` : 'Nhận nuôi'}
          </p>
        </button>

        <button onClick={() => setActiveTab('farm')} className="card-cozy p-3 text-left space-y-1.5 active:scale-95 transition-transform">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-mint-soft)] text-[var(--accent-mint)] grid place-items-center">
            <Sprout className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-[var(--text-muted)]">Nông trại</p>
          <p className="text-xs font-extrabold truncate">
            {readyCrops + readyProducts > 0 ? `${readyCrops + readyProducts} chờ thu hoạch` : 'Đang lớn'}
          </p>
        </button>

        <button onClick={() => setActiveTab('couple')} className="card-cozy p-3 text-left space-y-1.5 active:scale-95 transition-transform">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] grid place-items-center">
            <Mail className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-bold text-[var(--text-muted)]">Hộp thư</p>
          <p className="text-xs font-extrabold truncate">
            {unreadLetters > 0 ? `${unreadLetters} thư mới` : `${messages.length} thư`}
          </p>
        </button>
      </section>

      {/* Daily & Shared Missions */}
      <section className="card-cozy p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <Heart className="w-4 h-4 text-[var(--accent-pink)]" />
            Nhiệm vụ chung
          </h2>
          <span className="text-[11px] font-bold text-[var(--text-muted)]">Chuỗi {couple?.streak_count ?? 0} ngày</span>
        </div>

        <div className="space-y-2.5">
          {missions.map((m) => {
            const done = m.progress >= m.target;
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            return (
              <div
                key={m.id}
                className="p-3 rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-soft)] flex items-center gap-3"
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--accent-pink)]">
                      {m.scope === 'weekly' ? 'Tuần' : m.scope === 'shared' ? 'Đôi' : 'Ngày'}
                    </span>
                    <p className="text-xs font-extrabold truncate">{m.title_vi}</p>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-mint)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                    {m.progress}/{m.target} • Thưởng {m.reward_coins} xu, {m.reward_hearts} tim
                  </p>
                </div>

                {m.claimed ? (
                  <span className="text-[11px] font-extrabold text-[var(--accent-mint)] px-2.5 py-1 rounded-xl bg-[var(--accent-mint-soft)]">
                    Đã nhận
                  </span>
                ) : (
                  <button
                    disabled={!done || Boolean(pendingKeys[`mission:${m.id}`])}
                    onClick={() => void claimMission(m.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ${
                      done ? 'btn-primary' : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    Nhận
                  </button>
                )}
              </div>
            );
          })}
          {missions.length === 0 && (
            <p className="text-xs text-center text-[var(--text-muted)] py-3">
              Chưa có nhiệm vụ hôm nay. Hãy đồng bộ lại nhé!
            </p>
          )}
        </div>
      </section>

      {/* Achievements */}
      {achievements.length > 0 && (
        <section className="card-cozy p-4 space-y-2.5">
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[var(--accent-amber)]" />
            Thành tích đã mở khóa ({achievements.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {achievements.map((a) => (
              <div
                key={a.id}
                className="p-3 rounded-2xl bg-[var(--bg-surface-butter)] border border-[var(--border-soft)]"
              >
                <p className="text-xs font-extrabold truncate">🏆 {a.title_vi}</p>
                <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">{a.description_vi}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
