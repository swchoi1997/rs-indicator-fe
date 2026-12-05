// HOME·전체 요약 새 화면 공용 조각: 등락 색, 자리 표시, 영역 오류, 새로고침, 영역 제목
import React from 'react';
import { RefreshCw } from 'lucide-react';

// 한국 관례: 상승 빨강, 하락 파랑, 변화 없음 회색
export const toneClass = (v: number | null | undefined): string =>
  v === null || v === undefined || v === 0 || Number.isNaN(v) ? 'text-muted' : v > 0 ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400';

export const arrowOf = (v: number): string => (v > 0 ? '▲' : v < 0 ? '▼' : '');

// 포커스 표시는 outline 으로 (카드의 shadow-flat 이 box-shadow 를 !important 로 지워 ring 이 안 보임)
export const FOCUS = 'outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0075de]';
export const CARD = 'bg-surface border border-hairline rounded-panel shadow-flat';
// 눌러서 이동하는 타일 (키보드 포커스 표시 포함)
export const PRESSABLE = `text-left cursor-pointer transition-colors hover:border-ink/40 ${FOCUS}`;

/** 값이 오기 전 같은 높이의 자리 */
export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-6 w-24' }) => (
  <span aria-hidden className={`inline-block rounded-md bg-surface-soft animate-pulse motion-reduce:animate-none ${className}`} />
);

export const SectionError: React.FC<{ onRetry: () => void; what: string }> = ({ onRetry, what }) => (
  <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-muted">
    <span>{what}을(를) 불러오지 못했습니다.</span>
    <button type="button" onClick={onRetry} className={`h-11 sm:h-8 px-3 rounded-pill border border-hairline text-ink hover:bg-surface-soft cursor-pointer ${FOCUS}`}>
      다시 시도
    </button>
  </div>
);

export const RefreshButton: React.FC<{ refreshing: boolean; lastRefreshedAt: string; onRefresh: () => void }> = ({ refreshing, lastRefreshedAt, onRefresh }) => (
  <div className="flex items-center gap-2 shrink-0">
    {lastRefreshedAt && (
      <span className="text-xs text-muted">
        갱신 <span className="num">{lastRefreshedAt.slice(0, 5)}</span>
      </span>
    )}
    <button
      type="button"
      onClick={onRefresh}
      disabled={refreshing}
      aria-label="데이터 새로고침"
      title="데이터 새로고침"
      className={`w-11 h-11 sm:w-9 sm:h-9 rounded-pill border border-hairline text-ink hover:bg-surface-soft flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-default ${FOCUS}`}
    >
      <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} />
    </button>
  </div>
);

export const SectionHeader: React.FC<{ id: string; title: string; note?: string; children?: React.ReactNode }> = ({ id, title, note, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1">
    <h2 id={id} className="text-lg sm:text-xl font-bold tracking-tight text-ink">
      {title}
      {note && <span className="ml-2 text-sm font-normal text-muted">{note}</span>}
    </h2>
    {children}
  </div>
);

export const TextLink: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button type="button" onClick={onClick} className={`min-h-11 sm:min-h-0 text-sm text-muted hover:text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer ${FOCUS}`}>
    {children}
  </button>
);

