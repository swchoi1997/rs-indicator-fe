// 캔들 차트 계산 (TODO 124): 좌표는 모두 화면 픽셀

const MAX_BODY = 14;
const MIN_BODY_HEIGHT = 1.5;

/** 몸통 자리: 칸의 62%, 아주 좁은 칸에서는 80% (캔들끼리 붙지 않게) */
export function candleBox(centerX: number, slot: number, yOpen: number, yClose: number) {
  const width = Math.min(MAX_BODY, slot * (slot < 3 ? 0.8 : 0.62));
  const height = Math.max(Math.abs(yClose - yOpen), MIN_BODY_HEIGHT);
  return {
    x: centerX - width / 2,
    y: Math.min(yOpen, yClose),
    width,
    height,
    radius: Math.min(2, width / 3, height / 2),
  };
}

/** 글씨끼리 gap 이상 떨어지게 세로 위치를 벌림 (받은 순서대로 돌려줌, min~max 안) */
export function spreadLabels(ys: number[], gap: number, min: number, max: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
  const out = [...ys];
  order.forEach((idx, k) => {
    out[idx] = Math.max(out[idx], k === 0 ? min : out[order[k - 1]] + gap);
  });
  for (let k = order.length - 1; k >= 0; k--) {
    const idx = order[k];
    out[idx] = Math.min(out[idx], k === order.length - 1 ? max : out[order[k + 1]] - gap);
  }
  return out;
}

/** 가운데 정렬 글씨가 오른쪽 선 끝 숫자(endX 부터, 세로 endYs)와 높이가 겹치면 그 왼쪽으로 옮긴 x */
export const clearOfEndLabels = (x: number, y: number, width: number, endX: number, endYs: number[], gap: number): number =>
  endYs.some((e) => Math.abs(e - y) < gap) ? Math.min(x, endX - 4 - width / 2) : x;

/** 봉을 그릴 폭: 마지막 봉 뒤(미래 구름 칸)에 선 끝 숫자 자리(room)가 모자란 만큼만 줄임 */
export const plotWidthWithRoom = (width: number, slots: number, candles: number, room: number): number =>
  candles > 0 ? Math.max(1, Math.min(width, ((width - room) * slots) / candles)) : width;

/** 단위(pt·원·엔)와 % 앞뒤 빈칸을 뺀 짧은 값 */
export const shortValue = (text: string): string => text.replace(/\s*(pt|원|엔)$/, '').replace(/\s+/g, '');

/** 가격축 글씨: 짧은 값으로, 소수가 모두 0이면 소수도 뺌 (퍼센트는 자릿수를 지킴) */
export function axisTexts(texts: string[]): string[] {
  const short = texts.map(shortValue);
  return short.every((t) => /\.0+$/.test(t)) ? short.map((t) => t.replace(/\.0+$/, '')) : short;
}

const DATE_LABEL_SPACE = 88;

/** 가로축 날짜 수 (2~6개) */
export const dateTickCount = (plotWidth: number): number =>
  Math.max(2, Math.min(6, Math.floor(plotWidth / DATE_LABEL_SPACE) + 1));
