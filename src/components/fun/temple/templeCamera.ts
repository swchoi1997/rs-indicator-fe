// 주식 기도원 카메라 계산 (TODO 074). three·DOM 없는 순수 함수라 시험할 수 있고, 그리기 루프에서 새 객체 없이 부른다.
// - 팔 충돌 (스프링 암): 개미(축) → 카메라 선분이 건물 상자에 처음 닿는 곳까지 카메라를 당긴다.
// - 고개 들기: 화면 위 끝·현판이 화면의 정해진 높이(NDC y) 아래에 오도록 카메라가 위를 보는 정도를 계산한다.
// 건물 상자의 수치는 templeDecor 의 대웅전·회랑·석등·향로 크기를 따라 적었다 (꾸밈을 바꾸면 여기도 맞출 것).
// 앞마당(석탑·범종각·일주문·돌담, TODO 077)은 templeYard.yardSolids 에서 받아 붙인다.
import { yardSolids } from './templeYard.ts';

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
 * 카메라가 들어가면 안 되는 상자들 (m). wallFrontZ = 대웅전 앞면 z, altarFrontZ = 제단(기단) 앞면 z.
 * walls: 개미와 카메라 사이를 막으면 당김 (대웅전·지붕·회랑 지붕·바깥 벽·범종각 지붕·일주문 지붕·돌담).
 * props: 카메라가 그 속에 들어갈 때만 당김 (기둥·향로·석등·석탑·범종각 기둥과 종·전광판)
 */
export function templeSolids(wallFrontZ: number, altarFrontZ: number): { walls: Float32Array; props: Float32Array } {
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
  const yard = yardSolids();
  boxes.push(...yard.walls);
  props.push(...yard.props);
  return { walls: new Float32Array(boxes), props: new Float32Array(props) };
}

/** 카메라가 나가면 안 되는 바깥 울타리 (회랑 지붕 바로 바깥, 일주문 앞, 높이) */
export const CAMERA_YARD: readonly number[] = [-22, 0.5, -40, 22, 20, 34];
