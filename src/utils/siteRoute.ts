// 주소 → 어느 큰 화면인가 (TODO 133, 순수 함수). main.tsx·SiteRoot 가 사용
// 주식 기도원만 공개, 지표 화면은 로그인, 개인정보 처리방침은 공개
import { TEMPLE_NAV, parseLocation, type RouteNav } from './routePath.ts';

export type SiteScreen = 'TEMPLE' | 'INDICATOR' | 'PRIVACY';

/** 기도원 주소. /fun/temple 도 그대로 열린다 */
export const TEMPLE_PATH = '/';

const cleanPath = (pathname: string) => pathname.replace(/\/+$/, '').toLowerCase() || '/';
/** 예전 공개 주소라 검색엔진이 알고 있음: 기도원으로 열되 색인은 막지 않음 (canonical 이 '/') */
const TEMPLE_ADDRESSES = new Set([TEMPLE_PATH, '/fun/temple', '/about', '/guide']);

export const isTempleNav = ({ category, item }: Pick<RouteNav, 'category' | 'item'>): boolean =>
  category === TEMPLE_NAV.category && item === TEMPLE_NAV.item;

/** 모르는 주소와 예전 소개·가이드 주소는 기도원 */
export function siteScreenOf(pathname: string, search: string): SiteScreen {
  if (cleanPath(pathname) === '/privacy') return 'PRIVACY';
  const nav = parseLocation(pathname, search);
  return nav && !isTempleNav(nav) ? 'INDICATOR' : 'TEMPLE';
}

/** 검색엔진에 색인해도 되는 주소인가: 지표 화면과 모르는 주소는 아님 */
export function isIndexable(pathname: string, search: string): boolean {
  const screen = siteScreenOf(pathname, search);
  if (screen === 'TEMPLE') return TEMPLE_ADDRESSES.has(cleanPath(pathname));
  return screen === 'PRIVACY';
}
