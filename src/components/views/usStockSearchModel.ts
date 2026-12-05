// 미국 증시 '다른 종목 보기' (TODO 027): 찾기 입력 · 후보 이동 · 고른 결과 처리 (순수 함수)
// 고른 종목은 저장하지 않음 (새로고침·다른 화면 다녀오면 기본 종목으로)
import type { UsStockSearchItem } from '../../api/types';

export const SEARCH_MAX_LENGTH = 50;

/** 입력값 → 찾을 말 (앞뒤 공백 제거, 50자까지). 비면 '' (찾지 않음) */
export function searchQuery(raw: string): string {
  return raw.trim().slice(0, SEARCH_MAX_LENGTH);
}

/** ↑↓ 로 후보 이동 (끝에서 처음으로 돌아감). 후보가 없으면 -1 */
export function moveActive(current: number, length: number, delta: 1 | -1): number {
  if (length <= 0) return -1;
  if (current < 0) return delta === 1 ? 0 : length - 1;
  return (current + delta + length) % length;
}

export interface PickedStock {
  code: string;
  name: string;
  market: string;
}

/** 고른 후보: 기본 종목(관심 종목)이면 그 종목으로 이동, 아니면 잠깐 보는 종목 */
export type PickResult = { kind: 'default'; code: string } | { kind: 'temp'; stock: PickedStock };

export function pickResult(item: UsStockSearchItem, defaultCodes: string[]): PickResult {
  const code = item.stock_code.toUpperCase();
  const match = defaultCodes.find((c) => c.toUpperCase() === code);
  if (match) return { kind: 'default', code: match };
  return { kind: 'temp', stock: { code, name: item.stock_name, market: item.market } };
}

export type SearchState = 'idle' | 'loading' | 'done' | 'error';

/** 후보 목록 아래 안내 (보일 말이 없으면 null) */
export function searchNote(state: SearchState, count: number): string | null {
  if (state === 'loading' && count === 0) return '찾는 중...';
  if (state === 'error') return '종목을 찾지 못했습니다. 잠시 후 다시 시도하세요.';
  if (state === 'done' && count === 0) return '찾는 종목이 없습니다. 티커나 영문 이름으로 찾아 보세요.';
  return null;
}

// '다른 종목 보기' 메뉴 주소의 symbol (TODO 029): 'NASDAQ:AAPL' 처럼 시장:티커
export const US_MARKETS = ['NASDAQ', 'NYSE', 'AMEX'] as const;
export type UsMarket = (typeof US_MARKETS)[number];
// 미국 티커 규칙 (백엔드 stock_listing.US_TICKER 와 같음)
const US_TICKER = /^[A-Z][A-Z.-]{0,9}$/;

/** 주소의 symbol → 시장·티커. 미국 시장이 아니거나 모양이 틀리면 null (찾기 화면을 보여 줌) */
export function parseUsSymbol(symbol: string | null | undefined): { market: UsMarket; code: string } | null {
  if (!symbol) return null;
  const parts = symbol.trim().toUpperCase().split(':');
  if (parts.length !== 2) return null;
  const market = US_MARKETS.find((m) => m === parts[0]);
  const code = parts[1];
  if (!market || !US_TICKER.test(code)) return null;
  return { market, code };
}

/** 시장·티커 → 주소의 symbol ('NASDAQ:AAPL') */
export function toUsSymbol(market: string, code: string): string {
  return `${market.trim().toUpperCase()}:${code.trim().toUpperCase()}`;
}
