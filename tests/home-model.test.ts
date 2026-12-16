/**
 * 전체 요약(HomeSummary): 계산·표기는 기존 HomeDashboard 와 같은 결과, 그림용 비율, 기준금리 표 정렬
 */

import { describe, it, expect } from './harness.ts';
import {
  changeIntensity,
  flowBars,
  formatCurrencyCompact,
  formatCurrencyDetail,
  formatQuoteValue,
  indexNav,
  indexOrder,
  isTempleMenuActive,
  isUsTime,
  policySpreads,
  rateRows,
  summarizeForeignCum,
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

describe('외국인 2년 누적', () => {
  it('날짜 순으로 정렬해 최근·전주 차이·30주 차이', () => {
    const items = [3, 1, 2].map((k) => ({ dt: `2026110${k}`, foreigner_cum_net: k * 100 }));
    const f = summarizeForeignCum(items)!;
    expect(f.latestCum).toBe(300);
    expect(f.weeklyDiff).toBe(100);
    expect(f.diff30).toBe(200);
    expect(f.latestDate).toBe('20261103');
    expect(f.sparkline).toEqual([100, 200, 300]);
  });
  it('없으면 null', () => {
    expect(summarizeForeignCum([])).toBeNull();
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

describe('수급 막대 비율', () => {
  it('가장 큰 절댓값을 1로', () => {
    const bars = flowBars([
      { key: 'f', label: '외국인', value: 3200 },
      { key: 'i', label: '개인', value: -6400 },
    ]);
    expect(bars.map((b) => b.ratio)).toEqual([0.5, -1]);
  });
  it('모두 0이면 0', () => {
    expect(flowBars([{ key: 'f', label: '외국인', value: 0 }])[0].ratio).toBe(0);
  });
});

describe('등락 진하기 3단계', () => {
  it('|%| < 0.5 / < 1.5 / 그 이상', () => {
    expect(changeIntensity(0.2)).toBe(0);
    expect(changeIntensity(-0.8)).toBe(1);
    expect(changeIntensity(1.5)).toBe(2);
    expect(changeIntensity(NaN)).toBe(0);
  });
});

describe('기준금리 표', () => {
  it('높은 금리 순, 막대는 최고 금리 대비 비율', () => {
    const rows = rateRows([
      { item: 'JP', value: 1.25 },
      { item: 'US', value: 4 },
      { item: 'KR', value: 3 },
    ]);
    expect(rows.map((r) => r.item)).toEqual(['US', 'KR', 'JP']);
    expect(rows.map((r) => r.ratio)).toEqual([1, 0.75, 0.3125]);
  });
  it('값이 없는 나라는 빼고, 음수 금리는 막대 0', () => {
    const rows = rateRows([
      { item: 'A', value: undefined },
      { item: 'B', value: -0.1 },
      { item: 'C', value: 2 },
    ]);
    expect(rows.map((r) => [r.item, r.ratio])).toEqual([['C', 1], ['B', 0]]);
  });
  it('모두 0이거나 비면 비율 0', () => {
    expect(rateRows([{ item: 'A', value: 0 }])[0].ratio).toBe(0);
    expect(rateRows([])).toEqual([]);
  });
});

describe('지수 순서·이동', () => {
  it('자동은 21~08시 미국 먼저', () => {
    expect(isUsTime(22)).toBe(true);
    expect(isUsTime(7)).toBe(true);
    expect(isUsTime(8)).toBe(false);
    expect(indexOrder('AUTO', 10)).toEqual(['KOSPI', 'KOSDAQ', 'NASDAQ', 'SNP500']);
    expect(indexOrder('AUTO', 23)).toEqual(['NASDAQ', 'SNP500', 'KOSPI', 'KOSDAQ']);
    expect(indexOrder('KR', 23)).toEqual(['KOSPI', 'KOSDAQ', 'NASDAQ', 'SNP500']);
    expect(indexOrder('US', 10)).toEqual(['NASDAQ', 'SNP500', 'KOSPI', 'KOSDAQ']);
  });
  it('이동 목적지 (기존과 같음)', () => {
    expect(indexNav('SNP500')).toEqual({ item: 'S&P500', symbol: '^GSPC' });
    expect(indexNav('NASDAQ')).toEqual({ item: 'NASDAQ', symbol: '^IXIC' });
    expect(indexNav('KOSPI')).toEqual({ item: 'KOSPI', symbol: 'KOSPI' });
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
