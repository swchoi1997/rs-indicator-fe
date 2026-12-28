// 지표 메뉴에서 기도원 빼기 (TODO 113): 기도원은 맨 위 탭으로 감 (순수 함수, 테스트 대상)
import { isTempleNav } from '../../utils/siteRoute.ts';

/** 사이드바 메뉴에서 기도원 빼기 (위 탭과 겹침). 그래서 빈 분류가 되면 분류도 뺌 */
export function withoutTempleCategory<C extends { category_code: string; items?: { item_code: string }[] }>(categories: C[]): C[] {
  return categories.flatMap((cat) => {
    const items = cat.items?.filter((it) => !isTempleNav({ category: cat.category_code, item: it.item_code }));
    if (!items || items.length === cat.items?.length) return [cat];
    return items.length > 0 ? [{ ...cat, items }] : [];
  });
}

/** 이전/다음 순서에서 기도원 빼기 */
export const withoutTempleItem = <T extends { categoryCode: string; itemCode: string }>(items: T[]): T[] =>
  items.filter((it) => !isTempleNav({ category: it.categoryCode, item: it.itemCode }));
