// 전체 요약 미국장 (TODO 125). 미국 지수는 일봉만 있어 최근 3개월을 그림
import React, { useState } from 'react';
import type { MacroSeries } from '../../api/types';
import { displayPoint, diffFromPrevious, formatCardChange, formatChange, formatPointDiff, formatSeriesValue, monthLabel, refLabel } from '../views/macroSeriesModel';
import { useIsMobile } from '../../hooks/useIsMobile';
import { TrendChart } from './TrendChart';
import { PHONE_MAX, toneOf } from './chartUtils';
import { formatSummaryValue, rangePosition } from './homeModel';
import { SectionError, Skeleton, toneClass } from './homeUi';
import { Card, CardTitle, Change, HeroValue, NO_VALUE, NoData, QuoteRows, SectionBody, Segmented, StockCard, TitleLink, ValueRow, type MarketViewProps, type Nav } from './summaryUi';
import type { Section, Series, SummaryData } from './useSummaryData';

const INDEX_OPTIONS = [
  ['NASDAQ', '나스닥'],
  ['SNP500', 'S&P 500'],
  ['SOX', '반도체'],
] as const;
type UsIndex = (typeof INDEX_OPTIONS)[number][0];

const TREND_DAYS = 64;

const Hero: React.FC<{ series: Series; name?: string; onNavigate: Nav }> = ({ series, name, onNavigate }) => {
  const isMobile = useIsMobile(PHONE_MAX);
  const points = series.points.slice(-TREND_DAYS);
  const first = points[0].value;
  const pct = first !== 0 ? ((series.quote.value - first) / first) * 100 : 0;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 sm:block mb-1.5">
        <HeroValue quote={series.quote} name={name} onNavigate={onNavigate} />
        <p className="text-[13px] leading-6 text-muted sm:mt-3.5 sm:leading-normal">
          최근 3개월 <span className={`font-semibold num ${toneClass(pct)}`}>{pct > 0 ? '+' : ''}{pct.toFixed(2)}%</span>
        </p>
      </div>
      <TrendChart points={points} height={isMobile ? 160 : 290} tone={toneOf(pct)} area axis label={`${series.quote.title} 최근 3개월`} format={(v) => formatSummaryValue(v, series.quote.code)} />
    </>
  );
};

const VixRange: React.FC<{ values: number[] }> = ({ values }) => {
  const range = rangePosition(values);
  if (!range) return null;
  return (
    <>
      <p className="text-[13px] text-muted mt-0.5">최근 6개월 범위</p>
      <div className="relative h-1.5 mt-3 mb-2 mx-1.5 rounded-pill bg-surface-soft">
        <span className="absolute top-1/2 w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink border-2 border-surface" style={{ left: `${range.ratio * 100}%` }} />
      </div>
      <p className="flex justify-between text-[13px] text-muted num">
        <span>최저 {range.min.toFixed(1)}</span>
        <span>최고 {range.max.toFixed(1)}</span>
      </p>
    </>
  );
};

const INFLATION_ROWS = [
  ['US_CPI', 'CPI'],
  ['US_CORE_CPI', '근원 CPI'],
  ['US_CORE_PCE', '근원 PCE'],
] as const;

const InflationRow: React.FC<{ series: MacroSeries; name: string; onClick: () => void }> = ({ series, name, onClick }) => {
  const { point } = displayPoint(series);
  if (!point) return null;
  const prev = diffFromPrevious(series);
  return (
    <ValueRow
      name={name}
      sub={`${monthLabel(point.date)}, 1년 전 대비`}
      value={point.change === null ? '-' : `${point.change.toFixed(2)}%`}
      note={
        prev && (
          <span className="text-muted">
            {monthLabel(prev.prevDate)}보다 <span className={`num ${toneClass(prev.diff)}`}>{prev.diff === 0 ? '변동 없음' : formatPointDiff(prev.diff)}</span>
          </span>
        )
      }
      onClick={onClick}
    />
  );
};

// 비농업 고용은 총 고용자 수보다 한 달 증감이 핵심이라 그 값을 크게
const JobRow: React.FC<{ series: MacroSeries; name: string; onClick: () => void }> = ({ series, name, onClick }) => {
  const { latest } = series;
  if (!latest) return null;
  const isWeekly = series.symbol === 'US_ICSA';
  const isPayroll = series.transform === 'mom_diff';
  const when = isWeekly ? `${refLabel(latest.date, 'W')} 주간` : monthLabel(latest.date);
  return (
    <ValueRow
      name={name}
      sub={when}
      value={isPayroll ? formatChange(series, latest.change) : formatSeriesValue(series, latest.value)}
      note={
        <span className="text-muted">
          {isPayroll ? '전월 대비' : <>{isWeekly ? '전주보다' : '전월보다'} <span className={`num ${toneClass(latest.change)}`}>{formatCardChange(series, latest.change)}</span></>}
        </span>
      }
      onClick={onClick}
    />
  );
};

const JOB_ROWS = [
  ['US_UNRATE', '실업률'],
  ['US_NFP', '비농업 고용'],
  ['US_ICSA', '신규 실업수당 청구'],
] as const;

const GroupCard: React.FC<{
  title: string;
  section: Section<MacroSeries[]>;
  rows: readonly (readonly [string, string])[];
  Row: React.FC<{ series: MacroSeries; name: string; onClick: () => void }>;
  onOpen: () => void;
  onRetry: () => void;
}> = ({ title, section, rows, Row, onOpen, onRetry }) => (
  <Card>
    <CardTitle>{title}</CardTitle>
    <SectionBody section={section} what={title} onRetry={onRetry} skeleton="h-40">
      {(list) => {
        const found = rows.flatMap(([symbol, name]) => {
          const series = list.find((s) => s.symbol === symbol && s.latest);
          return series ? [{ series, name }] : [];
        });
        return found.length === 0 ? (
          <NoData />
        ) : (
          <ul>
            {found.map(({ series, name }) => (
              <Row key={series.symbol} series={series} name={name} onClick={onOpen} />
            ))}
          </ul>
        );
      }}
    </SectionBody>
  </Card>
);

export const UsSummary: React.FC<{ data: SummaryData } & MarketViewProps> = ({ data, onNavigate, onRetry }) => {
  const [index, setIndex] = useState<UsIndex>('NASDAQ');
  const isMobile = useIsMobile(PHONE_MAX);
  const usRate = data.rates.data?.latest_rates?.RATE_US;

  return (
    <div className="grid gap-2.5 sm:gap-3.5 lg:grid-cols-12">
      <Card className="lg:col-span-8">
        <div className="sm:float-right mb-2 sm:mb-0">
          <Segmented small fill label="지수" options={INDEX_OPTIONS} value={index} onChange={setIndex} />
        </div>
        <SectionBody section={data.indices} what="지수" onRetry={onRetry} skeleton="h-64 sm:h-[380px]">
          {(map) =>
            map[index] ? (
              <Hero key={index} series={map[index]} name={INDEX_OPTIONS.find(([code]) => code === index)?.[1]} onNavigate={onNavigate} />
            ) : (
              <NoData />
            )
          }
        </SectionBody>
      </Card>

      <Card className="lg:col-span-4">
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4 sm:gap-7">
          <div className="min-w-0">
            <TitleLink onClick={() => onNavigate('MARKET', 'VIX', 'VIX')}>변동성 지수(VIX)</TitleLink>
            <SectionBody section={data.indices} what="변동성 지수" onRetry={onRetry} skeleton="h-20">
              {({ VIX: vix }) =>
                vix ? (
                  <>
                    <BigQuote series={vix} />
                    <VixRange values={vix.points.map((p) => p.value)} />
                  </>
                ) : (
                  <NoData />
                )
              }
            </SectionBody>
          </div>
          <div className="min-w-0">
            <TitleLink onClick={() => onNavigate('MACRO', 'US10Y', 'US10Y')}>미국채 10년</TitleLink>
            <SectionBody section={data.macro} what="미국채 금리" onRetry={onRetry} skeleton="h-40">
              {({ US10Y: bond }) =>
                bond ? (
                  <>
                    <BigQuote series={bond} />
                    <div className="mt-2.5">
                      <TrendChart points={bond.points.slice(-TREND_DAYS)} height={isMobile ? 72 : 120} tone="neutral" label="미국채 10년 금리 최근 3개월" format={(v) => formatSummaryValue(v, 'US10Y')} />
                    </div>
                  </>
                ) : (
                  <NoData />
                )
              }
            </SectionBody>
          </div>
          <div className="col-span-2 lg:col-span-1 -mt-3 sm:-mt-5">
            {data.rates.status === 'loading' ? (
              <Skeleton className="block w-full h-12" />
            ) : (
              <ul className="border-t border-hairline">
                <ValueRow
                  name="미국 기준금리"
                  value={usRate ? `${usRate.value.toFixed(2)}%` : NO_VALUE.value}
                  note={usRate ? <span className="text-muted">주요국 비교</span> : NO_VALUE.note}
                  onClick={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')}
                />
              </ul>
            )}
            {data.rates.status === 'error' && <SectionError what="기준금리" onRetry={onRetry} />}
          </div>
        </div>
      </Card>

      <div className="lg:col-span-12 grid gap-2.5 sm:gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        <GroupCard title="물가" section={data.inflation} rows={INFLATION_ROWS} Row={InflationRow} onOpen={() => onNavigate('MACRO', 'INFLATION', 'INFLATION')} onRetry={onRetry} />
        <GroupCard title="고용" section={data.employment} rows={JOB_ROWS} Row={JobRow} onOpen={() => onNavigate('MACRO', 'EMPLOYMENT', 'EMPLOYMENT')} onRetry={onRetry} />
        <StockCard section={data.usStocks} market="US" onNavigate={onNavigate} onRetry={onRetry} />
      </div>
      <div className="lg:col-span-12 grid gap-2.5 sm:gap-3.5 md:grid-cols-2">
        <Card>
          <CardTitle note="30일 흐름">원자재와 환율</CardTitle>
          <QuoteRows codes={['WTI', 'GOLD', 'USDJPY']} section={data.macro} kind="MACRO" what="원자재와 환율" onNavigate={onNavigate} onRetry={onRetry} />
        </Card>
        <Card>
          <CardTitle note="30일 흐름">직전 한국장</CardTitle>
          <QuoteRows codes={['KOSPI', 'KOSDAQ']} section={data.indices} kind="MARKET" what="한국 지수" onNavigate={onNavigate} onRetry={onRetry} />
          <div className="border-t border-hairline">
            <QuoteRows codes={['USDKRW']} section={data.macro} kind="MACRO" what="원/달러" onNavigate={onNavigate} onRetry={onRetry} />
          </div>
        </Card>
      </div>
    </div>
  );
};

const BigQuote: React.FC<{ series: Series }> = ({ series: { quote } }) => (
  <p className="mt-0.5">
    <span className="text-lg sm:text-[22px] font-bold tracking-tight text-ink num">{formatSummaryValue(quote.value, quote.code)}</span>{' '}
    <Change quote={quote} className="text-sm font-semibold" />
  </p>
);
