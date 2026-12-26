// 전체 요약 차트 공용 (TODO 125): 실제 폭 재기, 선 경로
import { useEffect, useRef, useState, type PointerEvent } from 'react';

/** Tailwind sm 과 같은 경계: 이보다 좁으면 차트를 낮게 그림 */
export const PHONE_MAX = 640;

/** 차트를 실제 픽셀 폭으로 그려 글자와 점이 늘어나지 않게 함 */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** 값이 없는 칸(null)은 건너뛰고 이어 그림 */
export const linePath = (points: ([number, number] | null)[]): string =>
  points
    .filter((p): p is [number, number] => p !== null)
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join('');

/** x 위치에 가장 가까운 칸 번호 */
export function nearestIndex(xs: number[], x: number): number {
  let best = 0;
  xs.forEach((v, i) => {
    if (Math.abs(v - x) < Math.abs(xs[best] - x)) best = i;
  });
  return best;
}

const TOUCH_HOLD_MS = 2500;

/** 가리킨 칸 번호. 터치는 손을 떼도 잠시 남겨 값을 읽을 수 있게 하고, 세로로 밀면(스크롤) 바로 지움 */
export function useCrosshair<T extends HTMLElement>(toIndex: (x: number, width: number) => number | null) {
  const [active, setActive] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const point = (e: PointerEvent<T>) => {
    window.clearTimeout(timer.current);
    const box = e.currentTarget.getBoundingClientRect();
    setActive(toIndex(e.clientX - box.left, box.width));
  };
  const clear = () => {
    window.clearTimeout(timer.current);
    setActive(null);
  };
  return {
    active,
    handlers: {
      onPointerDown: point,
      onPointerMove: point,
      onPointerCancel: clear,
      onPointerLeave: (e: PointerEvent<T>) => {
        if (e.pointerType === 'mouse') return clear();
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setActive(null), TOUCH_HOLD_MS);
      },
    },
  };
}

export const TONE = {
  up: 'text-red-600 dark:text-red-400',
  down: 'text-blue-600 dark:text-blue-400',
  neutral: 'text-muted',
  foreigner: 'text-yellow-600 dark:text-yellow-400',
} as const;
export type Tone = keyof typeof TONE;

export const toneOf = (v: number): Tone => (v > 0 ? 'up' : v < 0 ? 'down' : 'neutral');
