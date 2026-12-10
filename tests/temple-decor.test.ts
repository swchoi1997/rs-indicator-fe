/**
 * 주식 기도원 사찰 꾸밈 (TODO 083): 덩어리 수·삼각형 한도·버텍스 색 범위·늘 같은 모양
 */

import { describe, it, expect } from './harness.ts';
import { buildTemple, lanternGeometry, type HallLayout } from '../src/components/fun/temple/templeDecor.ts';
import { SCREEN_ASPECT } from '../src/components/fun/temple/templeChartTexture.ts';

/** TempleScene 이 넘기는 배치와 같은 수치 */
function sceneLayout(): HallLayout {
  const ALTAR_TOP = 0.8;
  const ALTAR_Z = -9;
  const WALL_FRONT_Z = ALTAR_Z - 2.4;
  const ROW_W = 30;
  const GAP = 1.0;
  const INDEX_W = 18.5;
  const FLOW_W = ROW_W - GAP - INDEX_W;
  const BOTTOM = ALTAR_TOP + 0.7;
  const box = (w: number, x: number) => ({ w, h: w / SCREEN_ASPECT, x, y: BOTTOM + w / SCREEN_ASPECT / 2 });
  const left = -ROW_W / 2;
  const index = box(INDEX_W, left + INDEX_W / 2);
  const flow = box(FLOW_W, left + INDEX_W + GAP + FLOW_W / 2);
  const top = BOTTOM + Math.max(index.h, flow.h);
  return {
    altarTop: ALTAR_TOP,
    altarHalfW: 13.5,
    altarBackZ: ALTAR_Z - 0.2 - 2.3,
    altarFrontZ: ALTAR_Z - 0.2 + 2.3,
    wallFrontZ: WALL_FRONT_Z,
    screenZ: WALL_FRONT_Z + 0.22,
    screens: [index, flow],
    gauge: { w: 24, h: 0.46, y: ALTAR_TOP / 2 },
    plaque: { y: top + 0.28 + 1.2, w: 7.6, h: 1.9 },
  };
}

/** TODO 083 전 꾸밈 삼각형 수 (lit 27 399 + glow 106). 한도는 그 1.8 배 */
const BASELINE_TRIS = 27_505;
const BUDGET_TRIS = Math.floor(BASELINE_TRIS * 1.8);
const GLOW_TRIS = 106;

const tris = (g: { getAttribute: (n: string) => { count: number } }) => g.getAttribute('position').count / 3;

describe('사찰 꾸밈 (TODO 083): 성능 한도', () => {
  const d = buildTemple(sceneLayout());

  it('덩어리는 그대로 둘 (lit·glow), 연등·연기·불빛 자리 수도 그대로', () => {
    expect(Object.keys(d).sort()).toEqual(['glow', 'lanterns', 'lights', 'lit', 'plaque', 'smoke']);
    expect(d.lanterns.length).toBe(48);
    expect(d.smoke.length).toBe(2);
    expect(d.lights.length).toBe(8);
  });

  it('삼각형 수는 예전의 1.8 배 안 (그리고 디테일이 실제로 늘었음)', () => {
    const total = tris(d.lit) + tris(d.glow);
    expect(total).toBeLessThanOrEqual(BUDGET_TRIS);
    expect(total).toBeGreaterThan(BASELINE_TRIS * 1.3);
  });

  it('스스로 빛나는 덩어리(창호지·불창)는 손대지 않음', () => {
    expect(tris(d.glow)).toBe(GLOW_TRIS);
  });
});

describe('사찰 꾸밈 (TODO 083): 버텍스 값', () => {
  const d = buildTemple(sceneLayout());

  it('색은 0~1, 위치·법선은 유한한 값', () => {
    for (const g of [d.lit, d.glow]) {
      const col = g.getAttribute('color').array;
      let bad = 0;
      for (let i = 0; i < col.length; i++) if (!(col[i] >= 0 && col[i] <= 1)) bad += 1;
      expect(bad).toBe(0);
      const pos = g.getAttribute('position').array;
      const nor = g.getAttribute('normal').array;
      let nonFinite = 0;
      for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i]) || !Number.isFinite(nor[i])) nonFinite += 1;
      expect(nonFinite).toBe(0);
    }
  });

  it('구운 그늘이 있어도 너무 어둡지 않음 (lit 평균 밝기)', () => {
    const col = d.lit.getAttribute('color').array;
    let sum = 0;
    for (let i = 0; i < col.length; i++) sum += col[i];
    const mean = sum / col.length;
    expect(mean).toBeGreaterThan(0.08);
    expect(mean).toBeLessThan(0.8);
  });

  it('잡음은 결정적: 두 번 만들어도 꼭 같음', () => {
    const e = buildTemple(sceneLayout());
    const a = d.lit.getAttribute('color').array;
    const b = e.lit.getAttribute('color').array;
    expect(b.length).toBe(a.length);
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff += 1;
    expect(diff).toBe(0);
  });

  it('연등 모양은 그늘을 굽지 않음 (흰 몸통 → 인스턴스 색 그대로)', () => {
    const col = lanternGeometry().getAttribute('color').array;
    let max = 0;
    for (let i = 0; i < col.length; i++) max = Math.max(max, col[i]);
    expect(max).toBe(1);
  });
});
