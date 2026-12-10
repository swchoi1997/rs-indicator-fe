// 차트 러너 게임 규칙 (TODO 062 → 064). 순수 함수, tests/runner-model.test.ts
// 고른 지표·구간의 일봉이 진짜 3D 캔들이 된다. 몸통(시가~종가)은 발판, 꼬리(고가·저가)는 가는 기둥.
// 3D 좌표: x = 날짜 방향, y = 위, z = 옆. 바닥은 y = 0.

export interface OhlcPoint {
  date: string; // YYYYMMDD
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface RunnerAsset {
  key: string;
  label: string;
  kind: 'INDEX' | 'MACRO';
  code: string; // API 코드
  nav: { category: string; item: string; symbol: string }; // 차트 화면
}

export const RUNNER_ASSETS: RunnerAsset[] = [
  { key: 'KOSPI', label: '코스피', kind: 'INDEX', code: 'KOSPI', nav: { category: 'MARKET', item: 'KOSPI', symbol: 'KOSPI' } },
  { key: 'KOSDAQ', label: '코스닥', kind: 'INDEX', code: 'KOSDAQ', nav: { category: 'MARKET', item: 'KOSDAQ', symbol: 'KOSDAQ' } },
  { key: 'NASDAQ', label: '나스닥', kind: 'INDEX', code: 'NASDAQ', nav: { category: 'MARKET', item: 'NASDAQ', symbol: '^IXIC' } },
  { key: 'SP500', label: 'S&P500', kind: 'INDEX', code: 'S&P500', nav: { category: 'MARKET', item: 'S&P500', symbol: '^GSPC' } },
  { key: 'GOLD', label: '금', kind: 'MACRO', code: 'GOLD', nav: { category: 'MACRO', item: 'GOLD', symbol: 'GOLD' } },
  { key: 'USDKRW', label: '원/달러', kind: 'MACRO', code: 'USDKRW', nav: { category: 'MACRO', item: 'USDKRW', symbol: 'USDKRW' } },
];

export interface NamedWindow {
  key: string;
  label: string;
  desc: string;
  start?: string; // YYYYMMDD, 없으면 '최근'
  end?: string;
}

// 데이터가 2016년 무렵부터라 그 전 사건은 넣지 않는다
export const NAMED_WINDOWS: NamedWindow[] = [
  { key: 'recent', label: '최근 120거래일', desc: '가장 최근 시장 흐름' },
  { key: 'trade-war-2018', label: '2018 미중 무역전쟁', desc: '관세 공방 속 하락장', start: '20180601', end: '20181231' },
  { key: 'covid-2020', label: '코로나 폭락과 반등', desc: '역대급 급락 뒤 V자 반등', start: '20200201', end: '20200831' },
  { key: 'liquidity-2021', label: '2021 유동성 랠리', desc: '돈이 풀린 상승장', start: '20201101', end: '20210630' },
  { key: 'rate-hike-2022', label: '2022 금리 인상 하락장', desc: '긴축이 만든 긴 하락', start: '20220101', end: '20221031' },
  { key: 'aug-2024', label: '2024 8월 급락', desc: '하루 만의 폭락과 회복', start: '20240601', end: '20241130' },
];

export const CUSTOM_LENGTH = 120; // 직접 고르기 맵 길이 (거래일)
export const MIN_CELLS = 30; // 이보다 짧은 구간은 맵으로 쓰지 않음
const COVER_SLACK_DAYS = 10; // 구간 시작 직후 며칠 데이터가 없어도(연휴) 덮은 것으로 봄

// 캔들 크기 (3D 단위)
export const CANDLE_PITCH = 1.8; // 캔들 사이 x 간격
export const BODY_W = 1.5; // 몸통 너비 (x). 사이 틈 0.3 < 개미 폭 0.4 라 걸어서 건널 수 있음
export const BODY_D = 3; // 몸통 깊이 (z): 옆으로 걸을 공간
export const WICK_W = 0.15; // 꼬리 굵기
export const MIN_BODY_H = 0.25; // 도지처럼 얇은 몸통의 최소 두께
export const BASE_Y = 1.2; // 구간 최저가 높이 (바닥 위). 개미가 캔들 밑으로 지나갈 수 있음
const HEIGHT_RATIO = 0.25; // 기본: 전체 높이 ≈ 맵 길이의 1/4 (차트처럼 보이게)

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const pos = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** API 일봉 → OHLC. 시가·고가·저가가 없으면 종가로 채우고, 고가·저가는 몸통을 감싸게 맞춘다 */
export function cleanOhlc(
  rows: { date: string; open?: number | null; high?: number | null; low?: number | null; close?: number | null; value?: number | null }[],
): OhlcPoint[] {
  const out: OhlcPoint[] = [];
  for (const r of rows) {
    const close = pos(r.close ?? r.value);
    if (!/^\d{8}$/.test(r.date) || close === null) continue;
    const open = pos(r.open) ?? close;
    const high = Math.max(pos(r.high) ?? close, open, close);
    const low = Math.min(pos(r.low) ?? close, open, close);
    out.push({ date: r.date, open, high, low, close });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const ymdPlusDays = (ymd: string, days: number): string => {
  const t = Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) + days * 86_400_000;
  const d = new Date(t);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
};

/** 이름 붙은 구간 (데이터가 구간을 덮지 못하거나 너무 짧으면 null). 목록은 날짜 오름차순 */
export function namedWindow<T extends { date: string }>(series: T[], w: NamedWindow): T[] | null {
  if (series.length === 0) return null;
  if (!w.start || !w.end) {
    const out = series.slice(-CUSTOM_LENGTH);
    return out.length >= MIN_CELLS ? out : null;
  }
  const first = series[0].date;
  const lastDate = series[series.length - 1].date;
  if (first > ymdPlusDays(w.start, COVER_SLACK_DAYS) || lastDate < w.end) return null;
  const out = series.filter((p) => p.date >= w.start! && p.date <= w.end!);
  return out.length >= MIN_CELLS ? out : null;
}

/** 이 데이터로 고를 수 있는 이름 붙은 구간 */
export const availableWindows = <T extends { date: string }>(series: T[]): NamedWindow[] =>
  NAMED_WINDOWS.filter((w) => namedWindow(series, w) !== null);

/** 직접 고른 시작 날짜부터 120거래일. 남은 날이 모자라면 시작을 앞당기고 shifted=true */
export function customWindow<T extends { date: string }>(series: T[], startYmd: string): { points: T[]; shifted: boolean } | null {
  const idx = series.findIndex((p) => p.date >= startYmd);
  if (idx < 0) return null;
  const from = Math.max(0, Math.min(idx, series.length - CUSTOM_LENGTH));
  const points = series.slice(from, from + CUSTOM_LENGTH);
  if (points.length < MIN_CELLS) return null;
  return { points, shifted: from !== idx };
}

export interface Candle3D extends OhlcPoint {
  index: number;
  x: number; // 가운데 x
  up: boolean; // 종가 ≥ 시가
  changePct: number; // 전날 종가 대비 % (첫 캔들은 시가 대비)
  bodyBottom: number;
  bodyTop: number; // 밟는 면
  wickLow: number;
  wickHigh: number;
}

export interface CandleMap3D {
  candles: Candle3D[];
  scale: number; // 가격 1당 높이
  scaled: boolean; // 오르막 때문에 기본보다 납작하게 줄였는지
  maxClimb: number; // 이웃 몸통 윗면 사이 가장 큰 오르막 (3D 단위)
  maxClimbIndex: number; // 그 오르막으로 올라서는 캔들
  length: number; // x 전체 길이
}

/**
 * 일봉 → 3D 캔들. 높이 = BASE_Y + (가격 − 구간 최저가) × scale.
 * scale 은 기본값(차트처럼)에서 시작해, 이웃 몸통 윗면 사이 오르막이 climbLimit 를 넘으면 그만큼 줄인다.
 * 그래서 어떤 맵이든 모아 뛰기로 끝까지 올라갈 수 있다.
 */
export function buildCandles(points: OhlcPoint[], climbLimit: number): CandleMap3D {
  const n = points.length;
  if (n === 0) return { candles: [], scale: 1, scaled: false, maxClimb: 0, maxClimbIndex: -1, length: 0 };
  const lo = Math.min(...points.map((p) => p.low));
  const hi = Math.max(...points.map((p) => p.high));
  const range = hi - lo || hi * 0.01 || 1;
  const length = n * CANDLE_PITCH;
  let scale = (length * HEIGHT_RATIO) / range;

  // 가장 큰 오르막 (가격 단위): 다음 몸통 윗면 − 이번 몸통 윗면
  let maxRise = 0;
  let maxRiseIdx = -1;
  for (let i = 1; i < n; i++) {
    const rise = Math.max(points[i].open, points[i].close) - Math.max(points[i - 1].open, points[i - 1].close);
    if (rise > maxRise) {
      maxRise = rise;
      maxRiseIdx = i;
    }
  }
  const scaled = maxRise * scale > climbLimit;
  if (scaled) scale = climbLimit / maxRise;

  const y = (price: number) => round(BASE_Y + (price - lo) * scale, 4);
  const candles = points.map((p, i): Candle3D => {
    const bodyTop = y(Math.max(p.open, p.close));
    const bodyBottom = Math.min(y(Math.min(p.open, p.close)), round(bodyTop - MIN_BODY_H, 4));
    const prevClose = i === 0 ? p.open : points[i - 1].close;
    return {
      ...p,
      index: i,
      x: round((i + 0.5) * CANDLE_PITCH, 4),
      up: p.close >= p.open,
      changePct: round((p.close / prevClose - 1) * 100, 2),
      bodyBottom,
      bodyTop,
      wickLow: Math.min(y(p.low), bodyBottom),
      wickHigh: Math.max(y(p.high), bodyTop),
    };
  });
  return { candles, scale, scaled, maxClimb: round(maxRise * scale, 4), maxClimbIndex: maxRiseIdx, length };
}

/** 가장 큰 오르막의 가격 상승률 % (미리보기 표시용) */
export function maxClimbPct(points: OhlcPoint[], index: number): number {
  if (index <= 0 || index >= points.length) return 0;
  const prev = Math.max(points[index - 1].open, points[index - 1].close);
  return round((Math.max(points[index].open, points[index].close) / prev - 1) * 100, 1);
}

export interface RunRecord {
  timeMs: number;
  falls: number;
}

/** a 가 b 보다 좋은 기록인가 (빠를수록, 같으면 덜 떨어질수록) */
export const isBetterRecord = (a: RunRecord, b: RunRecord | null): boolean =>
  !b || a.timeMs < b.timeMs || (a.timeMs === b.timeMs && a.falls < b.falls);

/** 밀리초 → 'm:ss.d' */
export function formatTime(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 100)); // 0.1초 단위
  const m = Math.floor(t / 600);
  const s = Math.floor((t % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${t % 10}`;
}

export interface WindowSummary {
  startDate: string;
  endDate: string;
  totalPct: number; // 처음 → 끝 (종가)
  maxDrawdownPct: number; // 가장 높았던 곳 → 그 뒤 가장 낮은 곳
  maxRisePct: number; // 가장 낮았던 곳 → 그 뒤 가장 높은 곳
}

export function windowSummary(points: { date: string; close: number }[]): WindowSummary {
  let peak = points[0].close;
  let trough = points[0].close;
  let mdd = 0;
  let rise = 0;
  for (const p of points) {
    peak = Math.max(peak, p.close);
    trough = Math.min(trough, p.close);
    mdd = Math.min(mdd, p.close / peak - 1);
    rise = Math.max(rise, p.close / trough - 1);
  }
  return {
    startDate: points[0].date,
    endDate: points[points.length - 1].date,
    totalPct: round((points[points.length - 1].close / points[0].close - 1) * 100, 1),
    maxDrawdownPct: round(mdd * 100, 1),
    maxRisePct: round(rise * 100, 1),
  };
}
