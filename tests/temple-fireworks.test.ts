/**
 * 주식 기도원 축포 (TODO 082): 단계별 순서표, 점 묶음 상한(넘치면 오래된 것부터), 쉴 때 일 없음, 느린 기기 절반
 */

import * as THREE from 'three';
import { describe, it, expect } from './harness.ts';
import {
  FIREWORK_POOL,
  ROCKET_MAX,
  SHELL_KINDS,
  SPARK_SLOTS,
  TempleFireworks,
  bowScript,
  tierOf,
  tierScript,
  type FireworksArea,
} from '../src/components/fun/temple/templeFireworks.ts';

const AREA: FireworksArea = {
  x: 0,
  y: 9,
  z: 0,
  spreadX: 9,
  spreadY: 1.4,
  spreadZ: 2.5,
  launchY: 0.2,
  squashZ: 0.7,
};

/** 늘 같은 순서의 난수 (시험 결과가 매번 같게) */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function make(seed = 7): TempleFireworks {
  return new TempleFireworks(new THREE.Texture(), AREA, seeded(seed));
}

/** dt 1/60 초로 sec 초 돌리며 매 프레임 확인 */
function run(fw: TempleFireworks, sec: number, each?: () => void) {
  const frames = Math.round(sec * 60);
  for (let i = 0; i < frames; i++) {
    fw.step(1 / 60);
    each?.();
  }
}

function versions(fw: TempleFireworks): number[] {
  const out: number[] = [];
  for (const g of [fw.points.geometry, fw.fx.geometry]) for (const n of ['position', 'tint', 'size']) out.push((g.getAttribute(n) as THREE.BufferAttribute).version);
  return out;
}

describe('축포: 단계별 순서표', () => {
  it('단계가 오를수록 발 수·크기·길이가 확실히 커짐: 8발 → 20발 → 36발', () => {
    const of = (t: 1 | 2 | 3) => {
      const s = tierScript(t, seeded(t));
      return { n: s.length, scale: Math.max(...s.map((x) => x.scale)), last: Math.max(...s.map((x) => x.at)) };
    };
    const [a, b, c] = [of(1), of(2), of(3)];
    expect([a.n, b.n, c.n]).toEqual([8, 20, 36]);
    expect([a.scale, b.scale, c.scale]).toEqual([1.5, 2, 2.3]);
    expect(a.last).toBeLessThanOrEqual(3);
    expect(b.last).toBeGreaterThan(5);
    expect(b.last).toBeLessThanOrEqual(6);
    expect(c.last).toBeGreaterThan(9);
    expect(c.last).toBeLessThanOrEqual(10);
  });

  it('108배 축포는 예전 그대로 2발 (둥근 + 국화, 1배)', () => {
    const s = bowScript(seeded(1));
    expect(s.map((x) => x.shell)).toEqual(['peony', 'chrysanthemum']);
    expect(s.every((x) => x.scale === 1)).toBe(true);
    const fw = make();
    fw.celebrateBow();
    expect(fw.active.queued).toBe(2);
  });

  it('2단계는 마지막 6발 동시, 고리·반짝이·갈라짐을 섞음', () => {
    const s = tierScript(2, seeded(1));
    for (const k of ['ring', 'crackle', 'crossette', 'willow'] as const) expect(s.some((x) => x.shell === k)).toBe(true);
    const last = Math.max(...s.map((x) => x.at));
    expect(s.filter((x) => x.at === last).length).toBe(6);
  });

  it('3단계는 모든 종류, 두 화면을 가로질러 넓게·앞뒤 엇갈림, 피날레 7발 동시 뒤 버드나무 커튼으로 끝남', () => {
    const s = tierScript(3, seeded(2));
    for (const k of SHELL_KINDS) expect(s.some((x) => x.shell === k)).toBe(true);
    expect(s.filter((x) => x.at === 8.3).length).toBe(7);
    const tail = [...s].sort((a, b) => a.at - b.at).slice(-5);
    expect(tail.every((x) => x.shell === 'willow')).toBe(true);
    expect(s.some((x) => x.zn < -0.3)).toBe(true);
    expect(s.some((x) => x.zn > 0.3)).toBe(true);
    expect(s.every((x) => Math.abs(x.zn) <= 1)).toBe(true);
    const xs = s.map((x) => Math.abs(x.xn));
    expect(Math.max(...xs)).toBeGreaterThan(1);
    expect(Math.max(...xs)).toBeLessThanOrEqual(1.3);
  });

  it('단계 숫자 정리: 0 이하 없음, 3 이상은 3', () => {
    expect(tierOf(0)).toBe(0);
    expect(tierOf(-1)).toBe(0);
    expect(tierOf(1)).toBe(1);
    expect(tierOf(2)).toBe(2);
    expect(tierOf(7)).toBe(3);
  });

  it('celebrate 는 순서표 수만큼 기다리는 발로 넣음, 0단계는 무시', () => {
    const fw = make();
    fw.celebrate(0);
    expect(fw.active.queued).toBe(0);
    fw.celebrate(3);
    expect(fw.active.queued).toBe(36);
  });
});

describe('축포: 점 묶음과 할 일', () => {
  it('3단계를 연달아 여러 번 쏴도 점 묶음을 넘지 않음 (오래된 자리부터 다시 씀), 끝나면 그리지 않음', () => {
    const fw = make(3);
    fw.celebrate(3);
    fw.celebrate(3);
    fw.celebrate(3);
    let peak = 0;
    let peakRockets = 0;
    run(fw, 22, () => {
      const a = fw.active;
      peak = Math.max(peak, a.live);
      peakRockets = Math.max(peakRockets, a.rockets);
      expect(a.live).toBeLessThanOrEqual(SPARK_SLOTS - ROCKET_MAX);
      expect(fw.points.geometry.drawRange.count).toBeLessThanOrEqual(FIREWORK_POOL);
    });
    expect(peak).toBeGreaterThan(SPARK_SLOTS / 2);
    expect(peakRockets).toBeLessThanOrEqual(ROCKET_MAX);
    const a = fw.active;
    expect(a.live + a.queued + a.rockets + a.fx).toBe(0);
    expect(fw.points.visible).toBe(false);
    expect(fw.fx.visible).toBe(false);
    expect(fw.flash).toBe(0);
  });

  it('불꽃이 크게 퍼짐: 1단계 불티가 터진 곳에서 4m 넘게 나감', () => {
    const fw = make(6);
    fw.celebrate(1);
    const pos = fw.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    let spanX = 0;
    run(fw, 2.2, () => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let s = ROCKET_MAX; s < SPARK_SLOTS; s++) {
        const v = s * 4;
        const t = (fw.points.geometry.getAttribute('tint') as THREE.BufferAttribute).getW(v);
        if (t <= 0.05) continue;
        const x = pos.getX(v);
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      if (hi > lo) spanX = Math.max(spanX, hi - lo);
    });
    expect(spanX).toBeGreaterThan(8);
  });

  it('터지는 동안 번쩍임 값이 올랐다가 내려감', () => {
    const fw = make(4);
    fw.celebrate(1);
    let peak = 0;
    run(fw, 1.5, () => {
      peak = Math.max(peak, fw.flash);
    });
    expect(peak).toBeGreaterThan(0.6);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it('가장 큰 축포도 장면 번쩍임은 1을 넘지 않고 1초에 3번까지', () => {
    const fw = make(8);
    fw.celebrate(3);
    const rises: number[] = [];
    let prev = 0;
    let t = 0;
    run(fw, 14, () => {
      t += 1 / 60;
      if (fw.flash > prev + 0.05) rises.push(t);
      expect(fw.flash).toBeLessThanOrEqual(1);
      prev = fw.flash;
    });
    expect(rises.length).toBeGreaterThan(10);
    for (const r of rises) expect(rises.filter((x) => x >= r && x < r + 1).length).toBeLessThanOrEqual(3);
  });

  it('가장 큰 축포 한 번은 불티가 중간에 지워지지 않음 (자리가 남음)', () => {
    const fw = make(11);
    fw.celebrate(3);
    let peak = 0;
    run(fw, 16, () => {
      peak = Math.max(peak, fw.active.live);
    });
    expect(peak).toBeLessThan(SPARK_SLOTS - ROCKET_MAX);
  });

  it('쉴 때는 점을 올리지 않음 (처음 두 프레임 뒤 숨김)', () => {
    const fw = make(5);
    run(fw, 0.05);
    expect(fw.points.visible).toBe(false);
    expect(fw.fx.visible).toBe(false);
    const before = versions(fw);
    run(fw, 2);
    expect(versions(fw)).toEqual(before);
    // 한 번 쏘고 끝난 뒤에도 마찬가지
    fw.celebrate(1);
    run(fw, 12);
    const after = versions(fw);
    run(fw, 2);
    expect(versions(fw)).toEqual(after);
  });

  it('느린 기기는 불티 수가 절반쯤', () => {
    const count = (lite: boolean) => {
      const fw = make(9);
      fw.setLite(lite);
      fw.celebrate(2);
      let spawned = 0;
      run(fw, 3, () => {
        spawned = Math.max(spawned, fw.active.spawned);
      });
      return spawned;
    };
    const full = count(false);
    const lite = count(true);
    expect(full).toBeGreaterThan(300);
    const ratio = lite / full;
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.6);
  });
});
