// 차트 러너 물리 (TODO 064). three 없이 순수 함수, tests/runner-physics.test.ts
// 개미 = 세로로 선 상자(반지름 RADIUS, 키 HEIGHT, 발바닥이 y). 캔들 몸통·꼬리·바닥 = 상자.
// 축마다 따로 움직이고 겹치면 밀어낸다 (x → z → y). 빠르게 떨어져도 얇은 몸통을 뚫지 않게 잘게 나눠 계산.
import { BODY_D, BODY_W, CANDLE_PITCH, WICK_W, type Candle3D } from './runnerModel.ts';

export const PHYS = {
  RADIUS: 0.2,
  HEIGHT: 0.42,
  GRAVITY: -28,
  TERMINAL: -24,
  WALK: 4.2, // 초당
  AIR_ACCEL: 7, // 공중에서 원하는 속도로 다가가는 정도
  JUMP_MIN: 7, // 짧게 누른 점프 (최고 ≈ 0.9)
  JUMP_MAX: 13, // 끝까지 모은 점프 (최고 ≈ 3.0)
  CHARGE_TIME: 1, // 이만큼 누르면 다 모임 (초)
  CHARGE_WALK: 0.35, // 모으는 동안 걷는 속도 비율
  COYOTE: 0.1, // 발판에서 막 떨어진 직후에도 점프 허용 (초)
  FLOOR_MARGIN: 6, // 맵 앞뒤·옆으로 바닥이 더 있는 거리
  FLOOR_HALF_Z: 9,
};

const EPS = 1e-4;
const MAX_MOVE = 0.08; // 한 번에 움직이는 최대 거리 (뚫림 방지)

export type BoxKind = 'body' | 'wick' | 'floor';

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind: BoxKind;
  index: number; // 캔들 번호 (바닥 -1)
}

export interface World {
  byCandle: Box[][];
  floor: Box;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface Player {
  x: number;
  y: number; // 발바닥
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  ground: Box | null; // 마지막으로 서 있던 상자
  coyote: number;
}

/** 모은 비율(0~1) → 점프 속도 */
export const jumpVelocity = (charge: number) => PHYS.JUMP_MIN + (PHYS.JUMP_MAX - PHYS.JUMP_MIN) * Math.max(0, Math.min(1, charge));
/** 점프 속도 → 오를 수 있는 높이 */
export const jumpPeak = (v: number) => (v * v) / (-2 * PHYS.GRAVITY);
/** 끝까지 모아 뛰었을 때 높이 */
export const MAX_JUMP_HEIGHT = jumpPeak(PHYS.JUMP_MAX);
/** 맵을 만들 때 이웃 몸통 사이 오르막 한도 (여유 15%) */
export const CLIMB_LIMIT = MAX_JUMP_HEIGHT * 0.85;

export function buildWorld(candles: Candle3D[]): World {
  const byCandle = candles.map((c): Box[] => {
    const boxes: Box[] = [
      { minX: c.x - BODY_W / 2, maxX: c.x + BODY_W / 2, minY: c.bodyBottom, maxY: c.bodyTop, minZ: -BODY_D / 2, maxZ: BODY_D / 2, kind: 'body', index: c.index },
    ];
    const wick = (lo: number, hi: number) =>
      boxes.push({ minX: c.x - WICK_W / 2, maxX: c.x + WICK_W / 2, minY: lo, maxY: hi, minZ: -WICK_W / 2, maxZ: WICK_W / 2, kind: 'wick', index: c.index });
    if (c.wickHigh > c.bodyTop + 0.01) wick(c.bodyTop, c.wickHigh);
    if (c.wickLow < c.bodyBottom - 0.01) wick(c.wickLow, c.bodyBottom);
    return boxes;
  });
  const length = candles.length * CANDLE_PITCH;
  const bounds = { minX: -PHYS.FLOOR_MARGIN, maxX: length + PHYS.FLOOR_MARGIN, minZ: -PHYS.FLOOR_HALF_Z, maxZ: PHYS.FLOOR_HALF_Z };
  const floor: Box = { ...bounds, minY: -1, maxY: 0, kind: 'floor', index: -1 };
  return { byCandle, floor, bounds };
}

/** x 근처 캔들의 상자 + 바닥 */
export function nearbyBoxes(world: World, x: number): Box[] {
  const i = Math.floor(x / CANDLE_PITCH);
  const out: Box[] = [world.floor];
  for (let k = i - 1; k <= i + 1; k++) {
    const list = world.byCandle[k];
    if (list) out.push(...list);
  }
  return out;
}

const overlaps = (p: Player, b: Box) =>
  p.x + PHYS.RADIUS > b.minX + EPS &&
  p.x - PHYS.RADIUS < b.maxX - EPS &&
  p.z + PHYS.RADIUS > b.minZ + EPS &&
  p.z - PHYS.RADIUS < b.maxZ - EPS &&
  p.y + PHYS.HEIGHT > b.minY + EPS &&
  p.y < b.maxY - EPS;

export function createPlayer(x: number, y: number, z = 0): Player {
  return { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, ground: null, coyote: PHYS.COYOTE };
}

/** 점프 (땅 위이거나 막 떨어진 직후만). 성공하면 true */
export function tryJump(p: Player, charge: number): boolean {
  if (!p.grounded && p.coyote <= 0) return false;
  p.vy = jumpVelocity(charge);
  p.grounded = false;
  p.coyote = 0;
  return true;
}

export interface MoveInput {
  x: number; // 원하는 이동 방향 (월드 x), 크기 ≤ 1
  z: number;
  speedFactor: number; // 모으는 중이면 작게
}

/** dt 동안 움직임. 새로 착지했으면 그 상자를 돌려준다 */
export function stepPlayer(p: Player, input: MoveInput, dt: number, world: World): Box | null {
  const len = Math.hypot(input.x, input.z);
  const k = len > 1 ? 1 / len : 1;
  const wantX = input.x * k * PHYS.WALK * input.speedFactor;
  const wantZ = input.z * k * PHYS.WALK * input.speedFactor;
  if (p.grounded) {
    p.vx = wantX;
    p.vz = wantZ;
  } else {
    const a = Math.min(1, PHYS.AIR_ACCEL * dt);
    p.vx += (wantX - p.vx) * a;
    p.vz += (wantZ - p.vz) * a;
  }

  const speed = Math.max(Math.abs(p.vx), Math.abs(p.vz), Math.abs(p.vy) + Math.abs(PHYS.GRAVITY) * dt);
  const steps = Math.max(1, Math.ceil((speed * dt) / MAX_MOVE));
  const h = dt / steps;
  let landed: Box | null = null;
  for (let s = 0; s < steps; s++) {
    const r = subStep(p, h, world);
    if (r) landed = r;
  }
  p.coyote = p.grounded ? PHYS.COYOTE : p.coyote - dt;
  return landed;
}

function subStep(p: Player, dt: number, world: World): Box | null {
  const wasGrounded = p.grounded;
  const boxes = nearbyBoxes(world, p.x);

  // x
  p.x += p.vx * dt;
  for (const b of boxes) {
    if (!overlaps(p, b)) continue;
    p.x = p.vx > 0 ? b.minX - PHYS.RADIUS - EPS : p.vx < 0 ? b.maxX + PHYS.RADIUS + EPS : pushOut(p.x, b.minX, b.maxX, PHYS.RADIUS);
  }
  // z
  p.z += p.vz * dt;
  for (const b of boxes) {
    if (!overlaps(p, b)) continue;
    p.z = p.vz > 0 ? b.minZ - PHYS.RADIUS - EPS : p.vz < 0 ? b.maxZ + PHYS.RADIUS + EPS : pushOut(p.z, b.minZ, b.maxZ, PHYS.RADIUS);
  }
  p.x = Math.max(world.bounds.minX + PHYS.RADIUS, Math.min(world.bounds.maxX - PHYS.RADIUS, p.x));
  p.z = Math.max(world.bounds.minZ + PHYS.RADIUS, Math.min(world.bounds.maxZ - PHYS.RADIUS, p.z));

  // y
  p.vy = Math.max(PHYS.TERMINAL, p.vy + PHYS.GRAVITY * dt);
  p.y += p.vy * dt;
  p.grounded = false;
  for (const b of boxes) {
    if (!overlaps(p, b)) continue;
    if (p.vy <= 0) {
      p.y = b.maxY;
      p.vy = 0;
      p.grounded = true;
      p.ground = b;
    } else {
      p.y = b.minY - PHYS.HEIGHT - EPS; // 머리 부딪힘
      p.vy = 0;
    }
  }
  return p.grounded && !wasGrounded ? p.ground : null;
}

// 움직이지 않는데 겹치면 가까운 쪽으로 빼냄
function pushOut(v: number, min: number, max: number, r: number): number {
  return v - min < max - v ? min - r - EPS : max + r + EPS;
}

/** (x, z) 바로 아래, 높이 y 이하에서 가장 높은 면 (그림자 위치) */
export function surfaceBelow(world: World, x: number, z: number, y: number): number {
  let best = world.floor.maxY;
  for (const b of nearbyBoxes(world, x)) {
    if (b.kind === 'floor') continue;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY <= y + 0.01 && b.maxY > best) best = b.maxY;
  }
  return best;
}
