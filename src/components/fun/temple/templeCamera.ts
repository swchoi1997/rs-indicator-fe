// 주식 기도원 카메라 계산 (TODO 074). three·DOM 없는 순수 함수라 시험할 수 있고, 그리기 루프에서 새 객체 없이 부른다.
// - 팔 충돌 (스프링 암): 개미(축) → 카메라 선분이 건물 상자에 처음 닿는 곳까지 카메라를 당긴다.
// - 고개 들기: 화면 위 끝·현판이 화면의 정해진 높이(NDC y) 아래에 오도록 카메라가 위를 보는 정도를 계산한다.
// 건물 상자의 수치는 templeDecor 의 대웅전·회랑·석등·향로 크기를 따라 적었다 (꾸밈을 바꾸면 여기도 맞출 것).
// 세계 하나 (TODO 101 B): 방 둘(대웅전·거래소)은 예전 배치를 ROOM_ORIGIN 만큼 옮긴 상자, 앞마당·회랑·갈림길은 templeWorld.worldSolids.
// TODO 103: 벽·건물(walls)만 팔을 당기고, 가는 소품(props: 기둥·석등·석탑·동상)은 개미를 가리면 흐려짐 (fadeTargets).
// 팔 길이는 벽에 닿을 때만 바로 줄고, 풀릴 때는 잠깐 머문 뒤 천천히 늘어남 (stepArm) → 왔다 갔다 하지 않음.
import { ROOM_IDS, ROOM_ORIGIN, worldSolids } from './templeWorld.ts';

/** 0~1 부드러운 계단. e0 > e1 이면 거꾸로 (x 가 작을수록 1) */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** 상자 하나 = [x0, y0, z0, x1, y1, z1] 6칸, 여러 개를 한 배열에 이어 붙임 */
export type BoxList = ArrayLike<number>;

/**
 * 선분 p→q 가 상자(i 번째, 사방으로 pad 만큼 키운 것)에 처음 들어가는 비율 t (0~1). 안 닿으면 1.
 * p 가 이미 상자 안이면 그 상자는 막지 않음 (개미가 끼어 카메라가 멈추지 않게).
 */
export function segmentBoxT(
  px: number,
  py: number,
  pz: number,
  qx: number,
  qy: number,
  qz: number,
  boxes: BoxList,
  i: number,
  pad: number
): number {
  const o = i * 6;
  let tIn = 0;
  let tOut = 1;
  let inside = true;
  for (let a = 0; a < 3; a++) {
    const p = a === 0 ? px : a === 1 ? py : pz;
    const d = (a === 0 ? qx : a === 1 ? qy : qz) - p;
    const lo = boxes[o + a] - pad;
    const hi = boxes[o + 3 + a] + pad;
    if (p < lo || p > hi) inside = false;
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return 1; // 이 축으로 나란히 지나감
      continue;
    }
    let t0 = (lo - p) / d;
    let t1 = (hi - p) / d;
    if (t0 > t1) {
      const s = t0;
      t0 = t1;
      t1 = s;
    }
    if (t0 > tIn) tIn = t0;
    if (t1 < tOut) tOut = t1;
    if (tIn > tOut) return 1;
  }
  if (inside) return 1;
  return tIn;
}

/**
 * 선분 p→q 가 모든 상자 중 처음 닿는 비율 (0~1, 안 닿으면 1).
 * endOnly = true 면 끝점 q 가 그 상자 안에 있을 때만 막음 (기둥·석등처럼 가는 것: 사이로 비쳐 보이는 것은 두고, 카메라가 그 속에 들어갈 때만 당김)
 */
export function armClampT(
  px: number,
  py: number,
  pz: number,
  qx: number,
  qy: number,
  qz: number,
  boxes: BoxList,
  pad: number,
  endOnly = false
): number {
  let t = 1;
  const n = Math.floor(boxes.length / 6);
  for (let i = 0; i < n; i++) {
    if (endOnly) {
      const o = i * 6;
      const qIn =
        qx > boxes[o] - pad && qx < boxes[o + 3] + pad && qy > boxes[o + 1] - pad && qy < boxes[o + 4] + pad && qz > boxes[o + 2] - pad && qz < boxes[o + 5] + pad;
      if (!qIn) continue;
    }
    const ti = segmentBoxT(px, py, pz, qx, qy, qz, boxes, i, pad);
    if (ti < t) t = ti;
  }
  return t;
}

/** 선분 p→q 가 바깥 울타리 상자(b = 6칸)를 벗어나기 전까지의 비율 (p 는 안에 있다고 봄) */
export function insideT(px: number, py: number, pz: number, qx: number, qy: number, qz: number, b: BoxList): number {
  let t = 1;
  for (let a = 0; a < 3; a++) {
    const p = a === 0 ? px : a === 1 ? py : pz;
    const d = (a === 0 ? qx : a === 1 ? qy : qz) - p;
    if (d > 1e-9) t = Math.min(t, Math.max(0, (b[3 + a] - p) / d));
    else if (d < -1e-9) t = Math.min(t, Math.max(0, (b[a] - p) / d));
  }
  return t;
}

/**
 * 고개 기울기: 앞으로 h(수평 앞 거리), 위로 v 떨어진 점이 화면 높이 ndcY(위 +1)에 오려면
 * 카메라가 바라보는 방향의 위아래 기울기 tan 값이 얼마여야 하는지. 옆으로 기울지 않는 카메라라 옆 거리와는 무관하다.
 * 값이 클수록 위를 본다. 이 값보다 더 위를 보면 그 점은 ndcY 보다 아래로 내려온다.
 */
export function tiltForPoint(h: number, v: number, ndcY: number, tanHalfFov: number): number {
  const k = ndcY * tanHalfFov;
  return (v - k * h) / (h + k * v);
}

/**
 * 화면 쪽으로 다가갔을 때 카메라 팔 길이 (TODO 089).
 * 사용자 확대(camDist)에 비례해 늘려야 할 팔(reach)도 줄인다: 기본 확대(defDist)면 예전과 같은 reach, 확대하면 가까워짐.
 * 늘린 팔은 [minDist, maxDist] 안, near(0~1)만큼만 camDist 에서 그쪽으로 늘림. 팔은 camDist 보다 짧아지지 않음.
 */
export function nearReach(camDist: number, reach: number, near: number, defDist: number, minDist: number, maxDist: number): number {
  const want = Math.min(maxDist, Math.max(minDist, (reach * camDist) / defDist));
  return camDist + Math.max(0, want - camDist) * near;
}

/** 입장 자리에서 화면 줄 가운데(tx, tz)를 바라보는 yaw (θ: x 축에서 z 쪽으로) */
export function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tz - z, tx - x);
}

/** 세로 화면 시야: 가로 시야를 고정해(tan = hTan) 좁은 휴대폰에서도 양옆이 같은 만큼 보이게. 세로 각도(도)는 maxDeg 까지 */
export function portraitFov(aspect: number, hTan: number, maxDeg: number): number {
  const v = (2 * Math.atan(hTan / Math.max(0.1, aspect)) * 180) / Math.PI;
  return Math.min(maxDeg, v);
}

/**
 * 방 하나의 카메라 상자 (m, 방 기준 좌표를 ox·oz 만큼 옮김). wallFrontZ = 대웅전 앞면 z, altarFrontZ = 제단(기단) 앞면 z (방 기준).
 * walls: 큰 벽·건물 (대웅전·지붕·회랑 지붕·바깥 벽·앞뜰 담). 개미와 카메라 사이를 막으면 그 자리만 흐려짐 (TODO 106 전에는 당김).
 * props: 가는 소품 (기둥·향로·석등). 가리면 통째로 흐려짐
 */
export function hallSolids(wallFrontZ: number, altarFrontZ: number, ox = 0, oz = 0): { walls: number[]; props: number[] } {
  const zf = wallFrontZ;
  const boxes: number[] = [
    // 대웅전 몸 + 돌 기단 + 앞면(화면·창호): 앞면 기단 끝(zf + 0.4)까지
    -17.6, -1, zf - 9.2, 17.6, 24, zf + 0.4,
    // 앞면 위쪽: 창방·평방·공포·현판 (앞으로 2.2m 나옴)
    -18.2, 13.3, zf + 0.4, 18.2, 24, zf + 2.2,
    // 큰 지붕과 처마 (앞 처마 끝 zf + 4.2, 아래 15.4m)
    -20.5, 15.4, zf - 13, 20.5, 25, zf + 4.2,
  ];
  const props: number[] = [
    // 향로 2개 (제단 양 끝)
    -13.6, 0, altarFrontZ - 1.2, -12.3, 2.0, altarFrontZ,
    12.3, 0, altarFrontZ - 1.2, 13.6, 2.0, altarFrontZ,
    // 석등 2개 (대웅전 옆)
    -16.55, -1, altarFrontZ - 1.55, -15.25, 2.4, altarFrontZ - 0.25,
    15.25, -1, altarFrontZ - 1.55, 16.55, 2.4, altarFrontZ - 0.25,
  ];
  for (const s of [-1, 1]) {
    const x = (a: number, b: number) => (s > 0 ? [a, b] : [-b, -a]);
    const [rx0, rx1] = x(14.2, 20.6);
    const [wx0, wx1] = x(19.0, 19.5);
    const [px0, px1] = x(15.12, 15.88);
    // 회랑 지붕 (보 높이 5.7m 부터 용마루까지), 바깥 흰 벽
    boxes.push(rx0, 5.7, -5.9, rx1, 9.4, 18.9);
    boxes.push(wx0, -1, -5.6, wx1, 6.4, 18.6);
    // 회랑 안쪽 기둥
    for (const z of [-4.5, 1, 6.5, 12, 17.5]) props.push(px0, -1, z - 0.38, px1, 6.4, z + 0.38);
  }
  // 앞뜰 양옆 돌담 (회랑 끝 18.2 ~ 방 끝 28, x ±14.65)
  for (const s of [-1, 1]) {
    const a = s * 14.3;
    const b = s * 15.0;
    boxes.push(Math.min(a, b), -1, 18, Math.max(a, b), 1.95, 28.05);
  }
  const move = (arr: number[]) => {
    for (let i = 0; i < arr.length; i += 6) {
      arr[i] += ox;
      arr[i + 3] += ox;
      arr[i + 2] += oz;
      arr[i + 5] += oz;
    }
    return arr;
  };
  return { walls: move(boxes), props: move(props) };
}

/** 세계 전체 카메라 상자: 방 둘 + 앞마당·회랑·갈림길·정원. walls = 가리는 자리만 흐려짐, props = 통째로 흐려짐 (TODO 106: 둘 다 팔을 당기지 않음) */
export function templeSolids(wallFrontZ: number, altarFrontZ: number): { walls: Float32Array; props: Float32Array } {
  const walls: number[] = [];
  const props: number[] = [];
  for (const r of ROOM_IDS) {
    const h = hallSolids(wallFrontZ, altarFrontZ, ROOM_ORIGIN[r].x, ROOM_ORIGIN[r].z);
    walls.push(...h.walls);
    props.push(...h.props);
  }
  const w = worldSolids();
  walls.push(...w.walls);
  props.push(...w.props);
  return { walls: new Float32Array(walls), props: new Float32Array(props) };
}

// ---------- 팔 길이 부드럽게 (TODO 103) ----------
/** 벽에서 풀린 뒤 이만큼(초) 그대로 머묾 */
export const ARM_HOLD_S = 0.35;
/** 풀릴 때 늘어나는 빠르기 (1/s, 남은 길이에 비례) */
export const ARM_RELEASE_PER_S = 3;

/** 팔 상태: limit = 지금 벽 때문에 줄인 길이 (막힘 없으면 Infinity), hold = 남은 머묾 시간 */
export interface ArmState {
  limit: number;
  hold: number;
}

/**
 * 한 프레임의 팔 길이. want = 원하는 길이 (사용자 확대), allowed = 벽·울타리가 허락하는 길이 (막힘 없으면 Infinity).
 * 벽이 더 당기면 바로 그 길이로 (벽을 뚫지 않게). 벽이 풀리면 ARM_HOLD_S 머문 뒤 천천히 늘어남.
 * 결과는 늘 allowed 이하.
 */
export function stepArm(st: ArmState, want: number, allowed: number, dt: number): number {
  if (allowed <= st.limit) {
    // 더 당기거나 그대로 막혀 있음: 바로 그 길이, 머묾 시간을 다시 채움
    st.limit = allowed;
    st.hold = ARM_HOLD_S;
  } else if (st.hold > 0) {
    st.hold = Math.max(0, st.hold - dt);
  } else if (st.limit < want) {
    const goal = Math.min(allowed, want);
    st.limit += (goal - st.limit) * Math.min(1, dt * ARM_RELEASE_PER_S);
    if (goal - st.limit < 0.01) st.limit = goal >= want ? Infinity : goal;
  } else {
    st.limit = Infinity;
  }
  return Math.min(want, st.limit, allowed);
}

// ---------- 가는 소품 흐리기 (TODO 103) ----------
/** 한 번에 흐릴 수 있는 상자 수 (셰이더 uniform 칸) */
export const FADE_MAX = 16; // TODO 106: 벽도 흐리며 8 → 16
/** 흐린 정도 최대 (0~1, 이만큼의 점을 버림) */
export const FADE_STRENGTH = 0.8;
/** 흐려지는·돌아오는 빠르기 (1/s) */
export const FADE_IN_PER_S = 8;
export const FADE_OUT_PER_S = 4;
/** 흐린 상자 아래 끝 (m): 땅·바닥은 흐리지 않음 */
export const FADE_FLOOR_Y = 0.02;

/** 개미(p) → 카메라(q) 선분이 지나는 상자는 1, 아니면 0 (goal[i]) */
export function fadeTargets(px: number, py: number, pz: number, qx: number, qy: number, qz: number, boxes: BoxList, pad: number, goal: Float32Array): void {
  const n = Math.floor(boxes.length / 6);
  for (let i = 0; i < n; i++) goal[i] = segmentBoxT(px, py, pz, qx, qy, qz, boxes, i, pad) < 1 ? 1 : 0;
}

/** 카메라(x, z)가 일주문 윗부분 상자(gate, 6칸)의 앞 끝보다 남쪽이고 문 폭 둘레(±6 m 더) 안이면 true (TODO 108) */
export function gateOverhead(x: number, z: number, gate: readonly number[]): boolean {
  return z > gate[2] && x > gate[0] - 6 && x < gate[3] + 6;
}

/** 흐린 정도를 목표 쪽으로 한 프레임만큼 (흐려질 때 빠르게, 돌아올 때 천천히) */
export function stepFade(cur: Float32Array, goal: Float32Array, dt: number): void {
  for (let i = 0; i < cur.length; i++) {
    const g = goal[i];
    const c = cur[i];
    const k = Math.min(1, dt * (g > c ? FADE_IN_PER_S : FADE_OUT_PER_S));
    cur[i] = Math.abs(g - c) < 0.005 ? g : c + (g - c) * k;
  }
}

/** 벽을 흐릴 때 개미 → 카메라 선분 둘레로 남기는 창 반폭 (m, TODO 106): 벽 전체가 아니라 가리는 자리만 흐림 */
export const WALL_FADE_PAD = 1.2;

/** 흐린 창: 개미(p) → 카메라(q) 선분을 감싸는 상자를 pad 만큼 키운 것 (lo, hi 3칸씩) */
export function segmentWindow(px: number, py: number, pz: number, qx: number, qy: number, qz: number, pad: number, lo: Float32Array, hi: Float32Array): void {
  lo[0] = Math.min(px, qx) - pad;
  lo[1] = Math.min(py, qy) - pad;
  lo[2] = Math.min(pz, qz) - pad;
  hi[0] = Math.max(px, qx) + pad;
  hi[1] = Math.max(py, qy) + pad;
  hi[2] = Math.max(pz, qz) + pad;
}

/**
 * 셰이더로 넘길 흐린 상자 FADE_MAX 개 (흐린 정도가 큰 것부터): lo/hi 는 3칸씩, amt 는 1칸씩. 남는 칸은 0. 쓴 수를 돌려줌.
 * 상자 아래 끝은 FADE_FLOOR_Y 위로 올림 (바닥에 구멍이 나지 않게).
 * clipFrom 번 상자부터(벽, TODO 106)는 창(winLo..winHi)과 겹친 부분만 흐림
 */
const PICKED = new Int32Array(FADE_MAX);
export function packFade(
  cur: Float32Array,
  boxes: BoxList,
  lo: Float32Array,
  hi: Float32Array,
  amt: Float32Array,
  clipFrom = Infinity,
  winLo?: Float32Array,
  winHi?: Float32Array,
): number {
  let k = 0;
  amt.fill(0);
  while (k < FADE_MAX) {
    let best = -1;
    let bestV = 0.004;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] <= bestV) continue;
      let used = false;
      for (let j = 0; j < k; j++) if (PICKED[j] === i) used = true;
      if (used) continue;
      best = i;
      bestV = cur[i];
    }
    if (best >= 0) PICKED[k] = best;
    if (best < 0) break;
    const o = best * 6;
    lo[k * 3] = boxes[o];
    lo[k * 3 + 1] = Math.max(FADE_FLOOR_Y, boxes[o + 1]);
    lo[k * 3 + 2] = boxes[o + 2];
    hi[k * 3] = boxes[o + 3];
    hi[k * 3 + 1] = boxes[o + 4];
    hi[k * 3 + 2] = boxes[o + 5];
    if (best >= clipFrom && winLo && winHi) {
      for (let a = 0; a < 3; a++) {
        lo[k * 3 + a] = Math.max(lo[k * 3 + a], winLo[a]);
        hi[k * 3 + a] = Math.min(hi[k * 3 + a], winHi[a]);
      }
    }
    amt[k] = bestV * FADE_STRENGTH;
    k++;
  }
  return k;
}

export { CAMERA_BOUNDS } from './templeWorld.ts';

// ---------- 걷는 동안 카메라가 개미 뒤로 천천히 돎 (TODO 095, 휴대폰 조이스틱만) ----------
/** 조이스틱으로 이만큼(초) 계속 걸어야 돌기 시작 */
export const AUTO_TURN_DELAY_S = 1.5;
/** 시작한 뒤 이 시간(초)에 걸쳐 빨라짐 (갑자기 휙 돌지 않게) */
export const AUTO_TURN_RAMP_S = 0.6;
/** 가장 빠른 회전 (rad/s, 조이스틱을 끝까지 밀었을 때) */
export const AUTO_TURN_MAX_RAD_S = 0.7;
/** 차이에 비례해 도는 정도 (1/s): 거의 뒤에 오면 천천히 멈춤 */
export const AUTO_TURN_GAIN = 2;
/** 걷는 방향이 카메라 정면에서 이 각도(rad, 약 126°)보다 뒤면 돌지 않음 (카메라 쪽으로 걸을 때 반 바퀴 휙 돌지 않게) */
export const AUTO_TURN_BACK_RAD = 2.2;
/** 이보다 살짝 민 조이스틱은 세지 않음 (0~1) */
export const AUTO_TURN_MIN_STICK = 0.3;

/**
 * 카메라 방향(camYaw)을 걷는 방향(walkYaw) 쪽으로 한 프레임만큼 돌린 값.
 * heldS = 조이스틱만으로 계속 걸은 시간(초, 카메라를 끌면 0), strength = 조이스틱 세기(0~1), dt = 프레임 시간(초).
 */
export function autoTurnYaw(camYaw: number, walkYaw: number, heldS: number, strength: number, dt: number): number {
  if (heldS <= AUTO_TURN_DELAY_S || strength < AUTO_TURN_MIN_STICK || dt <= 0) return camYaw;
  const d = Math.atan2(Math.sin(walkYaw - camYaw), Math.cos(walkYaw - camYaw));
  if (Math.abs(d) > AUTO_TURN_BACK_RAD) return camYaw;
  const ramp = Math.min(1, (heldS - AUTO_TURN_DELAY_S) / AUTO_TURN_RAMP_S);
  const maxStep = AUTO_TURN_MAX_RAD_S * Math.min(1, strength) * ramp * dt;
  const step = Math.min(maxStep, Math.max(-maxStep, d * AUTO_TURN_GAIN * dt));
  return camYaw + step;
}
