// 이전/다음 버튼·모바일 메뉴 순서 (TODO 032): 사이드바와 같은 실제 메뉴(메뉴 트리 + 관심 종목)로 만든 평평한 목록 (순수 함수)
// 메뉴 트리를 못 받으면 고정 목록 ORDERED_MENU_ITEMS 를 씀
import type { FlatMenuItem, MenuCategory, TrackedStock } from '../types';
import { DEFAULT_DOMESTIC_STOCKS, DEFAULT_US_STOCKS, ORDERED_MENU_ITEMS, US_OTHER_ITEM } from './menu.ts';

const US_MARKETS = ['NASDAQ', 'NYSE', 'AMEX'];
const KNOWN_US_TICKERS = ['NVDA', 'GOOGL', 'ORCL', 'AAPL', 'MSFT', 'TSLA'];

/** 미국 관심 종목인지 (시장이 미국이거나, 시장 정보가 없을 때 알려진 미국 티커). 사이드바와 같은 규칙 */
export const isUsStock = (s: Pick<TrackedStock, 'market' | 'stock_code'>): boolean =>
  US_MARKETS.includes((s.market || '').toUpperCase()) || KNOWN_US_TICKERS.includes(s.stock_code.toUpperCase());

/** 관심 종목 메뉴 항목 (사이드바 '관심 종목' 그룹과 같은 모양) */
export interface StockMenuEntry {
  id?: number;
  item_code: string;
  item_name: string;
  target_symbol?: string;
}

/** 관심 종목을 국내·미국으로 나눔 (DB 목록이 비면 예시 종목, 미국 끝에 '다른 종목 보기') */
export function splitTrackedStocks(trackedStocks: TrackedStock[]): { domestic: StockMenuEntry[]; us: StockMenuEntry[] } {
  const toEntry = (s: TrackedStock): StockMenuEntry => ({
    id: s.id,
    item_code: s.stock_code,
    item_name: `${s.stock_name} (${s.stock_code})`,
    target_symbol: s.stock_code,
  });
  const listed = trackedStocks.filter((s) => s.stock_code !== 'TRACKED_STOCKS');
  const dbDomestic = listed.filter((s) => !isUsStock(s)).map(toEntry);
  const dbUs = listed.filter((s) => isUsStock(s)).map(toEntry);
  return {
    domestic: dbDomestic.length > 0 ? dbDomestic : DEFAULT_DOMESTIC_STOCKS,
    us: [
      ...(dbUs.length > 0 ? dbUs : DEFAULT_US_STOCKS),
      { item_code: US_OTHER_ITEM, item_name: '다른 종목 보기', target_symbol: US_OTHER_ITEM },
    ],
  };
}

/**
 * 사이드바 순서 그대로: 메뉴 트리 카테고리 순서(DB display_order)를 따르고, 관심 종목 카테고리 자리에 국내 → 미국 종목을 넣는다.
 * 트리에 관심 종목 카테고리가 없으면 맨 뒤. 사용자 지표는 항목이 있을 때만. 숨긴 항목은 메뉴 트리에 이미 없음. 트리가 비면 고정 목록.
 */
export function buildMenuOrder(categories: MenuCategory[], trackedStocks: TrackedStock[]): FlatMenuItem[] {
  if (categories.length === 0) return ORDERED_MENU_ITEMS;
  const { domestic, us } = splitTrackedStocks(trackedStocks);
  const stockItem = (categoryCode: string, label: string) => (s: StockMenuEntry): FlatMenuItem => ({
    categoryCode,
    itemCode: s.item_code,
    symbol: s.target_symbol || s.item_code,
    title: `${label} > ${s.item_name}`,
  });
  const stockItems = [...domestic.map(stockItem('STOCK', '관심 종목 (국내)')), ...us.map(stockItem('STOCK_US', '관심 종목 (미국)'))];
  const hasStockCategory = categories.some((cat) => cat.category_code === 'STOCK');
  const items: FlatMenuItem[] = categories
    .filter((cat) => cat.category_code !== 'CUSTOM' || (cat.items?.length ?? 0) > 0)
    .flatMap((cat) =>
      cat.category_code === 'STOCK'
        ? stockItems
        : (cat.items ?? []).map((it) => ({
            categoryCode: cat.category_code,
            itemCode: it.item_code,
            symbol: it.target_symbol || it.item_code,
            title: `${cat.category_name} > ${it.item_name}`,
          }))
    );
  return hasStockCategory ? items : [...items, ...stockItems];
}
