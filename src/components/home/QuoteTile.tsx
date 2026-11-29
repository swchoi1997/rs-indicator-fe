// 지수·거시 공용 타일: 이름, 값, 전일 등락, 30일 그래프. 등락이 클수록 왼쪽 막대가 진함
import React from 'react';
import { Sparkline } from '../Sparkline';
import { changeIntensity, formatQuoteValue, signed, type Quote } from './homeModel';
import { CARD, PRESSABLE, Skeleton, arrowOf, toneClass } from './homeUi';

const EDGE_UP = ['bg-red-200 dark:bg-red-900', 'bg-red-400 dark:bg-red-700', 'bg-red-600 dark:bg-red-400'];
const EDGE_DOWN = ['bg-blue-200 dark:bg-blue-900', 'bg-blue-400 dark:bg-blue-700', 'bg-blue-600 dark:bg-blue-400'];

// compact: 전체 요약처럼 타일 10개를 한 번에 보여 줄 때 (여백·글씨·그래프 축소)
export const QuoteTile: React.FC<{ title: string; quote: Quote | undefined; loading: boolean; onClick: () => void; compact?: boolean }> = ({
  title,
  quote,
  loading,
  onClick,
  compact = false,
}) => {
  const edge = !quote || quote.change === 0 ? 'bg-hairline' : (quote.change > 0 ? EDGE_UP : EDGE_DOWN)[changeIntensity(quote.changePct)];
  const box = compact ? 'p-2.5 pl-3.5 gap-0.5 !rounded-xl' : 'p-3.5 sm:p-4 pl-4 sm:pl-5 gap-1 !rounded-2xl';
  return (
    <button type="button" onClick={onClick} className={`relative overflow-hidden min-w-0 flex flex-col ${box} ${CARD} ${PRESSABLE}`}>
      <span aria-hidden className={`absolute left-0 top-0 bottom-0 w-1 ${edge}`} />
      <span className={`${compact ? 'text-xs' : 'text-sm'} text-muted truncate`}>{title}</span>
      {quote ? (
        <>
          <span className={`${compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'} font-semibold text-ink num tracking-tight truncate`}>
            {formatQuoteValue(quote.value, quote.code)}
          </span>
          <span className={`${compact ? 'text-[11px]' : 'text-xs'} num flex flex-wrap gap-x-2 ${toneClass(quote.change)}`}>
            <span>
              {arrowOf(quote.change)} {Math.abs(quote.changePct).toFixed(2)}%
            </span>
            <span className="opacity-80">
              {signed(quote.change)}
              {quote.unit ?? ''}
            </span>
          </span>
          <span className={`${compact ? 'mt-0.5' : 'mt-1'} block w-full`}>
            <Sparkline data={quote.sparkline} width="100%" height={compact ? 20 : 28} isUp={quote.change30D >= 0} strokeWidth={1.5} />
          </span>
        </>
      ) : loading ? (
        <>
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-7 w-full mt-1" />
        </>
      ) : (
        <span className="text-sm text-muted py-2">데이터가 없습니다.</span>
      )}
    </button>
  );
};
