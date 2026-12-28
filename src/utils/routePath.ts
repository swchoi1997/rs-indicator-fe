// 화면 ↔ 주소 경로 변환 (TODO 045, 순수 함수). 라우터 라이브러리 없이 useNavigation 이 사용
// '/' 는 공개 화면인 주식 기도원 (TODO 133), 나머지 지표 화면은 로그인이 필요하다 (utils/siteRoute.ts)
// 예: 지표 홈 '/home', 전체 요약 '/summary', 국내 종목 '/stock/005930', 시장 지수 '/market/kospi',
//     미국 다른 종목 '/us/other/NASDAQ:AAPL', 사용자 지표 '/custom/<코드>'
// 예전 '?category=…&item=…&symbol=…' 주소는 parseLegacyQuery 로 읽어 새 경로로 바꿔 줌
import {
  CUSTOM_ITEM_PREFIX,
  INVESTOR_CUM_ITEM_CODE,
  ORDERED_MENU_ITEMS,
  customCodeFromItem,
  isCustomMenuItem,
  normalizeItemCode,
} from '../constants/menu.ts';

export interface RouteNav {
  category: string;
  item: string;
  symbol: string;
}

export const HOME_NAV: RouteNav = { category: 'HOME', item: 'HOME', symbol: 'HOME' };
export const TEMPLE_NAV: RouteNav = { category: 'FUN', item: 'TEMPLE', symbol: 'TEMPLE' };
const HOME_SLUG = 'home';
const SUMMARY_SLUG = 'summary';
// 일반 규칙으로 되돌릴 수 없는 항목 코드를 그대로 담는 표시
const RAW_MARKER = '_';
const CUSTOM_SLUG_PREFIX = 'custom-';

const CATEGORY_SLUGS: Record<string, string> = {
  INVESTOR: 'investor',
  MACRO: 'macro',
  MARKET: 'market',
  STOCK: 'stock',
  STOCK_US: 'us',
  CUSTOM: 'custom',
  FUN: 'fun',
};
const SLUG_TO_CATEGORY: Record<string, string> = Object.fromEntries(
  Object.entries(CATEGORY_SLUGS).map(([code, slug]) => [slug, code]),
);

// 읽기 쉬운 별칭 (카테고리별)
const ITEM_ALIASES: Record<string, Record<string, string>> = {
  INVESTOR: { [INVESTOR_CUM_ITEM_CODE]: 'cumulative', INVESTOR_DAILY_NET: 'daily-net', INVESTOR_NET: 'net' },
  MARKET: { 'S&P500': 'sp500' },
  STOCK_US: { US_OTHER: 'other' },
};

// 경로 조각 인코딩: ':' ',' 는 읽기 쉽게 그대로 둠 (경로에서 허용되는 문자)
const encodeSegment = (value: string): string =>
  encodeURIComponent(value).replace(/%3A/gi, ':').replace(/%2C/gi, ',');

const decodeSegment = (value: string): string | null => {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
};

/** 항목 코드 → 경로 조각 (되돌릴 수 없으면 null) */
function itemToSlug(category: string, item: string): string | null {
  if (isCustomMenuItem(item)) {
    const code = encodeSegment(customCodeFromItem(item));
    return category === 'CUSTOM' ? code : `${CUSTOM_SLUG_PREFIX}${code}`;
  }
  const alias = ITEM_ALIASES[category]?.[item];
  if (alias) return alias;
  // 대문자·숫자·밑줄·점만: 소문자 + '_'→'-' 로 쓰고 되돌릴 때 대문자 + '-'→'_'
  if (/^[A-Z0-9_.]+$/.test(item)) return item.toLowerCase().replace(/_/g, '-');
  return null;
}

/** 경로 조각 → 항목 코드 */
function slugToItem(category: string, slug: string): string | null {
  if (category === 'CUSTOM') {
    const code = decodeSegment(slug);
    return code ? `${CUSTOM_ITEM_PREFIX}${code}` : null;
  }
  if (slug.startsWith(CUSTOM_SLUG_PREFIX)) {
    const code = decodeSegment(slug.slice(CUSTOM_SLUG_PREFIX.length));
    return code ? `${CUSTOM_ITEM_PREFIX}${code}` : null;
  }
  const lower = slug.toLowerCase();
  const aliases = ITEM_ALIASES[category] ?? {};
  const aliased = Object.keys(aliases).find((code) => aliases[code] === lower);
  if (aliased) return aliased;
  if (!/^[a-z0-9\-.]+$/.test(lower)) return null;
  return lower.toUpperCase().replace(/-/g, '_');
}

/** 항목의 기본 symbol (주소에서 생략하는 값): 고정 메뉴 목록 → 사용자 지표는 지표 코드 → 항목 코드 */
export function defaultSymbol(category: string, item: string): string {
  const menu = ORDERED_MENU_ITEMS.find((m) => m.categoryCode === category && m.itemCode === item);
  if (menu?.symbol) return menu.symbol;
  if (isCustomMenuItem(item)) return customCodeFromItem(item);
  return item;
}

/** 화면 → 주소 경로 */
export function buildRoutePath({ category, item, symbol }: RouteNav): string {
  if (category === 'HOME') return `/${item === 'SUMMARY' ? SUMMARY_SLUG : HOME_SLUG}`;
  const catSlug = CATEGORY_SLUGS[category];
  const parts: string[] = [];
  if (catSlug) {
    parts.push(catSlug);
  } else {
    // 모르는 카테고리(관리자가 새로 만든 경우 등): 코드를 그대로 담음
    parts.push(RAW_MARKER, encodeSegment(category));
  }
  const slug = itemToSlug(category, item);
  if (slug !== null && slugToItem(category, slug) === item) {
    parts.push(slug);
  } else {
    parts.push(RAW_MARKER, encodeSegment(item));
  }
  const isDefaultSymbol = !symbol || symbol === item || symbol === defaultSymbol(category, item);
  if (!isDefaultSymbol) parts.push(encodeSegment(symbol));
  return `/${parts.join('/')}`;
}

/** 주소 경로 → 화면 (알 수 없는 경로면 null) */
export function parseRoutePath(pathname: string): RouteNav | null {
  const parts = pathname.split('/').filter((p) => p.length > 0);
  if (parts.length === 0) return TEMPLE_NAV;
  if (parts.length === 1 && parts[0].toLowerCase() === HOME_SLUG) return HOME_NAV;
  if (parts.length === 1 && parts[0].toLowerCase() === SUMMARY_SLUG) {
    return { category: 'HOME', item: 'SUMMARY', symbol: 'SUMMARY' };
  }

  let rest = parts;
  let category: string | null;
  if (rest[0] === RAW_MARKER) {
    category = rest.length > 1 ? decodeSegment(rest[1]) : null;
    rest = rest.slice(2);
  } else {
    category = SLUG_TO_CATEGORY[rest[0].toLowerCase()] ?? null;
    rest = rest.slice(1);
  }
  if (!category || rest.length === 0) return null;

  let item: string | null;
  if (rest[0] === RAW_MARKER) {
    item = rest.length > 1 ? decodeSegment(rest[1]) : null;
    rest = rest.slice(2);
  } else {
    item = slugToItem(category, rest[0]);
    rest = rest.slice(1);
  }
  if (!item || rest.length > 1) return null;

  const symbol = rest.length === 1 ? decodeSegment(rest[0]) : defaultSymbol(category, item);
  if (!symbol) return null;
  return { category, item, symbol };
}

/** 예전 '?category=…&item=…&symbol=…' 주소 (category 가 없으면 null) */
export function parseLegacyQuery(search: string): RouteNav | null {
  const params = new URLSearchParams(search);
  const category = params.get('category');
  if (!category) return null;
  const rawItem = params.get('item');
  const item = normalizeItemCode(rawItem || (category === 'HOME' ? 'HOME' : INVESTOR_CUM_ITEM_CODE));
  const symbol = item === rawItem ? params.get('symbol') || item : item;
  return { category, item, symbol };
}

/** 지금 주소(경로 + 쿼리) → 화면. 예전 쿼리 주소를 먼저 봄. 알 수 없으면 null */
export function parseLocation(pathname: string, search: string): RouteNav | null {
  return parseLegacyQuery(search) ?? parseRoutePath(pathname);
}
