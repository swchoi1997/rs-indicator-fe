/**
 * 주식 기도원 앞마당 (TODO 077): 걷는 범위, 내 개미 부딪힘, 카메라 상자, 시세 전광판 배치·글
 */

import { describe, it, expect } from './harness.ts';
import { ANT_RADIUS_CM, SPAWN_Z, X_MAX, X_MIN, Z_MAX, pushOut, type Obstacles } from '../src/components/fun/temple/templeModel.ts';
import { CAMERA_YARD, armClampT, templeSolids } from '../src/components/fun/temple/templeCamera.ts';
import { BELFRY, GATE_Z, PAGODA, PATH_HALF_W, PATH_LANTERNS, POND, TICKER_BOARD, yardObstacles, yardSolids } from '../src/components/fun/temple/templeYard.ts';
import {
  TICKER_ROW_W,
  TICKER_VIS_W,
  layoutTicker,
  pctText,
  tickerItems,
  tickerRows,
  type TickerItem,
} from '../src/components/fun/temple/templeTicker.ts';
import type { Quote } from '../src/components/home/homeModel.ts';

const ONE: Obstacles = { rects: [0, 0, 200, 100] };

describe('앞마당: 내 개미 부딪힘', () => {
  it('상자 밖 멀리는 그대로', () => {
    expect(pushOut(-100, 50, ONE)).toEqual({ x: -100, z: 50 });
    expect(pushOut(100, 300, ONE)).toEqual({ x: 100, z: 300 });
  });

  it('면 가까이는 반지름만큼 밖으로, 옆으로 미끄러짐은 그대로', () => {
    const p = pushOut(-10, 40, ONE);
    expect(p.x).toBeCloseTo(-ANT_RADIUS_CM, 6);
    expect(p.z).toBeCloseTo(40, 6);
    const q = pushOut(120, 110, ONE);
    expect(q.x).toBeCloseTo(120, 6);
    expect(q.z).toBeCloseTo(100 + ANT_RADIUS_CM, 6);
  });

  it('모서리는 둥글게', () => {
    const p = pushOut(-10, -10, ONE);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(ANT_RADIUS_CM, 6);
    expect(p.x).toBeLessThan(0);
    expect(p.z).toBeLessThan(0);
  });

  it('상자 안이면 가장 가까운 면으로 빼냄', () => {
    expect(pushOut(190, 50, ONE)).toEqual({ x: 200 + ANT_RADIUS_CM, z: 50 });
    expect(pushOut(100, 5, ONE)).toEqual({ x: 100, z: -ANT_RADIUS_CM });
  });

  it('붙은 상자 둘 사이에 끼어도 빠져나옴', () => {
    const two: Obstacles = { rects: [0, 0, 100, 100, 100, 0, 200, 100] };
    const p = pushOut(100, 90, two);
    expect(p.z).toBeGreaterThanOrEqual(100 + ANT_RADIUS_CM - 1e-6);
  });

  it('결과는 걷는 범위 안', () => {
    const edge: Obstacles = { rects: [X_MAX - 20, 0, X_MAX + 100, 100] };
    const p = pushOut(X_MAX - 5, 50, edge);
    expect(p.x).toBeLessThanOrEqual(X_MAX);
    expect(p.x).toBeGreaterThanOrEqual(X_MIN);
  });
});

describe('앞마당 배치', () => {
  const obs = yardObstacles();
  const inAny = (x: number, z: number) => {
    const r = obs.rects;
    for (let i = 0; i < r.length; i += 4) if (x >= r[i] - ANT_RADIUS_CM && x <= r[i + 2] + ANT_RADIUS_CM && z >= r[i + 1] - ANT_RADIUS_CM && z <= r[i + 3] + ANT_RADIUS_CM) return true;
    return false;
  };

  it('석탑·연못·범종각·석등이 있고, 일부라도 걸어 닿을 수 있는 곳(28m 안)에 있다', () => {
    expect(obs.rects.length).toBe(4 * (3 + PATH_LANTERNS.length + 2));
    expect((PAGODA.z - PAGODA.base) * 100).toBeLessThan(Z_MAX);
    expect(POND.z0 * 100).toBeLessThan(Z_MAX);
    expect((BELFRY.z - BELFRY.base) * 100).toBeLessThan(Z_MAX);
    expect(Math.abs(PAGODA.x) * 100 + PAGODA.base * 100).toBeLessThan(X_MAX);
  });

  it('가운데 길·입장 자리·마루 끝은 막히지 않음', () => {
    for (let z = SPAWN_Z; z <= Z_MAX; z += 50) {
      expect(inAny(0, z)).toBe(false);
      expect(inAny((PATH_HALF_W - 0.2) * 100, z)).toBe(false);
    }
    for (let x = X_MIN; x <= X_MAX; x += 100) expect(inAny(x, SPAWN_Z)).toBe(false);
  });

  it('석탑으로 걸어 들어가면 기단 앞에서 멈춤', () => {
    const z = PAGODA.z * 100;
    const front = (PAGODA.x + PAGODA.base) * 100;
    const p = pushOut(front - 30, z, obs);
    expect(p.x).toBeCloseTo(front + ANT_RADIUS_CM, 6);
  });

  it('전광판은 일주문 기둥 앞, 걸을 수 있는 끝에서 8m 쯤', () => {
    expect(TICKER_BOARD.z).toBeLessThan(GATE_Z - 0.42);
    expect(TICKER_BOARD.z - Z_MAX / 100).toBeGreaterThan(7);
    expect(TICKER_BOARD.z - Z_MAX / 100).toBeLessThan(8.5);
    expect(TICKER_BOARD.w / TICKER_BOARD.h).toBe(TICKER_VIS_W / 128);
  });
});

describe('앞마당 카메라 상자', () => {
  const { walls, props } = templeSolids(-11.4, -6.9);

  it('앞마당 상자가 카메라 상자에 들어감', () => {
    const y = yardSolids();
    expect(walls.length % 6).toBe(0);
    expect(props.length % 6).toBe(0);
    expect(y.walls.length).toBe(4 * 6);
    // 마지막 상자들이 앞마당 것
    expect(Array.from(walls.slice(walls.length - y.walls.length))).toEqual(y.walls.map((v) => Math.fround(v)));
  });

  it('범종각 쪽으로 카메라 팔이 지붕을 지나면 지붕 속에 들어가기 전에 멈춤', () => {
    // 개미 (3, 1.3, 25) → 카메라 (14, 6, 25): 기둥 사이로 들어가 지붕 밑면에서 막힘
    const inRoof = (x: number, y: number, z: number) => x > BELFRY.x - 3.4 && x < BELFRY.x + 3.4 && y > 4.0 && y < 6.7 && z > BELFRY.z - 3.4 && z < BELFRY.z + 3.4;
    for (const [qx, qy] of [
      [14, 6],
      [14, 9],
      [10, 5.5],
    ]) {
      const t = armClampT(3, 1.3, BELFRY.z, qx, qy, BELFRY.z, walls, 0.3);
      expect(t).toBeLessThan(1);
      expect(inRoof(3 + (qx - 3) * t, 1.3 + (qy - 1.3) * t, BELFRY.z)).toBe(false);
    }
  });

  it('카메라가 석탑 속에 들어가면 당김, 비켜 가면 그대로', () => {
    expect(armClampT(-4, 1.3, PAGODA.z, PAGODA.x, 2, PAGODA.z, props, 0.3, true)).toBeLessThan(1);
    expect(armClampT(-4, 1.3, 20, -4, 2.5, 21, props, 0.3, true)).toBe(1);
  });

  it('걸을 수 있는 끝(28m)에서 뒤(본당 쪽)를 보면 카메라는 일주문 지붕 앞(34m) 안', () => {
    expect(CAMERA_YARD[5]).toBe(34);
    expect(GATE_Z - 2.7).toBeLessThan(CAMERA_YARD[5]);
    // 카메라가 34m 에서 일주문 처마 높이로 올라가면 처마 상자에 막힘
    expect(armClampT(0, 1.3, 28, 0, 8, 34, walls, 0.3)).toBeLessThan(1);
  });
});

describe('시세 전광판 글', () => {
  const quote = (value: number, changePct: number): Quote => ({
    code: '',
    title: '',
    value,
    change: 0,
    changePct,
    change30D: 0,
    changePct30D: 0,
    date: '2026-12-10',
    sparkline: [],
  });

  it('지수 4개 → 거시 6개 순서, 못 받은 것은 뺌, 값 표기는 홈과 같음', () => {
    const items = tickerItems({ KOSDAQ: quote(870.12, -0.4), KOSPI: quote(2612.345, 0.52), USDKRW: quote(1398.6, 0.1), US10Y: quote(4.1234, 0) });
    expect(items.map((i) => i.name)).toEqual(['코스피', '코스닥', '미국채 10년', '원/달러']);
    expect(items[0].value).toBe((2612.345).toLocaleString(undefined, { maximumFractionDigits: 2 }));
    expect(items[2].value).toBe('4.123%');
    expect(items[3].value).toBe('1,399원');
    expect(tickerItems({})).toEqual([]);
  });

  it('등락: 상승 ▲, 하락 ▼, 보합·없음', () => {
    expect(pctText(0.524)).toEqual({ text: '▲ 0.52%', kind: 'up' });
    expect(pctText(-1.236)).toEqual({ text: '▼ 1.24%', kind: 'down' });
    expect(pctText(0.001)).toEqual({ text: '0.00%', kind: 'flat' });
    expect(pctText(null)).toEqual({ text: '-', kind: 'flat' });
  });

  it('한 줄로 늘어놓기: 이름 → 값 → 등락 → 점, 끝이 처음으로 같은 간격으로 이어짐', () => {
    const items: TickerItem[] = [
      { name: 'A', value: '1', pct: 1 },
      { name: 'B', value: '2', pct: -1 },
    ];
    const L = layoutTicker(items, () => 100);
    expect(L.parts.map((p) => p.kind)).toEqual(['name', 'value', 'up', 'sep', 'name', 'value', 'down', 'sep']);
    expect(L.parts[0].x).toBe(0);
    // 항목 하나 폭 = 이름 100 + 22 + 값 100 + 18 + 등락 100 + 간격 90 = 430, 짧으면 판 폭까지
    expect(L.parts[4].x).toBe(430);
    expect(L.width).toBe(TICKER_VIS_W);
    const many = layoutTicker(Array.from({ length: 10 }, () => items[0]), () => 100);
    expect(many.width).toBe(4300);
    expect(tickerRows(many.width)).toBe(Math.ceil(4300 / TICKER_ROW_W));
    expect(tickerRows(1)).toBe(1);
  });
});
