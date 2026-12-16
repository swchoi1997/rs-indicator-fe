import { useEffect, useState } from 'react';
import { getMenuTree } from '../api/menu';

/**
 * 받아 온 메뉴 트리에 해당 항목이 켜져 있는지 (TODO 113 맨 위 주식 기도원 탭).
 * 메뉴 트리는 켜진 항목만 내려오고 getMenuTree 가 캐시를 써서 추가 호출이 없다.
 * 받기 전·실패하면 false (꺼진 메뉴로 들어가는 버튼이 잠깐이라도 보이지 않게)
 */
export function useMenuItemActive(categoryCode: string, itemCode: string): boolean {
  const [result, setResult] = useState<{ key: string; active: boolean } | null>(null);
  const key = `${categoryCode}:${itemCode}`;

  useEffect(() => {
    let cancelled = false;
    getMenuTree()
      .then((tree) => {
        if (cancelled) return;
        const category = tree.find((c) => c.category_code === categoryCode);
        const item = category?.items.find((i) => i.item_code === itemCode);
        setResult({ key: `${categoryCode}:${itemCode}`, active: Boolean(category?.is_active && item?.is_active) });
      })
      .catch((err: unknown) => {
        // 메뉴를 못 받으면 바로가기만 숨김 (다른 화면 동작에는 영향 없음)
        console.error('Failed to load menu tree for shortcut:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryCode, itemCode]);

  return result !== null && result.key === key && result.active;
}
