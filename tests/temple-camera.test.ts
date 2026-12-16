/**
 * 주식 기도원 카메라 계산 (TODO 074): 팔 충돌, 고개 들기, 부드러운 계단, 세로 화면 시야, 팔 길이 부드럽게·소품 흐리기 (TODO 103)
 */

import { describe, it, expect } from './harness.ts';
import {
  AUTO_TURN_BACK_RAD,
  AUTO_TURN_DELAY_S,
  AUTO_TURN_MAX_RAD_S,
  AUTO_TURN_RAMP_S,
  ARM_HOLD_S,
  CAMERA_BOUNDS,
  FADE_FLOOR_Y,
  FADE_MAX,
  FADE_STRENGTH,
  armClampT,
  autoTurnYaw,
  fadeTargets,
  gateOverhead,
  insideT,
  nearReach,
  WALL_FADE_PAD,
  packFade,
  portraitFov,
  segmentBoxT,
  segmentWindow,
  smoothstep,
  stepArm,
  stepFade,
  templeSolids,
  tiltForPoint,
  yawToward,
  type ArmState,
} from '../src/components/fun/temple/templeCamera.ts';
import { COR, COR_PILLAR_Z, GATE_FADE, GATE_KEEPOUT_CM, GATE_Z, LIBERTY, ROOM_ORIGIN, SPAWN_X_HALF, SPAWN_Z } from '../src/components/fun/temple/templeWorld.ts';
import { outsideFadeBoxes, pineSpots } from '../src/components/fun/temple/templeDecor.ts';

const BOX = [0, 0, 0, 2, 2, 2];

describe('기도원 카메라: 팔 충돌', () => {
  it('선분이 상자에 처음 닿는 비율', () => {
    // x 방향으로 −2 → 4: 0 에서 들어감 → t = 2/6
    expect(segmentBoxT(-2, 1, 1, 4, 1, 1, BOX, 0, 0)).toBeCloseTo(1 / 3, 6);
    // 여유(pad)만큼 먼저 닿음
    expect(segmentBoxT(-2, 1, 1, 4, 1, 1, BOX, 0, 0.5)).toBeCloseTo(1.5 / 6, 6);
    // 비켜 감, 못 미침
    expect(segmentBoxT(-2, 3, 1, 4, 3, 1, BOX, 0, 0)).toBe(1);
    expect(segmentBoxT(-2, 1, 1, -1, 1, 1, BOX, 0, 0)).toBe(1);
    // 축과 나란히 상자 밖을 지나감
    expect(segmentBoxT(-1, 5, 1, -1, -5, 1, BOX, 0, 0)).toBe(1);
    // 시작점이 상자 안이면 막지 않음
    expect(segmentBoxT(1, 1, 1, 5, 1, 1, BOX, 0, 0)).toBe(1);
  });

  it('여러 상자 중 가장 가까운 것, 끝점만 보는 상자', () => {
    const boxes = [...BOX, 3, 0, 0, 4, 2, 2];
    expect(armClampT(-2, 1, 1, 6, 1, 1, boxes, 0)).toBeCloseTo(2 / 8, 6);
    // 끝점만: 지나가기만 하면 그대로, 끝점이 상자 안이면 그 앞까지
    expect(armClampT(-2, 1, 1, 6, 1, 1, boxes, 0, true)).toBe(1);
    expect(armClampT(-2, 1, 1, 3.5, 1, 1, boxes, 0, true)).toBeCloseTo(5 / 5.5, 6); // 첫 상자는 지나가기만 함
  });

  it('바깥 울타리 안에 남는 비율', () => {
    // 세계 울타리 (TODO 101 B → 103): x ±72
    expect(insideT(0, 1, 0, 100, 1, 0, CAMERA_BOUNDS)).toBeCloseTo(88 / 100, 6); // TODO 108: x 끝 70 + 18
    expect(insideT(0, 1, 0, 10, 5, 10, CAMERA_BOUNDS)).toBe(1);
  });

  it('사원: 두 방 모두 제단 앞에서 등지면 카메라가 대웅전 앞면 앞에 멈춤, 회랑 바깥 벽 너머로 안 감', () => {
    const { walls, props } = templeSolids(-11.4, -6.9);
    // 방 배치는 예전 사원 하나를 ROOM_ORIGIN 만큼 옮긴 것 (TODO 101 B)
    for (const o of [ROOM_ORIGIN.kr, ROOM_ORIGIN.us]) {
      // 개미 (0, 1.3, −6), 카메라를 −z 로 8m 뒤 (대웅전 안)
      const t = armClampT(o.x, 1.3, o.z - 6, o.x, 3, o.z - 14, walls, 0.3);
      const z = -6 + (-14 + 6) * t;
      expect(z).toBeGreaterThan(-11.0);
      expect(z).toBeLessThan(-10.5);
      // 회랑 쪽 (x 14 → 22): 바깥 벽(19.0) 앞에서 멈춤
      const t2 = armClampT(o.x + 14, 1.3, o.z + 5, o.x + 22, 3, o.z + 5, walls, 0.3);
      const x = 14 + 8 * t2;
      expect(x).toBeLessThan(18.8);
      expect(x).toBeGreaterThan(18.5);
      // 마당 가운데에서 뒤(앞뜰 쪽)는 막히지 않음
      expect(armClampT(o.x, 1.3, o.z + 10, o.x, 4, o.z + 18, walls, 0.3)).toBe(1);
      // 회랑 기둥 (x 15.5, z 1)은 소품: 개미와 카메라 사이에 있으면 흐려짐, 비켜 있으면 그대로 (TODO 103)
      const goal = new Float32Array(props.length / 6);
      fadeTargets(o.x + 14, 1.3, o.z + 1, o.x + 17, 2, o.z + 1, props, 0.05, goal);
      expect(goal.some((g) => g === 1)).toBe(true);
      fadeTargets(o.x + 14, 1.3, o.z + 2.5, o.x + 17, 2, o.z + 2.5, props, 0.05, goal);
      expect(goal.every((g) => g === 0)).toBe(true);
    }
  });

  it('회랑 (20 m, TODO 103): 카메라가 벽(벽기둥 앞면) 너머로 안 감, 가운데 길 위·벽 쪽 걷기는 막히지 않음', () => {
    const { walls, props } = templeSolids(-11.4, -6.9);
    const zm = (COR.z0 + COR.z1) / 2;
    // 회랑 가운데에서 옆(x 16)으로: 벽기둥 앞면(9.46) 앞에서 멈춤
    const t = armClampT(0, 1.3, zm, 16, 2, zm, walls, 0.3);
    expect(16 * t).toBeLessThan(COR.pillarX - COR.pillarR);
    expect(16 * t).toBeGreaterThan(8.5);
    // 앞뒤로 걸을 때 (가운데·벽 쪽 모두) 카메라 팔은 막히지 않음: 기둥이 벽에 붙어 있어 당기는 것이 없음
    for (const x of [0, 4, -6, 8]) {
      expect(armClampT(x, 1.3, zm, x, 3.5, zm + 7.2, walls, 0.3)).toBe(1);
      expect(armClampT(x, 1.3, zm, x, 3.5, zm - 7.2, walls, 0.3)).toBe(1);
    }
    // 회랑 안에는 흐릴 소품도 없음 (벽기둥은 벽 상자에 들어 있음)
    const goal = new Float32Array(props.length / 6);
    for (const z of COR_PILLAR_Z) {
      fadeTargets(8, 1.3, z - 3, 8, 3.5, z + 4, props, 0.05, goal);
      expect(goal.every((g) => g === 0)).toBe(true);
    }
  });

  it('입장 자리 뒤 카메라: 일주문 앞 석등·전광판에 당겨지지 않음 (TODO 103: 석등은 흐려짐만)', () => {
    const { walls } = templeSolids(-11.4, -6.9);
    const sz = SPAWN_Z / 100;
    for (const x of [-8, 0, 8]) expect(armClampT(x, 1.3, sz, x, 3.3, sz + 4.0, walls, 0.3)).toBe(1);
  });

  it('여신상: 받침은 벽처럼 당기고, 몸은 흐려짐', () => {
    const { walls, props } = templeSolids(-11.4, -6.9);
    const L = LIBERTY;
    // 정원 남쪽에서 북쪽(받침 속)으로
    expect(armClampT(L.x, 1.3, L.z + 3.5, L.x, 2, L.z, walls, 0.3)).toBeLessThan(1);
    const goal = new Float32Array(props.length / 6);
    fadeTargets(L.x, 1.3, L.z + 4, L.x, 8, L.z - 3, props, 0.05, goal);
    expect(goal.some((g) => g === 1)).toBe(true);
  });
});

describe('기도원 카메라: 팔 길이 부드럽게 (TODO 103)', () => {
  const fresh = (): ArmState => ({ limit: Infinity, hold: 0 });

  it('막힘 없으면 원하는 길이 그대로', () => {
    const st = fresh();
    for (let i = 0; i < 10; i++) expect(stepArm(st, 7.5, Infinity, 1 / 60)).toBe(7.5);
  });

  it('벽이 당기면 바로 그 길이 (벽 너머로 안 감), 결과는 늘 허락한 길이 이하', () => {
    const st = fresh();
    expect(stepArm(st, 7.5, 3, 1 / 60)).toBe(3);
    expect(stepArm(st, 7.5, 2.2, 1 / 60)).toBe(2.2);
    for (let i = 0; i < 120; i++) expect(stepArm(st, 7.5, 2.5 + (i % 7) * 0.4, 1 / 60)).toBeLessThanOrEqual(2.5 + (i % 7) * 0.4);
  });

  it('벽이 풀리면 잠깐 머문 뒤 천천히 늘어남 (한 프레임에 0.5 m 넘게 튀지 않음), 끝에는 원하는 길이', () => {
    const st = fresh();
    stepArm(st, 7.5, 3, 1 / 60);
    const dt = 1 / 60;
    let prev = 3;
    let held = 0;
    for (let i = 0; i < 600; i++) {
      const a = stepArm(st, 7.5, Infinity, dt);
      if (a === 3) held += dt;
      expect(a - prev).toBeLessThan(0.5);
      expect(a >= prev - 1e-9).toBe(true);
      prev = a;
    }
    expect(held).toBeGreaterThan(ARM_HOLD_S - 0.05);
    expect(prev).toBe(7.5);
  });

  it('기둥 사이를 지나듯 막힘이 짧게 켜졌다 꺼져도 왔다 갔다 하지 않음 (머묾 동안 그대로)', () => {
    const st = fresh();
    const dt = 1 / 60;
    const seen: number[] = [];
    for (let i = 0; i < 60; i++) seen.push(stepArm(st, 7.5, i % 12 < 2 ? 4 : Infinity, dt));
    // 처음 당긴 뒤로는 4 에 머묾 (0.35초 머묾이 0.2초마다 다시 시작)
    expect(seen.slice(0, 50).every((a) => a === 4)).toBe(true);
  });
});

describe('기도원 카메라: 가는 소품 흐리기 (TODO 103)', () => {
  const boxes = new Float32Array([0, -1, 0, 1, 3, 1, 5, -1, 0, 6, 3, 1]);

  it('개미 → 카메라 선분이 지나는 상자만 1', () => {
    const goal = new Float32Array(2);
    fadeTargets(-2, 1.3, 0.5, 3, 2, 0.5, boxes, 0, goal);
    expect([...goal]).toEqual([1, 0]);
    fadeTargets(-2, 1.3, 3, 8, 2, 3, boxes, 0, goal);
    expect([...goal]).toEqual([0, 0]);
  });

  it('흐려질 때는 빠르게, 돌아올 때는 천천히, 끝에는 정확히 목표', () => {
    const cur = new Float32Array(2);
    const goal = new Float32Array([1, 0]);
    stepFade(cur, goal, 0.05);
    const up = cur[0];
    expect(up > 0.3 && up < 1).toBe(true);
    for (let i = 0; i < 60; i++) stepFade(cur, goal, 0.05);
    expect(cur[0]).toBe(1);
    goal[0] = 0;
    stepFade(cur, goal, 0.05);
    expect(1 - cur[0]).toBeLessThan(up);
    for (let i = 0; i < 120; i++) stepFade(cur, goal, 0.05);
    expect(cur[0]).toBe(0);
  });

  it('셰이더 칸: 흐린 정도 큰 것부터 최대 FADE_MAX 개, 바닥 위로 올림, 남는 칸은 0', () => {
    const n = FADE_MAX + 4; // 칸보다 많게 (TODO 106: FADE_MAX 8 → 16)
    const many = new Float32Array(n * 6);
    const cur = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      many.set([i * 2, -1, 0, i * 2 + 1, 3, 1], i * 6);
      cur[i] = (i + 1) / n;
    }
    const lo = new Float32Array(FADE_MAX * 3);
    const hi = new Float32Array(FADE_MAX * 3);
    const amt = new Float32Array(FADE_MAX);
    expect(packFade(cur, many, lo, hi, amt)).toBe(FADE_MAX);
    expect(amt[0]).toBeCloseTo(FADE_STRENGTH, 6); // 마지막 상자 (가장 진함)
    expect(lo[0]).toBe((n - 1) * 2);
    expect(lo[1]).toBeCloseTo(FADE_FLOOR_Y, 6);
    for (let k = 1; k < FADE_MAX; k++) expect(amt[k] <= amt[k - 1]).toBe(true);
    cur.fill(0);
    expect(packFade(cur, many, lo, hi, amt)).toBe(0);
    expect(amt.every((a) => a === 0)).toBe(true);
  });
});

describe('기도원 카메라: 벽은 당기지 않고 가리는 자리만 흐림 (TODO 106)', () => {
  it('창은 개미 → 카메라 선분을 pad 만큼 감싼다', () => {
    const lo = new Float32Array(3);
    const hi = new Float32Array(3);
    segmentWindow(0, 1.3, 0, -4, 3, 6, WALL_FADE_PAD, lo, hi);
    expect(Array.from(lo).map((v) => +v.toFixed(4))).toEqual([-4 - WALL_FADE_PAD, 1.3 - WALL_FADE_PAD, -WALL_FADE_PAD].map((v) => +v.toFixed(4)));
    expect(Array.from(hi).map((v) => +v.toFixed(4))).toEqual([WALL_FADE_PAD, 3 + WALL_FADE_PAD, 6 + WALL_FADE_PAD].map((v) => +v.toFixed(4)));
  });

  it('clipFrom 번부터(벽)는 창과 겹친 부분만, 그 앞(소품)은 통째로', () => {
    // 상자 0 = 소품, 상자 1 = 20 m 긴 벽
    const boxes = new Float32Array([0, 0, 0, 1, 2, 1, -10, -1, 4, 10, 6, 4.5]);
    const cur = new Float32Array([1, 0.9]);
    const lo = new Float32Array(FADE_MAX * 3);
    const hi = new Float32Array(FADE_MAX * 3);
    const amt = new Float32Array(FADE_MAX);
    const wLo = new Float32Array([-1.2, 0.1, -1.2]);
    const wHi = new Float32Array([1.2, 4.2, 7.2]);
    expect(packFade(cur, boxes, lo, hi, amt, 1, wLo, wHi)).toBe(2);
    // 소품: 그대로 (아래 끝만 바닥 위로)
    expect([lo[0], lo[2], hi[0], hi[1], hi[2]]).toEqual([0, 0, 1, 2, 1]);
    // 벽: x 는 창 폭(±1.2)만, y 는 창 안, z 는 벽 두께 그대로
    expect(+lo[3].toFixed(4)).toBe(-1.2);
    expect(+hi[3].toFixed(4)).toBe(1.2);
    expect(+lo[4].toFixed(4)).toBe(0.1);
    expect(+hi[4].toFixed(4)).toBe(4.2);
    expect([lo[5], hi[5]]).toEqual([4, 4.5]);
  });

  it('세계 벽 상자도 흐릴 상자 목록에 들어간다 (회랑 벽 뒤로 뒷걸음질)', () => {
    const { walls, props } = templeSolids(-11.4, -6.9);
    const all = new Float32Array(props.length + walls.length);
    all.set(props);
    all.set(walls, props.length);
    const goal = new Float32Array(all.length / 6);
    // 회랑 가운데에서 서쪽 벽 너머로 카메라
    const zc = (COR.z0 + COR.z1) / 2;
    fadeTargets(0, 1.3, zc, -COR.wallX - 4, 3, zc, all, 0.05, goal);
    let wallHit = false;
    for (let i = props.length / 6; i < goal.length; i++) if (goal[i] === 1) wallHit = true;
    expect(wallHit).toBe(true);
  });
});

describe('기도원 카메라: 시작 지점에서도 당기지 않음 (TODO 108)', () => {
  const ARM = 16; // CAM_DIST_MAX
  const PITCHES = [0.12, 0.6, 1.15];

  it('입장 자리·일주문 앞 끝에서 16 m 팔은 어느 방향이든 울타리 안', () => {
    const zs = [SPAWN_Z / 100, GATE_Z - GATE_KEEPOUT_CM / 100];
    const xs = [-SPAWN_X_HALF / 100, 0, SPAWN_X_HALF / 100];
    for (const z of zs)
      for (const x of xs)
        for (let a = 0; a < 16; a++)
          for (const p of PITCHES) {
            const yaw = (a / 16) * Math.PI * 2;
            const flat = ARM * Math.cos(p);
            const t = insideT(x, 1.3, z, x - Math.cos(yaw) * flat, 1.3 + ARM * Math.sin(p), z - Math.sin(yaw) * flat, CAMERA_BOUNDS);
            expect(t).toBe(1);
          }
  });

  it('카메라가 일주문 밑·문 밖이면 문 윗부분을 흐림, 마당 안쪽이면 아님', () => {
    expect(gateOverhead(0, SPAWN_Z / 100 + 8.4, GATE_FADE)).toBe(true); // 입장 화면 (가로)
    expect(gateOverhead(0, SPAWN_Z / 100 + 11.8, GATE_FADE)).toBe(true); // 입장 화면 (세로)
    expect(gateOverhead(0, 70, GATE_FADE)).toBe(false);
    expect(gateOverhead(40, GATE_Z + 5, GATE_FADE)).toBe(false); // 문에서 먼 담 밖
  });

  it('담 밖 나무마다 흐림 상자 (소나무 + 대나무 둘), 나무 밑동을 감쌈', () => {
    const pines = pineSpots();
    const boxes = outsideFadeBoxes();
    expect(boxes.length / 6).toBe(pines.length + 2);
    pines.forEach((p, i) => {
      const o = i * 6;
      expect(boxes[o] < p.x && p.x < boxes[o + 3] && boxes[o + 2] < p.z && p.z < boxes[o + 5]).toBe(true);
    });
  });
});

describe('기도원 카메라: 고개 들기', () => {
  const tanF = Math.tan((58 / 2) * (Math.PI / 180));
  // 기울기 tan 값으로 점의 화면 높이(NDC y)를 다시 계산
  const ndcY = (h: number, v: number, tilt: number) => {
    const c = 1 / Math.sqrt(1 + tilt * tilt);
    const s = tilt * c;
    return (-h * s + v * c) / ((h * c + v * s) * tanF);
  };

  it('구한 기울기로 보면 그 점이 정한 높이에 옴', () => {
    for (const [h, v, y] of [
      [20, 10, 0.5],
      [8, 12, 0.6],
      [10, -2, -0.7],
      [30, 0, 0],
    ]) {
      expect(ndcY(h, v, tiltForPoint(h, v, y, tanF))).toBeCloseTo(y, 6);
    }
  });

  it('더 위를 보면 점이 내려감 (단조)', () => {
    const t = tiltForPoint(12, 9, 0.5, tanF);
    expect(ndcY(12, 9, t + 0.1)).toBeLessThan(0.5);
    expect(ndcY(12, 9, t - 0.1)).toBeGreaterThan(0.5);
    // 가까울수록 더 들어야 함
    expect(tiltForPoint(8, 9, 0.5, tanF)).toBeGreaterThan(tiltForPoint(20, 9, 0.5, tanF));
  });

  it('부드러운 계단: 끝 값·가운데·거꾸로', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    // 16m 에서 8m 로 다가갈수록 1
    expect(smoothstep(16, 8, 20)).toBe(0);
    expect(smoothstep(16, 8, 6)).toBe(1);
    expect(smoothstep(16, 8, 10)).toBeGreaterThan(smoothstep(16, 8, 14));
  });
});

describe('기도원 카메라: 입장 화면', () => {
  it('화면 줄 가운데를 보는 yaw', () => {
    expect(yawToward(0, 13, 0, -11)).toBeCloseTo(-Math.PI / 2, 6);
    // 오른쪽(x +8)에 서면 왼쪽으로 돌아봄
    expect(yawToward(8, 13, 0, -11)).toBeLessThan(-Math.PI / 2);
    expect(yawToward(-8, 13, 0, -11)).toBeGreaterThan(-Math.PI / 2);
  });

  it('세로 화면 시야: 가로 시야를 고정, 위 한도', () => {
    // 390×844 창의 장면(약 0.6): 예전 76°와 같음
    expect(portraitFov(0.6, 0.47, 92)).toBeCloseTo(76.1, 1);
    // 더 좁으면 세로 각도가 커짐, 한도에서 멈춤
    expect(portraitFov(0.46, 0.47, 92)).toBeGreaterThan(portraitFov(0.6, 0.47, 92));
    expect(portraitFov(0.2, 0.47, 92)).toBe(92);
  });
});

describe('기도원 카메라: 화면 앞 확대 (TODO 089)', () => {
  const DEF = 8.5;
  const REACH = 16;
  const MIN = 4;
  const MAX = 16;
  const arm = (cam: number, near: number, reach = REACH, def = DEF) => nearReach(cam, reach, near, def, MIN, MAX);

  it('멀리 있으면(near 0) 팔은 사용자 확대 그대로', () => {
    expect(arm(5, 0)).toBe(5);
    expect(arm(12, 0)).toBe(12);
  });
  it('기본 확대에서 화면 앞은 예전 팔 길이(reach)', () => {
    expect(arm(DEF, 1)).toBeCloseTo(REACH, 9);
    expect(arm(8.5, 1, 8, 12)).toBeCloseTo(8.5, 9); // 세로: 예전 max(8.5, 8) = 8.5
    expect(arm(12, 1, 8, 12)).toBeCloseTo(12, 9);
  });
  it('확대하면(camDist 줄이면) 화면 앞 팔이 짧아진다', () => {
    const a = arm(8.5, 1);
    const b = arm(6, 1);
    const c = arm(3.5, 1);
    expect(b).toBeLessThan(a);
    expect(c).toBeLessThan(b);
    expect(c).toBeGreaterThanOrEqual(MIN);
  });
  it('축소하면 최대 범위까지, 그 이상은 안 늘어남', () => {
    expect(arm(16, 1)).toBe(MAX);
    expect(arm(12, 1)).toBe(MAX);
  });
  it('가까이 갈수록(near) 부드럽게 늘어남', () => {
    const half = arm(6, 0.5);
    expect(half).toBeGreaterThan(arm(6, 0));
    expect(half).toBeLessThan(arm(6, 1));
  });
});

describe('기도원 카메라: 걸으면 개미 뒤로 천천히 돎 (TODO 095)', () => {
  const ON = AUTO_TURN_DELAY_S + AUTO_TURN_RAMP_S + 1; // 다 빨라진 뒤
  it('1.5초가 안 됐거나, 조이스틱을 살짝만 밀었으면 안 돎', () => {
    expect(autoTurnYaw(0, 1, AUTO_TURN_DELAY_S, 1, 0.1)).toBe(0);
    expect(autoTurnYaw(0, 1, 0.5, 1, 0.1)).toBe(0);
    expect(autoTurnYaw(0, 1, ON, 0.1, 0.1)).toBe(0);
    expect(autoTurnYaw(0, 1, ON, 1, 0)).toBe(0);
  });
  it('걷는 방향 쪽으로 돌되 한 프레임에 최대 속도까지만', () => {
    const y = autoTurnYaw(0, Math.PI / 2, ON, 1, 0.1);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeCloseTo(AUTO_TURN_MAX_RAD_S * 0.1, 9);
    expect(autoTurnYaw(0, -Math.PI / 2, ON, 1, 0.1)).toBeCloseTo(-AUTO_TURN_MAX_RAD_S * 0.1, 9);
    // 약하게 밀면 더 천천히
    expect(autoTurnYaw(0, Math.PI / 2, ON, 0.5, 0.1)).toBeCloseTo(AUTO_TURN_MAX_RAD_S * 0.5 * 0.1, 9);
  });
  it('거의 뒤에 왔으면 지나치지 않음', () => {
    const y = autoTurnYaw(0, 0.01, ON, 1, 0.1);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(0.01);
  });
  it('시작 직후는 천천히 빨라짐', () => {
    const early = autoTurnYaw(0, Math.PI / 2, AUTO_TURN_DELAY_S + AUTO_TURN_RAMP_S / 4, 1, 0.1);
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(AUTO_TURN_MAX_RAD_S * 0.1);
  });
  it('카메라 쪽(뒤)으로 걸으면 안 돎, 각도는 한 바퀴를 넘어도 짧은 쪽으로', () => {
    expect(autoTurnYaw(0, Math.PI, ON, 1, 0.1)).toBe(0);
    expect(autoTurnYaw(0, AUTO_TURN_BACK_RAD + 0.05, ON, 1, 0.1)).toBe(0);
    // 0.2 와 2π+0.1 은 0.1 차이: 아래로(−) 돎
    expect(autoTurnYaw(0.2, 2 * Math.PI + 0.1, ON, 1, 0.1)).toBeLessThan(0.2);
  });
});
