// '오늘의 투표' 화면 (TODO 055): 오늘의 문제, 내 기록, 다른 기기에서 이어하기, 최근 결과, 적중률 순위
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Link2, Trophy, Vote } from 'lucide-react';
import { funCreateTransfer, funGetMe, funGetRanking, funGetResults, funGetToday, getApiErrorMessage, isUnauthorizedError } from '../../api/client';
import type { FunPlayerMe, FunTransfer, VoteRanking, VoteResults, VoteToday } from '../../api/types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { VoteCard } from './VoteCard';
import { readPlayerKey } from './playerKey';
import { buildLinkUrl, resultLabel, shortDate, shortDateTime, splitPct } from './voteModel';

const CARD = 'bg-surface border border-hairline rounded-panel p-4 sm:p-5 min-w-0';
const UP_TONE = 'text-red-600 dark:text-red-400';
const DOWN_TONE = 'text-blue-600 dark:text-blue-400';
const toneOf = (r: string | null) => (r === 'UP' ? UP_TONE : r === 'DOWN' ? DOWN_TONE : 'text-muted');

interface PageData {
  today: VoteToday;
  results: VoteResults;
  ranking: VoteRanking;
  me: FunPlayerMe | null;
}

const MyRecord: React.FC<{ me: FunPlayerMe | null }> = ({ me }) => {
  const [transfer, setTransfer] = useState<FunTransfer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!me) {
    return <p className="text-sm text-muted">아직 참여하지 않았어요. 오늘의 문제에 투표하면서 닉네임을 정하면 여기에 기록이 쌓여요.</p>;
  }

  const makeLink = async () => {
    const key = readPlayerKey();
    if (!key) return;
    setBusy(true);
    setError(null);
    try {
      setTransfer(await funCreateTransfer(key));
    } catch (err) {
      console.error('이어하기 링크를 만들지 못했습니다:', err);
      setError(getApiErrorMessage(err, '이어하기 링크를 만들지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const url = transfer ? buildLinkUrl(window.location.origin, transfer.token) : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('링크를 복사하지 못했습니다:', err);
      window.prompt('이 링크를 복사하세요', url);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold break-words">{me.nickname}</p>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { k: '적중률', v: me.accuracy === null ? '-' : `${me.accuracy}%` },
          { k: '맞힘 / 채점', v: `${me.correct} / ${me.graded}` },
          { k: '연속 적중', v: `${me.streak}회` },
          { k: '순위', v: me.rank ? `${me.rank}위` : `${me.rank_min_votes}회부터` },
        ].map((t) => (
          <div key={t.k} className="rounded-md border border-hairline px-3 py-2 min-w-0">
            <dt className="text-[11px] text-muted">{t.k}</dt>
            <dd className="text-sm font-semibold num truncate">{t.v}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2">
        {!transfer ? (
          <button
            type="button"
            onClick={makeLink}
            disabled={busy}
            className="h-12 sm:h-10 px-4 inline-flex items-center gap-2 rounded-pill border border-hairline text-sm hover:border-ink cursor-pointer disabled:opacity-50"
          >
            <Link2 className="w-4 h-4" aria-hidden="true" />
            {busy ? '만드는 중...' : '다른 기기에서 이어하기'}
          </button>
        ) : (
          <div className="rounded-md border border-hairline p-3 space-y-2">
            <p className="text-xs text-muted">새 기기에서 이 링크를 열면 같은 닉네임으로 이어져요. 한 번만, {shortDateTime(transfer.expires_at)}까지 쓸 수 있어요.</p>
            <div className="flex gap-2">
              <input readOnly value={url} onFocus={(e) => e.target.select()} className="flex-1 min-w-0 h-11 sm:h-9 px-3 rounded-input border border-hairline bg-canvas text-xs font-mono" />
              <button type="button" onClick={copy} className="h-11 sm:h-9 px-3 inline-flex items-center gap-1.5 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-xs cursor-pointer shrink-0">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? '복사됨' : '복사'}
              </button>
            </div>
          </div>
        )}
        <p className="text-[11px] text-subtle">로그인이 없어서 이 브라우저가 닉네임을 기억해요. 브라우저 데이터를 지우기 전에 다른 기기와 이어 두면 안전해요.</p>
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </div>
  );
};

export const VoteView: React.FC = () => {
  const [data, setData] = useState<PageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const key = readPlayerKey();
    const mePromise: Promise<FunPlayerMe | null> = key
      ? funGetMe(key, signal).catch((err: unknown) => {
          // 서버가 모르는 열쇠면 아직 참여 전으로 봄
          if (isUnauthorizedError(err)) return null;
          throw err;
        })
      : Promise.resolve(null);
    Promise.all([funGetToday(key, signal), funGetResults(key, 7, signal), funGetRanking(20, signal), mePromise])
      .then(([today, results, ranking, me]) => {
        if (!signal.aborted) {
          setData({ today, results, ranking, me });
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (signal.aborted) return;
        console.error('오늘의 투표를 불러오지 못했습니다:', err);
        setError(getApiErrorMessage(err, '오늘의 투표를 불러오지 못했습니다.'));
      });
    return () => controller.abort();
  }, [reloadKey]);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4">
      <header className="space-y-1">
        <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Vote className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true" />
          오늘의 오를까 내릴까
        </h1>
        <p className="text-sm text-muted">하루 한 문제, 다음 장 종가가 오를지 내릴지 맞혀 보세요. 상금은 없고 적중률 순위만 있어요.</p>
      </header>

      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : !data ? (
        <LoadingSpinner message="오늘의 투표를 불러오는 중입니다..." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          <section className={CARD} aria-label="오늘의 문제">
            <VoteCard
              today={data.today}
              onVoted={(next, created) => {
                setData({ ...data, today: next, me: created ?? data.me });
                // 기록·순위를 서버 기준으로 다시
                reload();
              }}
            />
          </section>

          <section className={CARD} aria-label="내 기록">
            <h2 className="text-sm font-semibold mb-3">내 기록</h2>
            <MyRecord me={data.me} />
          </section>

          <section className={CARD} aria-label="최근 결과">
            <h2 className="text-sm font-semibold mb-3">최근 결과</h2>
            {data.results.items.length === 0 ? (
              <p className="text-sm text-muted">데이터가 없습니다.</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {data.results.items.map(({ question: q, counts, my_vote }) => {
                  const split = splitPct(counts);
                  return (
                    <li key={q.question_id} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-xs text-muted w-16 shrink-0">{shortDate(q.result_date ?? q.result_min_date)}</span>
                      <span className="text-sm font-medium flex-1 min-w-[6rem] truncate">{q.target_name}</span>
                      <span className={`text-sm font-semibold num ${toneOf(q.result)}`}>
                        {resultLabel(q.result)}
                        {q.change_pct !== null && ` ${q.change_pct > 0 ? '+' : ''}${q.change_pct.toFixed(2)}%`}
                      </span>
                      <span className="basis-full sm:basis-auto text-[11px] text-muted num">
                        {split && split.total > 0 ? `오른다 ${split.up}% · 내린다 ${split.down}% (${split.total}명)` : '참여 없음'}
                        {my_vote && q.result !== 'FLAT' && ` · 나: ${my_vote === q.result ? '맞힘' : '틀림'}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={CARD} aria-label="적중률 순위">
            <h2 className="text-sm font-semibold mb-1 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" aria-hidden="true" />
              적중률 순위
            </h2>
            <p className="text-[11px] text-muted mb-3">채점된 투표 {data.ranking.min_votes}회 이상, 보합 제외</p>
            {data.ranking.items.length === 0 ? (
              <p className="text-sm text-muted">아직 순위에 오른 사람이 없어요.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-muted text-left">
                    <th className="py-1.5 font-medium w-10">순위</th>
                    <th className="py-1.5 font-medium">닉네임</th>
                    <th className="py-1.5 font-medium text-right">적중률</th>
                    <th className="py-1.5 font-medium text-right hidden sm:table-cell">맞힘/채점</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {data.ranking.items.map((r) => (
                    <tr key={r.nickname} className={data.me?.nickname === r.nickname ? 'bg-surface-soft' : ''}>
                      <td className="py-2 num">{r.rank}</td>
                      <td className="py-2 truncate max-w-[10rem]">{r.nickname}</td>
                      <td className="py-2 text-right num font-semibold">{r.accuracy}%</td>
                      <td className="py-2 text-right num text-muted hidden sm:table-cell">
                        {r.correct}/{r.graded}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
