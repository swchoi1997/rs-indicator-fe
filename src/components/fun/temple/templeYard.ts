// 주식 기도원 앞마당 (TODO 077): 마루 끝(z 19.5)에서 일주문(z 36)까지의 배치 (m).
// 꾸밈(templeDecor)·내 개미 부딪힘(templeModel.pushOut)·카메라 상자(templeCamera)가 같은 수치를 쓰도록 여기 한 곳에 둔다.
// three·DOM 없는 순수 모듈 (시험에서 바로 부름).
import type { Obstacles } from './templeModel';

/** 일주문 (기둥 줄 z) */
export const GATE_Z = 36;
/** 마루 앞 끝 = 마당 시작 */
export const YARD_Z0 = 19.5;
/** 마당 자갈 높이 (개미 발 0 보다 살짝 아래) */
export const YARD_Y = -0.03;
/** 돌담 가운데 x (회랑 바깥 벽 줄을 이어감), 일주문 옆 담 z */
export const YARD_WALL_X = 19.6;
export const YARD_WALL_T = 0.6;
export const YARD_WALL_H = 1.5;
/** 박석 길 반폭 */
export const PATH_HALF_W = 1.6;

/** 삼층석탑: 가운데, 지대석 반폭 */
export const PAGODA = { x: -8.5, z: 23.8, base: 1.7 } as const;
/** 연못 (돌 테두리 바깥 끝) */
export const POND = { x0: -12.2, z0: 27.6, x1: -5.2, z1: 31.6 } as const;
/** 범종각: 가운데, 기단 반폭, 기둥 반 간격, 앞(−x, 길 쪽) 계단 */
export const BELFRY = { x: 8.5, z: 25, base: 2.4, post: 1.75, step: 0.55 } as const;
/** 길가 석등 (x, z) */
export const PATH_LANTERNS: readonly [number, number][] = [
  [-2.9, 23],
  [2.9, 23],
  [-2.9, 30.5],
  [2.9, 30.5],
];
/** 석등 받침 반폭 (templeDecor.stoneLantern 의 맨 아래 돌) */
export const LANTERN_HALF = 0.5;
/** 일주문 앞 석등 (예전부터 있던 것) */
export const GATE_LANTERNS: readonly [number, number][] = [
  [-5.4, GATE_Z - 1.2],
  [5.4, GATE_Z - 1.2],
];

/** 시세 전광판: 일주문 기둥 앞에 매단 판 (가운데 높이·판 앞면 z·크기). 그림 가로:세로 = w:h */
export const TICKER_BOARD = { y: 4.75, z: GATE_Z - 0.62, w: 8, h: 1 } as const;

/** 내 개미가 뚫고 지나가지 않는 것 (cm). 모두 상자 (개미 반지름만큼 둥글게 밀어냄) */
export function yardObstacles(): Obstacles {
  const cm = (v: number) => Math.round(v * 100);
  const rects: number[] = [];
  const box = (x0: number, z0: number, x1: number, z1: number) => rects.push(cm(x0), cm(z0), cm(x1), cm(z1));
  const p = PAGODA;
  box(p.x - p.base, p.z - p.base, p.x + p.base, p.z + p.base);
  box(POND.x0, POND.z0, POND.x1, POND.z1);
  const b = BELFRY;
  box(b.x - b.base - b.step, b.z - b.base, b.x + b.base, b.z + b.base);
  for (const [x, z] of [...PATH_LANTERNS, ...GATE_LANTERNS]) box(x - LANTERN_HALF, z - LANTERN_HALF, x + LANTERN_HALF, z + LANTERN_HALF);
  return { rects };
}

/**
 * 카메라 상자 (templeCamera.templeSolids 에 이어 붙임). [x0, y0, z0, x1, y1, z1] 씩.
 * walls: 개미와 카메라 사이를 막으면 당김 (범종각 지붕·일주문 지붕·돌담). props: 카메라가 그 속에 들어갈 때만 당김
 */
export function yardSolids(): { walls: number[]; props: number[] } {
  const walls: number[] = [];
  const props: number[] = [];
  const b = BELFRY;
  // 범종각 지붕 (처마 4.1m 부터 꼭대기까지)
  walls.push(b.x - 3.4, 4.0, b.z - 3.4, b.x + 3.4, 6.7, b.z + 3.4);
  // 일주문 지붕·처마 (앞뒤로 2.6m 나옴)
  walls.push(-6.7, 6.9, GATE_Z - 2.7, 6.7, 10.2, GATE_Z + 2.7);
  // 돌담 (양옆, 일주문 옆)
  const wx0 = YARD_WALL_X - YARD_WALL_T / 2 - 0.05;
  const wx1 = YARD_WALL_X + YARD_WALL_T / 2 + 0.05;
  walls.push(wx0, -1, YARD_Z0 - 1, wx1, YARD_WALL_H + 0.45, GATE_Z + 0.4);
  walls.push(-wx1, -1, YARD_Z0 - 1, -wx0, YARD_WALL_H + 0.45, GATE_Z + 0.4);
  // 석탑 (상륜까지)
  const p = PAGODA;
  props.push(p.x - p.base, -1, p.z - p.base, p.x + p.base, 6.7, p.z + p.base);
  // 범종각 기단·기둥·종
  props.push(b.x - b.base - b.step, -1, b.z - b.base, b.x + b.base, 0.6, b.z + b.base);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) props.push(b.x + sx * b.post - 0.4, -1, b.z + sz * b.post - 0.4, b.x + sx * b.post + 0.4, 4.2, b.z + sz * b.post + 0.4);
  props.push(b.x - 0.9, 1.5, b.z - 0.9, b.x + 0.9, 4.1, b.z + 0.9);
  // 석등
  for (const [x, z] of [...PATH_LANTERNS, ...GATE_LANTERNS]) props.push(x - 0.65, -1, z - 0.65, x + 0.65, 2.9, z + 0.65);
  // 일주문 기둥 + 전광판
  for (const s of [-1, 1]) props.push(s * 3.2 - 0.75, -1, GATE_Z - 0.75, s * 3.2 + 0.75, 7, GATE_Z + 0.75);
  const t = TICKER_BOARD;
  props.push(-t.w / 2 - 0.2, t.y - t.h / 2 - 0.2, t.z - 0.1, t.w / 2 + 0.2, t.y + t.h / 2 + 1, GATE_Z + 0.3);
  return { walls, props };
}
