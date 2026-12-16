/**
 * 미국관 꾸밈 (TODO 096 Phase B → 101 B): KR 과 같은 배치 약속, 앞뜰 소품, 성능 한도, 버텍스 값, 스카이라인
 */

import { describe, it, expect } from './harness.ts';
import { Builder, buildTemple, type HallLayout, type V3 } from '../src/components/fun/temple/templeDecor.ts';
import {
  bulbGeometry,
  buildLiberty,
  buildTempleUs,
  paintSkyline,
  SKYLINE_SECTOR,
  skylineGeometry,
  usLedPlacement,
} from '../src/components/fun/temple/templeDecorUs.ts';
import { SCREEN_ASPECT } from '../src/components/fun/temple/templeChartTexture.ts';
import { FORECOURT, GARDENS, LIBERTY, LIBERTY_PEDESTAL_H, ROOM_ORIGIN, US_BULL, US_TAXI } from '../src/components/fun/temple/templeWorld.ts';

/** TempleScene 이 넘기는 배치와 같은 수치 (temple-decor.test 와 같음) */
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

/** KR 꾸밈과 같은 한도 (temple-decor.test BUDGET_TRIS) */
const BUDGET_TRIS = Math.floor(27_505 * 1.8);
const tris = (g: { getAttribute: (n: string) => { count: number } }) => g.getAttribute('position').count / 3;

describe('미국 사원: KR 과 같은 배치 약속', () => {
  const L = sceneLayout();
  const kr = buildTemple(L);
  const us = buildTempleUs(L);

  it('같은 모양을 돌려줌 (lit·glow·연등·연기·불빛·현판). 미국관은 향 연기 없음', () => {
    expect(Object.keys(us).sort()).toEqual(Object.keys(kr).sort());
    expect(us.smoke.length).toBe(0);
    expect(kr.smoke.length > 0).toBe(true);
    expect(us.lights.length > 0).toBe(true);
  });

  it('현판 자리는 KR 과 똑같음 (카메라 고개 들기 점이 같게)', () => {
    expect(us.plaque).toEqual(kr.plaque);
  });

  it('줄 전구는 KR 연등과 같은 자리·같은 수 (살랑임·빛 번짐 그대로)', () => {
    expect(us.lanterns.length).toBe(kr.lanterns.length);
    let off = 0;
    us.lanterns.forEach((l, i) => {
      const k = kr.lanterns[i];
      if (Math.abs(l.x - k.x) + Math.abs(l.y - k.y) + Math.abs(l.z - k.z) > 1e-9) off += 1;
    });
    expect(off).toBe(0);
  });

  it('앞뜰 황소·택시는 내 개미가 부딪히는 상자 자리에 실제로 서 있음 (보이지 않는 벽 없음), 앞뜰 담 안', () => {
    const pos = us.lit.getAttribute('position').array;
    const solidAt = (x0: number, z0: number, x1: number, z1: number, minY: number) => {
      for (let i = 0; i < pos.length; i += 3) {
        if (pos[i] > x0 && pos[i] < x1 && pos[i + 2] > z0 && pos[i + 2] < z1 && pos[i + 1] >= minY) return true;
      }
      return false;
    };
    // 꾸밈은 방 기준 좌표, 상자는 세계 좌표
    const o = ROOM_ORIGIN.us;
    for (const p of [US_BULL, US_TAXI]) {
      expect(solidAt(p.x - o.x - p.hx, p.z - o.z - p.hz, p.x - o.x + p.hx, p.z - o.z + p.hz, 0.8)).toBe(true);
      expect(Math.abs(p.x - o.x) + p.hx).toBeLessThan(FORECOURT.wallX);
      expect(p.z - o.z - p.hz).toBeGreaterThan(FORECOURT.z0);
      expect(p.z - o.z + p.hz).toBeLessThan(FORECOURT.z1);
    }
  });

  it('LED 띠는 현판 뒤 (현판 판에 꽂히지 않음), 정면 폭 안', () => {
    const led = usLedPlacement(L);
    expect(led.z < us.plaque.z - 0.15).toBe(true);
    expect(led.z > L.wallFrontZ).toBe(true);
    expect(led.w / 2 < 18).toBe(true);
    expect(led.y - led.h / 2 > L.screens[0].y + L.screens[0].h / 2).toBe(true);
  });

});

describe('자유의 여신상 (TODO 103)', () => {
  const b = new Builder(true);
  const glow = new Builder();
  const lights: V3[] = [];
  buildLiberty(b, glow, lights);
  const lit = b.build();
  const gl = glow.build();

  it('삼각형 4천 개 안, 불꽃은 작은 빛 덩어리, 횃불 자리 불빛 하나', () => {
    expect(tris(lit) + tris(gl)).toBeLessThanOrEqual(4000);
    expect(tris(gl) > 0 && tris(gl) < 60).toBe(true);
    expect(lights.length).toBe(1);
  });

  it('모양은 받침 상자 안·미국관 안쪽 정원 안, 횃불 끝이 10~12 m, 횃불은 오른손(서쪽, −x)', () => {
    const p = lit.getAttribute('position').array;
    let top = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < p.length; i += 3) {
      top = Math.max(top, p[i + 1]);
      minX = Math.min(minX, p[i]);
      maxX = Math.max(maxX, p[i]);
      minZ = Math.min(minZ, p[i + 2]);
      maxZ = Math.max(maxZ, p[i + 2]);
    }
    const g = GARDENS.find((q) => q.room === 'us' && q.inner);
    expect(g === undefined).toBe(false);
    if (!g) return;
    expect(minX * 100 > g.rect.x0 && maxX * 100 < g.rect.x1).toBe(true);
    expect(minZ * 100 > g.rect.z0 && maxZ * 100 < g.rect.z1).toBe(true);
    const gp = gl.getAttribute('position').array;
    let flameTop = 0;
    for (let i = 1; i < gp.length; i += 3) flameTop = Math.max(flameTop, gp[i]);
    expect(flameTop >= 10 && flameTop <= 12).toBe(true);
    expect(Math.abs(flameTop - LIBERTY.h) < 0.6).toBe(true);
    expect(lights[0][0]).toBeLessThan(LIBERTY.x);
    expect(lights[0][1]).toBeGreaterThan(LIBERTY_PEDESTAL_H + 5);
  });
});

describe('미국 사원: 성능 한도·버텍스 값', () => {
  const L = sceneLayout();
  const us = buildTempleUs(L);

  it('삼각형 수는 KR 꾸밈 한도 안', () => {
    expect(tris(us.lit) + tris(us.glow)).toBeLessThanOrEqual(BUDGET_TRIS);
  });

  it('색은 0~1, 위치·법선은 유한한 값', () => {
    for (const g of [us.lit, us.glow]) {
      const col = g.getAttribute('color').array;
      let bad = 0;
      for (let i = 0; i < col.length; i++) if (!(col[i] >= 0 && col[i] <= 1)) bad += 1;
      expect(bad).toBe(0);
      const p = g.getAttribute('position').array;
      const n = g.getAttribute('normal').array;
      let nonFinite = 0;
      for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i]) || !Number.isFinite(n[i])) nonFinite += 1;
      expect(nonFinite).toBe(0);
    }
  });

  it('잡음은 결정적: 두 번 만들어도 꼭 같음', () => {
    const a = us.lit.getAttribute('color').array;
    const b = buildTempleUs(L).lit.getAttribute('color').array;
    expect(b.length).toBe(a.length);
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff += 1;
    expect(diff).toBe(0);
  });

  it('전구 모양은 그늘을 굽지 않음 (흰 전구 → 인스턴스 색 그대로)', () => {
    const col = bulbGeometry().getAttribute('color').array;
    let max = 0;
    for (let i = 0; i < col.length; i++) max = Math.max(max, col[i]);
    expect(max).toBe(1);
  });
});

describe('미국 사원: 스카이라인', () => {
  const bd = skylineGeometry();
  const placed = skylineGeometry({ sky: false, sector: SKYLINE_SECTOR });

  it('미국관 뒤(북동) 구역에만 빌딩 (TODO 101 B)', () => {
    const p = placed.geo.getAttribute('position').array;
    let off = 0;
    let n = 0;
    for (let i = 0; i < p.length; i += 3) {
      if (placed.kind[i / 3] === 0) continue;
      n += 1;
      let a = Math.atan2(p[i + 2] - 3, p[i]);
      if (a < 0) a += Math.PI * 2;
      if (a < SKYLINE_SECTOR[0] - 0.05 || a > SKYLINE_SECTOR[1] + 0.05) off += 1;
    }
    expect(n > 0).toBe(true);
    expect(off).toBe(0);
  });

  it('빌딩은 하늘 반구 안 (반구에 가려 잘리지 않음), 종류는 0~3', () => {
    const p = bd.geo.getAttribute('position').array;
    let outside = 0;
    // 하늘 반구(반지름 120)는 24×5 각진 면이라 면 가운데가 약 117 m 까지 들어옴: 빌딩은 116.5 m 안
    for (let i = 0; i < p.length; i += 3) if (bd.kind[i / 3] !== 0 && Math.hypot(p[i], p[i + 1] + 12, p[i + 2] - 3) > 116.5) outside += 1;
    expect(outside).toBe(0);
    const kinds = new Set(Array.from(bd.kind));
    expect([...kinds].every((k) => k >= 0 && k <= 3)).toBe(true);
    expect(kinds.has(3)).toBe(true);
  });

  it('칠한 색은 0~1', () => {
    paintSkyline(bd, { horizon: 0xf4b48a, zenith: 0x5b6ea6, nearLow: 0x474c63, nearHigh: 0x5d6480, farLow: 0x8a86a2, farHigh: 0x9d9cba, window: 0xffd88f });
    const col = bd.geo.getAttribute('color').array;
    let bad = 0;
    for (let i = 0; i < col.length; i++) if (!(col[i] >= 0 && col[i] <= 1)) bad += 1;
    expect(bad).toBe(0);
  });
});
