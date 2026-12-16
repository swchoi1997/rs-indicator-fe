import * as THREE from 'three';
import { describe, expect, it } from './harness.ts';
import { FESTIVAL_HOLD_S, FESTIVAL_IN_S, FESTIVAL_LEVEL3, FESTIVAL_OUT_S, FestivalClock, PETALS, TempleFestival, twinkle } from '../src/components/fun/temple/templeFestival.ts';

const DT = 1 / 20;
/** sec 초 동안 같은 상태로 돌린 뒤 세기 */
function run(c: FestivalClock, sec: number, on: boolean, maxed = false): number {
  for (let i = 0; i < Math.round(sec / DT); i++) c.step(DT, on, maxed);
  return c.value;
}

describe('축제 테마 시간 (TODO 116)', () => {
  it('3단계가 아니면 꺼져 있음', () => {
    expect(run(new FestivalClock(), 60, false)).toBe(0);
  });

  it('3단계면 금방 켜지고, 이어지는 동안 계속. 다 채우면 가장 세게', () => {
    const c = new FestivalClock();
    expect(run(c, FESTIVAL_IN_S, true)).toBe(FESTIVAL_LEVEL3);
    expect(run(c, 120, true)).toBe(FESTIVAL_LEVEL3);
    expect(run(c, 3, true, true)).toBe(1);
  });

  it('금방 내려가도 30초는 이어진 뒤 3초에 걸쳐 사라짐', () => {
    const c = new FestivalClock();
    run(c, 5, true);
    expect(run(c, FESTIVAL_HOLD_S - 5.5, false)).toBe(FESTIVAL_LEVEL3);
    const mid = run(c, 1.5, false);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(FESTIVAL_LEVEL3);
    expect(run(c, FESTIVAL_OUT_S, false)).toBe(0);
  });

  it('30초 넘게 3단계였으면 내려가자마자 사라지기 시작, 다시 오르면 다시 30초', () => {
    const c = new FestivalClock();
    run(c, 40, true);
    expect(run(c, 1, false)).toBeLessThan(FESTIVAL_LEVEL3);
    run(c, 2, true);
    expect(run(c, 20, false)).toBe(FESTIVAL_LEVEL3);
  });

  it('늦게 들어와 이미 3단계여도 켜짐', () => {
    expect(run(new FestivalClock(), 2, true, true)).toBe(1);
  });
});

describe('축제 테마 장면 (TODO 116)', () => {
  it('쉴 때는 그리지 않고, 켜지면 2번만 더 그림', () => {
    const f = new TempleFestival(() => 0.5);
    f.step(DT, false, false, 0, 0);
    expect(f.group.visible).toBe(false);
    f.step(DT, true, false, 0, 0);
    expect(f.group.visible).toBe(true);
    expect(f.group.children.length).toBe(2);
    expect(PETALS).toBeLessThanOrEqual(300);
    f.dispose();
  });

  it('세기 0 이면 안개·빛 색이 원래 테마 그대로', () => {
    const f = new TempleFestival(() => 0.5);
    const c = new THREE.Color();
    f.tintHaze(c, 0x2a3048);
    expect(c.getHex()).toBe(0x2a3048);
    f.step(1, true, true, 0, 0);
    f.tintHaze(c, 0x2a3048);
    expect(c.getHex() === 0x2a3048).toBe(false);
    f.dispose();
  });

  it('전구: 세기 0 이면 원래 색', () => {
    const base = new THREE.Color(0xffd9a0);
    const out = twinkle(new THREE.Color(), base, 3, 12.3, 0);
    expect(out.getHex()).toBe(base.getHex());
  });
});
