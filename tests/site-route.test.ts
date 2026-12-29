/**
 * 공개·잠금 화면 나누기 (TODO 133): 기도원과 개인정보 처리방침만 공개, 지표 주소는 모두 로그인
 */
import fs from 'node:fs';
import { describe, it, expect } from './harness.ts';
import { ORDERED_MENU_ITEMS } from '../src/constants/menu.ts';
import { buildRoutePath } from '../src/utils/routePath.ts';
import { isIndexable, isTempleNav, siteScreenOf } from '../src/utils/siteRoute.ts';

describe('주소 → 큰 화면 (TODO 133)', () => {
  it('첫 화면·기도원·예전 소개 주소·모르는 주소는 기도원', () => {
    for (const path of ['/', '/fun/temple', '/fun/temple/', '/about', '/guide/', '/nope', '/stock', '/market/kospi/a/b']) {
      expect(`${path} ${siteScreenOf(path, '')}`).toBe(`${path} TEMPLE`);
    }
    expect(siteScreenOf('/', '?link=TOKEN_abc-123')).toBe('TEMPLE');
  });
  it('개인정보 처리방침은 공개', () => {
    expect(siteScreenOf('/privacy', '')).toBe('PRIVACY');
    expect(siteScreenOf('/privacy/', '')).toBe('PRIVACY');
  });
  it('기도원 말고 모든 메뉴 화면은 잠김', () => {
    for (const m of ORDERED_MENU_ITEMS) {
      const nav = { category: m.categoryCode, item: m.itemCode, symbol: m.symbol };
      const path = buildRoutePath(nav);
      expect(`${path} ${siteScreenOf(path, '')}`).toBe(`${path} ${isTempleNav(nav) ? 'TEMPLE' : 'INDICATOR'}`);
    }
    for (const path of ['/home', '/summary', '/fun/vote', '/us/other/NASDAQ:AAPL', '/custom/myIdx', '/_/NEWCAT/x1']) {
      expect(`${path} ${siteScreenOf(path, '')}`).toBe(`${path} INDICATOR`);
    }
  });
  it('예전 쿼리 주소도 같은 기준', () => {
    expect(siteScreenOf('/', '?category=MARKET&item=KOSPI&symbol=KOSPI')).toBe('INDICATOR');
    expect(siteScreenOf('/', '?category=FUN&item=TEMPLE&symbol=TEMPLE')).toBe('TEMPLE');
  });
  it('색인: 공개 주소만', () => {
    for (const path of ['/', '/fun/temple', '/about', '/guide', '/privacy']) expect(isIndexable(path, '')).toBe(true);
    for (const path of ['/home', '/market/kospi', '/fun/vote', '/nope']) expect(isIndexable(path, '')).toBe(false);
    expect(isIndexable('/', '?category=MARKET&item=KOSPI')).toBe(false);
  });
});

describe('잠금 화면 코드 (TODO 133)', () => {
  const read = (path: string) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

  it('공개 기도원 묶음은 지표 화면과 투표 창을 불러오지 않음', () => {
    const code = ['src/main.tsx', 'src/components/SiteRoot.tsx', 'src/components/TempleApp.tsx', 'src/components/notice/useNoticePopup.tsx'].map(read).join('\n');
    expect(/^import .*(\/App['.]|PopupHost|VotePopups|Sidebar|indicatorDocs)/m.test(code)).toBe(false);
  });
  it('광고는 공개 기도원에만 (TODO 134)', () => {
    expect(read('src/components/TempleApp.tsx')).toContain('<AdSlot place="view" />');
    for (const path of ['src/App.tsx', 'src/components/SiteRoot.tsx', 'src/components/private/SiteGate.tsx']) {
      expect(`${path} ${/AdSlot|AdSideSlot/.test(read(path))}`).toBe(`${path} false`);
    }
  });
  it('기도원이 부르는 API 는 백엔드 공개 목록 안에만 있음', () => {
    const PUBLIC_CALLS = [
      'getIndexCandles', 'getInvestorDailyNet', 'getInvestorNet', 'getInvestorNetCumulative', 'getMacroIndicators', 'getMacroSeriesGroup',
      'getPolicyRates', 'getUsQuotes', 'searchUsStocks', 'getPublicFunFeature', 'getTempleStatus', 'getActiveNotice', 'getSiteSession',
    ];
    const dir = new URL('../src/components/fun/temple/', import.meta.url);
    const sources = fs.readdirSync(dir).map((name) => read(`src/components/fun/temple/${name}`));
    sources.push(read('src/components/TempleApp.tsx'), read('src/components/notice/useNoticePopup.tsx'));
    const used = sources
      .flatMap((code) => [...code.matchAll(/import \{([^}]*)\} from '[./]*api\/client(?:\.ts)?'/g)])
      .flatMap((m) => m[1].split(','))
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    expect(used.length > 5).toBe(true);
    expect(used.filter((name) => !PUBLIC_CALLS.includes(name))).toEqual([]);
  });
  it('로그인 토큰을 화면 코드가 보관하지 않음', () => {
    expect(/localStorage|sessionStorage|document\.cookie/.test(read('src/components/private/SiteGate.tsx'))).toBe(false);
  });
});
