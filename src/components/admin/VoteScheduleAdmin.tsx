// 관리자 '투표' 화면 (TODO 057): 오늘의 투표 켜기/끄기 + 날짜별 대상 지정 달력
// 지정하지 않은 평일은 배치가 무작위로 고른다. 이미 문제가 나온 날·지난 날·주말은 바꿀 수 없다
import React, { useCallback, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, RefreshCw, Shuffle } from 'lucide-react';
import dayjs from 'dayjs';
import {
  adminDeleteVoteSchedule,
  adminGetFunFeatures,
  adminGetVoteCalendar,
  adminGetVoteCandidates,
  adminSetVoteFeature,
  adminSetVoteSchedule,
} from '../../api/client';
import type { VoteCalendar, VoteCalendarDay, VoteCandidate } from '../../api/types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { VoteHeadline } from '../fun/VoteCard';
import { approxPreviewTimes, countdownLabel, formatChange, relativeSessionPhrase, resultLabel, shortDate } from '../fun/voteModel';
import { FeedbackLine, SectionCard, Toggle, useAdminAction, useAdminList, type Feedback } from './adminUi';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from './adminStyles';
import { Sheet } from './collection/Sheet';
import { canEdit, candidateKey, dayState, filterCandidates, monthLabel, monthWeeks, shiftMonth, type DayState } from './voteCalendarModel';

const DISPLAY_NAME_MAX = 30;
const WEEK_HEAD = ['월', '화', '수', '목', '금'];
const UP_TONE = 'text-red-600 dark:text-red-400';
const DOWN_TONE = 'text-blue-600 dark:text-blue-400';

const resultTone = (r: string | null) => (r === 'UP' ? UP_TONE : r === 'DOWN' ? DOWN_TONE : 'text-muted');

interface CalendarData {
  calendar: VoteCalendar;
  candidates: VoteCandidate[];
  enabled: boolean;
}

// ---------- 칸 내용 (PC 칸 · 모바일 줄 공용) ----------
const DayBody: React.FC<{ day: VoteCalendarDay; state: DayState }> = ({ day, state }) => {
  if (state === 'question' && day.question) {
    const q = day.question;
    return (
      <>
        <span className="block text-sm font-medium break-words">{q.target_name}</span>
        <span className={`block text-[11px] num ${resultTone(q.result)}`}>
          {resultLabel(q.result)}
          {q.change_pct !== null && ` ${formatChange(q.change_pct)}`} · {q.vote_count}명
        </span>
      </>
    );
  }
  if (state === 'scheduled' && day.schedule) {
    return (
      <>
        <span className="block text-sm font-medium break-words">{day.schedule.display_name}</span>
        <span className="block text-[11px] text-muted">지정됨 · {day.schedule.market === 'US' ? '미국장' : '국내장'}</span>
      </>
    );
  }
  if (state === 'random') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-subtle">
        <Shuffle className="w-3 h-3" aria-hidden="true" />
        무작위
      </span>
    );
  }
  return <span className="text-xs text-subtle">-</span>;
};

const stateBorder = (state: DayState) =>
  state === 'scheduled' ? 'border-(--color-notion-blue)' : state === 'question' ? 'border-hairline bg-surface-soft' : 'border-hairline';

// ---------- 지정 창 ----------
const ScheduleSheet: React.FC<{
  day: VoteCalendarDay;
  candidates: VoteCandidate[];
  busy: boolean;
  feedback: Feedback;
  onSave: (c: VoteCandidate, displayName: string) => void;
  onClear: () => void;
  onClose: () => void;
}> = ({ day, candidates, busy, feedback, onSave, onClear, onClose }) => {
  const sched = day.schedule;
  const initial = sched ? (candidates.find((c) => candidateKey(c) === candidateKey(sched)) ?? null) : null;
  const [picked, setPicked] = useState<VoteCandidate | null>(initial);
  const [query, setQuery] = useState('');
  const [name, setName] = useState(day.schedule?.display_name ?? '');

  const filtered = useMemo(() => filterCandidates(candidates, query), [candidates, query]);
  const groups: { label: string; items: VoteCandidate[] }[] = [
    { label: '지수', items: filtered.filter((c) => c.target_type === 'INDEX') },
    { label: '국내 종목', items: filtered.filter((c) => c.target_type === 'STOCK') },
  ];

  const pick = (c: VoteCandidate) => {
    // 이름을 아직 안 고쳤으면(비었거나 이전 후보 이름 그대로) 새 후보 이름으로 채움
    if (!name.trim() || (picked && name === picked.name)) setName(c.name);
    setPicked(c);
  };

  const trimmed = name.trim();
  const canSave = !!picked && trimmed.length >= 1 && trimmed.length <= DISPLAY_NAME_MAX && !busy;
  const preview = picked ? approxPreviewTimes(day.date, picked.market) : null;

  return (
    <Sheet title={`${shortDate(day.date)} 투표 대상`} subtitle="지정하지 않으면 그날은 무작위로 나옵니다." onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-2">
          <span className={LABEL}>대상 고르기</span>
          <input className={INPUT} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름이나 코드로 찾기 (예: 나스닥, 005930)" />
          <div className="max-h-64 overflow-y-auto rounded-input border border-hairline divide-y divide-hairline">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">데이터가 없습니다.</p>
            ) : (
              groups
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <div key={g.label}>
                    <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-subtle">{g.label}</p>
                    {g.items.map((c) => {
                      const on = !!picked && candidateKey(picked) === candidateKey(c);
                      return (
                        <button
                          key={candidateKey(c)}
                          type="button"
                          onClick={() => pick(c)}
                          aria-pressed={on}
                          className={`w-full min-h-11 px-3 flex items-center gap-2 text-left text-sm cursor-pointer ${on ? 'bg-surface-soft font-semibold' : 'hover:bg-surface-soft'}`}
                        >
                          <span className="flex-1 min-w-0 truncate">{c.name}</span>
                          <span className="text-[11px] text-muted font-mono shrink-0">{c.target_code}</span>
                          <span className="text-[11px] text-subtle shrink-0">{c.market === 'US' ? '미국장' : '국내장'}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
            )}
          </div>
        </div>

        <label className="block space-y-1">
          <span className={LABEL}>표시 이름 (문제에 이렇게 보여요)</span>
          <input
            className={INPUT}
            value={name}
            maxLength={DISPLAY_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            placeholder={picked ? picked.name : '먼저 대상을 고르세요'}
            disabled={!picked}
          />
          <span className="block text-[11px] text-subtle">
            {trimmed.length} / {DISPLAY_NAME_MAX}자 · 채점은 고른 대상의 실제 종가로 합니다.
          </span>
        </label>

        {picked && preview && (
          <div className="space-y-1.5">
            <span className={LABEL}>미리보기</span>
            <div className="rounded-panel border border-hairline bg-surface p-4">
              <VoteHeadline
                chip={
                  <>
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    오늘의 투표 · {countdownLabel(preview.closesAt, preview.now)}
                  </>
                }
                name={`${trimmed || picked.name},`}
                ask={`${relativeSessionPhrase(preview.closesAt, preview.now)} 오를까요?`}
              />
            </div>
            <p className="text-[11px] text-subtle">
              {picked.market === 'US' ? '미국 대상은 그날 07:50에' : '국내 대상은 그날 16:50에'} 문제가 나온 순간 기준입니다. 날짜 표현은 보는 시각에 따라 바뀝니다.
            </p>
          </div>
        )}

        {feedback?.tone === 'error' && <FeedbackLine feedback={feedback} />}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BTN_PRIMARY} disabled={!canSave} onClick={() => picked && onSave(picked, trimmed)}>
            {busy ? '저장 중...' : '저장'}
          </button>
          {day.schedule && (
            <button type="button" className={BTN_DANGER} disabled={busy} onClick={onClear}>
              지정 해제 (무작위로)
            </button>
          )}
          <button type="button" className={BTN_SECONDARY} onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </Sheet>
  );
};

// ---------- 화면 ----------
export const VoteScheduleAdmin: React.FC<{ onUnauthorized: () => void }> = ({ onUnauthorized }) => {
  const [month, setMonth] = useState(() => dayjs().format('YYYYMM'));
  const fetcher = useCallback(async (): Promise<CalendarData> => {
    const [calendar, candidates, features] = await Promise.all([adminGetVoteCalendar(month), adminGetVoteCandidates(), adminGetFunFeatures()]);
    const vote = features.items.find((f) => f.feature_code === 'VOTE');
    return { calendar, candidates: candidates.items, enabled: vote ? vote.is_enabled : true };
  }, [month]);
  const { data, error, loading, reload } = useAdminList(fetcher, onUnauthorized, '투표 달력을 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const [editing, setEditing] = useState<VoteCalendarDay | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);

  const setEnabled = async (next: boolean) => {
    setConfirmOff(false);
    const res = await run(
      'feature',
      () => adminSetVoteFeature(next),
      next ? '오늘의 투표를 켰습니다. 메뉴가 다시 보이고 다음 배치부터 문제가 나옵니다.' : '오늘의 투표를 껐습니다. 팝업과 메뉴가 숨겨지고 새 문제가 나오지 않습니다.',
      '켜기/끄기를 바꾸지 못했습니다.'
    );
    if (res.ok) reload();
  };

  const save = async (c: VoteCandidate, displayName: string) => {
    if (!editing) return;
    const date = editing.date;
    const res = await run(
      'schedule',
      () => adminSetVoteSchedule(date, { target_type: c.target_type === 'STOCK' ? 'STOCK' : 'INDEX', target_code: c.target_code, display_name: displayName }),
      `${shortDate(date)}에 '${displayName}'(으)로 지정했습니다.`,
      '지정하지 못했습니다.'
    );
    if (res.ok) {
      setEditing(null);
      reload();
    }
  };

  const clear = async () => {
    if (!editing) return;
    const date = editing.date;
    const res = await run('schedule', () => adminDeleteVoteSchedule(date), `${shortDate(date)} 지정을 해제했습니다. 그날은 무작위로 나옵니다.`, '지정을 해제하지 못했습니다.');
    if (res.ok) {
      setEditing(null);
      reload();
    }
  };

  const today = data?.calendar.today ?? dayjs().format('YYYYMMDD');
  const weeks = data ? monthWeeks(data.calendar.days) : [];
  const weekdays = data ? data.calendar.days.filter((d) => d.weekday < 5) : [];

  const openDay = (day: VoteCalendarDay) => {
    if (canEdit(day, today)) setEditing(day);
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="오늘의 투표"
        description="끄면 투표 팝업과 '오늘의 투표' 메뉴가 숨겨지고, 새 문제와 새 투표가 멈춥니다. 이미 열린 문제는 채점까지 마칩니다."
        actions={
          data && (
            <div className="flex items-center">
              <span className="text-sm">{data.enabled ? '켜짐' : '꺼짐'}</span>
              <Toggle
                checked={data.enabled}
                disabled={busyKey !== null}
                label={data.enabled ? '오늘의 투표 끄기' : '오늘의 투표 켜기'}
                onChange={(next) => (next ? setEnabled(true) : setConfirmOff(true))}
              />
            </div>
          )
        }
      >
        <div className="px-4 py-3 space-y-2">
          {confirmOff && (
            <div role="group" aria-label="오늘의 투표를 끌까요?" className="flex flex-wrap items-center gap-2 p-3 rounded-md border border-hairline bg-surface-soft">
              <p className="text-sm flex-1 min-w-[12rem]">오늘의 투표를 끌까요? 방문자에게 팝업과 메뉴가 보이지 않게 됩니다.</p>
              <button type="button" className={BTN_DANGER} onClick={() => setEnabled(false)}>
                끄기
              </button>
              <button type="button" className={BTN_SECONDARY} onClick={() => setConfirmOff(false)}>
                취소
              </button>
            </div>
          )}
          <FeedbackLine feedback={feedback} />
          {!feedback && !confirmOff && <p className="text-[11px] text-subtle">아래 달력에서 평일을 눌러 그날의 대상과 보이는 이름을 정할 수 있어요.</p>}
        </div>
      </SectionCard>

      <SectionCard
        title="날짜별 투표 대상"
        description="지정하지 않은 평일은 무작위로 나옵니다. 국내 대상은 16:50, 미국 대상은 07:50에 문제가 나옵니다."
        actions={
          <>
            <button type="button" className={BTN_SECONDARY} onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="이전 달">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium min-w-[6.5rem] text-center">{monthLabel(month)}</span>
            <button type="button" className={BTN_SECONDARY} onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="다음 달">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={reload} aria-label="다시 불러오기">
              <RefreshCw className="w-4 h-4" />
            </button>
          </>
        }
      >
        {loading && !data ? (
          <LoadingSpinner message="투표 달력을 불러오는 중입니다..." />
        ) : error ? (
          <p role="alert" className="px-4 py-6 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : !data ? (
          <p className="px-4 py-6 text-sm text-muted">데이터가 없습니다.</p>
        ) : (
          <>
            {/* PC: 월~금 달력 */}
            <div className="hidden md:block p-4">
              <div className="grid grid-cols-5 gap-2 mb-2">
                {WEEK_HEAD.map((w) => (
                  <div key={w} className="text-[11px] text-muted text-center">
                    {w}
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                {weeks.map((week, wi) => (
                  <div key={wi} className="grid grid-cols-5 gap-2">
                    {week.map((day, di) => {
                      if (!day) return <div key={di} />;
                      const state = dayState(day, today);
                      const editable = canEdit(day, today);
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => openDay(day)}
                          disabled={!editable}
                          className={`min-h-24 p-2 rounded-md border text-left align-top flex flex-col gap-1 min-w-0 ${stateBorder(state)} ${
                            editable ? 'cursor-pointer hover:border-ink' : 'cursor-default'
                          } ${state === 'past' ? 'opacity-50' : ''}`}
                        >
                          <span className={`text-[11px] num ${day.date === today ? 'font-bold text-ink' : 'text-muted'}`}>
                            {Number(day.date.slice(6, 8))}
                            {day.date === today && ' · 오늘'}
                          </span>
                          <DayBody day={day} state={state} />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* 모바일: 날짜 목록 */}
            <ul className="md:hidden divide-y divide-hairline">
              {weekdays.map((day) => {
                const state = dayState(day, today);
                const editable = canEdit(day, today);
                return (
                  <li key={day.date}>
                    <button
                      type="button"
                      onClick={() => openDay(day)}
                      disabled={!editable}
                      className={`w-full min-h-14 px-4 py-2.5 flex items-center gap-3 text-left ${editable ? 'cursor-pointer active:bg-surface-soft' : 'cursor-default'} ${
                        state === 'past' ? 'opacity-50' : ''
                      }`}
                    >
                      <span className={`w-16 shrink-0 text-xs num ${day.date === today ? 'font-bold text-ink' : 'text-muted'}`}>
                        {shortDate(day.date)}
                        {day.date === today && <span className="block text-[10px]">오늘</span>}
                      </span>
                      <span className="flex-1 min-w-0">
                        <DayBody day={day} state={state} />
                      </span>
                      {editable && <ChevronRight className="w-4 h-4 text-subtle shrink-0" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </SectionCard>

      {editing && data && (
        <ScheduleSheet
          key={editing.date}
          day={editing}
          candidates={data.candidates}
          busy={busyKey === 'schedule'}
          feedback={feedback}
          onSave={save}
          onClear={clear}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};
