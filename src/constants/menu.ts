import { Users, Globe, TrendingUp, Layers, Activity, Sparkles, Gamepad2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { FlatMenuItem, MenuCategory } from '../types';

// 주체별 누적 수급 (외국인/개인/기관/연기금, 주봉)
export const INVESTOR_CUM_ITEM_CODE = 'INVESTOR_CUM';
export const INVESTOR_CUM_SYMBOL = 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION';

// 통합 전 메뉴 코드 → 현재 코드 (기존 URL·localStorage 호환)
const LEGACY_ITEM_CODES: Record<string, string> = {
  FOREIGNER_2Y_CUM: INVESTOR_CUM_ITEM_CODE,
  MAIN_3SUB_CUM: INVESTOR_CUM_ITEM_CODE,
};

// 미국 증시 '다른 종목 보기' 메뉴 항목 코드 (TODO 029)
export const US_OTHER_ITEM = 'US_OTHER';

export const normalizeItemCode = (itemCode: string): string =>
  LEGACY_ITEM_CODES[itemCode] ?? itemCode;

// 대 카테고리 메타 정보 (사이드바 외 공통 표시용)
export interface CategoryMeta {
  name: string;
  icon: LucideIcon;
  desc: string;
}

const DEFAULT_CATEGORY_META: CategoryMeta = { name: '지표 목록', icon: Activity, desc: '세부 지표 선택' };

const CATEGORY_META: Record<string, CategoryMeta> = {
  INVESTOR: { name: '수급 분석', icon: Users, desc: '주체별 수급 동향 지표' },
  MACRO: { name: '거시 경제', icon: Globe, desc: '금리·환율·원자재 거시 지표' },
  MARKET: { name: '시장 지수', icon: TrendingUp, desc: '국내 및 미국 핵심 시장 지수' },
  STOCK: { name: '관심 종목', icon: Layers, desc: '국내외 핵심 주도 종목' },
  STOCK_US: { name: '관심 종목', icon: Layers, desc: '국내외 핵심 주도 종목' },
  CUSTOM: { name: '사용자 지표', icon: Sparkles, desc: '기존 데이터를 묶어 만든 지표' },
  FUN: { name: '재미', icon: Gamepad2, desc: '계산기·투표 같은 재미 기능' },
};

export const getCategoryMeta = (categoryCode: string): CategoryMeta =>
  CATEGORY_META[categoryCode] ?? DEFAULT_CATEGORY_META;

export const ORDERED_MENU_ITEMS: FlatMenuItem[] = [
  // 수급 분석 (1, 2, 3)
  { categoryCode: 'INVESTOR', itemCode: INVESTOR_CUM_ITEM_CODE, symbol: INVESTOR_CUM_SYMBOL, title: '수급 분석 > 1. 주체별 누적 수급' },
  { categoryCode: 'INVESTOR', itemCode: 'INVESTOR_DAILY_NET', symbol: 'ALL', title: '수급 분석 > 2. 주체별 순매수 (1일)' },
  { categoryCode: 'INVESTOR', itemCode: 'INVESTOR_NET', symbol: 'ALL', title: '수급 분석 > 3. 주체별 수급 이력' },

  // 거시 경제
  { categoryCode: 'MACRO', itemCode: 'US10Y', symbol: 'US10Y', title: '거시 경제 > 미국채 10년물 금리' },
  { categoryCode: 'MACRO', itemCode: 'KR_BOND_3Y', symbol: 'KR_BOND_3Y', title: '거시 경제 > 한국 국고채 3년물 금리' },
  { categoryCode: 'MACRO', itemCode: 'GOLD', symbol: 'GOLD', title: '거시 경제 > 금 선물(GOLD)' },
  { categoryCode: 'MACRO', itemCode: 'WTI', symbol: 'WTI', title: '거시 경제 > WTI 유가 선물' },
  { categoryCode: 'MACRO', itemCode: 'USDKRW', symbol: 'USDKRW', title: '거시 경제 > 원/달러 환율' },
  { categoryCode: 'MACRO', itemCode: 'USDJPY', symbol: 'USDJPY', title: '거시 경제 > 달러/엔 환율' },
  { categoryCode: 'MACRO', itemCode: 'POLICY_RATES', symbol: 'ALL', title: '거시 경제 > 주요국 기준금리 비교' },

  // 시장 지수
  { categoryCode: 'MARKET', itemCode: 'KOSPI', symbol: 'KOSPI', title: '시장 지수 > 코스피' },
  { categoryCode: 'MARKET', itemCode: 'KOSDAQ', symbol: 'KOSDAQ', title: '시장 지수 > 코스닥' },
  { categoryCode: 'MARKET', itemCode: 'NASDAQ', symbol: '^IXIC', title: '시장 지수 > 나스닥' },
  { categoryCode: 'MARKET', itemCode: 'S&P500', symbol: '^GSPC', title: '시장 지수 > S&P500' },

  // 관심 종목 (국내)
  { categoryCode: 'STOCK', itemCode: '005930', symbol: '005930', title: '관심 종목 (국내) > 삼성전자 (005930)' },
  { categoryCode: 'STOCK', itemCode: '000660', symbol: '000660', title: '관심 종목 (국내) > SK하이닉스 (000660)' },
  { categoryCode: 'STOCK', itemCode: '035420', symbol: '035420', title: '관심 종목 (국내) > NAVER (035420)' },

  // 관심 종목 (미국)
  { categoryCode: 'STOCK_US', itemCode: 'NVDA', symbol: 'NVDA', title: '관심 종목 (미국) > 엔비디아 (NVDA)' },
  { categoryCode: 'STOCK_US', itemCode: 'GOOGL', symbol: 'GOOGL', title: '관심 종목 (미국) > 구글 (GOOGL)' },
  { categoryCode: 'STOCK_US', itemCode: 'ORCL', symbol: 'ORCL', title: '관심 종목 (미국) > 오라클 (ORCL)' },
  // 관심 종목 밖 미국 종목을 찾아 TradingView 차트로 보기 (TODO 029). 주소 symbol = '시장:티커' (예: NASDAQ:AAPL)
  { categoryCode: 'STOCK_US', itemCode: US_OTHER_ITEM, symbol: US_OTHER_ITEM, title: '관심 종목 (미국) > 다른 종목 보기' },

  // 재미 (TODO 053)
  { categoryCode: 'FUN', itemCode: 'WHAT_IF', symbol: 'WHAT_IF', title: '재미 > 그때 샀더라면' },
  { categoryCode: 'FUN', itemCode: 'VOTE', symbol: 'VOTE', title: '재미 > 오늘의 투표' },
  { categoryCode: 'FUN', itemCode: 'TEMPLE', symbol: 'TEMPLE', title: '재미 > 주식 기도원' },
];

export const DEFAULT_MENU_STRUCTURE: MenuCategory[] = [
  {
    id: 1,
    category_code: 'INVESTOR',
    category_name: '수급 분석',
    icon: 'users',
    display_order: 1,
    is_active: true,
    items: [
      { id: 1, category_code: 'INVESTOR', item_code: INVESTOR_CUM_ITEM_CODE, item_name: '주체별 누적 수급', target_type: 'CUM', target_symbol: INVESTOR_CUM_SYMBOL, route_path: '/investor/cumulative', display_order: 1, is_active: true },
      { id: 25, category_code: 'INVESTOR', item_code: 'INVESTOR_DAILY_NET', item_name: '주체별 순매수 (1일)', target_type: 'INTRADAY', target_symbol: 'ALL', route_path: '/investor/daily-net', display_order: 2, is_active: true },
      { id: 3, category_code: 'INVESTOR', item_code: 'INVESTOR_NET', item_name: '주체별 수급 이력', target_type: 'DAILY', target_symbol: 'ALL', route_path: '/investor/net', display_order: 3, is_active: true },
    ],
  },
  {
    id: 2,
    category_code: 'MACRO',
    category_name: '거시 경제',
    icon: 'globe',
    display_order: 2,
    is_active: true,
    items: [
      { id: 8, category_code: 'MACRO', item_code: 'US10Y', item_name: '미국채 10년물 금리', target_type: 'MACRO', target_symbol: 'US10Y', route_path: '/macro/us10y', display_order: 1, is_active: true },
      { id: 9, category_code: 'MACRO', item_code: 'KR_BOND_3Y', item_name: '한국 국고채 3년물 금리', target_type: 'MACRO', target_symbol: 'KR_BOND_3Y', route_path: '/macro/kr-bond-3y', display_order: 2, is_active: true },
      { id: 27, category_code: 'MACRO', item_code: 'GOLD', item_name: '금 선물 (GOLD)', target_type: 'MACRO', target_symbol: 'GOLD', route_path: '/macro/gold', display_order: 3, is_active: true },
      { id: 10, category_code: 'MACRO', item_code: 'WTI', item_name: 'WTI 유가 선물', target_type: 'MACRO', target_symbol: 'WTI', route_path: '/macro/wti', display_order: 4, is_active: true },
      { id: 7, category_code: 'MACRO', item_code: 'USDKRW', item_name: '원/달러 환율', target_type: 'MACRO', target_symbol: 'USDKRW', route_path: '/macro/usdkrw', display_order: 5, is_active: true },
      { id: 26, category_code: 'MACRO', item_code: 'USDJPY', item_name: '달러/엔 환율', target_type: 'MACRO', target_symbol: 'USDJPY', route_path: '/macro/usdjpy', display_order: 6, is_active: true },
      { id: 28, category_code: 'MACRO', item_code: 'POLICY_RATES', item_name: '주요국 기준금리 비교', target_type: 'MACRO', target_symbol: 'ALL', route_path: '/macro/policy-rates', display_order: 7, is_active: true },
    ],
  },
  {
    id: 3,
    category_code: 'MARKET',
    category_name: '시장 지수',
    icon: 'chart-line',
    display_order: 3,
    is_active: true,
    items: [
      { id: 3, category_code: 'MARKET', item_code: 'KOSPI', item_name: '코스피 (KOSPI)', target_type: 'INDEX', target_symbol: 'KOSPI', route_path: '/market/kospi', display_order: 1, is_active: true },
      { id: 4, category_code: 'MARKET', item_code: 'KOSDAQ', item_name: '코스닥 (KOSDAQ)', target_type: 'INDEX', target_symbol: 'KOSDAQ', route_path: '/market/kosdaq', display_order: 2, is_active: true },
      { id: 5, category_code: 'MARKET', item_code: 'NASDAQ', item_name: '나스닥 (NASDAQ)', target_type: 'INDEX', target_symbol: '^IXIC', route_path: '/market/nasdaq', display_order: 3, is_active: true },
      { id: 6, category_code: 'MARKET', item_code: 'S&P500', item_name: 'S&P500', target_type: 'INDEX', target_symbol: '^GSPC', route_path: '/market/sp500', display_order: 4, is_active: true },
    ],
  },
  {
    id: 6,
    category_code: 'FUN',
    category_name: '재미',
    icon: 'gamepad',
    display_order: 6,
    is_active: true,
    items: [
      { id: 60, category_code: 'FUN', item_code: 'WHAT_IF', item_name: '그때 샀더라면', target_type: 'FUN_WHAT_IF', target_symbol: 'WHAT_IF', route_path: '/fun/what-if', display_order: 1, is_active: true },
      { id: 61, category_code: 'FUN', item_code: 'VOTE', item_name: '오늘의 투표', target_type: 'FUN_VOTE', target_symbol: 'VOTE', route_path: '/fun/vote', display_order: 2, is_active: true },
      { id: 63, category_code: 'FUN', item_code: 'TEMPLE', item_name: '주식 기도원', target_type: 'FUN_TEMPLE', target_symbol: 'TEMPLE', route_path: '/fun/temple', display_order: 4, is_active: true },
    ],
  },
];

export const DEFAULT_DOMESTIC_STOCKS = [
  { id: 11, item_code: '005930', item_name: '삼성전자 (005930)', target_symbol: '005930' },
  { id: 12, item_code: '000660', item_name: 'SK하이닉스 (000660)', target_symbol: '000660' },
  { id: 13, item_code: '035420', item_name: 'NAVER (035420)', target_symbol: '035420' },
];

export const DEFAULT_US_STOCKS = [
  { id: 14, item_code: 'NVDA', item_name: '엔비디아 (NVDA)', target_symbol: 'NVDA' },
  { id: 15, item_code: 'GOOGL', item_name: '구글 (GOOGL)', target_symbol: 'GOOGL' },
  { id: 16, item_code: 'ORCL', item_name: '오라클 (ORCL)', target_symbol: 'ORCL' },
];

// 페이지 제목 한 줄 표기: "대주제 > 소주제" (메뉴 순번 제외)
export const getPageBreadcrumb = (
  categoryCode: string,
  itemCode: string
): { category: string; item: string } => {
  const menuItem = ORDERED_MENU_ITEMS.find(
    (m) => m.categoryCode === categoryCode && m.itemCode === itemCode
  );
  if (menuItem) {
    const [category, ...rest] = menuItem.title.split(' > ');
    return { category, item: rest.join(' > ').replace(/^\d+\.\s*/, '') };
  }
  return { category: getCategoryMeta(categoryCode).name, item: itemCode };
};

// 사용자 지표 메뉴 항목 (item_code = CUSTOM_{지표코드}). 어느 카테고리에 있든 사용자 지표 화면을 그린다.
// 메뉴 트리를 불러오기 전(URL 복원 직후)에도 판별할 수 있도록 접두어로 구분
export const CUSTOM_ITEM_PREFIX = 'CUSTOM_';
export const isCustomMenuItem = (itemCode: string | null | undefined): boolean =>
  !!itemCode && itemCode.startsWith(CUSTOM_ITEM_PREFIX);
export const customCodeFromItem = (itemCode: string): string =>
  isCustomMenuItem(itemCode) ? itemCode.slice(CUSTOM_ITEM_PREFIX.length) : itemCode;

export const getSyncBadgeText = (
  category: string,
  itemCode: string,
  targetSymbol?: string,
  stockMarketSource?: 'ALL' | 'KRX'
): string => {
  if (category === 'CUSTOM' || isCustomMenuItem(itemCode)) {
    return '하루 3회 계산 (07:05·16:05·21:05)';
  }
  if (category === 'INVESTOR') {
    if (itemCode === 'INVESTOR_DAILY_NET') {
      return '평일 5분 간격 (08:00~20:00)';
    }
    if (itemCode === 'INVESTOR_NET') {
      return '평일 10분 간격 (마감 확정 16시·18시·20시)';
    }
    return '평일 장마감 후 주봉 누적 집계';
  }
  if (category === 'MARKET') {
    if (itemCode === 'NASDAQ' || itemCode === 'S&P500' || targetSymbol === '^IXIC' || targetSymbol === '^GSPC') {
      return '미국 장중 10분 간격 (한국 22:00~06:00)';
    }
    if (itemCode === 'KOSPI' || itemCode === 'KOSDAQ') return '평일 15분 간격 (08:00~20:00)';
    // 그 밖(필라델피아 반도체, 관리자가 시장 지수에 넣은 Yahoo 지표 VIX 등): Yahoo 공용 배치(sync_yahoo_macro)가 30분마다 수집 (TODO 031)
    return '평일 30분 간격';
  }
  if (category === 'MACRO') {
    if (itemCode === 'POLICY_RATES') return '1시간 간격 정기 수집';
    if (itemCode === 'USDKRW' || itemCode === 'USDJPY') return '평일 15분 간격';
    if (itemCode === 'WTI') return '평일 30분 간격';
    if (itemCode === 'KR_BOND_3Y' || itemCode === 'KR3Y') return '평일 30분 간격 (09:00~16:00)';
    if (itemCode === 'US10Y') return '평일 10분 간격 수집';
    return '평일 정기 수집';
  }
  if (category === 'STOCK') {
    return stockMarketSource === 'KRX' ? '평일 15분 간격 (09:00~15:30)' : '평일 15분 간격 (08:00~20:00)';
  }
  // 미국 관심 종목: TradingView 위젯 (우리는 수집하지 않음, TODO 025)
  if (category === 'STOCK_US') {
    return 'TradingView 제공 (지연 시세)';
  }
  return '실시간 갱신';
};
