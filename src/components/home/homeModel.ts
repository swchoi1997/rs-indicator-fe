// 전체 요약(HomeSummary) 계산·표기
// 표기·등락 계산은 기존 HomeDashboard.tsx 와 같은 결과를 내도록 그대로 옮겨 적음 (첫 페이지는 HomeDashboard 그대로)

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

export interface ForeignCum {
  latestCum: number;
  weeklyDiff: number;
  diff30: number;
  latestDate: string;
  sparkline: number[];
}

/** 외국인 2년 누적 주봉: 최근 값, 전주 대비, 최근 30주 첫 값 대비 */
export function summarizeForeignCum(items: { dt: string; foreigner_cum_net: number | null | undefined }[]): ForeignCum | null {
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => a.dt.localeCompare(b.dt));
  const latest = sorted[sorted.length - 1];
  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : latest;
  const latestCum = latest.foreigner_cum_net ?? 0;
  const prevCum = prev.foreigner_cum_net ?? latestCum;
  const recent = sorted.slice(-RECENT);
  const first = recent.length > 0 ? recent[0].foreigner_cum_net ?? latestCum : latestCum;
  return {
    latestCum,
    weeklyDiff: latestCum - prevCum,
    diff30: latestCum - first,
    latestDate: latest.dt,
    sparkline: recent.map((c) => c.foreigner_cum_net ?? 0),
  };
}

// ---- 금리 ----
export function policySpreads(rates: Record<string, number | undefined>): { krUs: number | null; usJp: number | null; usEu: number | null } {
  const { RATE_US: us, RATE_KR: kr, RATE_JP: jp, RATE_EU: eu } = rates;
  const diff = (a: number | undefined, b: number | undefined) => (a !== undefined && b !== undefined ? Math.round((a - b) * 10000) / 10000 : null);
  return { krUs: diff(kr, us), usJp: diff(us, jp), usEu: diff(us, eu) };
}

/** 기준금리 표 한 줄 (높은 금리 순, ratio = 최고 금리 대비 0~1, 막대 길이) */
export interface RateRow<T> {
  item: T;
  value: number;
  ratio: number;
}

export function rateRows<T>(items: { item: T; value: number | null | undefined }[]): RateRow<T>[] {
  const valid = items.filter((i): i is { item: T; value: number } => typeof i.value === 'number' && Number.isFinite(i.value));
  const max = Math.max(0, ...valid.map((i) => i.value));
  return valid
    .map((i) => ({ item: i.item, value: i.value, ratio: max > 0 ? Math.max(0, i.value) / max : 0 }))
    .sort((a, b) => b.value - a.value);
}

// ---- 수급 막대 ----
export interface FlowBar {
  key: string;
  label: string;
  value: number;
  /** -1 ~ 1 (가장 큰 절댓값이 1) */
  ratio: number;
}

export function flowBars(items: { key: string; label: string; value: number }[]): FlowBar[] {
  const maxAbs = Math.max(0, ...items.map((i) => Math.abs(i.value || 0)));
  return items.map((i) => ({ ...i, ratio: maxAbs > 0 ? (i.value || 0) / maxAbs : 0 }));
}

/** 등락 진하기: |%| < 0.5 → 0, < 1.5 → 1, 그 이상 → 2 */
export function changeIntensity(pct: number): 0 | 1 | 2 {
  const a = Math.abs(pct);
  if (!Number.isFinite(a) || a < 0.5) return 0;
  return a < 1.5 ? 1 : 2;
}

// ---- 지수 순서·이동 (기존과 같음) ----
export type IndexPriority = 'AUTO' | 'KR' | 'US';
export const INDEX_CODES = [
  { code: 'KOSPI', name: '코스피' },
  { code: 'KOSDAQ', name: '코스닥' },
  { code: 'NASDAQ', name: '나스닥' },
  { code: 'SNP500', name: 'S&P 500' },
];

/** KST 21~08시는 미국장 시간 */
export const isUsTime = (hour: number): boolean => hour >= 21 || hour < 8;

export function indexOrder(mode: IndexPriority, hour: number): string[] {
  const usFirst = mode === 'US' ? true : mode === 'KR' ? false : isUsTime(hour);
  return usFirst ? ['NASDAQ', 'SNP500', 'KOSPI', 'KOSDAQ'] : ['KOSPI', 'KOSDAQ', 'NASDAQ', 'SNP500'];
}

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
