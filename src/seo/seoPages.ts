// 빌드 때 만들 검색 노출 파일 목록 (TODO 050, 순수 함수)
// vite.config.ts 의 seo-pages 플러그인이 빌드 끝에 runnerImport 로 불러 dist 에 씀
import type { FlatMenuItem, MenuCategory, TrackedStock } from '../types';
import { ORDERED_MENU_ITEMS, isCustomMenuItem } from '../constants/menu.ts';
import { buildMenuOrder } from '../constants/menuOrder.ts';
import { buildRoutePath } from '../utils/routePath.ts';
import { getIndicatorDoc, type ContentDoc } from '../content/indicatorDocs.ts';
import { ABOUT_DOC, ABOUT_PATH, GUIDE_DOC, GUIDE_PATH } from '../content/sitePages.ts';
import { injectRootContent, staticBodyHtml, type StaticLink } from '../content/docHtml.ts';
import {
  ABOUT_META,
  GUIDE_META,
  PRIVACY_META,
  PRIVACY_PATH,
  applyMetaToHtml,
  buildRobotsTxt,
  buildSitemap,
  menuItemName,
  routeMeta,
  type RouteMeta,
} from './routeMeta.ts';

// 경로별 HTML 본문 아래 공통 링크 (TODO 061)
const STATIC_LINKS: StaticLink[] = [
  { href: '/', label: '홈' },
  { href: ABOUT_PATH, label: '사이트 소개' },
  { href: GUIDE_PATH, label: '이용 가이드' },
  { href: PRIVACY_PATH, label: '개인정보 처리방침' },
];

/** 화면 → 본문 설명 글 (사용자 지표는 어느 카테고리 메뉴에 있든 CUSTOM 설명) */
const docForNav = (category: string, item: string, name: string | null): ContentDoc | null =>
  getIndicatorDoc(isCustomMenuItem(item) ? 'CUSTOM' : category, item, name);

export interface SeoFile {
  /** dist 기준 상대 경로 (예: 'market/kospi.html', Vercel cleanUrls 로 /market/kospi 에서 나감) */
  path: string;
  content: string;
}

export interface SeoBuildResult {
  files: SeoFile[];
  pageCount: number;
  usedFallbackMenu: boolean;
}

/** 경로 → dist 상대 파일 경로. 경로 밖으로 나가거나 이상한 조각이면 null */
export function routeToFile(route: string): string | null {
  const segments = route.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) return null;
  const decoded: string[] = [];
  for (const seg of segments) {
    let value: string;
    try {
      value = decodeURIComponent(seg);
    } catch {
      return null;
    }
    if (value === '.' || value === '..' || /[/\\\0]/.test(value)) return null;
    decoded.push(value);
  }
  return `${decoded.join('/')}.html`;
}

/**
 * 메뉴 트리·관심 종목(운영 API, 못 받으면 null → 고정 목록)으로 경로별 HTML·sitemap·robots 를 만듦
 */
export function buildSeoFiles(
  template: string,
  tree: MenuCategory[] | null,
  stocks: TrackedStock[] | null,
  lastmod: string,
): SeoBuildResult {
  const usedFallbackMenu = !tree;
  const menu: FlatMenuItem[] = tree ? buildMenuOrder(tree, stocks ?? []) : ORDERED_MENU_ITEMS;

  const pages = new Map<string, { meta: RouteMeta; doc: ContentDoc | null }>();
  pages.set('/summary', {
    meta: routeMeta({ category: 'HOME', item: 'SUMMARY', symbol: 'SUMMARY' }),
    doc: docForNav('HOME', 'SUMMARY', null),
  });
  for (const m of menu) {
    const nav = { category: m.categoryCode, item: m.itemCode, symbol: m.symbol || m.itemCode };
    const route = buildRoutePath(nav);
    if (route === '/' || pages.has(route)) continue;
    const name = menuItemName(m.title);
    pages.set(route, { meta: routeMeta(nav, name), doc: docForNav(m.categoryCode, m.itemCode, name) });
  }
  pages.set(PRIVACY_PATH, { meta: PRIVACY_META, doc: null });
  pages.set(ABOUT_PATH, { meta: ABOUT_META, doc: ABOUT_DOC });
  pages.set(GUIDE_PATH, { meta: GUIDE_META, doc: GUIDE_DOC });

  const withBody = (html: string, doc: ContentDoc | null) =>
    doc ? injectRootContent(html, staticBodyHtml(doc, STATIC_LINKS)) : html;

  const files: SeoFile[] = [];
  const routes: string[] = [];
  for (const [route, { meta, doc }] of pages) {
    const file = routeToFile(route);
    if (!file) continue;
    routes.push(route);
    files.push({ path: file, content: withBody(applyMetaToHtml(template, meta, route), doc) });
  }
  // 홈(/)은 index.html 그대로 나가므로 본문만 넣어 덮어씀 (head 는 이미 홈 값)
  files.push({ path: 'index.html', content: withBody(template, docForNav('HOME', 'HOME', null)) });
  files.push({ path: 'sitemap.xml', content: buildSitemap(['/', ...routes], lastmod) });
  files.push({ path: 'robots.txt', content: buildRobotsTxt() });
  return { files, pageCount: routes.length, usedFallbackMenu };
}
