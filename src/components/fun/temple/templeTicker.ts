// 주식 기도원 시세 전광판 (TODO 077): 일주문 아래 판에 지수·거시 시세가 오른쪽에서 왼쪽으로 흐른다.
// 한 줄로 이은 띠 그림이 길어 (휴대폰 GPU 의 텍스처 한도) 폭 TICKER_ROW_W 씩 잘라 여러 줄로 캔버스에 쌓고,
// 장면의 셰이더가 띠 위치 → (줄, x) 로 바꿔 읽는다 (TempleScene). 흐르기는 셰이더 값만 바꿈 (매 프레임 다시 그리지 않음).
// 그림은 데이터나 테마가 바뀔 때만 새로 그린다.
import { INDEX_CODES, MACRO_SYMBOLS, formatQuoteValue, type Quote } from '../../home/homeModel.ts';
import type { ThemeMode } from '../../../types';

/** 줄 높이·폭 (px). 판은 가로:세로 8:1 이라 한 번에 보이는 폭은 8줄 높이 */
export const TICKER_ROW_H = 128;
export const TICKER_ROW_W = 2048;
export const TICKER_VIS_W = TICKER_ROW_H * 8;
/** 흐르는 빠르기 (px/초, 판 8m = 1024px 이라 약 1.1m/초) */
export const TICKER_SPEED_PX = 140;

export interface TickerItem {
  name: string;
  value: string;
  /** 전일 대비 % (없으면 null) */
  pct: number | null;
}

export type TickerState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: TickerItem[] };

/** 받은 시세 → 판에 올릴 순서 (지수 4개, 거시 6개). 못 받은 것은 뺀다 */
export function tickerItems(quotes: Record<string, Quote>): TickerItem[] {
  const list = [...INDEX_CODES.map((i) => ({ code: i.code, name: i.name })), ...MACRO_SYMBOLS.map((m) => ({ code: m.symbol, name: m.name }))];
  const out: TickerItem[] = [];
  for (const { code, name } of list) {
    const q = quotes[code];
    if (!q || !Number.isFinite(q.value)) continue;
    out.push({ name, value: formatQuoteValue(q.value, code), pct: Number.isFinite(q.changePct) ? q.changePct : null });
  }
  return out;
}

export type PartKind = 'name' | 'value' | 'up' | 'down' | 'flat' | 'sep';

/** 등락 글 (상승 ▲, 하락 ▼, 보합은 부호 없이) */
export function pctText(pct: number | null): { text: string; kind: 'up' | 'down' | 'flat' } {
  if (pct === null) return { text: '-', kind: 'flat' };
  const r = Math.round(pct * 100) / 100;
  if (r > 0) return { text: `▲ ${r.toFixed(2)}%`, kind: 'up' };
  if (r < 0) return { text: `▼ ${Math.abs(r).toFixed(2)}%`, kind: 'down' };
  return { text: '0.00%', kind: 'flat' };
}

export interface TickerLayout {
  parts: { x: number; text: string; kind: PartKind }[];
  /** 띠 전체 폭 (px): 마지막 항목 뒤 간격까지 (처음으로 이어지게) */
  width: number;
}

const GAP_NAME = 22;
const GAP_VALUE = 18;
const GAP_ITEM = 90;

/** 항목을 한 줄로 늘어놓기 (measure: 글 폭 px). 띠가 판보다 짧으면 판 폭까지 늘려 같은 항목이 한 화면에 두 번 보이지 않게 */
export function layoutTicker(items: TickerItem[], measure: (text: string, kind: PartKind) => number): TickerLayout {
  const parts: TickerLayout['parts'] = [];
  // 첫 항목은 0 에서: 끝(마지막 항목 + 간격) 다음이 곧 처음이라 이음매 간격이 항목 사이와 같다
  let x = 0;
  for (const it of items) {
    parts.push({ x, text: it.name, kind: 'name' });
    x += measure(it.name, 'name') + GAP_NAME;
    parts.push({ x, text: it.value, kind: 'value' });
    x += measure(it.value, 'value') + GAP_VALUE;
    const p = pctText(it.pct);
    parts.push({ x, text: p.text, kind: p.kind });
    x += measure(p.text, p.kind);
    // 항목 사이 점
    parts.push({ x: x + GAP_ITEM / 2, text: '·', kind: 'sep' });
    x += GAP_ITEM;
  }
  return { parts, width: Math.max(TICKER_VIS_W, Math.ceil(x)) };
}

/** 띠 폭 → 캔버스 줄 수 */
export const tickerRows = (width: number) => Math.max(1, Math.ceil(width / TICKER_ROW_W));

interface TickerPalette {
  bg: string;
  name: string;
  value: string;
  up: string;
  down: string;
  flat: string;
  sep: string;
}

// 상승 빨강·하락 파랑 (사이트 관례: 라이트 red-600/blue-600, 다크 red-400/blue-400)
const PALETTE: Record<ThemeMode, TickerPalette> = {
  dark: { bg: '#121419', name: '#a8a49c', value: '#f4f1ea', up: '#f87171', down: '#60a5fa', flat: '#a8a49c', sep: '#5b5850' },
  light: { bg: '#f6f5f4', name: '#615d57', value: '#1f1d1a', up: '#dc2626', down: '#2563eb', flat: '#615d57', sep: '#b9b2a6' },
};

const FONT_STACK = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const FONT: Record<PartKind, string> = {
  name: `600 50px ${FONT_STACK}`,
  value: `700 58px ${FONT_STACK}`,
  up: `700 52px ${FONT_STACK}`,
  down: `700 52px ${FONT_STACK}`,
  flat: `700 52px ${FONT_STACK}`,
  sep: `700 58px ${FONT_STACK}`,
};

/** 판 그림 (캔버스) + 셰이더가 읽는 값 */
export interface TickerPicture {
  canvas: HTMLCanvasElement;
  /** 띠 전체 폭 (px) */
  stripW: number;
  /** 캔버스 한 줄 폭 (px) */
  rowW: number;
  rows: number;
  /** false 면 흐르지 않음 (안내 글) */
  scroll: boolean;
}

function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  return [c, ctx];
}

/** 상태 → 판 그림. 시세가 있으면 흐르는 띠, 아니면 가운데 안내 글 (불러오는 중 / 실패 / 데이터 없음) */
export function drawTicker(state: TickerState, theme: ThemeMode): TickerPicture {
  const pal = PALETTE[theme];
  const items = state.status === 'ready' ? state.items : [];
  if (items.length === 0) {
    const msg = state.status === 'loading' ? '시세를 불러오는 중…' : state.status === 'error' ? '시세를 불러오지 못했어요' : '데이터가 없습니다.';
    const [c, ctx] = canvas2d(TICKER_VIS_W, TICKER_ROW_H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = pal.name;
    ctx.font = FONT.name;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, TICKER_VIS_W / 2, TICKER_ROW_H / 2 + 2, TICKER_VIS_W - 80);
    return { canvas: c, stripW: TICKER_VIS_W, rowW: TICKER_VIS_W, rows: 1, scroll: false };
  }
  const [, probe] = canvas2d(1, 1);
  const layout = layoutTicker(items, (text, kind) => {
    probe.font = FONT[kind];
    return probe.measureText(text).width;
  });
  const rows = tickerRows(layout.width);
  const [c, ctx] = canvas2d(TICKER_ROW_W, rows * TICKER_ROW_H);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.textBaseline = 'middle';
  // 줄 r 에는 띠의 [r·폭, (r+1)·폭) 구간: 줄마다 잘라 그린다 (줄 경계에 걸친 글도 양쪽에 이어짐)
  for (let r = 0; r < rows; r++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, r * TICKER_ROW_H, TICKER_ROW_W, TICKER_ROW_H);
    ctx.clip();
    ctx.translate(-r * TICKER_ROW_W, r * TICKER_ROW_H);
    for (const p of layout.parts) {
      ctx.font = FONT[p.kind];
      ctx.textAlign = p.kind === 'sep' ? 'center' : 'left';
      ctx.fillStyle = pal[p.kind];
      ctx.fillText(p.text, p.x, TICKER_ROW_H / 2 + 3);
    }
    ctx.restore();
  }
  return { canvas: c, stripW: layout.width, rowW: TICKER_ROW_W, rows, scroll: true };
}
