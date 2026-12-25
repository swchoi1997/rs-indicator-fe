// 전체 요약 차트 공용 (TODO 125): 실제 폭 재기, 선 경로
import { useEffect, useRef, useState } from 'react';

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

export const TONE = {
  up: 'text-red-600 dark:text-red-400',
  down: 'text-blue-600 dark:text-blue-400',
  neutral: 'text-muted',
  foreigner: 'text-yellow-600 dark:text-yellow-400',
} as const;
export type Tone = keyof typeof TONE;

export const toneOf = (v: number): Tone => (v > 0 ? 'up' : v < 0 ? 'down' : 'neutral');
