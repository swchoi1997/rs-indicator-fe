// 미국 관심 종목 TradingView 차트 (TODO 025): 심볼 · 내 차트 설정(브라우저 저장) · 위젯 설정 (순수 함수)
// TradingView 무료 위젯은 TradingView 데이터만 보여 주고(미국 주식은 지연 시세), KRX 종목은 지원하지 않음
// 위젯: s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js (설정 JSON 을 script 본문에 넣음)

export const CHART_PREFS_KEY = 'rs_us_chart_prefs';

export const INTERVALS = [
  { key: '60', label: '1시간' },
  { key: 'D', label: '일' },
  { key: 'W', label: '주' },
  { key: 'M', label: '월' },
] as const;
export type ChartInterval = (typeof INTERVALS)[number]['key'];

// 위젯 style 코드: 1 캔들, 2 라인, 3 영역
export const STYLES = [
  { key: 'candles', label: '캔들', code: '1' },
  { key: 'line', label: '라인', code: '2' },
  { key: 'area', label: '영역', code: '3' },
] as const;
export type ChartStyle = (typeof STYLES)[number]['key'];

// 보조지표 (거래량은 위젯의 hide_volume 으로 켜고 끔, 나머지는 studies)
// desc: 보조지표 목록에서 이름 옆에 붙는 한 줄 설명 (무엇을 볼 때 쓰는지)
export const STUDIES = [
  { key: 'volume', label: '거래량', desc: '얼마나 거래됐나', id: null },
  { key: 'ma', label: '이동평균', desc: '추세 방향', id: 'MASimple@tv-basicstudies' },
  { key: 'bb', label: '볼린저밴드', desc: '변동성 범위', id: 'BB@tv-basicstudies' },
  { key: 'rsi', label: 'RSI', desc: '과매수·과매도', id: 'RSI@tv-basicstudies' },
  { key: 'macd', label: 'MACD', desc: '추세 전환 신호', id: 'MACD@tv-basicstudies' },
  { key: 'stoch', label: '스토캐스틱', desc: '단기 과열', id: 'Stochastic@tv-basicstudies' },
] as const;
export type StudyKey = (typeof STUDIES)[number]['key'];

export interface ChartPrefs {
  interval: ChartInterval;
  style: ChartStyle;
  studies: StudyKey[];
}

export const DEFAULT_PREFS: ChartPrefs = { interval: 'D', style: 'candles', studies: ['volume', 'ma'] };

const US_EXCHANGES = ['NASDAQ', 'NYSE', 'AMEX'];

/** 관심 종목 시장·코드 → TradingView 심볼 (예: NASDAQ:NVDA). 시장을 모르면 코드만 */
export function tvSymbol(market: string | null | undefined, code: string): string {
  const m = (market ?? '').toUpperCase();
  const c = code.trim().toUpperCase();
  return US_EXCHANGES.includes(m) ? `${m}:${c}` : c;
}

/** TradingView 종목 페이지 (위젯을 못 불러올 때 링크) */
export const tvSymbolUrl = (symbol: string) => `https://www.tradingview.com/symbols/${symbol.replace(':', '-')}/`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** localStorage 값(JSON 문자열) → 설정. 없거나 깨지면 기본값, 모르는 값은 버림 */
export function loadChartPrefs(raw: string | null): ChartPrefs {
  if (!raw) return DEFAULT_PREFS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_PREFS;
  }
  if (!isObject(parsed)) return DEFAULT_PREFS;
  const interval = INTERVALS.find((i) => i.key === parsed.interval)?.key ?? DEFAULT_PREFS.interval;
  const style = STYLES.find((s) => s.key === parsed.style)?.key ?? DEFAULT_PREFS.style;
  const saved: unknown = parsed.studies;
  const studies = Array.isArray(saved) ? STUDIES.filter((s) => saved.includes(s.key)).map((s) => s.key) : DEFAULT_PREFS.studies;
  return { interval, style, studies };
}

export interface TradingViewWidgetConfig {
  autosize: true;
  symbol: string;
  interval: ChartInterval;
  timezone: string;
  theme: 'light' | 'dark';
  style: string;
  locale: string;
  hide_top_toolbar: boolean;
  hide_side_toolbar: boolean;
  hide_volume: boolean;
  allow_symbol_change: boolean;
  save_image: boolean;
  calendar: boolean;
  studies: string[];
  support_host: string;
}

/**
 * 내 설정 + 심볼 + 앱 테마 → 위젯 설정 JSON
 * compact(모바일, TODO 041): 위젯 위쪽 도구줄(주기·모양은 우리 도구모음과 겹침)과 왼쪽 그리기 막대를 숨겨 차트 폭 확보
 */
export function widgetConfig(
  prefs: ChartPrefs,
  symbol: string,
  theme: 'light' | 'dark',
  compact = false,
): TradingViewWidgetConfig {
  return {
    autosize: true,
    symbol,
    interval: prefs.interval,
    timezone: 'Asia/Seoul',
    theme,
    style: STYLES.find((s) => s.key === prefs.style)?.code ?? '1',
    locale: 'kr',
    hide_top_toolbar: compact,
    hide_side_toolbar: compact,
    hide_volume: !prefs.studies.includes('volume'),
    allow_symbol_change: false,
    save_image: false,
    calendar: false,
    studies: STUDIES.flatMap((s) => (s.id !== null && prefs.studies.includes(s.key) ? [s.id] : [])),
    support_host: 'https://www.tradingview.com',
  };
}

/** 켜진 보조지표 이름 (목록 순서, 없으면 '없음') */
export function studySummary(studies: StudyKey[]): string {
  const names = STUDIES.filter((s) => studies.includes(s.key)).map((s) => s.label);
  return names.length > 0 ? names.join(' · ') : '없음';
}

/** 두 설정이 같은지 (보조지표 순서는 무시) */
export function samePrefs(a: ChartPrefs, b: ChartPrefs): boolean {
  return a.interval === b.interval && a.style === b.style && a.studies.length === b.studies.length && a.studies.every((s) => b.studies.includes(s));
}
