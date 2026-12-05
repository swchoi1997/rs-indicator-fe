import { useEffect, useState } from 'react';
import { getMenuTree, getTrackedStocks } from '../api';
import { ORDERED_MENU_ITEMS } from '../constants/menu';
import { buildMenuOrder } from '../constants/menuOrder';
import type { FlatMenuItem } from '../types';

/**
 * 이전/다음 버튼·모바일 메뉴가 쓰는 메뉴 순서 (TODO 032): 사이드바와 같은 메뉴 트리 + 관심 종목.
 * 받기 전·실패하면 고정 목록 (ORDERED_MENU_ITEMS)
 */
export function useMenuOrder(): FlatMenuItem[] {
  const [items, setItems] = useState<FlatMenuItem[]>(ORDERED_MENU_ITEMS);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMenuTree(), getTrackedStocks()])
      .then(([categories, stocks]) => {
        if (!cancelled) setItems(buildMenuOrder(categories, stocks || []));
      })
      .catch((err: unknown) => {
        // 메뉴를 못 받아도 고정 목록으로 이전/다음은 동작
        console.error('Failed to load menu order:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return items;
}
