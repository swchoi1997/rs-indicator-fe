/**
 * 모바일 하단 아일랜드 (TODO 040): 스크롤 줄이기 규칙 · 지표명 정리 (순수 함수)
 */

import { describe, it, expect } from './harness.ts';
import { DOCK_SCROLL_THRESHOLD, DOCK_TOP_ZONE, buildDockTabs, dockItemTitle, nextDockCompact } from '../src/components/layout/mobileDockModel.ts';

describe('모바일 아일랜드 스크롤 줄이기 (TODO 040)', () => {
  it('아래로 충분히 내리면 줄이고, 위로 충분히 올리면 펼친다', () => {
    expect(nextDockCompact(false, { scrollTop: 400, delta: DOCK_SCROLL_THRESHOLD })).toBe(true);
    expect(nextDockCompact(true, { scrollTop: 400, delta: -DOCK_SCROLL_THRESHOLD })).toBe(false);
  });
  it('작은 흔들림은 무시하고 이전 상태를 유지한다', () => {
    expect(nextDockCompact(true, { scrollTop: 400, delta: 3 })).toBe(true);
    expect(nextDockCompact(true, { scrollTop: 400, delta: -3 })).toBe(true);
    expect(nextDockCompact(false, { scrollTop: 400, delta: 5 })).toBe(false);
  });
  it('맨 위 근처에서는 아래로 내려도 펼친다', () => {
    expect(nextDockCompact(true, { scrollTop: DOCK_TOP_ZONE - 1, delta: 20 })).toBe(false);
    expect(nextDockCompact(false, { scrollTop: DOCK_TOP_ZONE, delta: 20 })).toBe(true);
  });
});

describe('모바일 아일랜드 지표명', () => {
  it("'카테고리 > ' 앞부분을 뺀다", () => {
    expect(dockItemTitle('거시 경제 > 미국채 10년물 금리')).toBe('미국채 10년물 금리');
    expect(dockItemTitle('코스피')).toBe('코스피');
  });
});

describe('모바일 아래 버튼: 메뉴 편집 순서 (TODO 060)', () => {
  const m = (categoryCode: string, itemCode: string, title: string) => ({ categoryCode, itemCode, symbol: itemCode, title });
  const ORDER = [
    m('INVESTOR', 'CUM', '수급 분석 > 주체별 누적 수급'),
    m('MARKET', 'KOSPI', '시장 지수 > 코스피'),
    m('MARKET', 'NASDAQ', '시장 지수 > 나스닥'),
    m('MACRO', 'US10Y', '거시 경제 > 미국채 10년'),
    m('STOCK', '000660', '관심 종목 (국내) > SK하이닉스 (000660)'),
    m('STOCK_US', 'NVDA', '관심 종목 (미국) > 엔비디아 (NVDA)'),
    m('CUSTOM', 'CUSTOM_X', '사용자 지표 > 원화 나스닥'),
    m('FUN', 'WHAT_IF', '재미 > 그때 샀더라면'),
    m('BONDS', 'KR10Y', '채권 시장 > 국고채 10년'),
  ];

  it('처음 나온 순서대로, 국내·미국 종목은 하나, 재미는 뺌', () => {
    expect(buildDockTabs(ORDER).map((t) => t.id)).toEqual(['INVESTOR', 'MARKET', 'MACRO', 'STOCK', 'CUSTOM', 'BONDS']);
  });

  it('버튼은 그 분류의 첫 항목으로 이동, 이름 모르는 분류는 앞 2글자', () => {
    const tabs = buildDockTabs(ORDER);
    expect(tabs.find((t) => t.id === 'MARKET')?.target).toEqual({ categoryCode: 'MARKET', itemCode: 'KOSPI', symbol: 'KOSPI' });
    expect(tabs.find((t) => t.id === 'STOCK')?.target.itemCode).toBe('000660');
    expect(tabs.find((t) => t.id === 'BONDS')).toEqual({ id: 'BONDS', label: '채권', iconKey: 'OTHER', target: { categoryCode: 'BONDS', itemCode: 'KR10Y', symbol: 'KR10Y' } });
    expect(tabs.map((t) => t.label)).toEqual(['수급', '지수', '거시', '종목', '사용자', '채권']);
  });

  it('국내 종목이 없으면 미국 종목 첫 항목으로', () => {
    const tabs = buildDockTabs([m('STOCK_US', 'NVDA', '관심 종목 (미국) > 엔비디아 (NVDA)')]);
    expect(tabs).toEqual([{ id: 'STOCK', label: '종목', iconKey: 'STOCK', target: { categoryCode: 'STOCK_US', itemCode: 'NVDA', symbol: 'NVDA' } }]);
  });
});
