// 거시 경제 묶음 화면 (물가 지표 · 고용 지표, TODO 022): 기간 → 시작일, 값·변화 표기, 그래프 행 (순수 함수)
// 변화량(전년 대비 %, 전월 대비 증감)은 백엔드가 계산해 보냄 (app/domains/macro/series_groups.py)
import type { MacroSeries, MacroSeriesPoint } from '../../api/types';

export const GROUP_PERIODS: { label: string; years: number | null }[] = [
  { label: '1년', years: 1 },
  { label: '3년', years: 3 },
  { label: '5년', years: 5 },
  { label: '10년', years: 10 },
  { label: '20년', years: 20 },
  { label: '전체', years: null },
];
export const DEFAULT_GROUP_YEARS = 5;

/** today(YYYY-MM-DD) 기준 N년 전 같은 날 YYYYMMDD (전체는 19000101) */
export function periodStart(years: number | null, today: string): string {
  if (years === null) return '19000101';
  const [y, m, d] = today.split('-');
  return `${Number(y) - years}${m}${d === '29' && m === '02' ? '28' : d}`;
}

const signed = (v: number, text: string) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${text}`;

/** 사람 수(명) → '1억 5,929만 명' / '16.5만 명' */
const koreanCount = (n: number, unit: string): string => {
  const abs = Math.abs(n);
  if (abs >= 1e8) {
    const eok = Math.floor(abs / 1e8);
    const man = Math.round((abs % 1e8) / 1e4);
    return `${eok}억${man ? ` ${man.toLocaleString('ko-KR')}만` : ''} ${unit}`;
  }
  // 소수 첫째 자리 반올림 (천 단위 정수로 반올림해 6.85만이 6.8로 내려가지 않게)
  if (abs >= 1e4) return `${String(Math.round(abs / 1e3) / 10)}만 ${unit}`;
  return `${abs.toLocaleString('ko-KR')} ${unit}`;
};

const arrow = (v: number) => (v > 0 ? '▲' : v < 0 ? '▼' : '');

/** 그래프·카드의 변화 값 (yoy: %, mom_diff: 증감 인원, level: 직전 대비 %p / 건) */
export function formatChange(s: MacroSeries, change: number | null): string {
  if (change === null) return '-';
  if (s.transform === 'level') {
    if (s.unit === '%') return `${arrow(change)}${Math.abs(change).toFixed(1)}%p`;
    const abs = Math.abs(change);
    return `${arrow(change)}${abs >= 1e4 ? `${String(Math.round(abs / 1e3) / 10)}만` : abs.toLocaleString('ko-KR')}`;
  }
  if (s.transform === 'yoy') return signed(change, `${Math.abs(change).toFixed(2)}%`);
  // 비농업 고용: 천 명 단위
  return signed(change, koreanCount(change * 1000, '명'));
}

/** 원래 값 (물가 지수, 고용자 수, 실업률, 청구건수) */
export function formatSeriesValue(s: MacroSeries, value: number): string {
  if (s.unit === '%') return `${value.toFixed(1)}%`;
  if (s.unit === '천 명') return koreanCount(value * 1000, '명');
  if (s.unit === '건') return koreanCount(value, '건');
  return value.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** 기준월(월간 'YYYY.MM') 또는 기준일(주간 'YYYY.MM.DD') */
export function refLabel(date: string, cadence: 'M' | 'W'): string {
  return cadence === 'W' ? `${date.slice(0, 4)}.${date.slice(4, 6)}.${date.slice(6, 8)}` : `${date.slice(0, 4)}.${date.slice(4, 6)}`;
}

export function changeNote(s: MacroSeries): string | null {
  if (s.transform === 'yoy') return '전년 같은 달 대비';
  if (s.transform === 'mom_diff') return '전월 대비';
  // level: 직전 관측치 대비 (신규 실업수당 청구만 주간)
  return s.symbol === 'US_ICSA' ? '전주 대비' : '전월 대비';
}

/** '20260901' → '9월' (최근 달 대신 보여 줄 때 표시) */
export const monthLabel = (date: string): string => `${Number(date.slice(4, 6))}월`;

/**
 * 크게 보여 줄 값: 최근 관측치에 변화가 없으면(1년 전 같은 달 미발표 등) 변화가 있는 가장 최근 관측치.
 * fallback 이면 skipped 는 건너뛴 최근 관측치
 */
export function displayPoint(s: MacroSeries): { point: MacroSeriesPoint | null; fallback: boolean; skipped: MacroSeriesPoint | null } {
  const latest = s.latest;
  if (!latest) return { point: null, fallback: false, skipped: null };
  if (latest.change !== null) return { point: latest, fallback: false, skipped: null };
  const prev = [...s.points].reverse().find((p) => p.change !== null);
  return prev ? { point: prev, fallback: true, skipped: latest } : { point: latest, fallback: false, skipped: null };
}

/**
 * 크게 보여 준 값(displayPoint)과 그 앞 값의 차이 (%p, TODO 127).
 * gap: 바로 앞 달 값이 없어 더 앞 달과 비교함 (2025년 10월 CPI 미발표 등). 비교할 값이 없으면 null
 */
export function diffFromPrevious(s: MacroSeries): { diff: number; prevDate: string; gap: boolean } | null {
  const { point } = displayPoint(s);
  if (!point || point.change === null) return null;
  const prev = [...s.points].reverse().find((p) => p.date < point.date && p.change !== null);
  if (!prev || prev.change === null) return null;
  const monthNo = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(4, 6));
  return {
    diff: Math.round((point.change - prev.change) * 100) / 100,
    prevDate: prev.date,
    gap: monthNo(point.date) - monthNo(prev.date) > 1,
  };
}

export const formatPointDiff = (diff: number): string => `${arrow(diff)}${Math.abs(diff).toFixed(2)}%p`;

/** 고용 카드의 직전 대비: 변화가 0이면 숫자 대신 글로 */
export const formatCardChange = (s: MacroSeries, change: number | null): string => (change === 0 ? '변동 없음' : formatChange(s, change));

/** 묶음의 가장 최근 기준월 'YYYY.MM' (없으면 null) */
export function latestRef(series: MacroSeries[]): string | null {
  const dates = series.map((s) => s.latest?.date).filter((d): d is string => !!d);
  if (dates.length === 0) return null;
  return refLabel(dates.sort().at(-1) ?? dates[0], 'M');
}

export type ChartRow = { date: string } & Record<string, number | null | string>;

/** 계열들을 날짜별 한 행으로 (key: 'change' 그래프 값 / 'value' 원래 값). 그 날짜에 없는 계열은 null */
export function chartRows(series: MacroSeries[], key: 'change' | 'value'): ChartRow[] {
  const byDate = new Map<string, ChartRow>();
  for (const s of series) {
    for (const p of s.points) {
      const row = byDate.get(p.date) ?? { date: p.date };
      row[s.symbol] = p[key];
      byDate.set(p.date, row);
    }
  }
  const rows = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const row of rows) for (const s of series) if (!(s.symbol in row)) row[s.symbol] = null;
  return rows;
}

// ---------------- 물가 지표: 일반·근원 묶음 (TODO 034) ----------------
export interface InflationPair {
  /** 묶음 키 ('CPI', 'PCE', 'PPI') = 버튼 이름 */
  key: string;
  main: MacroSeries | null;
  core: MacroSeries | null;
}

/** 'US_CORE_CPI' / 'US_CPI' → 'CPI' */
const pairKey = (symbol: string): string => symbol.replace(/^US_/, '').replace(/^CORE_/, '');

/** 일반 지표와 근원 지표를 묶음으로 (백엔드 순서대로, 짝이 없으면 한쪽만) */
export function inflationPairs(series: MacroSeries[]): InflationPair[] {
  const pairs: InflationPair[] = [];
  for (const s of series) {
    const key = pairKey(s.symbol);
    let pair = pairs.find((p) => p.key === key);
    if (!pair) {
      pair = { key, main: null, core: null };
      pairs.push(pair);
    }
    if (s.core) pair.core = s;
    else pair.main = s;
  }
  return pairs;
}

/** 묶음에 든 계열 심볼들 */
export const pairSymbols = (p: InflationPair): string[] => [p.main, p.core].filter((s): s is MacroSeries => s !== null).map((s) => s.symbol);

/** 바로 앞 달 값이 없어 더 앞 달과 비교한 묶음 안내: 'CPI는 9월과 비교' (없으면 null, TODO 127) */
export function gapNote(series: MacroSeries[]): string | null {
  const notes = inflationPairs(series).flatMap((p) => {
    const gap = [p.main, p.core].map((s) => s && diffFromPrevious(s)).find((d) => d?.gap);
    return gap ? [`${p.key}는 ${monthLabel(gap.prevDate)}과 비교`] : [];
  });
  return notes.length ? notes.join(', ') : null;
}
