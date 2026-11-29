// 관심 종목 추가 (015): 종목 확인 결과로 추가 가능 여부·경고를 정하고, 어디서 모으는지 알려 준다
// 이름으로 찾기 (016): 언제 찾을지 · 엔터로 고를 후보 · 안내 문구
// 백엔드 규칙과 같게: 코드 형식은 app/domains/admin/ops_router._STOCK_PREVIEW_CODE, 모으는 곳은 app/batch/jobs/stock*.py
import type { StockPreviewResult, StockPreviewSource, StockSearchItem } from '../../../api/types';

const DOMESTIC_CODE = /^(?=.*\d)[A-Z0-9]{6}$/;
const US_TICKER = /^[A-Z][A-Z.-]{0,9}$/;
export const DOMESTIC_MARKETS = ['KOSPI', 'KOSDAQ', 'KONEX'];
export const US_MARKETS = ['NASDAQ', 'NYSE', 'AMEX'];

export const normalizeStockCode = (raw: string): string => raw.trim().toUpperCase();
export const isDomesticCode = (code: string): boolean => DOMESTIC_CODE.test(code);
export const isStockCodeFormat = (code: string): boolean => DOMESTIC_CODE.test(code) || US_TICKER.test(code);

export interface StockAddDecision {
  canAdd: boolean;
  /** 추가를 막는 이유 (막지 않으면 null) */
  blocker: string | null;
  warnings: string[];
  /** 종목 목록을 못 불러와 이름·시장을 직접 넣어야 함 */
  manual: boolean;
}

const blocked = (blocker: string, manual = false): StockAddDecision => ({ canAdd: false, blocker, warnings: [], manual });

export function decideStockAdd(input: { code: string; result: StockPreviewResult | null; name: string; market: string }): StockAddDecision {
  const code = normalizeStockCode(input.code);
  if (!isStockCodeFormat(code)) return blocked('국내 종목은 6자리 코드(예: 005930), 미국 종목은 영문 티커(예: AAPL)로 입력하세요.');
  const { result } = input;
  if (!result || result.code !== code) return blocked("'확인'을 눌러 종목을 먼저 확인하세요.");
  const manual = !result.found && result.listing_error !== null;
  if (!result.found && !manual) return blocked('종목 목록에 없는 코드입니다. 코드를 다시 확인하세요.');
  if (!input.name.trim()) return blocked('종목명을 입력하세요.', manual);
  const domestic = isDomesticCode(code);
  if (domestic && !DOMESTIC_MARKETS.includes(input.market)) return blocked('국내 종목은 KOSPI·KOSDAQ·KONEX 중에서 고르세요.', manual);
  if (!domestic && !US_MARKETS.includes(input.market)) return blocked('미국 종목은 NASDAQ·NYSE·AMEX 중에서 고르세요.', manual);

  const warnings: string[] = [];
  if (manual) warnings.push('종목 목록을 불러오지 못해 이름과 시장을 확인하지 못했습니다. 직접 입력하면 추가할 수 있습니다.');
  // 미국 종목은 TradingView 로 보여 주고 수집하지 않으므로 시세 확인 결과로 경고하지 않음 (TODO 025)
  if (domestic && result.sources.some((s) => s.error !== null || s.count === 0)) warnings.push('시세를 받지 못한 곳이 있습니다. 추가는 되고, 정기 수집 때 다시 받습니다.');
  return { canAdd: true, blocker: null, warnings, manual };
}

const ymd = (d: string) => (d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d);

/** 확인 결과의 출처 한 줄 */
export function sourceLine(s: StockPreviewSource): { tone: 'ok' | 'warn'; text: string } {
  if (s.error !== null) return { tone: 'warn', text: '지금은 받지 못했습니다' };
  const last = s.points[s.points.length - 1];
  if (s.count === 0 || !last) return { tone: 'warn', text: '최근 값이 없습니다' };
  return { tone: 'ok', text: `최근 ${last.value.toLocaleString('ko-KR')} · ${ymd(last.date)}` };
}

export interface CollectSource {
  jobId: string;
  label: string;
  what: string;
}

export const isUsMarket = (market: string): boolean => US_MARKETS.includes(market);

/** 추가하면 정기 수집으로 모으는 곳 (시장으로 국내·미국 구분, 수집 배치가 tracked_stocks.market 으로 나눔)
 *  미국 종목은 대시보드에서 TradingView 차트로 보여 주고 모으지 않음 (TODO 025) */
export function collectSources(market: string): CollectSource[] {
  if (isUsMarket(market)) return [];
  return [
    { jobId: 'sync_tracked_stock_candles', label: '토스 통합 (NXT+KRX)', what: '시세' },
    { jobId: 'sync_tracked_stock_candles_krw', label: 'KRX 정규장 (FDR)', what: '시세' },
    { jobId: 'sync_stock_daily_trends', label: '토스 종목별 데이터', what: '투자자·프로그램·공매도·신용·대차' },
  ];
}

// ---------------- 이름으로 찾기 (016) ----------------
const SEARCH_MAX_LENGTH = 50; // 백엔드 q 최대 길이와 같음

/** 입력이 있으면 찾음. 방금 고른(확인한) 코드 그대로면 목록을 다시 띄우지 않음 */
export function shouldSearchStocks(query: string, checkedCode: string | null): boolean {
  const q = query.trim();
  if (!q || q.length > SEARCH_MAX_LENGTH) return false;
  return checkedCode === null || normalizeStockCode(q) !== checkedCode;
}

/** 엔터로 고를 첫 후보 (이미 추가한 종목은 건너뜀) */
export function firstPickable(items: StockSearchItem[]): StockSearchItem | null {
  return items.find((i) => !i.tracked) ?? null;
}

export interface StockSearchState {
  state: 'loading' | 'done' | 'error';
  items: StockSearchItem[];
  listingCount: number;
}

/** 후보가 없을 때 안내 (찾는 중·후보 있음이면 null) */
export function searchNote(s: StockSearchState): string | null {
  if (s.state === 'error') return '종목을 찾지 못했습니다. 코드로 입력해 보세요.';
  if (s.state !== 'done' || s.items.length > 0) return null;
  if (s.listingCount === 0) return '종목 목록을 아직 받지 않았습니다 (매일 아침 갱신). 코드로 입력하고 확인을 누르세요.';
  return '찾는 종목이 없습니다. 코드로 입력해 보세요.';
}
