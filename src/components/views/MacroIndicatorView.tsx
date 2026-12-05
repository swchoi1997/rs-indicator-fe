import React, { useCallback, useMemo } from 'react';
import dayjs from 'dayjs';
import { getMacroIndicators } from '../../api/client';
import type { MacroIndicatorItem, PeriodType, ThemeMode } from '../../types';
import { toInputDate, formatUpdateTime } from '../../utils/formatters';
import { getSyncBadgeText } from '../../constants/menu';
import { MacroCandleChart } from '../charts/MacroCandleChart';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { PeriodSwitch, type PeriodOption } from '../common/PeriodSwitch';
import { EmptyState } from '../common/EmptyState';
import { useCandleHistory } from '../../hooks/useCandleHistory';

// 표시 형식이 정해진 기본 거시 지표 (formatVal·요약 값 규칙). 그 외(관리자가 추가한 Yahoo 지표 등)는 데이터의 단위로 표시
const KNOWN_MACRO_SYMBOLS = new Set(['US10Y', 'KR_BOND_3Y', 'KR3Y', 'GOLD', 'WTI', 'USDKRW', 'USDJPY', '^IXIC', '^GSPC']);

const PERIOD_OPTIONS: PeriodOption[] = [
  { value: 'D', label: '일봉' },
  { value: 'W', label: '주봉' },
  { value: 'M', label: '월봉' },
];

interface MacroIndicatorViewProps {
  itemCode: string;
  targetSymbol?: string;
  startDate: string;
  endDate: string;
  periodType: PeriodType;
  onPeriodTypeChange: (val: PeriodType) => void;
  onStartDateChange: (val: string) => void;
  theme: ThemeMode;
  refreshKey?: number;
}

export const MacroIndicatorView: React.FC<MacroIndicatorViewProps> = ({
  itemCode,
  targetSymbol,
  startDate,
  endDate,
  periodType,
  onPeriodTypeChange,
  onStartDateChange,
  theme,
  refreshKey,
}) => {
  const symbolCode = targetSymbol || itemCode;
  const fetcher = useCallback(
    (start: string, end: string) => getMacroIndicators(start, end, symbolCode, periodType),
    [symbolCode, periodType]
  );
  // 넉넉히 받아 두고(캐시) 상단 날짜 범위는 보이는 구간만 결정
  const { rows: data, isInitialLoading, isFetching, error, loadOlder } = useCandleHistory<MacroIndicatorItem>({
    cacheKey: `macro:${symbolCode}:${periodType}`,
    fetcher,
    periodType,
    windowStart: startDate,
    refreshKey,
  });

  // 기본 지표가 아니면 "35.08 pt"처럼 자기 단위로 표시 (formatVal은 짧은 심볼에 $를 붙임)
  const unit = data.find((d) => d.unit)?.unit ?? '';
  const customFormat = useMemo(() => {
    if (KNOWN_MACRO_SYMBOLS.has(itemCode)) return undefined;
    return (v: number) => {
      const num = Math.round(v * 100) / 100;
      const safe = Object.is(num, -0) ? 0 : num;
      const text = safe.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return unit ? `${text} ${unit}` : text;
    };
  }, [itemCode, unit]);

  const processedData = useMemo(() => {
    return data.map((d, i) => {
      const prevClose = i > 0 ? data[i - 1].close ?? data[i - 1].value : d.value;
      const open = d.open != null ? d.open : prevClose;
      const close = d.close != null ? d.close : d.value;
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

  // 월봉은 1년 범위면 봉이 12개뿐이라, 조회 기간이 5년보다 짧으면 5년으로 넓힘
  const handlePeriodSelect = (val: PeriodType) => {
    onPeriodTypeChange(val);
    if (val === 'M') {
      const minStart = dayjs(toInputDate(endDate)).subtract(5, 'year').format('YYYYMMDD');
      if (startDate > minStart) {
        onStartDateChange(minStart);
      }
    }
  };

  if (isInitialLoading) {
    return <LoadingSpinner message="거시 경제 데이터를 불러오는 중입니다..." />;
  }

  // 시세 헤더는 종료일까지의 마지막 봉 기준
  const quoteData = processedData.filter((d) => d.date <= endDate);
  if (quoteData.length === 0) {
    return <EmptyState title={error ?? '조회된 거시 경제 데이터가 없습니다.'} />;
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

  const formatSummaryVal = (val: number) => {
    if (itemCode === 'USDKRW') {
      return `${Number(val).toLocaleString()} 원`;
    } else if (itemCode === 'USDJPY') {
      const rounded = Math.round(val * 1000) / 1000;
      return `${rounded.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} 엔`;
    } else if (itemCode === 'US10Y' || itemCode === 'KR_BOND_3Y' || itemCode === 'KR3Y') {
      const rounded = Math.round(val * 1000) / 1000;
      return `${rounded.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} %`;
    } else if (itemCode === 'WTI' || itemCode === 'GOLD') {
      const rounded = Math.round(val * 1000) / 1000;
      return `$ ${rounded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (customFormat) return customFormat(val);
    return `${Number(val).toLocaleString()}`;
  };

  const formatSummaryDiff = (diffVal: number) => {
    const prefix = diffVal >= 0 ? '+' : '';
    if (itemCode === 'US10Y' || itemCode === 'KR_BOND_3Y' || itemCode === 'KR3Y') {
      return `${prefix}${(Math.round(diffVal * 1000) / 1000).toFixed(3)}%p`;
    }
    if (itemCode === 'USDJPY') {
      return `${prefix}${(Math.round(diffVal * 1000) / 1000).toFixed(3)}엔`;
    }
    if (itemCode === 'USDKRW') {
      return `${prefix}${Math.round(diffVal).toLocaleString()}원`;
    }
    if (customFormat && unit) return `${prefix}${diffVal.toFixed(2)} ${unit}`;
    return `${prefix}${diffVal.toFixed(2)}`;
  };

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline shadow-flat space-y-3 sm:space-y-4">
      {/* 시세 헤더: 최신 값을 크게, 등락·기준일·전일 값은 보조 정보로 */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-xl sm:text-3xl font-bold tracking-tight text-ink font-mono num">
              {formatSummaryVal(latestVal)}
            </span>
            <span
              className={`text-sm sm:text-base font-semibold font-mono num ${
                isUp ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              {isUp ? '▲ ' : '▼ '}
              {formatSummaryDiff(diff)} ({diffPct >= 0 ? '+' : ''}
              {diffPct.toFixed(2)}%)
            </span>
          </div>
          <div className="text-xs text-muted">
            <span className="num">{formatUpdateTime(latest)}</span> 기준
            {prev && (
              <>
                {' · '}
                <span title={`${prevLabel} 기준일: ${formatUpdateTime(prev)}`}>
                  {prevLabel} <span className="font-mono num text-ink">{formatSummaryVal(prevVal)}</span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted shrink-0 sm:pt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          <span>{getSyncBadgeText('MACRO', itemCode)}</span>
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
          formatValue={customFormat}
          toolbarStart={
            <PeriodSwitch options={PERIOD_OPTIONS} value={periodType} onChange={handlePeriodSelect} />
          }
        />
      </div>
    </div>
  );
};
