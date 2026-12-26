// 주체별 누적 수급의 시장 고르기 (TODO 128, 순수 함수, 테스트 대상)
import type { MarketCode } from '../common/MarketToggle';

export type CumMarket = 'ALL' | MarketCode;

export const CUM_MARKETS: readonly (readonly [CumMarket, string])[] = [
  ['ALL', '합계'],
  ['KOSPI', '코스피'],
  ['KOSDAQ', '코스닥'],
];

/** 주소의 symbol → 시장. 이 메뉴의 기본 symbol 은 주체 목록이라 나머지는 모두 코스피 */
export const cumMarketFromSymbol = (symbol: string): CumMarket => (symbol === 'ALL' || symbol === 'KOSDAQ' ? symbol : 'KOSPI');

/** ALL 로 요청하면 서버가 합계·코스피·코스닥 줄을 섞어 주므로 고른 시장의 줄만 남김 */
export const rowsOfMarket = <T extends { market_type: string }>(rows: T[], market: CumMarket): T[] => rows.filter((r) => r.market_type === market);
