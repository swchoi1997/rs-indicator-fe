// '그때 샀더라면' 계산 (TODO 053). 순수 함수, tests/what-if-model.test.ts
// 날짜는 백엔드 일봉과 같은 'YYYYMMDD'. 금액은 원화. 배당·수수료·세금은 계산하지 않는다.

export interface PricePoint {
  date: string; // YYYYMMDD
  close: number;
}

export type WhatIfCurrency = 'KRW' | 'USD';

export interface WhatIfAsset {
  key: string; // 주소 ?asset= 값
  label: string;
  kind: 'INDEX' | 'MACRO' | 'STOCK';
  code: string; // API 에 넘길 코드
  currency: WhatIfCurrency;
}

// 고정 자산 (국내 추적 종목은 화면에서 /stocks 목록으로 덧붙임)
export const BASE_ASSETS: WhatIfAsset[] = [
  { key: 'KOSPI', label: '코스피', kind: 'INDEX', code: 'KOSPI', currency: 'KRW' },
  { key: 'KOSDAQ', label: '코스닥', kind: 'INDEX', code: 'KOSDAQ', currency: 'KRW' },
  { key: 'NASDAQ', label: '나스닥', kind: 'INDEX', code: 'NASDAQ', currency: 'USD' },
  { key: 'SP500', label: 'S&P500', kind: 'INDEX', code: 'S&P500', currency: 'USD' },
  { key: 'GOLD', label: '금', kind: 'MACRO', code: 'GOLD', currency: 'USD' },
  { key: 'USD', label: '달러', kind: 'MACRO', code: 'USDKRW', currency: 'KRW' },
];

export const stockAssetKey = (code: string) => `STOCK_${code}`;

export const DEFAULT_ASSET_KEY = 'KOSPI';
export const DEFAULT_AMOUNT = 1_000_000;
export const DEFAULT_DEPOSIT_RATE = 3.0; // 연 %
export const MAX_AMOUNT = 1_000_000_000_000; // 1조 원

const DAY_MS = 24 * 60 * 60 * 1000;

const ymdToUtc = (ymd: string): number =>
  Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));

export const daysBetween = (fromYmd: string, toYmd: string): number => Math.round((ymdToUtc(toYmd) - ymdToUtc(fromYmd)) / DAY_MS);

/** 'YYYY-MM-DD' ↔ 'YYYYMMDD' */
export const isoToYmd = (iso: string) => iso.replace(/-/g, '');
export const ymdToIso = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;

/** 날짜 오름차순, 값이 없거나 0 이하인 점은 버림 */
export function cleanSeries(points: { date: string; close?: number | null; value?: number | null }[]): PricePoint[] {
  return points
    .map((p) => ({ date: p.date, close: Number(p.close ?? p.value) }))
    .filter((p) => /^\d{8}$/.test(p.date) && Number.isFinite(p.close) && p.close > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * 달러 가격을 원화로: 같은 날 원/달러 종가, 없으면 그 전 가장 가까운 날 값.
 * 그 전 환율이 하나도 없는 날은 버림. 두 목록 모두 날짜 오름차순이어야 한다.
 */
export function toKrw(series: PricePoint[], fx: PricePoint[]): PricePoint[] {
  const out: PricePoint[] = [];
  let j = -1;
  for (const p of series) {
    while (j + 1 < fx.length && fx[j + 1].date <= p.date) j += 1;
    if (j >= 0) out.push({ date: p.date, close: p.close * fx[j].close });
  }
  return out;
}

/** 고른 날짜 당일, 휴장이면 그 다음 거래일의 위치. 데이터보다 이르면 'before', 늦으면 'after' */
export function snapBuyIndex(series: PricePoint[], buyYmd: string): number | 'before' | 'after' | 'empty' {
  if (series.length === 0) return 'empty';
  if (buyYmd < series[0].date) return 'before';
  const idx = series.findIndex((p) => p.date >= buyYmd);
  return idx < 0 ? 'after' : idx;
}

/** 최대 낙폭 (%, 0 이하). 값 목록이 비면 0 */
export function maxDrawdownPct(values: number[]): number {
  let peak = -Infinity;
  let worst = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    if (peak > 0) worst = Math.min(worst, (v / peak - 1) * 100);
  }
  return worst;
}

/** 연평균 수익률 (%). 30일 미만이면 의미가 없어 null */
export function cagrPct(start: number, end: number, days: number): number | null {
  if (days < 30 || start <= 0 || end <= 0) return null;
  return ((end / start) ** (365.25 / days) - 1) * 100;
}

/** 예금 (연 복리, 남은 기간은 그 비율만큼) */
export function depositValue(amount: number, annualRatePct: number, days: number): number {
  return amount * (1 + annualRatePct / 100) ** (days / 365.25);
}

export interface WhatIfResult {
  buyDate: string; // 실제로 산 거래일
  buyPrice: number; // 원화
  lastDate: string;
  lastPrice: number;
  units: number;
  finalValue: number;
  profit: number;
  returnPct: number;
  cagrPct: number | null;
  mddPct: number;
  days: number;
  values: PricePoint[]; // 날짜별 평가금액 (close = 원화 평가금액)
}

export type WhatIfOutcome =
  | { ok: true; result: WhatIfResult }
  | { ok: false; reason: 'empty' | 'before' | 'after' | 'today'; firstDate?: string; lastDate?: string };

/** 원화 가격 목록 + 산 날짜 + 금액 → 결과 */
export function computeWhatIf(series: PricePoint[], buyYmd: string, amount: number): WhatIfOutcome {
  const idx = snapBuyIndex(series, buyYmd);
  if (idx === 'empty') return { ok: false, reason: 'empty' };
  const firstDate = series[0].date;
  const lastDate = series[series.length - 1].date;
  if (idx === 'before') return { ok: false, reason: 'before', firstDate, lastDate };
  if (idx === 'after') return { ok: false, reason: 'after', firstDate, lastDate };
  if (idx === series.length - 1) return { ok: false, reason: 'today', firstDate, lastDate };

  const buy = series[idx];
  const units = amount / buy.close;
  const values = series.slice(idx).map((p) => ({ date: p.date, close: units * p.close }));
  const last = series[series.length - 1];
  const finalValue = units * last.close;
  const days = daysBetween(buy.date, last.date);
  return {
    ok: true,
    result: {
      buyDate: buy.date,
      buyPrice: buy.close,
      lastDate: last.date,
      lastPrice: last.close,
      units,
      finalValue,
      profit: finalValue - amount,
      returnPct: (finalValue / amount - 1) * 100,
      cagrPct: cagrPct(amount, finalValue, days),
      mddPct: maxDrawdownPct(values.map((v) => v.close)),
      days,
      values,
    },
  };
}

/** 같은 기간(산 날 ~ 마지막 날)에 다른 원화 가격 목록에 넣었을 때 평가금액. 그 기간 데이터가 없으면 null */
export function valueOverSamePeriod(series: PricePoint[], buyYmd: string, endYmd: string, amount: number): number | null {
  const idx = snapBuyIndex(series, buyYmd);
  if (typeof idx !== 'number') return null;
  let end = -1;
  for (let k = series.length - 1; k >= idx; k -= 1) {
    if (series[k].date <= endYmd) {
      end = k;
      break;
    }
  }
  if (end < 0) return null;
  return (amount / series[idx].close) * series[end].close;
}

/** 주소 쿼리 → 입력값 (잘못된 값은 기본값) */
export interface WhatIfQuery {
  asset: string;
  date: string | null; // YYYY-MM-DD
  amount: number;
  rate: number;
}

export function parseWhatIfQuery(search: string): WhatIfQuery {
  const params = new URLSearchParams(search);
  const asset = (params.get('asset') || DEFAULT_ASSET_KEY).toUpperCase();
  const rawDate = params.get('date');
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
  const amountNum = Number(params.get('amount'));
  const amount = Number.isFinite(amountNum) && amountNum > 0 && amountNum <= MAX_AMOUNT ? Math.round(amountNum) : DEFAULT_AMOUNT;
  const rateNum = Number(params.get('rate'));
  const rate = params.has('rate') && Number.isFinite(rateNum) && rateNum >= 0 && rateNum <= 30 ? rateNum : DEFAULT_DEPOSIT_RATE;
  return { asset, date, amount, rate };
}

export function buildWhatIfQuery(q: { asset: string; date: string; amount: number; rate: number }): string {
  const params = new URLSearchParams({ asset: q.asset, date: q.date, amount: String(q.amount) });
  if (q.rate !== DEFAULT_DEPOSIT_RATE) params.set('rate', String(q.rate));
  return `?${params.toString()}`;
}
