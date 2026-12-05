/**
 * 국내 종목 투자자·프로그램·공매도·신용·대차 패널 (순수 함수: 탭 정의·숫자 표기·최근 N일)
 */

import { describe, it, expect } from './harness.ts';
import {
  TREND_TABS,
  formatTrendValue,
  formatCompactKo,
  latestTrendRows,
  tabHasData,
} from '../src/components/views/stockTrends.ts';
import type { StockDailyTrend } from '../src/api/types.ts';

const empty: Omit<StockDailyTrend, 'stock_code' | 'date'> = {
  individual_net: null,
  foreigner_net: null,
  institution_net: null,
  other_corp_net: null,
  pension_net: null,
  foreigner_holding_qty: null,
  foreigner_holding_rate: null,
  program_arbitrage_net: null,
  program_non_arbitrage_net: null,
  short_volume: null,
  short_amount: null,
  short_volume_rate: null,
  margin_new_qty: null,
  margin_return_qty: null,
  margin_balance_qty: null,
  margin_balance_rate: null,
  stock_loan_balance_qty: null,
  lending_execution_qty: null,
  lending_repayment_qty: null,
  lending_balance_qty: null,
  lending_balance_amount: null,
};
const row = (date: string, over: Partial<StockDailyTrend> = {}): StockDailyTrend => ({ stock_code: '005930', date, ...empty, ...over });

describe('종목별 일별 데이터: 탭 정의', () => {
  it('탭 다섯 개가 토스 데이터 순서대로', () => {
    expect(TREND_TABS.map((t) => t.key)).toEqual(['investor', 'program', 'short', 'credit', 'lending']);
    expect(TREND_TABS.map((t) => t.label)).toEqual(['투자자', '프로그램', '공매도', '신용', '대차']);
  });

  it('탭마다 차트 계열이 있고 모두 표 열에도 있음', () => {
    for (const tab of TREND_TABS) {
      expect(tab.chart.length > 0).toBe(true);
      const tableKeys = tab.columns.map((c) => c.key);
      for (const s of tab.chart) expect(tableKeys).toContain(s.key);
    }
  });

  it('API의 데이터 열 21개를 표에서 빠짐없이 보여 줌', () => {
    const shown = new Set(TREND_TABS.flatMap((t) => t.columns.map((c) => c.key)));
    expect([...shown].sort()).toEqual(Object.keys(empty).sort());
  });

  it('흐름(순매수·공매도 수량)은 막대, 잔고(신용·대차)는 자동 눈금 선 차트', () => {
    const type = Object.fromEntries(TREND_TABS.map((t) => [t.key, t.chartType]));
    expect(type).toEqual({ investor: 'bar', program: 'bar', short: 'bar', credit: 'line', lending: 'line' });
  });

  it('투자자 탭 색은 수급 화면의 주체 색과 같음 (외국인 노랑, 개인 초록, 기관 파랑, 연기금 빨강)', () => {
    const investor = TREND_TABS[0];
    const color = (k: string) => investor.chart.find((s) => s.key === k)?.color.dark;
    expect(color('foreigner_net')).toBe('#FACC15');
    expect(color('individual_net')).toBe('#4ADE80');
    expect(color('institution_net')).toBe('#60A5FA');
    expect(color('pension_net')).toBe('#F87171');
  });
});

describe('종목별 일별 데이터: 숫자 표기', () => {
  it('null 은 "-" (0과 구분)', () => {
    expect(formatTrendValue(null, 'net')).toBe('-');
    expect(formatTrendValue(null, 'rate')).toBe('-');
    expect(formatTrendValue(0, 'net')).toBe('0');
  });

  it('순매수는 부호와 천 단위 쉼표', () => {
    expect(formatTrendValue(3400, 'net')).toBe('+3,400');
    expect(formatTrendValue(-1200, 'net')).toBe('-1,200');
  });

  it('수량은 쉼표만, 금액은 억·조 단위 원', () => {
    expect(formatTrendValue(3012345678, 'qty')).toBe('3,012,345,678');
    expect(formatTrendValue(8512000000, 'amount')).toBe('85.1억원');
    expect(formatTrendValue(3416000000000, 'amount')).toBe('3.4조원');
    expect(formatTrendValue(52000000, 'amount')).toBe('5,200만원');
    expect(formatTrendValue(9000, 'amount')).toBe('9,000원');
  });

  it('비율은 소수 → % 두 자리', () => {
    expect(formatTrendValue(0.5046, 'rate')).toBe('50.46%');
    expect(formatTrendValue(0.03215, 'rate')).toBe('3.22%');
    expect(formatTrendValue(0.0042, 'rate')).toBe('0.42%');
  });

  it('축 눈금용 짧은 표기 (만·억·조)', () => {
    expect(formatCompactKo(0)).toBe('0');
    expect(formatCompactKo(950)).toBe('950');
    expect(formatCompactKo(-25000)).toBe('-2.5만');
    expect(formatCompactKo(1_200_000)).toBe('120만');
    expect(formatCompactKo(61_000_000)).toBe('6,100만');
    expect(formatCompactKo(250_000_000)).toBe('2.5억');
    expect(formatCompactKo(3_416_000_000_000)).toBe('3.4조');
  });
});

describe('종목별 일별 데이터: 표·빈 상태', () => {
  const rows = [row('20240301', { foreigner_net: 1 }), row('20240304', { foreigner_net: 2 }), row('20240305', { short_volume: 5 })];

  it('최근 N일을 최신순으로', () => {
    expect(latestTrendRows(rows, 2).map((r) => r.date)).toEqual(['20240305', '20240304']);
    expect(latestTrendRows(rows, 20).map((r) => r.date)).toEqual(['20240305', '20240304', '20240301']);
    expect(latestTrendRows([], 20)).toEqual([]);
  });

  it('최근 N일은 원본 배열을 바꾸지 않음', () => {
    latestTrendRows(rows, 2);
    expect(rows.map((r) => r.date)).toEqual(['20240301', '20240304', '20240305']);
  });

  it('탭의 열이 모두 null 이면 그 탭은 데이터 없음 (예: 신용은 T+1 이라 아직 비어 있음)', () => {
    const byKey = (k: string) => TREND_TABS.find((t) => t.key === k)!;
    expect(tabHasData(rows, byKey('investor'))).toBe(true);
    expect(tabHasData(rows, byKey('short'))).toBe(true);
    expect(tabHasData(rows, byKey('credit'))).toBe(false);
    expect(tabHasData([], byKey('investor'))).toBe(false);
  });
});
