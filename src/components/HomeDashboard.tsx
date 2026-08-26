import React, { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import {
  TrendingUp,
  Activity,
  Globe,
  Briefcase,
  Layers,
  ArrowRight,
  Sun,
  Moon,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  RefreshCw,
} from 'lucide-react';
import {
  getIndexCandles,
  getInvestorNetCumulative,
  getInvestorDailyNet,
  getMacroIndicators,
  getTrackedStocks,
} from '../api/client';
import type {
  MarketIndexCandle,
  MacroIndicatorItem,
  TrackedStock,
  InvestorDailyNetItem,
} from '../api/types';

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
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({ onNavigate }) => {
  // 로딩 상태
  const [loading, setLoading] = useState<boolean>(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');

  // 1. 수급 데이터 상태
  const [foreign2YCum, setForeign2YCum] = useState<{
    latestCum: number;
    weeklyDiff: number;
    latestDate: string;
  } | null>(null);

  const [todayNetFlow, setTodayNetFlow] = useState<{
    dt: string;
    lastSync: string;
    foreigner: number;
    institution: number;
    individual: number;
    pension: number;
  } | null>(null);

  // 2. 시장 지수 데이터 상태
  const [indicesData, setIndicesData] = useState<Record<string, SummaryCardData>>({});

  // 3. 거시경제 데이터 상태
  const [macroData, setMacroData] = useState<Record<string, SummaryCardData>>({});

  // 4. 관심 종목 목록
  const [trackedStocks, setTrackedStocks] = useState<TrackedStock[]>([]);

  // 5. 시장지수 우선순위 모드: 'AUTO' (시간대 기준), 'KR' (한국 우선), 'US' (미국 우선)
  const [marketPriorityMode, setMarketPriorityMode] = useState<'AUTO' | 'KR' | 'US'>('AUTO');

  // 현재 시간(KST) 기준 미국장 활성 여부 (21:00 ~ 08:00 미국장)
  const currentHour = dayjs().hour();
  const isUsTimeActive = currentHour >= 21 || currentHour < 8;

  // 실제 적용되는 우선순위 (미국 우선 여부)
  const isUsPrioritized =
    marketPriorityMode === 'US' ? true : marketPriorityMode === 'KR' ? false : isUsTimeActive;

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

  // 상세 포맷터 (조/억 상세 표기)
  const formatCurrencyDetail = (val: number): string => {
    if (val === undefined || val === null || isNaN(val) || val === 0) return '0원';
    const isNegative = val < 0;
    const absVal = Math.abs(val);
    const eok = absVal / 100000000;
    const jo = Math.floor(eok / 10000);
    const remainEok = Math.round(eok % 10000);

    let str = '';
    if (jo > 0) {
      str += `${jo}조 `;
    }
    if (remainEok > 0 || jo === 0) {
      str += `${remainEok.toLocaleString()}억`;
    }
    return `${isNegative ? '-' : '+'}${str.trim()}원`;
  };

  // 대시보드 전체 데이터 불러오기
  const fetchHomeData = async () => {
    setLoading(true);
    const todayStr = dayjs().format('YYYYMMDD');
    const startRecentStr = dayjs().subtract(30, 'day').format('YYYYMMDD');
    const start2YStr = dayjs().subtract(2, 'year').format('YYYYMMDD');

    try {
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

          setForeign2YCum({
            latestCum,
            weeklyDiff,
            latestDate: latest.dt,
          });
        }
      } catch (err) {
        console.error('Failed to load cumulative investor data:', err);
      }

      // 2. 오늘 당일 주체별 수급 (장중/당일)
      try {
        const dailyNetRes = await getInvestorDailyNet('KOSPI');
        if (dailyNetRes && dailyNetRes.items && dailyNetRes.items.length > 0) {
          const latestItem: InvestorDailyNetItem = dailyNetRes.items[dailyNetRes.items.length - 1];
          setTodayNetFlow({
            dt: dailyNetRes.dt || todayStr,
            lastSync: (latestItem as any).sync_at || (dailyNetRes as any).last_sync_at || dailyNetRes.dt || '',
            foreigner: latestItem.foreigner_net || 0,
            institution: latestItem.institution_net || 0,
            individual: latestItem.individual_net || 0,
            pension: latestItem.pension_fund_net || (latestItem as any).pension_net || 0,
          });
        }
      } catch (err) {
        console.error('Failed to load today investor net data:', err);
      }

      // 3. 시장 지수 데이터 (코스피, 코스닥, 나스닥, S&P500)
      const indexCodes = [
        { code: 'KOSPI', name: '코스피', flag: '🇰🇷' },
        { code: 'KOSDAQ', name: '코스닥', flag: '🇰🇷' },
        { code: 'NASDAQ', name: '나스닥', flag: '🇺🇸' },
        { code: 'SNP500', name: 'S&P 500', flag: '🇺🇸' },
      ];

      const newIndicesData: Record<string, SummaryCardData> = {};
      await Promise.allSettled(
        indexCodes.map(async ({ code, name, flag }) => {
          try {
            const candles: MarketIndexCandle[] = await getIndexCandles(startRecentStr, todayStr, code, 'D');
            if (candles && candles.length > 0) {
              const latest = candles[candles.length - 1];
              const prev = candles.length > 1 ? candles[candles.length - 2] : latest;
              const cur = latest.close ?? 0;
              const prevClose = prev.close ?? cur;
              const change = cur - prevClose;
              const changePct = prevClose !== 0 ? (change / prevClose) * 100 : 0;

              newIndicesData[code] = {
                title: name,
                symbol: code,
                category: 'MARKET',
                itemCode: code,
                currentValue: cur,
                prevValue: prevClose,
                change,
                changePct,
                flag,
                updateTime: latest.date,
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
        { symbol: 'USDKRW', name: '원/달러', unit: '원', flag: '💵' },
        { symbol: 'USDJPY', name: '달러/엔', unit: '엔', flag: '💴' },
        { symbol: 'US10Y', name: '미국채 10Y', unit: '%', flag: '🇺🇸' },
        { symbol: 'KR_BOND_3Y', name: '국고채 3Y', unit: '%', flag: '🇰🇷' },
        { symbol: 'WTI', name: 'WTI 유가', unit: '$', flag: '🛢️' },
        { symbol: 'GOLD', name: '금 선물', unit: '$', flag: '🥇' },
      ];


      const newMacroData: Record<string, SummaryCardData> = {};
      await Promise.allSettled(
        macroSymbols.map(async ({ symbol, name, unit, flag }) => {
          try {
            const items: MacroIndicatorItem[] = await getMacroIndicators(startRecentStr, todayStr, symbol, 'D');
            if (items && items.length > 0) {
              const latest = items[items.length - 1];
              const prev = items.length > 1 ? items[items.length - 2] : latest;
              const cur = (latest.close ?? latest.value) ?? 0;
              const prevClose = (prev.close ?? prev.value) ?? cur;
              const change = cur - prevClose;
              const changePct = prevClose !== 0 ? (change / Math.abs(prevClose)) * 100 : 0;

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
                flag,
                updateTime: latest.date,
              };
            }
          } catch (e) {
            console.warn(`Failed to fetch macro ${symbol}:`, e);
          }
        })
      );
      setMacroData(newMacroData);

      // 5. 관심 종목 리스트
      try {
        const stocks = await getTrackedStocks();
        setTrackedStocks(stocks);
      } catch (err) {
        console.error('Failed to load tracked stocks:', err);
      }

      setLastRefreshedAt(dayjs().format('HH:mm:ss'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHomeData();
  }, []);

  // 지표 수치 포맷팅
  const formatValue = (val: number, symbol: string) => {
    if (symbol === 'USDKRW') return `${Math.round(val).toLocaleString()}원`;
    if (symbol === 'USDJPY') return `${val.toFixed(2)}엔`;
    if (symbol === 'US10Y' || symbol === 'KR_BOND_3Y') return `${val.toFixed(3)}%`;
    if (symbol === 'WTI') return `$${val.toFixed(2)}`;
    if (symbol === 'GOLD') return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    return val.toLocaleString(undefined, { maximumFractionDigits: 2 });

  };

  const domesticStocks = trackedStocks.filter(
    (s) => !['NASDAQ', 'NYSE', 'AMEX'].includes((s.market || '').toUpperCase())
  );
  const usStocks = trackedStocks.filter(
    (s) => ['NASDAQ', 'NYSE', 'AMEX'].includes((s.market || '').toUpperCase())
  );

  return (
    <div className="w-full max-w-[1536px] mx-auto space-y-3 sm:space-y-6 animate-fadeIn pb-12">
      {/* 🌟 1. 초현대적 상단 히어로 헤더 */}
      <div className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-900 via-[#0E1626] to-indigo-950/70 p-3 sm:p-6 border border-slate-800 shadow-xl overflow-hidden">
        {/* 네온 블러 배경 */}
        <div className="absolute top-0 right-0 w-60 sm:w-80 h-60 sm:h-80 bg-gradient-to-bl from-rose-500/10 via-amber-500/10 to-transparent rounded-full blur-3xl pointer-events-none -z-10"></div>
        <div className="absolute bottom-0 left-0 w-40 sm:w-60 h-40 sm:h-60 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none -z-10"></div>

        <div className="flex flex-col gap-2.5 sm:gap-3.5">
          {/* 상단 라인: 타이틀 + 실시간 뱃지 + 새로고침 */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 flex items-center justify-center shadow-md shadow-rose-500/30">
                <TrendingUp className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xs sm:text-xl font-extrabold text-white tracking-tight flex items-center gap-1.5 sm:gap-2">
                  <span>시장 종합</span>
                  <span className="text-[9px] sm:text-[10px] font-bold px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    HOME
                  </span>
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {lastRefreshedAt && (
                <div className="flex items-center gap-1 bg-slate-950/80 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl border border-slate-800 text-[9.5px] sm:text-[10.5px] font-mono text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>{lastRefreshedAt}</span>
                </div>
              )}
              <button
                onClick={fetchHomeData}
                disabled={loading}
                className="p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition cursor-pointer disabled:opacity-50"
                title="데이터 새로고침"
              >
                <RefreshCw className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
              </button>
            </div>
          </div>

          {/* 하단 라인: 1클릭 시작하기 풀와이드 배너 */}
          <div
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="w-full p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-indigo-500/20 hover:from-amber-500/30 hover:to-indigo-500/30 border border-amber-500/30 hover:border-amber-400/60 shadow-md cursor-pointer transition-all duration-200 flex items-center justify-between gap-2 group"
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="flex h-1.5 w-1.5 sm:h-2 sm:w-2 relative shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-amber-500"></span>
              </span>
              <span className="text-[11px] sm:text-sm font-black text-amber-300 tracking-tight truncate">
                1번 외국인 2년 누적 지표부터 시작하기
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] sm:text-xs font-bold text-slate-200 group-hover:text-white shrink-0">
              <span className="hidden xs:inline">분석 시작</span>
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg bg-white/10 group-hover:bg-amber-500 flex items-center justify-center text-white transition-colors">
                <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 📊 2. 수급분석 하이라이트 (외인 2년 누적 & 당일 주체별 가로 스크롤) */}
      <div className="space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100">
              수급 하이라이트
            </h2>
          </div>
          <button
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="text-[10.5px] sm:text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-0.5 cursor-pointer"
          >
            <span>상세보기</span>
            <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-4">
          {/* 1) 외국인 2년 순 누적금액 (대형 메인 지표) */}
          <div
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="bg-slate-900/90 hover:bg-slate-850 p-3 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-800 hover:border-rose-500/40 shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1 sm:mb-2">
              <span className="text-[11px] sm:text-sm font-extrabold text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                <span>외국인 2년 누적 순매수 (KOSPI)</span>
              </span>
              <span className="text-[9.5px] sm:text-xs font-mono text-slate-400 flex items-center gap-1">
                <span>{foreign2YCum?.latestDate || '-'}</span>
                <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-rose-400" />
              </span>
            </div>

            <div className="my-1 sm:my-1.5">
              <div className="text-xl sm:text-3xl font-black font-mono text-white tracking-tight">
                {foreign2YCum ? formatCurrencyDetail(foreign2YCum.latestCum) : '-'}
              </div>
            </div>

            <div className="pt-1.5 sm:pt-2 border-t border-slate-800/80 flex items-center justify-between mt-1 sm:mt-2 text-[10px] sm:text-xs">
              <span className="text-slate-400">지난주 종가 대비</span>
              {foreign2YCum && (
                <span
                  className={`px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-bold font-mono flex items-center gap-1 ${
                    foreign2YCum.weeklyDiff >= 0
                      ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                      : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                  }`}
                >
                  {foreign2YCum.weeklyDiff >= 0 ? <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <TrendingDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                  <span>{formatCurrencyDetail(foreign2YCum.weeklyDiff)}</span>
                </span>
              )}
            </div>
          </div>

          {/* 2) 오늘 당일 코스피 주체별 순매수 (가로 스크롤 카드 트랙) */}
          <div
            onClick={() => onNavigate('INVESTOR', 'INVESTOR_DAILY_NET', 'KOSPI')}
            className="bg-slate-900/90 hover:bg-slate-850 p-3 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-800 hover:border-indigo-500/40 shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1.5 sm:mb-2">
              <span className="text-[11px] sm:text-sm font-extrabold text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
                <span>오늘 코스피 주체별 순매수</span>
              </span>
              <span className="text-[9.5px] sm:text-xs font-mono text-slate-400 flex items-center gap-1">
                <span>{todayNetFlow?.lastSync || todayNetFlow?.dt || '오늘'}</span>
                <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-indigo-400" />
              </span>
            </div>

            {/* 4대 주체 가로 스크롤 트랙 (모바일 스와이프 & PC 고른 분할) */}
            <div className="flex items-stretch gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar scroll-smooth snap-x py-0.5">
              {/* 외국인 */}
              <div
                className={`min-w-[105px] sm:flex-1 shrink-0 snap-start p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border ${
                  (todayNetFlow?.foreigner || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-300 mb-0.5">
                  <span>🔴 외국인</span>
                  <span className="text-[8.5px] sm:text-[9px] opacity-75 font-mono">
                    {(todayNetFlow?.foreigner || 0) >= 0 ? '순매수' : '순매도'}
                  </span>
                </div>
                <span className="text-xs sm:text-base font-black font-mono truncate block">
                  {todayNetFlow ? formatCurrencyCompact(todayNetFlow.foreigner) : '-'}
                </span>
              </div>

              {/* 기관 */}
              <div
                className={`min-w-[105px] sm:flex-1 shrink-0 snap-start p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border ${
                  (todayNetFlow?.institution || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-300 mb-0.5">
                  <span>🏢 기관</span>
                  <span className="text-[8.5px] sm:text-[9px] opacity-75 font-mono">
                    {(todayNetFlow?.institution || 0) >= 0 ? '순매수' : '순매도'}
                  </span>
                </div>
                <span className="text-xs sm:text-base font-black font-mono truncate block">
                  {todayNetFlow ? formatCurrencyCompact(todayNetFlow.institution) : '-'}
                </span>
              </div>

              {/* 개인 */}
              <div
                className={`min-w-[105px] sm:flex-1 shrink-0 snap-start p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border ${
                  (todayNetFlow?.individual || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-300 mb-0.5">
                  <span>👤 개인</span>
                  <span className="text-[8.5px] sm:text-[9px] opacity-75 font-mono">
                    {(todayNetFlow?.individual || 0) >= 0 ? '순매수' : '순매도'}
                  </span>
                </div>
                <span className="text-xs sm:text-base font-black font-mono truncate block">
                  {todayNetFlow ? formatCurrencyCompact(todayNetFlow.individual) : '-'}
                </span>
              </div>

              {/* 연기금 */}
              <div
                className={`min-w-[105px] sm:flex-1 shrink-0 snap-start p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border ${
                  (todayNetFlow?.pension || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-300 mb-0.5">
                  <span>🏛️ 연기금</span>
                  <span className="text-[8.5px] sm:text-[9px] opacity-75 font-mono">
                    {(todayNetFlow?.pension || 0) >= 0 ? '순매수' : '순매도'}
                  </span>
                </div>
                <span className="text-xs sm:text-base font-black font-mono truncate block">
                  {todayNetFlow ? formatCurrencyCompact(todayNetFlow.pension) : '-'}
                </span>
              </div>
            </div>

            <div className="pt-1.5 sm:pt-2 border-t border-slate-800/80 flex items-center justify-between mt-1.5 sm:mt-2 text-[9.5px] sm:text-[10.5px] text-slate-400">
              <span>장중 5분 집계</span>
              <span className="text-indigo-400 font-bold">당일 차트 ➔</span>
            </div>
          </div>
        </div>
      </div>

      {/* 📈 3. 주요 시장 지수 (가로 스크롤 카드 트랙) */}
      <div className="space-y-2 sm:space-y-3">
        <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-1.5 sm:gap-2 px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100">
              주요 시장 지수
            </h2>
          </div>

          {/* 초깔끔 세그먼트 토글 스위치 */}
          <div className="flex items-center bg-slate-950 p-0.5 sm:p-1 rounded-xl sm:rounded-2xl border border-slate-800 text-[10.5px] sm:text-xs self-start xs:self-auto shadow-inner">
            <button
              onClick={() => setMarketPriorityMode('AUTO')}
              className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl font-extrabold transition flex items-center gap-1 cursor-pointer ${
                marketPriorityMode === 'AUTO'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isUsTimeActive ? <Moon className="w-3 h-3 text-indigo-400" /> : <Sun className="w-3 h-3 text-amber-400" />}
              <span className="sm:hidden">자동</span>
              <span className="hidden sm:inline">자동 ({isUsTimeActive ? '미국장 🌙' : '한국장 ☀️'})</span>
            </button>
            <button
              onClick={() => setMarketPriorityMode('KR')}
              className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl font-extrabold transition cursor-pointer ${
                marketPriorityMode === 'KR'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🇰🇷 한국
            </button>
            <button
              onClick={() => setMarketPriorityMode('US')}
              className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl font-extrabold transition cursor-pointer ${
                marketPriorityMode === 'US'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🇺🇸 미국
            </button>
          </div>
        </div>

        {/* 4대 시장 지수 가로 스크롤 트랙 */}
        <div className="flex items-stretch gap-2 sm:gap-3 overflow-x-auto no-scrollbar scroll-smooth snap-x pb-0.5">
          {(isUsPrioritized
            ? ['NASDAQ', 'SNP500', 'KOSPI', 'KOSDAQ']
            : ['KOSPI', 'KOSDAQ', 'NASDAQ', 'SNP500']
          ).map((code, idx) => {
            const data = indicesData[code];
            const isHighPriority = idx < 2;
            const isUp = (data?.change || 0) >= 0;

            return (
              <div
                key={code}
                onClick={() => {
                  const navSymbol = code === 'SNP500' ? '^GSPC' : code === 'NASDAQ' ? '^IXIC' : code;
                  const navItem = code === 'SNP500' ? 'S&P500' : code;
                  onNavigate('MARKET', navItem, navSymbol);
                }}
                className={`min-w-[155px] sm:min-w-[210px] sm:flex-1 shrink-0 snap-start p-2.5 sm:p-4 rounded-2xl border transition-all cursor-pointer group flex flex-col justify-between ${
                  isHighPriority
                    ? 'bg-gradient-to-b from-slate-900 to-slate-900/90 border-indigo-500/40 shadow-lg shadow-indigo-950/20 hover:border-indigo-400'
                    : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700 opacity-90 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                  <span className="text-[11px] sm:text-sm font-extrabold text-slate-200 group-hover:text-amber-300 transition-colors flex items-center gap-1 truncate">
                    <span>{data?.flag || (code.startsWith('K') ? '🇰🇷' : '🇺🇸')}</span>
                    <span>{data?.title || code}</span>
                  </span>
                  {isHighPriority && (
                    <span className="text-[8px] sm:text-[8.5px] font-black px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/20">
                      MAIN
                    </span>
                  )}
                </div>

                <div className="my-0.5 sm:my-1">
                  <div className="text-sm sm:text-2xl font-black font-mono text-white tracking-tight truncate">
                    {data ? data.currentValue.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '-'}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 sm:pt-1.5 border-t border-slate-800/70 text-[9.5px] sm:text-[10.5px]">
                  <span className="text-slate-400 font-mono text-[9px] sm:text-[9.5px]">전일대비</span>
                  <span
                    className={`font-black font-mono flex items-center gap-0.5 ${
                      isUp ? 'text-rose-400' : 'text-blue-400'
                    }`}
                  >
                    <span>{isUp ? '▲' : '▼'}</span>
                    <span>{data ? `${isUp ? '+' : ''}${data.changePct.toFixed(2)}%` : '-'}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 🌐 4. 거시경제 핵심 지표 (가로 스크롤 카드 트랙) */}
      <div className="space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100">
              거시경제 핵심 지표
            </h2>
          </div>
          <button
            onClick={() => onNavigate('MACRO', 'USDKRW', 'USDKRW')}
            className="text-[10.5px] sm:text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-0.5 cursor-pointer"
          >
            <span>전체보기</span>
            <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        <div className="flex items-stretch gap-2 sm:gap-3 overflow-x-auto no-scrollbar scroll-smooth snap-x pb-0.5">
          {['USDKRW', 'USDJPY', 'US10Y', 'KR_BOND_3Y', 'WTI'].map((symbol) => {
            const data = macroData[symbol];
            const isUp = (data?.change || 0) >= 0;

            return (
              <div
                key={symbol}
                onClick={() => onNavigate('MACRO', symbol, symbol)}
                className="min-w-[135px] sm:min-w-[185px] sm:flex-1 shrink-0 snap-start bg-slate-900/90 hover:bg-slate-850 hover:border-emerald-500/40 p-2.5 sm:p-3.5 rounded-2xl border border-slate-800 shadow-md transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                  <span className="text-[11px] sm:text-xs font-extrabold text-slate-300 group-hover:text-emerald-300 transition-colors truncate">
                    {data?.flag} {data?.title || symbol}
                  </span>
                </div>

                <div className="my-0.5 sm:my-1">
                  <div className="text-xs sm:text-lg font-black font-mono text-white tracking-tight truncate">
                    {data ? formatValue(data.currentValue, symbol) : '-'}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 sm:pt-1.5 border-t border-slate-800/70 text-[9.5px] sm:text-[10px]">
                  <span className="text-slate-400 font-mono text-[8.5px] sm:text-[9px]">전일대비</span>
                  <span
                    className={`font-bold font-mono ${
                      isUp ? 'text-rose-400' : 'text-blue-400'
                    }`}
                  >
                    {data ? `${isUp ? '+' : ''}${data.changePct.toFixed(2)}%` : '-'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ⚡ 5. 관심 종목 퀵 바로가기 */}
      <div className="bg-slate-900/80 p-3 sm:p-5 rounded-2xl sm:rounded-3xl border border-slate-800 shadow-xl space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100">
              관심 종목 퀵 바로가기
            </h2>
          </div>
          <span className="text-[10px] sm:text-xs text-slate-400">클릭 시 차트 이동</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 pt-0.5">
          {/* 국내 주식 칩 */}
          <div className="space-y-1 sm:space-y-1.5">
            <span className="text-[10.5px] sm:text-xs font-bold text-slate-400 flex items-center gap-1">
              <span>🇰🇷 국내 증시</span>
            </span>
            <div className="flex flex-wrap gap-1 sm:gap-1.5">
              {domesticStocks.length > 0
                ? domesticStocks.map((s) => (
                    <button
                      key={s.stock_code}
                      onClick={() => onNavigate('STOCK', s.stock_code, s.stock_code)}
                      className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10.5px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer flex items-center gap-1 shadow-sm group"
                    >
                      <span>{s.stock_name}</span>
                      <span className="text-[9.5px] sm:text-[10px] text-slate-400 font-mono group-hover:text-amber-400">
                        ({s.stock_code})
                      </span>
                    </button>
                  ))
                : ['삼성전자 (005930)', 'SK하이닉스 (000660)', 'NAVER (035420)'].map((nameCode, idx) => {
                    const code = ['005930', '000660', '035420'][idx];
                    return (
                      <button
                        key={code}
                        onClick={() => onNavigate('STOCK', code, code)}
                        className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10.5px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer"
                      >
                        {nameCode}
                      </button>
                    );
                  })}
            </div>
          </div>

          {/* 미국 주식 칩 */}
          <div className="space-y-1 sm:space-y-1.5">
            <span className="text-[10.5px] sm:text-xs font-bold text-slate-400 flex items-center gap-1">
              <span>🇺🇸 미국 증시</span>
            </span>
            <div className="flex flex-wrap gap-1 sm:gap-1.5">
              {usStocks.length > 0
                ? usStocks.map((s) => (
                    <button
                      key={s.stock_code}
                      onClick={() => onNavigate('STOCK_US', s.stock_code, s.stock_code)}
                      className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10.5px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer flex items-center gap-1 shadow-sm group"
                    >
                      <span>{s.stock_name}</span>
                      <span className="text-[9.5px] sm:text-[10px] text-slate-400 font-mono group-hover:text-amber-400">
                        ({s.stock_code})
                      </span>
                    </button>
                  ))
                : ['엔비디아 (NVDA)', '구글 (GOOGL)', '오라클 (ORCL)'].map((nameCode, idx) => {
                    const code = ['NVDA', 'GOOGL', 'ORCL'][idx];
                    return (
                      <button
                        key={code}
                        onClick={() => onNavigate('STOCK_US', code, code)}
                        className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10.5px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer"
                      >
                        {nameCode}
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      </div>

      {/* 🚀 6. 하단 전체 시작하기 배너 */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/60 to-slate-900 p-4 sm:p-7 rounded-2xl sm:rounded-3xl border border-slate-800 hover:border-indigo-500/40 shadow-2xl text-center space-y-2 sm:space-y-3 transition-all">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-xl font-black text-white tracking-tight">
            상세 지표 분석을 시작해보세요
          </h3>
          <p className="text-[10.5px] sm:text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
            외국인 2년 누적 주봉 수급부터 코스피·나스닥 4대 지수, 환율·금리·유가까지 순서대로 둘러보세요.
          </p>
        </div>
        <div className="max-w-md mx-auto pt-0.5 sm:pt-1">
          <button
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="w-full py-2.5 sm:py-4 px-4 sm:px-6 bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-600 text-white font-bold text-xs sm:text-base rounded-xl sm:rounded-2xl shadow-xl shadow-rose-500/25 hover:opacity-95 hover:scale-[1.02] active:scale-[0.98] transition duration-200 cursor-pointer flex items-center justify-center gap-2 group"
          >
            <span>시작하기 (1번 외국인 2년 누적 이동)</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-5 sm:h-5 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
};
