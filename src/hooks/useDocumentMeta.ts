import { useEffect } from 'react';
import { buildRoutePath } from '../utils/routePath';
import { applyDocumentMeta } from '../utils/documentMeta';
import { menuItemName, routeMeta } from '../seo/routeMeta';
import type { FlatMenuItem } from '../types';

/** 지표 화면을 옮길 때 탭 제목·설명·canonical·OG 주소를 지금 화면 것으로 바꿈 (TODO 050) */
export function useDocumentMeta(category: string, item: string, symbol: string, currentItem: FlatMenuItem | null) {
  const name = menuItemName(currentItem?.title);

  useEffect(() => {
    const nav = { category, item, symbol };
    applyDocumentMeta(routeMeta(nav, name), buildRoutePath(nav));
  }, [category, item, symbol, name]);
}
