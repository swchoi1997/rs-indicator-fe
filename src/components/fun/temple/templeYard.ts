// 주식 기도원 앞마당 (TODO 077 → 101 B → 103): 회랑 끝(z 50)에서 일주문(z 80)까지의 배치 (m, 세계 좌표, 폭 80 m).
// 수치는 세계 배치 한 곳(templeWorld)에 있고, 여기서는 꾸밈(templeDecor)이 쓰던 이름 그대로 다시 내보낸다.
// three·DOM 없는 순수 모듈 (시험에서 바로 부름).
import { BELFRY, GATE_LANTERNS, LANTERN_HALF, PAGODA, PATH_LANTERNS, POND, type Obstacles } from './templeWorld.ts';

export {
  BELFRY,
  GATE_LANTERNS,
  GATE_POST_X,
  GATE_Z,
  LANTERN_HALF,
  PAGODA,
  PATH_HALF_W,
  PATH_LANTERNS,
  POND,
  TICKER_BOARD,
  YARD_WALL_H,
  YARD_WALL_T,
  YARD_WALL_X,
  YARD_Y,
  YARD_Z0,
} from './templeWorld.ts';

/** 앞마당 소품만 (cm): 석탑·연못·범종각·석등. 걷는 곳 전체는 templeWorld.worldObstacles */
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
