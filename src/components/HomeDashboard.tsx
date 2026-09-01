import React, { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import {
  TrendingUp,
  Activity,
  Globe,
  Briefcase,
  Layers,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  RefreshCw,
  PlayCircle,
  LayoutDashboard,
  ArrowLeft,
  Sparkles,
  Sun,
  Moon,
  Landmark,
} from 'lucide-react';
import {
  getIndexCandles,
  getInvestorNetCumulative,
  getInvestorDailyNet,
  getMacroIndicators,
  getTrackedStocks,
  getPolicyRates,
} from '../api/client';
import type {
  MarketIndexCandle,
  MacroIndicatorItem,
  TrackedStock,
  InvestorDailyNetItem,
  PolicyRatesResponse,
} from '../api/types';
import { Sparkline } from './Sparkline';

// 주요국 기준금리 6개국 정의
const POLICY_RATE_CARDS = [
  { code: 'RATE_US', name: '미국', flag: '🇺🇸', bank: 'FED', color: '#3B82F6', border: 'hover:border-blue-500/40' },
  { code: 'RATE_KR', name: '한국', flag: '🇰🇷', bank: 'BOK', color: '#EF4444', border: 'hover:border-rose-500/40' },
  { code: 'RATE_JP', name: '일본', flag: '🇯🇵', bank: 'BOJ', color: '#06B6D4', border: 'hover:border-cyan-500/40' },
  { code: 'RATE_EU', name: '유로존', flag: '🇪🇺', bank: 'ECB', color: '#10B981', border: 'hover:border-emerald-500/40' },
  { code: 'RATE_GB', name: '영국', flag: '🇬🇧', bank: 'BOE', color: '#F59E0B', border: 'hover:border-amber-500/40' },
  { code: 'RATE_CN', name: '중국', flag: '🇨🇳', bank: 'PBOC', color: '#A855F7', border: 'hover:border-purple-500/40' },
];

interface HomeDashboardProps {
  onNavigate: (categoryCode: string, itemCode: string, symbol?: string) => void;
  theme?: 'dark' | 'light';
  initialView?: 'CHOICE' | 'SUMMARY';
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

export const HomeDashboard: React.FC<HomeDashboardProps> = ({ onNavigate, initialView = 'CHOICE' }) => {
  // 홈 화면 모드: 'CHOICE' (1.시작하기 / 2.요약보기 선택) vs 'SUMMARY' (전체 요약 대시보드)
  const [homeView, setHomeView] = useState<'CHOICE' | 'SUMMARY'>(initialView);

  // 상위 네비게이션(사이드바의 HOME vs 전체 요약 탭 클릭) 변경 시 뷰 동기화
  useEffect(() => {
    if (initialView) {
      setHomeView(initialView);
    }
  }, [initialView]);

  // 로딩 상태
  const [loading, setLoading] = useState<boolean>(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');

  // 1. 수급 데이터 상태 (스파크라인 포함)
  const [foreign2YCum, setForeign2YCum] = useState<{
    latestCum: number;
    weeklyDiff: number;
    latestDate: string;
    sparkline?: number[];
    diff30D?: number;
  } | null>(null);

  const [todayNetFlow, setTodayNetFlow] = useState<{
    dt: string;
    lastSync: string;
    foreigner: number;
    institution: number;
    individual: number;
    pension: number;
    sparklines?: {
      foreigner: number[];
      institution: number[];
      individual: number[];
      pension: number[];
    };
  } | null>(null);

  // 2. 시장 지수 데이터 상태
  const [indicesData, setIndicesData] = useState<Record<string, SummaryCardData>>({});

  // 3. 거시경제 데이터 상태
  const [macroData, setMacroData] = useState<Record<string, SummaryCardData>>({});

  // 4. 관심 종목 목록
  const [trackedStocks, setTrackedStocks] = useState<TrackedStock[]>([]);

  // 5. 주요국 기준금리 데이터 상태
  const [policyRates, setPolicyRates] = useState<PolicyRatesResponse | null>(null);

  // 6. 시장지수 우선순위 모드: 'AUTO' (시간대 기준), 'KR' (한국 우선), 'US' (미국 우선)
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

      // 2. 오늘 당일 주체별 수급 (장중/당일)
      try {
        const dailyNetRes = await getInvestorDailyNet('KOSPI');
        if (dailyNetRes && dailyNetRes.items && dailyNetRes.items.length > 0) {
          const items = dailyNetRes.items;
          const latestItem: InvestorDailyNetItem = items[items.length - 1];
          setTodayNetFlow({
            dt: dailyNetRes.dt || todayStr,
            lastSync: (latestItem as any).sync_at || (dailyNetRes as any).last_sync_at || dailyNetRes.dt || '',
            foreigner: latestItem.foreigner_net || 0,
            institution: latestItem.institution_net || 0,
            individual: latestItem.individual_net || 0,
            pension: latestItem.pension_fund_net || (latestItem as any).pension_net || 0,
            sparklines: {
              foreigner: items.map((i) => i.foreigner_net ?? 0),
              institution: items.map((i) => i.institution_net ?? 0),
              individual: items.map((i) => i.individual_net ?? 0),
              pension: items.map((i) => i.pension_fund_net ?? (i as any).pension_net ?? 0),
            },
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

              // 30일 전체 기간 등락률 계산
              const firstClose = candles[0].close ?? cur;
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
                flag,
                updateTime: latest.date,
                sparkline: candles.map((c) => c.close ?? 0),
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

              // 30일 전체 기간 등락률 계산
              const firstVal = (items[0].close ?? items[0].value) ?? cur;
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
                flag,
                updateTime: latest.date,
                sparkline: items.map((i) => (i.close ?? i.value) ?? 0),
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

      // 5. 관심 종목 리스트
      try {
        const stocks = await getTrackedStocks();
        setTrackedStocks(stocks);
      } catch (err) {
        console.error('Failed to load tracked stocks:', err);
      }

      // 6. 주요국 기준금리 (6개국 및 스프레드)
      try {
        const ratesRes = await getPolicyRates(startRecentStr, todayStr);
        setPolicyRates(ratesRes);
      } catch (err) {
        console.error('Failed to load policy rates:', err);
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

  if (homeView === 'CHOICE') {
    return (
      <div className="w-full max-w-[1400px] mx-auto space-y-4 sm:space-y-8 animate-fadeIn pb-16 pt-1 sm:pt-4">
        {/* 상단 브랜딩 & 인트로 헤더 (모바일에서는 아래 설명과 시간만 제외하고 원래 디자인 유지) */}
        <div className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-900/90 via-[#0D1527]/90 to-indigo-950/70 p-4 sm:p-8 border border-slate-800/80 shadow-xl sm:shadow-2xl overflow-hidden backdrop-blur-xl">
          <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-amber-500/10 via-rose-500/10 to-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
            <div className="space-y-1.5 sm:space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                <span>스마트 마켓 인디케이터 트래커</span>
              </div>

              <h1 className="text-lg sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                원하는 방식으로 <span className="bg-clip-text text-transparent bg-gradient-to-r from-amber-400 via-rose-400 to-indigo-400">시장 분석</span>을 진행해 보세요
              </h1>

              {/* 아래 설명: 모바일에서는 숨김 (hidden sm:block) */}
              <p className="hidden sm:block text-xs sm:text-sm text-slate-400 max-w-xl">
                체계적인 단계별 정밀 분석을 시작하거나, 오늘 시장의 핵심 지표를 한눈에 요약 브리핑할 수 있습니다.
              </p>
            </div>

            {/* 현재시간 뱃지: 모바일에서는 숨김 (hidden sm:flex) */}
            {lastRefreshedAt && (
              <div className="hidden sm:flex items-center gap-1.5 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono text-emerald-400 shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>현재시간 {lastRefreshedAt}</span>
              </div>
            )}
          </div>
        </div>

        {/* 2대 메인 선택 카드 그리드 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-7">

          {/* Card 1: 1. 분석 시작하기 */}
          <div
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="group relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-amber-950/20 hover:to-amber-950/40 p-4 sm:p-8 border border-slate-800 hover:border-amber-500/60 shadow-xl hover:shadow-2xl hover:shadow-amber-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden"
          >

            <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 group-hover:bg-amber-500/20 rounded-full blur-3xl transition-all duration-300 pointer-events-none -z-0"></div>

            <div className="relative z-10 space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/30 group-hover:scale-110 transition-transform duration-300">
                  <PlayCircle className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                  <span>추천 분석 루틴</span>
                </span>
              </div>

              <div className="space-y-1.5 sm:space-y-2">
                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight group-hover:text-amber-300 transition-colors">
                  1. 분석 시작하기
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  국내 메이저 수급부터 거시경제, 시장 지수, 관심종목까지 준비된 <span className="text-amber-400 font-bold">정석적인 분석 루틴</span>을 차례대로 탐색합니다.
                </p>
              </div>

              {/* 4단계 파이프라인 가이드 칩 (모바일에서는 간결함을 위해 숨김 hidden sm:block) */}
              <div className="hidden sm:block space-y-2 pt-2">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">탐색 프로세스</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300">
                    <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 font-black text-[11px] flex items-center justify-center shrink-0">1</span>
                    <span className="font-semibold truncate">수급 분석 (외인 2년 & 4대주체)</span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300">
                    <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 font-black text-[11px] flex items-center justify-center shrink-0">2</span>
                    <span className="font-semibold truncate">거시 경제 (금리·환율·유가·금)</span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 font-black text-[11px] flex items-center justify-center shrink-0">3</span>
                    <span className="font-semibold truncate">시장 지수 (코스피·나스닥 등)</span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300">
                    <span className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-400 font-black text-[11px] flex items-center justify-center shrink-0">4</span>
                    <span className="font-semibold truncate">관심 종목 (국내외 핵심 주도주)</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-4 sm:pt-6 mt-4 sm:mt-6 border-t border-slate-800/80 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-medium group-hover:text-slate-200 transition-colors">
                외국인 2년 누적 지표부터 시작
              </span>
              <div className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-amber-500/20 group-hover:shadow-amber-500/40 group-hover:scale-105 transition-all">
                <span>1단계부터 시작하기</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </div>

          {/* Card 2: 2. 전체 요약보기 */}
          <div
            onClick={() => {
              setHomeView('SUMMARY');
              onNavigate('HOME', 'SUMMARY');
            }}
            className="group relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-indigo-950/20 hover:to-indigo-950/40 p-5 sm:p-8 border border-slate-800 hover:border-indigo-500/60 shadow-xl hover:shadow-2xl hover:shadow-indigo-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 group-hover:bg-indigo-500/20 rounded-full blur-3xl transition-all duration-300 pointer-events-none -z-0"></div>

            <div className="relative z-10 space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30 group-hover:scale-110 transition-transform duration-300">
                  <LayoutDashboard className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5">
                  <span>실시간 모니터링</span>
                </span>
              </div>

              <div className="space-y-1.5 sm:space-y-2">
                <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight group-hover:text-indigo-300 transition-colors">
                  2. 전체 요약보기
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  오늘의 수급 가집계, 주요 시장 지수, 거시경제 환율/금리/유가 및 관심종목의 최신 시세를 <span className="text-indigo-400 font-bold">한 화면에서 종합 브리핑</span>합니다.
                </p>
              </div>

              {/* 주요 지표 스냅샷 (모바일에서는 간결함을 위해 숨김 hidden sm:block) */}
              <div className="hidden sm:block space-y-2 pt-2">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">주요 지표 스냅샷</div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">코스피 외국인 2년 누적</div>
                    <div className="text-sm font-black font-mono text-rose-400 truncate mt-0.5">
                      {foreign2YCum ? formatCurrencyCompact(foreign2YCum.latestCum) : '로딩중...'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">원/달러 환율</div>
                    <div className="text-sm font-black font-mono text-emerald-400 truncate mt-0.5">
                      {macroData['USDKRW'] ? `${Math.round(macroData['USDKRW'].currentValue).toLocaleString()}원` : '로딩중...'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">코스피 (KOSPI)</div>
                    <div className="text-sm font-black font-mono text-slate-200 truncate mt-0.5">
                      {indicesData['KOSPI'] ? `${indicesData['KOSPI'].currentValue.toLocaleString()}` : '로딩중...'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                    <div className="text-[10px] text-slate-400">나스닥 (NASDAQ)</div>
                    <div className="text-sm font-black font-mono text-slate-200 truncate mt-0.5">
                      {indicesData['NASDAQ'] ? `${indicesData['NASDAQ'].currentValue.toLocaleString()}` : '로딩중...'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-6 mt-6 border-t border-slate-800/80 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-medium group-hover:text-slate-200 transition-colors">
                모든 지표 한눈에 브리핑
              </span>
              <div className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-indigo-500/20 group-hover:shadow-indigo-500/40 group-hover:scale-105 transition-all">
                <span>전체 요약 펼쳐보기</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1536px] mx-auto space-y-2 sm:space-y-5 animate-fadeIn pb-4 sm:pb-12">
      {/* 🌟 1. 전체 요약보기 모드 상단 헤더 & 뒤로가기 네비게이션 */}
      <div className="relative rounded-xl sm:rounded-3xl bg-gradient-to-br from-slate-900 via-[#0E1626] to-indigo-950/70 p-2 sm:p-5 border border-slate-800 shadow-xl overflow-hidden">
        <div className="absolute top-0 right-0 w-60 sm:w-80 h-60 sm:h-80 bg-gradient-to-bl from-rose-500/10 via-amber-500/10 to-transparent rounded-full blur-3xl pointer-events-none -z-10"></div>
        <div className="absolute bottom-0 left-0 w-40 sm:w-60 h-40 sm:h-60 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none -z-10"></div>

        <div className="flex flex-col gap-1.5 sm:gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-3">
              <button
                onClick={() => {
                  setHomeView('CHOICE');
                  onNavigate('HOME', 'HOME');
                }}
                className="p-1 sm:p-2 rounded-lg sm:rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 transition flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                title="메인 선택 화면으로 돌아가기"
              >
                <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">선택 화면으로 돌아가기</span>
              </button>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-6 h-6 sm:w-9 sm:h-9 rounded-lg sm:rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-500/30">
                  <LayoutDashboard className="w-3 h-3 sm:w-5 sm:h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-xs sm:text-xl font-extrabold text-white tracking-tight flex items-center gap-1 sm:gap-2">
                    <span>2. 전체 요약보기</span>
                    <span className="text-[8.5px] sm:text-[10px] font-bold px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      SUMMARY
                    </span>
                  </h1>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-rose-500/20 hover:from-amber-500/30 hover:to-rose-500/30 border border-amber-500/40 text-amber-300 text-xs font-extrabold transition cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5 text-amber-400" />
                <span>1. 분석 시작하기 바로가기</span>
              </button>
              {lastRefreshedAt && (
                <div className="flex items-center gap-1 bg-slate-950/80 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl border border-slate-800 text-[9px] sm:text-[10.5px] font-mono text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>{lastRefreshedAt}</span>
                </div>
              )}
              <button
                onClick={fetchHomeData}
                disabled={loading}
                className="p-1 sm:p-1.5 rounded-md sm:rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition cursor-pointer disabled:opacity-50"
                title="데이터 새로고침"
              >
                <RefreshCw className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>


      {/* 📊 2. 수급분석 하이라이트 (외인 2년 누적 & 당일 주체별) */}
      <div className="space-y-1.5 sm:space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100">
              수급 하이라이트
            </h2>
          </div>
          <button
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="text-[10px] sm:text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-0.5 cursor-pointer"
          >
            <span>상세보기</span>
            <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 sm:gap-4">
          {/* 1) 외국인 2년 순 누적금액 (대형 메인 지표) */}
          <div
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="bg-slate-900/90 hover:bg-slate-850 rounded-xl sm:rounded-3xl border border-slate-800 hover:border-rose-500/40 shadow-lg transition-all cursor-pointer group flex flex-col justify-between overflow-hidden"
          >
            <div className="p-2 sm:p-5 pb-0 sm:pb-1">
              <div className="flex items-center justify-between mb-0.5 sm:mb-2">
                <span className="text-[10.5px] sm:text-sm font-extrabold text-slate-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500 animate-pulse"></span>
                  <span>외국인 2년 누적 순매수 (KOSPI)</span>
                </span>
                <div className="flex items-center gap-1 sm:gap-1.5">
                  {foreign2YCum && (
                    <span
                      className={`text-[8.5px] sm:text-[10.5px] font-bold font-mono px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full border ${
                        foreign2YCum.weeklyDiff >= 0
                          ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                      }`}
                    >
                      {foreign2YCum.weeklyDiff >= 0 ? '▲ ' : '▼ '}{formatCurrencyCompact(foreign2YCum.weeklyDiff)}
                    </span>
                  )}
                  <ExternalLink className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-400 group-hover:text-rose-400" />
                </div>
              </div>

              <div className="my-0.5 sm:my-1.5">
                <div className="text-base sm:text-3xl font-black font-mono text-white tracking-tight">
                  {foreign2YCum ? formatCurrencyDetail(foreign2YCum.latestCum) : '-'}
                </div>
              </div>

              <div className="pt-1 sm:pt-2 border-t border-slate-800/80 flex items-center justify-between text-[9px] sm:text-xs">
                <span className="text-slate-400 font-mono">지난주 종가 대비</span>
                {foreign2YCum && (
                  <span
                    className={`font-bold font-mono flex items-center gap-0.5 sm:gap-1 ${
                      foreign2YCum.weeklyDiff >= 0 ? 'text-rose-400' : 'text-blue-400'
                    }`}
                  >
                    {foreign2YCum.weeklyDiff >= 0 ? <TrendingUp className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" /> : <TrendingDown className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />}
                    <span>{formatCurrencyDetail(foreign2YCum.weeklyDiff)}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Full-width Wave Chart at bottom */}
            {foreign2YCum?.sparkline && (
              <div className="w-full pt-1 sm:pt-1.5 -mb-1">
                <Sparkline
                  data={foreign2YCum.sparkline}
                  width="100%"
                  height={28}
                  isUp={(foreign2YCum.diff30D ?? 0) >= 0}
                  strokeWidth={2}
                  showDot={false}
                  smooth={true}
                />
              </div>
            )}
          </div>

          {/* 2) 오늘 당일 코스피 주체별 순매수 (모바일 4열 컴팩트 배치) */}
          <div
            onClick={() => onNavigate('INVESTOR', 'INVESTOR_DAILY_NET', 'KOSPI')}
            className="bg-slate-900/90 hover:bg-slate-850 p-2 sm:p-5 rounded-xl sm:rounded-3xl border border-slate-800 hover:border-indigo-500/40 shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1 sm:mb-2">
              <span className="text-[10.5px] sm:text-sm font-extrabold text-slate-300 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-indigo-500 animate-pulse"></span>
                <span>오늘 코스피 주체별 순매수</span>
              </span>
              <span className="text-[8.5px] sm:text-xs font-mono text-slate-400 flex items-center gap-1">
                <span>{todayNetFlow?.lastSync || todayNetFlow?.dt || '오늘'}</span>
                <ExternalLink className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-400 group-hover:text-indigo-400" />
              </span>
            </div>

            {/* 4대 주체 4열 분할 그리드 (모바일 1열 4분할로 스크롤 없이 한눈에 조망) */}
            <div className="grid grid-cols-4 gap-1 sm:gap-2 py-0.5">
              {/* 외국인 */}
              <div
                className={`rounded-lg sm:rounded-2xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.foreigner || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-bold text-slate-300 mb-0.5 truncate">
                    <span className="sm:hidden">🔴 외인</span>
                    <span className="hidden sm:inline">🔴 외국인</span>
                  </div>
                  <span className="text-[9.5px] sm:text-base font-black font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.foreigner) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.foreigner && (
                  <div className="w-full pt-0.5 sm:pt-1 -mb-0.5">
                    <Sparkline
                      data={todayNetFlow.sparklines.foreigner}
                      width="100%"
                      height={14}
                      isUp={(todayNetFlow.foreigner || 0) >= 0}
                      strokeWidth={1.4}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>

              {/* 기관 */}
              <div
                className={`rounded-lg sm:rounded-2xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.institution || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-bold text-slate-300 mb-0.5 truncate">
                    <span>🏢 기관</span>
                  </div>
                  <span className="text-[9.5px] sm:text-base font-black font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.institution) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.institution && (
                  <div className="w-full pt-0.5 sm:pt-1 -mb-0.5">
                    <Sparkline
                      data={todayNetFlow.sparklines.institution}
                      width="100%"
                      height={14}
                      isUp={(todayNetFlow.institution || 0) >= 0}
                      strokeWidth={1.4}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>

              {/* 개인 */}
              <div
                className={`rounded-lg sm:rounded-2xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.individual || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-bold text-slate-300 mb-0.5 truncate">
                    <span>👤 개인</span>
                  </div>
                  <span className="text-[9.5px] sm:text-base font-black font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.individual) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.individual && (
                  <div className="w-full pt-0.5 sm:pt-1 -mb-0.5">
                    <Sparkline
                      data={todayNetFlow.sparklines.individual}
                      width="100%"
                      height={14}
                      isUp={(todayNetFlow.individual || 0) >= 0}
                      strokeWidth={1.4}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>

              {/* 연기금 */}
              <div
                className={`rounded-lg sm:rounded-2xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.pension || 0) >= 0
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-bold text-slate-300 mb-0.5 truncate">
                    <span>🏛️ 연기금</span>
                  </div>
                  <span className="text-[9.5px] sm:text-base font-black font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.pension) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.pension && (
                  <div className="w-full pt-0.5 sm:pt-1 -mb-0.5">
                    <Sparkline
                      data={todayNetFlow.sparklines.pension}
                      width="100%"
                      height={14}
                      isUp={(todayNetFlow.pension || 0) >= 0}
                      strokeWidth={1.4}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="pt-1 sm:pt-2 border-t border-slate-800/80 flex items-center justify-between text-[8.5px] sm:text-xs">
              <span className="text-slate-400 font-mono">장중 5분 집계</span>
              <span className="text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-0.5">
                <span>당일 차트</span>
                <ChevronRight className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 📈 3. 주요 시장 지수 (모바일 2x2 그리드 / PC 가로 스크롤 트랙) */}
      <div className="space-y-1.5 sm:space-y-3">
        <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-1.5 sm:gap-2 px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100 flex items-center gap-1 sm:gap-1.5">
              <span>주요 시장 지수</span>
              <span className="text-[9.5px] sm:text-xs font-normal text-slate-400">
                (최근 30일)
              </span>
            </h2>
          </div>

          {/* 초깔끔 세그먼트 토글 스위치 */}
          <div className="flex items-center bg-slate-950 p-0.5 sm:p-1 rounded-lg sm:rounded-2xl border border-slate-800 text-[9.5px] sm:text-xs self-start xs:self-auto shadow-inner">
            <button
              onClick={() => setMarketPriorityMode('AUTO')}
              className={`px-1.5 py-0.2 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl font-extrabold transition flex items-center gap-1 cursor-pointer ${
                marketPriorityMode === 'AUTO'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isUsTimeActive ? <Moon className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-indigo-400" /> : <Sun className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-400" />}
              <span className="sm:hidden">자동</span>
              <span className="hidden sm:inline">자동 ({isUsTimeActive ? '미국장 🌙' : '한국장 ☀️'})</span>
            </button>
            <button
              onClick={() => setMarketPriorityMode('KR')}
              className={`px-1.5 py-0.2 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl font-extrabold transition cursor-pointer ${
                marketPriorityMode === 'KR'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🇰🇷 한국
            </button>
            <button
              onClick={() => setMarketPriorityMode('US')}
              className={`px-1.5 py-0.2 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl font-extrabold transition cursor-pointer ${
                marketPriorityMode === 'US'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🇺🇸 미국
            </button>
          </div>
        </div>

        {/* 4대 시장 지수: 모바일에서는 2x2 컴팩트 그리드로 스크롤 없이 4개 지수 동시 조망 */}
        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-stretch sm:gap-3 sm:overflow-x-auto pb-0.5">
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
                className={`min-w-0 sm:min-w-[215px] sm:flex-1 shrink-0 snap-start rounded-xl sm:rounded-2xl border transition-all cursor-pointer group flex flex-col justify-between overflow-hidden relative ${
                  isHighPriority
                    ? 'bg-slate-900/95 border-indigo-500/40 shadow-xl shadow-indigo-950/20 hover:border-indigo-400'
                    : 'bg-slate-900/75 border-slate-800/80 hover:border-slate-700 opacity-90 hover:opacity-100'
                }`}
              >
                <div className="p-2 sm:p-4 pb-0">
                  <div className="flex items-center justify-between mb-0.5 sm:mb-1.5">
                    <span className="text-[10px] sm:text-sm font-extrabold text-slate-200 group-hover:text-amber-300 transition-colors flex items-center gap-1 truncate">
                      <span>{data?.flag || (code.startsWith('K') ? '🇰🇷' : '🇺🇸')}</span>
                      <span>{data?.title || code}</span>
                    </span>
                    {data ? (
                      <span
                        className={`text-[8px] sm:text-[10px] font-black font-mono px-1.5 py-0.2 sm:px-2 sm:py-0.5 rounded-full border ${
                          isUp
                            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                            : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                        }`}
                      >
                        {isUp ? '▲ +' : '▼ '}{data.changePct.toFixed(2)}%
                      </span>
                    ) : isHighPriority ? (
                      <span className="text-[7.5px] sm:text-[8.5px] font-black px-1 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/20">
                        MAIN
                      </span>
                    ) : null}
                  </div>

                  <div className="my-0.5 sm:my-1">
                    <div className="text-sm sm:text-2xl font-black font-mono text-white tracking-tight truncate">
                      {data ? data.currentValue.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '-'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[8.5px] sm:text-[10.5px]">
                    <span className="text-slate-400 font-mono text-[8px] sm:text-[9.5px]">전일 변동</span>
                    <span
                      className={`font-black font-mono flex items-center gap-0.5 ${
                        isUp ? 'text-rose-400' : 'text-blue-400'
                      }`}
                    >
                      <span>{isUp ? '+' : ''}{data ? data.change.toFixed(2) : '-'}</span>
                    </span>
                  </div>
                </div>

                {/* Full-width Wave Chart */}
                {data?.sparkline && (
                  <div className="w-full pt-1 sm:pt-1.5 -mb-1">
                    <Sparkline
                      data={data.sparkline}
                      width="100%"
                      height={24}
                      isUp={isUp}
                      strokeWidth={1.8}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 🌐 4. 거시경제 핵심 지표 (모바일 3x2 그리드 / PC 가로 스크롤 트랙) */}
      <div className="space-y-1.5 sm:space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100 flex items-center gap-1 sm:gap-1.5">
              <span>거시경제 핵심 지표</span>
              <span className="text-[9.5px] sm:text-xs font-normal text-slate-400">
                (최근 30일)
              </span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('MACRO', 'US10Y', 'US10Y')}
            className="text-[10px] sm:text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-0.5 cursor-pointer"
          >
            <span>전체보기</span>
            <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        {/* 거시경제 6대 지표: 모바일에서는 3x2 컴팩트 그리드로 스크롤 없이 6개 지표를 한 화면에 조망 */}
        <div className="grid grid-cols-3 gap-1 sm:flex sm:items-stretch sm:gap-3 sm:overflow-x-auto pb-0.5">
          {['US10Y', 'KR_BOND_3Y', 'GOLD', 'WTI', 'USDKRW', 'USDJPY'].map((symbol) => {
            const data = macroData[symbol];
            const isUp = (data?.change || 0) >= 0;

            return (
              <div
                key={symbol}
                onClick={() => onNavigate('MACRO', symbol, symbol)}
                className="min-w-0 sm:min-w-[195px] sm:flex-1 shrink-0 snap-start bg-slate-900/90 hover:bg-slate-850 hover:border-emerald-500/40 rounded-lg sm:rounded-2xl border border-slate-800 shadow-md transition-all cursor-pointer group flex flex-col justify-between overflow-hidden"
              >
                <div className="p-1.5 sm:p-3.5 pb-0">
                  <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                    <span className="text-[9px] sm:text-xs font-extrabold text-slate-300 group-hover:text-emerald-300 transition-colors truncate">
                      {data?.flag} {data?.title || symbol}
                    </span>
                    {data ? (
                      <span
                        className={`text-[7.5px] sm:text-[9.5px] font-bold font-mono px-1.5 py-0.2 sm:px-2 rounded-full border ${
                          isUp
                            ? 'bg-rose-500/15 text-rose-400 border-rose-500/25'
                            : 'bg-blue-500/15 text-blue-400 border-blue-500/25'
                        }`}
                      >
                        {isUp ? '▲ +' : '▼ '}{data.changePct.toFixed(2)}%
                      </span>
                    ) : null}
                  </div>

                  <div className="my-0.5">
                    <div className="text-[11px] sm:text-lg font-black font-mono text-white tracking-tight truncate">
                      {data ? formatValue(data.currentValue, symbol) : '-'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[8px] sm:text-[10px]">
                    <span className="text-slate-400 font-mono text-[7.5px] sm:text-[9px]">전일 변동</span>
                    <span
                      className={`font-bold font-mono ${
                        isUp ? 'text-rose-400' : 'text-blue-400'
                      }`}
                    >
                      <span>{isUp ? '+' : ''}{data ? `${data.change.toFixed(2)}${data.unit || ''}` : '-'}</span>
                    </span>
                  </div>
                </div>

                {/* Full-width Wave Chart */}
                {data?.sparkline && (
                  <div className="w-full pt-1 sm:pt-1.5 -mb-1">
                    <Sparkline
                      data={data.sparkline}
                      width="100%"
                      height={18}
                      isUp={isUp}
                      strokeWidth={1.5}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 🏛️ 5. 주요국 기준금리 (글로벌 6개국 & 핵심 금리차) */}
      <div className="space-y-1.5 sm:space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Landmark className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100 flex items-center gap-1 sm:gap-1.5">
              <span>주요국 기준금리</span>
              <span className="text-[9.5px] sm:text-xs font-normal text-slate-400">
                (글로벌 6개국)
              </span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')}
            className="text-[10px] sm:text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-0.5 cursor-pointer"
          >
            <span>금리차 비교</span>
            <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>

        {/* 6개국 기준금리 카드 그리드 (모바일 3x2 / PC 6열) */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 sm:gap-2.5">
          {POLICY_RATE_CARDS.map(({ code, name, flag, bank, border }) => {
            const rateObj = policyRates?.latest_rates?.[code];
            const rateVal = rateObj?.value;
            const sparkline = policyRates?.timeline
              ?.map((t) => (t as any)[code])
              .filter((v): v is number => v !== undefined);

            return (
              <div
                key={code}
                onClick={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')}
                className={`rounded-lg sm:rounded-2xl border border-slate-800 bg-slate-900/90 hover:bg-slate-850 ${border} shadow-md transition-all cursor-pointer group flex flex-col justify-between overflow-hidden`}
              >
                <div className="p-1.5 sm:p-3 pb-0">
                  <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                    <span className="text-[9px] sm:text-xs font-extrabold text-slate-300 group-hover:text-cyan-300 transition-colors truncate">
                      {flag} {name}
                    </span>
                    <span className="text-[7.5px] sm:text-[9px] font-mono px-1 py-0.2 rounded bg-slate-800 text-slate-400">
                      {bank}
                    </span>
                  </div>

                  <div className="my-0.5">
                    <div className="text-[12px] sm:text-lg font-black font-mono text-white tracking-tight">
                      {rateVal !== undefined ? `${rateVal.toFixed(2)}%` : '-'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[7.5px] sm:text-[9.5px] text-slate-500 font-mono">
                    <span>최종고시</span>
                    <span>{rateObj?.date ? `${rateObj.date.slice(4, 6)}.${rateObj.date.slice(6, 8)}` : '-'}</span>
                  </div>
                </div>

                {/* Full-width Wave Chart */}
                {sparkline && sparkline.length > 1 && (
                  <div className="w-full pt-1 sm:pt-1.5 -mb-1">
                    <Sparkline
                      data={sparkline}
                      width="100%"
                      height={16}
                      isUp={sparkline[sparkline.length - 1] >= sparkline[0]}
                      strokeWidth={1.5}
                      showDot={false}
                      smooth={true}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 한·미 / 미·일 핵심 금리차 하이라이트 바 */}
        {(() => {
          const us = policyRates?.latest_rates?.['RATE_US']?.value;
          const kr = policyRates?.latest_rates?.['RATE_KR']?.value;
          const jp = policyRates?.latest_rates?.['RATE_JP']?.value;
          const eu = policyRates?.latest_rates?.['RATE_EU']?.value;

          const spreadKrUs = kr !== undefined && us !== undefined ? kr - us : null;
          const spreadUsJp = us !== undefined && jp !== undefined ? us - jp : null;
          const spreadUsEu = us !== undefined && eu !== undefined ? us - eu : null;

          if (spreadKrUs === null) return null;

          return (
            <div
              onClick={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')}
              className="grid grid-cols-3 gap-1 sm:gap-2.5 p-1.5 sm:p-2.5 rounded-lg sm:rounded-2xl bg-slate-950/80 border border-slate-800/90 hover:border-cyan-500/40 cursor-pointer transition group"
            >
              <div className="flex items-center justify-between px-1 sm:px-2">
                <span className="text-[8.5px] sm:text-xs font-bold text-slate-400 truncate">
                  🇰🇷🇺🇸 한·미 금리차
                </span>
                <span className={`text-[9px] sm:text-xs font-black font-mono ${spreadKrUs < 0 ? 'text-rose-400' : 'text-blue-400'}`}>
                  {spreadKrUs > 0 ? '+' : ''}{spreadKrUs.toFixed(2)}%p
                  <span className="hidden xs:inline text-[7.5px] sm:text-[9px] font-normal ml-0.5 opacity-80">
                    ({spreadKrUs < 0 ? '역전' : '정상'})
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between px-1 sm:px-2 border-x border-slate-800/80">
                <span className="text-[8.5px] sm:text-xs font-bold text-slate-400 truncate">
                  🇺🇸🇯🇵 미·일 금리차
                </span>
                <span className="text-[9px] sm:text-xs font-black font-mono text-cyan-400">
                  {spreadUsJp !== null ? `${spreadUsJp > 0 ? '+' : ''}${spreadUsJp.toFixed(2)}%p` : '-'}
                </span>
              </div>

              <div className="flex items-center justify-between px-1 sm:px-2">
                <span className="text-[8.5px] sm:text-xs font-bold text-slate-400 truncate">
                  🇺🇸🇪🇺 미·유럽 금리차
                </span>
                <span className="text-[9px] sm:text-xs font-black font-mono text-emerald-400">
                  {spreadUsEu !== null ? `${spreadUsEu > 0 ? '+' : ''}${spreadUsEu.toFixed(2)}%p` : '-'}
                </span>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ⚡ 6. 관심 종목 퀵 바로가기 */}
      <div className="bg-slate-900/80 p-2.5 sm:p-5 rounded-xl sm:rounded-3xl border border-slate-800 shadow-xl space-y-1.5 sm:space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400" />
            <h2 className="text-xs sm:text-base font-extrabold text-slate-100">
              관심 종목 퀵 바로가기
            </h2>
          </div>
          <span className="text-[9.5px] sm:text-xs text-slate-400">클릭 시 차트 이동</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3 pt-0.5">
          {/* 국내 주식 칩 */}
          <div className="space-y-1 sm:space-y-1.5">
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 flex items-center gap-1">
              <span>🇰🇷 국내 증시</span>
            </span>
            <div className="flex flex-wrap gap-1 sm:gap-1.5">
              {domesticStocks.length > 0
                ? domesticStocks.map((s) => (
                    <button
                      key={s.stock_code}
                      onClick={() => onNavigate('STOCK', s.stock_code, s.stock_code)}
                      className="px-2 py-0.5 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer flex items-center gap-1 shadow-sm group"
                    >
                      <span>{s.stock_name}</span>
                      <span className="text-[9px] sm:text-[10px] text-slate-400 font-mono group-hover:text-amber-400">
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
                        className="px-2 py-0.5 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer"
                      >
                        {nameCode}
                      </button>
                    );
                  })}
            </div>
          </div>

          {/* 미국 주식 칩 */}
          <div className="space-y-1 sm:space-y-1.5">
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 flex items-center gap-1">
              <span>🇺🇸 미국 증시</span>
            </span>
            <div className="flex flex-wrap gap-1 sm:gap-1.5">
              {usStocks.length > 0
                ? usStocks.map((s) => (
                    <button
                      key={s.stock_code}
                      onClick={() => onNavigate('STOCK_US', s.stock_code, s.stock_code)}
                      className="px-2 py-0.5 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer flex items-center gap-1 shadow-sm group"
                    >
                      <span>{s.stock_name}</span>
                      <span className="text-[9px] sm:text-[10px] text-slate-400 font-mono group-hover:text-amber-400">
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
                        className="px-2 py-0.5 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[10px] sm:text-xs font-bold text-slate-200 hover:text-amber-300 transition cursor-pointer"
                      >
                        {nameCode}
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      </div>

      {/* 🚀 6. 하단 전체 시작하기 배너 (모바일에서는 불필요한 스크롤 방지를 위해 숨김 처리) */}
      <div className="hidden sm:block bg-gradient-to-r from-slate-900 via-indigo-950/60 to-slate-900 p-4 sm:p-7 rounded-2xl sm:rounded-3xl border border-slate-800 hover:border-indigo-500/40 shadow-2xl text-center space-y-2 sm:space-y-3 transition-all">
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
