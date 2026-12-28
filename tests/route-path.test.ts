/**
 * 경로 방식 주소 (TODO 045): 화면 ↔ 경로 왕복, 예전 쿼리 주소, 알 수 없는 경로
 */
import { describe, it, expect } from './harness.ts';
import { ORDERED_MENU_ITEMS } from '../src/constants/menu.ts';
import { buildRoutePath, parseLegacyQuery, parseLocation, parseRoutePath } from '../src/utils/routePath.ts';

const roundTrip = (category: string, item: string, symbol: string) => {
  const path = buildRoutePath({ category, item, symbol });
  return { path, back: parseRoutePath(path) };
};

describe('경로 주소 만들기 (TODO 045)', () => {
  it('홈·전체 요약', () => {
    expect(buildRoutePath({ category: 'HOME', item: 'HOME', symbol: 'HOME' })).toBe('/home');
    expect(buildRoutePath({ category: 'HOME', item: 'SUMMARY', symbol: 'SUMMARY' })).toBe('/summary');
  });
  it('읽기 쉬운 경로 (symbol 이 기본값이면 생략)', () => {
    expect(buildRoutePath({ category: 'STOCK', item: '005930', symbol: '005930' })).toBe('/stock/005930');
    expect(buildRoutePath({ category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' })).toBe('/market/kospi');
    expect(buildRoutePath({ category: 'MARKET', item: 'NASDAQ', symbol: '^IXIC' })).toBe('/market/nasdaq');
    expect(buildRoutePath({ category: 'MARKET', item: 'S&P500', symbol: '^GSPC' })).toBe('/market/sp500');
    expect(buildRoutePath({ category: 'MACRO', item: 'KR_BOND_3Y', symbol: 'KR_BOND_3Y' })).toBe('/macro/kr-bond-3y');
    expect(buildRoutePath({ category: 'MACRO', item: 'POLICY_RATES', symbol: 'ALL' })).toBe('/macro/policy-rates');
    expect(buildRoutePath({ category: 'INVESTOR', item: 'INVESTOR_CUM', symbol: 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION' })).toBe('/investor/cumulative');
    expect(buildRoutePath({ category: 'INVESTOR', item: 'INVESTOR_NET', symbol: 'ALL' })).toBe('/investor/net');
    expect(buildRoutePath({ category: 'STOCK_US', item: 'NVDA', symbol: 'NVDA' })).toBe('/us/nvda');
  });
  it('symbol 이 기본값과 다를 때만 끝에 붙임', () => {
    expect(buildRoutePath({ category: 'STOCK_US', item: 'US_OTHER', symbol: 'US_OTHER' })).toBe('/us/other');
    expect(buildRoutePath({ category: 'STOCK_US', item: 'US_OTHER', symbol: 'NASDAQ:AAPL' })).toBe('/us/other/NASDAQ:AAPL');
  });
  it('사용자 지표: 코드 대소문자 유지', () => {
    expect(buildRoutePath({ category: 'CUSTOM', item: 'CUSTOM_myIdx', symbol: 'myIdx' })).toBe('/custom/myIdx');
    expect(buildRoutePath({ category: 'MACRO', item: 'CUSTOM_myIdx', symbol: 'myIdx' })).toBe('/macro/custom-myIdx');
  });
  it('일반 규칙으로 못 되돌리는 코드는 그대로 담음', () => {
    expect(buildRoutePath({ category: 'MACRO', item: 'cpi-yoy', symbol: 'cpi-yoy' })).toBe('/macro/_/cpi-yoy');
    expect(buildRoutePath({ category: 'NEWCAT', item: 'X1', symbol: 'X1' })).toBe('/_/NEWCAT/x1');
  });
});

describe('경로 → 화면 → 경로 왕복 (TODO 045)', () => {
  it('고정 메뉴의 모든 항목', () => {
    for (const m of ORDERED_MENU_ITEMS) {
      const { back } = roundTrip(m.categoryCode, m.itemCode, m.symbol);
      expect(back).toEqual({ category: m.categoryCode, item: m.itemCode, symbol: m.symbol });
    }
  });
  it('관리자 추가 항목·사용자 지표·미국 다른 종목·특수 코드', () => {
    const cases: [string, string, string][] = [
      ['MARKET', 'SOX', 'SOX'],
      ['MACRO', 'INFLATION', 'INFLATION'],
      ['STOCK', '373220', '373220'],
      ['STOCK_US', 'BRK.B', 'BRK.B'],
      ['STOCK_US', 'US_OTHER', 'NYSE:ORCL'],
      ['CUSTOM', 'CUSTOM_myIdx', 'myIdx'],
      ['MARKET', 'CUSTOM_a b', 'a b'],
      ['MACRO', 'cpi-yoy', 'cpi-yoy'],
      ['MARKET', 'NEW_IDX', '^XYZ'],
      ['NEWCAT', 'X1', 'X1'],
    ];
    for (const [category, item, symbol] of cases) {
      expect(roundTrip(category, item, symbol).back).toEqual({ category, item, symbol });
    }
  });
});

describe('주소 읽기 (TODO 045)', () => {
  it("'/' 는 주식 기도원, 지표 홈은 '/home' (TODO 133)", () => {
    expect(parseRoutePath('/')).toEqual({ category: 'FUN', item: 'TEMPLE', symbol: 'TEMPLE' });
    expect(parseRoutePath('/home')).toEqual({ category: 'HOME', item: 'HOME', symbol: 'HOME' });
    expect(parseRoutePath('/Home/')).toEqual({ category: 'HOME', item: 'HOME', symbol: 'HOME' });
  });
  it('알 수 없는 경로는 null (기도원으로)', () => {
    expect(parseRoutePath('/nope')).toBe(null);
    expect(parseRoutePath('/stock')).toBe(null);
    expect(parseRoutePath('/stock/005930/a/b')).toBe(null);
    expect(parseRoutePath('/stock/%E0%A4%A')).toBe(null);
  });
  it('끝 슬래시·대문자 카테고리도 읽음', () => {
    expect(parseRoutePath('/Market/KOSPI/')).toEqual({ category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' });
  });
  it('예전 쿼리 주소', () => {
    expect(parseLegacyQuery('?category=STOCK&item=005930&symbol=005930')).toEqual({ category: 'STOCK', item: '005930', symbol: '005930' });
    expect(parseLegacyQuery('?category=HOME&item=SUMMARY&symbol=SUMMARY')).toEqual({ category: 'HOME', item: 'SUMMARY', symbol: 'SUMMARY' });
    expect(parseLegacyQuery('?category=INVESTOR&item=FOREIGNER_2Y_CUM&symbol=X')).toEqual({ category: 'INVESTOR', item: 'INVESTOR_CUM', symbol: 'INVESTOR_CUM' });
    expect(parseLegacyQuery('?category=INVESTOR')).toEqual({ category: 'INVESTOR', item: 'INVESTOR_CUM', symbol: 'INVESTOR_CUM' });
    expect(parseLegacyQuery('')).toBe(null);
  });
  it('예전 쿼리가 있으면 경로보다 먼저', () => {
    expect(parseLocation('/', '?category=MARKET&item=KOSPI&symbol=KOSPI')).toEqual({ category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' });
    expect(parseLocation('/market/kosdaq', '')).toEqual({ category: 'MARKET', item: 'KOSDAQ', symbol: 'KOSDAQ' });
  });
});

describe('routePath: 재미 (TODO 053)', () => {
  it("'/fun/what-if' ↔ FUN / WHAT_IF", () => {
    expect(buildRoutePath({ category: 'FUN', item: 'WHAT_IF', symbol: 'WHAT_IF' })).toBe('/fun/what-if');
    expect(parseRoutePath('/fun/what-if')).toEqual({ category: 'FUN', item: 'WHAT_IF', symbol: 'WHAT_IF' });
    expect(buildRoutePath({ category: 'FUN', item: 'VOTE', symbol: 'VOTE' })).toBe('/fun/vote');
    expect(parseRoutePath('/fun/vote')).toEqual({ category: 'FUN', item: 'VOTE', symbol: 'VOTE' });
  });
});
