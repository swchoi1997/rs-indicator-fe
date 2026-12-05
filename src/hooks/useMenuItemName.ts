import { useEffect, useState } from 'react';
import { getMenuTree } from '../api/menu';

// DB 메뉴 트리에서 항목 표시 이름 조회 (categoryCode가 null이면 조회하지 않음)
export function useMenuItemName(categoryCode: string | null, itemCode: string): string | null {
  const [result, setResult] = useState<{ key: string; name: string | null } | null>(null);
  const key = categoryCode ? `${categoryCode}:${itemCode}` : null;

  useEffect(() => {
    if (!categoryCode) return;
    let cancelled = false;
    getMenuTree()
      .then((tree) => {
        if (cancelled) return;
        const item = tree
          .find((c) => c.category_code === categoryCode)
          ?.items.find((i) => i.item_code === itemCode);
        setResult({ key: `${categoryCode}:${itemCode}`, name: item?.item_name ?? null });
      })
      .catch((err: unknown) => {
        // 이름을 못 가져오면 코드 그대로 표시 (페이지 동작에는 영향 없음)
        console.error('Failed to load menu item name:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryCode, itemCode]);

  return result && result.key === key ? result.name : null;
}
