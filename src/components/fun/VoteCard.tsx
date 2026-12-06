// 오늘의 문제 카드 (TODO 055, 모양은 057 B안 '질문 한 줄형')
// 이름 + 짧은 질문을 크게, 아래에 기준 종가, 큰 '오른다/내린다' 버튼. 투표하면(또는 마감되면) 버튼 안에 비율
// 처음이면 닉네임을 정한 뒤 투표. 팝업과 '오늘의 투표' 화면에서 같이 쓴다
import React, { useEffect, useState } from 'react';
import { Check, Clock, ThumbsDown, ThumbsUp } from 'lucide-react';
import { funCreatePlayer, funVote, getApiErrorMessage, isUnauthorizedError } from '../../api/client';
import type { FunPlayerMe, VoteDirection, VoteToday } from '../../api/types';
import { generatePlayerKey, readPlayerKey, savePlayerKey } from './playerKey';
import { countdownLabel, formatChange, formatClose, shortDate, splitPct, voteHeadline } from './voteModel';

const UP_TONE = 'text-red-600 dark:text-red-400';
const DOWN_TONE = 'text-blue-600 dark:text-blue-400';
const toneOfPct = (pct: number | null) => (pct === null || pct === 0 ? 'text-muted' : pct > 0 ? UP_TONE : DOWN_TONE);

/** 카드 머리말 (관리자 미리보기에서도 같은 모양으로 씀) */
export const VoteHeadline: React.FC<{ chip: React.ReactNode; name: string; ask: string; sub?: React.ReactNode }> = ({ chip, name, ask, sub }) => (
  <div className="space-y-2">
    <div className="inline-flex items-center gap-1 h-6 px-2.5 rounded-pill bg-surface-soft text-[11px] text-muted">{chip}</div>
    <p className="font-display tracking-tight break-words leading-snug">
      <span className="block text-2xl sm:text-3xl font-bold">{name}</span>
      <span className="block text-xl sm:text-2xl font-semibold">{ask}</span>
    </p>
    {sub && <p className="text-sm text-muted num">{sub}</p>}
  </div>
);

const VoteButton: React.FC<{
  dir: VoteDirection;
  disabled: boolean;
  picked: boolean;
  pct: number | null; // 비율 공개 뒤에만
  onClick: () => void;
}> = ({ dir, disabled, picked, pct, onClick }) => {
  const up = dir === 'UP';
  const Icon = up ? ThumbsUp : ThumbsDown;
  const tone = up ? 'border-red-500/60 text-red-600 dark:text-red-400' : 'border-blue-500/60 text-blue-600 dark:text-blue-400';
  const hover = up ? 'enabled:hover:bg-red-500/10' : 'enabled:hover:bg-blue-500/10';
  const fill = up ? 'bg-red-500/15' : 'bg-blue-500/15';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={picked}
      className={`relative flex-1 min-w-0 h-16 rounded-pill border-2 inline-flex items-center justify-center gap-2 text-lg font-bold cursor-pointer disabled:cursor-default transition-colors ${tone} ${hover} ${picked ? fill : ''}`}
    >
      {picked ? <Check className="w-5 h-5" aria-hidden="true" /> : <Icon className="w-5 h-5" aria-hidden="true" />}
      {up ? '오른다' : '내린다'}
      {pct !== null && <span className="num text-base font-semibold">{pct}%</span>}
    </button>
  );
};

export const VoteCard: React.FC<{
  today: VoteToday;
  onVoted: (next: VoteToday, me: FunPlayerMe | null) => void;
}> = ({ today, onVoted }) => {
  const [pending, setPending] = useState<VoteDirection | null>(null);
  const [askNickname, setAskNickname] = useState(false);
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  // 남은 시간을 30초마다 다시 계산
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (!today.enabled) return <p className="text-sm text-muted">지금은 오늘의 투표를 쉬고 있어요. 지난 결과와 순위는 그대로 볼 수 있어요.</p>;
  const q = today.question;
  if (!q) return <p className="text-sm text-muted">오늘의 문제가 아직 없어요. 평일 아침(미국 지수)이나 오후(국내 대상)에 새 문제가 나와요.</p>;

  const sendVote = async (key: string, dir: VoteDirection, me: FunPlayerMe | null) => {
    const next = await funVote(key, q.question_id, dir);
    onVoted(next, me);
  };

  const choose = async (dir: VoteDirection) => {
    setError(null);
    const key = readPlayerKey();
    if (!key) {
      setPending(dir);
      setAskNickname(true);
      return;
    }
    setBusy(true);
    try {
      await sendVote(key, dir, null);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        // 저장된 열쇠를 서버가 모름 (기록이 지워진 경우 등): 닉네임을 새로 정함
        setPending(dir);
        setAskNickname(true);
        return;
      }
      console.error('투표하지 못했습니다:', err);
      setError(getApiErrorMessage(err, '투표하지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const submitNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    setError(null);
    setBusy(true);
    try {
      const key = generatePlayerKey();
      const me = await funCreatePlayer(nickname.trim(), key);
      savePlayerKey(key);
      setAskNickname(false);
      await sendVote(key, pending, me);
    } catch (err) {
      console.error('닉네임을 정하지 못했습니다:', err);
      setError(getApiErrorMessage(err, '닉네임을 정하지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const split = splitPct(today.counts);
  const revealed = !!split && (!!today.my_vote || !today.is_open);
  const canVote = today.is_open && !today.my_vote;
  const headline = voteHeadline(q, today.is_open, now);
  const baseChange = formatChange(q.base_change_pct);

  const chip = today.is_open ? (
    <>
      <Clock className="w-3 h-3" aria-hidden="true" />
      오늘의 투표 · {countdownLabel(q.closes_at, now)}
    </>
  ) : (
    '투표 마감'
  );

  const sub = (
    <>
      {shortDate(q.base_date)} 종가 {formatClose(q)}
      {baseChange && <span className={`ml-1 ${toneOfPct(q.base_change_pct)}`}>({baseChange})</span>}
    </>
  );

  return (
    <div className="space-y-5">
      <VoteHeadline chip={chip} name={headline.name} ask={headline.ask} sub={sub} />

      {q.result && q.change_pct !== null && (
        <p className="text-sm">
          <span className={`font-semibold num ${toneOfPct(q.result === 'FLAT' ? 0 : q.change_pct)}`}>
            {formatClose(q, q.result_close ?? q.base_close)} ({formatChange(q.change_pct)})
          </span>
          {today.my_vote && q.result !== 'FLAT' && (
            <span className="ml-2 font-medium">{today.my_vote === q.result ? '맞혔어요!' : '아쉽게 틀렸어요'}</span>
          )}
          {q.result === 'FLAT' && <span className="ml-2 text-muted">변동 0.1% 미만은 채점하지 않아요</span>}
        </p>
      )}

      {!askNickname && (canVote || revealed || today.my_vote) && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <VoteButton dir="UP" disabled={busy || !canVote} picked={today.my_vote === 'UP'} pct={revealed && split ? split.up : null} onClick={() => choose('UP')} />
            <VoteButton dir="DOWN" disabled={busy || !canVote} picked={today.my_vote === 'DOWN'} pct={revealed && split ? split.down : null} onClick={() => choose('DOWN')} />
          </div>
          {revealed && split ? (
            <div className="space-y-1" aria-label={`오른다 ${split.up}%, 내린다 ${split.down}%, ${split.total}명 참여`}>
              <div className="h-2 rounded-pill bg-surface-soft overflow-hidden flex" aria-hidden="true">
                {split.total > 0 && (
                  <>
                    <span className="h-full bg-red-500/80" style={{ width: `${split.up}%` }} />
                    <span className="h-full bg-blue-500/80" style={{ width: `${split.down}%` }} />
                  </>
                )}
              </div>
              <p className="text-xs text-muted text-center num">{split.total.toLocaleString()}명 참여</p>
            </div>
          ) : (
            canVote && <p className="text-[11px] text-subtle text-center">투표하면 다른 사람들의 선택이 보여요 · 변동 0.1% 미만은 채점하지 않아요</p>
          )}
        </div>
      )}

      {askNickname && (
        <form onSubmit={submitNickname} className="space-y-2 rounded-md border border-hairline p-3">
          <label className="block space-y-1">
            <span className="text-sm font-medium">처음이네요! 닉네임을 정해 주세요</span>
            <input
              autoFocus
              value={nickname}
              maxLength={10}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="2~10자, 한글·영문·숫자·_"
              className="w-full h-12 sm:h-10 px-3 rounded-input border border-hairline bg-canvas text-ink text-base sm:text-sm outline-none focus:border-ink"
            />
          </label>
          <p className="text-[11px] text-muted">로그인은 없어요. 이 브라우저가 닉네임을 기억합니다. 다른 기기에서는 '오늘의 투표' 화면의 이어하기 링크로 같은 닉네임을 쓸 수 있어요.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAskNickname(false)} className="h-12 sm:h-10 px-4 rounded-pill border border-hairline text-sm cursor-pointer">
              취소
            </button>
            <button
              type="submit"
              disabled={busy || nickname.trim().length < 2}
              className="flex-1 sm:flex-none h-12 sm:h-10 px-5 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? '저장 중...' : `정하고 '${pending === 'UP' ? '오른다' : '내린다'}'에 투표`}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
};
