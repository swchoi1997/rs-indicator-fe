import { describe, expect, it } from './harness.ts';
import { CRYSTALS, FIRE_ICE_POINTS, IDLE_H, fireIceLevels } from '../src/components/fun/temple/templeFireIce.ts';
import { CROSS, FIRE_ICE, FIRE_ICE_MAX_H, SIGNPOST, worldObstacles } from '../src/components/fun/temple/templeWorld.ts';

describe('불과 얼음 크기 (TODO 115)', () => {
  it('아무도 안 누르면 둘 다 작은 불씨·결정', () => {
    expect(fireIceLevels(0, 0, 70)).toEqual({ fire: { h: IDLE_H, fancy: 0 }, ice: { h: IDLE_H, fancy: 0 } });
    expect(fireIceLevels(0, 0, 0).fire.h).toBe(IDLE_H);
  });

  it('비기면 같은 크기, 이기는 쪽만 화려하고 확실히 큼', () => {
    const tie = fireIceLevels(20, 20, 100);
    expect(tie.fire).toEqual(tie.ice);
    expect(tie.fire.fancy).toBe(0);
    const r = fireIceLevels(60, 20, 100);
    expect(r.fire.h).toBeGreaterThan(r.ice.h * 1.5);
    expect(r.fire.fancy).toBeGreaterThan(0.3);
    expect(r.ice.fancy).toBe(0);
    const l = fireIceLevels(20, 60, 100);
    expect(l.ice).toEqual(r.fire); // 좌우 대칭
  });

  it('한쪽이 가득이면 가장 큼, 반대쪽은 작게 남음. 언제나 한도 안', () => {
    const all = fireIceLevels(1000, 0, 1000);
    expect(all.fire.h).toBeCloseTo(FIRE_ICE_MAX_H);
    expect(all.fire.fancy).toBeCloseTo(1);
    expect(all.ice.h).toBeCloseTo(1.5);
    for (const [a, b, m] of [[1, 0, 10], [5, 5, 10], [10, 0, 5], [3, 997, 1000]]) {
      for (const v of Object.values(fireIceLevels(a, b, m))) {
        expect(v.h).toBeGreaterThanOrEqual(IDLE_H);
        expect(v.h).toBeLessThanOrEqual(FIRE_ICE_MAX_H + 1e-9);
        expect(v.fancy).toBeGreaterThanOrEqual(0);
        expect(v.fancy).toBeLessThanOrEqual(1);
      }
    }
  });

  it('같은 비율이면 많이 모일수록 큼', () => {
    expect(fireIceLevels(60, 20, 100).fire.h).toBeGreaterThan(fireIceLevels(6, 2, 100).fire.h);
  });

  it('자리: 갈림길 안, 이정표 양옆 대칭, 받침돌은 걸어서 못 지나감', () => {
    const { fire, ice, r } = FIRE_ICE;
    const rects = worldObstacles().rects;
    const blocked = (x: number, z: number) => {
      for (let i = 0; i + 3 < rects.length; i += 4) if (x > rects[i] && x < rects[i + 2] && z > rects[i + 1] && z < rects[i + 3]) return true;
      return false;
    };
    expect(fire.x).toBe(-ice.x);
    expect(fire.z).toBe(ice.z);
    for (const p of [fire, ice]) {
      expect((p.x - r) * 100).toBeGreaterThan(CROSS.x0);
      expect((p.x + r) * 100).toBeLessThan(CROSS.x1);
      expect((p.z - r) * 100).toBeGreaterThan(CROSS.z0);
      expect(Math.abs(p.x - SIGNPOST.x)).toBeGreaterThan(r + 3.3);
      expect(blocked(p.x * 100, p.z * 100)).toBe(true);
    }
  });

  it('가벼움: 결정과 점 수가 정해져 있음', () => {
    expect(CRYSTALS.length).toBeLessThanOrEqual(12);
    expect(FIRE_ICE_POINTS).toBeLessThanOrEqual(100);
  });
});
