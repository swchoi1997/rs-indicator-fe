/**
 * 이전/다음 버튼·모바일 메뉴 순서 (TODO 032): 실제 메뉴 트리 + 관심 종목 → 평평한 목록 (사이드바와 같은 순서)
 */
import { describe, it, expect } from './harness.ts';
import { buildMenuOrder, isUsStock, splitTrackedStocks } from '../src/constants/menuOrder.ts';
import { ORDERED_MENU_ITEMS } from '../src/constants/menu.ts';
import type { MenuCategory, TrackedStock } from '../src/types/index.ts';

const item = (category_code: string, item_code: string, item_name: string, target_symbol?: string) => ({
  id: 0, category_code, item_code, item_name, target_type: 'X', target_symbol, route_path: '/', display_order: 0, is_active: true,
});
const cat = (category_code: string, category_name: string, items: ReturnType<typeof item>[]): MenuCategory => ({
  id: 0, category_code, category_name, icon: '', display_order: 0, is_active: true, items,
});
const stock = (stock_code: string, stock_name: string, market: string): TrackedStock => ({ id: 1, stock_code, stock_name, market, is_active: true });

const TREE: MenuCategory[] = [
  cat('MACRO', '거시 경제', [item('MACRO', 'US10Y', '미국채 10년물 금리', 'US10Y'), item('MACRO', 'INFLATION', '물가 지표', 'INFLATION')]),
  cat('MARKET', '시장 지수', [item('MARKET', 'NASDAQ', '나스닥', '^IXIC'), item('MARKET', 'SOX', '필라델피아 반도체', 'SOX'), item('MARKET', 'VIX', 'VIX 변동성 지수', 'VIX')]),
  cat('STOCK', '관심 종목 리스트', [item('STOCK', 'TRACKED_STOCKS', '관심 종목', 'ALL')]),
  cat('CUSTOM', '사용자 지표', [item('CUSTOM', 'CUSTOM_KRW_NASDAQ', '원화 환산 나스닥', 'KRW_NASDAQ')]),
];
const STOCKS = [stock('005930', '삼성전자', 'KOSPI'), stock('NVDA', '엔비디아', 'NASDAQ'), stock('ORCL', '오라클', 'NYSE')];

describe('메뉴 순서 (실제 메뉴)', () => {
  it('사이드바 순서: DB 카테고리 순서, 관심 종목 자리에 국내 → 미국 → 다른 종목 보기', () => {
    const order = buildMenuOrder(TREE, STOCKS);
    expect(order.map((m) => `${m.categoryCode}/${m.itemCode}`)).toEqual([
      'MACRO/US10Y', 'MACRO/INFLATION',
      'MARKET/NASDAQ', 'MARKET/SOX', 'MARKET/VIX',
      'STOCK/005930',
      'STOCK_US/NVDA', 'STOCK_US/ORCL', 'STOCK_US/US_OTHER',
      'CUSTOM/CUSTOM_KRW_NASDAQ',
    ]);
  });
  it('관심 종목 → 사용자 지표 → 재미 (DB 순서 4·5·6), 관심 종목 카테고리가 없으면 맨 뒤', () => {
    const withFun = [...TREE, cat('FUN', '재미', [item('FUN', 'WHAT_IF', '그때 샀더라면', 'WHAT_IF'), item('FUN', 'VOTE', '오늘의 투표', 'VOTE')])];
    const codes = buildMenuOrder(withFun, STOCKS).map((m) => m.categoryCode);
    expect(codes.slice(-7)).toEqual(['STOCK', 'STOCK_US', 'STOCK_US', 'STOCK_US', 'CUSTOM', 'FUN', 'FUN']);
    const noStockCat = buildMenuOrder(withFun.filter((c) => c.category_code !== 'STOCK'), STOCKS).map((m) => m.categoryCode);
    expect(noStockCat.slice(-5)).toEqual(['FUN', 'STOCK', 'STOCK_US', 'STOCK_US', 'STOCK_US']);
  });
  it('고정 목록에 없던 항목(SOX·물가·VIX·사용자 지표)도 들어감, 심볼은 target_symbol', () => {
    const order = buildMenuOrder(TREE, STOCKS);
    const nasdaq = order.find((m) => m.itemCode === 'NASDAQ');
    expect(nasdaq?.symbol).toBe('^IXIC');
    expect(order.find((m) => m.itemCode === 'VIX')?.title).toBe('시장 지수 > VIX 변동성 지수');
    expect(order.find((m) => m.itemCode === 'CUSTOM_KRW_NASDAQ')?.categoryCode).toBe('CUSTOM');
  });
  it('관심 종목 제목은 기존 모양 (관심 종목 (국내) > 삼성전자 (005930))', () => {
    const order = buildMenuOrder(TREE, STOCKS);
    expect(order.find((m) => m.itemCode === '005930')?.title).toBe('관심 종목 (국내) > 삼성전자 (005930)');
    expect(order.filter((m) => m.categoryCode === 'STOCK_US').pop()?.title).toBe('관심 종목 (미국) > 다른 종목 보기');
  });
  it('항목 없는 사용자 지표 카테고리는 빠짐 (숨긴 항목은 트리에 이미 없음)', () => {
    const order = buildMenuOrder([...TREE.slice(0, 3), cat('CUSTOM', '사용자 지표', [])], STOCKS);
    expect(order.some((m) => m.categoryCode === 'CUSTOM')).toBe(false);
  });
  it('메뉴 트리를 못 받으면 고정 목록', () => {
    expect(buildMenuOrder([], STOCKS)).toBe(ORDERED_MENU_ITEMS);
  });
});

describe('관심 종목 나누기', () => {
  it('시장으로 미국 판별, 시장이 없으면 알려진 티커', () => {
    expect(isUsStock({ market: 'nyse', stock_code: 'ORCL' })).toBe(true);
    expect(isUsStock({ market: '', stock_code: 'aapl' })).toBe(true);
    expect(isUsStock({ market: 'KOSPI', stock_code: '005930' })).toBe(false);
  });
  it('DB 목록이 비면 예시 종목, 미국 끝에 다른 종목 보기', () => {
    const { domestic, us } = splitTrackedStocks([]);
    expect(domestic.map((s) => s.item_code)).toEqual(['005930', '000660', '035420']);
    expect(us.map((s) => s.item_code)).toEqual(['NVDA', 'GOOGL', 'ORCL', 'US_OTHER']);
  });
});
