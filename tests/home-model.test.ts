/**
 * 전체 요약(HomeSummary, 한국장·미국장 TODO 125): 계산·표기
 */

import { describe, it, expect } from './harness.ts';
import {
  buildDayFlow,
  flowSentence,
  formatFlow,
  formatQuoteChange,
  formatSummaryValue,
  formatCurrencyCompact,
  formatCurrencyDetail,
  formatQuoteValue,
  indexNav,
  isTempleMenuActive,
  isUsTime,
  policySpreads,
  rangePosition,
  recentForeignNets,
  sessionRatio,
  sharedFlowScale,
  summarizeSeries,
  templeCountText,
} from '../src/components/home/homeModel.ts';

describe('금액 표기 (기존 HomeDashboard 와 같은 결과)', () => {
  it('간단 표기', () => {
    expect(formatCurrencyCompact(0)).toBe('0원');
    expect(formatCurrencyCompact(NaN)).toBe('0원');
    expect(formatCurrencyCompact(-219.8e12)).toBe('-219.8조원');
    expect(formatCurrencyCompact(2580e8)).toBe('+2,580억원');
    expect(formatCurrencyCompact(1.6e12)).toBe('+1.6조원');
  });
  it('상세 표기', () => {
    expect(formatCurrencyDetail(0)).toBe('0원');
    expect(formatCurrencyDetail(NaN)).toBe('0원');
    expect(formatCurrencyDetail(1e12 + 1e8)).toBe('+1조 1억원');
    expect(formatCurrencyDetail(-12.34e12)).toBe('-12조 3,400억원');
    expect(formatCurrencyDetail(5e7)).toBe('+1억원');
  });
  it('지표별 값 표기', () => {
    expect(formatQuoteValue(1384.4, 'USDKRW')).toBe('1,384원');
    expect(formatQuoteValue(151.234, 'USDJPY')).toBe('151.23엔');
    expect(formatQuoteValue(4.2, 'US10Y')).toBe('4.200%');
    expect(formatQuoteValue(2.95, 'KR_BOND_3Y')).toBe('2.950%');
    expect(formatQuoteValue(71.456, 'WTI')).toBe('$71.46');
    expect(formatQuoteValue(2650.5, 'GOLD')).toBe('$2,650.50');
    expect(formatQuoteValue(2612.456, 'KOSPI')).toBe('2,612.46');
  });
});

describe('지수·거시 요약 (전일·30일 등락, 기존 계산과 같음)', () => {
  const pts = (vals: number[]) => vals.map((v, i) => ({ date: `202611${String(i + 1).padStart(2, '0')}`, value: v }));
  it('전일 대비와 30개 전 대비', () => {
    const vals = Array.from({ length: 35 }, (_, i) => 100 + i);
    const q = summarizeSeries(pts(vals), { code: 'KOSPI', title: '코스피' })!;
    expect(q.value).toBe(134);
    expect(q.change).toBe(1);
    expect(Math.round(q.changePct * 1000) / 1000).toBe(0.752);
    // 최근 30개 첫 값 105
    expect(q.change30D).toBe(29);
    expect(q.sparkline.length).toBe(30);
    expect(q.date).toBe('20261135');
  });
  it('값이 하나면 변화 0', () => {
    const q = summarizeSeries(pts([50]), { code: 'GOLD', title: '금' })!;
    expect(q.change).toBe(0);
    expect(q.changePct).toBe(0);
    expect(q.change30D).toBe(0);
  });
  it('없으면 null, 이전 값 0 이면 % 는 0', () => {
    expect(summarizeSeries([], { code: 'X', title: 'X' })).toBeNull();
    expect(summarizeSeries(pts([0, 5]), { code: 'X', title: 'X' })!.changePct).toBe(0);
  });
  it('음수 값은 절댓값 기준 % (거시 규칙)', () => {
    const q = summarizeSeries(pts([-2, -1]), { code: 'X', title: 'X' })!;
    expect(q.changePct).toBe(50);
  });
});

describe('금리차', () => {
  it('세 가지, 값이 없으면 null', () => {
    const s = policySpreads({ RATE_KR: 2.5, RATE_US: 4.25, RATE_JP: 0.25 });
    expect(s.krUs).toBe(-1.75);
    expect(s.usJp).toBe(4);
    expect(s.usEu).toBeNull();
  });
});

const slot = (time: string, f: number, o: number, p: number, index: number | null = 100, pension = 0) => ({
  sync_at: `2026-12-24 ${time}:00`,
  foreigner_net: f,
  institution_net: o,
  individual_net: p,
  financial_investment_net: 0,
  pension_fund_net: pension,
  index_close: index,
});

describe('누가 사고 팔았나 (TODO 125)', () => {
  it('정규장(09:00~15:40)만 그리고 합계는 마지막 집계', () => {
    const d = buildDayFlow({
      market_type: 'KOSPI',
      dt: '20261224',
      last_sync_at: '2026-12-24 20:06:03',
      index_prev_close: 99,
      items: [slot('08:00', 0, 0, 0, null), slot('09:00', 1, 2, -3), slot('15:40', 4, 5, -9, 101), slot('20:00', 6, 7, -13, 101, 2)],
    })!;
    expect(d.times).toEqual(['09:00', '15:40']);
    expect(d.index).toEqual([100, 101]);
    expect(d.rows.map((r) => r.values)).toEqual([[1, 4], [2, 5], [-3, -9]]);
    expect(d.rows.map((r) => r.total)).toEqual([6, 7, -13]);
    expect(d.pension).toEqual({ values: [0, 0], total: 2 });
    expect(d.prevClose).toBe(99);
    expect(d.lastSync).toBe('2026-12-24 20:06:03');
  });
  it('집계가 없으면 null, 장 시작 전이면 그릴 점 없음, 지수가 없는 칸은 null', () => {
    expect(buildDayFlow({ market_type: 'KOSPI', dt: '20261224', items: [] })).toBeNull();
    const before = buildDayFlow({ market_type: 'KOSPI', dt: '20261224', items: [slot('08:30', 1, 1, 1, null)] })!;
    expect(before.times).toEqual([]);
    expect(before.prevClose).toBeNull();
    expect(buildDayFlow({ market_type: 'KOSPI', dt: '20261224', items: [slot('09:05', 1, 1, 1, null)] })!.index).toEqual([null]);
  });
  it('아직 오지 않은 시간의 칸(서버가 마지막 값으로 채움)은 그리지 않고 합계에도 안 씀', () => {
    const filled = ['08:55', '09:00', '09:05', '09:10', '15:40', '20:00'].map((t) => slot(t, 5, -5, 0, 100, 1));
    const flow = (lastSync: string) => buildDayFlow({ market_type: 'KOSPI', dt: '20261224', last_sync_at: lastSync, items: filled });
    expect(flow('2026-12-24 09:06:02')!.times).toEqual(['09:00', '09:05']);
    expect(flow('2026-12-24 08:56:01')!.times).toEqual([]);
    expect(flow('2026-12-24 08:56:01')!.rows[0].total).toBe(5);
    expect(flow('2026-12-24 08:01:00')).toBeNull();
  });
  it('시각 → 정규장 안 위치', () => {
    expect(sessionRatio('09:00')).toBe(0);
    expect(sessionRatio('12:20')).toBe(0.5);
    expect(sessionRatio('15:40')).toBe(1);
  });
  it('세 줄이 같은 눈금을 쓰고 0을 포함', () => {
    expect(sharedFlowScale([[1, 4], [2, 5], [-3, -9]])).toEqual({ min: -9, max: 5 });
    expect(sharedFlowScale([[3, 4]])).toEqual({ min: 0, max: 4 });
    expect(sharedFlowScale([])).toEqual({ min: 0, max: 0 });
  });
  it('한 줄 요약', () => {
    const row = (label: string, total: number) => ({ label, total });
    expect(flowSentence([row('외국인', -1), row('기관', 2), row('개인', -1)])).toBe('기관이 사고 외국인과 개인이 팔았습니다');
    expect(flowSentence([row('외국인', 1), row('기관', 2)])).toBe('외국인과 기관이 샀습니다');
    expect(flowSentence([row('외국인', -1), row('기관', 0)])).toBe('외국인이 팔았습니다');
    expect(flowSentence([row('외국인', 0)])).toBe('아직 거래가 없습니다');
  });
  it('금액 표기: 1조 이상은 조, 아니면 억', () => {
    expect(formatFlow(1807799842558)).toBe('+1.81조');
    expect(formatFlow(-311042800856)).toBe('-3,110억');
    expect(formatFlow(999999999999)).toBe('+1.00조');
    expect(formatFlow(0)).toBe('0억');
  });
});

describe('외국인 최근 20일', () => {
  it('날짜순 마지막 20개와 합계', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({ dt: String(20261201 + i), foreigner_net: i + 1 })).reverse();
    const r = recentForeignNets(items)!;
    expect(r.items.length).toBe(20);
    expect(r.items[0]).toEqual({ date: '20261206', value: 6 });
    expect(r.total).toBe(310);
    expect(recentForeignNets([])).toBeNull();
  });
});

describe('전체 요약 값 표기', () => {
  it('환율은 소수 한 자리, 금리는 두 자리', () => {
    expect(formatSummaryValue(1334.24, 'USDKRW')).toBe('1,334.2원');
    expect(formatSummaryValue(5.028, 'US10Y')).toBe('5.03%');
    expect(formatSummaryValue(3646.7, 'GOLD')).toBe('$3,646.70');
    expect(formatSummaryValue(7430.9, 'SNP500')).toBe('7,430.90');
  });
  it('금리는 %p, 나머지는 %, 표기상 0이면 변동 없음', () => {
    expect(formatQuoteChange({ code: 'US10Y', change: -0.05, changePct: -1 })).toBe('▼ 0.05%p');
    expect(formatQuoteChange({ code: 'US10Y', change: 0.001, changePct: 0.02 })).toBe('변동 없음');
    expect(formatQuoteChange({ code: 'KOSPI', change: 22.99, changePct: 0.44 })).toBe('▲ 0.44%');
    expect(formatQuoteChange({ code: 'KOSPI', change: 0, changePct: 0 })).toBe('변동 없음');
  });
  it('최저·최고 사이 위치 (0~1)', () => {
    expect(rangePosition([10, 30, 15])).toEqual({ min: 10, max: 30, ratio: 0.25 });
    expect(rangePosition([5, 5])).toEqual({ min: 5, max: 5, ratio: 0.5 });
    expect(rangePosition([])).toBeNull();
  });
});

describe('지수 순서·이동', () => {
  it('21~08시는 미국장 시간', () => {
    expect(isUsTime(22)).toBe(true);
    expect(isUsTime(7)).toBe(true);
    expect(isUsTime(8)).toBe(false);
    expect(isUsTime(20)).toBe(false);
  });
  it('이동 목적지 (기존과 같음)', () => {
    expect(indexNav('SNP500')).toEqual({ item: 'S&P500', symbol: '^GSPC' });
    expect(indexNav('NASDAQ')).toEqual({ item: 'NASDAQ', symbol: '^IXIC' });
    expect(indexNav('KOSPI')).toEqual({ item: 'KOSPI', symbol: 'KOSPI' });
    expect(indexNav('SOX')).toEqual({ item: 'SOX', symbol: 'SOX' });
  });
});

describe('첫 페이지 주식 기도원 카드 (TODO 081)', () => {
  const tree = (catActive: boolean, itemActive: boolean | null) => [
    { category_code: 'HOME', is_active: true, items: [{ item_code: 'SUMMARY', is_active: true }] },
    {
      category_code: 'FUN',
      is_active: catActive,
      items: itemActive === null ? [{ item_code: 'VOTE', is_active: true }] : [{ item_code: 'TEMPLE', is_active: itemActive }],
    },
  ];
  it('FUN 분류와 TEMPLE 항목이 모두 켜져 있을 때만 보임', () => {
    expect(isTempleMenuActive(tree(true, true))).toBe(true);
    expect(isTempleMenuActive(tree(true, false))).toBe(false);
    expect(isTempleMenuActive(tree(false, true))).toBe(false);
    expect(isTempleMenuActive(tree(true, null))).toBe(false);
    expect(isTempleMenuActive([])).toBe(false);
  });
  it('인원 줄 (TODO 101 세계 하나): 전체 인원, 2관이 열리면 표시, 꺼져 있거나 없으면 null', () => {
    expect(templeCountText({ total: 7, instances: 1, enabled: true })).toBe('지금 7명 기도 중');
    expect(templeCountText({ total: 0, instances: 0, enabled: true })).toBe('지금 0명 기도 중');
    expect(templeCountText({ total: 130, instances: 2, enabled: true })).toBe('지금 130명 기도 중 · 2관 운영 중');
    expect(templeCountText({ total: 7, instances: 1, enabled: false })).toBe(null);
    expect(templeCountText(null)).toBe(null);
  });

});
