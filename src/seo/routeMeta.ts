// 경로별 검색·공유용 제목과 설명 (TODO 050, 순수 함수)
// 빌드 때 공개 화면 HTML 을 만드는 vite.config.ts(seoPages)와, 화면 이동 때 head 를 바꾸는 utils/documentMeta.ts 가 같이 씀
// 공개 화면은 기도원과 개인정보 처리방침뿐 (TODO 133). 지표 화면 제목은 로그인한 뒤 탭 제목으로만 쓰임
import type { RouteNav } from '../utils/routePath.ts';

export const SITE_NAME = 'Indicator Tracker';
/** 한글 이름까지 붙인 이름: 지표 홈에만 씀 (TODO 117) */
const SITE_NAME_WITH_KO = `${SITE_NAME}(지표추적자)`;
export const SITE_ORIGIN = 'https://www.rsindicatortracker.xyz';
export const OG_IMAGE_PATH = '/og-default.png';
export const PRIVACY_PATH = '/privacy';

export interface RouteMeta {
  title: string;
  description: string;
}

const DEFAULT_DESCRIPTION =
  '코스피·코스닥·나스닥 지수, 외국인·기관·개인 수급, 금리·환율·원자재 거시지표와 관심 종목 시세를 한 화면에서 확인하는 무료 대시보드입니다.';

const HOME_META: RouteMeta = {
  title: `${SITE_NAME_WITH_KO} · 국내외 지수·수급·거시지표 대시보드`,
  description: `지표추적자는 ${DEFAULT_DESCRIPTION}`,
};

const withSite = (title: string) => `${title} · ${SITE_NAME}`;

/** 첫 화면(기도원). index.html 의 기본 head 값과 같아야 함 (tests/route-meta.test.ts 가 검사) */
export const TEMPLE_META: RouteMeta = {
  title: withSite('주식 기도원 · 코스피·코스닥·나스닥 차트 앞에서 다 함께 영차'),
  description: '코스피·코스닥 일봉이 놓인 국내관과 나스닥·S&P500 일봉이 놓인 미국관, 금리·환율·원자재·수급 지표가 걸린 회랑이 있는 3D 사원에 최대 100명이 실시간으로 모여 영! 차!를 외칩니다. 24시간 열려 있고, 셔츠를 직접 그리고, 롱·숏 동작으로 내 생각을 표시하고, 순간이동 발판으로 오가며 기도 게이지를 함께 채워 보세요. 로그인 없이 닉네임만으로 들어갑니다.',
};

/** 메뉴 제목 '카테고리 > 이름' 에서 이름만 (없으면 null) */
export function menuItemName(menuTitle: string | null | undefined): string | null {
  if (!menuTitle) return null;
  const parts = menuTitle.split(' > ');
  const name = parts[parts.length - 1].trim();
  return name.length > 0 ? name : null;
}

/** '삼성전자 (005930)' → '삼성전자' (코드 꼬리가 없으면 그대로) */
const stripCode = (name: string, code: string): string => {
  const suffix = ` (${code})`;
  return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
};

/**
 * 화면 → 제목·설명. name 은 메뉴에 보이는 이름 (모르면 항목 코드로 대신함)
 */
export function routeMeta(nav: RouteNav, name?: string | null): RouteMeta {
  const { category, item } = nav;
  if (category === 'HOME') {
    if (item === 'SUMMARY') {
      return {
        title: withSite('전체 요약'),
        description: '주요 지수, 기준금리, 수급, 관심 종목 등락을 한 화면에 모은 시장 요약입니다.',
      };
    }
    return HOME_META;
  }

  const label = name?.trim() || item;
  switch (category) {
    case 'INVESTOR':
      return {
        title: withSite(`${label} · 투자자별 수급`),
        description: `코스피·코스닥 외국인·개인·기관·연기금 순매수 동향(${label})을 차트로 확인합니다.`,
      };
    case 'MACRO':
      return {
        title: withSite(`${label} 차트`),
        description: `${label} 추이를 차트로 확인합니다. 금리·환율·원자재·물가 등 주요 거시지표를 매일 수집합니다.`,
      };
    case 'MARKET':
      return {
        title: withSite(`${label} 지수 차트`),
        description: `${label} 지수 일봉·주봉 캔들 차트와 이동평균선·볼린저밴드·일목균형표를 확인합니다.`,
      };
    case 'STOCK': {
      const stock = stripCode(label, item);
      const full = stock === item ? item : `${stock}(${item})`;
      return {
        title: withSite(`${full} 주가·수급`),
        description: `${full} 주가 차트와 외국인·기관·개인 순매수, 프로그램 매매, 공매도, 신용잔고, 대차 데이터를 확인합니다.`,
      };
    }
    case 'STOCK_US': {
      if (item === 'US_OTHER') {
        return {
          title: withSite('미국 주식 종목 찾기'),
          description: '미국 상장 종목을 검색해 TradingView 차트로 확인합니다.',
        };
      }
      const stock = stripCode(label, item);
      const full = stock === item ? item : `${stock}(${item})`;
      return {
        title: withSite(`${full} 주가 차트`),
        description: `${full} 미국 주식 주가를 TradingView 차트로 확인합니다.`,
      };
    }
    case 'FUN':
      if (item === 'WHAT_IF') {
        return {
          title: withSite('그때 샀더라면 계산기 · 코스피·나스닥·금·삼성전자 수익률'),
          description: '그날 코스피·나스닥·S&P500·금·달러·국내 종목을 샀다면 지금 얼마일까? 수익률·연평균 수익률·최대 낙폭을 계산하고 금·달러·예금과 비교합니다.',
        };
      }
      if (item === 'VOTE') {
        return {
          title: withSite('오늘의 오를까 내릴까 · 주식·지수 상승 하락 예측 투표'),
          description: '하루 한 문제, 코스피·나스닥·S&P500·국내 종목이 다음 장에 오를지 내릴지 투표하고 적중률 순위를 확인합니다. 로그인 없이 닉네임으로 참여합니다.',
        };
      }
      if (item === 'RUNNER') {
        return {
          title: withSite('차트 러너 · 실제 캔들 차트 위를 오르는 3D 개미 게임'),
          description: '코스피·코스닥·나스닥·S&P500·금·원/달러의 실제 일봉이 3D 캔들이 됩니다. WASD와 마우스로 개미를 움직이고 스페이스를 꾹 눌러 뛰어, 코로나 폭락이나 2022 하락장 같은 구간의 마지막 캔들까지 올라가 보세요.',
        };
      }
      if (item === 'TEMPLE') return TEMPLE_META;
      return { title: withSite(label), description: DEFAULT_DESCRIPTION };
    case 'CUSTOM':
      return {
        title: withSite(`${label} · 사용자 지표`),
        description: `수집한 지표를 조합해 계산한 사용자 지표 ${label}의 추이를 확인합니다.`,
      };
    default:
      return {
        title: withSite(label),
        description: DEFAULT_DESCRIPTION,
      };
  }
}

export const PRIVACY_META: RouteMeta = {
  title: withSite('개인정보 처리방침'),
  description: `${SITE_NAME} 개인정보 처리방침입니다.`,
};

/** 잠긴 지표 화면 (TODO 133). 주소를 공유하거나 검색 로봇이 와도 내용이 드러나지 않게 */
export const LOCKED_META: RouteMeta = {
  title: withSite('로그인'),
  description: '비밀번호가 필요한 화면입니다.',
};

/** 절대 주소 (경로는 '/' 로 시작) */
export const absoluteUrl = (path: string): string => `${SITE_ORIGIN}${path}`;

const escapeAttr = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const escapeText = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * index.html 의 head 태그 값을 이 경로 것으로 바꿈 (빌드 때 페이지별 HTML 만들기).
 * index.html 에 같은 태그가 미리 있어야 함 (title, description, canonical, og:*, twitter:*)
 */
export function applyMetaToHtml(html: string, meta: RouteMeta, path: string): string {
  const url = escapeAttr(absoluteUrl(path));
  const title = escapeAttr(meta.title);
  const description = escapeAttr(meta.description);
  const setContent = (source: string, attr: 'name' | 'property', key: string, value: string) =>
    source.replace(new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`), `$1${value}$2`);

  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeText(meta.title)}</title>`);
  out = out.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  out = setContent(out, 'name', 'description', description);
  out = setContent(out, 'property', 'og:title', title);
  out = setContent(out, 'property', 'og:description', description);
  out = setContent(out, 'property', 'og:url', url);
  out = setContent(out, 'name', 'twitter:title', title);
  out = setContent(out, 'name', 'twitter:description', description);
  return out;
}

/** 색인 금지 태그를 넣음 */
export const withNoindex = (html: string): string =>
  html.replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>');

/** sitemap.xml 내용 (경로 목록, lastmod = YYYY-MM-DD) */
export function buildSitemap(paths: string[], lastmod: string): string {
  const urls = paths
    .map((p) => `  <url><loc>${escapeText(absoluteUrl(p))}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** robots.txt 내용 (관리자 주소는 비밀이라 적지 않음, 관리자 화면은 자체 noindex) */
export function buildRobotsTxt(): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl('/sitemap.xml')}\n`;
}
