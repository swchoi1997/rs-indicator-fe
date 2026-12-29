// 빌드 때 만들 검색 노출 파일 목록 (TODO 050, 순수 함수)
// vite.config.ts 의 seo-pages 플러그인이 빌드 끝에 runnerImport 로 불러 dist 에 씀
// 공개 화면은 첫 화면(기도원)과 개인정보 처리방침뿐. 지표 주소는 vercel.json 이 모두 locked.html 로 보냄 (TODO 133)
import { injectRootContent, staticBodyHtml } from '../content/docHtml.ts';
import { TEMPLE_DOC } from '../content/templeDoc.ts';
import {
  LOCKED_META,
  PRIVACY_META,
  PRIVACY_PATH,
  applyMetaToHtml,
  buildRobotsTxt,
  buildSitemap,
  withNoindex,
} from './routeMeta.ts';

export interface SeoFile {
  /** dist 기준 상대 경로 (Vercel cleanUrls 로 .html 없이 나감) */
  path: string;
  content: string;
}

/** 지표 주소가 받는 HTML 의 주소 (vercel.json rewrites 의 destination) */
export const LOCKED_PATH = '/locked';

// AdSense 사이트 확인 태그는 광고가 있는 공개 화면에만 (TODO 134)
const withoutAdTag = (html: string) => html.replace(/\s*<meta name="google-adsense-account"[^>]*>/, '');

/** template: 빌드된 index.html (head 는 이미 기도원 값) */
export function buildSeoFiles(template: string, lastmod: string): SeoFile[] {
  const templeBody = staticBodyHtml(TEMPLE_DOC, [{ href: PRIVACY_PATH, label: '개인정보 처리방침' }]);
  return [
    { path: 'index.html', content: injectRootContent(template, templeBody) },
    { path: 'privacy.html', content: applyMetaToHtml(template, PRIVACY_META, PRIVACY_PATH) },
    { path: 'locked.html', content: withNoindex(applyMetaToHtml(withoutAdTag(template), LOCKED_META, LOCKED_PATH)) },
    { path: 'sitemap.xml', content: buildSitemap(['/', PRIVACY_PATH], lastmod) },
    { path: 'robots.txt', content: buildRobotsTxt() },
  ];
}
