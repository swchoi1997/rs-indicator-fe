// 전체 요약 한국장 (TODO 125)
import React from 'react';
import { INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL } from '../../constants/menu';
import { useIsMobile } from '../../hooks/useIsMobile';
import type { PolicyRatesResponse } from '../../api/types';
import { DayFlowChart } from './DayFlowChart';
import { NetBars } from './NetBars';
import { PHONE_MAX } from './chartUtils';
import { TrendChart } from './TrendChart';
import { formatCurrencyDetail, formatFlow, formatSummaryValue, policySpreads, type KrIndex } from './homeModel';
import { SectionError, Skeleton } from './homeUi';
import { Card, CardTitle, HeroValue, NO_VALUE, NoData, QuoteRows, SectionBody, Segmented, StockCard, TitleLink, ValueRow, type MarketViewProps } from './summaryUi';
import type { Section, SummaryData } from './useSummaryData';

const INDEX_OPTIONS = [
  ['KOSPI', '코스피'],
  ['KOSDAQ', '코스닥'],
] as const;

const TREND_DAYS = 64;

const KrRateRow: React.FC<{ section: Section<PolicyRatesResponse>; onOpen: () => void; onRetry: () => void }> = ({ section, onOpen, onRetry }) => {
  if (section.status === 'loading') return <Skeleton className="block w-full h-14" />;
  const kr = section.data?.latest_rates?.RATE_KR?.value;
  const us = section.data?.latest_rates?.RATE_US?.value;
  const { krUs } = policySpreads({ RATE_KR: kr, RATE_US: us });
  return (
    <>
      <ul className="border-t border-hairline">
        <ValueRow
          name="한국 기준금리"
          sub={us === undefined ? undefined : `미국 ${us.toFixed(2)}%`}
          value={kr === undefined ? NO_VALUE.value : `${kr.toFixed(2)}%`}
          note={kr === undefined ? NO_VALUE.note : krUs !== null && <span className="text-muted num">미국보다 {krUs > 0 ? '+' : ''}{krUs.toFixed(2)}%p</span>}
          onClick={onOpen}
        />
      </ul>
      {section.status === 'error' && <SectionError what="기준금리" onRetry={onRetry} />}
    </>
  );
};

const ForeignAmount: React.FC<{ value: number; compact: boolean }> = ({ value, compact }) => (
  <p className="text-lg sm:text-[22px] font-bold tracking-tight text-ink num mt-0.5">{compact ? formatFlow(value) : formatCurrencyDetail(value)}</p>
);

export const KrSummary: React.FC<{ data: SummaryData; index: KrIndex; onIndexChange: (v: KrIndex) => void } & MarketViewProps> = ({ data, index, onIndexChange, onNavigate, onRetry }) => {
  const name = index === 'KOSPI' ? '코스피' : '코스닥';
  const series = data.indices.data?.[index];
  const isMobile = useIsMobile(PHONE_MAX);
  const trend = series && (
    <TrendChart points={series.points.slice(-TREND_DAYS)} height={isMobile ? 130 : 190} tone="neutral" area axis label={`${name} 최근 3개월`} format={(v) => formatSummaryValue(v, index)} />
  );

  return (
    <div className="grid gap-2.5 sm:gap-3.5 lg:grid-cols-12">
      <Card className="lg:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-2 sm:mb-3.5">
          <SectionBody section={data.indices} what="지수" onRetry={onRetry} skeleton="h-16 max-w-48">
            {() => (series ? <HeroValue quote={series.quote} name={name} onNavigate={onNavigate} /> : <NoData />)}
          </SectionBody>
          <Segmented small label="지수" options={INDEX_OPTIONS} value={index} onChange={onIndexChange} />
        </div>
        <SectionBody section={data.day} what="수급" onRetry={onRetry} skeleton="h-80 sm:h-[440px]" empty={<>{trend}<NoData /></>}>
          {(flow) => (
            <DayFlowChart
              key={index}
              flow={flow}
              title={name}
              onOpenFlow={() => onNavigate('INVESTOR', 'INVESTOR_DAILY_NET', index)}
              indexFallback={trend}
            />
          )}
        </SectionBody>
      </Card>

      <Card className="lg:col-span-4">
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-7">
          <div className="min-w-0">
            <TitleLink onClick={() => onNavigate('INVESTOR', 'INVESTOR_NET', index)}>외국인, 최근 20일</TitleLink>
            <SectionBody section={data.foreignRecent} what="외국인 최근 20일" onRetry={onRetry} skeleton="h-32 sm:h-44">
              {({ items, total }) => (
                <>
                  <ForeignAmount value={total} compact={isMobile} />
                  <NetBars key={index} items={items} note={`${name} 하루 순매수`} height={isMobile ? 72 : 110} />
                </>
              )}
            </SectionBody>
          </div>
          <div className="min-w-0">
            <TitleLink onClick={() => onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, index === 'KOSDAQ' ? index : INVESTOR_CUM_SYMBOL)}>외국인, 2년 누적</TitleLink>
            <SectionBody section={data.foreignTotal} what="외국인 2년 누적" onRetry={onRetry} skeleton="h-32 sm:h-60">
              {(points) => (
                <>
                  <div className="mb-2.5">
                    <ForeignAmount value={points[points.length - 1].value} compact={isMobile} />
                  </div>
                  <TrendChart points={points} height={isMobile ? 116 : 240} tone="foreigner" withYear label={`${name} 외국인 2년 누적 순매수`} format={formatFlow} />
                </>
              )}
            </SectionBody>
          </div>
        </div>
      </Card>

      <div className="lg:col-span-12 grid gap-2.5 sm:gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardTitle note="30일 흐름">환율과 금리</CardTitle>
          <QuoteRows codes={['USDKRW', 'KR_BOND_3Y']} section={data.macro} kind="MACRO" what="환율과 금리" onNavigate={onNavigate} onRetry={onRetry} />
          <KrRateRow section={data.rates} onOpen={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')} onRetry={onRetry} />
        </Card>
        <StockCard section={data.krStocks} market="KR" onNavigate={onNavigate} onRetry={onRetry} />
        <Card>
          <CardTitle note="30일 흐름">직전 미국장</CardTitle>
          <QuoteRows codes={['NASDAQ', 'SNP500', 'SOX']} section={data.indices} kind="MARKET" what="미국 지수" onNavigate={onNavigate} onRetry={onRetry} />
        </Card>
      </div>
    </div>
  );
};
