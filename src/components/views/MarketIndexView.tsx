import React, { useCallback, useMemo } from 'react';
import { getIndexCandles } from '../../api/client';
import type { MarketIndexCandle, PeriodType, ThemeMode } from '../../types';
import { formatUpdateTime } from '../../utils/formatters';
import { getSyncBadgeText } from '../../constants/menu';
import { MacroCandleChart } from '../charts/MacroCandleChart';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { PeriodSwitch, type PeriodOption } from '../common/PeriodSwitch';
import { EmptyState } from '../common/EmptyState';
import { useCandleHistory } from '../../hooks/useCandleHistory';
import { marketIndexFormat } from './marketIndexModel';

// 지수 캔들은 일봉·주봉만 제공 (월봉 VIEW 없음)
const PERIOD_OPTIONS: PeriodOption[] = [
  { value: 'D', label: '일봉' },
  { value: 'W', label: '주봉' },
];

interface MarketIndexViewProps {
  itemCode: string;
  targetSymbol?: string;
  startDate: string;
  endDate: string;
  periodType: PeriodType;
  onPeriodTypeChange: (val: PeriodType) => void;
  theme: ThemeMode;
  refreshKey?: number;
}

export const MarketIndexView: React.FC<MarketIndexViewProps> = ({
  itemCode,
  targetSymbol,
  startDate,
  endDate,
  periodType,
  onPeriodTypeChange,
  theme,
  refreshKey,
}) => {
  const symbolCode = targetSymbol || itemCode;
  const fetcher = useCallback(
    (start: string, end: string) => getIndexCandles(start, end, symbolCode, periodType),
    [symbolCode, periodType]
  );
  // 넉넉히 받아 두고(캐시) 상단 날짜 범위는 보이는 구간만 결정
  const { rows: data, isInitialLoading, isFetching, error, loadOlder } = useCandleHistory<MarketIndexCandle>({
    cacheKey: `index:${symbolCode}:${periodType}`,
    fetcher,
    periodType,
    windowStart: startDate,
    refreshKey,
  });

  const processedData = useMemo(() => {
    return data.map((d, i) => {
      const prevClose = i > 0 ? data[i - 1].close ?? 0 : d.close ?? d.open ?? 0;
      const open = d.open != null ? d.open : prevClose;
      const close = d.close != null ? d.close : open;
      const high = d.high != null ? d.high : Math.max(open, close);
      const low = d.low != null ? d.low : Math.min(open, close);
      return {
        date: d.date,
        open,
        high,
        low,
        close,
        value: close,
      };
    });
  }, [data]);

  if (isInitialLoading) {
    return <LoadingSpinner message="시장 지수 데이터를 불러오는 중입니다..." />;
  }

  // 시세 헤더는 종료일까지의 마지막 봉 기준
  const quoteData = processedData.filter((d) => d.date <= endDate);
  if (quoteData.length === 0) {
    return <EmptyState title={error ?? '조회된 시장 지수 데이터가 없습니다.'} />;
  }

  const latest = quoteData[quoteData.length - 1];
  const prev = quoteData.length > 1 ? quoteData[quoteData.length - 2] : null;
  const latestVal = latest.close;
  const prevVal = prev ? prev.close : latestVal;
  const diff = latestVal - prevVal;
  const diffPct = prevVal ? (diff / Math.abs(prevVal)) * 100 : 0;
  const isUp = diff >= 0;
  // 비교 기준 봉 이름 (일봉: 전일, 주봉: 전주, 월봉: 전월)
  const prevLabel = periodType === 'W' ? '전주' : periodType === 'M' ? '전월' : '전일';

  // 위쪽 숫자와 차트가 같은 규칙 (나스닥·S&P500 $, 나머지 pt) (TODO 033)
  const formatVal = marketIndexFormat(itemCode, targetSymbol);

  const formatDiff = (v: number) => {
    const prefix = v >= 0 ? '+' : '';
    return `${prefix}${v.toFixed(2)}`;
  };

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3 sm:space-y-4">
      {/* 시세 헤더: 최신 지수를 크게, 등락·기준일·전일 값은 보조 정보로 */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-ink font-mono num">
              {formatVal(latestVal)}
            </span>
            <span
              className={`text-sm sm:text-base font-semibold font-mono num ${
                isUp ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              {isUp ? '▲ ' : '▼ '}
              {formatDiff(diff)} ({diffPct >= 0 ? '+' : ''}
              {diffPct.toFixed(2)}%)
            </span>
          </div>
          <div className="text-xs text-muted">
            <span className="num">{formatUpdateTime(latest)}</span> 기준
            {prev && (
              <>
                {' · '}
                <span title={`${prevLabel} 기준일: ${formatUpdateTime(prev)}`}>
                  {prevLabel} <span className="font-mono num text-ink">{formatVal(prevVal)}</span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted shrink-0 sm:pt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          <span>{getSyncBadgeText('MARKET', itemCode, targetSymbol)}</span>
        </div>
      </div>

      {/* 봉차트 (차트 위 한 줄: 봉 주기 스위처 + 보조지표 + 범례) */}
      <div className="pt-3 sm:pt-4 border-t border-hairline">
        <MacroCandleChart
          data={processedData}
          symbol={itemCode}
          visibleFrom={startDate}
          visibleTo={endDate}
          resetKey={`${symbolCode}:${periodType}`}
          onReachStart={loadOlder}
          isFetching={isFetching}
          theme={theme}
          formatValue={formatVal}
          toolbarStart={
            <PeriodSwitch options={PERIOD_OPTIONS} value={periodType} onChange={onPeriodTypeChange} />
          }
        />
      </div>
    </div>
  );
};
