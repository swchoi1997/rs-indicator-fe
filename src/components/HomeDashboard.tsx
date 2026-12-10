import React, { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import { ArrowRight } from 'lucide-react';
import { getIndexCandles, getInvestorNetCumulative, getMacroIndicators } from '../api/client';
import type { MarketIndexCandle, MacroIndicatorItem } from '../api/types';

import { INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL } from '../constants/menu';
import { TempleCard } from './home/TempleCard';

interface HomeDashboardProps {
  onNavigate: (categoryCode: string, itemCode: string, symbol?: string) => void;
  theme?: 'dark' | 'light';
}

interface SummaryCardData {
  title: string;
  symbol: string;
  category: string;
  itemCode: string;
  currentValue: number;
  prevValue: number;
  change: number;
  changePct: number;
  unit?: string;
  updateTime?: string;
  flag?: string;
  sparkline?: number[];
  change30D?: number;
  changePct30D?: number;
}

// 첫 페이지(HOME) 선택 화면. 전체 요약은 home/HomeSummary (2026-11-26 옛 요약 분기 삭제, TODO 018)
export const HomeDashboard: React.FC<HomeDashboardProps> = ({ onNavigate }) => {

  // 로딩 상태
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');

  // 1. 수급 데이터 상태 (스파크라인 포함)
  const [foreign2YCum, setForeign2YCum] = useState<{
    latestCum: number;
    weeklyDiff: number;
    latestDate: string;
    sparkline?: number[];
    diff30D?: number;
  } | null>(null);

  // 2. 시장 지수 데이터 상태
  const [indicesData, setIndicesData] = useState<Record<string, SummaryCardData>>({});

  // 3. 거시경제 데이터 상태
  const [macroData, setMacroData] = useState<Record<string, SummaryCardData>>({});



  // 화폐 포맷터 (간결하고 직관적인 단위: -219.8조원 / +1.6조원 / +2,580억원)
  const formatCurrencyCompact = (val: number): string => {
    if (val === undefined || val === null || isNaN(val) || val === 0) return '0원';
    const isNegative = val < 0;
    const absVal = Math.abs(val);
    const eok = absVal / 100000000;
    const jo = eok / 10000;

    let text = '';
    if (jo >= 1) {
      text = `${jo.toFixed(1)}조원`;
    } else {
      text = `${Math.round(eok).toLocaleString()}억원`;
    }
    return `${isNegative ? '-' : '+'}${text}`;
  };


  // 대시보드 전체 데이터 불러오기
  const fetchHomeData = async () => {
    const todayStr = dayjs().format('YYYYMMDD');
    const startRecentStr = dayjs().subtract(180, 'day').format('YYYYMMDD');
    const start2YStr = dayjs().subtract(2, 'year').format('YYYYMMDD');

    // 1. 외국인 2년 누적 주봉 수급 데이터
    try {
      const cumData = await getInvestorNetCumulative(start2YStr, todayStr, 'KOSPI');
      if (cumData && cumData.length > 0) {
        const sortedCum = [...cumData].sort((a, b) => a.dt.localeCompare(b.dt));
        const latest = sortedCum[sortedCum.length - 1];
        const prev = sortedCum.length > 1 ? sortedCum[sortedCum.length - 2] : latest;
        const latestCum = latest.foreigner_cum_net ?? 0;
        const prevCum = prev.foreigner_cum_net ?? latestCum;
        const weeklyDiff = latestCum - prevCum;

        const recent30 = sortedCum.slice(-30);
        const start30Val = recent30.length > 0 ? (recent30[0].foreigner_cum_net ?? latestCum) : latestCum;
        const diff30D = latestCum - start30Val;

        setForeign2YCum({
          latestCum,
          weeklyDiff,
          latestDate: latest.dt,
          sparkline: recent30.map((c) => c.foreigner_cum_net ?? 0),
          diff30D,
        });
      }
    } catch (err) {
      console.error('Failed to load cumulative investor data:', err);
    }

    // 3. 시장 지수 데이터 (코스피, 코스닥, 나스닥, S&P500)
    const indexCodes = [
      { code: 'KOSPI', name: '코스피' },
      { code: 'KOSDAQ', name: '코스닥' },
      { code: 'NASDAQ', name: '나스닥' },
      { code: 'SNP500', name: 'S&P 500' },
    ];

    const newIndicesData: Record<string, SummaryCardData> = {};
    await Promise.allSettled(
      indexCodes.map(async ({ code, name }) => {
        try {
          const candles: MarketIndexCandle[] = await getIndexCandles(startRecentStr, todayStr, code, 'D');
          if (candles && candles.length > 0) {
            const latest = candles[candles.length - 1];
            const prev = candles.length > 1 ? candles[candles.length - 2] : latest;
            const cur = latest.close ?? 0;
            const prevClose = prev.close ?? cur;
            const change = cur - prevClose;
            const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;

            // 30 영업일 기준 등락률 계산 및 스파크라인 추출
            const recent30 = candles.slice(-30);
            const firstClose = recent30[0]?.close ?? cur;
            const change30D = cur - firstClose;
            const changePct30D = firstClose !== 0 ? (change30D / firstClose) * 100 : 0;

            newIndicesData[code] = {
              title: name,
              symbol: code,
              category: 'MARKET',
              itemCode: code,
              currentValue: cur,
              prevValue: prevClose,
              change,
              changePct,
              updateTime: latest.date,
              sparkline: recent30.map((c) => c.close ?? 0),
              change30D,
              changePct30D,
            };
          }
        } catch (e) {
          console.warn(`Failed to fetch index ${code}:`, e);
        }
      })
    );
    setIndicesData(newIndicesData);

    // 4. 거시경제 지표 데이터 (원/달러, 달러/엔, 미10년, 한3년, WTI, 금)
    const macroSymbols = [
      { symbol: 'USDKRW', name: '원/달러', unit: '원' },
      { symbol: 'USDJPY', name: '달러/엔', unit: '엔' },
      { symbol: 'US10Y', name: '미국채 10Y', unit: '%' },
      { symbol: 'KR_BOND_3Y', name: '국고채 3Y', unit: '%' },
      { symbol: 'WTI', name: 'WTI 유가', unit: '$' },
      { symbol: 'GOLD', name: '금 선물', unit: '$' },
    ];


    const newMacroData: Record<string, SummaryCardData> = {};
    await Promise.allSettled(
      macroSymbols.map(async ({ symbol, name, unit }) => {
        try {
          const items: MacroIndicatorItem[] = await getMacroIndicators(startRecentStr, todayStr, symbol, 'D');
          if (items && items.length > 0) {
            const latest = items[items.length - 1];
            const prev = items.length > 1 ? items[items.length - 2] : latest;
            const cur = (latest.close ?? latest.value) ?? 0;
            const prevClose = (prev.close ?? prev.value) ?? cur;
            const change = cur - prevClose;
            const changePct = prevClose !== 0 ? (change / Math.abs(prevClose)) * 100 : 0;

            // 30 영업일 기준 등락률 계산 및 스파크라인 추출
            const recent30 = items.slice(-30);
            const firstVal = (recent30[0]?.close ?? recent30[0]?.value) ?? cur;
            const change30D = cur - firstVal;
            const changePct30D = firstVal !== 0 ? (change30D / Math.abs(firstVal)) * 100 : 0;

            newMacroData[symbol] = {
              title: name,
              symbol,
              category: 'MACRO',
              itemCode: symbol,
              currentValue: cur,
              prevValue: prevClose,
              change,
              changePct,
              unit,
              updateTime: latest.date,
              sparkline: recent30.map((i) => (i.close ?? i.value) ?? 0),
              change30D,
              changePct30D,
            };
          }
        } catch (e) {
          console.warn(`Failed to fetch macro ${symbol}:`, e);
        }
      })
    );
    setMacroData(newMacroData);

    setLastRefreshedAt(dayjs().format('HH:mm:ss'));
  };

  useEffect(() => {
    fetchHomeData();
  }, []);



  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-4 sm:space-y-6 animate-fadeIn pb-16 pt-1 sm:pt-4">
      {/* 상단 브랜딩 & 인트로 헤더 */}
      <div className="relative rounded-panel bg-surface p-6 sm:p-8 border border-hairline shadow-flat transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2 text-left">
            <div className="inline-flex items-center px-3 py-1 rounded-pill bg-[#0075de]/10 text-[#0075de] dark:bg-[#0075de]/20 dark:text-[#62aef0] text-xs font-mono font-medium border border-[#0075de]/20">
              Market Indicator Tracker
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-medium tracking-tight text-ink">
              원하는 방식으로 시장 분석을 시작하세요
            </h1>

            <p className="text-sm text-muted max-w-xl leading-relaxed">
              체계적인 단계별 정밀 분석을 시작하거나, 오늘 시장의 핵심 지표를 한눈에 요약 브리핑할 수 있습니다.
            </p>
          </div>

          {lastRefreshedAt && (
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-pill border border-hairline bg-surface-soft text-xs font-mono text-muted shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-60"></span>
              <span>{lastRefreshedAt}</span>
            </div>
          )}
        </div>
      </div>

      {/* 메인 선택 카드 그리드 (1·2 + 3. 주식 기도원) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Card 1: 1. 분석 시작하기 (Routine Path: block-lilac) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL);
            }
          }}
          className="group relative rounded-panel block-lilac p-6 sm:p-8 border border-hairline shadow-flat hover:border-black/30 dark:hover:border-white/30 transition-all duration-150 cursor-pointer flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
        >
          <div className="relative z-10 space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-black/70 font-medium">
                Routine Path 01
              </span>
              <span className="px-3 py-1 rounded-pill bg-[#0075de] text-white text-xs font-mono font-medium">
                Recommended Routine
              </span>
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              <h2 className="text-2xl sm:text-3xl font-display font-medium tracking-tight text-black">
                1. 분석 시작하기
              </h2>
              <p className="text-sm text-black/80 leading-relaxed max-w-lg">
                국내 메이저 수급부터 거시경제, 시장 지수, 관심종목까지 준비된{' '}
                <span className="font-medium text-black underline decoration-black/20 underline-offset-4">
                  정석적인 분석 루틴
                </span>
                을 차례대로 탐색합니다.
              </p>
            </div>

            {/* 4단계 파이프라인 가이드 칩 */}
            <div className="hidden sm:block space-y-2 pt-2">
              <div className="text-xs font-mono text-black/60 font-medium">
                Pipeline Sequence
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL);
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-input border border-black/10 bg-white/75 hover:bg-white text-xs text-black transition-colors cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-pill bg-[#0075de] text-white text-[11px] font-mono font-medium flex items-center justify-center shrink-0">
                    01
                  </span>
                  <span className="font-sans font-medium truncate">수급 분석 (외인 2년 & 4대주체)</span>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('MACRO', 'US10Y', 'US10Y');
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-input border border-black/10 bg-white/75 hover:bg-white text-xs text-black transition-colors cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-pill bg-[#0075de] text-white text-[11px] font-mono font-medium flex items-center justify-center shrink-0">
                    02
                  </span>
                  <span className="font-sans font-medium truncate">거시 경제 (금리·환율·유가·금)</span>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('MARKET', 'KOSPI', 'KOSPI');
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-input border border-black/10 bg-white/75 hover:bg-white text-xs text-black transition-colors cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-pill bg-[#0075de] text-white text-[11px] font-mono font-medium flex items-center justify-center shrink-0">
                    03
                  </span>
                  <span className="font-sans font-medium truncate">시장 지수 (코스피·나스닥 등)</span>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('STOCK', '005930', '005930');
                  }}
                  className="flex items-center gap-2.5 p-2.5 rounded-input border border-black/10 bg-white/75 hover:bg-white text-xs text-black transition-colors cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-pill bg-[#0075de] text-white text-[11px] font-mono font-medium flex items-center justify-center shrink-0">
                    04
                  </span>
                  <span className="font-sans font-medium truncate">관심 종목 (국내외 핵심 주도주)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 sm:pt-6 mt-4 sm:mt-6 border-t border-black/10 flex items-center justify-between gap-3">
            <span className="text-xs text-black/70 font-mono">
              외국인 2년 누적 지표부터 시작
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL);
              }}
              className="h-[50px] px-6 rounded-pill bg-[#0075de] hover:bg-[#005bab] text-white font-sans font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-flat active:scale-[0.98]"
            >
              <span>1단계 시작하기</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Card 2: 2. 전체 요약보기 (Briefing Path: block-mint) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            onNavigate('HOME', 'SUMMARY');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate('HOME', 'SUMMARY');
            }
          }}
          className="group relative rounded-panel block-mint p-6 sm:p-8 border border-hairline shadow-flat hover:border-black/30 dark:hover:border-white/30 transition-all duration-150 cursor-pointer flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
        >
          <div className="relative z-10 space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-black/70 font-medium">
                Briefing Path 02
              </span>
              <span className="px-3 py-1 rounded-pill bg-[#0075de] text-white text-xs font-mono font-medium">
                Live Briefing
              </span>
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              <h2 className="text-2xl sm:text-3xl font-display font-medium tracking-tight text-black">
                2. 전체 요약보기
              </h2>
              <p className="text-sm text-black/80 leading-relaxed max-w-lg">
                오늘의 수급 가집계, 주요 시장 지수, 거시경제 환율/금리/유가 및 관심종목의 최신 시세를{' '}
                <span className="font-medium text-black underline decoration-black/20 underline-offset-4">
                  한 화면에서 종합 브리핑
                </span>
                합니다.
              </p>
            </div>

            {/* 주요 지표 스냅샷 */}
            <div className="hidden sm:block space-y-2 pt-2">
              <div className="text-xs font-mono text-black/60 font-medium">
                Snapshot Preview
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL);
                  }}
                  className="p-3 rounded-input bg-white/75 hover:bg-white border border-black/10 text-black transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-mono text-black/60 uppercase">
                    KOSPI FOREIGNER 2Y
                  </div>
                  <div className="text-sm font-mono font-medium tabular-nums text-black truncate mt-0.5 num">
                    {foreign2YCum ? formatCurrencyCompact(foreign2YCum.latestCum) : '로딩중...'}
                  </div>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('MACRO', 'USDKRW', 'USDKRW');
                  }}
                  className="p-3 rounded-input bg-white/75 hover:bg-white border border-black/10 text-black transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-mono text-black/60 uppercase">
                    USD/KRW
                  </div>
                  <div className="text-sm font-mono font-medium tabular-nums text-black truncate mt-0.5 num">
                    {macroData['USDKRW'] ? `${Math.round(macroData['USDKRW'].currentValue).toLocaleString()}원` : '로딩중...'}
                  </div>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('MARKET', 'KOSPI', 'KOSPI');
                  }}
                  className="p-3 rounded-input bg-white/75 hover:bg-white border border-black/10 text-black transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-mono text-black/60 uppercase">
                    KOSPI INDEX
                  </div>
                  <div className="text-sm font-mono font-medium tabular-nums text-black truncate mt-0.5 num">
                    {indicesData['KOSPI'] ? indicesData['KOSPI'].currentValue.toLocaleString() : '로딩중...'}
                  </div>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('MARKET', 'NASDAQ', '^IXIC');
                  }}
                  className="p-3 rounded-input bg-white/75 hover:bg-white border border-black/10 text-black transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-mono text-black/60 uppercase">
                    NASDAQ INDEX
                  </div>
                  <div className="text-sm font-mono font-medium tabular-nums text-black truncate mt-0.5 num">
                    {indicesData['NASDAQ'] ? indicesData['NASDAQ'].currentValue.toLocaleString() : '로딩중...'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 sm:pt-6 mt-4 sm:mt-6 border-t border-black/10 flex items-center justify-between gap-3">
            <span className="text-xs text-black/70 font-mono">
              모든 지표 한눈에 브리핑
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate('HOME', 'SUMMARY');
              }}
              className="h-[50px] px-6 rounded-pill bg-[#0075de] hover:bg-[#005bab] text-white font-sans font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-flat active:scale-[0.98]"
            >
              <span>전체 요약 펼치기</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Card 3: 3. 주식 기도원 (TODO 081). PC 는 1·2 아래 가로 한 줄, 기도원이 꺼져 있으면 숨김 */}
        <TempleCard onOpen={() => onNavigate('FUN', 'TEMPLE', 'TEMPLE')} />
      </div>
    </div>
  );
};
