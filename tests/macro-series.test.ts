/**
 * 거시 경제 묶음 화면 (물가·고용, TODO 022): 기간 → 시작일, 값·변화 표기, 그래프 행 합치기
 */
import { describe, it, expect } from './harness.ts';
import { chartRows, formatChange, formatSeriesValue, periodStart, refLabel, changeNote, displayPoint, monthLabel, latestRef, inflationPairs, pairSymbols, diffFromPrevious, formatPointDiff, formatCardChange, gapNote } from '../src/components/views/macroSeriesModel.ts';
import type { MacroSeries } from '../src/api/types.ts';

const s = (over: Partial<MacroSeries> = {}): MacroSeries => ({
  symbol: 'US_CPI',
  name: 'CPI',
  unit: '지수',
  transform: 'yoy',
  source: 'FRED · CPIAUCSL',
  core: false,
  latest: null,
  points: [],
  ...over,
});

describe('묶음 화면: 기간 → 시작일', () => {
  it('N년 전 같은 날', () => {
    expect(periodStart(5, '2026-11-26')).toBe('20211126');
    expect(periodStart(1, '2026-03-01')).toBe('20250301');
  });
  it('전체는 1900년부터', () => {
    expect(periodStart(null, '2026-11-26')).toBe('19000101');
  });
});

describe('묶음 화면: 표기', () => {
  it('물가 전년 대비 %', () => {
    expect(formatChange(s(), 3.05)).toBe('+3.05%');
    expect(formatChange(s(), -0.4)).toBe('-0.40%');
    expect(formatChange(s(), null)).toBe('-');
  });
  it('비농업 고용 전월 대비 천 명', () => {
    const nfp = s({ symbol: 'US_NFP', unit: '천 명', transform: 'mom_diff' });
    expect(formatChange(nfp, 165)).toBe('+16.5만 명');
    expect(formatChange(nfp, -68.5)).toBe('-6.9만 명');
    expect(formatSeriesValue(nfp, 159293)).toBe('1억 5,929만 명');
  });
  it('실업률·청구건수 값 그대로', () => {
    expect(formatSeriesValue(s({ symbol: 'US_UNRATE', unit: '%', transform: 'level' }), 4.1)).toBe('4.1%');
    expect(formatSeriesValue(s({ symbol: 'US_ICSA', unit: '건', transform: 'level' }), 189000)).toBe('18.9만 건');
    expect(formatSeriesValue(s(), 337.476)).toBe('337.48');
  });
  it('기준월·기준일', () => {
    expect(refLabel('20261001', 'M')).toBe('2026.10');
    expect(refLabel('20261121', 'W')).toBe('2026.11.21');
  });
  it('변화 설명', () => {
    expect(changeNote(s())).toBe('전년 같은 달 대비');
    expect(changeNote(s({ transform: 'mom_diff' }))).toBe('전월 대비');
    expect(changeNote(s({ symbol: 'US_UNRATE', unit: '%', transform: 'level' }))).toBe('전월 대비');
    expect(changeNote(s({ symbol: 'US_ICSA', unit: '건', transform: 'level' }))).toBe('전주 대비');
  });
  it('실업률·청구건수 직전 대비 (TODO 024)', () => {
    const un = s({ symbol: 'US_UNRATE', unit: '%', transform: 'level' });
    expect(formatChange(un, -0.1)).toBe('▼0.1%p');
    expect(formatChange(un, 0.2)).toBe('▲0.2%p');
    expect(formatChange(un, 0)).toBe('0.0%p');
    const ic = s({ symbol: 'US_ICSA', unit: '건', transform: 'level' });
    expect(formatChange(ic, -12000)).toBe('▼1.2만');
    expect(formatChange(ic, 3500)).toBe('▲3,500');
    expect(formatChange(ic, null)).toBe('-');
  });
  it('대체 표시용 달 이름', () => {
    expect(monthLabel('20260901')).toBe('9월');
    expect(monthLabel('20261201')).toBe('12월');
  });
});

describe('묶음 화면: 그래프 행', () => {
  it('날짜별로 계열 값을 합침 (없는 값은 null)', () => {
    const cpi = s({ points: [{ date: '20260901', value: 1, change: 3.0 }, { date: '20261001', value: 1, change: null }] });
    const core = s({ symbol: 'US_CORE_CPI', points: [{ date: '20260901', value: 1, change: 2.8 }] });
    expect(chartRows([cpi, core], 'change')).toEqual([
      { date: '20260901', US_CPI: 3.0, US_CORE_CPI: 2.8 },
      { date: '20261001', US_CPI: null, US_CORE_CPI: null },
    ]);
  });
  it('값 기준 (실업률)', () => {
    const un = s({ symbol: 'US_UNRATE', transform: 'level', points: [{ date: '20261001', value: 4.1, change: null }] });
    expect(chartRows([un], 'value')).toEqual([{ date: '20261001', US_UNRATE: 4.1 }]);
  });
});

describe('묶음 화면: 크게 보여 줄 값 (TODO 024)', () => {
  const pts = [
    { date: '20260801', value: 335, change: 3.5 },
    { date: '20260901', value: 336.3, change: 3.72 },
    { date: '20261001', value: 337.48, change: null },
  ];
  it('최근 값에 변화가 없으면 변화가 있는 가장 최근 달로 (대체 표시)', () => {
    const d = displayPoint(s({ latest: pts[2], points: pts }));
    expect(d.point?.date).toBe('20260901');
    expect(d.fallback).toBe(true);
    expect(d.skipped?.date).toBe('20261001');
  });
  it('최근 값에 변화가 있으면 그대로', () => {
    const d = displayPoint(s({ latest: pts[1], points: pts.slice(0, 2) }));
    expect(d.point?.date).toBe('20260901');
    expect(d.fallback).toBe(false);
    expect(d.skipped).toBe(null);
  });
  it('데이터가 없으면 null', () => {
    expect(displayPoint(s()).point).toBe(null);
  });
  it('묶음의 최근 기준월', () => {
    expect(latestRef([s({ latest: pts[2] }), s({ latest: pts[1] }), s()])).toBe('2026.10');
    expect(latestRef([s()])).toBe(null);
  });
});

describe('물가 지표: 일반·근원 묶음 (034)', () => {
  const cpi = s({ symbol: 'US_CPI', name: 'CPI' });
  const coreCpi = s({ symbol: 'US_CORE_CPI', name: '근원 CPI', core: true });
  const pce = s({ symbol: 'US_PCE', name: 'PCE 물가' });
  const corePce = s({ symbol: 'US_CORE_PCE', name: '근원 PCE', core: true });
  const ppi = s({ symbol: 'US_PPI', name: 'PPI (최종수요)' });
  const corePpi = s({ symbol: 'US_CORE_PPI', name: '근원 PPI', core: true });

  it('CPI·PCE·PPI 세 묶음, 백엔드 순서대로', () => {
    const pairs = inflationPairs([cpi, coreCpi, pce, corePce, ppi, corePpi]);
    expect(pairs.map((p) => p.key)).toEqual(['CPI', 'PCE', 'PPI']);
    expect(pairs[1].main?.name).toBe('PCE 물가');
    expect(pairs[1].core?.name).toBe('근원 PCE');
    expect(pairSymbols(pairs[2])).toEqual(['US_PPI', 'US_CORE_PPI']);
  });
  it('근원이 먼저 와도 같은 묶음', () => {
    const pairs = inflationPairs([coreCpi, cpi]);
    expect(pairs.length).toBe(1);
    expect(pairs[0].main?.symbol).toBe('US_CPI');
    expect(pairs[0].core?.symbol).toBe('US_CORE_CPI');
  });
  it('짝이 없으면 한쪽만', () => {
    const pairs = inflationPairs([cpi, corePce]);
    expect(pairs.map((p) => p.key)).toEqual(['CPI', 'PCE']);
    expect(pairs[0].core).toBe(null);
    expect(pairs[1].main).toBe(null);
    expect(pairSymbols(pairs[1])).toEqual(['US_CORE_PCE']);
  });
  it('계열이 없으면 빈 목록', () => {
    expect(inflationPairs([]).length).toBe(0);
  });
});

describe('물가 지표: 이전 값과의 차이 (TODO 127)', () => {
  const withPoints = (points: MacroSeries['points']) => s({ points, latest: points.at(-1) ?? null });
  const p = (date: string, change: number | null) => ({ date, value: 1, change });

  it('바로 앞 달과의 차이 (%p, 소수 둘째 자리)', () => {
    expect(diffFromPrevious(withPoints([p('20261001', 3.9), p('20261101', 3.75)]))).toEqual({ diff: -0.15, prevDate: '20261001', gap: false });
  });
  it('해가 바뀌어도 바로 앞 달', () => {
    expect(diffFromPrevious(withPoints([p('20261201', 3.0), p('20270101', 3.2)]))).toEqual({ diff: 0.2, prevDate: '20261201', gap: false });
  });
  it('앞 달 값이 없으면 그 전 달과 비교하고 gap 표시', () => {
    expect(diffFromPrevious(withPoints([p('20260901', 3.72), p('20261001', null), p('20261101', 3.73)]))).toEqual({ diff: 0.01, prevDate: '20260901', gap: true });
  });
  it('최근 달에 값이 없으면 화면에 보이는 달을 기준으로 비교', () => {
    expect(diffFromPrevious(withPoints([p('20260801', 3.35), p('20260901', 3.72), p('20261001', null)]))).toEqual({ diff: 0.37, prevDate: '20260801', gap: false });
  });
  it('비교할 값이 없으면 null', () => {
    expect(diffFromPrevious(withPoints([p('20261101', 3.73)]))).toBe(null);
    expect(diffFromPrevious(s())).toBe(null);
  });
  it('앞 달이 비어 더 앞 달과 비교한 묶음만 안내', () => {
    const gapped = [p('20260901', 3.72), p('20261001', null), p('20261101', 3.73)];
    const full = [p('20261001', 3.9), p('20261101', 3.75)];
    const cpi = withPoints(gapped);
    const coreCpi = { ...withPoints(gapped), symbol: 'US_CORE_CPI', core: true };
    const pce = { ...withPoints(full), symbol: 'US_PCE' };
    expect(gapNote([cpi, coreCpi, pce])).toBe('CPI는 9월과 비교');
    expect(gapNote([coreCpi, pce])).toBe('CPI는 9월과 비교');
    expect(gapNote([pce])).toBe(null);
  });
  it('차이 표기', () => {
    expect(formatPointDiff(0.01)).toBe('▲0.01%p');
    expect(formatPointDiff(-0.15)).toBe('▼0.15%p');
    expect(formatPointDiff(0)).toBe('0.00%p');
  });
});

describe('고용 지표: 카드의 직전 대비 (TODO 127)', () => {
  const ic = s({ symbol: 'US_ICSA', unit: '건', transform: 'level' });
  it('변화가 없으면 변동 없음', () => {
    expect(formatCardChange(ic, 0)).toBe('변동 없음');
    expect(formatCardChange(s({ symbol: 'US_UNRATE', unit: '%', transform: 'level' }), 0)).toBe('변동 없음');
  });
  it('변화가 있으면 기존 표기', () => {
    expect(formatCardChange(ic, -14000)).toBe('▼1.4만');
    expect(formatCardChange(ic, null)).toBe('-');
  });
});
