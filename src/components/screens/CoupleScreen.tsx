import React, { useEffect, useState } from 'react';
import { BookHeart, Gamepad2, HelpCircle, Lock, Mail, Send, Trash2 } from 'lucide-react';
import { useGameStore } from '@/stores/useGameStore';
import { getAvatarEmoji, MOOD_META } from '@/components/illustrations/GameArt';
import { EmptyState } from '@/components/common/StorybookUI';
import { getLocalDateString } from '@/lib/serverTime';
import type { MoodKey } from '@/types/game';

type CoupleSubTab = 'mailbox' | 'diary' | 'questions' | 'minigame';

const STAMPS = ['💕', '🌸', '🍓', '🌙', '☕', '🐻'];

export const CoupleScreen: React.FC = () => {
  const user = useGameStore((s) => s.user);
  const members = useGameStore((s) => s.members);
  const moods = useGameStore((s) => s.moods);
  const messages = useGameStore((s) => s.messages);
  const diaries = useGameStore((s) => s.diaries);
  const questions = useGameStore((s) => s.questions);
  const questionAnswers = useGameStore((s) => s.questionAnswers);

  const setMood = useGameStore((s) => s.setMood);
  const sendLoveMessage = useGameStore((s) => s.sendLoveMessage);
  const markMessagesRead = useGameStore((s) => s.markMessagesRead);
  const notificationNavRequest = useGameStore((s) => s.notificationNavRequest);
  const clearNotificationNavRequest = useGameStore((s) => s.clearNotificationNavRequest);
  const createDiary = useGameStore((s) => s.createDiary);
  const deleteDiary = useGameStore((s) => s.deleteDiary);
  const answerQuestion = useGameStore((s) => s.answerQuestion);
  const startMinigameSession = useGameStore((s) => s.startMinigameSession);
  const flipMemoryPair = useGameStore((s) => s.flipMemoryPair);
  const online = useGameStore((s) => s.online);

  const [subTab, setSubTab] = useState<CoupleSubTab>('mailbox');
  const [moodNote, setMoodNote] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [stamp, setStamp] = useState(STAMPS[0]!);
  const [sendingMsg, setSendingMsg] = useState(false);

  const [dTitle, setDTitle] = useState('');
  const [dContent, setDContent] = useState('');
  const [dDate, setDDate] = useState(() => getLocalDateString());
  const [savingDiary, setSavingDiary] = useState(false);

  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [answeringId, setAnsweringId] = useState<string | null>(null);

  const [cards, setCards] = useState<{ id: number; icon: string | null; flipped: boolean; matched: boolean }[]>([]);
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [gameDone, setGameDone] = useState(false);
  const [rewardConfirmed, setRewardConfirmed] = useState<boolean | null>(null);
  const [awardedCoins, setAwardedCoins] = useState<number | null>(null);
  const [gameSessionId, setGameSessionId] = useState<string | null>(null);
  const [gameLoading, setGameLoading] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [playsRemaining, setPlaysRemaining] = useState<number | null>(null);
  const [flipBusy, setFlipBusy] = useState(false);
  const flipTimeoutRef = React.useRef<number | null>(null);

  const clearFlipTimer = () => {
    if (flipTimeoutRef.current !== null) {
      window.clearTimeout(flipTimeoutRef.current);
      flipTimeoutRef.current = null;
    }
  };

  useEffect(() => () => clearFlipTimer(), []);

  useEffect(() => {
    if (subTab === 'mailbox') {
      void markMessagesRead();
    }
  }, [subTab, markMessagesRead]);

  useEffect(() => {
    if (!notificationNavRequest || notificationNavRequest.tab !== 'couple') return;
    if (notificationNavRequest.subTab) {
      setSubTab(notificationNavRequest.subTab);
    }
    clearNotificationNavRequest();
  }, [notificationNavRequest, clearNotificationNavRequest]);

  const startMemoryGame = async () => {
    clearFlipTimer();
    setGameLoading(true);
    setGameError(null);
    setFlippedIds([]);
    setMoves(0);
    setGameDone(false);
    setRewardConfirmed(null);
    setAwardedCoins(null);
    setFlipBusy(false);
    try {
      const res = await startMinigameSession('memory_match');
      if (!res.ok || !res.sessionId) {
        setGameSessionId(null);
        setCards([]);
        setGameError(res.error ?? 'Cần kết nối mạng để bắt đầu ván mới.');
        return;
      }
      const count = res.cardCount && res.cardCount > 0 ? res.cardCount : 12;
      setGameSessionId(res.sessionId);
      setPlaysRemaining(res.rewardPlaysRemaining ?? null);
      setCards(
        Array.from({ length: count }, (_, idx) => ({
          id: idx,
          icon: null,
          flipped: false,
          matched: false,
        }))
      );
    } finally {
      setGameLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'minigame' && !gameSessionId && !gameLoading && !gameError && online) {
      void startMemoryGame();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, online]);

  const handleFlip = async (id: number) => {
    if (!gameSessionId || flipBusy || gameDone || flippedIds.length >= 2) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.flipped || card.matched) return;

    const nextFlipped = [...flippedIds, id];
    setFlippedIds(nextFlipped);
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, flipped: true } : c)));

    if (nextFlipped.length === 2) {
      const [firstId, secondId] = nextFlipped as [number, number];
      setFlipBusy(true);
      const res = await flipMemoryPair(gameSessionId, firstId, secondId);
      if (!res.ok) {
        setCards((prev) =>
          prev.map((c) =>
            c.id === firstId || c.id === secondId ? { ...c, flipped: false, icon: c.matched ? c.icon : null } : c
          )
        );
        setFlippedIds([]);
        setFlipBusy(false);
        return;
      }

      setMoves(res.movesCount ?? moves + 1);
      setCards((prev) =>
        prev.map((c) => {
          if (c.id === firstId) return { ...c, icon: res.firstIcon ?? null, flipped: true, matched: Boolean(res.matched) };
          if (c.id === secondId) return { ...c, icon: res.secondIcon ?? null, flipped: true, matched: Boolean(res.matched) };
          return c;
        })
      );

      if (res.matched) {
        setFlippedIds([]);
        setFlipBusy(false);
        if (res.completed) {
          setGameDone(true);
          setRewardConfirmed(true);
          setAwardedCoins(res.coinsAwarded ?? 0);
          setPlaysRemaining((prev) => (prev !== null && (res.coinsAwarded ?? 0) > 0 ? Math.max(0, prev - 1) : prev));
        }
      } else {
        clearFlipTimer();
        flipTimeoutRef.current = window.setTimeout(() => {
          flipTimeoutRef.current = null;
          setCards((prev) =>
            prev.map((c) =>
              c.id === firstId || c.id === secondId ? { ...c, flipped: false, icon: null } : c
            )
          );
          setFlippedIds([]);
          setFlipBusy(false);
        }, 680);
      }
    }
  };

  const myMood = moods.find((m) => m.user_id === user?.id);
  const partner = members.find((m) => m.user_id !== user?.id);
  const partnerMood = moods.find((m) => m.user_id === partner?.user_id);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim() || sendingMsg) return;
    setSendingMsg(true);
    try {
      const ok = await sendLoveMessage(msgBody, stamp);
      if (ok) setMsgBody('');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAddDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dTitle.trim() || !dContent.trim() || savingDiary) return;
    setSavingDiary(true);
    try {
      const ok = await createDiary({
        title: dTitle.trim(),
        content: dContent.trim(),
        mood_key: myMood?.mood_key ?? 'happy',
        memory_date: dDate,
      });
      if (ok) {
        setDTitle('');
        setDContent('');
      }
    } finally {
      setSavingDiary(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-3.5 safe-px pt-3 tg-page-pb space-y-4">
      {/* Sub-tabs — stays single-row on desktop */}
      <div className="flex flex-wrap sm:flex-nowrap gap-1.5 sm:justify-center pb-0.5">
        {(
          [
            { key: 'mailbox', label: 'Tâm trạng & Thư', icon: Mail },
            { key: 'diary', label: 'Nhật ký', icon: BookHeart },
            { key: 'questions', label: 'Hỏi đáp đôi', icon: HelpCircle },
            { key: 'minigame', label: 'Mini-game', icon: Gamepad2 },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            type="button"
            key={key}
            onClick={() => setSubTab(key)}
            className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-extrabold border-2 inline-flex items-center gap-1.5 transition-all ${
              subTab === key
                ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] text-[var(--accent-pink)] shadow-[0_2px_0_rgba(217,79,117,0.28)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-soft)] text-[var(--text-secondary)] shadow-[0_2px_0_var(--wood-edge)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* MAILBOX & MOOD */}
      {subTab === 'mailbox' && (
        <div className="space-y-4">
          <section className="card-cozy p-4 space-y-3">
            <h2 className="font-display text-base font-extrabold">Tâm trạng hôm nay</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-blush)] border border-[var(--border-soft)]">
                <p className="font-bold text-[var(--text-muted)]">Bạn</p>
                <p className="font-extrabold mt-0.5">
                  {myMood ? `${MOOD_META[myMood.mood_key].emoji} ${MOOD_META[myMood.mood_key].label}` : 'Chưa chọn'}
                </p>
                {myMood?.note && (
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 italic">"{myMood.note}"</p>
                )}
              </div>
              <div className="p-3 rounded-2xl bg-[var(--bg-surface-mint)] border border-[#b7e2c1] dark:border-emerald-800">
                <p className="font-bold text-[var(--text-muted)]">{partner?.profile?.display_name ?? 'Người yêu'}</p>
                <p className="font-extrabold mt-0.5">
                  {partnerMood
                    ? `${MOOD_META[partnerMood.mood_key].emoji} ${MOOD_META[partnerMood.mood_key].label}`
                    : 'Đang chờ'}
                </p>
                {partnerMood?.note && (
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 italic">"{partnerMood.note}"</p>
                )}
              </div>
            </div>
            <input
              type="text"
              maxLength={100}
              value={moodNote}
              onChange={(e) => setMoodNote(e.target.value)}
              placeholder="Ghi chú ngắn (tùy chọn)..."
              className="tg-input w-full px-3.5 py-2 text-xs font-semibold"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {(Object.keys(MOOD_META) as MoodKey[]).map((mk) => (
                <button
                  type="button"
                  key={mk}
                  onClick={() => void setMood(mk, moodNote)}
                  className={`p-2 rounded-2xl border-2 text-[11px] font-extrabold flex flex-col items-center gap-0.5 transition-all active:scale-95 ${
                    myMood?.mood_key === mk
                      ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] shadow-[0_2px_0_rgba(217,79,117,0.28)]'
                      : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]/70'
                  }`}
                >
                  <span className="text-lg">{MOOD_META[mk].emoji}</span>
                  <span className="truncate w-full text-center">{MOOD_META[mk].label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card-parchment p-4 space-y-3">
            <h2 className="font-display text-base font-extrabold">Hộp thư yêu thương 💌</h2>
            <form onSubmit={handleSendMessage} className="space-y-2.5">
              <div className="flex gap-1.5">
                {STAMPS.map((st) => (
                  <button
                    type="button"
                    key={st}
                    onClick={() => setStamp(st)}
                    aria-label={`Con dấu ${st}`}
                    aria-pressed={stamp === st}
                    className={`w-9 h-9 rounded-2xl text-base grid place-items-center border-2 transition-all ${
                      stamp === st
                        ? 'bg-[var(--accent-pink-soft)] border-[var(--accent-pink)] scale-105'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-soft)]/70'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={1000}
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="Viết vài lời ngọt ngào..."
                  className="tg-input flex-1 px-3.5 py-2.5 text-xs font-semibold"
                />
                <button
                  type="submit"
                  disabled={sendingMsg}
                  className="btn-primary px-4 py-2.5 grid place-items-center disabled:opacity-50"
                  aria-label="Gửi thư"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {messages.map((m) => {
                const mine = m.sender_id === user?.id;
                const sender = members.find((mb) => mb.user_id === m.sender_id);
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-2xl text-xs space-y-1 border-2 ${
                      mine
                        ? 'bg-[var(--bg-surface-blush)] border-[var(--border-soft)] ml-6 rounded-br-md'
                        : 'bg-[var(--bg-surface-mint)] border-[#b7e2c1] dark:border-emerald-800 mr-6 rounded-bl-md'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] font-extrabold">
                      <span>
                        {m.stamp} {getAvatarEmoji(sender?.profile?.avatar_key)}{' '}
                        {mine ? 'Bạn' : sender?.profile?.display_name ?? 'Người yêu'}
                      </span>
                      <span className="tabular-nums">
                        {new Date(m.created_at).toLocaleString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[var(--text-primary)] font-semibold leading-relaxed whitespace-pre-wrap">
                      {m.body}
                    </p>
                  </div>
                );
              })}
              {messages.length === 0 && (
                <EmptyState
                  emoji="💌"
                  title="Chưa có lá thư nào"
                  description="Gửi lời nhắn đầu tiên cho người ấy nhé!"
                />
              )}
            </div>
          </section>
        </div>
      )}

      {/* DIARY */}
      {subTab === 'diary' && (
        <div className="space-y-4">
          <form onSubmit={handleAddDiary} className="card-parchment p-4 space-y-2.5">
            <h2 className="font-display text-base font-extrabold">Viết nhật ký chung 📔</h2>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                maxLength={100}
                value={dTitle}
                onChange={(e) => setDTitle(e.target.value)}
                placeholder="Tiêu đề kỷ niệm..."
                className="tg-input col-span-2 px-3 py-2 text-xs font-bold"
              />
              <input
                type="date"
                value={dDate}
                onChange={(e) => setDDate(e.target.value)}
                className="tg-input px-2 py-2 text-[11px] font-bold"
              />
            </div>
            <textarea
              required
              rows={3}
              maxLength={4000}
              value={dContent}
              onChange={(e) => setDContent(e.target.value)}
              placeholder="Ghi lại khoảnh khắc đáng nhớ của hai đứa..."
              className="tg-input w-full px-3 py-2 text-xs font-semibold resize-none"
            />
            <button type="submit" disabled={savingDiary} className="w-full btn-primary py-2.5 text-xs disabled:opacity-50">
              {savingDiary ? 'Đang lưu...' : 'Lưu kỷ niệm'}
            </button>
          </form>

          <div className="space-y-2.5">
            {diaries.map((d) => (
              <article key={d.id} className="card-parchment p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-extrabold leading-tight">{d.title}</h3>
                    <p className="text-[10.5px] text-[var(--text-muted)] font-bold tabular-nums">{d.memory_date}</p>
                  </div>
                  {d.author_id === user?.id && (
                    <button
                      type="button"
                      onClick={() => void deleteDiary(d.id)}
                      className="w-8 h-8 rounded-full grid place-items-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      aria-label="Xóa nhật ký"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed font-semibold">
                  {d.content}
                </p>
              </article>
            ))}
            {diaries.length === 0 && (
              <EmptyState emoji="📔" title="Chưa có trang nhật ký nào" description="Lưu lại những kỷ niệm nhỏ đáng yêu mỗi ngày!" />
            )}
          </div>
        </div>
      )}

      {/* QUESTIONS */}
      {subTab === 'questions' && (
        <section className="space-y-3">
          <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--bg-surface-butter)] border border-[#ebd09c] dark:border-[#6e552c] text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--accent-amber)] shrink-0" />
            <span>Câu trả lời của người yêu chỉ mở khóa sau khi bạn trả lời cùng câu hỏi (bảo mật bởi RLS).</span>
          </div>
          {questions.map((q) => {
            const myAns = questionAnswers.find((a) => a.question_id === q.id && a.user_id === user?.id);
            const partnerAns = questionAnswers.find((a) => a.question_id === q.id && a.user_id !== user?.id);
            return (
              <div key={q.id} className="card-cozy p-4 space-y-2.5">
                <p className="font-display text-sm font-extrabold leading-snug">💬 {q.question_vi}</p>
                {myAns ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="p-2.5 rounded-2xl bg-[var(--bg-surface-blush)] border border-[var(--border-soft)]">
                      <span className="font-extrabold text-[var(--accent-pink)]">Bạn: </span>
                      <span className="font-semibold">{myAns.answer}</span>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-[var(--bg-surface-mint)] border border-[#b7e2c1] dark:border-emerald-800">
                      <span className="font-extrabold text-[var(--accent-mint)]">
                        {partner?.profile?.display_name ?? 'Người yêu'}:{' '}
                      </span>
                      <span className="font-semibold">
                        {partnerAns ? partnerAns.answer : 'Đang chờ người ấy trả lời...'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={500}
                      value={draftAnswers[q.id] ?? ''}
                      onChange={(e) => setDraftAnswers((d) => ({ ...d, [q.id]: e.target.value }))}
                      placeholder="Nhập câu trả lời của bạn..."
                      className="tg-input flex-1 px-3 py-2 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      disabled={answeringId === q.id}
                      onClick={async () => {
                        const txt = draftAnswers[q.id]?.trim();
                        if (!txt || answeringId === q.id) return;
                        setAnsweringId(q.id);
                        try {
                          const ok = await answerQuestion(q.id, txt);
                          if (ok) {
                            setDraftAnswers((d) => {
                              const next = { ...d };
                              delete next[q.id];
                              return next;
                            });
                          }
                        } finally {
                          setAnsweringId(null);
                        }
                      }}
                      className="btn-primary px-3.5 py-2 text-xs shrink-0 disabled:opacity-50"
                    >
                      {answeringId === q.id ? '...' : 'Gửi'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* MEMORY MATCH MINI-GAME */}
      {subTab === 'minigame' && (
        <section className="card-parchment p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold">Lật Thẻ Khu Vườn</h2>
              <p className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">
                Số lượt: {moves} • Xác minh máy chủ
                {playsRemaining !== null
                  ? ` • Còn ${playsRemaining}/3 lượt thưởng hôm nay`
                  : ' • Tối đa 3 lượt thưởng/ngày'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void startMemoryGame()}
              disabled={gameLoading || !online}
              className="btn-soft px-3 py-1.5 text-xs shrink-0 disabled:opacity-50"
            >
              {gameLoading ? '...' : 'Chơi lại'}
            </button>
          </div>

          {!online && (
            <p className="text-xs text-[var(--accent-amber)] font-extrabold text-center py-4">
              Cần kết nối mạng để chơi mini-game nhận thưởng (máy chủ xác minh kết quả).
            </p>
          )}
          {gameError && (
            <p role="alert" className="text-xs text-rose-600 font-extrabold text-center py-3">
              {gameError}
            </p>
          )}

          <div className="grid grid-cols-4 gap-2">
            {cards.map((c) => (
              <button
                type="button"
                key={c.id}
                disabled={flipBusy || gameLoading || !online}
                onClick={() => void handleFlip(c.id)}
                className={`aspect-square rounded-2xl text-2xl font-bold border-2 transition-all active:scale-95 disabled:opacity-80 ${
                  c.matched
                    ? 'bg-[var(--accent-mint-soft)] border-[var(--accent-mint)] shadow-[0_2px_0_rgba(58,129,82,0.3)]'
                    : c.flipped
                      ? 'bg-[var(--bg-surface)] border-[var(--accent-pink)] shadow-[0_2px_0_rgba(217,79,117,0.3)]'
                      : 'bg-gradient-to-b from-[#fce6ec] to-[#f4d4be] dark:from-[#3d2934] dark:to-[#352621] border-[var(--border-strong)] shadow-[0_3px_0_var(--wood-edge)]'
                }`}
              >
                {c.flipped || c.matched ? (c.icon ?? '✨') : '🌸'}
              </button>
            ))}
          </div>

          {gameDone && (
            <div className="p-3 rounded-2xl bg-[var(--accent-mint-soft)] border border-[#b7e2c1] dark:border-emerald-800 text-[var(--accent-mint)] text-xs font-extrabold text-center tabular-nums">
              {rewardConfirmed === false
                ? `Hoàn thành sau ${moves} lượt! (Chưa ghi nhận phần thưởng — vui lòng kiểm tra kết nối mạng.)`
                : rewardConfirmed === true
                  ? awardedCoins && awardedCoins > 0
                    ? `🎉 Hoàn thành sau ${moves} lượt! Máy chủ đã cộng +${awardedCoins} xu.`
                    : `🎉 Hoàn thành sau ${moves} lượt! (Đã hết 3 lượt nhận thưởng hôm nay.)`
                  : `Hoàn thành sau ${moves} lượt! Đang xác minh kết quả...`}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
