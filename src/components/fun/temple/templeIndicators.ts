// 주식 기도원 지표 회랑 (TODO 101 C): 메뉴 트리 → 판 목록(분류·순서·자리), API 응답 → 판에 쓸 값(값·등락·작은 그래프·날짜).
// three·DOM 없는 순수 모듈 (시험에서 바로 부름). 값 표기와 등락 계산은 첫 화면(homeModel)·거시 묶음 화면(macroSeriesModel)과 같은 함수를 쓴다.
import type {
  InvestorDailyNetResponse,
  InvestorNetCumulativeItem,
  InvestorNetDailyItem,
  MacroIndicatorItem,
  MacroSeries,
  MacroSeriesGroupResponse,
  MarketIndexCandle,
  PolicyRatesResponse,
} from '../../../api/types';
import { formatCurrencyCompact, formatQuoteValue, signed, summarizeSeries } from '../../home/homeModel.ts';
import { displayPoint, formatChange, formatSeriesValue } from '../../views/macroSeriesModel.ts';
import { PANEL_SLOTS, type PanelSlot } from './templeWorld.ts';

// ───────── 판 목록 ─────────
/** 회랑 분류 (이 순서로 걸림) */
export const PANEL_SECTIONS = ['금리', '환율', '원자재', '시장', '경제', '수급'] as const;
export type PanelSection = (typeof PANEL_SECTIONS)[number];

/** 판 종류 = 어떤 API 로 받는지 */
export type PanelKind = 'macro' | 'index' | 'policy' | 'group' | 'flowCum' | 'flowToday' | 'flowHistory';

/** 판 자리 수 (templeWorld.PANEL_SLOTS) */
export const PANEL_MAX = PANEL_SLOTS.length;
/** 방 화면에 이미 있는 지수 (회랑에는 걸지 않음) */
export const ROOM_INDEX_SYMBOLS: ReadonlySet<string> = new Set(['KOSPI', 'KOSDAQ', '^IXIC', '^GSPC']);

export interface PanelSpec {
  /** 메뉴 항목 코드 (판마다 다름) */
  key: string;
  kind: PanelKind;
  section: PanelSection;
  /** 판 제목 (짧게) */
  title: string;
  /** API 에 넘기는 심볼 (거시·지수·묶음) */
  symbol: string;
  /** "자세히 보기": 그 지표 화면으로 (useNavigation.navigateTo 인자) */
  nav: { category: string; item: string; symbol: string };
}

/** 메뉴 트리 모양 (api/menu.ts 의 MenuCategory 와 같은 필드만) */
export interface MenuTreeLike {
  category_code: string;
  is_active: boolean;
  items: { item_code: string; item_name: string; target_type: string; target_symbol?: string; is_active: boolean }[];
}

/** 판 제목: 알려진 것은 짧게, 나머지는 메뉴 이름 그대로 */
const SHORT_TITLES: Record<string, string> = {
  US10Y: '미국채 10년',
  KR_BOND_3Y: '국고채 3년',
  GOLD: '금',
  WTI: 'WTI 유가',
  USDKRW: '원/달러',
  USDJPY: '달러/엔',
  POLICY_RATES: '주요국 기준금리',
  SOX: '필라델피아 반도체',
  VIX: 'VIX 변동성',
  INFLATION: '물가',
  EMPLOYMENT: '고용',
  INVESTOR_CUM: '주체별 누적 수급',
  INVESTOR_DAILY_NET: '오늘 주체별 순매수',
  INVESTOR_NET: '외국인 일별 순매수',
};

/** 거시 지표 심볼 → 분류 (알 수 없으면 경제) */
export function macroSection(symbol: string): PanelSection {
  const s = symbol.toUpperCase();
  if (/BOND|RATE|\d+Y$|TREASURY/.test(s)) return '금리';
  if (/^(USD|EUR|JPY|CNY|KRW|GBP|DXY)|KRW$|JPY$/.test(s)) return '환율';
  if (/GOLD|SILVER|COPPER|WTI|BRENT|OIL|GAS/.test(s)) return '원자재';
  return '경제';
}

/** 메뉴 항목 하나 → 판 (회랑에 걸지 않는 것이면 null) */
export function panelOf(category: string, item: MenuTreeLike['items'][number]): PanelSpec | null {
  const symbol = item.target_symbol ?? '';
  const base = { key: item.item_code, title: SHORT_TITLES[item.item_code] ?? SHORT_TITLES[symbol] ?? item.item_name, symbol, nav: { category, item: item.item_code, symbol } };
  switch (item.target_type) {
    case 'MACRO_INDICATOR':
      return symbol ? { ...base, kind: 'macro', section: macroSection(symbol) } : null;
    case 'MARKET_INDEX':
      return symbol && !ROOM_INDEX_SYMBOLS.has(symbol) ? { ...base, kind: 'index', section: '시장' } : null;
    case 'MACRO_POLICY_RATES':
      return { ...base, kind: 'policy', section: '금리' };
    case 'MACRO_SERIES_GROUP':
      return symbol ? { ...base, kind: 'group', section: '경제' } : null;
    case 'MARKET_INVESTOR':
      return { ...base, kind: 'flowToday', section: '수급' };
    case 'INVESTOR_NET':
      // 누적 화면은 심볼이 주체 목록 (FOREIGNER,INDIVIDUAL,...), 이력 화면은 ALL
      return { ...base, kind: item.item_code === 'INVESTOR_CUM' || symbol.includes(',') ? 'flowCum' : 'flowHistory', section: '수급' };
    default:
      return null;
  }
}

/**
 * 메뉴 트리 → 회랑 판 목록: 켜진 분류·항목만, 분류 순서(금리→수급) 다음 메뉴 순서. 자리(16)보다 많으면 뒤는 뺌 (dropped)
 */
export function buildPanelList(tree: readonly MenuTreeLike[]): { panels: PanelSpec[]; dropped: PanelSpec[] } {
  const all: PanelSpec[] = [];
  const seen = new Set<string>();
  for (const c of tree) {
    if (!c.is_active) continue;
    for (const it of c.items) {
      if (!it.is_active || seen.has(it.item_code)) continue;
      const p = panelOf(c.category_code, it);
      if (!p) continue;
      seen.add(p.key);
      all.push(p);
    }
  }
  const order = (s: PanelSection) => PANEL_SECTIONS.indexOf(s);
  const sorted = all.map((p, i) => ({ p, i })).sort((a, b) => order(a.p.section) - order(b.p.section) || a.i - b.i).map((x) => x.p);
  return { panels: sorted.slice(0, PANEL_MAX), dropped: sorted.slice(PANEL_MAX) };
}

// ───────── 자리 배치 ─────────
/** 분류 표지 하나: 그 분류 판들의 가운데 위 */
export interface SectionSign {
  section: PanelSection;
  /** 자리 번호 (PANEL_SLOTS) 처음·끝 */
  first: number;
  last: number;
}

/**
 * 판 → 자리 (PANEL_SLOTS 번호). 벽마다 8칸 (0..7 서쪽, 8..15 동쪽, 각 벽 안에서 z 가 커질수록 앞마당 쪽).
 * 분류를 가르지 않고 두 벽에 되도록 반씩 (분류 경계에서 나눔), 벽마다 앞마당 쪽(입구)부터 걸고 남는 칸은 분류 사이에 한 칸씩 띄운 뒤 안쪽 끝에 둠.
 * 한 분류가 벽 하나(8칸)보다 커서 경계에서 못 나누면 순서대로 8개씩.
 */
export function planSlots(panels: readonly Pick<PanelSpec, 'section'>[], perWall = PANEL_MAX / 2): { slots: number[]; signs: SectionSign[] } {
  const n = Math.min(panels.length, perWall * 2);
  // 분류 묶음 (연속)
  const groups: { section: PanelSection; start: number; count: number }[] = [];
  for (let i = 0; i < n; i++) {
    const g = groups[groups.length - 1];
    if (g && g.section === panels[i].section) g.count += 1;
    else groups.push({ section: panels[i].section, start: i, count: 1 });
  }
  // 나눌 묶음 경계 k (앞 k 묶음 = 서쪽): 두 벽 모두 perWall 이하이면서 차이가 가장 작게
  let best = -1;
  let bestDiff = Infinity;
  let west = 0;
  for (let k = 0; k <= groups.length; k++) {
    if (k > 0) west += groups[k - 1].count;
    const east = n - west;
    if (west > perWall || east > perWall) continue;
    const d = Math.abs(west - east);
    if (d < bestDiff) {
      bestDiff = d;
      best = k;
    }
  }
  const walls: { section: PanelSection; start: number; count: number }[][] = [[], []];
  if (best >= 0) {
    walls[0] = groups.slice(0, best);
    walls[1] = groups.slice(best);
  } else {
    // 경계로 못 나눔: 판 순서대로 앞 perWall 개 서쪽, 나머지 동쪽 (분류가 벽을 넘어감)
    for (const g of groups) {
      const inWest = Math.max(0, Math.min(g.count, perWall - g.start));
      if (inWest > 0) walls[0].push({ section: g.section, start: g.start, count: inWest });
      if (g.count - inWest > 0) walls[1].push({ section: g.section, start: g.start + inWest, count: g.count - inWest });
    }
  }
  const slots: number[] = Array.from({ length: n }, () => -1);
  const signs: SectionSign[] = [];
  walls.forEach((wall, w) => {
    const used = wall.reduce((a, g) => a + g.count, 0);
    let spare = perWall - used;
    // 입구(앞마당, z 큰 쪽 = 벽의 마지막 칸)부터 안쪽으로
    let pos = 0;
    wall.forEach((g, gi) => {
      if (gi > 0 && spare > 0) {
        pos += 1;
        spare -= 1;
      }
      const first = w * perWall + (perWall - 1 - pos);
      for (let j = 0; j < g.count; j++) slots[g.start + j] = w * perWall + (perWall - 1 - pos - j);
      pos += g.count;
      signs.push({ section: g.section, first, last: w * perWall + (perWall - 1 - (pos - 1)) });
    });
  });
  return { slots, signs };
}

/** 분류 표지가 걸릴 곳 (판들 가운데 위, 판과 같은 벽·같은 방향) */
export function signSpot(sign: SectionSign, slots: readonly PanelSlot[] = PANEL_SLOTS): { x: number; y: number; z: number; nx: 1 | -1; span: number } {
  const a = slots[sign.first];
  const b = slots[sign.last];
  return { x: a.x, y: a.y + a.h / 2 + 0.42, z: (a.z + b.z) / 2, nx: a.nx, span: Math.abs(a.z - b.z) + a.w };
}

// ───────── 판에 쓸 값 ─────────
/** 그래프 한 점 (date: YYYYMMDD 또는 시각 HH:mm) */
export interface SeriesPoint {
  date: string;
  value: number;
}

export interface PanelView {
  /** 큰 값 (단위 포함) */
  value: string;
  /** 값 옆 작은 설명 (예: '전년비', '2년 누적') */
  label?: string;
  /** 등락 (부호로 색: + 빨강, − 파랑, 0 회색) */
  change: number;
  changeText: string;
  /** 기준일 'YYYY.MM.DD' (또는 'YYYY.MM', 시각) */
  date: string;
  /** 판 아래 한 줄 (다른 나라·다른 주체 값 등) */
  sub?: string;
  /** 작은 그래프 모양 */
  spark: 'line' | 'bars';
  series: SeriesPoint[];
  /** 큰 그래프 축 표기: 'money' = 원 금액(조·억), '%' = 퍼센트, '' = 숫자 */
  unit: 'money' | '%' | '';
}

export type PanelState = { status: 'loading' } | { status: 'error' } | { status: 'empty' } | { status: 'ok'; view: PanelView };

/** 'YYYYMMDD' / 'YYYY-MM-DD' → 'YYYY.MM.DD' (그 밖은 그대로) */
export function dotDate(d: string): string {
  const s = d.replace(/-/g, '');
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}`;
  if (/^\d{6}$/.test(s)) return `${s.slice(0, 4)}.${s.slice(4, 6)}`;
  return d;
}

const arrowOf = (v: number): string => (v > 0 ? '▲' : v < 0 ? '▼' : '');
/** 첫 화면 타일과 같은 등락 글: '▲ 0.45%  +5.23원' (변화 없으면 '변동 없음') */
export function quoteChangeText(change: number, changePct: number, unit = ''): string {
  if (change === 0) return '변동 없음';
  return `${arrowOf(change)} ${Math.abs(changePct).toFixed(2)}%  ${signed(change)}${unit}`;
}

/** 3개월 (거시·지수·수급 이력), 묶음(월간)은 13개월 */
export const RECENT_DAYS = 92;
export const GROUP_MONTHS = 13;

const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** 거시 지표 (일봉): 종가 (없으면 값) */
export function macroView(items: readonly MacroIndicatorItem[], symbol: string, unit = ''): PanelState {
  const pts = items.map((i) => ({ date: i.date, value: i.close ?? i.value })).filter((p): p is SeriesPoint => finite(p.value));
  const q = summarizeSeries(pts, { code: symbol, title: symbol });
  if (!q) return { status: 'empty' };
  return {
    status: 'ok',
    view: { value: formatQuoteValue(q.value, symbol), change: q.change, changeText: quoteChangeText(q.change, q.changePct, unit), date: dotDate(q.date), spark: 'line', series: pts, unit: unit.startsWith('%') ? '%' : '' },
  };
}

/** 지수 (일봉 종가) */
export function indexView(candles: readonly MarketIndexCandle[], symbol: string): PanelState {
  const pts = candles.map((c) => ({ date: c.date, value: c.close })).filter((p): p is SeriesPoint => finite(p.value));
  const q = summarizeSeries(pts, { code: symbol, title: symbol });
  if (!q) return { status: 'empty' };
  return {
    status: 'ok',
    view: { value: formatQuoteValue(q.value, symbol), change: q.change, changeText: quoteChangeText(q.change, q.changePct), date: dotDate(q.date), spark: 'line', series: pts, unit: '' },
  };
}

const RATE_NAMES: Record<string, string> = { RATE_KR: '한국', RATE_EU: '유로', RATE_JP: '일본', RATE_GB: '영국', RATE_CN: '중국' };

/** 기준금리: 큰 값 = 미국, 아래 줄 = 한국·유로·일본, 그래프 = 미국 금리 흐름 */
export function policyView(res: PolicyRatesResponse): PanelState {
  const pts = res.timeline.map((t) => ({ date: t.date, value: t.RATE_US })).filter((p): p is SeriesPoint => finite(p.value));
  const us = res.latest_rates.RATE_US;
  if (!us && pts.length === 0) return { status: 'empty' };
  const value = us?.value ?? pts[pts.length - 1].value;
  const prev = pts.length > 1 ? pts[pts.length - 2].value : value;
  const change = pts.length > 1 ? pts[pts.length - 1].value - prev : 0;
  const others = ['RATE_KR', 'RATE_EU', 'RATE_JP']
    .map((k) => (res.latest_rates[k] ? `${RATE_NAMES[k]} ${res.latest_rates[k].value.toFixed(2)}%` : null))
    .filter((s): s is string => s !== null);
  return {
    status: 'ok',
    view: {
      value: `${value.toFixed(2)}%`,
      label: '미국',
      change,
      changeText: change === 0 ? '변동 없음' : `${arrowOf(change)} ${signed(change)}%p`,
      date: dotDate(us?.date ?? pts[pts.length - 1].date),
      sub: others.join(' · ') || undefined,
      spark: 'line',
      series: pts,
      unit: '%',
    },
  };
}

/** 묶음 대표 계열: 물가 = 미국 CPI, 고용 = 실업률 (없으면 첫 계열) */
const GROUP_MAIN: Record<string, string> = { INFLATION: 'US_CPI', EMPLOYMENT: 'US_UNRATE' };
const GROUP_SUB: Record<string, string> = { INFLATION: 'US_CORE_CPI', EMPLOYMENT: 'US_NFP' };

/** 계열의 그래프 값: yoy·mom_diff 는 변화(전년비 %, 전월 대비), level 은 값 */
function seriesPoints(s: MacroSeries): SeriesPoint[] {
  return s.points
    // 월간은 'YYYYMM' (그래프 날짜가 '2026.11' 로), 주간(신규 청구)은 날짜 그대로
    .map((p) => ({ date: s.symbol === 'US_ICSA' ? p.date : p.date.slice(0, 6), value: s.transform === 'level' ? p.value : p.change }))
    .filter((p): p is SeriesPoint => finite(p.value));
}

/** 계열 하나의 큰 값 글 (거시 묶음 화면 카드와 같은 표기) */
function seriesHeadline(s: MacroSeries): { text: string; date: string } | null {
  const { point } = displayPoint(s);
  if (!point) return null;
  const text = s.transform === 'level' ? formatSeriesValue(s, point.value) : formatChange(s, point.change);
  return { text, date: point.date };
}

/** 물가·고용 묶음 (월간): 대표 계열 하나 + 아래 줄에 다른 계열 하나 */
export function groupView(res: MacroSeriesGroupResponse, group: string): PanelState {
  const withData = res.series.filter((s) => s.points.length > 0 || s.latest);
  if (withData.length === 0) return { status: 'empty' };
  const main = withData.find((s) => s.symbol === GROUP_MAIN[group]) ?? withData[0];
  const head = seriesHeadline(main);
  const pts = seriesPoints(main);
  if (!head || pts.length === 0) return { status: 'empty' };
  const last = pts[pts.length - 1].value;
  const prev = pts.length > 1 ? pts[pts.length - 2].value : last;
  const change = Math.round((last - prev) * 1e6) / 1e6;
  const subS = withData.find((s) => s.symbol === GROUP_SUB[group] && s !== main) ?? withData.find((s) => s !== main);
  const subHead = subS ? seriesHeadline(subS) : null;
  const label = main.transform === 'yoy' ? `${main.name.replace(/ 지수$/, '')} 전년비` : main.transform === 'mom_diff' ? `${main.name} 전월 대비` : main.name;
  const changeText =
    change === 0
      ? '변동 없음'
      : main.transform === 'level' && main.unit === '%'
        ? `${arrowOf(change)} ${Math.abs(change).toFixed(1)}%p (직전 대비)`
        : main.transform === 'yoy'
          ? `${arrowOf(change)} ${Math.abs(change).toFixed(2)}%p (직전 달 대비)`
          : `${arrowOf(change)} 직전 대비`;
  return {
    status: 'ok',
    view: {
      value: head.text,
      label,
      change,
      changeText,
      date: dotDate(head.date.slice(0, 6)),
      sub: subS && subHead ? `${subS.name.replace(/ 지수$/, '')} ${subHead.text}` : undefined,
      spark: main.transform === 'mom_diff' ? 'bars' : 'line',
      series: pts,
      unit: main.transform === 'yoy' || main.unit === '%' ? '%' : '',
    },
  };
}

/** 주체별 누적 (2년 누적, 첫 화면과 같은 범위): 큰 값 = 외국인 누적, 아래 줄 = 기관·개인 누적, 그래프 = 최근 3개월 외국인 누적 */
export function flowCumView(items: readonly InvestorNetCumulativeItem[]): PanelState {
  if (items.length === 0) return { status: 'empty' };
  const sorted = [...items].sort((a, b) => a.dt.localeCompare(b.dt));
  const last = sorted[sorted.length - 1];
  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : last;
  const pts = sorted.slice(-63).map((i) => ({ date: i.dt, value: i.foreigner_cum_net ?? 0 }));
  const change = (last.foreigner_cum_net ?? 0) - (prev.foreigner_cum_net ?? 0);
  return {
    status: 'ok',
    view: {
      value: formatCurrencyCompact(last.foreigner_cum_net ?? 0),
      label: '외국인 2년 누적',
      change,
      changeText: change === 0 ? '변동 없음' : `${arrowOf(change)} 전일 대비 ${formatCurrencyCompact(change)}`,
      date: dotDate(last.dt),
      sub: `기관 ${formatCurrencyCompact(last.institution_cum_net ?? 0)} · 개인 ${formatCurrencyCompact(last.individual_cum_net ?? 0)}`,
      spark: 'line',
      series: pts,
      unit: 'money',
    },
  };
}

/** 오늘 주체별 순매수 (코스피, 장중 5분): 큰 값 = 외국인, 아래 줄 = 기관·개인, 그래프 = 오늘 외국인 순매수 흐름 */
export function flowTodayView(res: InvestorDailyNetResponse): PanelState {
  const items = res.items ?? [];
  const last = items[items.length - 1];
  if (!last) return { status: 'empty' };
  const time = (s: string) => (/\d{2}:\d{2}/.exec(s)?.[0] ?? s);
  const pts = items.map((i) => ({ date: time(i.sync_at), value: i.foreigner_net || 0 }));
  const v = last.foreigner_net || 0;
  return {
    status: 'ok',
    view: {
      value: formatCurrencyCompact(v),
      label: '외국인 (코스피)',
      change: v,
      changeText: `${dotDate(res.dt)} ${time(last.sync_at)} 기준`,
      date: dotDate(res.dt),
      sub: `기관 ${formatCurrencyCompact(last.institution_net || 0)} · 개인 ${formatCurrencyCompact(last.individual_net || 0)}`,
      spark: 'line',
      series: pts,
      unit: 'money',
    },
  };
}

/** 주체별 수급 이력 (코스피 일별): 큰 값 = 최근 날 외국인 순매수, 아래 줄 = 기관·개인, 그래프 = 3개월 외국인 순매수 막대 */
export function flowHistoryView(items: readonly InvestorNetDailyItem[]): PanelState {
  if (items.length === 0) return { status: 'empty' };
  const sorted = [...items].sort((a, b) => a.dt.localeCompare(b.dt));
  const last = sorted[sorted.length - 1];
  const pts = sorted.map((i) => ({ date: i.dt, value: i.foreigner_net ?? 0 }));
  const v = last.foreigner_net ?? 0;
  return {
    status: 'ok',
    view: {
      value: formatCurrencyCompact(v),
      label: '외국인 (코스피, 하루)',
      change: v,
      changeText: v === 0 ? '변동 없음' : v > 0 ? '▲ 순매수' : '▼ 순매도',
      date: dotDate(last.dt),
      sub: `기관 ${formatCurrencyCompact(last.institution_net ?? 0)} · 개인 ${formatCurrencyCompact(last.individual_net ?? 0)}`,
      spark: 'bars',
      series: pts,
      unit: 'money',
    },
  };
}

// ───────── 작은 그래프 좌표 ─────────
/** 값 → 0..1 (아래 0, 위 1). 값이 모두 같으면 0.5 */
export function normalize(values: readonly number[]): { min: number; max: number; t: (v: number) => number } {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min)) return { min: 0, max: 0, t: () => 0.5 };
  const span = max - min;
  return { min, max, t: span > 0 ? (v) => (v - min) / span : () => 0.5 };
}

/**
 * 선 그래프 점 (px): 상자 (x, y, w, h) 안에 왼쪽(오래됨)→오른쪽. out 에 [x0, y0, x1, y1, …] 를 채우고 점 수를 돌려줌 (할당 없음)
 */
export function sparkLine(values: readonly number[], x: number, y: number, w: number, h: number, out: number[]): number {
  out.length = 0;
  const n = values.length;
  if (n === 0) return 0;
  const { t } = normalize(values);
  for (let i = 0; i < n; i++) {
    out.push(x + (n === 1 ? w / 2 : (i / (n - 1)) * w), y + h - t(values[i]) * h);
  }
  return n;
}

/** 막대 그래프 (0 기준선 위·아래): out 에 [x, y, w, h, sign] 를 막대마다. 0 선의 y 를 돌려줌 */
export function sparkBars(values: readonly number[], x: number, y: number, w: number, h: number, out: number[]): number {
  out.length = 0;
  const n = values.length;
  let max = 0;
  let min = 0;
  for (const v of values) {
    if (v > max) max = v;
    if (v < min) min = v;
  }
  const span = max - min || 1;
  const zeroY = y + (max / span) * h;
  if (n === 0) return zeroY;
  const step = w / n;
  const bw = Math.max(1, step * 0.7);
  for (let i = 0; i < n; i++) {
    const v = values[i];
    const bh = (Math.abs(v) / span) * h;
    out.push(x + i * step + (step - bw) / 2, v >= 0 ? zeroY - bh : zeroY, bw, bh, Math.sign(v));
  }
  return zeroY;
}

/** 큰 그래프 축 값 표기 (원 금액은 조·억, 나머지 소수 둘째 자리까지) */
export function axisText(v: number, unit: PanelView['unit']): string {
  if (unit === 'money') return formatCurrencyCompact(v).replace(/^\+/, '');
  const abs = Math.abs(v);
  const digits = abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
  return `${v.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}${unit === '%' ? '%' : ''}`;
}
