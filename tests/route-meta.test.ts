/**
 * 검색 노출 (TODO 050): 경로별 제목·설명, index.html 치환, sitemap·robots
 */
import fs from 'node:fs';
import { describe, it, expect } from './harness.ts';
import {
  SITE_NAME,
  applyMetaToHtml,
  buildRobotsTxt,
  buildSitemap,
  menuItemName,
  routeMeta,
} from '../src/seo/routeMeta.ts';
import { buildSeoFiles, routeToFile } from '../src/seo/seoPages.ts';

describe('경로별 제목·설명 (TODO 050)', () => {
  it('홈은 사이트 이름으로 시작, 나머지는 사이트 이름으로 끝남', () => {
    expect(routeMeta({ category: 'HOME', item: 'HOME', symbol: 'HOME' }).title.startsWith(SITE_NAME)).toBe(true);
    expect(routeMeta({ category: 'HOME', item: 'SUMMARY', symbol: 'SUMMARY' }).title).toBe(`전체 요약 · ${SITE_NAME}`);
    expect(routeMeta({ category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' }, '코스피').title).toBe(`코스피 지수 차트 · ${SITE_NAME}`);
  });
  it('국내 종목: 이름(코드) 주가·수급, 설명에 공매도·신용', () => {
    const meta = routeMeta({ category: 'STOCK', item: '005930', symbol: '005930' }, '삼성전자 (005930)');
    expect(meta.title).toBe(`삼성전자(005930) 주가·수급 · ${SITE_NAME}`);
    expect(meta.description).toContain('공매도');
    expect(meta.description).toContain('신용잔고');
  });
  it('이름을 모르면 코드로 대신함', () => {
    expect(routeMeta({ category: 'STOCK', item: '123456', symbol: '123456' }).title).toBe(`123456 주가·수급 · ${SITE_NAME}`);
    expect(routeMeta({ category: 'MACRO', item: 'US10Y', symbol: 'US10Y' }, null).title).toBe(`US10Y 차트 · ${SITE_NAME}`);
  });
  it('미국 종목·다른 종목 보기·사용자 지표·수급', () => {
    expect(routeMeta({ category: 'STOCK_US', item: 'NVDA', symbol: 'NVDA' }, '엔비디아 (NVDA)').title).toBe(`엔비디아(NVDA) 주가 차트 · ${SITE_NAME}`);
    expect(routeMeta({ category: 'STOCK_US', item: 'US_OTHER', symbol: 'US_OTHER' }).title).toBe(`미국 주식 종목 찾기 · ${SITE_NAME}`);
    expect(routeMeta({ category: 'CUSTOM', item: 'CUSTOM_x', symbol: 'x' }, '내 지표').title).toBe(`내 지표 · 사용자 지표 · ${SITE_NAME}`);
    expect(routeMeta({ category: 'INVESTOR', item: 'INVESTOR_NET', symbol: 'ALL' }, '주체별 수급 이력').description).toContain('외국인');
  });
  it('메뉴 제목에서 이름만', () => {
    expect(menuItemName('관심 종목 (국내) > 삼성전자 (005930)')).toBe('삼성전자 (005930)');
    expect(menuItemName('코스피')).toBe('코스피');
    expect(menuItemName(undefined)).toBeNull();
  });
});

describe('index.html 치환 (TODO 050)', () => {
  const template = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const meta = { title: 'A & "B" · X', description: '설명 <b>' };
  const html = applyMetaToHtml(template, meta, '/market/kospi');

  it('index.html 은 한국어이고 치환할 태그가 모두 있음', () => {
    expect(template).toContain('<html lang="ko"');
    for (const tag of ['<link rel="canonical" href="', '<meta name="description" content="', '<meta property="og:title" content="',
      '<meta property="og:description" content="', '<meta property="og:url" content="', '<meta name="twitter:title" content="',
      '<meta name="twitter:description" content="', '<meta name="naver-site-verification" content="']) {
      expect(template).toContain(tag);
    }
  });
  it('제목·설명·canonical·OG 가 이스케이프되어 바뀜', () => {
    expect(html).toContain('<title>A &amp; "B" · X</title>');
    expect(html).toContain('<meta name="description" content="설명 &lt;b&gt;" />');
    expect(html).toContain('<link rel="canonical" href="https://www.rsindicatortracker.xyz/market/kospi" />');
    expect(html).toContain('<meta property="og:url" content="https://www.rsindicatortracker.xyz/market/kospi" />');
    expect(html).toContain('<meta property="og:title" content="A &amp; &quot;B&quot; · X" />');
    expect(html).toContain('<meta name="twitter:description" content="설명 &lt;b&gt;" />');
  });
  it('나머지 head (테마 스크립트, 네이버 확인)는 그대로', () => {
    expect(html).toContain("localStorage.getItem('theme')");
    expect(html).toContain('b3296f1d1a1ee62f7fe5545e7629ee2bcf2ee1b5');
  });
});

describe('한글 이름 "지표추적자" (TODO 117)', () => {
  const template = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const home = routeMeta({ category: 'HOME', item: 'HOME', symbol: 'HOME' });

  it('홈 제목·설명에 한글 이름이 있고, index.html 기본값과 같음', () => {
    expect(home.title).toContain('Indicator Tracker(지표추적자)');
    expect(home.description.startsWith('지표추적자는 ')).toBe(true);
    expect(applyMetaToHtml(template, home, '/')).toBe(template);
  });
  it('사이트 이름 구조화 데이터에 별칭', () => {
    const json = template.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}';
    const data = JSON.parse(json);
    expect(data['@type']).toBe('WebSite');
    expect(data.name).toBe(SITE_NAME);
    expect(data.alternateName).toContain('지표추적자');
    expect(data.alternateName).toContain('지표 추적자');
    expect(data.url).toBe('https://www.rsindicatortracker.xyz/');
  });
  it('다른 화면의 제목과 기본 설명에는 붙이지 않음', () => {
    expect(routeMeta({ category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' }, '코스피').title.includes('지표추적자')).toBe(false);
    expect(routeMeta({ category: 'NOPE', item: 'X', symbol: 'X' }).description.includes('지표추적자')).toBe(false);
  });
});

describe('sitemap·robots (TODO 050)', () => {
  it('sitemap: 절대 주소 + lastmod, & 이스케이프', () => {
    const xml = buildSitemap(['/', '/market/sp500', '/_/X/a&b'], '2026-12-06');
    expect(xml).toContain('<loc>https://www.rsindicatortracker.xyz/</loc><lastmod>2026-12-06</lastmod>');
    expect(xml).toContain('<loc>https://www.rsindicatortracker.xyz/market/sp500</loc>');
    expect(xml).toContain('a&amp;b');
    expect(xml.startsWith('<?xml')).toBe(true);
  });
  it('robots: 전체 허용 + sitemap 주소, 관리자 주소 없음', () => {
    const txt = buildRobotsTxt();
    expect(txt).toContain('Allow: /');
    expect(txt).toContain('Sitemap: https://www.rsindicatortracker.xyz/sitemap.xml');
    expect(txt.includes('admin')).toBe(false);
  });
});

describe('빌드 파일 목록 (TODO 050)', () => {
  const template = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  it('경로 → dist 파일 경로, 경로 밖으로 나가는 조각은 거부', () => {
    expect(routeToFile('/market/kospi')).toBe('market/kospi.html');
    expect(routeToFile('/us/other/NASDAQ:AAPL')).toBe('us/other/NASDAQ:AAPL.html');
    expect(routeToFile('/_/X/%2E%2E')).toBeNull();
    expect(routeToFile('/_/X/a%2Fb')).toBeNull();
    expect(routeToFile('/')).toBeNull();
  });
  it('API 를 못 받으면 고정 메뉴로 만들고, sitemap 에 홈 포함', () => {
    const result = buildSeoFiles(template, null, null, '2026-12-06');
    expect(result.usedFallbackMenu).toBe(true);
    const paths = result.files.map((f) => f.path);
    expect(paths).toContain('market/kospi.html');
    expect(paths).toContain('stock/005930.html');
    expect(paths).toContain('summary.html');
    expect(paths).toContain('privacy.html');
    expect(paths).toContain('robots.txt');
    const sitemap = result.files.find((f) => f.path === 'sitemap.xml')!.content;
    expect(sitemap).toContain('<loc>https://www.rsindicatortracker.xyz/</loc>');
    expect((sitemap.match(/<url>/g) ?? []).length).toBe(result.pageCount + 1);
  });
  it('메뉴 트리 + 관심 종목이면 이름이 제목에 들어감', () => {
    const tree = [{ id: 1, category_code: 'MARKET', category_name: '시장 지수', icon: '', display_order: 1, is_active: true,
      items: [{ id: 1, category_code: 'MARKET', item_code: 'SOX', item_name: '필라델피아 반도체', target_type: 'MARKET_INDEX', target_symbol: 'SOX', route_path: '', display_order: 1, is_active: true }] }];
    const stocks = [{ id: 1, stock_code: '005930', stock_name: '삼성전자', market: 'KOSPI', is_active: true }];
    const result = buildSeoFiles(template, tree, stocks, '2026-12-06');
    expect(result.usedFallbackMenu).toBe(false);
    const sox = result.files.find((f) => f.path === 'market/sox.html')!.content;
    expect(sox).toContain('<title>필라델피아 반도체 지수 차트 · Indicator Tracker</title>');
    const samsung = result.files.find((f) => f.path === 'stock/005930.html')!.content;
    expect(samsung).toContain('삼성전자(005930) 주가·수급');
  });
});
