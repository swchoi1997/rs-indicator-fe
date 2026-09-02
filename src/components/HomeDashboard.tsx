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
      <div className="w-full max-w-[1400px] mx-auto space-y-4 sm:space-y-6 animate-fadeIn pb-16 pt-1 sm:pt-4">
        {/* 상단 브랜딩 & 인트로 헤더 */}
        <div className="relative rounded-2xl sm:rounded-3xl bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 sm:p-8 border border-[#DADCE0] dark:border-[#333333] shadow-sm overflow-hidden transition-colors">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
            <div className="space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D3E3FD] text-[#041E49] dark:bg-blue-500/10 dark:text-[#A8C7FA] border border-[#A8C7FA]/40 dark:border-blue-500/20 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
                <span>스마트 마켓 인디케이터 트래커</span>
              </div>

              <h1 className="text-xl sm:text-3xl lg:text-4xl font-bold text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight">
                원하는 방식으로 <span className="text-[#0B57D0] dark:text-[#A8C7FA]">시장 분석</span>을 진행해 보세요
              </h1>

              <p className="hidden sm:block text-xs sm:text-sm text-[#5F6368] dark:text-[#8E918F] max-w-xl leading-relaxed">
                체계적인 단계별 정밀 분석을 시작하거나, 오늘 시장의 핵심 지표를 한눈에 요약 브리핑할 수 있습니다.
              </p>
            </div>

            {lastRefreshedAt && (
              <div className="hidden sm:flex items-center gap-2 bg-[#F1F3F4] dark:bg-[#242424] px-3.5 py-1.5 rounded-full border border-[#DADCE0] dark:border-[#333333] text-xs font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400"></span>
                <span>현재시간 {lastRefreshedAt}</span>
              </div>
            )}
          </div>
        </div>

        {/* 2대 메인 선택 카드 그리드 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Card 1: 1. 분석 시작하기 */}
          <div
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="group relative rounded-2xl sm:rounded-3xl bg-[#FFFFFF] dark:bg-[#1E1E1E] hover:bg-[#F8F9FA] dark:hover:bg-[#242424] p-6 sm:p-8 border border-[#DADCE0] dark:border-[#333333] hover:border-[#0B57D0]/40 dark:hover:border-blue-500/40 shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between"
          >
            <div className="relative z-10 space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#D3E3FD] dark:bg-blue-500/15 text-[#0B57D0] dark:text-[#A8C7FA] border border-[#A8C7FA]/40 dark:border-blue-500/25 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <PlayCircle className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#D3E3FD] text-[#041E49] dark:bg-blue-500/10 dark:text-[#A8C7FA] border border-[#A8C7FA]/40 dark:border-blue-500/20 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0B57D0] dark:bg-blue-400"></span>
                  <span>추천 분석 루틴</span>
                </span>
              </div>

              <div className="space-y-1.5 sm:space-y-2">
                <h2 className="text-xl sm:text-2xl font-bold text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors">
                  1. 분석 시작하기
                </h2>
                <p className="text-xs sm:text-sm text-[#5F6368] dark:text-[#8E918F] leading-relaxed">
                  국내 메이저 수급부터 거시경제, 시장 지수, 관심종목까지 준비된 <span className="text-[#0B57D0] dark:text-[#A8C7FA] font-semibold">정석적인 분석 루틴</span>을 차례대로 탐색합니다.
                </p>
              </div>

              {/* 4단계 파이프라인 가이드 칩 */}
              <div className="hidden sm:block space-y-2 pt-2">
                <div className="text-[11px] font-semibold text-[#747775] dark:text-[#8E918F] uppercase tracking-wider">탐색 프로세스</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333] text-xs text-[#1F1F1F] dark:text-[#E3E3E3]">
                    <span className="w-5 h-5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
                    <span className="font-medium truncate">수급 분석 (외인 2년 & 4대주체)</span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333] text-xs text-[#1F1F1F] dark:text-[#E3E3E3]">
                    <span className="w-5 h-5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
                    <span className="font-medium truncate">거시 경제 (금리·환율·유가·금)</span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333] text-xs text-[#1F1F1F] dark:text-[#E3E3E3]">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] flex items-center justify-center shrink-0">3</span>
                    <span className="font-medium truncate">시장 지수 (코스피·나스닥 등)</span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333] text-xs text-[#1F1F1F] dark:text-[#E3E3E3]">
                    <span className="w-5 h-5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-400 font-bold text-[11px] flex items-center justify-center shrink-0">4</span>
                    <span className="font-medium truncate">관심 종목 (국내외 핵심 주도주)</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-4 sm:pt-6 mt-4 sm:mt-6 border-t border-[#DADCE0] dark:border-[#333333] flex items-center justify-between">
              <span className="text-xs text-[#747775] dark:text-[#8E918F] font-medium group-hover:text-[#1F1F1F] dark:group-hover:text-[#FFFFFF] transition-colors">
                외국인 2년 누적 지표부터 시작
              </span>
              <div className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#174EA6] text-[#FFFFFF] font-semibold text-xs sm:text-sm shadow-sm group-hover:scale-105 transition-all">
                <span>1단계부터 시작하기</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          </div>

          {/* Card 2: 2. 전체 요약보기 */}
          <div
            onClick={() => {
              setHomeView('SUMMARY');
              onNavigate('HOME', 'SUMMARY');
            }}
            className="group relative rounded-2xl sm:rounded-3xl bg-[#FFFFFF] dark:bg-[#1E1E1E] hover:bg-[#F8F9FA] dark:hover:bg-[#242424] p-6 sm:p-8 border border-[#DADCE0] dark:border-[#333333] hover:border-indigo-500/40 shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between"
          >
            <div className="relative z-10 space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <LayoutDashboard className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/20 flex items-center gap-1.5">
                  <span>실시간 모니터링</span>
                </span>
              </div>

              <div className="space-y-1.5 sm:space-y-2">
                <h2 className="text-xl sm:text-2xl font-bold text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  2. 전체 요약보기
                </h2>
                <p className="text-xs sm:text-sm text-[#5F6368] dark:text-[#8E918F] leading-relaxed">
                  오늘의 수급 가집계, 주요 시장 지수, 거시경제 환율/금리/유가 및 관심종목의 최신 시세를 <span className="text-indigo-600 dark:text-indigo-400 font-semibold">한 화면에서 종합 브리핑</span>합니다.
                </p>
              </div>

              {/* 주요 지표 스냅샷 */}
              <div className="hidden sm:block space-y-2 pt-2">
                <div className="text-[11px] font-semibold text-[#747775] dark:text-[#8E918F] uppercase tracking-wider">주요 지표 스냅샷</div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333]">
                    <div className="text-[10px] text-[#747775] dark:text-[#8E918F]">코스피 외국인 2년 누적</div>
                    <div className="text-sm font-bold font-mono text-red-600 dark:text-red-400 truncate mt-0.5">
                      {foreign2YCum ? formatCurrencyCompact(foreign2YCum.latestCum) : '로딩중...'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333]">
                    <div className="text-[10px] text-[#747775] dark:text-[#8E918F]">원/달러 환율</div>
                    <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
                      {macroData['USDKRW'] ? `${Math.round(macroData['USDKRW'].currentValue).toLocaleString()}원` : '로딩중...'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333]">
                    <div className="text-[10px] text-[#747775] dark:text-[#8E918F]">코스피 (KOSPI)</div>
                    <div className="text-sm font-bold font-mono text-[#1F1F1F] dark:text-[#E3E3E3] truncate mt-0.5">
                      {indicesData['KOSPI'] ? `${indicesData['KOSPI'].currentValue.toLocaleString()}` : '로딩중...'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333]">
                    <div className="text-[10px] text-[#747775] dark:text-[#8E918F]">나스닥 (NASDAQ)</div>
                    <div className="text-sm font-bold font-mono text-[#1F1F1F] dark:text-[#E3E3E3] truncate mt-0.5">
                      {indicesData['NASDAQ'] ? `${indicesData['NASDAQ'].currentValue.toLocaleString()}` : '로딩중...'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-6 mt-6 border-t border-[#DADCE0] dark:border-[#333333] flex items-center justify-between">
              <span className="text-xs text-[#747775] dark:text-[#8E918F] font-medium group-hover:text-[#1F1F1F] dark:group-hover:text-[#FFFFFF] transition-colors">
                모든 지표 한눈에 브리핑
              </span>
              <div className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-[#FFFFFF] font-semibold text-xs sm:text-sm shadow-sm group-hover:scale-105 transition-all">
                <span>전체 요약 펼쳐보기</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1536px] mx-auto space-y-3 sm:space-y-6 animate-fadeIn pb-10 sm:pb-12">
      {/* 🌟 1. 전체 요약보기 모드 상단 헤더 & 뒤로가기 네비게이션 */}
      <div className="relative rounded-2xl bg-[#FFFFFF] dark:bg-[#1E1E1E] p-3 sm:p-5 border border-[#DADCE0] dark:border-[#333333] shadow-sm overflow-hidden transition-colors">
        <div className="flex flex-col gap-2 sm:gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => {
                  setHomeView('CHOICE');
                  onNavigate('HOME', 'HOME');
                }}
                className="p-1.5 sm:p-2 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#444746] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] dark:text-[#E3E3E3] border border-[#DADCE0] dark:border-[#333333] transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                title="메인 선택 화면으로 돌아가기"
              >
                <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">선택 화면으로 돌아가기</span>
              </button>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25 flex items-center justify-center">
                  <LayoutDashboard className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h1 className="text-sm sm:text-lg font-bold text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight flex items-center gap-1.5 sm:gap-2">
                    <span>2. 전체 요약보기</span>
                    <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/20">
                      SUMMARY
                    </span>
                  </h1>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
                className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#D3E3FD] text-[#041E49] hover:bg-[#C2E7FF] dark:bg-blue-500/10 dark:hover:bg-blue-500/20 dark:text-[#A8C7FA] border border-[#A8C7FA]/40 dark:border-blue-500/25 text-xs font-semibold transition cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
                <span>1. 분석 시작하기 바로가기</span>
              </button>
              {lastRefreshedAt && (
                <div className="flex items-center gap-1.5 bg-[#F1F3F4] dark:bg-[#242424] px-2.5 py-1 rounded-full border border-[#DADCE0] dark:border-[#333333] text-[9.5px] sm:text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"></span>
                  <span>{lastRefreshedAt}</span>
                </div>
              )}
              <button
                onClick={fetchHomeData}
                disabled={loading}
                className="p-1.5 sm:p-2 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#444746] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] dark:text-[#E3E3E3] border border-[#DADCE0] dark:border-[#333333] transition cursor-pointer disabled:opacity-50"
                title="데이터 새로고침"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#0B57D0]' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>


      {/* 📊 2. 수급분석 하이라이트 (외인 2년 누적 & 당일 주체별) */}
      <div className="space-y-1.5 sm:space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />
            <h2 className="text-xs sm:text-base font-bold text-[#1F1F1F] dark:text-[#E3E3E3]">
              수급 하이라이트
            </h2>
          </div>
          <button
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="text-xs text-[#0B57D0] dark:text-[#A8C7FA] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
          >
            <span>상세보기</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-4">
          {/* 1) 외국인 2년 순 누적금액 (대형 메인 지표) */}
          <div
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="bg-[#FFFFFF] dark:bg-[#1E1E1E] hover:bg-[#F8F9FA] dark:hover:bg-[#242424] rounded-2xl border border-[#DADCE0] dark:border-[#333333] shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between overflow-hidden"
          >
            <div className="p-3 sm:p-5 pb-0 sm:pb-1">
              <div className="flex items-center justify-between mb-1 sm:mb-2">
                <span className="text-xs sm:text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-500"></span>
                  <span>외국인 2년 누적 순매수 (KOSPI)</span>
                </span>
                <div className="flex items-center gap-1 sm:gap-1.5">
                  {foreign2YCum && (
                    <span
                      className={`text-[9px] sm:text-[11px] font-bold font-mono px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 inline-flex items-center leading-none ${
                        foreign2YCum.weeklyDiff >= 0
                          ? 'bg-[#F9DEDC] text-[#B3261E] border-[#F9DEDC] dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/25'
                          : 'bg-[#D3E3FD] text-[#0B57D0] border-[#D3E3FD] dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25'
                      }`}
                    >
                      {foreign2YCum.weeklyDiff >= 0 ? '▲ ' : '▼ '}{formatCurrencyCompact(foreign2YCum.weeklyDiff)}
                    </span>
                  )}
                  <ExternalLink className="w-3 h-3 text-[#747775] dark:text-[#8E918F] group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA]" />
                </div>
              </div>

              <div className="my-1 sm:my-2">
                <div className="text-lg sm:text-3xl font-bold font-mono text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight">
                  {foreign2YCum ? formatCurrencyDetail(foreign2YCum.latestCum) : '-'}
                </div>
              </div>

              <div className="pt-2 border-t border-[#DADCE0] dark:border-[#333333] flex items-center justify-between text-[10px] sm:text-xs">
                <span className="text-[#747775] dark:text-[#8E918F] font-mono">지난주 종가 대비</span>
                {foreign2YCum && (
                  <span
                    className={`font-semibold font-mono flex items-center gap-1 ${
                      foreign2YCum.weeklyDiff >= 0 ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    {foreign2YCum.weeklyDiff >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    <span>{formatCurrencyDetail(foreign2YCum.weeklyDiff)}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Full-width Wave Chart at bottom */}
            {foreign2YCum?.sparkline && (
              <div className="w-full pt-2 -mb-1">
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
            className="bg-[#FFFFFF] dark:bg-[#1E1E1E] hover:bg-[#F8F9FA] dark:hover:bg-[#242424] p-3 sm:p-5 rounded-2xl border border-[#DADCE0] dark:border-[#333333] shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1.5 sm:mb-2">
              <span className="text-xs sm:text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                <span>오늘 코스피 주체별 순매수</span>
              </span>
              <span className="text-[9px] sm:text-xs font-mono text-[#747775] dark:text-[#8E918F] flex items-center gap-1">
                <span>{todayNetFlow?.lastSync || todayNetFlow?.dt || '오늘'}</span>
                <ExternalLink className="w-3 h-3 text-[#747775] dark:text-[#8E918F] group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA]" />
              </span>
            </div>

            {/* 4대 주체 4열 분할 그리드 */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 py-0.5">
              {/* 외국인 */}
              <div
                className={`rounded-xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.foreigner || 0) >= 0
                    ? 'bg-[#F9DEDC] border-[#F9DEDC] text-[#B3261E] dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400'
                    : 'bg-[#D3E3FD] border-[#D3E3FD] text-[#0B57D0] dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-semibold text-[#444746] dark:text-[#C4C7C5] mb-0.5 truncate">
                    <span>외인</span>
                  </div>
                  <span className="text-[10px] sm:text-base font-bold font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.foreigner) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.foreigner && (
                  <div className="w-full pt-1 -mb-0.5">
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
                className={`rounded-xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.institution || 0) >= 0
                    ? 'bg-[#F9DEDC] border-[#F9DEDC] text-[#B3261E] dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400'
                    : 'bg-[#D3E3FD] border-[#D3E3FD] text-[#0B57D0] dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-semibold text-[#444746] dark:text-[#C4C7C5] mb-0.5 truncate">
                    <span>기관</span>
                  </div>
                  <span className="text-[10px] sm:text-base font-bold font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.institution) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.institution && (
                  <div className="w-full pt-1 -mb-0.5">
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
                className={`rounded-xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.individual || 0) >= 0
                    ? 'bg-[#F9DEDC] border-[#F9DEDC] text-[#B3261E] dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400'
                    : 'bg-[#D3E3FD] border-[#D3E3FD] text-[#0B57D0] dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-semibold text-[#444746] dark:text-[#C4C7C5] mb-0.5 truncate">
                    <span>개인</span>
                  </div>
                  <span className="text-[10px] sm:text-base font-bold font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.individual) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.individual && (
                  <div className="w-full pt-1 -mb-0.5">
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
                className={`rounded-xl border flex flex-col justify-between overflow-hidden ${
                  (todayNetFlow?.pension || 0) >= 0
                    ? 'bg-[#F9DEDC] border-[#F9DEDC] text-[#B3261E] dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400'
                    : 'bg-[#D3E3FD] border-[#D3E3FD] text-[#0B57D0] dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400'
                }`}
              >
                <div className="p-1.5 sm:p-2.5 pb-0">
                  <div className="text-[9px] sm:text-[11px] font-semibold text-[#444746] dark:text-[#C4C7C5] mb-0.5 truncate">
                    <span>연기금</span>
                  </div>
                  <span className="text-[10px] sm:text-base font-bold font-mono truncate block">
                    {todayNetFlow ? formatCurrencyCompact(todayNetFlow.pension) : '-'}
                  </span>
                </div>
                {todayNetFlow?.sparklines?.pension && (
                  <div className="w-full pt-1 -mb-0.5">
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

            <div className="pt-2 border-t border-[#DADCE0] dark:border-[#333333] flex items-center justify-between text-[9px] sm:text-xs">
              <span className="text-[#747775] dark:text-[#8E918F] font-mono">장중 5분 집계</span>
              <span className="text-[#0B57D0] dark:text-[#A8C7FA] hover:underline font-medium flex items-center gap-0.5">
                <span>당일 차트</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 📈 3. 주요 시장 지수 (모바일 2x2 그리드 / PC 가로 스크롤 트랙) */}
      <div className="space-y-1.5 sm:space-y-3">
        <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-1.5 sm:gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />
            <h2 className="text-xs sm:text-base font-bold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1.5">
              <span>주요 시장 지수</span>
              <span className="text-[10px] sm:text-xs font-normal text-[#747775] dark:text-[#8E918F]">
                (최근 30일)
              </span>
            </h2>
          </div>

          {/* 초깔끔 세그먼트 토글 스위치 */}
          <div className="flex items-center bg-[#F1F3F4] dark:bg-[#242424] p-0.5 sm:p-1 rounded-full border border-[#DADCE0] dark:border-[#333333] text-[10px] sm:text-xs self-start xs:self-auto shadow-sm">
            <button
              onClick={() => setMarketPriorityMode('AUTO')}
              className={`px-2.5 py-1 rounded-full font-medium transition flex items-center gap-1 cursor-pointer ${
                marketPriorityMode === 'AUTO'
                  ? 'bg-[#0B57D0] text-[#FFFFFF] shadow-sm font-semibold'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-[#FFFFFF]'
              }`}
            >
              {isUsTimeActive ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              <span className="sm:hidden">자동</span>
              <span className="hidden sm:inline">자동 ({isUsTimeActive ? '미국장 🌙' : '한국장 ☀️'})</span>
            </button>
            <button
              onClick={() => setMarketPriorityMode('KR')}
              className={`px-2.5 py-1 rounded-full font-medium transition cursor-pointer ${
                marketPriorityMode === 'KR'
                  ? 'bg-[#0B57D0] text-[#FFFFFF] shadow-sm font-semibold'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-[#FFFFFF]'
              }`}
            >
              🇰🇷 한국
            </button>
            <button
              onClick={() => setMarketPriorityMode('US')}
              className={`px-2.5 py-1 rounded-full font-medium transition cursor-pointer ${
                marketPriorityMode === 'US'
                  ? 'bg-[#0B57D0] text-[#FFFFFF] shadow-sm font-semibold'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-[#FFFFFF]'
              }`}
            >
              🇺🇸 미국
            </button>
          </div>
        </div>

        {/* 4대 시장 지수: 모바일 2x2 / PC 가로 flex */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-stretch sm:gap-3 sm:overflow-x-auto pb-0.5">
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
                className={`min-w-0 sm:min-w-[215px] sm:flex-1 shrink-0 snap-start rounded-2xl border transition-all cursor-pointer group flex flex-col justify-between overflow-hidden relative ${
                  isHighPriority
                    ? 'bg-[#FFFFFF] dark:bg-[#1E1E1E] border-[#0B57D0]/30 dark:border-blue-500/30 shadow-sm hover:shadow-md hover:border-[#0B57D0]'
                    : 'bg-[#FFFFFF] dark:bg-[#1E1E1E] border-[#DADCE0] dark:border-[#333333] hover:border-[#BDC1C6] dark:hover:border-white/20 shadow-sm'
                }`}
              >
                <div className="p-3 sm:p-4 pb-0">
                  <div className="flex items-center justify-between mb-1 sm:mb-1.5 gap-1">
                    <span className="text-[11px] sm:text-sm font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors flex items-center gap-1 truncate min-w-0 flex-1">
                      <span>{data?.flag || (code.startsWith('K') ? '🇰🇷' : '🇺🇸')}</span>
                      <span className="truncate">{data?.title || code}</span>
                    </span>
                    {data ? (
                      <span
                        className={`text-[8.5px] sm:text-[10px] font-bold font-mono px-1.5 sm:px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 inline-flex items-center leading-none ${
                          isUp
                            ? 'bg-[#F9DEDC] text-[#B3261E] border-[#F9DEDC] dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/25'
                            : 'bg-[#D3E3FD] text-[#0B57D0] border-[#D3E3FD] dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25'
                        }`}
                      >
                        {isUp ? '▲ +' : '▼ '}{data.changePct.toFixed(2)}%
                      </span>
                    ) : isHighPriority ? (
                      <span className="text-[8px] sm:text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#D3E3FD] text-[#041E49] dark:bg-blue-500/15 dark:text-[#A8C7FA] border border-[#A8C7FA]/40 dark:border-blue-500/20 whitespace-nowrap shrink-0 inline-flex items-center leading-none">
                        MAIN
                      </span>
                    ) : null}
                  </div>

                  <div className="my-1">
                    <div className="text-sm sm:text-2xl font-bold font-mono text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight truncate">
                      {data ? data.currentValue.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '-'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[9px] sm:text-[11px]">
                    <span className="text-[#747775] dark:text-[#8E918F] font-mono">전일 변동</span>
                    <span
                      className={`font-semibold font-mono flex items-center gap-0.5 ${
                        isUp ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      <span>{isUp ? '+' : ''}{data ? data.change.toFixed(2) : '-'}</span>
                    </span>
                  </div>
                </div>

                {/* Full-width Wave Chart */}
                {data?.sparkline && (
                  <div className="w-full pt-1.5 -mb-1">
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
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xs sm:text-base font-bold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1.5">
              <span>거시경제 핵심 지표</span>
              <span className="text-[10px] sm:text-xs font-normal text-[#747775] dark:text-[#8E918F]">
                (최근 30일)
              </span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('MACRO', 'US10Y', 'US10Y')}
            className="text-xs text-[#0B57D0] dark:text-[#A8C7FA] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
          >
            <span>전체보기</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 거시경제 6대 지표 */}
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-stretch sm:gap-3 sm:overflow-x-auto pb-0.5">
          {['US10Y', 'KR_BOND_3Y', 'GOLD', 'WTI', 'USDKRW', 'USDJPY'].map((symbol) => {
            const data = macroData[symbol];
            const isUp = (data?.change || 0) >= 0;

            return (
              <div
                key={symbol}
                onClick={() => onNavigate('MACRO', symbol, symbol)}
                className="min-w-0 sm:min-w-[195px] sm:flex-1 shrink-0 snap-start bg-[#FFFFFF] dark:bg-[#1E1E1E] hover:bg-[#F8F9FA] dark:hover:bg-[#242424] rounded-2xl border border-[#DADCE0] dark:border-[#333333] shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between overflow-hidden"
              >
                <div className="p-2 sm:p-3.5 pb-0">
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <span className="text-[10px] sm:text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors truncate min-w-0 flex-1">
                      {data?.flag} {data?.title || symbol}
                    </span>
                    {data ? (
                      <span
                        className={`text-[7.5px] sm:text-[9.5px] font-bold font-mono px-1 sm:px-1.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 inline-flex items-center leading-none ${
                          isUp
                            ? 'bg-[#F9DEDC] text-[#B3261E] border-[#F9DEDC] dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/25'
                            : 'bg-[#D3E3FD] text-[#0B57D0] border-[#D3E3FD] dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/25'
                        }`}
                      >
                        {isUp ? '▲ +' : '▼ '}{data.changePct.toFixed(2)}%
                      </span>
                    ) : null}
                  </div>

                  <div className="my-1">
                    <div className="text-xs sm:text-lg font-bold font-mono text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight truncate">
                      {data ? formatValue(data.currentValue, symbol) : '-'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[8.5px] sm:text-[10px]">
                    <span className="text-[#747775] dark:text-[#8E918F] font-mono">전일 변동</span>
                    <span
                      className={`font-semibold font-mono whitespace-nowrap shrink-0 ${
                        isUp ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      <span>{isUp ? '+' : ''}{data ? `${data.change.toFixed(2)}${data.unit || ''}` : '-'}</span>
                    </span>
                  </div>
                </div>

                {/* Full-width Wave Chart */}
                {data?.sparkline && (
                  <div className="w-full pt-1.5 -mb-1">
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
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h2 className="text-xs sm:text-base font-bold text-[#1F1F1F] dark:text-[#E3E3E3] flex items-center gap-1.5">
              <span>주요국 기준금리</span>
              <span className="text-[10px] sm:text-xs font-normal text-[#747775] dark:text-[#8E918F]">
                (글로벌 6개국)
              </span>
            </h2>
          </div>
          <button
            onClick={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')}
            className="text-xs text-[#0B57D0] dark:text-[#A8C7FA] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
          >
            <span>금리차 비교</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 6개국 기준금리 카드 그리드 */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2.5">
          {POLICY_RATE_CARDS.map(({ code, name, flag, bank }) => {
            const rateObj = policyRates?.latest_rates?.[code];
            const rateVal = rateObj?.value;
            const sparkline = policyRates?.timeline
              ?.map((t) => (t as any)[code])
              .filter((v): v is number => v !== undefined);

            return (
              <div
                key={code}
                onClick={() => onNavigate('MACRO', 'POLICY_RATES', 'POLICY_RATES')}
                className="rounded-2xl border border-[#DADCE0] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#1E1E1E] hover:bg-[#F8F9FA] dark:hover:bg-[#242424] shadow-sm hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between overflow-hidden"
              >
                <div className="p-2 sm:p-3 pb-0">
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <span className="text-[10px] sm:text-xs font-semibold text-[#1F1F1F] dark:text-[#E3E3E3] group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors truncate min-w-0 flex-1">
                      {flag} {name}
                    </span>
                    <span className="text-[8px] sm:text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-[#F1F3F4] text-[#444746] dark:bg-white/10 dark:text-[#C4C7C5] whitespace-nowrap shrink-0 inline-flex items-center leading-none">
                      {bank}
                    </span>
                  </div>

                  <div className="my-1">
                    <div className="text-xs sm:text-lg font-bold font-mono text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight">
                      {rateVal !== undefined ? `${rateVal.toFixed(2)}%` : '-'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[8px] sm:text-[9.5px] text-[#747775] dark:text-[#8E918F] font-mono">
                    <span>최종고시</span>
                    <span>{rateObj?.date ? `${rateObj.date.slice(4, 6)}.${rateObj.date.slice(6, 8)}` : '-'}</span>
                  </div>
                </div>

                {/* Full-width Wave Chart */}
                {sparkline && sparkline.length > 1 && (
                  <div className="w-full pt-1.5 -mb-1">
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
              className="grid grid-cols-3 gap-1 sm:gap-2.5 p-2 sm:p-3 rounded-2xl bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333] hover:border-[#0B57D0]/40 dark:hover:border-blue-500/40 cursor-pointer transition shadow-sm group"
            >
              <div className="flex items-center justify-between px-1 sm:px-2">
                <span className="text-[9px] sm:text-xs font-semibold text-[#444746] dark:text-[#C4C7C5] truncate">
                  🇰🇷🇺🇸 한·미 금리차
                </span>
                <span className={`text-[9.5px] sm:text-xs font-bold font-mono ${spreadKrUs < 0 ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'}`}>
                  {spreadKrUs > 0 ? '+' : ''}{spreadKrUs.toFixed(2)}%p
                  <span className="hidden xs:inline text-[8px] sm:text-[9px] font-normal ml-0.5 opacity-80">
                    ({spreadKrUs < 0 ? '역전' : '정상'})
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between px-1 sm:px-2 border-x border-[#DADCE0] dark:border-[#333333]">
                <span className="text-[9px] sm:text-xs font-semibold text-[#444746] dark:text-[#C4C7C5] truncate">
                  🇺🇸🇯🇵 미·일 금리차
                </span>
                <span className="text-[9.5px] sm:text-xs font-bold font-mono text-cyan-700 dark:text-cyan-400">
                  {spreadUsJp !== null ? `${spreadUsJp > 0 ? '+' : ''}${spreadUsJp.toFixed(2)}%p` : '-'}
                </span>
              </div>

              <div className="flex items-center justify-between px-1 sm:px-2">
                <span className="text-[9px] sm:text-xs font-semibold text-[#444746] dark:text-[#C4C7C5] truncate">
                  🇺🇸🇪🇺 미·유럽 금리차
                </span>
                <span className="text-[9.5px] sm:text-xs font-bold font-mono text-emerald-700 dark:text-emerald-400">
                  {spreadUsEu !== null ? `${spreadUsEu > 0 ? '+' : ''}${spreadUsEu.toFixed(2)}%p` : '-'}
                </span>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ⚡ 6. 관심 종목 퀵 바로가기 */}
      <div className="bg-[#FFFFFF] dark:bg-[#1E1E1E] p-3.5 sm:p-5 rounded-2xl border border-[#DADCE0] dark:border-[#333333] shadow-sm space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-xs sm:text-base font-bold text-[#1F1F1F] dark:text-[#E3E3E3]">
              관심 종목 퀵 바로가기
            </h2>
          </div>
          <span className="text-[10px] sm:text-xs text-[#747775] dark:text-[#8E918F]">클릭 시 차트 이동</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 pt-0.5">
          {/* 국내 주식 칩 */}
          <div className="space-y-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-[#444746] dark:text-[#C4C7C5] flex items-center gap-1">
              <span>🇰🇷 국내 증시</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {domesticStocks.length > 0
                ? domesticStocks.map((s) => (
                    <button
                      key={s.stock_code}
                      onClick={() => onNavigate('STOCK', s.stock_code, s.stock_code)}
                      className="px-2.5 py-1 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] border border-[#DADCE0] dark:border-[#333333] text-[10px] sm:text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3] hover:text-[#0B57D0] dark:hover:text-[#A8C7FA] transition cursor-pointer flex items-center gap-1 shadow-sm group"
                    >
                      <span>{s.stock_name}</span>
                      <span className="text-[9px] sm:text-[10px] text-[#747775] dark:text-[#8E918F] font-mono group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA]">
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
                        className="px-2.5 py-1 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] border border-[#DADCE0] dark:border-[#333333] text-[10px] sm:text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3] hover:text-[#0B57D0] dark:hover:text-[#A8C7FA] transition cursor-pointer"
                      >
                        {nameCode}
                      </button>
                    );
                  })}
            </div>
          </div>

          {/* 미국 주식 칩 */}
          <div className="space-y-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-[#444746] dark:text-[#C4C7C5] flex items-center gap-1">
              <span>🇺🇸 미국 증시</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {usStocks.length > 0
                ? usStocks.map((s) => (
                    <button
                      key={s.stock_code}
                      onClick={() => onNavigate('STOCK_US', s.stock_code, s.stock_code)}
                      className="px-2.5 py-1 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] border border-[#DADCE0] dark:border-[#333333] text-[10px] sm:text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3] hover:text-[#0B57D0] dark:hover:text-[#A8C7FA] transition cursor-pointer flex items-center gap-1 shadow-sm group"
                    >
                      <span>{s.stock_name}</span>
                      <span className="text-[9px] sm:text-[10px] text-[#747775] dark:text-[#8E918F] font-mono group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA]">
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
                        className="px-2.5 py-1 rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] border border-[#DADCE0] dark:border-[#333333] text-[10px] sm:text-xs font-medium text-[#1F1F1F] dark:text-[#E3E3E3] hover:text-[#0B57D0] dark:hover:text-[#A8C7FA] transition cursor-pointer"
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
      <div className="hidden sm:block bg-[#FFFFFF] dark:bg-[#1E1E1E] p-5 sm:p-8 rounded-2xl border border-[#DADCE0] dark:border-[#333333] shadow-sm text-center space-y-3 transition-all">
        <div className="space-y-1">
          <h3 className="text-base sm:text-xl font-bold text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight">
            상세 지표 분석을 시작해보세요
          </h3>
          <p className="text-xs sm:text-sm text-[#5F6368] dark:text-[#8E918F] max-w-lg mx-auto leading-relaxed">
            외국인 2년 누적 주봉 수급부터 코스피·나스닥 4대 지수, 환율·금리·유가까지 순서대로 둘러보세요.
          </p>
        </div>
        <div className="max-w-md mx-auto pt-1">
          <button
            onClick={() => onNavigate('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER')}
            className="w-full py-3 sm:py-3.5 px-6 bg-[#0B57D0] hover:bg-[#174EA6] text-[#FFFFFF] font-semibold text-xs sm:text-sm rounded-xl shadow-sm hover:scale-[1.01] active:scale-[0.99] transition duration-200 cursor-pointer flex items-center justify-center gap-2 group"
          >
            <span>시작하기 (1번 외국인 2년 누적 이동)</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
};
