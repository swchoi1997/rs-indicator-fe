// 데이터 목록: 데이터 하나가 한 줄 (상태 · 이름 · 최신 데이터 · 수집 일정). 줄을 누르면 상세
import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { AdminBatchSchedule } from '../../../types';
import { describeSchedule } from '../../../utils/schedule';
import { EXTERNAL_VIEW_NOTE, PROVIDER_SHORT, isExternalView } from '../catalogUi';
import { freshness, rowStatus, type Freshness, type ListCategory, type ListEntry, type RowTone } from './dashboardModel';

export const TONE_DOT: Record<RowTone, string> = {
  ok: 'bg-emerald-600 dark:bg-emerald-500',
  warn: 'bg-amber-500',
  error: 'bg-red-600 dark:bg-red-500',
  off: 'border-2 border-subtle',
};
export const TONE_TEXT: Record<RowTone, string> = {
  ok: 'text-emerald-700 dark:text-emerald-400',
  warn: 'text-amber-700 dark:text-amber-400',
  error: 'text-red-600 dark:text-red-400',
  off: 'text-muted',
};

/** 일정 한 줄 (꺼짐·없음 포함) */
export const scheduleLabel = (s: AdminBatchSchedule | null | undefined): string =>
  !s ? '일정 없음' : `${describeSchedule(s.day_of_week, s.hour, s.minute)}${s.is_enabled ? '' : ' (꺼짐)'}`;

const FRESH_BAR: Record<Freshness['state'], string> = {
  fresh: 'bg-emerald-600 dark:bg-emerald-500',
  ok: 'bg-ink/60',
  stale: 'bg-amber-500',
  none: 'bg-hairline',
};

export const FreshnessMeter: React.FC<{ f: Freshness }> = ({ f }) => (
  <span className="inline-flex items-center gap-2">
    <span aria-hidden className="inline-flex gap-0.5">
      {[1, 2, 3].map((i) => (
        <span key={i} className={`w-1.5 h-3 rounded-sm ${i <= f.level ? FRESH_BAR[f.state] : 'bg-hairline'}`} />
      ))}
    </span>
    <span className={f.state === 'stale' ? 'text-amber-700 dark:text-amber-400' : f.state === 'none' ? 'text-muted' : 'text-ink'}>{f.label}</span>
  </span>
);

const Row: React.FC<{ e: ListEntry; schedules: Map<string, AdminBatchSchedule>; today: Date; onOpen: (e: ListEntry) => void }> = ({ e, schedules, today, onOpen }) => {
  if (e.kind === 'job') {
    const s = e.schedule;
    return (
      <li data-focus={`job:${e.jobId}`}>
        <button type="button" onClick={() => onOpen(e)} className="w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_9rem_15rem_1.25rem] items-center gap-x-4 gap-y-1 px-3 py-3 text-left hover:bg-surface-soft cursor-pointer rounded-md">
          <span className="flex items-center gap-3 min-w-0">
            <span aria-hidden className={`w-2.5 h-2.5 rounded-full shrink-0 ${s?.last_run?.status === 'FAILED' ? TONE_DOT.error : s && !s.is_enabled ? TONE_DOT.off : 'border-2 border-dashed border-subtle'}`} />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink truncate">{s?.job_name ?? e.jobId}</span>
              <span className="block text-xs text-muted truncate">아직 이 일정이 모으는 데이터가 없습니다</span>
            </span>
          </span>
          <span className="hidden md:block text-xs text-muted">-</span>
          <span className="col-start-1 md:col-start-auto pl-[1.375rem] md:pl-0 text-xs text-muted truncate">{scheduleLabel(s)}</span>
          <ChevronRight aria-hidden className="w-4 h-4 text-subtle row-span-2 md:row-span-1 col-start-2 row-start-1 md:col-start-auto md:row-start-auto" />
        </button>
      </li>
    );
  }
  const { d } = e;
  const st = rowStatus(d);
  const src = d.sources.find((s) => s.job.job_id === e.jobId) ?? d.sources[0];
  const f = freshness(d.latest_date, d.warnings, today);
  const sched = e.jobId ? schedules.get(e.jobId) : null;
  return (
    <li data-focus={d.key}>
      <button type="button" onClick={() => onOpen(e)} className="w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_9rem_15rem_1.25rem] items-center gap-x-4 gap-y-1 px-3 py-3 text-left hover:bg-surface-soft cursor-pointer rounded-md">
        <span className="flex items-center gap-3 min-w-0">
          <span aria-hidden className={`w-2.5 h-2.5 rounded-full shrink-0 ${TONE_DOT[st.tone]}`} />
          <span className="min-w-0">
            <span className="flex items-baseline gap-2 min-w-0">
              <span className={`text-sm font-medium truncate ${st.tone === 'off' ? 'text-muted' : 'text-ink'}`}>{d.label}</span>
              {st.tone !== 'ok' ? <span className={`text-xs shrink-0 ${TONE_TEXT[st.tone]}`}>{st.text}</span> : <span className="sr-only">정상</span>}
            </span>
            <span className="block text-xs text-muted truncate">
              {isExternalView(d) ? EXTERNAL_VIEW_NOTE : src ? `${PROVIDER_SHORT[src.provider] ?? src.provider}${src.external_code ? ` · ${src.external_code}` : ''}` : '수집 일정 없음'}
              {d.sources.length > 1 && ` 외 ${d.sources.length - 1}곳`}
            </span>
          </span>
        </span>
        <span className="col-start-1 md:col-start-auto pl-[1.375rem] md:pl-0 text-xs flex flex-wrap items-center gap-x-3 gap-y-0.5 md:block">
          <FreshnessMeter f={f} />
          <span className="md:hidden text-muted truncate">{e.jobId ? scheduleLabel(sched) : isExternalView(d) ? '수집 안 함' : '일정 없음'}</span>
        </span>
        <span className="hidden md:block text-xs text-muted truncate">{e.jobId ? scheduleLabel(sched) : isExternalView(d) ? '수집 안 함' : '일정 없음'}</span>
        <ChevronRight aria-hidden className="w-4 h-4 text-subtle row-span-2 md:row-span-1 col-start-2 row-start-1 md:col-start-auto md:row-start-auto" />
      </button>
    </li>
  );
};

export const DataList: React.FC<{
  categories: ListCategory[];
  schedules: Map<string, AdminBatchSchedule>;
  today: Date;
  onOpen: (e: ListEntry) => void;
}> = ({ categories, schedules, today, onOpen }) => (
  <div className="space-y-5">
    <div className="hidden md:grid grid-cols-[minmax(0,1fr)_9rem_15rem_1.25rem] gap-x-4 px-3 text-xs text-muted" aria-hidden>
      <span className="pl-[1.375rem]">데이터</span>
      <span>최신 데이터</span>
      <span>수집 일정</span>
      <span />
    </div>
    {categories.map((c) => (
      <section key={c.code} data-focus={`group:${c.code}`} aria-label={c.label} className="scroll-mt-24">
        <h3 className="px-3 pb-1 text-sm font-semibold text-ink border-b border-hairline">
          {c.label} <span className="num font-normal text-muted">{c.entries.length}</span>
        </h3>
        <ul className="divide-y divide-hairline-soft">
          {c.entries.map((e) => (
            <Row key={e.kind === 'data' ? e.d.key : `job:${e.jobId}`} e={e} schedules={schedules} today={today} onOpen={onOpen} />
          ))}
        </ul>
      </section>
    ))}
  </div>
);
