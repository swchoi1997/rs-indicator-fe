import React, { useEffect } from 'react';
import type { CatalogDataset, CatalogJob, CatalogWarning } from '../../types';
import { WARNING_META, worstTone, type Tone } from './catalogWarnings.ts';

export { WARNING_META, worstTone };

// 데이터 카탈로그 공통 표시: 출처 짧은 이름, 경고 배지, 날짜·스케줄 요약, 화면 간 이동 링크

export const PROVIDER_SHORT: Record<string, string> = {
  TOSS: '토스',
  TOSS_INDEX: '토스',
  YFINANCE: 'Yahoo',
  FRED: 'FRED',
  ECOS: 'ECOS',
  BIS: 'BIS',
  FDR: 'FDR',
  INTERNAL: '내부 SQL',
  TRADINGVIEW: 'TradingView',
};

/** 외부 차트로 보여 주고 수집하지 않는 데이터 (미국 관심 종목) */
export const isExternalView = (d: CatalogDataset): boolean => d.viewer === 'TRADINGVIEW';
export const EXTERNAL_VIEW_NOTE = 'TradingView 차트로 보여 줌 · 수집 안 함';

const TONE_CLASS: Record<Tone, string> = {
  error: 'text-red-600 dark:text-red-400 border-red-500/40',
  warn: 'text-amber-700 dark:text-amber-400 border-amber-500/40',
  info: 'text-muted border-hairline',
};

export const WarningBadges: React.FC<{ warnings: CatalogWarning[]; hideInfo?: boolean }> = ({ warnings, hideInfo }) => {
  const shown = warnings.filter((w) => !(hideInfo && WARNING_META[w]?.tone === 'info'));
  if (shown.length === 0) return null;
  return (
    <>
      {shown.map((w) => {
        const meta = WARNING_META[w] ?? { label: w, tone: 'info' as Tone, help: w };
        return (
          <span key={w} title={meta.help} className={`inline-flex items-center h-5 px-2 rounded-pill border text-[11px] whitespace-nowrap ${TONE_CLASS[meta.tone]}`}>
            {meta.label}
          </span>
        );
      })}
    </>
  );
};

// YYYYMMDD → YYYY-MM-DD
export const formatYmd = (v: string | null | undefined): string =>
  v && v.length === 8 ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : '-';

export const scheduleText = (job: CatalogJob): string => {
  if (!job.has_schedule) return '스케줄 없음';
  if (!job.is_enabled) return '스케줄 꺼짐';
  return `${job.day_of_week} · ${job.hour}시 · ${job.minute}분`;
};

export const datasetProviders = (d: CatalogDataset): string =>
  isExternalView(d) ? 'TradingView' : Array.from(new Set(d.sources.map((s) => PROVIDER_SHORT[s.provider] ?? s.provider))).join(' + ') || '수집 배치 없음';

// 관리자 화면 사이 이동 (#section/key → AdminApp이 화면을 바꾸고 해당 줄로 스크롤)
export const focusHref = (section: 'menu' | 'collect', key: string) => `#${section}/${encodeURIComponent(key)}`;

// focusKey가 가리키는 줄(data-focus)로 스크롤하고 잠깐 강조. ready: 목록을 다 불러왔는지
export function useFocusRow(focusKey: string | null | undefined, ready: boolean) {
  useEffect(() => {
    if (!focusKey || !ready) return;
    const el = document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focusKey)}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ring-2', 'ring-ink', 'ring-inset');
    const timer = window.setTimeout(() => el.classList.remove('ring-2', 'ring-ink', 'ring-inset'), 2500);
    return () => window.clearTimeout(timer);
  }, [focusKey, ready]);
}
