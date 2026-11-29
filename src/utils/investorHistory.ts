import dayjs from 'dayjs';
import type { MarketIndexCandle } from '../api/types';

// YYYYMMDD → Dayjs (customParseFormat 플러그인 미사용)
export const parseDt = (dt: string) => dayjs(`${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`);

// 주봉 매칭 키: 해당 주 월요일 (수급 주봉 dt와 지수 주봉 date가 주 안의 다른 날짜일 수 있음)
export const weekKey = (dt: string): string => {
  const d = parseDt(dt);
  return d.subtract((d.day() + 6) % 7, 'day').format('YYYYMMDD');
};

export interface Streak {
  sign: 1 | -1 | 0;
  count: number;
}

// 최신순 값 배열의 맨 앞부터 같은 부호가 몇 번 연속되는지 (0은 연속을 끊음)
export const consecutiveStreak = (newestFirst: number[]): Streak => {
  const first = newestFirst[0];
  if (first === undefined || first === 0) return { sign: 0, count: 0 };
  const sign = first > 0 ? 1 : -1;
  let count = 0;
  for (const v of newestFirst) {
    if (Math.sign(v) !== sign) break;
    count += 1;
  }
  return { sign, count };
};

export interface IndexPoint {
  close: number;
  changePct: number | null;
}

// 지수 캔들(오름차순 무관)을 날짜(일봉) 또는 주 키(주봉)로 조회할 수 있게 변환, 등락률은 직전 캔들 종가 대비
export const buildIndexLookup = (candles: MarketIndexCandle[], weekly: boolean): Map<string, IndexPoint> => {
  const sorted = [...candles]
    .filter((c) => typeof c.close === 'number')
    .sort((a, b) => a.date.localeCompare(b.date));
  const lookup = new Map<string, IndexPoint>();
  sorted.forEach((c, idx) => {
    const close = c.close as number;
    const prevClose = idx > 0 ? sorted[idx - 1].close : undefined;
    const changePct = prevClose ? ((close - prevClose) / prevClose) * 100 : null;
    lookup.set(weekly ? weekKey(c.date) : c.date, { close, changePct });
  });
  return lookup;
};

// 히트맵 셀 배경 투명도: 열 내 최대 절대값 대비 비율 (sqrt로 작은 값도 보이게), 0~maxAlpha
export const heatAlpha = (val: number, maxAbs: number, maxAlpha = 0.32): number => {
  if (!val || !maxAbs) return 0;
  return Math.min(1, Math.sqrt(Math.abs(val) / maxAbs)) * maxAlpha;
};

// CSV 한 줄 (쉼표/따옴표/줄바꿈이 있으면 따옴표로 감싸기)
export const toCsvLine = (cells: (string | number | null | undefined)[]): string =>
  cells
    .map((cell) => {
      const s = cell == null ? '' : String(cell);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    })
    .join(',');
