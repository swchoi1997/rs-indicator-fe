// 주식 기도원 제단 화면 (TODO 069): 화면 밖에 그린 서비스 차트(SVG)를 캔버스 그림으로 바꾼다.
// SVG 를 계산된 스타일(CSS 변수 색·글꼴)까지 붙여 글로 옮기고 → 그림으로 읽고 → 캔버스에 제목 줄과 함께 그린다.
// 3D 장면은 이 캔버스를 텍스처로 쓴다. 바뀔 때만 다시 그린다 (매 프레임 할 일 없음).

/** 차트 SVG 좌표 크기: TempleChartScreens 가 MacroCandleChart 에 fixedSize 로 넘기는 크기(1000×560). 이 비율로 그려야 글자가 찌그러지지 않는다 */
export const CHART_VIEW_W = 1000;
export const CHART_VIEW_H = 560;
/** 캔버스(텍스처) 크기 px. 3D 판 비율이 여기서 나오므로 바꾸지 않는다 (판이 높아지면 현판이 잘림, TODO 079) */
export const SCREEN_W = 1600;
export const SCREEN_H = 984;
/** 제목 줄 높이: 지수 이름을 크게 (TODO 114) */
export const CAPTION_H = 150;
/** 차트 칸: 제목 줄 아래를 높이로 꽉 채우고 비율 그대로 가운데 */
export const CHART_BOX_H = SCREEN_H - CAPTION_H;
export const CHART_BOX_W = Math.round((CHART_BOX_H * CHART_VIEW_W) / CHART_VIEW_H);
export const CHART_BOX_X = Math.round((SCREEN_W - CHART_BOX_W) / 2);
/** 3D 화면 판의 가로:세로 */
export const SCREEN_ASPECT = SCREEN_W / SCREEN_H;

/** SVG 그림으로 옮길 때 붙이는 계산된 스타일 (클래스·CSS 변수로 정한 색과 글꼴이 그림 안에서도 같게) */
export const SVG_STYLE_PROPS = [
  'display',
  'visibility',
  'opacity',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
  'alignment-baseline',
  'paint-order',
] as const;

/** 계산된 스타일 값을 style 글로 (빈 값은 뺌) */
export function styleText(get: (prop: string) => string, props: readonly string[] = SVG_STYLE_PROPS): string {
  const parts: string[] = [];
  for (const p of props) {
    const v = get(p).trim();
    if (v) parts.push(`${p}:${v}`);
  }
  return parts.join(';');
}

/** SVG 글 → 그림 주소 (data URL) */
export function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

/** 원본 SVG 를 복사하며 요소마다 계산된 스타일을 붙인다. 크기는 차트 좌표 그대로 (width·height 지정) */
export function serializeSvg(svg: SVGSVGElement, width = CHART_VIEW_W, height = CHART_VIEW_H): string {
  const job = startSerialize(svg);
  styleSome(job, Infinity);
  return finishSerialize(job, width, height);
}

interface SerializeJob {
  clone: SVGSVGElement;
  src: Element[];
  dst: Element[];
  i: number;
}

function startSerialize(svg: SVGSVGElement): SerializeJob {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  return { clone, src: [svg, ...Array.from(svg.querySelectorAll('*'))], dst: [clone, ...Array.from(clone.querySelectorAll('*'))], i: 0 };
}

/** 요소마다 스타일 붙이기를 budgetMs 동안만. 다 했으면 true */
function styleSome(job: SerializeJob, budgetMs: number): boolean {
  const end = performance.now() + budgetMs;
  const n = Math.min(job.src.length, job.dst.length);
  while (job.i < n) {
    const cs = getComputedStyle(job.src[job.i]);
    const d = job.dst[job.i];
    d.setAttribute('style', styleText((p) => cs.getPropertyValue(p)));
    d.removeAttribute('class');
    job.i += 1;
    if ((job.i & 15) === 0 && performance.now() > end) break;
  }
  return job.i >= n;
}

function finishSerialize(job: SerializeJob, width: number, height: number): string {
  const { clone } = job;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return new XMLSerializer().serializeToString(clone);
}

/** 쉬는 틈까지 기다림 (TODO 074): requestIdleCallback, 없으면(사파리) 다음 프레임 뒤. 바쁘면 timeoutMs 뒤에는 돈다 */
export function nextIdle(timeoutMs = 250): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => resolve(), { timeout: timeoutMs });
    else requestAnimationFrame(() => window.setTimeout(resolve, 0));
  });
}

/**
 * serializeSvg 를 여러 틈에 나눠서 (TODO 074): 한 번에 sliceMs 만큼 스타일을 붙이고 쉬는 틈을 기다린다.
 * 그 사이 차트가 바뀌어 stale() 이 참이 되면 그만두고 null.
 */
export async function serializeSvgSliced(
  svg: SVGSVGElement,
  stale: () => boolean,
  sliceMs = 8,
  width = CHART_VIEW_W,
  height = CHART_VIEW_H
): Promise<string | null> {
  const job = startSerialize(svg);
  while (!styleSome(job, sliceMs)) {
    await nextIdle();
    if (stale()) return null;
  }
  await nextIdle();
  if (stale()) return null;
  return finishSerialize(job, width, height);
}

/** SVG 글을 그림으로 읽음 */
export async function loadSvgImage(markup: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = svgDataUrl(markup);
  await img.decode();
  return img;
}

export interface ScreenPalette {
  bg: string;
  caption: string;
  ink: string;
  muted: string;
  font: string;
}

/** 제목 줄 오른쪽 조각 (색 점 + 글, 또는 글만) */
export interface CaptionPart {
  text: string;
  color?: string;
  dot?: string;
}

/** 지수 화면 제목 줄 (TODO 079 → 114): 왼쪽 큰 지수 이름 + 작은 note(줄마다), 오른쪽 값 + 등락 */
export interface CaptionQuote {
  value: string;
  change?: string;
  color?: string;
  note?: string[];
}

/** 수급 화면 제목 줄 큰 숫자 하나 (TODO 090): 색 점 + 주체 이름(작게) + 순매수(크게, 부호 색) */
export interface CaptionNumber {
  label: string;
  value: string;
  dot?: string;
  color?: string;
}

export interface ScreenContent {
  title: string;
  /** 있으면 수급 제목 줄로 그림 (right 대신): 오른쪽에 큰 순매수 숫자, 왼쪽에 작은 제목 · note */
  numbers?: CaptionNumber[];
  /** numbers 줄에서 제목 옆에 붙는 작은 글 (예: 14:30 수집) */
  numbersNote?: string;
  right?: CaptionPart[];
  /** 있으면 지수 제목 줄로 그림 (right 대신) */
  quote?: CaptionQuote;
  /** 차트 그림 (없으면 message 를 가운데에) */
  chart?: CanvasImageSource | null;
  message?: string;
}

/**
 * 화면 하나 그리기. 캔버스를 읽을 수 없게 되면(브라우저가 SVG 그림을 막는 경우) 안내 글로 다시 그리고 false.
 * WebGL 은 읽을 수 없는 캔버스를 텍스처로 올리지 못하므로 이 검사가 필요하다.
 */
export function paintScreen(canvas: HTMLCanvasElement, pal: ScreenPalette, content: ScreenContent): boolean {
  if (canvas.width !== SCREEN_W) canvas.width = SCREEN_W;
  if (canvas.height !== SCREEN_H) canvas.height = SCREEN_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }); // 읽기 검사(getImageData)가 GPU 에서 되읽지 않게 (TODO 074)
  if (!ctx) return false;
  const draw = (c: ScreenContent) => {
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    // 제목 줄
    ctx.fillStyle = pal.caption;
    ctx.fillRect(0, 0, SCREEN_W, CAPTION_H);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (c.quote) {
      drawQuoteCaption(ctx, pal, c.title, c.quote);
    } else if (c.numbers && c.numbers.length > 0) {
      drawNumbersCaption(ctx, pal, c.title, c.numbers, c.numbersNote);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `800 112px ${pal.font}`;
      ctx.fillText(c.title, 36, CAPTION_H / 2 + 2, SCREEN_W * 0.55);
    }
    let x = SCREEN_W - 36;
    ctx.textAlign = 'right';
    for (const part of c.quote || (c.numbers && c.numbers.length > 0) ? [] : [...(c.right ?? [])].reverse()) {
      ctx.font = `600 32px ${pal.font}`;
      ctx.fillStyle = part.color ?? pal.muted;
      ctx.fillText(part.text, x, CAPTION_H / 2 + 2);
      x -= ctx.measureText(part.text).width;
      if (part.dot) {
        ctx.fillStyle = part.dot;
        ctx.beginPath();
        ctx.arc(x - 16, CAPTION_H / 2, 9, 0, Math.PI * 2);
        ctx.fill();
        x -= 32;
      }
      x -= 26;
    }
    if (c.chart) {
      ctx.drawImage(c.chart, CHART_BOX_X, CAPTION_H, CHART_BOX_W, CHART_BOX_H);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.muted;
      ctx.font = `500 44px ${pal.font}`;
      ctx.fillText(c.message ?? '', SCREEN_W / 2, CAPTION_H + (SCREEN_H - CAPTION_H) / 2);
    }
  };
  draw(content);
  try {
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch (err) {
    console.error('제단 화면 그림을 읽을 수 없어 안내 글로 바꿉니다:', err);
    canvas.width = SCREEN_W; // 막힌 캔버스를 비움
    draw({ title: content.title, message: '차트를 불러오지 못했어요' });
    return false;
  }
}

/**
 * 지수 제목 줄 (TODO 079 → 114): 왼쪽에 지수 이름을 아주 크게 + 작은 note, 오른쪽에 값(기본색) + 등락(빨강/파랑).
 */
function drawQuoteCaption(ctx: CanvasRenderingContext2D, pal: ScreenPalette, title: string, q: CaptionQuote) {
  const PAD = 36;
  const GAP = 28;
  const midY = CAPTION_H / 2 + 3;
  ctx.textBaseline = 'middle';

  // 오른쪽부터: 등락 → 값
  let x = SCREEN_W - PAD;
  ctx.textAlign = 'right';
  if (q.change) {
    ctx.font = `700 44px ${pal.font}`;
    ctx.fillStyle = q.color ?? pal.ink;
    ctx.fillText(q.change, x, midY);
    x -= ctx.measureText(q.change).width + GAP;
  }
  ctx.font = `800 70px ${pal.font}`;
  ctx.fillStyle = pal.ink;
  ctx.fillText(q.value, x, midY);
  x -= ctx.measureText(q.value).width + GAP * 2;

  // 왼쪽: 지수 이름 (남는 폭 안에서) + 그 옆 작은 글 (자리가 있을 때만)
  const room = x - PAD;
  if (room <= 80) return;
  ctx.textAlign = 'left';
  ctx.font = `800 112px ${pal.font}`;
  ctx.fillStyle = pal.ink;
  ctx.fillText(title, PAD, midY, room);
  const noteX = PAD + ctx.measureText(title).width + GAP;
  if (!q.note || q.note.length === 0) return;
  ctx.font = `600 32px ${pal.font}`;
  if (noteX + Math.max(...q.note.map((n) => ctx.measureText(n).width)) > x) return;
  ctx.fillStyle = pal.muted;
  const lineH = 42;
  q.note.forEach((n, i, a) => ctx.fillText(n, noteX, midY + (i - (a.length - 1) / 2) * lineH));
}

/**
 * 수급 제목 줄 (TODO 090): 오른쪽에 주체별 최신 순매수를 크게 (점 + 이름 + 값), 왼쪽에 작은 제목.
 * 폭이 모자라면 숫자 글자를 줄이고(최소 0.6배), 그래도 제목과 겹치면 제목을 줄여 그린다. 제목 위로는 겹치지 않는다.
 */
function drawNumbersCaption(ctx: CanvasRenderingContext2D, pal: ScreenPalette, title: string, nums: CaptionNumber[], note?: string) {
  const PAD = 36;
  const midY = CAPTION_H / 2 + 3;
  const maxNumbersW = SCREEN_W * 0.64;
  ctx.textBaseline = 'middle';

  const measure = (k: number) => {
    let total = 0;
    const widths = nums.map((n) => {
      ctx.font = `600 ${Math.round(26 * k)}px ${pal.font}`;
      const lw = ctx.measureText(n.label).width;
      ctx.font = `800 ${Math.round(46 * k)}px ${pal.font}`;
      const vw = ctx.measureText(n.value).width;
      const w = 18 * k + 10 * k + lw + 10 * k + vw; // 점 지름 + 간격 + 이름 + 간격 + 값
      total += w;
      return { lw, vw, w };
    });
    return { total: total + 34 * (nums.length - 1), widths };
  };
  let k = 1;
  let m = measure(k);
  while (m.total > maxNumbersW && k > 0.6) {
    k = Math.max(0.6, k - 0.05);
    m = measure(k);
  }

  // 오른쪽부터 (마지막 주체 → 첫 주체)
  let x = SCREEN_W - PAD;
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i];
    const { vw, lw, w } = m.widths[i];
    ctx.textAlign = 'right';
    ctx.font = `800 ${Math.round(46 * k)}px ${pal.font}`;
    ctx.fillStyle = n.color ?? pal.ink;
    ctx.fillText(n.value, x, midY);
    const labelRight = x - vw - 10 * k;
    ctx.font = `600 ${Math.round(26 * k)}px ${pal.font}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(n.label, labelRight, midY);
    if (n.dot) {
      ctx.fillStyle = n.dot;
      ctx.beginPath();
      ctx.arc(labelRight - lw - 10 * k - 9 * k, CAPTION_H / 2 + 1, 9 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    x -= w + 34;
  }

  // 왼쪽: 제목 · note (남는 폭 안에서, 줄여서)
  const room = x + 34 - PAD - 28;
  if (room > 80) {
    ctx.textAlign = 'left';
    ctx.font = `700 34px ${pal.font}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(note ? `${title} · ${note}` : title, PAD, midY, room);
  }
}

// ---------- 제목 줄 글 ----------

/** YYYYMMDD → MM.DD */
export const shortDate = (ymd: string) => (ymd.length === 8 ? `${ymd.slice(4, 6)}.${ymd.slice(6)}` : ymd);

/** 수급 화면 제목: 오늘이면 (오늘), 아니면 그 거래일 */
export function flowTitle(indexLabel: string, dt: string | undefined, todayYmd: string): string {
  const when = !dt || dt === todayYmd ? '오늘' : shortDate(dt);
  return `${indexLabel} 주체별 순매수 (${when})`;
}

const fmt2 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 지수 값·등락 글 (TODO 079): value "6,808.21", change "▲ 65.47 (+0.97%)" (전일 없으면 change 없음) */
export function indexChangeText(close: number, prevClose: number | null): { value: string; change?: string; up: boolean } {
  const value = fmt2(close);
  if (prevClose === null || prevClose === 0) return { value, up: true };
  const diff = close - prevClose;
  const pct = (diff / Math.abs(prevClose)) * 100;
  const up = diff >= 0;
  return { value, change: `${up ? '▲' : '▼'} ${fmt2(Math.abs(diff))} (${up ? '+' : '-'}${Math.abs(pct).toFixed(2)}%)`, up };
}

/** 시세판 한 칸 (TODO 096 → 114): 지수 이름 · 값 · 등락 폭 · 등락률. 값이 없으면 message */
export interface IndexBoardCell {
  label: string;
  value?: string;
  diff?: string;
  pct?: string;
  sign: 'up' | 'down' | 'zero';
  message?: string;
}

/** 값이 있는 시세판 칸. 전일 종가가 없으면 값만, 반올림해 0.00% 면 zero */
export function indexBoardCell(label: string, close: number, prevClose: number | null): IndexBoardCell {
  const value = fmt2(close);
  if (prevClose === null || prevClose === 0) return { label, value, sign: 'zero' };
  const d = close - prevClose;
  const rate = Math.abs((d / Math.abs(prevClose)) * 100).toFixed(2);
  const diff = fmt2(Math.abs(d));
  if (Number(rate) === 0) return { label, value, diff, pct: '0.00%', sign: 'zero' };
  return { label, value, diff: `${d > 0 ? '▲' : '▼'} ${diff}`, pct: `${d > 0 ? '+' : '-'}${rate}%`, sign: d > 0 ? 'up' : 'down' };
}

/** 순매수(원) → 억 단위 글 (TODO 090): 부호(+/-), 천 단위 쉼표, 반올림. 0 이거나 반올림하면 0 이면 "0억" */
export function formatNetEok(won: number): { text: string; sign: 'up' | 'down' | 'zero' } {
  if (!Number.isFinite(won)) return { text: '-', sign: 'zero' };
  const eok = Math.round(Math.abs(won) / 1e8);
  if (eok === 0) return { text: '0억', sign: 'zero' };
  const up = won > 0;
  return { text: `${up ? '+' : '-'}${eok.toLocaleString('en-US')}억`, sign: up ? 'up' : 'down' };
}

export interface FlowNetRow {
  individual_net: number;
  foreigner_net: number;
  institution_net: number;
}

export interface FlowNumber {
  key: 'individual' | 'foreigner' | 'institution';
  label: string;
  text: string;
  sign: 'up' | 'down' | 'zero';
}

/** 수급 화면 큰 숫자 (TODO 090): 차트 마지막 점(= items 의 마지막 항목)의 개인·외국인·기관 순매수. 비면 빈 배열 */
export function flowNumbers(items: readonly FlowNetRow[]): FlowNumber[] {
  if (items.length === 0) return [];
  const last = items[items.length - 1];
  const defs = [
    { key: 'individual', label: '개인', won: last.individual_net },
    { key: 'foreigner', label: '외국인', won: last.foreigner_net },
    { key: 'institution', label: '기관', won: last.institution_net },
  ] as const;
  return defs.map((d) => ({ key: d.key, label: d.label, ...formatNetEok(d.won) }));
}
