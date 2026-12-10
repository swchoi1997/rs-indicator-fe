/**
 * 차트 러너 게임 규칙 (TODO 062 → 064)
 */

import { describe, it, expect } from './harness.ts';
import {
  BASE_Y,
  CANDLE_PITCH,
  CUSTOM_LENGTH,
  MIN_BODY_H,
  NAMED_WINDOWS,
  RUNNER_ASSETS,
  availableWindows,
  buildCandles,
  cleanOhlc,
  customWindow,
  formatTime,
  isBetterRecord,
  maxClimbPct,
  namedWindow,
  windowSummary,
  type OhlcPoint,
} from '../src/components/fun/runner/runnerModel.ts';

const ymdPlus = (ymd: string, days: number): string => {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) + days * 86400000);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
};
const bar = (date: string, o: number, h: number, l: number, c: number): OhlcPoint => ({ date, open: o, high: h, low: l, close: c });
const flatBars = (n: number, start = '20200101', v = 100) => Array.from({ length: n }, (_, i) => bar(ymdPlus(start, i), v, v, v, v));

describe('runner: OHLC 정리', () => {
  it('없는 시가·고가·저가는 종가로, 고가·저가는 몸통을 감쌈, 날짜순', () => {
    const out = cleanOhlc([
      { date: '20240103', close: 10, open: 12, high: 11, low: 9 },
      { date: '20240102', value: 5 },
      { date: 'bad', close: 1 },
      { date: '20240104', close: 0 },
    ]);
    expect(out.length).toBe(2);
    expect(out[0]).toEqual({ date: '20240102', open: 5, high: 5, low: 5, close: 5 });
    expect(out[1].high).toBe(12); // 시가 12 가 고가 11 보다 높으면 고가를 12 로
    expect(out[1].low).toBe(9);
  });
});

describe('runner: 3D 캔들', () => {
  it('몸통·꼬리 위치와 상승·하락', () => {
    const m = buildCandles([bar('20240102', 100, 110, 90, 105), bar('20240103', 105, 106, 95, 100)], 100);
    const [a, b] = m.candles;
    expect(a.x).toBe(CANDLE_PITCH / 2);
    expect(b.x).toBe(CANDLE_PITCH * 1.5);
    expect(a.up).toBe(true);
    expect(b.up).toBe(false);
    expect(a.wickLow).toBe(BASE_Y); // 구간 최저가 = BASE_Y
    expect(a.bodyBottom < a.bodyTop).toBe(true);
    expect(a.wickHigh > a.bodyTop).toBe(true);
    expect(b.changePct).toBe(-4.76);
  });

  it('도지(시가=종가)도 최소 두께, 윗면은 그대로', () => {
    const m = buildCandles([bar('20240102', 100, 110, 90, 100), bar('20240103', 90, 95, 85, 92)], 100);
    const a = m.candles[0];
    expect(Math.round((a.bodyTop - a.bodyBottom) * 1000) / 1000 >= MIN_BODY_H).toBe(true);
  });

  it('큰 오르막이 있으면 세로를 줄여 모든 오르막 ≤ 한도', () => {
    const pts = [...flatBars(40), bar('20200301', 100, 200, 100, 200), ...flatBars(40, '20200302', 200)];
    const limit = 2.5;
    const m = buildCandles(pts, limit);
    expect(m.scaled).toBe(true);
    expect(m.maxClimbIndex).toBe(40);
    for (let i = 1; i < m.candles.length; i++) expect(m.candles[i].bodyTop - m.candles[i - 1].bodyTop <= limit + 1e-6).toBe(true);
    expect(maxClimbPct(pts, m.maxClimbIndex)).toBe(100);
  });

  it('오르막이 작으면 기본 높이(맵 길이의 1/4) 그대로', () => {
    const pts = Array.from({ length: 60 }, (_, i) => bar(ymdPlus('20200101', i), 100 + i * 0.1, 100 + i * 0.1 + 0.05, 100 + i * 0.1 - 0.05, 100 + i * 0.1));
    const m = buildCandles(pts, 3);
    expect(m.scaled).toBe(false);
    const top = Math.max(...m.candles.map((c) => c.wickHigh));
    expect(Math.round((top - BASE_Y) * 100) / 100).toBe(Math.round(60 * CANDLE_PITCH * 0.25 * 100) / 100);
  });
});

describe('runner: 구간 고르기', () => {
  const long = flatBars(400, '20000101');

  it('직접 고르기: 시작 날짜부터 120거래일, 모자라면 앞당김', () => {
    const w = customWindow(long, long[10].date);
    expect(w?.points.length).toBe(CUSTOM_LENGTH);
    expect(w?.points[0].date).toBe(long[10].date);
    expect(w?.shifted).toBe(false);
    const late = customWindow(long, long[390].date);
    expect(late?.points[late.points.length - 1].date).toBe(long[399].date);
    expect(late?.shifted).toBe(true);
    expect(customWindow(long, '29990101')).toBeNull();
  });

  it('최근 구간 = 마지막 120거래일, 이름 붙은 구간은 데이터가 덮을 때만', () => {
    expect(namedWindow(long, NAMED_WINDOWS[0])?.length).toBe(CUSTOM_LENGTH);
    const data = flatBars(900, '20200101');
    const keys = availableWindows(data).map((w) => w.key);
    expect(keys.includes('covid-2020')).toBe(true);
    expect(keys.includes('trade-war-2018')).toBe(false);
    const covid = NAMED_WINDOWS.find((w) => w.key === 'covid-2020')!;
    expect(namedWindow(data.filter((p) => p.date >= '20200301'), covid)).toBeNull();
  });
});

describe('runner: 기록·요약', () => {
  it('빠를수록, 같으면 덜 떨어질수록 좋은 기록', () => {
    expect(isBetterRecord({ timeMs: 1000, falls: 3 }, null)).toBe(true);
    expect(isBetterRecord({ timeMs: 900, falls: 9 }, { timeMs: 1000, falls: 0 })).toBe(true);
    expect(isBetterRecord({ timeMs: 1000, falls: 1 }, { timeMs: 1000, falls: 2 })).toBe(true);
    expect(isBetterRecord({ timeMs: 1100, falls: 0 }, { timeMs: 1000, falls: 2 })).toBe(false);
  });

  it('시간 표시', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(65_430)).toBe('1:05.4');
  });

  it('구간 등락·최대 낙폭·최대 상승', () => {
    const s = windowSummary([
      { date: '20200101', close: 100 },
      { date: '20200102', close: 50 },
      { date: '20200103', close: 150 },
      { date: '20200104', close: 120 },
    ]);
    expect(s.totalPct).toBe(20);
    expect(s.maxDrawdownPct).toBe(-50);
    expect(s.maxRisePct).toBe(200);
  });

  it('자산 6개, 모두 차트 화면으로 가는 메뉴 정보가 있음', () => {
    expect(RUNNER_ASSETS.length).toBe(6);
    for (const a of RUNNER_ASSETS) expect(a.nav.category === 'MARKET' || a.nav.category === 'MACRO').toBe(true);
  });
});
