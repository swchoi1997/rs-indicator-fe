// 오늘의 수집 시간표: 0~24시 가로축, 분류마다 한 줄. 오늘 수집이 도는 시각마다 눈금, 지금 시각에 세로선
import React from 'react';
import type { LaneStatus, TimelineLane } from './dashboardModel';

const DAY = 1440;
const AXIS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

const STATUS: Record<LaneStatus, { dot: string; text: string; label: string }> = {
  ok: { dot: 'bg-emerald-600 dark:bg-emerald-500', text: 'text-ink', label: '정상' },
  failed: { dot: 'bg-red-600 dark:bg-red-500', text: 'text-red-600 dark:text-red-400', label: '실패 있음' },
  off: { dot: 'border border-subtle', text: 'text-muted', label: '꺼짐' },
  none: { dot: 'border border-subtle', text: 'text-muted', label: '기록 없음' },
};

const pad = (n: number) => String(n).padStart(2, '0');
const todayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// 다음 수집: 오늘이면 시각만, 아니면 날짜까지
const nextText = (next: string | null, now: Date) => {
  if (!next) return null;
  return next.startsWith(todayKey(now)) ? next.slice(11, 16) : `${next.slice(5, 7)}/${next.slice(8, 10)} ${next.slice(11, 16)}`;
};

const LaneBar: React.FC<{ minutes: number[]; nowMin: number; dim: boolean }> = ({ minutes, nowMin, dim }) => (
  <div className={`relative h-8 rounded-md bg-surface-soft overflow-hidden ${dim ? 'opacity-50' : ''}`}>
    {/* 3시간 눈금선 */}
    {AXIS.slice(1, -1).map((h) => (
      <span key={h} aria-hidden className="absolute top-0 bottom-0 w-px bg-hairline" style={{ left: `${(h / 24) * 100}%` }} />
    ))}
    <svg viewBox={`0 0 ${DAY} 10`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 w-full h-full">
      <g className="text-ink/25" stroke="currentColor">
        {minutes
          .filter((m) => m < nowMin)
          .map((m) => (
            <line key={m} x1={m + 0.5} x2={m + 0.5} y1={2} y2={8} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          ))}
      </g>
      <g className="text-ink" stroke="currentColor">
        {minutes
          .filter((m) => m >= nowMin)
          .map((m) => (
            <line key={m} x1={m + 0.5} x2={m + 0.5} y1={1.5} y2={8.5} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          ))}
      </g>
    </svg>
    <span aria-hidden className="absolute -top-px -bottom-px w-0.5 bg-accent-magenta" style={{ left: `${(nowMin / DAY) * 100}%` }} />
    {minutes.length === 0 && <span className="absolute inset-0 flex items-center justify-center text-xs text-muted">오늘은 수집 없음</span>}
  </div>
);

export const ScheduleTimeline: React.FC<{
  lanes: TimelineLane[];
  now: Date;
  activeLane: string | null;
  onLane: (code: string | null) => void;
}> = ({ lanes, now, activeLane, onLane }) => {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowLabel = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return (
    <section aria-labelledby="timeline-title" className="rounded-panel border border-hairline bg-surface p-4 sm:p-5 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 mb-4">
        <div className="min-w-0">
          <h2 id="timeline-title" className="font-display text-base font-semibold tracking-tight">
            오늘의 수집 시간표
          </h2>
          <p className="text-xs text-muted mt-0.5">눈금 하나가 수집 한 번입니다. 줄을 누르면 아래 목록이 그 분류만 보입니다.</p>
        </div>
        <p className="text-xs text-muted flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="w-0.5 h-3.5 bg-accent-magenta" />
            지금 <span className="num text-ink">{nowLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="w-0.5 h-3.5 bg-ink/25" />
            지난 수집
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="w-0.5 h-3.5 bg-ink" />
            남은 수집
          </span>
        </p>
      </div>

      {/* 시각 눈금 (막대 칸에만) */}
      <div className="hidden md:grid grid-cols-[9rem_minmax(0,1fr)_10rem] gap-3 mb-1" aria-hidden>
        <span />
        <div className="relative h-4 text-[11px] text-subtle num">
          {AXIS.map((h) => (
            <span key={h} className={`absolute whitespace-nowrap ${h === 0 ? '' : h === 24 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${(h / 24) * 100}%` }}>
              {h}시
            </span>
          ))}
        </div>
        <span />
      </div>

      {/* 모바일: 막대가 화면 폭 전체라 6시간 간격 눈금을 위에 한 번 */}
      <div className="md:hidden relative h-4 mb-1 text-[11px] text-subtle num" aria-hidden>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h} className={`absolute whitespace-nowrap ${h === 0 ? '' : h === 24 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${(h / 24) * 100}%` }}>
            {h}시
          </span>
        ))}
      </div>

      <ul className="space-y-1">
        {lanes.map((l) => {
          const st = STATUS[l.status];
          const next = nextText(l.next, now);
          const active = activeLane === l.code;
          const remaining = l.minutes.filter((m) => m >= nowMin).length;
          return (
            <li key={l.code}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onLane(active ? null : l.code)}
                aria-label={`${l.label}: 오늘 ${l.minutes.length}번 중 ${remaining}번 남음, ${st.label}${next ? `, 다음 ${next}` : ''}`}
                className={`w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[9rem_minmax(0,1fr)_10rem] items-center gap-x-3 gap-y-1.5 px-2 py-2 -mx-2 rounded-md text-left cursor-pointer transition-colors ${
                  active ? 'bg-surface-soft ring-1 ring-ink' : 'hover:bg-surface-soft'
                }`}
              >
                <span className="text-sm font-medium text-ink truncate">{l.label}</span>
                <span className="col-span-2 md:col-span-1 row-start-2 md:row-start-auto">
                  <LaneBar minutes={l.minutes} nowMin={nowMin} dim={l.status === 'off'} />
                </span>
                <span className="flex items-center justify-end md:justify-start gap-2 text-xs whitespace-nowrap">
                  <span aria-hidden className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                  <span className={st.text}>{st.label}</span>
                  {next && (
                    <span className="text-muted">
                      다음 <span className="num text-ink">{next}</span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
