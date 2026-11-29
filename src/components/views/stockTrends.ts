// 국내 종목 투자자·프로그램·공매도·신용·대차 패널의 탭 정의와 숫자 표기 (순수 함수, tests/stock-trends.test.ts)
import type { StockDailyTrend } from '../../api/types';
import { INVESTOR_FLOW_SUBJECTS, type InvestorFlowSubjectKey } from '../../constants/investor.ts';

export type TrendField = Exclude<keyof StockDailyTrend, 'stock_code' | 'date'>;
// net: 순매수(부호), qty: 수량(주), amount: 금액(원), rate: 소수 비율(0.5046 = 50.46%)
export type TrendValueKind = 'net' | 'qty' | 'amount' | 'rate';
export type TrendTabKey = 'investor' | 'program' | 'short' | 'credit' | 'lending';

export interface TrendColumn {
  key: TrendField;
  label: string;
  kind: TrendValueKind;
}

export interface TrendSeries extends TrendColumn {
  color: { light: string; dark: string };
}

export interface TrendTab {
  key: TrendTabKey;
  label: string;
  // 차트 제목 옆 한 줄 안내 (단위·공개 시점)
  note: string;
  // bar: 하루 흐름(0 기준 막대), line: 잔고(값 범위에 맞춘 눈금, 0부터 그리면 변화가 안 보임)
  chartType: 'bar' | 'line';
  chart: TrendSeries[];
  columns: TrendColumn[];
}

// 수급 화면과 같은 주체 색을 그대로 씀 (외국인 노랑 · 개인 초록 · 기관 파랑 · 연기금 빨강)
const subjectColor = (key: InvestorFlowSubjectKey) => INVESTOR_FLOW_SUBJECTS.find((s) => s.key === key)!.color;
const YELLOW = subjectColor('foreigner');
const GREEN = subjectColor('individual');
const BLUE = subjectColor('institution');
const RED = subjectColor('pension_fund');

export const TREND_TABS: TrendTab[] = [
  {
    key: 'investor',
    label: '투자자',
    note: '순매수 수량 (주) · 당일 값은 장 마감 뒤 확정',
    chartType: 'bar',
    chart: [
      { key: 'foreigner_net', label: '외국인', kind: 'net', color: YELLOW },
      { key: 'individual_net', label: '개인', kind: 'net', color: GREEN },
      { key: 'institution_net', label: '기관', kind: 'net', color: BLUE },
      { key: 'pension_net', label: '연기금', kind: 'net', color: RED },
    ],
    columns: [
      { key: 'foreigner_net', label: '외국인', kind: 'net' },
      { key: 'individual_net', label: '개인', kind: 'net' },
      { key: 'institution_net', label: '기관', kind: 'net' },
      { key: 'pension_net', label: '연기금', kind: 'net' },
      { key: 'other_corp_net', label: '기타법인', kind: 'net' },
      { key: 'foreigner_holding_qty', label: '외국인 보유', kind: 'qty' },
      { key: 'foreigner_holding_rate', label: '외국인 보유율', kind: 'rate' },
    ],
  },
  {
    key: 'program',
    label: '프로그램',
    note: '프로그램 순매수 수량 (주, KRX 기준)',
    chartType: 'bar',
    chart: [
      { key: 'program_arbitrage_net', label: '차익', kind: 'net', color: BLUE },
      { key: 'program_non_arbitrage_net', label: '비차익', kind: 'net', color: YELLOW },
    ],
    columns: [
      { key: 'program_arbitrage_net', label: '차익', kind: 'net' },
      { key: 'program_non_arbitrage_net', label: '비차익', kind: 'net' },
    ],
  },
  {
    key: 'short',
    label: '공매도',
    note: '공매도 수량 (주) · 비중은 전체 거래량 대비',
    chartType: 'bar',
    chart: [{ key: 'short_volume', label: '공매도 수량', kind: 'qty', color: RED }],
    columns: [
      { key: 'short_volume', label: '수량', kind: 'qty' },
      { key: 'short_amount', label: '금액', kind: 'amount' },
      { key: 'short_volume_rate', label: '수량 비중', kind: 'rate' },
    ],
  },
  {
    key: 'credit',
    label: '신용',
    note: '신용융자 잔고 (주) · 다음 거래일 아침에 공개',
    chartType: 'line',
    chart: [{ key: 'margin_balance_qty', label: '신용융자 잔고', kind: 'qty', color: BLUE }],
    columns: [
      { key: 'margin_new_qty', label: '융자 신규', kind: 'qty' },
      { key: 'margin_return_qty', label: '융자 상환', kind: 'qty' },
      { key: 'margin_balance_qty', label: '융자 잔고', kind: 'qty' },
      { key: 'margin_balance_rate', label: '잔고율', kind: 'rate' },
      { key: 'stock_loan_balance_qty', label: '대주 잔고', kind: 'qty' },
    ],
  },
  {
    key: 'lending',
    label: '대차',
    note: '대차 잔고 (주) · 공매도 대기 물량의 참고 지표',
    chartType: 'line',
    chart: [{ key: 'lending_balance_qty', label: '대차 잔고', kind: 'qty', color: GREEN }],
    columns: [
      { key: 'lending_execution_qty', label: '체결', kind: 'qty' },
      { key: 'lending_repayment_qty', label: '상환', kind: 'qty' },
      { key: 'lending_balance_qty', label: '잔고', kind: 'qty' },
      { key: 'lending_balance_amount', label: '잔고 금액', kind: 'amount' },
    ],
  },
];

const withCommas = (v: number) => Math.round(v).toLocaleString('en-US');

// 10 미만은 소수 한 자리(2.5), 그 이상은 반올림 정수에 쉼표(6,100)
const scaled = (v: number) => (v < 10 ? String(Number(v.toFixed(1))) : withCommas(v));

/** 축 눈금용 짧은 표기: 950, -2.5만, 6,100만, 2.5억, 3.4조 */
export function formatCompactKo(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${sign}${scaled(abs / 1e12)}조`;
  if (abs >= 1e8) return `${sign}${scaled(abs / 1e8)}억`;
  if (abs >= 1e4) return `${sign}${scaled(abs / 1e4)}만`;
  return `${sign}${withCommas(abs)}`;
}

/** 표·툴팁 값 (null 은 아직 공개 전 → "-") */
export function formatTrendValue(value: number | null, kind: TrendValueKind): string {
  if (value == null || !Number.isFinite(value)) return '-';
  if (kind === 'rate') {
    // DB 값은 정확한 소수(0.032150)라 부동소수 오차(321.4999…)를 걷어 내고 반올림
    const bp = Math.round(Number((value * 10000).toPrecision(12)));
    return `${(bp / 100).toFixed(2)}%`;
  }
  if (kind === 'amount') {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(1)}조원`;
    if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(1)}억원`;
    if (abs >= 1e4) return `${sign}${withCommas(abs / 1e4)}만원`;
    return `${sign}${withCommas(abs)}원`;
  }
  if (kind === 'net' && value > 0) return `+${withCommas(value)}`;
  return withCommas(value);
}

/** 표에 보여 줄 최근 n일 (최신순, 원본은 그대로) */
export function latestTrendRows(rows: StockDailyTrend[], n: number): StockDailyTrend[] {
  return rows.slice(-n).reverse();
}

/** 탭의 열 중 하나라도 값이 있는 날이 있으면 true */
export function tabHasData(rows: StockDailyTrend[], tab: TrendTab): boolean {
  return rows.some((r) => tab.columns.some((c) => r[c.key] != null));
}
