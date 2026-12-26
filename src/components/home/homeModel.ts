// 전체 요약(HomeSummary) 계산·표기
// 표기·등락 계산은 기존 HomeDashboard.tsx 와 같은 결과를 내도록 그대로 옮겨 적음 (첫 페이지는 HomeDashboard 그대로)

import type { InvestorDailyNetResponse } from '../../api/types';

// ---- 금액·값 표기 (기존과 같음) ----
/** -219.8조원 / +1.6조원 / +2,580억원 */
export function formatCurrencyCompact(val: number): string {
  if (val === undefined || val === null || isNaN(val) || val === 0) return '0원';
  const absVal = Math.abs(val);
  const eok = absVal / 100000000;
  const jo = eok / 10000;
  const text = jo >= 1 ? `${jo.toFixed(1)}조원` : `${Math.round(eok).toLocaleString()}억원`;
  return `${val < 0 ? '-' : '+'}${text}`;
}

/** -12조 3,400억원 */
export function formatCurrencyDetail(val: number): string {
  if (val === undefined || val === null || isNaN(val) || val === 0) return '0원';
  const eok = Math.abs(val) / 100000000;
  const jo = Math.floor(eok / 10000);
  const remainEok = Math.round(eok % 10000);
  let str = '';
  if (jo > 0) str += `${jo}조 `;
  if (remainEok > 0 || jo === 0) str += `${remainEok.toLocaleString()}억`;
  return `${val < 0 ? '-' : '+'}${str.trim()}원`;
}

export function formatQuoteValue(val: number, symbol: string): string {
  if (symbol === 'USDKRW') return `${Math.round(val).toLocaleString()}원`;
  if (symbol === 'USDJPY') return `${val.toFixed(2)}엔`;
  if (symbol === 'US10Y' || symbol === 'KR_BOND_3Y') return `${val.toFixed(3)}%`;
  if (symbol === 'WTI') return `$${val.toFixed(2)}`;
  if (symbol === 'GOLD') return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/** +1.23 / -0.40 처럼 부호 붙인 숫자 */
export const signed = (v: number, digits = 2): string => `${v > 0 ? '+' : ''}${v.toFixed(digits)}`;

// ---- 지수·거시 요약 ----
export interface Quote {
  code: string;
  title: string;
  unit?: string;
  value: number;
  change: number;
  changePct: number;
  change30D: number;
  changePct30D: number;
  date: string;
  sparkline: number[];
}

const RECENT = 30;

/** 날짜 오름차순 값 목록 → 최신 값·전일 대비·최근 30개 첫 값 대비 (값 없는 칸은 0, 기존 계산과 같음) */
export function summarizeSeries(
  points: { date: string; value: number | null | undefined }[],
  meta: { code: string; title: string; unit?: string }
): Quote | null {
  if (points.length === 0) return null;
  const latest = points[points.length - 1];
  const prev = points.length > 1 ? points[points.length - 2] : latest;
  const value = latest.value ?? 0;
  const prevValue = prev.value ?? value;
  const change = value - prevValue;
  const recent = points.slice(-RECENT);
  const first = recent[0]?.value ?? value;
  const change30D = value - first;
  return {
    ...meta,
    value,
    change,
    changePct: prevValue !== 0 ? (change / Math.abs(prevValue)) * 100 : 0,
    change30D,
    changePct30D: first !== 0 ? (change30D / Math.abs(first)) * 100 : 0,
    date: latest.date,
    sparkline: recent.map((p) => p.value ?? 0),
  };
}

// ---- 금리 ----
export function policySpreads(rates: Record<string, number | undefined>): { krUs: number | null; usJp: number | null; usEu: number | null } {
  const { RATE_US: us, RATE_KR: kr, RATE_JP: jp, RATE_EU: eu } = rates;
  const diff = (a: number | undefined, b: number | undefined) => (a !== undefined && b !== undefined ? Math.round((a - b) * 10000) / 10000 : null);
  return { krUs: diff(kr, us), usJp: diff(us, jp), usEu: diff(us, eu) };
}

// ---- 누가 사고 팔았나 (TODO 125) ----
export type FlowKey = 'foreigner' | 'institution' | 'individual';
export const FLOW_ROWS: { key: FlowKey; label: string }[] = [
  { key: 'foreigner', label: '외국인' },
  { key: 'institution', label: '기관' },
  { key: 'individual', label: '개인' },
];

const SESSION_OPEN = '09:00';
const SESSION_CLOSE = '15:40';
const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** 정규장(09:00~15:40) 안에서의 위치 0~1. 장중에는 지난 시간만큼만 그려짐 */
export const sessionRatio = (time: string): number =>
  (minutes(time) - minutes(SESSION_OPEN)) / (minutes(SESSION_CLOSE) - minutes(SESSION_OPEN));

export interface DayFlowRow {
  key: FlowKey;
  label: string;
  values: number[];
  /** 마지막 집계 (장 마감 뒤 시간외까지 포함) */
  total: number;
}

export interface DayFlow {
  date: string;
  lastSync: string;
  /** HH:mm, 정규장 구간만 */
  times: string[];
  index: (number | null)[];
  prevClose: number | null;
  rows: DayFlowRow[];
  /** 기관에 포함된 연기금 */
  pension: { values: number[]; total: number };
}

export function buildDayFlow(res: InvestorDailyNetResponse): DayFlow | null {
  // 서버는 08:00~20:00 칸을 모두 보내고 아직 오지 않은 칸은 마지막 값으로 채우므로, 실제 집계 시각까지만 씀
  const lastSync = res.last_sync_at?.trim();
  const items = lastSync ? res.items.filter((i) => i.sync_at <= lastSync) : res.items;
  const last = items[items.length - 1];
  if (!last) return null;
  const slots = items
    .map((item) => ({ item, time: item.sync_at.slice(11, 16) }))
    .filter(({ time }) => time >= SESSION_OPEN && time <= SESSION_CLOSE);
  return {
    date: res.dt,
    lastSync: lastSync || last.sync_at,
    times: slots.map((s) => s.time),
    index: slots.map((s) => s.item.index_close ?? null),
    prevClose: res.index_prev_close ?? null,
    rows: FLOW_ROWS.map(({ key, label }) => ({
      key,
      label,
      values: slots.map((s) => s.item[`${key}_net`] || 0),
      total: last[`${key}_net`] || 0,
    })),
    pension: { values: slots.map((s) => s.item.pension_fund_net || 0), total: last.pension_fund_net || 0 },
  };
}

/** 세 줄이 함께 쓰는 눈금 (0 포함) */
export function sharedFlowScale(rows: number[][]): { min: number; max: number } {
  const all = rows.flat();
  return { min: Math.min(0, ...all), max: Math.max(0, ...all) };
}

/** '기관이 사고 외국인과 개인이 팔았습니다' (주체 이름은 모두 받침으로 끝남) */
export function flowSentence(rows: { label: string; total: number }[]): string {
  const names = (pick: (v: number) => boolean) => rows.filter((r) => pick(r.total)).map((r) => r.label).join('과 ');
  const buyers = names((v) => v > 0);
  const sellers = names((v) => v < 0);
  if (buyers && sellers) return `${buyers}이 사고 ${sellers}이 팔았습니다`;
  if (buyers) return `${buyers}이 샀습니다`;
  if (sellers) return `${sellers}이 팔았습니다`;
  return '아직 거래가 없습니다';
}

/** +1.81조 / -3,110억 */
export function formatFlow(val: number): string {
  const eok = Math.round(Math.abs(val) / 1e8);
  const sign = eok === 0 ? '' : val > 0 ? '+' : '-';
  return eok >= 10000 ? `${sign}${(eok / 10000).toFixed(2)}조` : `${sign}${eok.toLocaleString()}억`;
}

export interface DatedValue {
  date: string;
  value: number;
}

const RECENT_DAYS = 20;

/** 외국인 하루 순매수 최근 20일과 합계 */
export function recentForeignNets(items: { dt: string; foreigner_net?: number }[]): { items: DatedValue[]; total: number } | null {
  if (items.length === 0) return null;
  const recent = [...items]
    .sort((a, b) => a.dt.localeCompare(b.dt))
    .slice(-RECENT_DAYS)
    .map((i) => ({ date: i.dt, value: i.foreigner_net ?? 0 }));
  return { items: recent, total: recent.reduce((sum, i) => sum + i.value, 0) };
}

// ---- 전체 요약 값 표기 (TODO 125) ----
const RATE_CODES = ['US10Y', 'KR_BOND_3Y'];

export function formatSummaryValue(val: number, code: string): string {
  if (RATE_CODES.includes(code)) return `${val.toFixed(2)}%`;
  if (code === 'USDKRW') return `${val.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}원`;
  if (code === 'USDJPY' || code === 'WTI' || code === 'GOLD') return formatQuoteValue(val, code);
  return val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** 직전 대비: 금리는 %p, 나머지는 %. 표기했을 때 0.00 이면 변동 없음 */
export function formatQuoteChange({ code, change, changePct }: { code: string; change: number; changePct: number }): string {
  const isRate = RATE_CODES.includes(code);
  const text = Math.abs(isRate ? change : changePct).toFixed(2);
  if (text === '0.00') return '변동 없음';
  return `${change > 0 ? '▲' : '▼'} ${text}${isRate ? '%p' : '%'}`;
}

/** 최저~최고 사이 마지막 값의 위치 (0~1, 폭이 없으면 가운데) */
export function rangePosition(values: number[]): { min: number; max: number; ratio: number } | null {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  return { min, max, ratio: max > min ? (values[values.length - 1] - min) / (max - min) : 0.5 };
}

/** 20261224 → 12월 24일 */
export const koreanDate = (date: string): string => `${Number(date.slice(4, 6))}월 ${Number(date.slice(6, 8))}일`;

// ---- 시장·지수 이동 ----
export type Market = 'KR' | 'US';
export type KrIndex = 'KOSPI' | 'KOSDAQ';
export const INDEX_CODES = [
  { code: 'KOSPI', name: '코스피' },
  { code: 'KOSDAQ', name: '코스닥' },
  { code: 'NASDAQ', name: '나스닥' },
  { code: 'SNP500', name: 'S&P 500' },
];

/** KST 21~08시는 미국장 시간 */
export const isUsTime = (hour: number): boolean => hour >= 21 || hour < 8;

export function indexNav(code: string): { item: string; symbol: string } {
  if (code === 'SNP500') return { item: 'S&P500', symbol: '^GSPC' };
  if (code === 'NASDAQ') return { item: 'NASDAQ', symbol: '^IXIC' };
  return { item: code, symbol: code };
}

export const MACRO_SYMBOLS = [
  { symbol: 'US10Y', name: '미국채 10년', unit: '%' },
  { symbol: 'KR_BOND_3Y', name: '국고채 3년', unit: '%' },
  { symbol: 'GOLD', name: '금 선물', unit: '$' },
  { symbol: 'WTI', name: 'WTI 유가', unit: '$' },
  { symbol: 'USDKRW', name: '원/달러', unit: '원' },
  { symbol: 'USDJPY', name: '달러/엔', unit: '엔' },
];

// 전체 요약에서만 쓰는 지수 (INDEX_CODES 는 기도원 전광판도 씀)
export const SUMMARY_INDEX_CODES = [...INDEX_CODES, { code: 'SOX', name: '필라델피아 반도체' }, { code: 'VIX', name: '변동성 지수(VIX)' }];

export const US_MARKETS = ['NASDAQ', 'NYSE', 'AMEX'];
// 관심 종목이 없을 때 보여 주던 예시 (기존과 같음)
export const SAMPLE_DOMESTIC = [
  { code: '005930', name: '삼성전자' },
  { code: '000660', name: 'SK하이닉스' },
  { code: '035420', name: 'NAVER' },
];
export const SAMPLE_US = [
  { code: 'NVDA', name: '엔비디아' },
  { code: 'GOOGL', name: '구글' },
  { code: 'ORCL', name: '오라클' },
];

// ---- 첫 페이지 "3. 주식 기도원" 카드 (TODO 081) ----
/** 메뉴 트리에 FUN 분류와 TEMPLE 항목이 모두 켜져 있을 때만 카드를 보임 (관리자 스위치가 이 항목을 켜고 끔) */
export function isTempleMenuActive(
  tree: { category_code: string; is_active: boolean; items: { item_code: string; is_active: boolean }[] }[],
): boolean {
  const fun = tree.find((c) => c.category_code === 'FUN');
  if (!fun || !fun.is_active) return false;
  return fun.items.some((i) => i.item_code === 'TEMPLE' && i.is_active);
}

/**
 * 기도원 인원 글 (TODO 101: 세계 하나): "지금 7명 기도 중", 2관이 열려 있으면 " · 2관 운영 중".
 * 실시간 서버가 꺼져 있으면(enabled=false) 또는 상태가 없으면 null → 인원 줄을 뺌. 홈 카드·기도원 로비가 같이 씀
 */
export function templeCountText(status: { total: number; instances: number; enabled: boolean } | null): string | null {
  if (!status || !status.enabled) return null;
  const n = (v: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  return `지금 ${n(status.total)}명 기도 중${n(status.instances) >= 2 ? ' · 2관 운영 중' : ''}`;
}
