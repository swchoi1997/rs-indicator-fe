/**
 * 주식 기도원 지표 회랑 (TODO 101 C): 메뉴 트리 → 판 목록(분류·순서·16개 제한), 자리 배치(두 벽·분류 표지), 응답 → 판 값, 작은 그래프 좌표
 */

import { describe, it, expect } from './harness.ts';
import {
  PANEL_MAX,
  axisText,
  buildPanelList,
  dotDate,
  flowCumView,
  flowHistoryView,
  flowTodayView,
  groupView,
  indexView,
  macroSection,
  macroView,
  normalize,
  planSlots,
  policyView,
  quoteChangeText,
  signSpot,
  sparkBars,
  sparkLine,
  type MenuTreeLike,
  type PanelSection,
} from '../src/components/fun/temple/templeIndicators.ts';
import { PANEL_SLOTS } from '../src/components/fun/temple/templeWorld.ts';

const item = (item_code: string, item_name: string, target_type: string, target_symbol: string, is_active = true) => ({ item_code, item_name, target_type, target_symbol, is_active });

/** 운영 메뉴 (2026-12-12) */
const PROD_TREE: MenuTreeLike[] = [
  {
    category_code: 'INVESTOR',
    is_active: true,
    items: [
      item('INVESTOR_CUM', '주체별 누적 수급', 'INVESTOR_NET', 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION'),
      item('INVESTOR_DAILY_NET', '주체별 순매수 (1일)', 'MARKET_INVESTOR', 'ALL'),
      item('INVESTOR_NET', '주체별 수급 이력', 'INVESTOR_NET', 'ALL'),
    ],
  },
  {
    category_code: 'MACRO',
    is_active: true,
    items: [
      item('US10Y', '미국채 10년물 금리', 'MACRO_INDICATOR', 'US10Y'),
      item('KR_BOND_3Y', '한국 국고채 3년물 금리', 'MACRO_INDICATOR', 'KR_BOND_3Y'),
      item('GOLD', '금 선물 (GOLD)', 'MACRO_INDICATOR', 'GOLD'),
      item('WTI', 'WTI 유가 선물', 'MACRO_INDICATOR', 'WTI'),
      item('USDKRW', '원/달러 환율', 'MACRO_INDICATOR', 'USDKRW'),
      item('USDJPY', '달러/엔 환율', 'MACRO_INDICATOR', 'USDJPY'),
      item('POLICY_RATES', '주요국 기준금리 비교', 'MACRO_POLICY_RATES', 'ALL'),
      item('INFLATION', '물가 지표', 'MACRO_SERIES_GROUP', 'INFLATION'),
      item('EMPLOYMENT', '고용 지표', 'MACRO_SERIES_GROUP', 'EMPLOYMENT'),
    ],
  },
  {
    category_code: 'MARKET',
    is_active: true,
    items: [
      item('KOSPI', '코스피', 'MARKET_INDEX', 'KOSPI'),
      item('KOSDAQ', '코스닥', 'MARKET_INDEX', 'KOSDAQ'),
      item('NASDAQ', '나스닥', 'MARKET_INDEX', '^IXIC'),
      item('S&P500', 'S&P500', 'MARKET_INDEX', '^GSPC'),
      item('SOX', '필라델피아 반도체', 'MARKET_INDEX', 'SOX'),
      item('VIX', 'VIX 변동성 지수', 'MARKET_INDEX', 'VIX'),
    ],
  },
  { category_code: 'STOCK', is_active: true, items: [item('TRACKED_STOCKS', '관심 종목 리스트', 'STOCK', 'ALL')] },
  { category_code: 'FUN', is_active: true, items: [item('TEMPLE', '주식 기도원', 'FUN_TEMPLE', 'TEMPLE')] },
];

describe('지표 회랑 판 목록 (메뉴 트리)', () => {
  it('운영 메뉴 → 14개, 분류 순서 금리·환율·원자재·시장·경제·수급, 방 지수 4개 빠짐', () => {
    const { panels, dropped } = buildPanelList(PROD_TREE);
    expect(dropped.length).toBe(0);
    expect(panels.map((p) => p.key)).toEqual([
      'US10Y',
      'KR_BOND_3Y',
      'POLICY_RATES',
      'USDKRW',
      'USDJPY',
      'GOLD',
      'WTI',
      'SOX',
      'VIX',
      'INFLATION',
      'EMPLOYMENT',
      'INVESTOR_CUM',
      'INVESTOR_DAILY_NET',
      'INVESTOR_NET',
    ]);
    expect(panels.map((p) => p.section).join(',')).toBe('금리,금리,금리,환율,환율,원자재,원자재,시장,시장,경제,경제,수급,수급,수급');
    expect(panels.find((p) => p.key === 'INVESTOR_CUM')?.kind).toBe('flowCum');
    expect(panels.find((p) => p.key === 'INVESTOR_DAILY_NET')?.kind).toBe('flowToday');
    expect(panels.find((p) => p.key === 'INVESTOR_NET')?.kind).toBe('flowHistory');
    expect(panels.find((p) => p.key === 'POLICY_RATES')?.kind).toBe('policy');
    expect(panels.find((p) => p.key === 'SOX')?.nav).toEqual({ category: 'MARKET', item: 'SOX', symbol: 'SOX' });
    expect(panels.find((p) => p.key === 'US10Y')?.title).toBe('미국채 10년');
  });
  it('꺼진 분류·항목은 빠지고, 모르는 거시 지표는 이름 그대로 분류를 추정', () => {
    const tree: MenuTreeLike[] = [
      { category_code: 'MACRO', is_active: true, items: [item('US10Y', 'a', 'MACRO_INDICATOR', 'US10Y', false), item('EURUSD', '유로/달러', 'MACRO_INDICATOR', 'EURUSD'), item('COPPER', '구리', 'MACRO_INDICATOR', 'COPPER')] },
      { category_code: 'MARKET', is_active: false, items: [item('SOX', 'SOX', 'MARKET_INDEX', 'SOX')] },
    ];
    const { panels } = buildPanelList(tree);
    expect(panels.map((p) => `${p.key}:${p.section}:${p.title}`)).toEqual(['EURUSD:환율:유로/달러', 'COPPER:원자재:구리']);
    expect(macroSection('JP10Y')).toBe('금리');
    expect(macroSection('CPI_X')).toBe('경제');
  });
  it('16개를 넘으면 뒤는 dropped (분류 순서로 정렬한 뒤)', () => {
    const many = Array.from({ length: 20 }, (_, i) => item(`M${i}`, `지표 ${i}`, 'MACRO_INDICATOR', `X${i}`));
    const { panels, dropped } = buildPanelList([{ category_code: 'MACRO', is_active: true, items: many }]);
    expect(PANEL_MAX).toBe(16);
    expect(panels.length).toBe(16);
    expect(dropped.map((d) => d.key)).toEqual(['M16', 'M17', 'M18', 'M19']);
  });
});

describe('지표 회랑 자리 배치', () => {
  const secs = (list: PanelSection[]) => list.map((section) => ({ section }));
  it('운영 14개: 서쪽 금리·환율·원자재 7개, 동쪽 시장·경제·수급 7개, 입구(앞마당) 쪽부터', () => {
    const { panels } = buildPanelList(PROD_TREE);
    const { slots, signs } = planSlots(panels);
    expect(slots.length).toBe(14);
    expect(new Set(slots).size).toBe(14);
    // 서쪽 0..7 (z 큰 쪽 = 7 이 입구), 동쪽 8..15
    expect(slots.slice(0, 7).every((s) => s < 8)).toBe(true);
    expect(slots.slice(7).every((s) => s >= 8)).toBe(true);
    expect(slots[0]).toBe(7);
    expect(slots[7]).toBe(15);
    expect(signs.map((s) => s.section).join(',')).toBe('금리,환율,원자재,시장,경제,수급');
    // 남는 칸 하나는 첫 분류 사이에
    expect(slots.slice(0, 3)).toEqual([7, 6, 5]);
    expect(slots[3]).toBe(3);
  });
  it('입구 쪽 칸이 정말 앞마당 쪽 (z 가 가장 큼)', () => {
    const zs = PANEL_SLOTS.slice(0, 8).map((s) => s.z);
    expect(Math.max(...zs)).toBe(PANEL_SLOTS[7].z);
    expect(PANEL_SLOTS[0].x < 0 && PANEL_SLOTS[8].x > 0).toBe(true);
  });
  it('한 분류가 8칸보다 크면 순서대로 8개씩 (벽을 넘어감)', () => {
    const { slots, signs } = planSlots(secs(Array.from({ length: 12 }, () => '금리' as PanelSection)));
    expect(slots.slice(0, 8)).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
    expect(slots.slice(8)).toEqual([15, 14, 13, 12]);
    expect(signs.length).toBe(2);
  });
  it('16개 가득: 빈칸 없이', () => {
    const list = secs([...Array(8).fill('금리'), ...Array(8).fill('수급')] as PanelSection[]);
    const { slots } = planSlots(list);
    expect([...slots].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i));
  });
  it('분류 표지는 그 판들 가운데 위, 같은 벽', () => {
    const spot = signSpot({ section: '금리', first: 7, last: 5 });
    expect(spot.x).toBe(PANEL_SLOTS[7].x);
    expect(spot.nx).toBe(PANEL_SLOTS[7].nx);
    expect(Math.abs(spot.z - (PANEL_SLOTS[7].z + PANEL_SLOTS[5].z) / 2) < 1e-9).toBe(true);
    expect(spot.y > PANEL_SLOTS[7].y + PANEL_SLOTS[7].h / 2).toBe(true);
  });
});

describe('지표 회랑 판 값', () => {
  it('거시 지표: 첫 화면과 같은 값 표기 + 등락', () => {
    const st = macroView(
      [
        { symbol: 'USDKRW', period_type: 'D', date: '20261210', value: 1300, close: 1300 },
        { symbol: 'USDKRW', period_type: 'D', date: '20261211', value: 1326, close: 1326 },
      ],
      'USDKRW',
      '원',
    );
    expect(st.status).toBe('ok');
    if (st.status !== 'ok') return;
    expect(st.view.value).toBe('1,326원');
    expect(st.view.change).toBe(26);
    expect(st.view.changeText).toBe('▲ 2.00%  +26.00원');
    expect(st.view.date).toBe('2026.12.11');
    expect(st.view.series.length).toBe(2);
    expect(st.view.unit).toBe('');
    expect(macroView([], 'USDKRW').status).toBe('empty');
  });
  it('지수: 종가, 하락은 ▼', () => {
    const st = indexView(
      [
        { index_code: 'VIX', period_type: 'D', date: '20261210', close: 20 },
        { index_code: 'VIX', period_type: 'D', date: '20261211', close: 18 },
      ],
      'VIX',
    );
    if (st.status !== 'ok') throw new Error('ok 여야 함');
    expect(st.view.change).toBe(-2);
    expect(st.view.changeText.startsWith('▼ 10.00%')).toBe(true);
    expect(quoteChangeText(0, 0)).toBe('변동 없음');
  });
  it('기준금리: 미국 값 + 다른 나라 줄', () => {
    const st = policyView({
      latest_rates: { RATE_US: { symbol: 'RATE_US', date: '20261209', value: 4 }, RATE_KR: { symbol: 'RATE_KR', date: '20261209', value: 3.25 } },
      timeline: [
        { date: '20261208', RATE_US: 4.25 },
        { date: '20261209', RATE_US: 4 },
      ],
    });
    if (st.status !== 'ok') throw new Error('ok 여야 함');
    expect(st.view.value).toBe('4.00%');
    expect(st.view.sub).toBe('한국 3.25%');
    expect(st.view.change).toBe(-0.25);
    expect(policyView({ latest_rates: {}, timeline: [] }).status).toBe('empty');
  });
  it('물가 묶음: 대표 = 미국 CPI 전년비, 아래 줄 = 근원 CPI', () => {
    const st = groupView(
      {
        group: 'INFLATION',
        title: '물가 지표',
        series: [
          { symbol: 'US_CPI', name: 'CPI', unit: '지수', transform: 'yoy', source: 'FRED', core: false, latest: { date: '20261101', value: 337, change: 3.73 }, points: [{ date: '20261001', value: 336, change: 3.5 }, { date: '20261101', value: 337, change: 3.73 }] },
          { symbol: 'US_CORE_CPI', name: '근원 CPI', unit: '지수', transform: 'yoy', source: 'FRED', core: true, latest: { date: '20261101', value: 340, change: 2.93 }, points: [{ date: '20261101', value: 340, change: 2.93 }] },
        ],
      },
      'INFLATION',
    );
    if (st.status !== 'ok') throw new Error('ok 여야 함');
    expect(st.view.value).toBe('+3.73%');
    expect(st.view.label).toBe('CPI 전년비');
    expect(st.view.sub).toBe('근원 CPI +2.93%');
    expect(st.view.date).toBe('2026.11');
    expect(st.view.series.map((p) => p.value)).toEqual([3.5, 3.73]);
    expect(st.view.series.map((p) => p.date)).toEqual(['202610', '202611']);
    expect(groupView({ group: 'X', title: 'x', series: [] }, 'X').status).toBe('empty');
  });
  it('수급: 누적·오늘·이력', () => {
    const cum = flowCumView([
      { dt: '20261210', market_type: 'KOSPI', period_type: 'D', foreigner_net: 0, foreigner_cum_net: 1e12, institution_net: 0, institution_cum_net: -2e12, individual_net: 0, individual_cum_net: 3e12, pension_fund_net: 0, pension_fund_cum_net: 0 },
      { dt: '20261211', market_type: 'KOSPI', period_type: 'D', foreigner_net: 0, foreigner_cum_net: 1.5e12, institution_net: 0, institution_cum_net: -2e12, individual_net: 0, individual_cum_net: 3e12, pension_fund_net: 0, pension_fund_cum_net: 0 },
    ]);
    if (cum.status !== 'ok') throw new Error('ok 여야 함');
    expect(cum.view.value).toBe('+1.5조원');
    expect(cum.view.change).toBe(0.5e12);
    expect(cum.view.sub).toBe('기관 -2.0조원 · 개인 +3.0조원');
    const today = flowTodayView({ market_type: 'KOSPI', dt: '20261211', items: [{ sync_at: '2026-12-11 15:30:00', foreigner_net: -2580e8, institution_net: 0, individual_net: 0, financial_investment_net: 0, pension_fund_net: 0 }] });
    if (today.status !== 'ok') throw new Error('ok 여야 함');
    expect(today.view.value).toBe('-2,580억원');
    expect(today.view.series[0].date).toBe('15:30');
    expect(flowTodayView({ market_type: 'KOSPI', dt: '20261211', items: [] }).status).toBe('empty');
    const hist = flowHistoryView([{ dt: '20261211', market_type: 'KOSPI', period_type: 'D', foreigner_net: 1e11 }]);
    if (hist.status !== 'ok') throw new Error('ok 여야 함');
    expect(hist.view.spark).toBe('bars');
    expect(hist.view.changeText).toBe('▲ 순매수');
    expect(flowHistoryView([]).status).toBe('empty');
  });
  it('날짜·축 표기', () => {
    expect(dotDate('20261211')).toBe('2026.12.11');
    expect(dotDate('2026-12-11')).toBe('2026.12.11');
    expect(dotDate('202611')).toBe('2026.11');
    expect(dotDate('15:30')).toBe('15:30');
    expect(axisText(1325.98, '')).toBe('1,326');
    expect(axisText(4.123, '%')).toBe('4.12%');
    expect(axisText(-2.5e12, 'money')).toBe('-2.5조원');
  });
});

describe('지표 회랑 작은 그래프', () => {
  it('선: 왼쪽→오른쪽, 큰 값이 위', () => {
    const out: number[] = [];
    expect(sparkLine([1, 3, 2], 10, 20, 100, 50, out)).toBe(3);
    expect(out).toEqual([10, 70, 60, 20, 110, 45]);
  });
  it('선: 값이 모두 같으면 가운데, 하나면 가운데 점', () => {
    const out: number[] = [];
    sparkLine([5, 5], 0, 0, 10, 10, out);
    expect(out).toEqual([0, 5, 10, 5]);
    sparkLine([5], 0, 0, 10, 10, out);
    expect(out).toEqual([5, 5]);
    expect(normalize([]).t(3)).toBe(0.5);
  });
  it('막대: 0 선 위·아래, 부호', () => {
    const out: number[] = [];
    const zeroY = sparkBars([2, -2], 0, 0, 100, 40, out);
    expect(zeroY).toBe(20);
    expect(out.length).toBe(10);
    expect(out[1]).toBe(0); // 양수 막대는 0 선 위로
    expect(out[3]).toBe(20);
    expect(out[4]).toBe(1);
    expect(out[6]).toBe(20); // 음수 막대는 0 선에서 아래로
    expect(out[9]).toBe(-1);
  });
  it('같은 배열을 다시 씀 (그리기마다 새 배열 없음)', () => {
    const out: number[] = [];
    sparkLine([1, 2, 3, 4], 0, 0, 1, 1, out);
    sparkLine([1, 2], 0, 0, 1, 1, out);
    expect(out.length).toBe(4);
  });
});
