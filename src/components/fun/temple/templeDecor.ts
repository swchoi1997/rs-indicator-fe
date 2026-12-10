// 주식 기도원 사찰 꾸밈 (TODO 072): 한국 사찰(대웅전 앞마당) 느낌의 로우폴리 부품을 만든다.
// 순수 기하 함수만 (장면·재질 없음). 모두 버텍스 색으로 칠하고, 움직이지 않는 것은 몇 덩어리로 합쳐
// 그리기 횟수를 늘리지 않는다: 빛 받는 것(lit) / 스스로 빛나는 것(glow: 창호지·석등 불창) / 먼 배경(하늘·산).
// 면 법선은 면마다 따로(각진 로우폴리). 재질은 양면으로 쓰므로 삼각형 감는 방향은 상관없다.
import * as THREE from 'three';

type V3 = [number, number, number];

/** 단청·사찰 색 (sRGB) */
const COL = {
  green: 0x2e8c6a, // 뇌록·양록 (보 몸통)
  greenDark: 0x1d6450,
  greenPale: 0x8fbf9f, // 포벽
  blue: 0x2f62a8, // 삼청
  red: 0xc23b2f, // 주홍
  white: 0xf1ece0,
  yellow: 0xe3ad3a,
  pillar: 0x963a2a, // 석간주 기둥
  wood: 0x7a2e20, // 석간주 문틀·화면틀
  lattice: 0x8c3f2b,
  wallWood: 0x5a3322,
  plaster: 0xe9dcc2,
  tileA: 0x50555d,
  tileB: 0x41464e,
  ridge: 0x3a3e45,
  mortar: 0xe6e1d4,
  stone: 0xb3ada1,
  stoneDark: 0x8d877c,
  stoneLight: 0xcdc7bb,
  gravel: 0xa89d86,
  plankA: 0xb48e6c,
  plankB: 0xab8463,
  plankC: 0xbb9674,
  plankD: 0xa47e5e,
  plankGap: 0x4e3422,
  rail: 0x6e4a2e,
  runner: 0x8e2b24,
  gold: 0xd8aa3c,
  goldDark: 0x9c7424,
  bronze: 0x6e5a38,
  bronzeDark: 0x463722,
  rope: 0x3a2a1e,
  paper: 0xf3e6c4,
  fire: 0xffc070,
  ember: 0xff7a30,
} as const;

/** 연등 색 (인스턴스 색) */
export const LANTERN_COLORS = [0xff7fa8, 0xe8433a, 0xffc93c, 0x5cc46a, 0x4f8fe8, 0xff8c3a, 0xb77fe0, 0xfff0d8];

/** 결정적 의사 난수 0~1 (같은 장면이 늘 같게) */
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 버텍스 색 삼각형을 모아 한 BufferGeometry 로 (인덱스 없음, 면 법선) */
class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private c = new THREE.Color();

  tri(a: V3, b: V3, c: V3, color: number) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return; // 납작한 삼각형
    nx /= len;
    ny /= len;
    nz /= len;
    this.c.setHex(color);
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: number) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  /** 앞(+z)을 보는 사각형 */
  rectZ(x0: number, y0: number, x1: number, y1: number, z: number, color: number) {
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color);
  }

  /** 옆(x)을 보는 사각형 */
  rectX(z0: number, y0: number, z1: number, y1: number, x: number, color: number) {
    this.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], color);
  }

  /** 바닥처럼 누운 사각형 */
  rectY(x0: number, z0: number, x1: number, z1: number, y: number, color: number) {
    this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], color);
  }

  /** 축 맞춘 상자 (최소·최대 모서리). bottom=false 면 밑면 생략 */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, bottom = false) {
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], color); // 위
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color); // 앞
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], color); // 뒤
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color); // 왼
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], color); // 오
  }

  /** p→q 로 뻗은 각진 보 (폭 w, 높이 h) */
  beam(p: V3, q: V3, w: number, h: number, color: number) {
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    const ref = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3().crossVectors(d, ref).normalize().multiplyScalar(w / 2);
    const u = new THREE.Vector3().crossVectors(s, d).normalize().multiplyScalar(h / 2);
    const corner = (o: V3, a: number, b: number): V3 => [o[0] + s.x * a + u.x * b, o[1] + s.y * a + u.y * b, o[2] + s.z * a + u.z * b];
    const ring = (o: V3) => [corner(o, -1, -1), corner(o, 1, -1), corner(o, 1, 1), corner(o, -1, 1)];
    const A = ring(p);
    const B = ring(q);
    for (let i = 0; i < 4; i++) this.quad(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i], color);
    this.quad(A[0], A[1], A[2], A[3], color);
    this.quad(B[0], B[1], B[2], B[3], color);
  }

  /** 각기둥 (아래 반지름 r0, 위 r1). 위 뚜껑 포함 */
  prism(cx: number, y0: number, cz: number, r0: number, r1: number, h: number, sides: number, color: number, rot = Math.PI / sides) {
    this.lathe(cx, cz, [[r0, y0], [r1, y0 + h], [0, y0 + h]], sides, color, rot);
  }

  /** 돌림체: 단면 [반지름, 높이] 를 아래→위로 */
  lathe(cx: number, cz: number, prof: [number, number][], sides: number, color: number, rot = Math.PI / sides) {
    const pt = (k: number, r: number, y: number): V3 => {
      const a = rot + (k / sides) * Math.PI * 2;
      return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    };
    for (let j = 0; j < prof.length - 1; j++) {
      const [ra, ya] = prof[j];
      const [rb, yb] = prof[j + 1];
      for (let k = 0; k < sides; k++) {
        if (ra < 1e-6) this.tri(pt(k, 0, ya), pt(k + 1, rb, yb), pt(k, rb, yb), color);
        else if (rb < 1e-6) this.tri(pt(k, ra, ya), pt(k + 1, ra, ya), pt(k, 0, yb), color);
        else this.quad(pt(k, ra, ya), pt(k + 1, ra, ya), pt(k + 1, rb, yb), pt(k, rb, yb), color);
      }
    }
  }

  /** 격자 면 (지붕 등): pt(i, j) 꼭짓점, color(i, j) 칸 색 */
  grid(cols: number, rows: number, pt: (i: number, j: number) => V3, color: (i: number, j: number) => number) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) this.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), color(i, j));
    }
  }

  build(alpha = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (alpha) {
      const n = this.col.length / 3;
      const rgba = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        rgba[i * 4] = this.col[i * 3];
        rgba[i * 4 + 1] = this.col[i * 3 + 1];
        rgba[i * 4 + 2] = this.col[i * 3 + 2];
        rgba[i * 4 + 3] = 1;
      }
      g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    } else {
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    }
    g.computeBoundingSphere();
    return g;
  }
}

/** 장면 배치 (m). TempleScene 이 넘긴다 */
export interface HallLayout {
  altarTop: number;
  altarHalfW: number;
  altarBackZ: number;
  altarFrontZ: number;
  wallFrontZ: number;
  screenZ: number;
  screens: { w: number; h: number; x: number; y: number }[];
  gauge: { w: number; h: number; y: number };
  /** 현판 (가운데 높이·폭·높이) */
  plaque: { y: number; w: number; h: number };
}

/** 연등 하나의 매다는 점 */
export interface LanternSpot {
  x: number;
  y: number;
  z: number;
  phase: number;
  color: number;
}

export interface TempleDecor {
  lit: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  lanterns: LanternSpot[];
  /** 향로 연기가 오르는 점 */
  smoke: V3[];
  /** 밤에 은은히 빛나는 점 (석등 불창) */
  lights: V3[];
  /** 현판 자리 (가운데, 앞으로 기울기 rad) */
  plaque: { x: number; y: number; z: number; tilt: number };
}

/** 화면 틀 폭 (화면 가장자리 밖으로) */
export const SCREEN_FRAME_W = 0.45;

// 대웅전 지붕 (팔작 느낌의 모임지붕): 처마 끝이 살짝 들리고 앞으로 나온다
const EAVE_Y = 16.05;
const EAVE_LIFT = 1.1;
const EAVE_FWD = 0.9;
const RIDGE_Y = 21.8;
const ROOF_W = 19.6; // 처마 반폭
const RIDGE_W = 11; // 용마루 반길이
const HALL_HALF_W = 17;
const HALL_DEPTH = 8.6;

// 회랑 (양옆): 기둥 줄 x, 처마
const COR_X = 15.5;
const COR_OUT_X = 19.3;
const COR_Z0 = -5.2;
const COR_Z1 = 18.2;
const COR_PILLARS = [-4.5, 1, 6.5, 12, 17.5];
const COR_BEAM_Y = 5.7;
const COR_EAVE_Y = 6.5;
const COR_RIDGE_Y = 8.9;
// 연등 줄 (회랑 안쪽 처마 아래, 마당 양옆을 따라)
const LINE_X = 13.9;
const LINE_Y = 5.9;
const LINE_SAG = 0.45;

const FLOOR_X = 15.05;
// 일주문: 카메라가 갈 수 있는 곳(z ≈ 32 까지)보다 뒤
const GATE_Z = 36;
const FLOOR_Z1 = 19.5;
const GROUND_Y = -0.3;

/** 단청 띠: x0 부터 dir 방향으로 [폭, 색] 줄무늬 (앞(+z)을 봄) */
function stripesX(b: Builder, x0: number, dir: 1 | -1, y0: number, y1: number, z: number, seq: [number, number][]) {
  let x = x0;
  for (const [w, c] of seq) {
    const xa = x;
    const xb = x + w * dir;
    b.rectZ(Math.min(xa, xb), y0, Math.max(xa, xb), y1, z, c);
    x = xb;
  }
}

/** 머리초 (보 끝 단청): 줄무늬 묶음 */
const MEORICHO: [number, number][] = [
  [0.14, COL.red],
  [0.05, COL.white],
  [0.16, COL.blue],
  [0.05, COL.white],
  [0.12, COL.yellow],
  [0.05, COL.white],
  [0.22, COL.red],
  [0.05, COL.white],
  [0.16, COL.blue],
  [0.05, COL.white],
];

/** 겹 네모 꽃 (단청 연꽃 대신 각진 장식): 가운데 (x, y), 크기 s, 앞(+z) */
function rosette(b: Builder, x: number, y: number, s: number, z: number) {
  const layers: [number, number][] = [
    [1, COL.red],
    [0.78, COL.white],
    [0.6, COL.blue],
    [0.32, COL.yellow],
  ];
  layers.forEach(([k, c], i) => {
    const h = (s * k) / 2;
    b.rectZ(x - h, y - h, x + h, y + h, z + i * 0.004, c);
  });
}

/** 바닥: 자갈 마당 + 우물마루 (장귀틀 사이 짧은 널) + 가운데 깔개 */
function buildFloor(b: Builder, L: HallLayout) {
  b.rectY(-150, -150, 150, 150, GROUND_Y, COL.gravel);
  const z0 = L.wallFrontZ;
  b.box(-FLOOR_X, GROUND_Y, z0, FLOOR_X, -0.004, FLOOR_Z1, COL.plankGap);
  const BAND = 2.06;
  const RAIL = 0.16;
  const BOARD = 0.55;
  const bands = Math.ceil((FLOOR_Z1 - z0) / BAND);
  for (let k = 0; k < bands; k++) {
    const za = z0 + k * BAND;
    const zb = Math.min(FLOOR_Z1, za + BAND);
    b.rectY(-FLOOR_X, za, FLOOR_X, za + RAIL, 0.002, COL.rail);
    const n = Math.ceil((FLOOR_X * 2) / BOARD);
    for (let i = 0; i < n; i++) {
      const xa = -FLOOR_X + i * BOARD + 0.014;
      const xb = Math.min(FLOOR_X, -FLOOR_X + (i + 1) * BOARD) - 0.014;
      const shade = [COL.plankA, COL.plankB, COL.plankC, COL.plankD][Math.floor(rnd(k * 97 + i) * 4)];
      b.rectY(xa, za + RAIL + 0.012, xb, zb - 0.012, 0, shade);
    }
  }
  // 앞쪽 끝 귀틀
  b.rectZ(-FLOOR_X, GROUND_Y, FLOOR_X, 0, FLOOR_Z1, COL.rail);
  // 가운데 깔개 (붉은 바탕 + 노랑·초록 테)
  const rz0 = L.altarFrontZ + 0.6;
  const rz1 = 16;
  b.rectY(-1.4, rz0, 1.4, rz1, 0.008, COL.runner);
  for (const s of [-1, 1]) {
    b.rectY(Math.min(s * 1.28, s * 1.4), rz0, Math.max(s * 1.28, s * 1.4), rz1, 0.011, COL.yellow);
    b.rectY(Math.min(s * 1.1, s * 1.16), rz0, Math.max(s * 1.1, s * 1.16), rz1, 0.011, COL.green);
  }
}

/** 제단 = 대웅전 돌 기단: 다듬은 돌 줄눈 + 금빛 게이지 틀 + 양 끝 돌계단 */
function buildAltar(b: Builder, L: HallLayout) {
  const { altarHalfW: hw, altarTop: top, altarBackZ: bz, altarFrontZ: fz } = L;
  const slab = 0.08;
  b.box(-hw, 0, bz, hw, top - slab, fz, COL.stoneDark);
  // 앞면 돌 두 줄 (엇갈린 줄눈)
  const rows: [number, number][] = [
    [0.03, (top - slab) / 2 - 0.015],
    [(top - slab) / 2 + 0.015, top - slab - 0.02],
  ];
  rows.forEach(([y0, y1], r) => {
    let x = -hw + 0.02 + (r % 2) * 0.7;
    if (r % 2) b.rectZ(-hw + 0.02, y0, x - 0.03, y1, fz + 0.004, COL.stone);
    for (let i = 0; x < hw - 0.02; i++) {
      const w = 1.4 + rnd(r * 31 + i) * 0.5;
      const xb = Math.min(hw - 0.02, x + w);
      b.rectZ(x, y0, xb - 0.03, y1, fz + 0.004, [COL.stone, COL.stoneLight, 0xbdb7ab][Math.floor(rnd(r * 17 + i * 3) * 3)]);
      x = xb;
    }
  });
  // 갑석 (윗돌, 조금 튀어나옴)
  b.box(-hw - 0.15, top - slab, bz - 0.05, hw + 0.15, top, fz + 0.1, COL.stoneLight);
  // 게이지 금 틀
  const gw = L.gauge.w / 2;
  const gy0 = L.gauge.y - L.gauge.h / 2;
  const gy1 = L.gauge.y + L.gauge.h / 2;
  const t = 0.07;
  const z = fz + 0.005;
  const z1 = fz + 0.05;
  b.box(-gw - t, gy1, z, gw + t, gy1 + t, z1, COL.gold);
  b.box(-gw - t, gy0 - t, z, gw + t, gy0, z1, COL.gold);
  b.box(-gw - t, gy0, z, -gw, gy1, z1, COL.gold);
  b.box(gw, gy0, z, gw + t, gy1, z1, COL.gold);
  // 모서리 금 장식
  for (const sx of [-1, 1]) for (const sy of [gy0 - t / 2, gy1 + t / 2]) b.box(sx * (gw + t / 2) - 0.09, sy - 0.09, z1, sx * (gw + t / 2) + 0.09, sy + 0.09, z1 + 0.02, COL.goldDark);
  // 양 끝 돌계단 (게이지를 가리지 않게)
  for (const s of [-1, 1]) {
    const xa = s * (gw + 0.2);
    const xb = s * (hw - 0.05);
    const x0 = Math.min(xa, xb);
    const x1 = Math.max(xa, xb);
    b.box(x0, 0, fz, x1, top * 0.34, fz + 0.6, COL.stoneLight);
    b.box(x0, 0, fz, x1, top * 0.67, fz + 0.3, COL.stone);
    // 소맷돌 (계단 옆 돌난간)
    const xs = s > 0 ? x1 : x0;
    b.box(xs - 0.1, 0, fz, xs + 0.1, top * 0.8, fz + 0.65, COL.stoneDark);
  }
}

/** 차트 화면 둘레의 나무 틀 + 단청 띠 + 모서리 꽃 */
function buildScreenFrames(b: Builder, L: HallLayout) {
  const P = SCREEN_FRAME_W;
  const zBack = L.wallFrontZ;
  const zFront = L.screenZ + 0.07;
  const zFace = zFront + 0.003;
  for (const s of L.screens) {
    const x0 = s.x - s.w / 2;
    const x1 = s.x + s.w / 2;
    const y0 = s.y - s.h / 2;
    const y1 = s.y + s.h / 2;
    // 화면 뒤판
    b.rectZ(x0, y0, x1, y1, L.screenZ - 0.02, 0x15110e);
    // 나무 틀 4개
    b.box(x0 - P, y1, zBack, x1 + P, y1 + P, zFront, COL.wood);
    b.box(x0 - P, y0 - P, zBack, x1 + P, y0, zFront, COL.wood);
    b.box(x0 - P, y0, zBack, x0, y1, zFront, COL.wood);
    b.box(x1, y0, zBack, x1 + P, y1, zFront, COL.wood);
    // 단청 띠 (초록 바탕) + 마디마다 줄무늬
    const m = 0.11; // 띠 바깥 여백
    const bw = P - 2 * m;
    const band = (horizontal: boolean, a0: number, a1: number, c: number) => {
      if (horizontal) b.rectZ(a0, c - bw / 2, a1, c + bw / 2, zFace, COL.green);
      else b.rectZ(c - bw / 2, a0, c + bw / 2, a1, zFace, COL.green);
      const len = a1 - a0;
      const n = Math.max(1, Math.round(len / 1.6));
      const motif: [number, number][] = [
        [0.05, COL.white],
        [0.1, COL.blue],
        [0.05, COL.white],
        [0.12, COL.red],
        [0.05, COL.white],
        [0.1, COL.yellow],
        [0.05, COL.white],
      ];
      const mw = motif.reduce((acc, [w]) => acc + w, 0);
      for (let i = 0; i < n; i++) {
        const mid = a0 + ((i + 0.5) / n) * len;
        let p = mid - mw / 2;
        for (const [w, col] of motif) {
          if (horizontal) b.rectZ(p, c - bw / 2, p + w, c + bw / 2, zFace + 0.002, col);
          else b.rectZ(c - bw / 2, p, c + bw / 2, p + w, zFace + 0.002, col);
          p += w;
        }
      }
    };
    band(true, x0, x1, y1 + P / 2);
    band(true, x0, x1, y0 - P / 2);
    band(false, y0, y1, x0 - P / 2);
    band(false, y0, y1, x1 + P / 2);
    // 안쪽 금선
    const g = 0.045;
    b.rectZ(x0 - g, y1, x1 + g, y1 + g, zFace, COL.gold);
    b.rectZ(x0 - g, y0 - g, x1 + g, y0, zFace, COL.gold);
    b.rectZ(x0 - g, y0, x0, y1, zFace, COL.gold);
    b.rectZ(x1, y0, x1 + g, y1, zFace, COL.gold);
    // 모서리 꽃
    for (const cx of [x0 - P / 2, x1 + P / 2]) for (const cy of [y0 - P / 2, y1 + P / 2]) rosette(b, cx, cy, P * 0.92, zFace + 0.004);
  }
}

/** 꽃살문 대신 정자살 창호 (창호지는 glow 쪽: 밤에 은은히 빛남) */
function buildDoors(b: Builder, glow: Builder, L: HallLayout, x0: number, x1: number, y0: number, y1: number, n: number) {
  const z = L.wallFrontZ;
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w;
    const c = a + w;
    const f = 0.14;
    // 문틀
    b.box(a, y0, z, c, y0 + f, z + 0.1, COL.wood);
    b.box(a, y1 - f, z, c, y1, z + 0.1, COL.wood);
    b.box(a, y0, z, a + f, y1, z + 0.1, COL.wood);
    b.box(c - f, y0, z, c, y1, z + 0.1, COL.wood);
    // 아래 궁판 (나무 판 + 초록 마름모)
    const gy = y0 + (y1 - y0) * 0.24;
    b.box(a + f, y0 + f, z, c - f, gy, z + 0.06, COL.lattice);
    b.box(a + f, gy, z, c - f, gy + 0.08, z + 0.1, COL.wood);
    const mx = (a + c) / 2;
    const my = (y0 + f + gy) / 2;
    const r = Math.min(w, gy - y0) * 0.3;
    b.quad([mx - r, my, z + 0.065], [mx, my - r * 0.7, z + 0.065], [mx + r, my, z + 0.065], [mx, my + r * 0.7, z + 0.065], COL.green);
    b.quad([mx - r * 0.5, my, z + 0.068], [mx, my - r * 0.35, z + 0.068], [mx + r * 0.5, my, z + 0.068], [mx, my + r * 0.35, z + 0.068], COL.red);
    // 창호지 + 살
    const px0 = a + f;
    const px1 = c - f;
    const py0 = gy + 0.08;
    const py1 = y1 - f;
    glow.rectZ(px0, py0, px1, py1, z + 0.02, COL.paper);
    const step = 0.3;
    const bar = 0.045;
    const nx = Math.max(1, Math.round((px1 - px0) / step));
    const ny = Math.max(1, Math.round((py1 - py0) / step));
    for (let k = 1; k < nx; k++) {
      const x = px0 + ((px1 - px0) * k) / nx;
      b.rectZ(x - bar / 2, py0, x + bar / 2, py1, z + 0.05, COL.lattice);
    }
    for (let k = 1; k < ny; k++) {
      const y = py0 + ((py1 - py0) * k) / ny;
      b.rectZ(px0, y - bar / 2, px1, y + bar / 2, z + 0.05, COL.lattice);
    }
  }
}

/** 대웅전 앞면: 기둥, 창방·평방 단청, 공포, 처마, 기와지붕 */
function buildHall(b: Builder, glow: Builder, L: HallLayout): TempleDecor['plaque'] {
  const zf = L.wallFrontZ;
  const zb = zf - HALL_DEPTH;
  const zc = (zf + zb) / 2;
  const P = SCREEN_FRAME_W;
  const index = L.screens[0];
  const flow = L.screens[1];
  const indexTop = index.y + index.h / 2 + P;
  const lintel0 = indexTop + 0.09;
  const lintel1 = lintel0 + 0.58;
  const plate1 = lintel1 + 0.3;
  const bracketTop = EAVE_Y - 0.25;

  // 건물 몸: 돌 기단 + 벽(옆·뒤 회벽) + 앞면 나무
  b.box(-HALL_HALF_W - 0.6, GROUND_Y, zb - 0.6, HALL_HALF_W + 0.6, L.altarTop, zf + 0.4, COL.stone);
  b.box(-HALL_HALF_W, L.altarTop, zb, HALL_HALF_W, bracketTop, zf - 0.02, COL.plaster);
  b.rectZ(-HALL_HALF_W, L.altarTop, HALL_HALF_W, bracketTop, zf, COL.wallWood);
  // 옆·뒤 기둥 (옆에서 볼 때)
  for (const s of [-1, 1]) {
    for (const z of [zc, zb + 0.3]) b.box(s * HALL_HALF_W - 0.3, L.altarTop, z - 0.3, s * HALL_HALF_W + 0.3, bracketTop, z + 0.3, COL.pillar);
    b.box(s * HALL_HALF_W - 0.25, lintel0, zb, s * HALL_HALF_W + 0.25, lintel1, zf, COL.green);
  }

  // 앞 기둥 (석간주, 민흘림) + 주춧돌 + 머리 단청
  for (const s of [-1, 1]) {
    const x = s * 16.35;
    const z = zf + 0.15;
    b.prism(x, -0.05, z, 0.78, 0.7, 0.35, 8, COL.stoneLight);
    b.prism(x, 0.3, z, 0.53, 0.46, lintel0 - 0.3, 12, COL.pillar);
    b.prism(x, lintel0 - 0.55, z, 0.475, 0.465, 0.35, 12, COL.green);
    b.prism(x, lintel0 - 0.62, z, 0.48, 0.475, 0.07, 12, COL.red);
  }

  // 창방 (초록 몸 + 양 끝·가운데 머리초)
  const zl = zf + 0.45;
  b.box(-HALL_HALF_W - 0.3, lintel0, zf, HALL_HALF_W + 0.3, lintel1, zl, COL.green);
  const face = zl + 0.003;
  for (const s of [-1, 1] as const) {
    stripesX(b, s * (HALL_HALF_W + 0.3), (-s) as 1 | -1, lintel0, lintel1, face, MEORICHO);
    rosette(b, s * (HALL_HALF_W - 1.55), (lintel0 + lintel1) / 2, 0.5, face);
    stripesX(b, s * (HALL_HALF_W - 1.85), (-s) as 1 | -1, lintel0, lintel1, face, MEORICHO.slice(0, 5));
  }
  for (const x of [-9.5, 9.5]) {
    stripesX(b, x - 0.45, 1, lintel0 + 0.08, lintel1 - 0.08, face, MEORICHO.slice(0, 5));
  }
  // 평방 (파란 띠)
  b.box(-HALL_HALF_W - 0.3, lintel1, zf, HALL_HALF_W + 0.3, plate1, zf + 0.38, COL.blue);
  b.rectZ(-HALL_HALF_W - 0.3, lintel1 + 0.1, HALL_HALF_W + 0.3, lintel1 + 0.14, zf + 0.383, COL.white);

  // 포벽 (공포 사이 벽)
  b.rectZ(-HALL_HALF_W, plate1, HALL_HALF_W, bracketTop, zf + 0.01, COL.greenPale);
  // 공포: 일정 간격의 짜임 (현판 뒤는 비움)
  const plaqueHalf = L.plaque.w / 2 + 0.3;
  const bh = bracketTop - plate1; // ≈1.3
  for (let k = -7; k <= 7; k++) {
    const x = k * 2.3;
    if (Math.abs(x) < plaqueHalf) continue;
    const y = plate1;
    b.box(x - 0.3, y, zf, x + 0.3, y + bh * 0.25, zf + 0.6, COL.green); // 주두
    b.box(x - 0.75, y + bh * 0.25, zf, x + 0.75, y + bh * 0.45, zf + 0.35, COL.green); // 첨차
    b.box(x - 0.85, y + bh * 0.25, zf + 0.35, x - 0.72, y + bh * 0.45, zf + 0.37, COL.red);
    b.box(x + 0.72, y + bh * 0.25, zf + 0.35, x + 0.85, y + bh * 0.45, zf + 0.37, COL.red);
    b.box(x - 0.15, y + bh * 0.25, zf, x + 0.15, y + bh * 0.47, zf + 1.2, COL.green); // 살미
    b.box(x - 0.16, y + bh * 0.25, zf + 1.2, x + 0.16, y + bh * 0.5, zf + 1.35, COL.red);
    for (const dx of [-0.55, 0.55]) b.box(x + dx - 0.15, y + bh * 0.45, zf + 0.05, x + dx + 0.15, y + bh * 0.62, zf + 0.35, COL.blue); // 소로
    b.box(x - 1.0, y + bh * 0.62, zf, x + 1.0, y + bh * 0.8, zf + 0.35, COL.green);
    b.box(x - 0.15, y + bh * 0.62, zf, x + 0.15, y + bh * 0.84, zf + 1.9, COL.green);
    b.box(x - 0.16, y + bh * 0.62, zf + 1.9, x + 0.16, y + bh * 0.88, zf + 2.05, COL.red);
    b.rectZ(x - 0.3, y + bh * 0.07, x + 0.3, y + bh * 0.18, zf + 0.603, COL.white);
  }
  // 도리 (처마 받침)
  b.box(-HALL_HALF_W - 0.3, bracketTop - 0.05, zf, HALL_HALF_W + 0.3, bracketTop + 0.2, zf + 0.6, COL.greenDark);
  b.box(-HALL_HALF_W - 1.2, bracketTop - 0.1, zf + 1.85, HALL_HALF_W + 1.2, bracketTop + 0.18, zf + 2.2, COL.greenDark);

  // 수급 화면 위 빈 벽: 창호 3짝
  const fx0 = flow.x - flow.w / 2 - P;
  const fx1 = flow.x + flow.w / 2 + P;
  const fy0 = flow.y + flow.h / 2 + P + 0.2;
  if (lintel0 - 0.08 - fy0 > 1.5) buildDoors(b, glow, L, fx0, fx1, fy0, lintel0 - 0.08, 3);

  // 지붕
  const zFront = zf + 3.3;
  const C = 84;
  const R = 6;
  const prof = (v: number) => Math.pow(v, 1.45);
  const eaveF = (u: number): V3 => {
    const k = Math.pow(Math.abs(u), 3);
    return [u * ROOF_W, EAVE_Y + EAVE_LIFT * k, zFront + EAVE_FWD * k];
  };
  const tile = (i: number) => (i % 2 ? COL.tileA : COL.tileB);
  for (const back of [false, true]) {
    const mz = (z: number) => (back ? 2 * zc - z : z);
    b.grid(
      C,
      R,
      (i, j) => {
        const u = (i / C) * 2 - 1;
        const v = j / R;
        const e = eaveF(u);
        return [lerp(e[0], u * RIDGE_W, v), e[1] + (RIDGE_Y - e[1]) * prof(v), mz(lerp(e[2], zc, v))];
      },
      (i) => tile(i),
    );
  }
  // 옆 지붕 (모임)
  const SC = 30;
  for (const s of [-1, 1]) {
    const eaveS = (t: number): V3 => {
      const k = Math.pow(Math.abs(t), 3);
      return [s * (ROOF_W - EAVE_FWD + EAVE_FWD * k), EAVE_Y + EAVE_LIFT * k, zc + t * (zFront + EAVE_FWD - zc)];
    };
    b.grid(
      SC,
      R,
      (i, j) => {
        const t = (i / SC) * 2 - 1;
        const v = j / R;
        const e = eaveS(t);
        return [lerp(e[0], s * RIDGE_W, v), e[1] + (RIDGE_Y - e[1]) * prof(v), lerp(e[2], zc, v)];
      },
      (i) => tile(i),
    );
    // 옆 처마 밑 (서까래 줄)
    b.grid(
      SC,
      1,
      (i, j) => {
        const t = (i / SC) * 2 - 1;
        const e = eaveS(t);
        return j === 0 ? [e[0], e[1] - 0.3, e[2]] : [s * HALL_HALF_W, bracketTop + 0.1, lerp(zc, t > 0 ? zf : zb, Math.abs(t))];
      },
      (i) => (i % 2 ? COL.green : COL.greenDark),
    );
  }
  // 추녀마루 (네 모서리) + 용마루 + 취두
  for (const sx of [-1, 1]) {
    for (const back of [false, true]) {
      const mz = (z: number) => (back ? 2 * zc - z : z);
      let prev: V3 | null = null;
      for (let j = 0; j <= R; j++) {
        const v = j / R;
        const e = eaveF(sx);
        const p: V3 = [lerp(e[0], sx * RIDGE_W, v), e[1] + (RIDGE_Y - e[1]) * prof(v) + 0.18, mz(lerp(e[2], zc, v))];
        if (prev) b.beam(prev, p, 0.42, 0.36, COL.ridge);
        prev = p;
      }
      const e = eaveF(sx);
      b.beam([e[0] * 0.995, e[1] + 0.1, mz(e[2] - 0.05)], [e[0] * 1.01, e[1] + 0.75, mz(e[2] + 0.25)], 0.3, 0.3, COL.ridge); // 잡상 자리 들린 끝
    }
  }
  b.box(-RIDGE_W, RIDGE_Y - 0.1, zc - 0.38, RIDGE_W, RIDGE_Y + 0.55, zc + 0.38, COL.ridge);
  b.box(-RIDGE_W, RIDGE_Y + 0.12, zc - 0.385, RIDGE_W, RIDGE_Y + 0.27, zc + 0.385, COL.mortar);
  for (const s of [-1, 1]) {
    b.box(s * RIDGE_W - 0.45, RIDGE_Y - 0.1, zc - 0.45, s * RIDGE_W + 0.45, RIDGE_Y + 1.25, zc + 0.45, COL.ridge);
    b.box(s * RIDGE_W - (s > 0 ? 0.45 : -0.15), RIDGE_Y + 1.25, zc - 0.3, s * RIDGE_W + (s > 0 ? -0.15 : 0.45), RIDGE_Y + 1.7, zc + 0.3, COL.ridge);
  }
  // 앞 처마: 평고대(초록) + 서까래 마구리 + 막새, 처마 밑 서까래 줄
  for (let i = 0; i < C; i++) {
    const a = eaveF((i / C) * 2 - 1);
    const c = eaveF(((i + 1) / C) * 2 - 1);
    b.quad([a[0], a[1] - 0.3, a[2]], [c[0], c[1] - 0.3, c[2]], [c[0], c[1], c[2]], [a[0], a[1], a[2]], COL.green);
    const mx = (a[0] + c[0]) / 2;
    const my = (a[1] + c[1]) / 2 - 0.15;
    const mz = (a[2] + c[2]) / 2 + 0.01;
    if (i % 2 === 0) {
      b.rectZ(mx - 0.09, my - 0.09, mx + 0.09, my + 0.09, mz, COL.white);
      b.rectZ(mx - 0.045, my - 0.045, mx + 0.045, my + 0.045, mz + 0.003, COL.blue);
    }
    b.rectZ(mx - 0.13, a[1] - 0.02, mx + 0.13, a[1] + 0.2, mz + 0.03, i % 2 ? 0x8d949c : 0x6c727a);
  }
  b.grid(
    C,
    1,
    (i, j) => {
      const u = (i / C) * 2 - 1;
      const e = eaveF(u);
      return j === 0 ? [e[0], e[1] - 0.3, e[2]] : [u * (HALL_HALF_W + 0.6), bracketTop + 0.2, zf + 0.6];
    },
    (i) => (i % 2 ? COL.green : COL.greenDark),
  );
  // 뒤 처마 밑
  b.grid(
    C,
    1,
    (i, j) => {
      const u = (i / C) * 2 - 1;
      const e = eaveF(u);
      return j === 0 ? [e[0], e[1] - 0.3, 2 * zc - e[2]] : [u * HALL_HALF_W, bracketTop + 0.1, zb];
    },
    (i) => (i % 2 ? COL.green : COL.greenDark),
  );

  return { x: 0, y: L.plaque.y, z: zf + 0.72, tilt: 0.14 };
}

/** 양옆 회랑: 기둥·보·흰 벽·맞배 기와지붕. 연등 줄도 여기 처마에 매단다 */
function buildCorridors(b: Builder) {
  for (const s of [-1, 1]) {
    const xi = s * COR_X;
    const xo = s * COR_OUT_X;
    const X = (a: number, c: number): [number, number] => [Math.min(a, c), Math.max(a, c)];
    // 기단
    const [fx0, fx1] = X(s * FLOOR_X, s * (COR_OUT_X + 0.5));
    b.box(fx0, GROUND_Y, COR_Z0 - 0.4, fx1, 0.35, COR_Z1 + 0.4, COL.stone);
    // 기둥 (안쪽 줄 + 바깥 벽기둥)
    for (const z of COR_PILLARS) {
      b.prism(xi, 0.3, z, 0.5, 0.48, 0.15, 8, COL.stoneLight);
      b.prism(xi, 0.45, z, 0.36, 0.31, COR_BEAM_Y - 0.45, 10, COL.pillar);
      b.prism(xi, COR_BEAM_Y - 0.4, z, 0.315, 0.31, 0.3, 10, COL.green);
      const [ox0, ox1] = X(xo - s * 0.2, xo + s * 0.2);
      b.box(ox0, 0.35, z - 0.2, ox1, COR_BEAM_Y, z + 0.2, COL.pillar);
    }
    // 바깥 흰 벽 + 아래 나무 띠
    const [wx0, wx1] = X(xo - s * 0.12, xo + s * 0.12);
    b.box(wx0, 0.35, COR_Z0, wx1, COR_BEAM_Y, COR_Z1, COL.plaster);
    const [lx0, lx1] = X(xo - s * 0.14, xo + s * 0.14);
    b.box(lx0, 0.35, COR_Z0, lx1, 1.1, COR_Z1, COL.wood);
    b.box(lx0, 3.2, COR_Z0, lx1, 3.4, COR_Z1, COL.wood);
    // 보 (안쪽·바깥) + 단청
    const [bx0, bx1] = X(xi - s * 0.25, xi + s * 0.25);
    b.box(bx0, COR_BEAM_Y, COR_Z0, bx1, COR_BEAM_Y + 0.5, COR_Z1, COL.green);
    b.box(wx0 - 0.1, COR_BEAM_Y, COR_Z0, wx1 + 0.1, COR_BEAM_Y + 0.5, COR_Z1, COL.green);
    const faceX = xi - s * 0.253;
    for (const z of COR_PILLARS) {
      let p = z - 0.55;
      for (const [w, c] of MEORICHO.slice(0, 7)) {
        b.rectX(p, COR_BEAM_Y + 0.05, p + w * 0.8, COR_BEAM_Y + 0.45, faceX, c);
        p += w * 0.8;
      }
    }
    // 서까래 받침 (보 위)
    const [tx0, tx1] = X(xi - s * 0.2, xo + s * 0.2);
    b.box(tx0, COR_BEAM_Y + 0.5, COR_Z0, tx1, COR_BEAM_Y + 0.7, COR_Z1, COL.greenDark);
    // 맞배지붕: 안쪽 처마 → 용마루 → 바깥 처마
    const ridgeX = (xi + xo) / 2;
    const eIn = s * 14.3;
    const eOut = s * 20.5;
    const ZC = 46;
    const za = COR_Z0 - 0.7;
    const zb = COR_Z1 + 0.7;
    const lift = (t: number) => 0.35 * Math.pow(Math.abs(t * 2 - 1), 4);
    for (const ex of [eIn, eOut]) {
      b.grid(
        ZC,
        3,
        (i, j) => {
          const t = i / ZC;
          const v = j / 3;
          const ey = COR_EAVE_Y + lift(t);
          return [lerp(ex, ridgeX, v), ey + (COR_RIDGE_Y - ey) * Math.pow(v, 1.3), lerp(za, zb, t)];
        },
        (i) => (i % 2 ? COL.tileA : COL.tileB),
      );
      // 처마 밑
      b.grid(
        ZC,
        1,
        (i, j) => {
          const t = i / ZC;
          return j === 0 ? [ex, COR_EAVE_Y + lift(t) - 0.22, lerp(za, zb, t)] : [ex === eIn ? xi : xo, COR_BEAM_Y + 0.7, lerp(za, zb, t)];
        },
        (i) => (i % 2 ? COL.green : COL.greenDark),
      );
      // 평고대 + 마구리
      for (let i = 0; i < ZC; i++) {
        const t0 = i / ZC;
        const t1 = (i + 1) / ZC;
        const y0 = COR_EAVE_Y + lift(t0);
        const y1 = COR_EAVE_Y + lift(t1);
        const z0 = lerp(za, zb, t0);
        const z1 = lerp(za, zb, t1);
        b.quad([ex, y0 - 0.22, z0], [ex, y1 - 0.22, z1], [ex, y1, z1], [ex, y0, z0], COL.green);
        if (i % 2 === 0) b.rectX((z0 + z1) / 2 - 0.07, y0 - 0.18, (z0 + z1) / 2 + 0.07, y0 - 0.04, ex + (ex === eIn ? -s : s) * 0.01, COL.white);
      }
    }
    const [rx0, rx1] = X(ridgeX - 0.3, ridgeX + 0.3);
    b.box(rx0, COR_RIDGE_Y - 0.1, za, rx1, COR_RIDGE_Y + 0.35, zb, COL.ridge);
    b.box(rx0 - 0.005, COR_RIDGE_Y + 0.08, za, rx1 + 0.005, COR_RIDGE_Y + 0.2, zb, COL.mortar);
    // 박공 (앞뒤 삼각 벽)
    for (const z of [COR_Z0, COR_Z1]) {
      b.tri([xi, COR_BEAM_Y + 0.7, z], [xo, COR_BEAM_Y + 0.7, z], [ridgeX, COR_RIDGE_Y - 0.1, z], COL.wood);
    }
  }
}

/** 석등 (불창은 glow) */
function stoneLantern(b: Builder, glow: Builder, x: number, y: number, z: number, lights: V3[]) {
  b.box(x - 0.5, y, z - 0.5, x + 0.5, y + 0.28, z + 0.5, COL.stone);
  b.prism(x, y + 0.28, z, 0.45, 0.3, 0.16, 8, COL.stoneLight);
  b.prism(x, y + 0.44, z, 0.15, 0.14, 0.95, 8, COL.stone);
  b.prism(x, y + 1.39, z, 0.24, 0.42, 0.18, 8, COL.stoneLight);
  const fy = y + 1.57;
  b.prism(x, fy, z, 0.29, 0.29, 0.5, 8, COL.stone);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const r = 0.285;
    const hw = 0.09;
    const P = (dx: number, yy: number): V3 => [x + ca * r - sa * dx, yy, z + sa * r + ca * dx];
    glow.quad(P(-hw, fy + 0.1), P(hw, fy + 0.1), P(hw, fy + 0.4), P(-hw, fy + 0.4), COL.fire);
  }
  lights.push([x, fy + 0.25, z]);
  b.prism(x, fy + 0.5, z, 0.32, 0.62, 0.1, 8, COL.stoneLight);
  b.prism(x, fy + 0.6, z, 0.62, 0.14, 0.32, 8, COL.stone);
  b.prism(x, fy + 0.92, z, 0.1, 0.12, 0.12, 8, COL.stoneLight);
  b.lathe(x, z, [[0.12, fy + 1.04], [0.14, fy + 1.12], [0.0, fy + 1.26]], 8, COL.stoneLight);
}

/** 청동 향로 (세 발 + 귀 + 뚜껑). 연기 오르는 점을 돌려준다 */
function burner(b: Builder, glow: Builder, x: number, y: number, z: number): V3 {
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    const lx = x + Math.cos(a) * 0.22;
    const lz = z + Math.sin(a) * 0.22;
    b.box(lx - 0.05, y, lz - 0.05, lx + 0.05, y + 0.2, lz + 0.05, COL.bronzeDark);
  }
  b.lathe(x, z, [[0, y + 0.16], [0.26, y + 0.18], [0.38, y + 0.32], [0.42, y + 0.5], [0.44, y + 0.53], [0, y + 0.53]], 8, COL.bronze);
  b.prism(x, y + 0.45, z, 0.45, 0.45, 0.05, 8, COL.gold);
  for (const s of [-1, 1]) b.box(x + s * 0.42, y + 0.4, z - 0.05, x + s * 0.55, y + 0.62, z + 0.05, COL.bronzeDark);
  b.lathe(x, z, [[0.36, y + 0.53], [0.3, y + 0.62], [0.14, y + 0.72], [0.06, y + 0.8], [0.09, y + 0.86], [0, y + 0.9]], 8, COL.bronzeDark);
  glow.prism(x, y + 0.53, z, 0.06, 0.04, 0.03, 6, COL.ember);
  return [x, y + 0.95, z];
}

/** 연등 줄 높이 (기둥 사이에서 처지는 줄) */
function lineY(z: number): number {
  for (let i = 0; i < COR_PILLARS.length - 1; i++) {
    const a = COR_PILLARS[i];
    const c = COR_PILLARS[i + 1];
    if (z >= a && z <= c) {
      const t = (z - a) / (c - a);
      return LINE_Y - LINE_SAG * 4 * t * (1 - t);
    }
  }
  return LINE_Y;
}

function buildLanternLines(b: Builder): LanternSpot[] {
  const spots: LanternSpot[] = [];
  const z0 = COR_PILLARS[0];
  const z1 = COR_PILLARS[COR_PILLARS.length - 1];
  for (const s of [-1, 1]) {
    const x = s * LINE_X;
    // 줄 (마디마다 조금씩)
    const N = 48;
    for (let i = 0; i < N; i++) {
      const za = lerp(z0, z1, i / N);
      const zb = lerp(z0, z1, (i + 1) / N);
      b.beam([x, lineY(za), za], [x, lineY(zb), zb], 0.03, 0.03, COL.rope);
    }
    // 처마에서 내려온 고리줄
    for (const z of COR_PILLARS) b.beam([x, LINE_Y, z], [s * 14.35, COR_EAVE_Y + 0.05, z], 0.03, 0.03, COL.rope);
    const n = 24;
    for (let i = 0; i < n; i++) {
      const z = lerp(z0 + 0.4, z1 - 0.4, i / (n - 1));
      spots.push({ x, y: lineY(z), z, phase: rnd(i * 13 + (s > 0 ? 7 : 0)) * Math.PI * 2, color: LANTERN_COLORS[(i * 3 + (s > 0 ? 1 : 0)) % LANTERN_COLORS.length] });
    }
  }
  return spots;
}

/** 일주문 (뒤로 돌면 보이는 마당 입구) */
function buildGate(b: Builder) {
  const z = GATE_Z;
  for (const s of [-1, 1]) {
    b.prism(s * 3.2, GROUND_Y, z, 0.7, 0.65, 0.5, 8, COL.stoneLight);
    b.prism(s * 3.2, 0.2, z, 0.42, 0.36, 6.2, 10, COL.pillar);
  }
  b.box(-4.2, 5.6, z - 0.3, 4.2, 6.2, z + 0.3, COL.green);
  stripesX(b, -4.2, 1, 5.6, 6.2, z + 0.303, MEORICHO);
  stripesX(b, 4.2, -1, 5.6, 6.2, z + 0.303, MEORICHO);
  b.box(-4.4, 6.2, z - 0.28, 4.4, 6.45, z + 0.28, COL.blue);
  for (let k = -3; k <= 3; k++) b.box(k * 1.2 - 0.22, 6.45, z - 0.6, k * 1.2 + 0.22, 7.1, z + 0.6, COL.green);
  const eave = (t: number, side: number): V3 => {
    const k = Math.pow(Math.abs(t), 3);
    return [t * 6.2, 7.2 + 0.6 * k, z + side * (2.2 + 0.4 * k)];
  };
  for (const side of [-1, 1]) {
    b.grid(
      24,
      3,
      (i, j) => {
        const t = (i / 24) * 2 - 1;
        const v = j / 3;
        const e = eave(t, side);
        return [lerp(e[0], t * 5.4, v), e[1] + (9.4 - e[1]) * Math.pow(v, 1.4), lerp(e[2], z, v)];
      },
      (i) => (i % 2 ? COL.tileA : COL.tileB),
    );
    b.grid(
      24,
      1,
      (i, j) => {
        const t = (i / 24) * 2 - 1;
        const e = eave(t, side);
        return j === 0 ? [e[0], e[1] - 0.22, e[2]] : [t * 4.4, 7.05, z + side * 0.6];
      },
      (i) => (i % 2 ? COL.green : COL.greenDark),
    );
  }
  b.box(-5.4, 9.3, z - 0.3, 5.4, 9.75, z + 0.3, COL.ridge);
  b.box(-5.4, 9.45, z - 0.305, 5.4, 9.58, z + 0.305, COL.mortar);
}

/** 정적인 사찰 전부: lit(빛 받음) + glow(스스로 빛남) */
export function buildTemple(L: HallLayout): TempleDecor {
  const b = new Builder();
  const glow = new Builder();
  buildFloor(b, L);
  buildAltar(b, L);
  buildScreenFrames(b, L);
  const plaque = buildHall(b, glow, L);
  buildCorridors(b);
  buildGate(b);
  const lights: V3[] = [];
  for (const s of [-1, 1]) stoneLantern(b, glow, s * 15.9, GROUND_Y, L.altarFrontZ - 0.9, lights);
  for (const s of [-1, 1]) stoneLantern(b, glow, s * 5.4, GROUND_Y, GATE_Z - 1.2, lights);
  const smoke = [-1, 1].map((s) => burner(b, glow, s * (L.altarHalfW - 0.55), L.altarTop, L.altarFrontZ - 0.6));
  const lanterns = buildLanternLines(b);
  return { lit: b.build(), glow: glow.build(), lanterns, smoke, lights, plaque };
}

/** 연등 하나 (매다는 점이 원점, 아래로 늘어짐). 몸통은 흰색 → 인스턴스 색이 곧 연등 색 */
export function lanternGeometry(): THREE.BufferGeometry {
  const b = new Builder();
  b.box(-0.012, -0.34, -0.012, 0.012, 0, 0.012, 0x777777);
  b.prism(0, -0.38, 0, 0.09, 0.07, 0.05, 8, 0x8a8a8a);
  const body: [number, number][] = [
    [0.07, -0.38],
    [0.2, -0.42],
    [0.29, -0.52],
    [0.32, -0.64],
    [0.28, -0.78],
    [0.16, -0.88],
    [0.0, -0.9],
  ];
  b.lathe(0, 0, [...body].reverse().map(([r, y]) => [r, y] as [number, number]), 8, 0xdcdcdc);
  // 연꽃잎 끝 (적도 둘레로 뾰족)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const a0 = a - 0.25;
    const a1 = a + 0.25;
    const y = -0.64 + (k % 2 ? 0.1 : -0.04);
    b.tri([Math.cos(a0) * 0.3, y - 0.08, Math.sin(a0) * 0.3], [Math.cos(a1) * 0.3, y - 0.08, Math.sin(a1) * 0.3], [Math.cos(a) * 0.4, y + 0.1, Math.sin(a) * 0.4], 0xffffff);
  }
  // 꼬리 (종이 술)
  b.box(-0.02, -1.25, -0.02, 0.02, -0.9, 0.02, 0xffffff);
  b.box(-0.08, -1.12, -0.004, -0.04, -0.9, 0.004, 0xf0f0f0);
  b.box(0.04, -1.12, -0.004, 0.08, -0.9, 0.004, 0xf0f0f0);
  return b.build();
}

/** 연등 몸 가운데 (매다는 점 기준 아래로) */
export const LANTERN_BODY_DY = -0.64;

/** 먼 배경: 하늘 반구 + 산 두 겹. 색은 테마마다 바꿔 넣는다 (colorsFor) */
export interface Backdrop {
  geo: THREE.BufferGeometry;
  /** 꼭짓점 종류: 0 = 하늘(높이 0~1), 1 = 가까운 산, 2 = 먼 산 */
  kind: Float32Array;
  height: Float32Array;
}

export function backdropGeometry(): Backdrop {
  const pos: number[] = [];
  const kind: number[] = [];
  const height: number[] = [];
  const push = (p: V3, k: number, h: number) => {
    pos.push(p[0], p[1], p[2]);
    kind.push(k);
    height.push(h);
  };
  const R = 120;
  const SEG = 24;
  const RINGS = [0, 0.06, 0.18, 0.4, 0.7, 1];
  const sky = (a: number, e: number): V3 => {
    const el = e * (Math.PI / 2);
    return [Math.cos(a) * Math.cos(el) * R, -12 + Math.sin(el) * R, 3 + Math.sin(a) * Math.cos(el) * R];
  };
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI * 2;
    const a1 = ((i + 1) / SEG) * Math.PI * 2;
    for (let j = 0; j < RINGS.length - 1; j++) {
      const e0 = RINGS[j];
      const e1 = RINGS[j + 1];
      const p = [sky(a0, e0), sky(a1, e0), sky(a1, e1), sky(a0, e1)];
      const h = [e0, e0, e1, e1];
      for (const idx of [0, 1, 2, 0, 2, 3]) push(p[idx], 0, h[idx]);
    }
  }
  // 산: 각진 봉우리 띠 (먼 산은 높고 옅게, 가까운 산은 낮고 짙게)
  const ridge = (r: number, k: number, seed: number, base: number, amp: number) => {
    const n = 40;
    const top = (i: number): V3 => {
      const a = (i / n) * Math.PI * 2;
      const hh = base + amp * (0.45 * rnd(seed + (i % n)) + 0.35 * Math.abs(Math.sin(a * 3 + seed)) + 0.2 * rnd(seed * 3 + (i % n)));
      return [Math.cos(a) * r, hh, 3 + Math.sin(a) * r];
    };
    for (let i = 0; i < n; i++) {
      const t0 = top(i);
      const t1 = top(i + 1);
      const b0: V3 = [t0[0], -12, t0[2]];
      const b1: V3 = [t1[0], -12, t1[2]];
      for (const [p, h] of [
        [b0, 0],
        [b1, 0],
        [t1, 1],
        [b0, 0],
        [t1, 1],
        [t0, 1],
      ] as [V3, number][])
        push(p, k, h);
    }
  };
  ridge(108, 2, 11, 14, 26);
  ridge(88, 1, 5, 6, 16);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(kind.length * 3), 3));
  geo.computeBoundingSphere();
  return { geo, kind: Float32Array.from(kind), height: Float32Array.from(height) };
}

/** 배경 색 칠하기: 하늘(지평선→꼭대기), 산(아래→봉우리) */
export function paintBackdrop(bd: Backdrop, c: { horizon: number; zenith: number; nearLow: number; nearHigh: number; farLow: number; farHigh: number }) {
  const attr = bd.geo.getAttribute('color') as THREE.BufferAttribute;
  const A = new THREE.Color();
  const B = new THREE.Color();
  const out = new THREE.Color();
  for (let i = 0; i < bd.kind.length; i++) {
    const k = bd.kind[i];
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
    out.copy(A).lerp(B, k === 0 ? Math.pow(bd.height[i], 0.6) : bd.height[i]);
    attr.setXYZ(i, out.r, out.g, out.b);
  }
  attr.needsUpdate = true;
}

/** 부드러운 동그라미 (연등 빛 번짐·향 연기) */
export function softDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 현판 그림: 단청 테두리 + 짙은 바탕 + 금빛 글씨 */
export function plaqueTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  const W = 1024;
  const H = 256;
  ctx.fillStyle = '#7a2e20';
  ctx.fillRect(0, 0, W, H);
  // 단청 테 (초록 띠 + 마디 무늬)
  ctx.fillStyle = '#2e8c6a';
  ctx.fillRect(14, 14, W - 28, H - 28);
  const motif = ['#f1ece0', '#2f62a8', '#f1ece0', '#c23b2f', '#e3ad3a'];
  for (let x = 40; x < W - 40; x += 92) {
    motif.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(x + i * 9, 16, 8, 22);
      ctx.fillRect(x + i * 9, H - 38, 8, 22);
    });
  }
  for (let y = 56; y < H - 56; y += 70) {
    motif.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(16, y + i * 9, 22, 8);
      ctx.fillRect(W - 38, y + i * 9, 22, 8);
    });
  }
  // 모서리 꽃
  for (const [x, y] of [
    [27, 27],
    [W - 27, 27],
    [27, H - 27],
    [W - 27, H - 27],
  ]) {
    [
      [26, '#c23b2f'],
      [19, '#f1ece0'],
      [13, '#2f62a8'],
      [6, '#e3ad3a'],
    ].forEach(([r, col]) => {
      ctx.fillStyle = col as string;
      ctx.beginPath();
      ctx.arc(x, y, r as number, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // 바탕 + 금선
  ctx.fillStyle = '#d8aa3c';
  ctx.fillRect(44, 44, W - 88, H - 88);
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(50, 50, W - 100, H - 100);
  // 글씨
  ctx.fillStyle = '#e6be5a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 112px "Nanum Myeongjo", "AppleMyungjo", "Noto Serif KR", "Batang", serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowOffsetY = 4;
  ctx.fillText(text, W / 2, H / 2 + 4, W - 160);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
