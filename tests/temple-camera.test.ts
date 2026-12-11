/**
 * 주식 기도원 카메라 계산 (TODO 074): 팔 충돌, 고개 들기, 부드러운 계단, 세로 화면 시야
 */

import { describe, it, expect } from './harness.ts';
import {
  CAMERA_YARD,
  armClampT,
  insideT,
  nearReach,
  portraitFov,
  segmentBoxT,
  smoothstep,
  templeSolids,
  tiltForPoint,
  yawToward,
} from '../src/components/fun/temple/templeCamera.ts';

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
    expect(insideT(0, 1, 0, 30, 1, 0, CAMERA_YARD)).toBeCloseTo(22 / 30, 6);
    expect(insideT(0, 1, 0, 10, 5, 10, CAMERA_YARD)).toBe(1);
  });

  it('사원: 제단 앞에서 등지면 카메라가 대웅전 앞면 앞에 멈춤, 회랑 바깥 벽 너머로 안 감', () => {
    const { walls, props } = templeSolids(-11.4, -6.9);
    // 개미 (0, 1.3, −6), 카메라를 −z 로 8m 뒤 (대웅전 안)
    const t = armClampT(0, 1.3, -6, 0, 3, -14, walls, 0.3);
    const z = -6 + (-14 + 6) * t;
    expect(z).toBeGreaterThan(-11.0);
    expect(z).toBeLessThan(-10.5);
    // 회랑 쪽 (x 14 → 22): 바깥 벽(19.0) 앞에서 멈춤
    const t2 = armClampT(14, 1.3, 5, 22, 3, 5, walls, 0.3);
    const x = 14 + 8 * t2;
    expect(x).toBeLessThan(18.8);
    expect(x).toBeGreaterThan(18.5);
    // 마당 가운데에서 뒤(일주문 쪽)는 막히지 않음
    expect(armClampT(0, 1.3, 10, 0, 4, 18, walls, 0.3)).toBe(1);
    // 회랑 기둥 (x 15.5, z 1): 카메라가 기둥 속이면 그 앞까지
    expect(armClampT(14, 1.3, 1, 15.5, 2, 1, props, 0.3, true)).toBeLessThan(1);
    expect(armClampT(14, 1.3, 1, 15.5, 2, 3, props, 0.3, true)).toBe(1);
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
