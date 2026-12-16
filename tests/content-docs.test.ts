/**
 * 화면 설명 글 (TODO 061): 지표별 설명 찾기, 정적 HTML 변환, 빌드 결과 본문 주입
 */
import fs from 'node:fs';
import { describe, it, expect } from './harness.ts';
import { getIndicatorDoc } from '../src/content/indicatorDocs.ts';
import { ABOUT_DOC, GUIDE_DOC } from '../src/content/sitePages.ts';
import { docToHtml, injectRootContent, staticBodyHtml } from '../src/content/docHtml.ts';
import { ORDERED_MENU_ITEMS } from '../src/constants/menu.ts';
import { buildSeoFiles } from '../src/seo/seoPages.ts';

describe('지표 설명 찾기 (TODO 061)', () => {
  it('고정 메뉴의 모든 화면에 설명이 있음', () => {
    for (const m of ORDERED_MENU_ITEMS) {
      const doc = getIndicatorDoc(m.categoryCode, m.itemCode, m.title.split(' > ').pop());
      expect(doc === null ? `${m.categoryCode}:${m.itemCode}` : 'ok').toBe('ok');
    }
  });
  it('운영 메뉴의 고정 설명: 시장·거시·수급·재미', () => {
    for (const key of ['MARKET:SOX', 'MARKET:VIX', 'MACRO:INFLATION', 'MACRO:EMPLOYMENT', 'MACRO:POLICY_RATES', 'INVESTOR:INVESTOR_CUM', 'FUN:VOTE', 'STOCK:TRACKED_STOCKS']) {
      const [cat, item] = key.split(':');
      expect(getIndicatorDoc(cat, item)!.sections.length > 0).toBe(true);
    }
  });
  it('관심 종목은 이름이 들어간 공통 설명', () => {
    expect(getIndicatorDoc('STOCK', '005930', '삼성전자 (005930)')!.title).toBe('삼성전자(005930) 화면은?');
    expect(getIndicatorDoc('STOCK', '123456')!.title).toBe('123456 화면은?');
    expect(getIndicatorDoc('STOCK_US', 'NVDA', '엔비디아 (NVDA)')!.summary).toContain('TradingView');
  });
  it('모르는 거시·사용자 지표는 카테고리 기본 설명, 모르는 카테고리는 null', () => {
    expect(getIndicatorDoc('MACRO', 'NEW_X', '새 지표')!.title).toBe('새 지표는?');
    expect(getIndicatorDoc('CUSTOM', 'CUSTOM_x', '내 지표')!.summary).toContain('사용자 지표');
    expect(getIndicatorDoc('NOPE', 'X')).toBeNull();
  });
  it('투자 권유 문구 없이 안내 문구 포함', () => {
    const text = JSON.stringify([getIndicatorDoc('MARKET', 'KOSPI'), ABOUT_DOC, GUIDE_DOC]);
    expect(text.includes('투자 권유가 아닙니다') || text.includes('권유하지 않습니다')).toBe(true);
  });
});

describe('정적 HTML 변환 (TODO 061)', () => {
  it('제목·문단·용어를 이스케이프해 태그로', () => {
    const html = docToHtml({ title: 'A<B', summary: 'S&P', sections: [{ heading: 'H', paragraphs: ['"p"'], terms: [{ term: 't', desc: 'd' }] }] });
    expect(html).toContain('<h1>A&lt;B</h1>');
    expect(html).toContain('<p>S&amp;P</p>');
    expect(html).toContain('<p>&quot;p&quot;</p>');
    expect(html).toContain('<dt>t</dt><dd>d</dd>');
  });
  it('빈 root 에만 넣음, $ 같은 특수 문자도 그대로', () => {
    expect(injectRootContent('<div id="root"></div>', '<p>$&</p>')).toBe('<div id="root"><p>$&</p></div>');
    expect(injectRootContent('<div id="app"></div>', 'x')).toBe('<div id="app"></div>');
  });
  it('공통 링크', () => {
    expect(staticBodyHtml(ABOUT_DOC, [{ href: '/guide', label: '가이드' }])).toContain('<nav><a href="/guide">가이드</a></nav>');
  });
});

describe('빌드 결과 본문 (TODO 061)', () => {
  const template = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const result = buildSeoFiles(template, null, null, '2026-12-06');
  const file = (path: string) => result.files.find((f) => f.path === path)?.content ?? '';

  it('지표 페이지·소개·가이드·홈 HTML 본문에 글이 있음', () => {
    expect(file('market/kospi.html')).toContain('<h1>코스피(KOSPI) 지수는?</h1>');
    expect(file('about.html')).toContain('<h1>사이트 소개</h1>');
    expect(file('guide.html')).toContain('<dt>볼린저밴드</dt>');
    expect(file('index.html')).toContain('<h1>Indicator Tracker(지표추적자)는?</h1>');
    expect(file('about.html')).toContain('<p>Indicator Tracker(지표추적자)는 ');
  });
  it('개인정보 처리방침은 본문을 넣지 않음, sitemap 에 소개·가이드', () => {
    expect(file('privacy.html')).toContain('<div id="root"></div>');
    expect(file('sitemap.xml')).toContain('/about</loc>');
    expect(file('sitemap.xml')).toContain('/guide</loc>');
  });
});
