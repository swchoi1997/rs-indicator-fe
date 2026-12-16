/**
 * 맨 위 두 탭 "지표 추적자 | 주식 기도원" (TODO 113): 화면이 속한 탭, 돌아갈 화면, 메뉴에서 기도원 빼기
 */

import { describe, it, expect } from './harness.ts';
import {
  indicatorTabTarget,
  parseSavedScreen,
  sectionOf,
  withoutTempleCategory,
  withoutTempleItem,
} from '../src/components/layout/sectionModel.ts';
import { HOME_NAV } from '../src/utils/routePath.ts';
import { DEFAULT_MENU_STRUCTURE, ORDERED_MENU_ITEMS } from '../src/constants/menu.ts';

const KOSPI = { category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' };

describe('맨 위 두 탭', () => {
  it('기도원만 주식 기도원 탭, 홈·다른 재미 화면은 지표 추적자 탭', () => {
    expect(sectionOf('FUN', 'TEMPLE')).toBe('TEMPLE');
    expect(sectionOf('FUN', 'VOTE')).toBe('INDICATOR');
    expect(sectionOf('HOME', 'HOME')).toBe('INDICATOR');
  });

  it('지표 추적자 탭: 기도원에서는 보던 화면, 없으면 홈, 이미 지표 쪽이면 홈', () => {
    expect(indicatorTabTarget('TEMPLE', KOSPI)).toEqual(KOSPI);
    expect(indicatorTabTarget('TEMPLE', null)).toEqual(HOME_NAV);
    expect(indicatorTabTarget('INDICATOR', KOSPI)).toEqual(HOME_NAV);
  });

  it('저장값: 깨졌거나 기도원이면 쓰지 않음', () => {
    expect(parseSavedScreen(JSON.stringify(KOSPI))).toEqual(KOSPI);
    for (const bad of [null, '', '{', 'null', '3', '{"category":"MARKET"}', '{"category":"FUN","item":"TEMPLE","symbol":"TEMPLE"}']) {
      expect(parseSavedScreen(bad)).toBe(null);
    }
  });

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
