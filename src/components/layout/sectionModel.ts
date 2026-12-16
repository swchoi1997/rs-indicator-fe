// 맨 위 두 탭 "지표 추적자 | 주식 기도원" (TODO 113): 화면이 속한 탭, 돌아갈 화면, 메뉴에서 기도원 빼기 (순수 함수, 테스트 대상)
import { HOME_NAV, type RouteNav } from '../../utils/routePath.ts';

export type Section = 'INDICATOR' | 'TEMPLE';

export const TEMPLE_NAV: RouteNav = { category: 'FUN', item: 'TEMPLE', symbol: 'TEMPLE' };

const isTemple = (category: string, item: string) => category === TEMPLE_NAV.category && item === TEMPLE_NAV.item;

/** 기도원 화면만 '주식 기도원' 탭, 나머지(홈·재미 포함)는 모두 '지표 추적자' 탭 */
export const sectionOf = (category: string, item: string): Section => (isTemple(category, item) ? 'TEMPLE' : 'INDICATOR');

/** 저장해 둔 마지막 지표 화면 읽기. 없거나 깨졌거나 기도원이면 null */
export function parseSavedScreen(raw: string | null): RouteNav | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const { category, item, symbol } = v as Record<string, unknown>;
    if (typeof category !== 'string' || typeof item !== 'string' || typeof symbol !== 'string') return null;
    if (!category || !item || isTemple(category, item)) return null;
    return { category, item, symbol };
  } catch {
    return null;
  }
}

/** '지표 추적자' 탭을 눌렀을 때 갈 화면: 기도원에서는 마지막 지표 화면(없으면 홈), 이미 지표 쪽이면 홈 */
export const indicatorTabTarget = (section: Section, saved: RouteNav | null): RouteNav =>
  section === 'TEMPLE' ? (saved ?? HOME_NAV) : HOME_NAV;

/** 사이드바 메뉴에서 기도원 빼기 (위 탭과 겹침). 그래서 빈 분류가 되면 분류도 뺌 */
export function withoutTempleCategory<C extends { category_code: string; items?: { item_code: string }[] }>(categories: C[]): C[] {
  return categories.flatMap((cat) => {
    const items = cat.items?.filter((it) => !isTemple(cat.category_code, it.item_code));
    if (!items || items.length === cat.items?.length) return [cat];
    return items.length > 0 ? [{ ...cat, items }] : [];
  });
}

/** 이전/다음 순서에서 기도원 빼기 */
export const withoutTempleItem = <T extends { categoryCode: string; itemCode: string }>(items: T[]): T[] =>
  items.filter((it) => !isTemple(it.categoryCode, it.itemCode));
