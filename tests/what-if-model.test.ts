/**
 * '그때 샀더라면' 계산 (TODO 053)
 */

import { describe, it, expect } from './harness.ts';
import {
  buildWhatIfQuery,
  cagrPct,
  cleanSeries,
  computeWhatIf,
  depositValue,
  maxDrawdownPct,
  parseWhatIfQuery,
  snapBuyIndex,
  toKrw,
  valueOverSamePeriod,
} from '../src/components/fun/whatIfModel.ts';

const S = [
  { date: '20240102', close: 100 },
  { date: '20240103', close: 120 },
  { date: '20240105', close: 90 },
  { date: '20240108', close: 150 },
];

describe('whatIf: 날짜 맞추기', () => {
  it('당일·다음 거래일·범위 밖', () => {
    expect(snapBuyIndex(S, '20240102')).toBe(0);
    expect(snapBuyIndex(S, '20240104')).toBe(2); // 휴장 → 다음 거래일
    expect(snapBuyIndex(S, '20231231')).toBe('before');
    expect(snapBuyIndex(S, '20240109')).toBe('after');
    expect(snapBuyIndex([], '20240102')).toBe('empty');
  });
});

describe('whatIf: 계산', () => {
  it('평가금액·수익률·최대 낙폭', () => {
    const out = computeWhatIf(S, '20240102', 1_000_000);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const r = out.result;
    expect(r.buyDate).toBe('20240102');
    expect(r.finalValue).toBeCloseTo(1_500_000, 4);
    expect(r.returnPct).toBeCloseTo(50, 6);
    expect(r.profit).toBeCloseTo(500_000, 4);
    // 120 → 90: -25%
    expect(r.mddPct).toBeCloseTo(-25, 6);
    expect(r.days).toBe(6);
    expect(r.cagrPct).toBeNull(); // 30일 미만
    expect(r.values.length).toBe(4);
  });

  it('마지막 거래일에 사면 계산할 기간이 없음', () => {
    const out = computeWhatIf(S, '20240108', 1000);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe('today');
  });

  it('데이터보다 이른 날짜는 첫 날짜를 알려줌', () => {
    const out = computeWhatIf(S, '20200101', 1000);
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.reason).toBe('before');
      expect(out.firstDate).toBe('20240102');
    }
  });

  it('연평균 수익률: 1년 두 배 ≈ 100%, 예금 복리', () => {
    expect(cagrPct(100, 200, 365.25)!).toBeCloseTo(100, 6);
    expect(cagrPct(100, 121, 730.5)!).toBeCloseTo(10, 6);
    expect(depositValue(1000, 3, 365.25)).toBeCloseTo(1030, 6);
    expect(depositValue(1000, 0, 1000)).toBeCloseTo(1000, 6);
  });

  it('최대 낙폭: 오르기만 하면 0', () => {
    expect(maxDrawdownPct([1, 2, 3])).toBe(0);
    expect(maxDrawdownPct([])).toBe(0);
  });
});

describe('whatIf: 원화 환산·비교', () => {
  it('같은 날 환율, 없으면 그 전 환율, 그 전도 없으면 버림', () => {
    const usd = [
      { date: '20240101', close: 10 },
      { date: '20240103', close: 11 },
      { date: '20240104', close: 12 },
    ];
    const fx = [
      { date: '20240102', close: 1300 },
      { date: '20240104', close: 1400 },
    ];
    expect(toKrw(usd, fx)).toEqual([
      { date: '20240103', close: 11 * 1300 },
      { date: '20240104', close: 12 * 1400 },
    ]);
  });

  it('비교 자산은 같은 기간으로', () => {
    const gold = [
      { date: '20240102', close: 50 },
      { date: '20240108', close: 60 },
      { date: '20240110', close: 70 },
    ];
    expect(valueOverSamePeriod(gold, '20240102', '20240108', 1000)!).toBeCloseTo(1200, 6);
    expect(valueOverSamePeriod(gold, '20200101', '20240108', 1000)).toBeNull();
  });

  it('값이 없거나 0 이하인 점은 버리고 날짜순으로', () => {
    expect(
      cleanSeries([
        { date: '20240103', close: 2 },
        { date: '20240102', value: 1 },
        { date: '20240104', close: 0 },
        { date: 'bad', close: 3 },
      ]),
    ).toEqual([
      { date: '20240102', close: 1 },
      { date: '20240103', close: 2 },
    ]);
  });
});

describe('whatIf: 주소 쿼리', () => {
  it('읽기·쓰기, 잘못된 값은 기본값', () => {
    expect(parseWhatIfQuery('?asset=nasdaq&date=2021-03-02&amount=5000000')).toEqual({ asset: 'NASDAQ', date: '2021-03-02', amount: 5_000_000, rate: 3 });
    expect(parseWhatIfQuery('?date=20210302&amount=-1&rate=99')).toEqual({ asset: 'KOSPI', date: null, amount: 1_000_000, rate: 3 });
    expect(buildWhatIfQuery({ asset: 'GOLD', date: '2022-01-03', amount: 100, rate: 3 })).toBe('?asset=GOLD&date=2022-01-03&amount=100');
    expect(buildWhatIfQuery({ asset: 'GOLD', date: '2022-01-03', amount: 100, rate: 4.5 })).toBe('?asset=GOLD&date=2022-01-03&amount=100&rate=4.5');
  });
});
