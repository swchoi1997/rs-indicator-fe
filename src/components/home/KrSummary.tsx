// 전체 요약 한국장 (TODO 125)
import React from 'react';
import { INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL } from '../../constants/menu';
import { DayFlowChart } from './DayFlowChart';
import { NetBars } from './NetBars';
import { TrendChart } from './TrendChart';
import { formatCurrencyDetail, formatFlow, formatSummaryValue, policySpreads, type KrIndex } from './homeModel';
import { Card, CardTitle, HeroValue, NoData, QuoteRows, SectionBody, Segmented, StockCard, TitleLink, ValueRow, type MarketViewProps } from './summaryUi';
import type { SummaryData } from './useSummaryData';

const INDEX_OPTIONS = [
  ['KOSPI', '코스피'],
  ['KOSDAQ', '코스닥'],
] as const;

const TREND_DAYS = 64;

export const KrSummary: React.FC<{ data: SummaryData; index: KrIndex; onIndexChange: (v: KrIndex) => void } & MarketViewProps> = ({ data, index, onIndexChange, onNavigate, onRetry }) => {
  const name = index === 'KOSPI' ? '코스피' : '코스닥';
  const series = data.indices.data?.[index];
  const openRates = () => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES');

  return (
    <div className="grid gap-3.5 lg:grid-cols-12">
      <Card className="lg:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3.5">
          <SectionBody section={data.indices} what="지수" onRetry={onRetry} skeleton="h-16 max-w-48">
            {() => (series ? <HeroValue quote={series.quote} onNavigate={onNavigate} /> : <NoData />)}
          </SectionBody>
          <Segmented small label="지수" options={INDEX_OPTIONS} value={index} onChange={onIndexChange} />
        </div>
        <SectionBody section={data.day} what="수급" onRetry={onRetry} skeleton="h-[440px]">
          {(flow) => (
            <DayFlowChart
              key={index}
              flow={flow}
              title={name}
              onOpenFlow={() => onNavigate('INVESTOR', 'INVESTOR_DAILY_NET', index)}
              indexFallback={
                series && (
                  <TrendChart points={series.points.slice(-TREND_DAYS)} height={190} tone="neutral" area axis label={`${name} 최근 3개월`} format={(v) => formatSummaryValue(v, index)} />
                )
              }
            />
          )}
        </SectionBody>
      </Card>

      <Card className="lg:col-span-4">
        <SectionBody section={data.foreign} what="외국인 수급" onRetry={onRetry} skeleton="h-[440px]">
          {({ recent, cumulative }) => (
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-7">
              <div className="min-w-0">
                <TitleLink onClick={() => onNavigate('INVESTOR', 'INVESTOR_NET', index)}>외국인, 최근 20일</TitleLink>
                {recent ? (
                  <>
                    <p className="text-[22px] font-bold tracking-tight text-ink num mt-0.5">{formatCurrencyDetail(recent.total)}</p>
                    <NetBars key={index} items={recent.items} note={`${name} 하루 순매수`} />
                  </>
                ) : (
                  <NoData />
                )}
              </div>
              <div className="min-w-0">
                <TitleLink onClick={() => onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL)}>외국인, 2년 누적</TitleLink>
                {cumulative.length > 0 ? (
                  <>
                    <p className="text-[22px] font-bold tracking-tight text-ink num mt-0.5 mb-2.5">{formatCurrencyDetail(cumulative[cumulative.length - 1].value)}</p>
                    <TrendChart points={cumulative} height={240} tone="foreigner" withYear label={`${name} 외국인 2년 누적 순매수`} format={formatFlow} />
                  </>
                ) : (
                  <NoData />
                )}
              </div>
            </div>
          )}
        </SectionBody>
      </Card>

      <div className="lg:col-span-12 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardTitle note="30일 흐름">환율과 금리</CardTitle>
          <QuoteRows codes={['USDKRW', 'KR_BOND_3Y']} section={data.macro} kind="MACRO" what="환율과 금리" onNavigate={onNavigate} onRetry={onRetry} />
          <SectionBody section={data.rates} what="기준금리" onRetry={onRetry} skeleton="h-14">
            {({ latest_rates: rates }) => {
              const kr = rates?.RATE_KR?.value;
              const us = rates?.RATE_US?.value;
              if (kr === undefined) return null;
              const { krUs } = policySpreads({ RATE_KR: kr, RATE_US: us });
              return (
                <ul className="border-t border-hairline">
                  <ValueRow
                    name="한국 기준금리"
                    sub={us === undefined ? undefined : `미국 ${us.toFixed(2)}%`}
                    value={`${kr.toFixed(2)}%`}
                    note={krUs !== null && <span className="text-muted num">미국보다 {krUs > 0 ? '+' : ''}{krUs.toFixed(2)}%p</span>}
                    onClick={openRates}
                  />
                </ul>
              );
            }}
          </SectionBody>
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
