// 전체 요약: PC에서 한 화면에 보이도록 촘촘하게 (2026-11-26)
// 1줄: 외국인 누적 · 오늘 주체별 순매수 · 주요국 기준금리 / 2줄: 지수 4 + 거시 6 타일 / 3줄: 관심 종목
import React, { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Sparkline } from '../Sparkline';
import { INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL } from '../../constants/menu';
import { INDEX_CODES, MACRO_SYMBOLS, formatCurrencyDetail, indexNav, indexOrder, isUsTime, type IndexPriority } from './homeModel';
import { CARD, FOCUS, PRESSABLE, RefreshButton, SectionError, Skeleton, TextLink, arrowOf, toneClass } from './homeUi';
import { FlowBars } from './FlowBars';
import { QuoteTile } from './QuoteTile';
import { RateTable } from './RateTable';
import { StockChips } from './StockChips';
import type { HomeData } from './useHomeData';

type Nav = (categoryCode: string, itemCode: string, symbol?: string) => void;

// 모바일은 위아래로 길어서 영역 바로가기를 둠 (PC는 한 화면이라 숨김)
const JUMPS = [
  { id: 'sum-flow', label: '수급' },
  { id: 'sum-rates', label: '금리' },
  { id: 'sum-quotes', label: '지수·거시' },
  { id: 'sum-stocks', label: '종목' },
];

const jumpTo = (id: string) => {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
};

const CardTitle: React.FC<{ id?: string; children: React.ReactNode; note?: React.ReactNode }> = ({ id, children, note }) => (
  <span className="flex items-baseline justify-between gap-2 min-w-0">
    <span id={id} className="text-sm font-semibold text-ink truncate">
      {children}
    </span>
    {note && <span className="text-[11px] text-muted num shrink-0">{note}</span>}
  </span>
);

// 집계 시각 "MM-DD HH:mm" (시각이 없으면 날짜만)
const flowTime = (flow: HomeData['flow']['data']): string => {
  if (!flow) return '';
  if (flow.lastSync && flow.lastSync.includes('-')) return flow.lastSync.slice(5, 16);
  return flow.dt && flow.dt.length === 8 ? `${flow.dt.slice(4, 6)}-${flow.dt.slice(6, 8)}` : '';
};

const PRIORITY_OPTIONS = (usNow: boolean) =>
  [
    ['AUTO', `자동(${usNow ? '미국장' : '한국장'})`],
    ['KR', '한국 먼저'],
    ['US', '미국 먼저'],
  ] as const;

export const HomeSummary: React.FC<{
  data: HomeData;
  refreshing: boolean;
  lastRefreshedAt: string;
  onRefresh: () => void;
  onNavigate: Nav;
}> = ({ data, refreshing, lastRefreshedAt, onRefresh, onNavigate }) => {
  const [priority, setPriority] = useState<IndexPriority>('AUTO');
  const usNow = isUsTime(new Date().getHours());
  const order = indexOrder(priority, new Date().getHours());
  const foreign = data.foreign.data;
  const flow = data.flow.data;
  const rates = data.rates.data;
  const goRates = () => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES');

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-3 pb-16 lg:pb-4 animate-fadeIn">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('HOME', 'HOME')}
              aria-label="HOME으로"
              className={`-ml-2 h-11 sm:h-9 pl-1 pr-2 inline-flex items-center gap-0.5 rounded-pill text-sm text-muted hover:text-ink hover:bg-surface-soft cursor-pointer ${FOCUS}`}
            >
              <ChevronLeft aria-hidden className="w-4 h-4" />
              HOME
            </button>
            <h1 className="text-xl font-bold tracking-tight text-ink truncate">전체 요약</h1>
          </div>
          <RefreshButton refreshing={refreshing} lastRefreshedAt={lastRefreshedAt} onRefresh={onRefresh} />
        </div>
        <nav aria-label="영역 바로가기" className="lg:hidden grid grid-cols-4 gap-1.5">
          {JUMPS.map((j) => (
            <button
              key={j.id}
              type="button"
              onClick={() => jumpTo(j.id)}
              className={`h-11 rounded-pill border border-hairline bg-surface text-sm text-ink hover:border-ink/40 hover:bg-surface-soft cursor-pointer ${FOCUS}`}
            >
              {j.label}
            </button>
          ))}
        </nav>
      </header>

      {/* 1줄: 수급 2칸 + 기준금리 */}
      <div className="grid gap-3 lg:grid-cols-12">
        <button
          id="sum-flow"
          type="button"
          onClick={() => onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL)}
          className={`lg:col-span-5 p-4 flex flex-col gap-2 min-w-0 scroll-mt-4 ${CARD} ${PRESSABLE}`}
        >
          <CardTitle note="코스피">외국인 2년 누적 순매수</CardTitle>
          {foreign ? (
            <>
              <span className="text-2xl font-bold text-ink num tracking-tight truncate">{formatCurrencyDetail(foreign.latestCum)}</span>
              <span className="block w-full lg:mt-auto">
                <Sparkline data={foreign.sparkline} width="100%" height={84} isUp={foreign.diff30 >= 0} strokeWidth={1.75} />
              </span>
              <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
                <span className="text-muted">
                  전주 대비{' '}
                  <span className={`font-semibold num ${toneClass(foreign.weeklyDiff)}`}>
                    {arrowOf(foreign.weeklyDiff)} {formatCurrencyDetail(foreign.weeklyDiff)}
                  </span>
                </span>
                <span className="text-muted">
                  30주 전 대비{' '}
                  <span className={`font-semibold num ${toneClass(foreign.diff30)}`}>
                    {arrowOf(foreign.diff30)} {formatCurrencyDetail(foreign.diff30)}
                  </span>
                </span>
              </span>
            </>
          ) : data.foreign.status === 'loading' ? (
            <>
              <Skeleton className="h-8 w-44" />
              <Skeleton className="h-10 w-full" />
            </>
          ) : data.foreign.status === 'ok' ? (
            <span className="text-sm text-muted">데이터가 없습니다.</span>
          ) : null}
        </button>

        <div className={`relative lg:col-span-4 p-4 flex flex-col gap-2.5 min-w-0 ${CARD} transition-colors hover:border-ink/40`}>
          {/* 제목 버튼이 카드 전체를 덮어 카드 어디를 눌러도 이동 */}
          <button
            type="button"
            onClick={() => onNavigate('INVESTOR', 'INVESTOR_DAILY_NET', 'KOSPI')}
            className="text-left cursor-pointer outline-none after:absolute after:inset-0 after:rounded-panel focus-visible:after:outline-solid focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[#0075de]"
          >
            <CardTitle note={flowTime(flow)}>오늘 주체별 순매수</CardTitle>
          </button>
          {flow ? (
            <div className="flex-1 flex flex-col justify-center">
              <FlowBars flow={flow} />
            </div>
          ) : data.flow.status === 'loading' ? (
            <div className="flex-1 space-y-2.5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-5 w-full" />
              ))}
            </div>
          ) : data.flow.status === 'ok' ? (
            <p className="text-sm text-muted">데이터가 없습니다.</p>
          ) : null}
          <p className="text-[11px] text-muted">장중 5분마다 다시 집계 · 코스피</p>
        </div>

        <section id="sum-rates" aria-labelledby="sum-rates-title" className={`lg:col-span-3 p-4 flex flex-col gap-1.5 min-w-0 scroll-mt-4 ${CARD}`}>
          <CardTitle id="sum-rates-title">주요국 기준금리</CardTitle>
          {rates ? (
            <RateTable rates={rates} onOpen={goRates} />
          ) : data.rates.status === 'loading' ? (
            <Skeleton className="h-32 w-full" />
          ) : data.rates.status === 'ok' ? (
            <p className="text-sm text-muted">데이터가 없습니다.</p>
          ) : (
            <SectionError what="기준금리" onRetry={onRefresh} />
          )}
        </section>
      </div>
      {(data.foreign.status === 'error' || data.flow.status === 'error') && <SectionError what="수급 데이터" onRetry={onRefresh} />}

      {/* 2줄: 시장 지수 4 + 거시 6 */}
      <section id="sum-quotes" aria-labelledby="sum-quotes-title" className={`p-3 sm:p-4 space-y-2.5 scroll-mt-4 ${CARD}`}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <h2 id="sum-quotes-title" className="text-sm font-semibold text-ink">
            시장 지수 · 거시 경제 <span className="ml-1 text-[11px] font-normal text-muted">전일 대비 · 30일 흐름</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="지수 순서" className="inline-flex p-0.5 rounded-pill border border-hairline bg-surface">
              {PRIORITY_OPTIONS(usNow).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={priority === mode}
                  onClick={() => setPriority(mode)}
                  className={`h-11 sm:h-7 px-2.5 rounded-pill text-xs cursor-pointer transition-colors ${FOCUS} ${
                    priority === mode ? 'bg-ink text-canvas font-medium' : 'text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <TextLink onClick={() => onNavigate('MACRO', 'US10Y', 'US10Y')}>거시 경제 전체</TextLink>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {order.map((code) => {
            const meta = INDEX_CODES.find((c) => c.code === code);
            return (
              <QuoteTile
                key={code}
                compact
                title={meta?.name ?? code}
                quote={data.indices.data[code]}
                loading={data.indices.status === 'loading'}
                onClick={() => {
                  const nav = indexNav(code);
                  onNavigate('MARKET', nav.item, nav.symbol);
                }}
              />
            );
          })}
          {MACRO_SYMBOLS.map((m) => (
            <QuoteTile
              key={m.symbol}
              compact
              title={m.name}
              quote={data.macro.data[m.symbol]}
              loading={data.macro.status === 'loading'}
              onClick={() => onNavigate('MACRO', m.symbol, m.symbol)}
            />
          ))}
        </div>
        {data.indices.status === 'error' && <SectionError what="지수" onRetry={onRefresh} />}
        {data.macro.status === 'error' && <SectionError what="거시 지표" onRetry={onRefresh} />}
      </section>

      {/* 3줄: 관심 종목 */}
      <section id="sum-stocks" aria-labelledby="sum-stocks-title" className={`p-3 sm:p-4 space-y-2 scroll-mt-4 ${CARD}`}>
        <h2 id="sum-stocks-title" className="text-sm font-semibold text-ink">
          관심 종목
          {data.stocks.data.length === 0 && data.stocks.status !== 'loading' && <span className="ml-1 text-[11px] font-normal text-muted">예시 종목</span>}
        </h2>
        {data.stocks.status === 'loading' ? <Skeleton className="h-8 w-full" /> : <StockChips stocks={data.stocks.data} onNavigate={onNavigate} compact />}
        {data.stocks.status === 'error' && <SectionError what="관심 종목" onRetry={onRefresh} />}
      </section>
    </div>
  );
};
