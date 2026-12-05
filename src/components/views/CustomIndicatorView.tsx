import React, { useCallback, useMemo } from 'react';
import { getCustomIndicatorCandles } from '../../api/client';
import type { CustomIndicatorCandle, PeriodType, ThemeMode } from '../../types';
import { formatUpdateTime } from '../../utils/formatters';
import { getSyncBadgeText } from '../../constants/menu';
import { MacroCandleChart } from '../charts/MacroCandleChart';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { PeriodSwitch, type PeriodOption } from '../common/PeriodSwitch';
import { EmptyState } from '../common/EmptyState';
import { useCandleHistory } from '../../hooks/useCandleHistory';

const PERIOD_OPTIONS: PeriodOption[] = [
  { value: 'D', label: '일봉' },
  { value: 'W', label: '주봉' },
  { value: 'M', label: '월봉' },
];

interface CustomIndicatorViewProps {
  code: string;
  startDate: string;
  endDate: string;
  periodType: PeriodType;
  onPeriodTypeChange: (val: PeriodType) => void;
  theme: ThemeMode;
  refreshKey?: number;
}

// 값 크기에 맞춰 소수 자릿수 결정 (사용자 정의 지표는 단위·크기가 제각각)
const formatNumber = (val: number) => {
  const abs = Math.abs(val);
  const digits = abs >= 1000 ? 0 : abs >= 10 ? 2 : 3;
  return val.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

// 관리자가 SQL로 만든 사용자 정의 지표 (봉 데이터는 배치가 미리 계산)
export const CustomIndicatorView: React.FC<CustomIndicatorViewProps> = ({
  code,
  startDate,
  endDate,
  periodType,
  onPeriodTypeChange,
  theme,
  refreshKey,
}) => {
  const fetcher = useCallback(
    (start: string, end: string) => getCustomIndicatorCandles(start, end, code, periodType),
    [code, periodType]
  );
  const { rows: data, isInitialLoading, isFetching, error, loadOlder } = useCandleHistory<CustomIndicatorCandle>({
    cacheKey: `custom:${code}:${periodType}`,
    fetcher,
    periodType,
    windowStart: startDate,
    refreshKey,
  });

  const processedData = useMemo(
    () =>
      data.map((d) => {
        const close = d.close ?? d.value;
        const open = d.open ?? close;
        return {
          date: d.date,
          open,
          high: d.high ?? Math.max(open, close),
          low: d.low ?? Math.min(open, close),
          close,
          value: close,
        };
      }),
    [data]
  );

  if (isInitialLoading) {
    return <LoadingSpinner message="사용자 지표 데이터를 불러오는 중입니다..." />;
  }

  const quoteData = processedData.filter((d) => d.date <= endDate);
  if (quoteData.length === 0) {
    return <EmptyState title={error ?? '조회된 사용자 지표 데이터가 없습니다.'} />;
  }

  const unit = data[data.length - 1]?.unit ?? '';
  const latest = quoteData[quoteData.length - 1];
  const prev = quoteData.length > 1 ? quoteData[quoteData.length - 2] : null;
  const prevVal = prev ? prev.close : latest.close;
  const diff = latest.close - prevVal;
  const diffPct = prevVal ? (diff / Math.abs(prevVal)) * 100 : 0;
  const isUp = diff >= 0;
  const prevLabel = periodType === 'W' ? '전주' : periodType === 'M' ? '전월' : '전일';
  const withUnit = (v: string) => (unit ? `${v} ${unit}` : v);

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline shadow-flat space-y-3 sm:space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-ink font-mono num">
              {withUnit(formatNumber(latest.close))}
            </span>
            <span
              className={`text-sm sm:text-base font-semibold font-mono num ${
                isUp ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              {isUp ? '▲ ' : '▼ '}
              {isUp ? '+' : ''}
              {formatNumber(diff)} ({diffPct >= 0 ? '+' : ''}
              {diffPct.toFixed(2)}%)
            </span>
          </div>
          <div className="text-xs text-muted">
            <span className="num">{formatUpdateTime(latest)}</span> 기준
            {prev && (
              <>
                {' · '}
                {prevLabel} <span className="font-mono num text-ink">{withUnit(formatNumber(prevVal))}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted shrink-0 sm:pt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          <span>{getSyncBadgeText('CUSTOM', code)}</span>
        </div>
      </div>

      <div className="pt-3 sm:pt-4 border-t border-hairline">
        <MacroCandleChart
          data={processedData}
          symbol={code}
          visibleFrom={startDate}
          visibleTo={endDate}
          resetKey={`${code}:${periodType}`}
          onReachStart={loadOlder}
          isFetching={isFetching}
          theme={theme}
          toolbarStart={<PeriodSwitch options={PERIOD_OPTIONS} value={periodType} onChange={onPeriodTypeChange} />}
        />
      </div>
    </div>
  );
};
