/**
 * 주식 기도원 사찰 꾸밈 (TODO 083): 덩어리 수·삼각형 한도·버텍스 색 범위·늘 같은 모양
 */

import { describe, it, expect } from './harness.ts';
import { buildTemple, doorSpan, flowBoardHasContent, flowSignPlacement, lanternGeometry, latticeArea, type HallLayout } from '../src/components/fun/temple/templeDecor.ts';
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

describe('창호 위 시세판 (TODO 091)', () => {
  const L = sceneLayout();
  const place = flowSignPlacement(L);
  const area = latticeArea(L);
  const doors = doorSpan(L);

  it('내용: 지수나 수급 숫자 중 하나라도 있으면 그림, 둘 다 없으면 빈 판', () => {
    expect(flowBoardHasContent(null)).toBe(false);
    expect(flowBoardHasContent({ numbers: [] })).toBe(false);
    expect(flowBoardHasContent({ index: { label: '코스피', value: '5,351.09', change: '▲ 90.21 (+1.71%)', up: true }, numbers: [] })).toBe(true);
    expect(flowBoardHasContent({ numbers: [{ label: '외국인', text: '-1,234억', sign: 'down' }] })).toBe(true);
  });
  it('시세판이 창호 3짝 전체를 덮는다 (뒤 격자가 비치지 않게)', () => {
    expect(place !== null && area !== null && doors !== null).toBe(true);
    if (!place || !area || !doors) return;
    expect(Math.abs(place.x - place.w / 2 - doors.x0) < 1e-9).toBe(true);
    expect(Math.abs(place.x + place.w / 2 - doors.x1) < 1e-9).toBe(true);
    expect(Math.abs(place.y - place.h / 2 - doors.y0) < 1e-9).toBe(true);
    expect(Math.abs(place.y + place.h / 2 - doors.y1) < 1e-9).toBe(true);
    expect(area.x0 >= doors.x0 && area.x1 <= doors.x1 && area.y0 >= doors.y0 && area.y1 <= doors.y1).toBe(true);
  });
  it('3짝 가운데에 놓이고 수급 화면 바로 위 (화면 x 범위와 같은 가운데)', () => {
    if (!place) return;
    const flow = L.screens[1];
    expect(Math.abs(place.x - flow.x) < 1e-9).toBe(true);
    expect(place.y > flow.y + flow.h / 2).toBe(true);
  });
  it('벽보다 앞 (문틀 윗면 +0.1)에 깊이 겹침 없이 떠 있다', () => {
    if (!place) return;
    expect(place.z > L.wallFrontZ + 0.1).toBe(true);
    expect(place.z < L.wallFrontZ + 0.3).toBe(true);
  });
  it('창호 자리가 모자라면 시세판도 없다', () => {
    const tiny: HallLayout = { ...L, screens: [L.screens[0], { ...L.screens[1], h: L.screens[0].h, y: L.screens[0].y }] };
    expect(flowSignPlacement(tiny)).toBe(null);
  });
});
