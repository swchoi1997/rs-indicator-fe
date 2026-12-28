// 지금 화면에 맞게 head 를 바꿈: 탭 제목·설명·canonical·OG (TODO 050), 검색엔진 색인 여부 (TODO 133)
import { absoluteUrl, type RouteMeta } from '../seo/routeMeta';

const setMetaContent = (selector: string, value: string) => {
  const el = document.head.querySelector<HTMLMetaElement>(selector);
  if (el) el.content = value;
};

export function applyDocumentMeta(meta: RouteMeta, path: string) {
  const url = absoluteUrl(path);
  document.title = meta.title;
  setMetaContent('meta[name="description"]', meta.description);
  setMetaContent('meta[property="og:title"]', meta.title);
  setMetaContent('meta[property="og:description"]', meta.description);
  setMetaContent('meta[property="og:url"]', url);
  setMetaContent('meta[name="twitter:title"]', meta.title);
  setMetaContent('meta[name="twitter:description"]', meta.description);
  const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical) canonical.href = url;
}

/** robots meta. null 이면 없앰 (색인 허용) */
export function setRobots(content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (content === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.name = 'robots';
    document.head.appendChild(el);
  }
  el.content = content;
}
