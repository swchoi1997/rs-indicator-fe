// 미국관 꾸밈 (TODO 096 → 101 B): 한국 사찰 방(templeDecor.buildTemple)과 같은 배치 약속에 미국 거래소 모습만 입힌다.
// - 같은 HallLayout 을 받아 같은 모양(TempleDecor: lit / glow / 연등 자리 / 연기 / 불빛 / 현판 자리)을 돌려준다 (방 기준 좌표).
//   장면이 ROOM_ORIGIN.us 만큼 옮겨 놓는다 (세계 동쪽 방). 앞마당·일주문은 세계에 하나(한국 사찰)라 여기엔 없다.
// - 대웅전 → 거래소 건물, 회랑 → 열주 회랑, 석등 → 가로등, 향로 → 놋쇠 화분. 앞뜰에 황소 동상과 택시.
// - 072 의 그리기 횟수 원칙 그대로: 움직이지 않는 것은 빛 받는 덩어리(lit)와 스스로 빛나는 덩어리(glow) 둘로 합친다.
// - 실제 상표·로고·특정 작품을 따라 하지 않는다 (황소는 네모난 덩어리로 만든 흔한 모양, 거리 이름은 지어낸 것).
// three·DOM 은 그림(캔버스) 함수에서만 쓰고, 기하 함수는 시험에서 바로 부른다.
import * as THREE from 'three';
import {
  PATH_HALF_W,
  YARD_WALL_T,
  YARD_Y,
} from './templeYard.ts';
import {
  Builder,
  COR_BEAM_Y,
  COR_EAVE_Y,
  COR_OUT_X,
  COR_PILLARS,
  COR_RIDGE_Y,
  COR_X,
  COR_Z0,
  COR_Z1,
  FLOOR_X,
  FLOOR_Z1,
  GROUND_Y,
  HALL_DEPTH,
  HALL_HALF_W,
  LINE_X,
  LINE_Y,
  SCREEN_FRAME_W,
  doorSpan,
  lerp,
  lineY,
  rnd,
  tone,
  type Backdrop,
  type HallLayout,
  type LanternSpot,
  type TempleDecor,
  type V3,
} from './templeDecor.ts';
import { FORECOURT, LIBERTY, LIBERTY_PEDESTAL_H, ROOM_ORIGIN, US_BULL, US_TAXI } from './templeWorld.ts';

/** 미국 거리 색 (sRGB) */
export const COL_US = {
  // 거래소 건물 (흰 대리석·석회암)
  marble: 0xeeeae2,
  marbleShade: 0xd9d3c8,
  marbleDark: 0xc2bbae,
  limestone: 0xe4dccd,
  limestoneDark: 0xcbc1ae,
  column: 0xf4f0e8,
  columnShade: 0xdcd5c9,
  roof: 0x7b828a,
  roofDark: 0x656b72,
  // 바닥
  granite: 0xaaa9a5,
  graniteLight: 0xc0bfba,
  graniteDark: 0x8f8e8a,
  joint: 0x6c6b67,
  brick: 0xa4472f,
  brickDark: 0x86392a,
  brickLight: 0xb95a3d,
  mortar: 0xc9bfae,
  asphalt: 0x3b3d42,
  asphaltLight: 0x47494f,
  laneWhite: 0xe6e4dc,
  laneYellow: 0xe3b42a,
  curb: 0xb3b0a8,
  concrete: 0xa7a59f,
  // 쇠·청동·놋쇠
  iron: 0x24262b,
  ironLight: 0x3c3f46,
  bronze: 0x7b5a33,
  bronzeDark: 0x4e3922,
  bronzeLight: 0xa57c47,
  brass: 0xc9a248,
  gold: 0xd8aa3c,
  goldDark: 0x9c7424,
  copper: 0x5e9c88, // 녹청 동판 지붕
  copperDark: 0x467b6a,
  // 거리 소품
  signGreen: 0x1f6b43,
  taxi: 0xf2c21b,
  taxiDark: 0xc8980f,
  tire: 0x1d1d20,
  glass: 0x27313c,
  chrome: 0xb8bbc1,
  red: 0xb8322a,
  white: 0xf4f1ea,
  navy: 0x24346c,
  carpet: 0x9a2829,
  hydrant: 0xc4302a,
  wood: 0x8c5b3a,
  woodDark: 0x6a442b,
  leaf: 0x4d7a3a,
  leafDark: 0x3a5f2e,
  leafLight: 0x6a9548,
  bark: 0x5d4634,
  soil: 0x4c3c2c,
  water: 0x3a6c84,
  waterLight: 0x6aa4bb,
  foam: 0xdbecf2,
  screenBack: 0x121315,
  // 불빛 (glow 덩어리: 장면의 glow 색이 곱해짐)
  window: 0xffd58a,
  windowWarm: 0xffc46a,
  lamp: 0xfff0c8,
  clockFace: 0xf6f1e2,
  // 담 밖 건물
  brownstone: 0x7a4e3a,
  brownstoneDark: 0x5c3a2a,
  bldgBrick: 0x8d4934,
  bldgStone: 0xb8b0a1,
  bldgGray: 0x8c8f94,
  darkWindow: 0x2d3540,
} as const;

/** 줄 전구 색 (인스턴스 색): 따뜻한 흰빛 사이로 빨강·파랑 */
export const BULB_COLORS = [0xfff1d0, 0xff5a4f, 0xfff1d0, 0x5b8cff, 0xffe2a0, 0xfff1d0];

/** 전구 몸 가운데 (매다는 점 기준 아래로) */
export const BULB_BODY_DY = -0.27;

// 거래소 정면: 처마돌림(엔태블러처) 높이 (지수 화면 틀 위에서부터)
const ARCHI_H = 0.58; // 아키트레이브 (KR 창방과 같은 높이)
const FRIEZE_TOP_ABOVE = 1.98; // 프리즈 윗면 = 아키트레이브 아래 + 이만큼 (현판 위 끝보다 높게)
const PEDIMENT_RISE = 3.85;
const PEDIMENT_HALF_W = 18.2;
const COL_R = 0.43;
const COL_XS = [15.98, 17.12]; // 짝 기둥 (화면 틀 바깥 15.45 m 와 대웅전 상자 17.6 m 사이)

/** 처마돌림 높이: 아키트레이브 아래·위, 프리즈 위 */
function entablature(L: HallLayout) {
  const index = L.screens[0];
  const a0 = index.y + index.h / 2 + SCREEN_FRAME_W + 0.09;
  const a1 = a0 + ARCHI_H;
  const f1 = a0 + FRIEZE_TOP_ABOVE;
  return { a0, a1, f1, corniceTop: f1 + 0.65 };
}

/** LED 시세 띠 자리: 프리즈 앞, 정면을 가로지름 (현판은 그 앞에 매달림) */
export function usLedPlacement(L: HallLayout): { x: number; y: number; z: number; w: number; h: number } {
  const e = entablature(L);
  const y = (e.a1 + e.f1) / 2 - 0.15;
  return { x: 0, y, z: L.wallFrontZ + 0.475, w: 34.4, h: 0.62 };
}

// ───────── 부품 ─────────

/** 세로 홈 기둥 몸: 면마다 밝고 어두운 색을 번갈아 홈처럼 (아래 반지름 r0 → 위 r1) */
function flutedShaft(b: Builder, x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number) {
  for (let k = 0; k < sides; k++) {
    const a0 = (k / sides) * Math.PI * 2;
    const a1 = ((k + 1) / sides) * Math.PI * 2;
    const c = k % 2 ? COL_US.column : COL_US.columnShade;
    b.quad(
      [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0],
      [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0],
      [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1],
      [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1],
      c,
    );
  }
}

/** 고전 기둥: 네모 받침 + 둥근 받침 + 홈 기둥 + 넓어지는 머리 + 네모 판 (y0 ~ y1) */
function column(b: Builder, x: number, z: number, y0: number, y1: number, r: number, sides = 16) {
  const s = r * 1.3;
  b.box(x - s, y0, z - s, x + s, y0 + r * 0.35, z + s, COL_US.marbleShade);
  b.lathe(x, z, [[r * 1.18, y0 + r * 0.35], [r * 1.14, y0 + r * 0.55], [r * 1.02, y0 + r * 0.72], [0, y0 + r * 0.72]], sides, COL_US.marble);
  const capH = r * 1.25;
  flutedShaft(b, x, z, y0 + r * 0.72, y1 - capH, r, r * 0.87, sides);
  b.lathe(x, z, [[r * 0.87, y1 - capH], [r * 0.95, y1 - capH * 0.78], [r * 1.18, y1 - capH * 0.4], [r * 1.38, y1 - capH * 0.24], [0, y1 - capH * 0.24]], sides, COL_US.marble);
  b.box(x - r * 1.42, y1 - capH * 0.24, z - r * 1.42, x + r * 1.42, y1, z + r * 1.42, COL_US.marbleShade);
}

/**
 * 벽돌 면: P(u, y) 로 정한 평평한 면에 줄마다 엇갈린 벽돌. 줄눈은 바탕(mortar)이 비쳐 보임.
 * 바탕 사각형도 여기서 깐다
 */
function brickFace(b: Builder, P: (u: number, y: number, lift: number) => V3, u0: number, u1: number, y0: number, y1: number, rowH: number, brickW: number, seed: number) {
  b.quad(P(u0, y0, 0), P(u1, y0, 0), P(u1, y1, 0), P(u0, y1, 0), COL_US.mortar);
  const rows = Math.max(1, Math.round((y1 - y0) / rowH));
  const rh = (y1 - y0) / rows;
  const g = 0.012;
  const shades = [COL_US.brick, COL_US.brickDark, COL_US.brickLight, COL_US.brick];
  for (let r = 0; r < rows; r++) {
    const ya = y0 + r * rh + g;
    const yb = y0 + (r + 1) * rh - g;
    let u = u0 - (r % 2 ? brickW / 2 : 0);
    for (let i = 0; u < u1; i++) {
      const ua = Math.max(u0, u) + g;
      const ub = Math.min(u1, u + brickW) - g;
      if (ub > ua) {
        const c = shades[Math.floor(rnd(seed * 31 + r * 17 + i * 3) * shades.length)];
        b.quad(P(ua, ya, 0.004), P(ub, ya, 0.004), P(ub, yb, 0.004), P(ua, yb, 0.004), c);
      }
      u += brickW;
    }
  }
}

/** 벽돌 기둥 (네모, 반폭 h): 네 면 벽돌 + 아래 돌 받침 + 위 돌 머리 */
function brickPier(b: Builder, x: number, z: number, h: number, y0: number, y1: number, seed: number) {
  b.box(x - h - 0.05, y0, z - h - 0.05, x + h + 0.05, y0 + 0.35, z + h + 0.05, COL_US.limestoneDark);
  const ya = y0 + 0.35;
  brickFace(b, (u, y, l) => [u, y, z + h + l], x - h, x + h, ya, y1, 0.16, 0.42, seed);
  brickFace(b, (u, y, l) => [u, y, z - h - l], x - h, x + h, ya, y1, 0.16, 0.42, seed + 1);
  brickFace(b, (u, y, l) => [x + h + l, y, u], z - h, z + h, ya, y1, 0.16, 0.42, seed + 2);
  brickFace(b, (u, y, l) => [x - h - l, y, u], z - h, z + h, ya, y1, 0.16, 0.42, seed + 3);
  b.box(x - h - 0.08, y1, z - h - 0.08, x + h + 0.08, y1 + 0.12, z + h + 0.08, COL_US.limestone);
  b.box(x - h + 0.02, y1 + 0.12, z - h + 0.02, x + h - 0.02, y1 + 0.22, z + h - 0.02, COL_US.limestoneDark);
}

/** 쇠 난간 한 줄: (ax, az) → (bx, bz), 높이 y0 ~ y1, 살 간격 step (위 끝 창 모양 장식) */
function ironRail(b: Builder, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, step: number) {
  const len = Math.hypot(bx - ax, bz - az);
  b.beam([ax, y0 + 0.08, az], [bx, y0 + 0.08, bz], 0.05, 0.05, COL_US.iron);
  b.beam([ax, y1 - 0.1, az], [bx, y1 - 0.1, bz], 0.05, 0.05, COL_US.iron);
  const n = Math.max(1, Math.round(len / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = lerp(ax, bx, t);
    const z = lerp(az, bz, t);
    b.box(x - 0.017, y0, z - 0.017, x + 0.017, y1, z + 0.017, COL_US.iron);
    b.box(x - 0.035, y1, z - 0.035, x + 0.035, y1 + 0.07, z + 0.035, COL_US.ironLight);
  }
}

/** 가로등 (주철 기둥 + 둥근 유리 등): 받침은 석등 자리 크기(반폭 0.5) 그대로 */
function streetLamp(b: Builder, glow: Builder, x: number, y: number, z: number, lights: V3[]) {
  b.shade(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.8, 0.62, y);
  b.box(x - 0.5, y, z - 0.5, x + 0.5, y + 0.22, z + 0.5, COL_US.granite);
  b.lathe(x, z, [[0.34, y + 0.22], [0.3, y + 0.5], [0.22, y + 0.62], [0.16, y + 0.95], [0.12, y + 1.05], [0, y + 1.05]], 8, COL_US.iron);
  b.prism(x, y + 1.05, z, 0.085, 0.065, 2.35, 8, COL_US.iron);
  b.prism(x, y + 2.0, z, 0.11, 0.11, 0.08, 8, COL_US.ironLight);
  const top = y + 3.4;
  b.lathe(x, z, [[0.08, top], [0.16, top + 0.08], [0.12, top + 0.16], [0, top + 0.16]], 8, COL_US.iron);
  glow.lathe(x, z, [[0.1, top + 0.16], [0.24, top + 0.32], [0.27, top + 0.5], [0.2, top + 0.68], [0, top + 0.72]], 8, COL_US.lamp);
  b.lathe(x, z, [[0.2, top + 0.7], [0.28, top + 0.76], [0.12, top + 0.86], [0.03, top + 1.0], [0, top + 1.02]], 8, COL_US.iron);
  lights.push([x, top + 0.45, z]);
}

/** 놋쇠 화분 (향로 자리): 받침 + 항아리 + 둥근 나무 */
function brassUrn(b: Builder, x: number, y: number, z: number) {
  b.box(x - 0.42, y, z - 0.42, x + 0.42, y + 0.12, z + 0.42, COL_US.marbleDark);
  b.lathe(x, z, [[0.18, y + 0.12], [0.3, y + 0.2], [0.42, y + 0.45], [0.46, y + 0.7], [0.5, y + 0.76], [0, y + 0.76]], 12, COL_US.brass);
  b.prism(x, y + 0.62, z, 0.47, 0.47, 0.04, 12, COL_US.goldDark);
  const greens = [COL_US.leafDark, COL_US.leaf, COL_US.leafLight];
  b.withJitter(0.06, () => {
    b.lathe(x, z, [[0, y + 0.72], [0.5, y + 0.95], [0.6, y + 1.3], [0.42, y + 1.62], [0, y + 1.75]], 7, (j) => greens[Math.min(2, j)]);
  });
}

/**
 * 노란 택시 (네모난 흔한 모양): 가운데 (x, z), alongZ 면 앞뒤가 z 방향. dir 은 앞쪽 부호.
 * 몸통·유리·바퀴·지붕 표시등(glow)·앞뒤 등(glow)·옆 바둑판 띠
 */
function taxi(b: Builder, glow: Builder, x: number, z: number, alongZ: boolean, dir: 1 | -1, y = YARD_Y) {
  const P = (u: number, yy: number, v: number): V3 => (alongZ ? [x + v, yy, z + u * dir] : [x + u * dir, yy, z + v]);
  const boxUV = (bb: Builder, u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, c: number) => {
    const a = P(u0, y0, v0);
    const q = P(u1, y1, v1);
    bb.box(Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.min(a[2], q[2]), Math.max(a[0], q[0]), Math.max(a[1], q[1]), Math.max(a[2], q[2]), c);
  };
  const [sx0, sz0] = alongZ ? [x - 1.4, z - 2.8] : [x - 2.8, z - 1.4];
  b.shade(sx0 + 0.5, sz0 + 0.5, sx0 + (alongZ ? 2.3 : 5.1), sz0 + (alongZ ? 5.1 : 2.3), 0.6, 0.55, y);
  const L = 2.25;
  const W = 0.9;
  boxUV(b, -L, y + 0.3, -W, L, y + 0.95, W, COL_US.taxi);
  boxUV(b, -L - 0.05, y + 0.28, -W - 0.02, -L + 0.25, y + 0.5, W + 0.02, COL_US.chrome); // 뒤 범퍼
  boxUV(b, L - 0.25, y + 0.28, -W - 0.02, L + 0.05, y + 0.5, W + 0.02, COL_US.chrome); // 앞 범퍼
  // 유리 칸 (사다리꼴 대신 상자 두 개)
  boxUV(b, -1.15, y + 0.95, -W + 0.08, 1.0, y + 1.42, W - 0.08, COL_US.glass);
  boxUV(b, -1.05, y + 1.42, -W + 0.12, 0.9, y + 1.5, W - 0.12, COL_US.taxi);
  boxUV(b, -0.08, y + 0.95, -W + 0.06, 0.08, y + 1.42, W - 0.06, COL_US.taxiDark); // 가운데 기둥
  // 지붕 표시등
  glow.box(...boxPts(P, -0.3, y + 1.5, -0.35, 0.3, y + 1.72, 0.35), COL_US.lamp);
  // 옆 바둑판 띠
  for (const side of [-1, 1]) {
    for (let k = 0; k < 18; k++) {
      const u0 = -1.8 + k * 0.2;
      for (let r = 0; r < 2; r++) {
        const c = (k + r) % 2 ? COL_US.iron : COL_US.white;
        const v = side * (W + 0.004);
        const a = P(u0, y + 0.62 + r * 0.07, v);
        const c2 = P(u0 + 0.2, y + 0.69 + r * 0.07, v);
        if (alongZ) b.rectX(Math.min(a[2], c2[2]), a[1], Math.max(a[2], c2[2]), c2[1], a[0], c);
        else b.rectZ(Math.min(a[0], c2[0]), a[1], Math.max(a[0], c2[0]), c2[1], a[2], c);
      }
    }
  }
  // 바퀴
  for (const u of [-1.4, 1.4]) {
    for (const side of [-1, 1]) {
      const c = P(u, y + 0.32, side * (W - 0.05));
      const n: V3 = alongZ ? [side, 0, 0] : [0, 0, side];
      const c2 = P(u, y + 0.32, side * (W - 0.25));
      wheel(b, c, c2, n, 0.32);
    }
  }
  // 앞등·뒷등
  for (const side of [-1, 1]) {
    glow.box(...boxPts(P, L + 0.04, y + 0.6, side * 0.75 - 0.14, L + 0.07, y + 0.75, side * 0.75 + 0.14), COL_US.lamp);
    b.box(...boxPts(P, -L - 0.07, y + 0.6, side * 0.75 - 0.14, -L - 0.04, y + 0.75, side * 0.75 + 0.14), COL_US.red);
  }
}

/** 바퀴: 바깥 c(법선 n 쪽) → 안쪽 c2 로 8각 원통 + 바깥 면 휠 */
function wheel(b: Builder, c: V3, c2: V3, n: V3, r: number) {
  const ax = Math.abs(n[0]) > 0.5; // 축이 x 방향
  const pt = (o: V3, k: number): V3 => {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const p = Math.cos(a) * r;
    const q = Math.sin(a) * r;
    return ax ? [o[0], o[1] + q, o[2] + p] : [o[0] + p, o[1] + q, o[2]];
  };
  for (let k = 0; k < 8; k++) b.quad(pt(c, k), pt(c, k + 1), pt(c2, k + 1), pt(c2, k), COL_US.tire);
  b.disc(c, n, r, 8, COL_US.tire, COL_US.chrome, Math.PI / 8);
}

/** P(u, y, v) 두 점으로 정한 축 맞춘 상자의 최소·최대 (box 인자 순서) */
function boxPts(P: (u: number, y: number, v: number) => V3, u0: number, y0: number, v0: number, u1: number, y1: number, v1: number): [number, number, number, number, number, number] {
  const a = P(u0, y0, v0);
  const q = P(u1, y1, v1);
  return [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.min(a[2], q[2]), Math.max(a[0], q[0]), Math.max(a[1], q[1]), Math.max(a[2], q[2])];
}

// ───────── 건물·제단·화면 ─────────

/** 제단 = 흰 대리석 단: 판 줄눈 + 금빛 게이지 틀 (KR 과 같은 크기) + 양 끝 계단 */
function buildAltarUs(b: Builder, L: HallLayout) {
  const { altarHalfW: hw, altarTop: top, altarBackZ: bz, altarFrontZ: fz } = L;
  const slab = 0.08;
  b.box(-hw, 0, bz, hw, top - slab, fz, COL_US.marbleDark);
  // 앞면 대리석 판 (세로 줄눈, 판마다 톤)
  let x = -hw + 0.02;
  for (let i = 0; x < hw - 0.02; i++) {
    const w = 1.6 + rnd(i * 7 + 3) * 0.6;
    const xb = Math.min(hw - 0.02, x + w);
    const c = [COL_US.marble, COL_US.marbleShade, 0xe6e1d8][Math.floor(rnd(i * 13 + 1) * 3)];
    b.rectZ(x, 0.03, xb - 0.03, top - slab - 0.02, fz + 0.004, c);
    x = xb;
  }
  b.box(-hw - 0.15, top - slab, bz - 0.05, hw + 0.15, top, fz + 0.1, COL_US.marble);
  // 윗면: 큰 대리석 판 (돌마다 톤)
  const rows = 4;
  const depth = (fz + 0.1 - (bz - 0.05)) / rows;
  for (let r = 0; r < rows; r++) {
    let xx = -hw - 0.15 + (r % 2 ? -0.6 : 0);
    for (let i = 0; xx < hw + 0.15; i++) {
      const w = 1.2 + rnd(r * 17 + i * 5) * 0.5;
      const xa = Math.max(-hw - 0.15, xx) + 0.02;
      const xb = Math.min(hw + 0.15, xx + w) - 0.02;
      if (xb > xa) {
        const c = [COL_US.marble, 0xf2eee7, COL_US.marbleShade][Math.floor(rnd(r * 29 + i * 3) * 3)];
        b.rectY(xa, bz - 0.05 + r * depth + 0.02, xb, bz - 0.05 + (r + 1) * depth - 0.02, top + 0.003, c);
      }
      xx += w;
    }
  }
  // 게이지 금 틀 (바닥 그늘 없이 늘 밝게)
  b.foot = false;
  const gw = L.gauge.w / 2;
  const gy0 = L.gauge.y - L.gauge.h / 2;
  const gy1 = L.gauge.y + L.gauge.h / 2;
  const t = 0.07;
  const z = fz + 0.005;
  const z1 = fz + 0.05;
  b.box(-gw - t, gy1, z, gw + t, gy1 + t, z1, COL_US.gold);
  b.box(-gw - t, gy0 - t, z, gw + t, gy0, z1, COL_US.gold);
  b.box(-gw - t, gy0, z, -gw, gy1, z1, COL_US.gold);
  b.box(gw, gy0, z, gw + t, gy1, z1, COL_US.gold);
  for (const sx of [-1, 1]) for (const sy of [gy0 - t / 2, gy1 + t / 2]) b.box(sx * (gw + t / 2) - 0.09, sy - 0.09, z1, sx * (gw + t / 2) + 0.09, sy + 0.09, z1 + 0.02, COL_US.goldDark);
  b.foot = true;
  // 양 끝 대리석 계단
  for (const s of [-1, 1]) {
    const xa = s * (gw + 0.2);
    const xb = s * (hw - 0.05);
    const x0 = Math.min(xa, xb);
    const x1 = Math.max(xa, xb);
    b.box(x0, 0, fz, x1, top * 0.34, fz + 0.6, COL_US.marble);
    b.box(x0, 0, fz, x1, top * 0.67, fz + 0.3, COL_US.marbleShade);
    const xs = s > 0 ? x1 : x0;
    b.box(xs - 0.1, 0, fz, xs + 0.1, top * 0.8, fz + 0.65, COL_US.marbleDark);
  }
}

/** 차트 화면 둘레: 짙은 청동 틀 + 안쪽 금선 + 모서리 네모 장식 (KR 틀과 같은 폭) */
function buildScreenFramesUs(b: Builder, L: HallLayout) {
  const P = SCREEN_FRAME_W;
  const zBack = L.wallFrontZ;
  const zFront = L.screenZ + 0.07;
  const zFace = zFront + 0.003;
  for (const s of L.screens) {
    const x0 = s.x - s.w / 2;
    const x1 = s.x + s.w / 2;
    const y0 = s.y - s.h / 2;
    const y1 = s.y + s.h / 2;
    b.rectZ(x0, y0, x1, y1, L.screenZ - 0.02, COL_US.screenBack);
    b.box(x0 - P, y1, zBack, x1 + P, y1 + P, zFront, COL_US.bronzeDark);
    b.box(x0 - P, y0 - P, zBack, x1 + P, y0, zFront, COL_US.bronzeDark);
    b.box(x0 - P, y0, zBack, x0, y1, zFront, COL_US.bronzeDark);
    b.box(x1, y0, zBack, x1 + P, y1, zFront, COL_US.bronzeDark);
    // 가운데 띠 (밝은 청동) + 금선
    const m = 0.14;
    b.rectZ(x0 - P + m, y1 + m, x1 + P - m, y1 + P - m, zFace, COL_US.bronze);
    b.rectZ(x0 - P + m, y0 - P + m, x1 + P - m, y0 - m, zFace, COL_US.bronze);
    b.rectZ(x0 - P + m, y0 - m, x0 - m, y1 + m, zFace, COL_US.bronze);
    b.rectZ(x1 + m, y0 - m, x1 + P - m, y1 + m, zFace, COL_US.bronze);
    const g = 0.045;
    b.rectZ(x0 - g, y1, x1 + g, y1 + g, zFace, COL_US.gold);
    b.rectZ(x0 - g, y0 - g, x1 + g, y0, zFace, COL_US.gold);
    b.rectZ(x0 - g, y0, x0, y1, zFace, COL_US.gold);
    b.rectZ(x1, y0, x1 + g, y1, zFace, COL_US.gold);
    for (const cx of [x0 - P / 2, x1 + P / 2]) {
      for (const cy of [y0 - P / 2, y1 + P / 2]) {
        b.box(cx - P * 0.42, cy - P * 0.42, zFront, cx + P * 0.42, cy + P * 0.42, zFront + 0.04, COL_US.goldDark);
        b.box(cx - P * 0.22, cy - P * 0.22, zFront + 0.04, cx + P * 0.22, cy + P * 0.22, zFront + 0.07, COL_US.gold);
      }
    }
  }
}

/** 거래소 정면: 기단·벽·짝 기둥·처마돌림(LED 띠 자리)·삼각 박공·지붕. 현판 자리를 돌려준다 */
function buildExchange(b: Builder, L: HallLayout): TempleDecor['plaque'] {
  const zf = L.wallFrontZ;
  const zb = zf - HALL_DEPTH;
  const zc = (zf + zb) / 2;
  const e = entablature(L);
  const roofBase = e.corniceTop;
  // 처마돌림 밑 그늘
  b.occlude(-HALL_HALF_W - 1, e.a0 - 0.3, zf - 0.3, HALL_HALF_W + 1, roofBase, zf + 1.6, 1.0, 0.82);

  // 기단 (대리석) + 기둥 앞 넓은 계단 (제단 바깥 양쪽)
  b.box(-HALL_HALF_W - 0.6, GROUND_Y, zb - 0.6, HALL_HALF_W + 0.6, L.altarTop, zf + 0.4, COL_US.marbleShade);
  for (const s of [-1, 1]) {
    const xa = s * (L.altarHalfW + 0.25);
    const xb = s * (HALL_HALF_W + 0.6);
    const x0 = Math.min(xa, xb);
    const x1 = Math.max(xa, xb);
    for (let k = 0; k < 3; k++) {
      const h = L.altarTop * (1 - k / 3);
      b.box(x0, GROUND_Y, zf + 0.4, x1, h, zf + 0.4 + 0.38 * (k + 1), k % 2 ? COL_US.marble : COL_US.marbleShade);
    }
  }
  // 벽 몸 (옆·뒤 석회암) + 앞면 (화면 뒤로 거의 가려짐)
  b.box(-HALL_HALF_W, L.altarTop, zb, HALL_HALF_W, roofBase, zf - 0.02, COL_US.limestone);
  b.rectZ(-HALL_HALF_W, L.altarTop, HALL_HALF_W, roofBase, zf, COL_US.limestoneDark);
  // 앞면 가장자리 돌 줄눈 (기둥 뒤)
  for (let y = L.altarTop + 0.9; y < e.a0; y += 0.9) {
    for (const s of [-1, 1]) {
      const xa = s * 15.5;
      const xb = s * HALL_HALF_W;
      b.rectZ(Math.min(xa, xb), y - 0.02, Math.max(xa, xb), y + 0.02, zf + 0.003, COL_US.marbleDark);
    }
  }
  // 옆면 키 큰 창 (불빛)
  // 짝 기둥
  for (const s of [-1, 1]) for (const cx of COL_XS) column(b, s * cx, zf + 0.2, L.altarTop, e.a0, COL_R);

  // 아키트레이브 (세 단 띠)
  const AW = 17.8;
  b.box(-AW, e.a0, zf, AW, e.a1, zf + 0.5, COL_US.marble);
  b.rectZ(-AW, e.a0 + ARCHI_H * 0.33, AW, e.a0 + ARCHI_H * 0.36, zf + 0.503, COL_US.marbleDark);
  b.rectZ(-AW, e.a0 + ARCHI_H * 0.68, AW, e.a0 + ARCHI_H * 0.71, zf + 0.503, COL_US.marbleDark);
  // 프리즈 (LED 띠가 붙는 면) + LED 틀
  b.box(-AW, e.a1, zf, AW, e.f1, zf + 0.44, COL_US.limestone);
  const led = usLedPlacement(L);
  b.foot = false;
  b.box(-led.w / 2 - 0.12, led.y - led.h / 2 - 0.1, zf + 0.44, led.w / 2 + 0.12, led.y + led.h / 2 + 0.1, zf + 0.47, COL_US.iron);
  b.foot = true;
  // 처마 (받침띠 + 이빨 장식 + 돌출 판)
  const cb = e.f1;
  b.box(-AW - 0.1, cb, zf, AW + 0.1, cb + 0.15, zf + 0.72, COL_US.marbleShade);
  for (let x = -AW + 0.1; x < AW - 0.1; x += 0.32) b.box(x, cb + 0.15, zf + 0.6, x + 0.16, cb + 0.33, zf + 0.84, COL_US.marble);
  b.box(-AW - 0.3, cb + 0.33, zf, AW + 0.3, roofBase, zf + 1.3, COL_US.marble);

  // 삼각 박공 (팀파눔은 안쪽으로 들어감) + 비스듬한 처마
  const apex = roofBase + PEDIMENT_RISE;
  const PW = PEDIMENT_HALF_W;
  b.tri([-PW + 0.9, roofBase, zf + 0.5], [PW - 0.9, roofBase, zf + 0.5], [0, apex - 0.55, zf + 0.5], COL_US.limestoneDark);
  for (const s of [-1, 1]) {
    b.beam([s * (PW + 0.1), roofBase - 0.05, zf + 0.75], [0, apex + 0.05, zf + 0.75], 1.3, 0.5, COL_US.marble);
    b.beam([s * (PW - 0.3), roofBase + 0.25, zf + 0.62], [0, apex - 0.3, zf + 0.62], 0.9, 0.18, COL_US.marbleShade);
    // 박공 끝 장식 (아크로테리온 자리: 네모 받침 + 둥근 꽃)
    b.box(s * PW - 0.35, roofBase, zf + 0.2, s * PW + 0.35, roofBase + 0.7, zf + 1.0, COL_US.marble);
  }
  b.box(-0.4, apex - 0.1, zf + 0.25, 0.4, apex + 0.75, zf + 1.05, COL_US.marble);
  // 팀파눔 가운데 둥근 메달 + 별
  const my = roofBase + PEDIMENT_RISE * 0.38;
  b.disc([0, my, zf + 0.52], [0, 0, 1], 1.05, 20, COL_US.bronze, COL_US.bronzeLight);
  const star = (cx: number, cy: number, R: number, z: number, c: number) => {
    const p = (k: number, r: number): V3 => [cx + Math.sin((k * Math.PI) / 5) * r, cy + Math.cos((k * Math.PI) / 5) * r, z];
    for (let k = 0; k < 10; k += 2) {
      b.tri(p(k, R), p(k + 1, R * 0.4), [cx, cy, z], c);
      b.tri(p(k - 1, R * 0.4), p(k, R), [cx, cy, z], c);
    }
  };
  star(0, my, 0.72, zf + 0.535, COL_US.gold);
  // 메달 양옆 월계수 띠 (잎 모양 작은 삼각)
  for (const s of [-1, 1]) {
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      const x = s * (1.3 + t * 5.2);
      const y = my - 0.25 + t * 0.15 - Math.pow(t, 2) * 0.6;
      b.tri([x, y, zf + 0.52], [x + s * 0.45, y + 0.12, zf + 0.52], [x + s * 0.2, y + 0.3, zf + 0.52], COL_US.bronze);
    }
  }
  // 지붕 (납 판, 뒤로)
  const back = zb - 0.6;
  for (const s of [-1, 1]) {
    const n = 22;
    for (let i = 0; i < n; i++) {
      const za = lerp(zf + 0.6, back, i / n);
      const zz = lerp(zf + 0.6, back, (i + 1) / n);
      b.quad([s * PW, roofBase, za], [0, apex, za], [0, apex, zz], [s * PW, roofBase, zz], i % 2 ? COL_US.roof : COL_US.roofDark);
    }
  }
  b.tri([-PW, roofBase, back], [PW, roofBase, back], [0, apex, back], COL_US.limestone);
  b.box(-0.25, apex - 0.05, back, 0.25, apex + 0.2, zf + 0.6, COL_US.roofDark);
  void zc;

  // 시세판(091) 자리: 청동 틀 + 짙은 판 (시세판이 위를 덮음)
  const d = doorSpan(L);
  if (d) {
    const f = 0.16;
    b.rectZ(d.x0, d.y0, d.x1, d.y1, zf + 0.02, COL_US.screenBack);
    b.box(d.x0 - f, d.y1, zf, d.x1 + f, d.y1 + f, zf + 0.2, COL_US.bronzeDark);
    b.box(d.x0 - f, d.y0 - f, zf, d.x1 + f, d.y0, zf + 0.2, COL_US.bronzeDark);
    b.box(d.x0 - f, d.y0, zf, d.x0, d.y1, zf + 0.2, COL_US.bronzeDark);
    b.box(d.x1, d.y0, zf, d.x1 + f, d.y1, zf + 0.2, COL_US.bronzeDark);
  }
  return { x: 0, y: L.plaque.y, z: zf + 0.72, tilt: 0.14 };
}

/** 양옆 열주 회랑 (KR 회랑 자리): 흰 기둥·처마돌림·평지붕 난간·낮은 지붕, 바깥 벽 아치 창 (불빛) */
function buildColonnades(b: Builder, glow: Builder) {
  for (const s of [-1, 1]) {
    const xi = s * COR_X;
    const xo = s * COR_OUT_X;
    const X = (a: number, c: number): [number, number] => [Math.min(a, c), Math.max(a, c)];
    const [ox0, ox1] = X(s * 14.2, s * 20.6);
    b.occlude(ox0, 3.8, COR_Z0 - 0.7, ox1, 7, COR_Z1 + 0.7, 1.4, 0.82);
    const [fx0, fx1] = X(s * FLOOR_X, s * (COR_OUT_X + 0.5));
    b.withJitter(0.04, () => b.box(fx0, GROUND_Y, COR_Z0 - 0.4, fx1, 0.35, COR_Z1 + 0.4, COL_US.marbleShade));
    for (let k = 1; k < 12; k++) {
      const z = lerp(COR_Z0 - 0.4, COR_Z1 + 0.4, k / 12);
      b.rectX(z - 0.015, -0.02, z + 0.015, 0.33, s * FLOOR_X - s * 0.004, COL_US.marbleDark);
    }
    // 기둥 (안쪽 줄)
    for (const z of COR_PILLARS) column(b, xi, z, 0.35, COR_BEAM_Y, 0.32, 12);
    // 바깥 벽 + 아치 창
    const [wx0, wx1] = X(xo - s * 0.12, xo + s * 0.12);
    b.box(wx0, 0.35, COR_Z0, wx1, COR_BEAM_Y, COR_Z1, COL_US.limestone);
    const face = xo - s * 0.125;
    for (let i = 0; i < COR_PILLARS.length - 1; i++) {
      const zc = (COR_PILLARS[i] + COR_PILLARS[i + 1]) / 2;
      const hw = 0.85;
      const y0 = 1.1;
      const y1 = 3.7;
      b.rectX(zc - hw - 0.14, y0 - 0.14, zc + hw + 0.14, y1, face - s * 0.003, COL_US.marbleDark);
      glow.rectX(zc - hw, y0, zc + hw, y1, face - s * 0.006, COL_US.window);
      glow.disc([face - s * 0.006, y1, zc], [-s, 0, 0], hw, 10, COL_US.window, COL_US.windowWarm, 0);
      b.rectX(zc - 0.03, y0, zc + 0.03, y1 + hw, face - s * 0.01, COL_US.iron);
      b.rectX(zc - hw, (y0 + y1) / 2 - 0.03, zc + hw, (y0 + y1) / 2 + 0.03, face - s * 0.01, COL_US.iron);
    }
    // 처마돌림 (안쪽 보 + 천장 + 돌출 처마: 줄 전구 고리가 걸리는 x 14.3 m)
    const [bx0, bx1] = X(xi - s * 0.4, xo + s * 0.15);
    b.box(bx0, COR_BEAM_Y, COR_Z0 - 0.3, bx1, COR_BEAM_Y + 0.6, COR_Z1 + 0.3, COL_US.marble);
    b.rectX(COR_Z0 - 0.3, COR_BEAM_Y + 0.25, COR_Z1 + 0.3, COR_BEAM_Y + 0.29, xi - s * 0.403, COL_US.marbleDark);
    const [cx0, cx1] = X(s * 14.25, xo + s * 0.4);
    b.box(cx0, COR_BEAM_Y + 0.6, COR_Z0 - 0.5, cx1, COR_EAVE_Y + 0.15, COR_Z1 + 0.5, COL_US.marbleShade);
    // 지붕 위 난간 (안쪽 끝)
    const rx = s * 14.55;
    const yT = COR_EAVE_Y + 0.15;
    b.box(rx - 0.15, yT, COR_Z0 - 0.45, rx + 0.15, yT + 0.12, COR_Z1 + 0.45, COL_US.marble);
    for (let z = COR_Z0 - 0.3; z < COR_Z1 + 0.35; z += 0.42) b.box(rx - 0.07, yT + 0.12, z - 0.07, rx + 0.07, yT + 0.7, z + 0.07, COL_US.column);
    b.box(rx - 0.17, yT + 0.7, COR_Z0 - 0.45, rx + 0.17, yT + 0.84, COR_Z1 + 0.45, COL_US.marble);
    // 낮은 지붕 (난간 뒤로 솟는 납 판) + 앞뒤 박공
    const ridgeX = s * 17.4;
    const za = COR_Z0 - 0.5;
    const zb = COR_Z1 + 0.5;
    const eIn = s * 14.8;
    const eOut = s * 20.5;
    const yE = yT + 0.05;
    const yR = COR_RIDGE_Y - 0.4;
    for (const ex of [eIn, eOut]) b.quad([ex, yE, za], [ridgeX, yR, za], [ridgeX, yR, zb], [ex, yE, zb], ex === eIn ? COL_US.roof : COL_US.roofDark);
    for (const z of [za, zb]) b.tri([eIn, yE, z], [eOut, yE, z], [ridgeX, yR, z], COL_US.limestone);
  }
}

/** 줄 전구 (KR 연등 줄과 같은 자리): 쇠 줄 + 매다는 점 */
function buildBulbLines(b: Builder): LanternSpot[] {
  const spots: LanternSpot[] = [];
  const z0 = COR_PILLARS[0];
  const z1 = COR_PILLARS[COR_PILLARS.length - 1];
  for (const s of [-1, 1]) {
    const x = s * LINE_X;
    const N = 48;
    for (let i = 0; i < N; i++) {
      const za = lerp(z0, z1, i / N);
      const zb = lerp(z0, z1, (i + 1) / N);
      b.beam([x, lineY(za), za], [x, lineY(zb), zb], 0.025, 0.025, COL_US.iron);
    }
    for (const z of COR_PILLARS) b.beam([x, LINE_Y, z], [s * 14.35, COR_EAVE_Y + 0.05, z], 0.025, 0.025, COL_US.iron);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const z = lerp(z0 + 0.4, z1 - 0.4, i / (n - 1));
      spots.push({ x, y: lineY(z), z, phase: rnd(i * 13 + (s > 0 ? 7 : 0)) * Math.PI * 2, color: BULB_COLORS[(i * 5 + (s > 0 ? 2 : 0)) % BULB_COLORS.length] });
    }
  }
  return spots;
}

/** 청동 황소 (석탑 자리): 화강암 받침 두 단 + 네모 덩어리로 만든 서 있는 황소 (머리를 숙인 흔한 모양) */
function buildBull(b: Builder, x: number, z: number, base: number) {
  b.shade(x - base, z - base, x + base, z + base, 1.1, 0.6);
  b.withJitter(0.04, () => {
    b.box(x - base, GROUND_Y, z - base, x + base, 0.25, z + base, COL_US.graniteDark);
    b.box(x - 1.45, 0.25, z - 1.45, x + 1.45, 1.05, z + 1.45, COL_US.granite);
    b.box(x - 1.55, 1.05, z - 1.55, x + 1.55, 1.18, z + 1.55, COL_US.graniteLight);
  });
  // 받침 앞 청동 판
  b.rectZ(x - 0.6, 0.45, x + 0.6, 0.85, z + 1.454, COL_US.bronzeLight);
  b.rectX(z - 0.6, 0.45, z + 0.6, 0.85, x + 1.454, COL_US.bronzeLight);
  // 황소: 앞쪽이 길 쪽(+x)과 대웅전 쪽(−z) 사이를 봄
  const Y = 1.18;
  const yaw = -0.55;
  const ca = Math.cos(yaw);
  const sa = Math.sin(yaw);
  const T = (f: number, up: number, side: number): V3 => [x + f * ca - side * sa, Y + up, z + f * sa + side * ca];
  const prev = b.jitter;
  b.jitter = 0.07;
  b.beam(T(-1.05, 0.95, 0), T(0.55, 1.05, 0), 0.95, 0.85, COL_US.bronze); // 몸
  b.beam(T(0.1, 1.15, 0), T(0.8, 1.3, 0), 1.02, 1.05, COL_US.bronze); // 어깨 혹
  b.beam(T(0.75, 1.25, 0), T(1.3, 0.92, 0), 0.6, 0.62, COL_US.bronzeDark); // 목·머리
  b.beam(T(1.28, 0.95, 0), T(1.55, 0.72, 0), 0.46, 0.42, COL_US.bronze); // 주둥이
  for (const s of [-1, 1]) {
    // 뿔: 옆으로 나갔다 앞·위로 휨
    b.beam(T(1.18, 1.18, s * 0.2), T(1.25, 1.3, s * 0.52), 0.12, 0.12, COL_US.bronzeLight);
    b.beam(T(1.25, 1.3, s * 0.52), T(1.48, 1.5, s * 0.6), 0.09, 0.09, COL_US.bronzeLight);
    b.beam(T(1.18, 1.12, s * 0.3), T(1.12, 1.05, s * 0.42), 0.14, 0.05, COL_US.bronzeDark); // 귀
    // 다리 (앞·뒤) + 발굽
    for (const f of [0.55, -0.8]) {
      b.beam(T(f, 0.75, s * 0.28), T(f + 0.06, 0.12, s * 0.3), 0.24, 0.26, COL_US.bronze);
      b.beam(T(f + 0.06, 0.14, s * 0.3), T(f + 0.08, 0.0, s * 0.3), 0.27, 0.27, COL_US.bronzeDark);
    }
  }
  // 꼬리 (아래로 늘어짐)
  b.beam(T(-1.05, 1.2, 0), T(-1.3, 0.95, 0), 0.1, 0.1, COL_US.bronze);
  b.beam(T(-1.3, 0.95, 0), T(-1.32, 0.45, 0), 0.08, 0.08, COL_US.bronze);
  b.beam(T(-1.32, 0.45, 0), T(-1.3, 0.32, 0), 0.14, 0.12, COL_US.bronzeDark);
  b.jitter = prev;
}

/** 앞뜰 바닥 (KR 마루 자리): 화강암 판 + 가운데 붉은 융단 + 금 테. 대웅전 옆 회랑 앞까지 넓힘 */
function buildPlaza(b: Builder, L: HallLayout) {
  const z0 = L.wallFrontZ;
  b.box(-FLOOR_X, GROUND_Y, z0, FLOOR_X, -0.004, FLOOR_Z1, COL_US.joint);
  for (const s of [-1, 1]) {
    const xa = s * FLOOR_X;
    const xb = s * (COR_OUT_X + 0.5);
    b.box(Math.min(xa, xb), GROUND_Y, z0 + 0.4, Math.max(xa, xb), -0.004, COR_Z0 - 0.4, COL_US.joint);
  }
  const T = 1.05;
  const tiles = (xa: number, xb: number, za: number, zb: number, seed: number) => {
    const nx = Math.ceil((xb - xa) / T);
    const nz = Math.ceil((zb - za) / T);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x0 = xa + i * T + 0.02;
        const x1 = Math.min(xb, xa + (i + 1) * T) - 0.02;
        const tz0 = za + j * T + 0.02;
        const tz1 = Math.min(zb, za + (j + 1) * T) - 0.02;
        const base = (i + j) % 2 ? COL_US.graniteLight : 0xb5b4af;
        const v = (q: number) => tone(base, 0.95 + rnd(seed + i * 13 + j * 7 + q * 0.37) * 0.1);
        b.quadV([x0, 0, tz0], [x1, 0, tz0], [x1, 0, tz1], [x0, 0, tz1], v(1), v(2), v(3), v(4));
      }
    }
  };
  b.withJitter(0.02, () => {
    tiles(-FLOOR_X, FLOOR_X, z0, FLOOR_Z1, 1);
    for (const s of [-1, 1]) {
      const xa = s * FLOOR_X;
      const xb = s * (COR_OUT_X + 0.5);
      tiles(Math.min(xa, xb), Math.max(xa, xb), z0 + 0.4, COR_Z0 - 0.4, 5 + s);
    }
  });
  b.rectZ(-FLOOR_X, GROUND_Y, FLOOR_X, 0, FLOOR_Z1, COL_US.joint);
  // 붉은 융단
  const rz0 = L.altarFrontZ + 0.6;
  const rz1 = 16;
  b.rectY(-1.4, rz0, 1.4, rz1, 0.008, COL_US.carpet);
  for (const s of [-1, 1]) b.rectY(Math.min(s * 1.26, s * 1.36), rz0, Math.max(s * 1.26, s * 1.36), rz1, 0.011, COL_US.gold);
}

/**
 * 미국관 앞뜰 (TODO 101 B, 방 기준 좌표): 문턱 화강암 + 벽돌 인도 + 가운데 화강암 길 + 양옆 낮은 벽돌 담,
 * 황소 동상과 택시 한 대 (세계 자리 US_BULL·US_TAXI 를 방 기준으로 되돌려 놓음)
 */
function buildForecourtUs(b: Builder, glow: Builder) {
  const ox = ROOM_ORIGIN.us.x;
  const oz = ROOM_ORIGIN.us.z;
  b.withJitter(0.04, () => b.box(-FLOOR_X, GROUND_Y, FLOOR_Z1, FLOOR_X, 0.004, FLOOR_Z1 + 0.45, COL_US.graniteLight));
  const H = 0.95;
  const T = YARD_WALL_T / 2;
  for (const s of [-1, 1]) {
    const c = s * FORECOURT.wallX;
    b.box(c - T, GROUND_Y, FORECOURT.z0, c + T, H, FORECOURT.z1, COL_US.mortar);
    for (const side of [-1, 1]) {
      const P = (u: number, y: number, l: number): V3 => [c + side * (T + l), y, u];
      brickFace(b, P, FORECOURT.z0, FORECOURT.z1, GROUND_Y, H, 0.17, 0.5, (s > 0 ? 61 : 67) + side);
    }
    b.box(c - T - 0.06, H, FORECOURT.z0, c + T + 0.06, H + 0.1, FORECOURT.z1, COL_US.limestone);
    ironRail(b, c, FORECOURT.z0, c, FORECOURT.z1, H + 0.1, 1.8, 0.26);
    for (let i = 0; i <= 2; i++) brickPier(b, c, lerp(FORECOURT.z0 + 0.35, FORECOURT.z1 - 0.35, i / 2), 0.35, GROUND_Y, 1.75, (s > 0 ? 71 : 77) + i);
  }
  const xw = FORECOURT.wallX - T;
  const z0 = FLOOR_Z1 + 0.45;
  const z1 = FORECOURT.z1;
  const RD = 0.42;
  const BW = 0.9;
  const shades = [COL_US.brick, COL_US.brickDark, COL_US.brickLight, COL_US.brick];
  const rows = Math.floor((z1 - z0) / RD);
  for (const [xa, xb] of [
    [-xw, -PATH_HALF_W - 0.12],
    [PATH_HALF_W + 0.12, xw],
  ] as const) {
    b.rectY(xa, z0, xb, z1, YARD_Y, COL_US.mortar);
    b.withJitter(0.05, () => {
      for (let r = 0; r < rows; r++) {
        const za = z0 + r * RD + 0.025;
        const zb = z0 + (r + 1) * RD - 0.025;
        let x = xa - (r % 2 ? BW / 2 : 0);
        for (let i = 0; x < xb; i++) {
          const a = Math.max(xa, x) + 0.025;
          const c = Math.min(xb, x + BW) - 0.025;
          if (c > a) b.rectY(a, za, c, zb, YARD_Y + 0.003, shades[Math.floor(rnd(r * 43 + i * 7 + xa) * shades.length)]);
          x += BW;
        }
      }
    });
  }
  const hw = PATH_HALF_W;
  b.box(-hw - 0.12, GROUND_Y, z0, hw + 0.12, -0.012, z1, COL_US.joint);
  let zz = z0;
  for (let r = 0; zz < z1 - 0.05; r++) {
    const d = Math.min(z1 - zz, 1.0);
    for (let i = 0; i < 2; i++) {
      const c = [COL_US.granite, COL_US.graniteLight, 0xb6b5b0][Math.floor(rnd(r * 7 + i * 3 + 50) * 3)];
      b.rectY(-hw + i * hw + 0.03, zz + 0.03, -hw + (i + 1) * hw - 0.03, zz + d - 0.03, 0, c);
    }
    zz += d;
  }
  buildBull(b, US_BULL.x - ox, US_BULL.z - oz, US_BULL.hx);
  taxi(b, glow, US_TAXI.x - ox, US_TAXI.z - oz, true, 1);
}

/** 미국관 정적인 것 전부 (방 기준 좌표): lit(빛 받음) + glow(스스로 빛남). KR buildTemple 과 같은 모양을 돌려준다 */
/** 여신상 색 (TODO 103): 청동 녹 (밝은·짙은), 횃불 금빛, 불꽃 */
export const LIBERTY_COL = { patina: 0x6fae98, patinaDark: 0x4d8a77, patinaLight: 0x93c7b2, gold: 0xd8aa3c, flame: 0xffb347, flameCore: 0xfff0b0 } as const;

/**
 * 자유의 여신상 (TODO 103, 미국관 안쪽 정원, 세계 좌표): 돌 받침 + 옷자락 몸 + 머리·뾰족 왕관 + 높이 든 횃불(오른손, −x 쪽) + 서판(왼팔).
 * 남쪽(+z, 길 쪽)을 봄. 단순한 모양(로우폴리)이라 삼각형 4천 개 안. 불꽃은 glow (밤에 빛남, 빛은 없음), 횃불 자리를 lights 에
 */
export function buildLiberty(b: Builder, glow: Builder, lights: V3[]) {
  const { x, z, base } = LIBERTY;
  const C = LIBERTY_COL;
  const P = LIBERTY_PEDESTAL_H;
  // 받침: 계단 돌 → 몸 → 처마돌 → 윗돌
  b.shade(x - base - 0.3, z - base - 0.3, x + base + 0.3, z + base + 0.3, 1.0, 0.65, YARD_Y);
  b.box(x - base, GROUND_Y, z - base, x + base, 0.45, z + base, COL_US.graniteDark);
  b.box(x - base + 0.25, 0.45, z - base + 0.25, x + base - 0.25, P - 0.55, z + base - 0.25, COL_US.granite);
  b.box(x - base + 0.12, P - 0.55, z - base + 0.12, x + base - 0.12, P - 0.3, z + base - 0.12, COL_US.graniteLight);
  b.box(x - base + 0.35, P - 0.3, z - base + 0.35, x + base - 0.35, P, z + base - 0.35, COL_US.granite);
  // 받침 앞면 오목한 판 (남쪽)
  b.rectZ(x - 0.5, 0.9, x + 0.5, P - 0.9, z + base - 0.25 + 0.004, COL_US.graniteDark);
  const y0 = P;
  // 옷자락 몸 (아래 넓고 어깨에서 좁아짐), 접힌 주름은 띠마다 다른 녹색
  const bands = [C.patina, C.patinaDark, C.patina, C.patinaLight, C.patina, C.patinaDark, C.patina];
  b.lathe(
    x,
    z,
    [
      [0.95, y0],
      [0.92, y0 + 0.35],
      [0.82, y0 + 1.4],
      [0.7, y0 + 2.6],
      [0.6, y0 + 3.4],
      [0.5, y0 + 3.85],
      [0.22, y0 + 4.05],
      [0, y0 + 4.1],
    ],
    12,
    (j) => bands[j % bands.length],
  );
  // 비스듬히 두른 겉옷 자락 (왼 어깨 → 오른 허리)
  b.beam([x + 0.45, y0 + 3.7, z + 0.15], [x - 0.55, y0 + 1.9, z + 0.45], 0.5, 0.12, C.patinaLight);
  // 목·머리
  const yh = y0 + 4.05;
  b.lathe(x, z + 0.05, [[0.17, yh], [0.19, yh + 0.25], [0.3, yh + 0.45], [0.32, yh + 0.75], [0.24, yh + 0.98], [0, yh + 1.05]], 8, C.patina);
  // 왕관 띠 + 뾰족 살 7개 (앞쪽 반원, 위로 비스듬히)
  b.prism(x, yh + 0.72, z + 0.05, 0.35, 0.35, 0.14, 8, C.patinaDark);
  for (let k = 0; k < 7; k++) {
    const a = Math.PI / 2 + ((k - 3) / 3) * 1.25; // +z 쪽을 가운데로
    const c: V3 = [x + Math.cos(a) * 0.3, yh + 0.82, z + 0.05 + Math.sin(a) * 0.3];
    const tip: V3 = [x + Math.cos(a) * 0.95, yh + 1.25, z + 0.05 + Math.sin(a) * 0.95];
    b.beam(c, tip, 0.07, 0.05, C.patinaLight);
  }
  // 든 오른팔 (−x): 어깨 → 팔꿈치 → 손 (횃불 손잡이)
  const sh: V3 = [x - 0.48, y0 + 3.75, z + 0.05];
  const el: V3 = [x - 0.72, y0 + 5.05, z + 0.1];
  const hand: V3 = [x - 0.78, y0 + 6.35, z + 0.14];
  b.beam(sh, el, 0.3, 0.3, C.patina);
  b.beam(el, hand, 0.24, 0.24, C.patina);
  // 횃불: 손잡이 + 금빛 잔 + 난간 띠
  const [hx, hy, hz] = hand;
  b.prism(hx, hy - 0.1, hz, 0.1, 0.12, 0.55, 8, C.patinaDark);
  b.lathe(hx, hz, [[0.12, hy + 0.45], [0.3, hy + 0.75], [0.33, hy + 0.85], [0, hy + 0.86]], 10, C.gold);
  // 불꽃 (glow): 바깥 주황 + 안쪽 밝은 심
  glow.lathe(hx, hz, [[0.24, hy + 0.84], [0.2, hy + 1.1], [0.1, hy + 1.38], [0, hy + 1.55]], 7, C.flame);
  glow.lathe(hx, hz, [[0.12, hy + 0.86], [0.06, hy + 1.18], [0, hy + 1.3]], 5, C.flameCore);
  lights.push([hx, hy + 1.15, hz]);
  // 왼팔 (+x): 어깨 → 팔꿈치(앞으로) → 서판을 받친 손
  const ls: V3 = [x + 0.48, y0 + 3.7, z + 0.05];
  const le: V3 = [x + 0.62, y0 + 2.75, z + 0.4];
  const lh: V3 = [x + 0.5, y0 + 2.6, z + 0.75];
  b.beam(ls, le, 0.26, 0.26, C.patina);
  b.beam(le, lh, 0.22, 0.22, C.patina);
  // 서판: 팔에 기댄 두꺼운 판 (비스듬히 세움)
  b.beam([x + 0.62, y0 + 2.35, z + 0.72], [x + 0.42, y0 + 3.55, z + 0.62], 0.62, 0.14, C.patinaLight);
  // 발끝 (옷자락 밑)
  b.box(x - 0.25, y0, z + 0.75, x + 0.05, y0 + 0.12, z + 1.0, C.patinaDark);
}

export function buildTempleUs(L: HallLayout): TempleDecor {
  const b = new Builder(true);
  const glow = new Builder();
  b.jitter = 0.03;
  b.shade(-L.altarHalfW, L.altarBackZ, L.altarHalfW, L.altarFrontZ + 0.6, 0.9, 0.72);
  b.shade(-FLOOR_X, L.wallFrontZ - 0.1, FLOOR_X, L.wallFrontZ, 1.3, 0.76);
  for (const s of [-1, 1]) {
    b.shade(s * FLOOR_X - 0.05, COR_Z0 - 0.4, s * FLOOR_X + 0.05, COR_Z1 + 0.4, 0.8, 0.8);
    b.shadeDisc(s * (L.altarHalfW - 0.55), L.altarFrontZ - 0.6, 0.8, 0.62, L.altarTop + 0.005);
  }
  b.withJitter(0.04, () => buildAltarUs(b, L));
  buildScreenFramesUs(b, L);
  const plaque = buildExchange(b, L);
  buildColonnades(b, glow);
  const lights: V3[] = [];
  b.withJitter(0.04, () => {
    for (const s of [-1, 1]) streetLamp(b, glow, s * 15.9, GROUND_Y, L.altarFrontZ - 0.9, lights);
  });
  buildForecourtUs(b, glow);
  const smoke: V3[] = [];
  for (const s of [-1, 1]) brassUrn(b, s * (L.altarHalfW - 0.55), L.altarTop, L.altarFrontZ - 0.6);
  const lanterns = buildBulbLines(b);
  buildPlaza(b, L);
  return { lit: b.build(), glow: glow.build(), lanterns, smoke, lights, plaque };
}

/** 줄 전구 하나 (매다는 점이 원점): 쇠 꼭지 + 둥근 전구. 흰색이라 인스턴스 색이 곧 전구 색 */
export function bulbGeometry(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(-0.01, -0.12, -0.01, 0.01, 0, 0.01, 0x666666);
  b.prism(0, -0.18, 0, 0.045, 0.04, 0.06, 6, 0x555555);
  b.lathe(0, 0, [[0, -0.4], [0.06, -0.38], [0.1, -0.32], [0.11, -0.26], [0.08, -0.2], [0.04, -0.18], [0, -0.18]].reverse() as [number, number][], 8, 0xffffff);
  return b.build();
}

// ───────── 먼 배경: 해 질 녘 고층 빌딩 스카이라인 ─────────

/** 스카이라인 색 (KR 하늘 색 + 창 불빛) */
export interface SkylineColors {
  horizon: number;
  zenith: number;
  nearLow: number;
  nearHigh: number;
  farLow: number;
  farHigh: number;
  window?: number;
}

/**
 * 하늘 반구 (KR 과 같음) + 빌딩 두 겹 (가까운 줄은 짙고, 먼 줄은 옅고 높게) + 창 불빛.
 * 꼭짓점 종류: 0 = 하늘, 1 = 가까운 빌딩, 2 = 먼 빌딩, 3 = 창 (height 칸에 밝기 0.6~1).
 * 빌딩은 하늘 반구 안에 들어가게 높이를 정함 (반지름 120, 가운데 (0, −12, 3))
 */
/** 스카이라인을 미국관 뒤(북동쪽)에만 (TODO 101 B): 각도 범위 (rad, P(a) = (cos a, sin a) 방향) */
export const SKYLINE_SECTOR: readonly [number, number] = [4.95, 6.0];

export function skylineGeometry(opts: { sky?: boolean; sector?: readonly [number, number] } = {}): Backdrop {
  const withSky = opts.sky ?? true;
  const [secA, secB] = opts.sector ?? [0, Math.PI * 2];
  const pos: number[] = [];
  const kind: number[] = [];
  const height: number[] = [];
  const push = (p: V3, k: number, h: number) => {
    pos.push(p[0], p[1], p[2]);
    kind.push(k);
    height.push(h);
  };
  const quad = (a: V3, c: V3, d: V3, e: V3, k: number, ha: number, hc: number, hd: number, he: number) => {
    push(a, k, ha);
    push(c, k, hc);
    push(d, k, hd);
    push(a, k, ha);
    push(d, k, hd);
    push(e, k, he);
  };
  const R = 120;
  const SEG = 24;
  const RINGS = [0, 0.06, 0.18, 0.4, 0.7, 1];
  const sky = (a: number, e: number): V3 => {
    const el = e * (Math.PI / 2);
    return [Math.cos(a) * Math.cos(el) * R, -12 + Math.sin(el) * R, 3 + Math.sin(a) * Math.cos(el) * R];
  };
  for (let i = 0; i < (withSky ? SEG : 0); i++) {
    const a0 = (i / SEG) * Math.PI * 2;
    const a1 = ((i + 1) / SEG) * Math.PI * 2;
    for (let j = 0; j < RINGS.length - 1; j++) {
      const e0 = RINGS[j];
      const e1 = RINGS[j + 1];
      quad(sky(a0, e0), sky(a1, e0), sky(a1, e1), sky(a0, e1), 0, e0, e0, e1, e1);
    }
  }
  const TOP = 60; // 빌딩 색 높이 기준 (m)
  const SKY_IN = 116; // 각진 반구 면이 가장 안쪽으로 들어온 곳보다 안
  const P = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, 3 + Math.sin(a) * r];
  // 빌딩 한 채: 각도 a0~a1, 앞면 반지름 r, 깊이 d, 높이 h (위로 좁아지는 층이 있을 수 있음)
  const tower = (a0: number, a1: number, r: number, d: number, h: number, k: number, seed: number) => {
    const block = (b0: number, b1: number, y0: number, y1: number) => {
      const hy0 = Math.max(0, y0) / TOP;
      const hy1 = y1 / TOP;
      quad(P(b0, r, y0), P(b1, r, y0), P(b1, r, y1), P(b0, r, y1), k, hy0, hy0, hy1, hy1); // 앞
      quad(P(b0, r + d, y0), P(b0, r, y0), P(b0, r, y1), P(b0, r + d, y1), k, hy0, hy0, hy1, hy1); // 옆
      quad(P(b1, r, y0), P(b1, r + d, y0), P(b1, r + d, y1), P(b1, r, y1), k, hy0, hy0, hy1, hy1);
      quad(P(b0, r, y1), P(b1, r, y1), P(b1, r + d, y1), P(b0, r + d, y1), k, hy1, hy1, hy1, hy1); // 위
      // 창: 앞면 격자, 켜진 칸만
      const wM = (b1 - b0) * r;
      const cols = Math.max(2, Math.floor(wM / 1.5));
      const rows = Math.floor((y1 - Math.max(1, y0)) / 2.2);
      const rr = r - 0.06;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const n = seed * 131 + i * 17 + j * 29;
          if (rnd(n) > (k === 1 ? 0.42 : 0.3)) continue;
          const ca = lerp(b0, b1, (i + 0.22) / cols);
          const cb = lerp(b0, b1, (i + 0.78) / cols);
          const ya = Math.max(1, y0) + j * 2.2 + 0.6;
          const yb = ya + 1.1;
          const lum = 0.6 + rnd(n * 1.3 + 7) * 0.4;
          quad(P(ca, rr, ya), P(cb, rr, ya), P(cb, rr, yb), P(ca, rr, yb), 3, lum, lum, lum, lum);
        }
      }
    };
    const setback = rnd(seed * 7) < 0.45 && h > 28;
    const hb = setback ? h * (0.62 + rnd(seed * 11) * 0.12) : h;
    block(a0, a1, -12, hb);
    if (setback) {
      const m = (a1 - a0) * 0.18;
      block(a0 + m, a1 - m, hb, h);
    }
    // 꼭대기 안테나
    if (rnd(seed * 13) < 0.3) {
      const am = (a0 + a1) / 2;
      const w = 0.25 / r;
      quad(P(am - w, r + d / 2, h), P(am + w, r + d / 2, h), P(am + w, r + d / 2, h + 6), P(am - w, r + d / 2, h + 6), k, h / TOP, h / TOP, 1, 1);
    }
  };
  // 먼 줄 (높고 옅게) → 가까운 줄 (낮고 짙게)
  const ring = (r: number, k: number, minH: number, maxH: number, seed0: number) => {
    let a = secA + rnd(seed0) * 0.05;
    let s = seed0;
    // 반구 안 (뒷면 모서리·안테나 6 m 까지). 반구는 각진 면이라 반지름보다 안쪽(SKY_IN)으로 잡는다
    const limit = (back: number) => -12 + Math.sqrt(SKY_IN * SKY_IN - back * back) - 6.5;
    while (a < secB - 0.02) {
      const wM = 5 + rnd(s * 3) * 8;
      const gap = 0.6 + rnd(s * 5) * 2.2;
      const da = wM / r;
      const rr = r + rnd(s * 9) * 4;
      const d = 6 + rnd(s * 11) * 4;
      const h = Math.min(limit(rr + d + 0.5), minH + Math.pow(rnd(s * 7), 1.6) * (maxH - minH));
      tower(a, Math.min(secB, a + da), rr, d, h, k, s);
      a += da + gap / r;
      s += 1;
    }
  };
  ring(98, 2, 26, 52, 101);
  ring(78, 1, 12, 40, 7);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(kind.length * 3), 3));
  geo.computeBoundingSphere();
  return { geo, kind: Float32Array.from(kind), height: Float32Array.from(height) };
}

/** 스카이라인 색 칠하기: 하늘(지평선→꼭대기), 빌딩(아래→위), 창(불빛 × 밝기) */
export function paintSkyline(bd: Backdrop, c: SkylineColors) {
  const attr = bd.geo.getAttribute('color') as THREE.BufferAttribute;
  const A = new THREE.Color();
  const B = new THREE.Color();
  const W = new THREE.Color(c.window ?? 0xffd58a);
  const out = new THREE.Color();
  for (let i = 0; i < bd.kind.length; i++) {
    const k = bd.kind[i];
    const h = bd.height[i];
    if (k === 3) {
      out.copy(W).multiplyScalar(h);
    } else {
      if (k === 0) {
        A.setHex(c.horizon);
        B.setHex(c.zenith);
      } else if (k === 1) {
        A.setHex(c.nearLow);
        B.setHex(c.nearHigh);
      } else {
        A.setHex(c.farLow);
        B.setHex(c.farHigh);
      }
      out.copy(A).lerp(B, k === 0 ? Math.pow(h, 0.6) : Math.min(1, h));
    }
    attr.setXYZ(i, out.r, out.g, out.b);
  }
  attr.needsUpdate = true;
}

// ───────── 그림 (캔버스) ─────────

function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  return [c, ctx];
}

/** 별 하나 (캔버스) */
function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? R * 0.42 : R;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    if (k === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/** 미국 사원 현판: 남색 바탕 + 금 겹테 + 양옆 흰 별 + 크림색 글씨 */
export function usPlaqueTexture(text: string): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const [c, ctx] = canvas2d(W, H);
  ctx.fillStyle = '#7c6a3c';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#d8aa3c';
  ctx.fillRect(10, 10, W - 20, H - 20);
  ctx.fillStyle = '#1d2a55';
  ctx.fillRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = '#e6c46a';
  ctx.lineWidth = 4;
  ctx.strokeRect(38, 38, W - 76, H - 76);
  ctx.fillStyle = '#f4f1ea';
  for (const x of [92, W - 92]) {
    drawStar(ctx, x, H / 2 - 34, 20);
    drawStar(ctx, x - 26, H / 2 + 22, 14);
    drawStar(ctx, x + 26, H / 2 + 22, 14);
  }
  ctx.fillStyle = '#f6ecd2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 108px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowOffsetY = 4;
  ctx.fillText(text, W / 2, H / 2 + 4, W - 300);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** LED 시세 띠 그림 (가로로 이어 붙여 흐름): 검은 바탕에 호박색 글 + 초록 ▲, 위에 LED 점 무늬 */
export const LED_TEX_W = 2048;
export const LED_TEX_H = 64;
const LED_ITEMS: [string, string][] = [
  ['NASDAQ', '#ffb43c'],
  ['▲', '#3ee07a'],
  ['S&P500', '#ffb43c'],
  ['▲', '#3ee07a'],
  ['영차! 영차!', '#ffe08a'],
  ['LONG', '#ff6b5e'],
  ['SHORT', '#6ea8ff'],
  ['BULL MARKET', '#ffb43c'],
  ['▲', '#3ee07a'],
  ['TO THE MOON', '#ffe08a'],
];

export function ledTickerTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(LED_TEX_W, LED_TEX_H);
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, LED_TEX_W, LED_TEX_H);
  ctx.textBaseline = 'middle';
  ctx.font = '800 42px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", ui-monospace, monospace';
  // 그림 폭을 채울 때까지 되풀이 (끝이 처음과 이어지게 남는 칸은 고르게 나눔)
  const unit = LED_ITEMS.map(([t]) => ctx.measureText(t).width + 34);
  const unitW = unit.reduce((a, w) => a + w, 0) + 60;
  const reps = Math.max(1, Math.floor(LED_TEX_W / unitW));
  const extra = (LED_TEX_W - reps * unitW) / (reps * (LED_ITEMS.length + 1));
  let x = 20;
  for (let r = 0; r < reps; r++) {
    LED_ITEMS.forEach(([t, col], i) => {
      ctx.fillStyle = col;
      ctx.fillText(t, x, LED_TEX_H / 2 + 2);
      x += unit[i] + extra;
    });
    ctx.fillStyle = '#ffb43c';
    ctx.fillText('·', x, LED_TEX_H / 2 + 2);
    x += 60 + extra;
  }
  // LED 점 무늬: 4px 칸 사이를 어둡게
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let y = 0; y < LED_TEX_H; y += 4) ctx.fillRect(0, y, LED_TEX_W, 1);
  for (let xx = 0; xx < LED_TEX_W; xx += 4) ctx.fillRect(xx, 0, 1, LED_TEX_H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
