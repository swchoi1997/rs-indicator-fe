// 확인할 것: 문제를 원인별로 묶어 쉬운 설명 한 줄과 고치는 버튼 하나
import React from 'react';
import { CheckCircle2, DownloadCloud, ListFilter, Play, Power } from 'lucide-react';
import { BTN_PRIMARY, BTN_SECONDARY } from '../adminStyles';
import type { Problem } from './dashboardModel';

const ACTION: Record<NonNullable<Problem['action']>, { label: string; icon: React.ReactNode }> = {
  run: { label: '지금 다시 수집', icon: <Play className="w-4 h-4" /> },
  enable: { label: '일정 켜기', icon: <Power className="w-4 h-4" /> },
  backfill: { label: '과거 데이터 다시 받기', icon: <DownloadCloud className="w-4 h-4" /> },
};

const names = (list: string[]) => (list.length <= 4 ? list.join(', ') : `${list.slice(0, 4).join(', ')} 외 ${list.length - 4}개`);

export const ProblemList: React.FC<{
  problems: Problem[];
  labelOf: (datasetKey: string) => string;
  jobName: (jobId: string) => string;
  busy: boolean;
  activeId: string | null;
  onAction: (p: Problem) => void;
  onShow: (p: Problem | null) => void;
}> = ({ problems, labelOf, jobName, busy, activeId, onAction, onShow }) => {
  if (problems.length === 0) {
    return (
      <p className="flex items-center gap-2 px-4 py-3 rounded-panel border border-hairline bg-surface text-sm text-ink">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        모든 데이터가 정상적으로 들어오고 있습니다.
      </p>
    );
  }
  return (
    <section aria-labelledby="problems-title" className="rounded-panel border border-hairline bg-surface min-w-0">
      <h2 id="problems-title" className="px-4 sm:px-5 pt-4 font-display text-base font-semibold tracking-tight">
        확인할 것 <span className="num text-muted font-normal">{problems.length}</span>
      </h2>
      <ul className="divide-y divide-hairline">
        {problems.map((p) => {
          const affected = p.datasetKeys.length ? p.datasetKeys.map(labelOf) : p.jobIds.map(jobName);
          const count = p.datasetKeys.length ? `데이터 ${p.datasetKeys.length}개` : `수집 일정 ${p.jobIds.length}개`;
          const action = p.action ? ACTION[p.action] : null;
          const active = activeId === p.id;
          return (
            <li key={p.id} data-problem={p.kind} className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-start gap-3">
              <div className="flex gap-3 min-w-0 flex-1">
                <span aria-hidden className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${p.tone === 'error' ? 'bg-red-600 dark:bg-red-500' : 'bg-amber-500'}`} />
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-ink">
                    <span className="sr-only">{p.tone === 'error' ? '오류: ' : '주의: '}</span>
                    {p.title} <span className="font-normal text-muted">({count})</span>
                  </p>
                  <p className="text-xs text-muted break-words">{p.detail}</p>
                  <p className="text-xs text-ink break-words">{names(affected)}</p>
                  {p.error && (
                    <details className="text-xs text-muted">
                      <summary className="cursor-pointer select-none min-h-10 sm:min-h-6 inline-flex items-center hover:text-ink">오류 내용 보기</summary>
                      <p className="mt-1 p-2 rounded-md bg-surface-soft font-mono break-words whitespace-pre-wrap">{p.error}</p>
                    </details>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pl-5 lg:pl-0 shrink-0">
                {action && (
                  <button type="button" disabled={busy} onClick={() => onAction(p)} className={BTN_PRIMARY}>
                    {action.icon}
                    {action.label}
                  </button>
                )}
                {p.datasetKeys.length + p.jobIds.length > 0 && (
                  <button type="button" aria-pressed={active} onClick={() => onShow(active ? null : p)} className={`${BTN_SECONDARY} ${active ? 'border-ink' : ''}`}>
                    <ListFilter className="w-4 h-4" />
                    {active ? '모두 보기' : '목록에서 보기'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
