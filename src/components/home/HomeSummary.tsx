// 전체 요약 (TODO 125): 한국장·미국장이 서로 다른 화면. 지금 시간의 시장이 먼저 열리고 버튼으로 바꿈
import React, { useState } from 'react';
import dayjs from 'dayjs';
import { ChevronLeft } from 'lucide-react';
import { KrSummary } from './KrSummary';
import { UsSummary } from './UsSummary';
import { isUsTime, koreanDate, type KrIndex, type Market } from './homeModel';
import { FOCUS, RefreshButton } from './homeUi';
import { Segmented, type Nav } from './summaryUi';
import { useSummaryData, type SummaryData } from './useSummaryData';

const MARKET_OPTIONS = [
  ['KR', '한국장'],
  ['US', '미국장'],
] as const;

const asOf = (market: Market, data: SummaryData): string => {
  if (market === 'US') {
    const date = data.indices.data?.NASDAQ?.quote.date;
    return date ? `${koreanDate(date)} 기준` : '';
  }
  const day = data.day.data;
  if (!day) return '';
  return day.date === dayjs().format('YYYYMMDD') ? `오늘 ${day.lastSync.slice(11, 16)} 집계` : `${koreanDate(day.date)} 장 마감 기준`;
};

export const HomeSummary: React.FC<{ onNavigate: Nav }> = ({ onNavigate }) => {
  const [market, setMarket] = useState<Market>(() => (isUsTime(new Date().getHours()) ? 'US' : 'KR'));
  const [krIndex, setKrIndex] = useState<KrIndex>('KOSPI');
  const { data, refreshing, lastRefreshedAt, reload } = useSummaryData(market, krIndex);

  return (
    <div className="w-full max-w-[1200px] mx-auto space-y-2.5 sm:space-y-3.5 pb-2.5 sm:pb-3.5 lg:pb-4 animate-fadeIn">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNavigate('HOME', 'HOME')}
              aria-label="HOME으로"
              className={`-ml-2 h-11 sm:h-9 pl-1 pr-2 inline-flex items-center gap-0.5 rounded-pill text-sm text-muted hover:text-ink hover:bg-surface-soft cursor-pointer ${FOCUS}`}
            >
              <ChevronLeft aria-hidden className="w-4 h-4" />
              HOME
            </button>
            <h1 className="text-[22px] font-bold tracking-tight text-ink">전체 요약</h1>
          </div>
          <p className="min-h-5 text-[13px] text-muted num">{asOf(market, data)}</p>
        </div>
        <RefreshButton refreshing={refreshing} lastRefreshedAt={lastRefreshedAt} onRefresh={reload} />
        <div className="w-full sm:w-auto">
          <Segmented label="시장" options={MARKET_OPTIONS} value={market} onChange={setMarket} />
        </div>
      </header>
      {market === 'KR' ? (
        <KrSummary data={data} index={krIndex} onIndexChange={setKrIndex} onNavigate={onNavigate} onRetry={reload} />
      ) : (
        <UsSummary data={data} onNavigate={onNavigate} onRetry={reload} />
      )}
    </div>
  );
};
