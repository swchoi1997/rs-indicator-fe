/**
 * 기도원은 맨 위 탭으로 가므로 지표 메뉴에서 뺌 (TODO 113)
 */

import { describe, it, expect } from './harness.ts';
import {
  withoutTempleCategory,
  withoutTempleItem,
} from '../src/components/layout/sectionModel.ts';
import { DEFAULT_MENU_STRUCTURE, ORDERED_MENU_ITEMS } from '../src/constants/menu.ts';

describe('지표 메뉴에서 기도원 빼기', () => {
  it('메뉴에서 기도원만 빠지고, 그래서 빈 분류는 함께 빠짐', () => {
    const order = withoutTempleItem(ORDERED_MENU_ITEMS);
    expect(order.length).toBe(ORDERED_MENU_ITEMS.length - 1);
    expect(order.some((m) => m.itemCode === 'TEMPLE')).toBe(false);

    const cats = withoutTempleCategory(DEFAULT_MENU_STRUCTURE);
    expect(cats.length).toBe(DEFAULT_MENU_STRUCTURE.length);
    expect(cats.find((c) => c.category_code === 'FUN')?.items.some((i) => i.item_code === 'TEMPLE')).toBe(false);

    expect(withoutTempleCategory([{ category_code: 'FUN', items: [{ item_code: 'TEMPLE' }] }])).toEqual([]);
    // 원래 비어 있던 분류는 건드리지 않음
    expect(withoutTempleCategory([{ category_code: 'STOCK', items: [] }]).length).toBe(1);
  });
});
