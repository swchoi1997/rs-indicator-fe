import { useEffect } from 'react';
import { buildRoutePath } from '../utils/routePath';
import { absoluteUrl, menuItemName, routeMeta } from '../seo/routeMeta';
import type { FlatMenuItem } from '../types';

const setMetaContent = (selector: string, value: string) => {
  const el = document.head.querySelector<HTMLMetaElement>(selector);
  if (el) el.content = value;
};

/**
 * 화면을 옮길 때 탭 제목·설명·canonical·OG 주소를 지금 화면 것으로 바꿈 (TODO 050).
 * 첫 화면 값은 빌드 때 경로별 HTML 에 이미 들어 있고, 여기서는 앱 안 이동을 따라감
 */
export function useDocumentMeta(category: string, item: string, symbol: string, currentItem: FlatMenuItem | null) {
  const name = menuItemName(currentItem?.title);

  useEffect(() => {
    const nav = { category, item, symbol };
    const meta = routeMeta(nav, name);
    const url = absoluteUrl(buildRoutePath(nav));
    document.title = meta.title;
    setMetaContent('meta[name="description"]', meta.description);
    setMetaContent('meta[property="og:title"]', meta.title);
    setMetaContent('meta[property="og:description"]', meta.description);
    setMetaContent('meta[property="og:url"]', url);
    setMetaContent('meta[name="twitter:title"]', meta.title);
    setMetaContent('meta[name="twitter:description"]', meta.description);
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = url;
  }, [category, item, symbol, name]);
}
