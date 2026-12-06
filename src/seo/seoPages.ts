// 빌드 때 만들 검색 노출 파일 목록 (TODO 050, 순수 함수)
// vite.config.ts 의 seo-pages 플러그인이 빌드 끝에 runnerImport 로 불러 dist 에 씀
import type { FlatMenuItem, MenuCategory, TrackedStock } from '../types';
import { ORDERED_MENU_ITEMS } from '../constants/menu.ts';
import { buildMenuOrder } from '../constants/menuOrder.ts';
import { buildRoutePath } from '../utils/routePath.ts';
import {
  PRIVACY_META,
  PRIVACY_PATH,
  applyMetaToHtml,
  buildRobotsTxt,
  buildSitemap,
  menuItemName,
  routeMeta,
  type RouteMeta,
} from './routeMeta.ts';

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

  const pages = new Map<string, RouteMeta>();
  pages.set('/summary', routeMeta({ category: 'HOME', item: 'SUMMARY', symbol: 'SUMMARY' }));
  for (const m of menu) {
    const nav = { category: m.categoryCode, item: m.itemCode, symbol: m.symbol || m.itemCode };
    const route = buildRoutePath(nav);
    if (route === '/' || pages.has(route)) continue;
    pages.set(route, routeMeta(nav, menuItemName(m.title)));
  }
  pages.set(PRIVACY_PATH, PRIVACY_META);

  const files: SeoFile[] = [];
  const routes: string[] = [];
  for (const [route, meta] of pages) {
    const file = routeToFile(route);
    if (!file) continue;
    routes.push(route);
    files.push({ path: file, content: applyMetaToHtml(template, meta, route) });
  }
  files.push({ path: 'sitemap.xml', content: buildSitemap(['/', ...routes], lastmod) });
  files.push({ path: 'robots.txt', content: buildRobotsTxt() });
  return { files, pageCount: routes.length, usedFallbackMenu };
}
