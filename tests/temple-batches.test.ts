/**
 * 주식 기도원 사람 많을 때 (TODO 101 E): 이름표 고르기(가까운 30명·25 m), 아틀라스 칸, 먼 것부터 정렬, 셔츠 셰이더, 회랑 판 높이
 */

import { describe, it, expect } from './harness.ts';
import { NAME_FAR_M, NAME_MAX, pickNearest } from '../src/components/fun/temple/templeAnt.ts';
import { CellPool, SHIRT_COLS, SHIRT_ROWS, cellUv, patchShirtShader, sortFarFirst } from '../src/components/fun/temple/templeBatches.ts';
import { COR, PANEL_SLOTS, PANEL_Y } from '../src/components/fun/temple/templeWorld.ts';
import { signSpot } from '../src/components/fun/temple/templeIndicators.ts';

const far2 = NAME_FAR_M * NAME_FAR_M;

describe('이름표 고르기', () => {
  it('25 m 안이 30명 이하면 그 안 모두, 밖은 숨김', () => {
    const d = new Float32Array([0, 100, 24.9 * 24.9, 25.1 * 25.1, 900]);
    const out = new Uint8Array(5);
    expect(pickNearest(d, 5, NAME_MAX, far2, out)).toBe(3);
    expect([...out]).toEqual([1, 1, 1, 0, 0]);
  });

  it('100명이 모두 가까우면 가장 가까운 30명만', () => {
    const n = 100;
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = ((i * 37) % n) * 0.2; // 섞인 거리 0..19.8 m²
    const out = new Uint8Array(n);
    expect(pickNearest(d, n, NAME_MAX, far2, out)).toBe(NAME_MAX);
    const chosen = [...out].map((v, i) => (v ? d[i] : -1)).filter((v) => v >= 0);
    const others = [...out].map((v, i) => (v ? -1 : d[i])).filter((v) => v >= 0);
    expect(chosen.length).toBe(NAME_MAX);
    expect(Math.max(...chosen) <= Math.min(...others)).toBe(true);
  });

  it('내 이름표(거리 0)는 늘 들어감', () => {
    const n = 60;
    const d = new Float32Array(n).fill(1);
    d[42] = 0;
    const out = new Uint8Array(n);
    pickNearest(d, n, NAME_MAX, far2, out);
    expect(out[42]).toBe(1);
  });
});

describe('아틀라스 칸', () => {
  it('칸 번호 → 그림 좌표 (위 줄이 v 큰 쪽)', () => {
    const o = new Float32Array(2);
    expect([...cellUv(0, 8, 4, o)]).toEqual([0, 0.75]);
    expect([...cellUv(9, 8, 4, o)]).toEqual([1 / 8, 0.5]);
    cellUv(SHIRT_COLS * SHIRT_ROWS - 1, SHIRT_COLS, SHIRT_ROWS, o);
    expect(o[0]).toBe((SHIRT_COLS - 1) / SHIRT_COLS);
    expect(o[1]).toBe(0);
  });

  it('빈 칸 빌리기·돌려주기: 작은 번호부터, 다 쓰면 −1', () => {
    const p = new CellPool(3);
    expect(p.take()).toBe(0);
    expect(p.take()).toBe(1);
    expect(p.take()).toBe(2);
    expect(p.take()).toBe(-1);
    p.give(1);
    p.give(-1); // 칸 없는 사람: 무시
    expect(p.available).toBe(1);
    expect(p.take()).toBe(1);
  });

  it('셔츠 칸은 사람 수 상한(128)만큼', () => {
    expect(SHIRT_COLS * SHIRT_ROWS >= 128).toBe(true);
  });

  it('먼 것부터 정렬 (반투명 겹침)', () => {
    const key = new Float32Array([5, 1, 9, 3]);
    const idx = new Int16Array([0, 1, 2, 3]);
    sortFarFirst(idx, 4, key);
    expect([...idx]).toEqual([2, 0, 3, 1]);
  });

  it('셔츠 셰이더: 칸 좌표를 map uv 에 끼우고, 자리가 없으면 에러', () => {
    const sh = { vertexShader: '#include <common>\nvoid main(){\n#include <uv_vertex>\n}' };
    patchShirtShader(sh);
    expect(sh.vertexShader.includes('attribute vec2 shirtUv;')).toBe(true);
    expect(sh.vertexShader.includes('vMapUv = shirtUv + vMapUv')).toBe(true);
    let threw = false;
    try {
      patchShirtShader({ vertexShader: 'void main(){}' });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });
});

describe('회랑 판 높이 (TODO 103: 벽 보기는 빠짐)', () => {
  it('판은 올린 높이, 분류 표지는 보 아래', () => {
    for (const s of PANEL_SLOTS) expect(s.y).toBe(PANEL_Y);
    const spot = signSpot({ section: '금리', first: 0, last: 2 });
    expect(spot.y + 0.35 / 2 < COR.beamY).toBe(true);
    expect(PANEL_Y - PANEL_SLOTS[0].h / 2 > 1.5).toBe(true);
    // 판 그림 비율 512:320 그대로
    expect(PANEL_SLOTS[0].w / PANEL_SLOTS[0].h).toBeCloseTo(512 / 320, 6);
  });
});
