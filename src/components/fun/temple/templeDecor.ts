// 주식 기도원 사찰 꾸밈 (TODO 072): 한국 사찰(대웅전 앞마당) 느낌의 로우폴리 부품을 만든다.
// 순수 기하 함수만 (장면·재질 없음). 모두 버텍스 색으로 칠하고, 움직이지 않는 것은 몇 덩어리로 합쳐
// 그리기 횟수를 늘리지 않는다: 빛 받는 것(lit) / 스스로 빛나는 것(glow: 창호지·석등 불창) / 먼 배경(하늘·산).
// 면 법선은 면마다 따로(각진 로우폴리). 재질은 양면으로 쓰므로 삼각형 감는 방향은 상관없다.
import * as THREE from 'three';
import {
  BELFRY,
  GATE_LANTERNS,
  GATE_Z,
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
} from './templeYard.ts';
import type { IndexBoardCell } from './templeChartTexture.ts';
import { COR, FORECOURT } from './templeWorld.ts';

export type V3 = [number, number, number];

/** 단청·사찰 색 (sRGB) */
export const COL = {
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
  // 앞마당 (TODO 077)
  gravelDark: 0x948a74,
  gravelLight: 0xbcb29b,
  joint: 0x7d776c, // 돌 줄눈
  pine: 0x2f5a3a,
  pineDark: 0x24472e,
  pineLight: 0x3d6e45,
  bark: 0x7a4a32,
  water: 0x2f5d66,
  waterLight: 0x4a7f86,
  lotusPad: 0x4f8a3c,
  lotusPadDark: 0x3c7030,
  lotus: 0xf0a3b9,
  board: 0x15110e,
  log: 0x8a6a48, // 당목 (생나무)
  // 디테일 (TODO 083)
  tileHi: 0x6a7078, // 수키와 등 (빛 받는 곳)
  tileLo: 0x363b42, // 암키와 골 (그늘)
  moss: 0x6f7c45,
  grass: 0x5a7a38,
  grassDark: 0x3d5728,
  grassLight: 0x93ae58,
  rock: 0x9c968b,
  rockDark: 0x7a756b,
  rockLight: 0xbab4a8,
  soil: 0x5c4834,
  bamboo: 0x86a85a,
  bambooDark: 0x5d7f3e,
  bambooLeaf: 0x4d8036,
  bambooLeafLight: 0x6e9e48,
  violet: 0x9b72cf,
} as const;

/** 연등 색 (인스턴스 색) */
export const LANTERN_COLORS = [0xff7fa8, 0xe8433a, 0xffc93c, 0x5cc46a, 0x4f8fe8, 0xff8c3a, 0xb77fe0, 0xfff0d8];

/** 결정적 의사 난수 0~1 (같은 장면이 늘 같게) */
export const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0~1 부드러운 계단 */
export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** sRGB 색 밝기 곱 (f < 1 어둡게) */
export const tone = (hex: number, f: number) => {
  const ch = (s: number) => Math.min(255, Math.max(0, Math.round(((hex >> s) & 255) * f)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** sRGB 두 색 섞기 */
export const mix = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** 땅에 드리운 그늘 (TODO 083): 위에서 본 네모 x0~x1·z0~z1 안은 k 배, 바깥 m 만큼 부드럽게 옅어짐. 높이 y 의 누운 면만 */
interface GroundShade {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  m: number;
  k: number;
  y: number;
}

/** 공간의 어둠 상자 (TODO 083, 처마 밑 등): 안쪽 꼭짓점은 k 배, 가장자리 m 만큼 부드럽게 */
interface Occluder {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  m: number;
  k: number;
}

/**
 * 버텍스 색 삼각형을 모아 한 BufferGeometry 로 (인덱스 없음, 면 법선).
 * baked 면 (TODO 083) 색에 그늘을 구워 넣는다 (실행 비용 없음): 면마다 밝기 흔들림(jitter), 세운 면의 바닥 가까이 어둡게,
 * 땅 그늘(shade), 처마 밑 어둠 상자(occlude). 빛 받는 덩어리(lit)만 켜고, 스스로 빛나는 것·연등 모양은 끈다
 */
export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private c = new THREE.Color();
  private readonly baked: boolean;
  /** 면마다 밝기 흔들림 (0 = 없음, 0.05 = ±5%) */
  jitter = 0;
  /** 세운 면의 바닥 가까이 그늘 (게이지 틀처럼 늘 밝아야 하는 것은 끔) */
  foot = true;
  private seq = 0;
  private shades: GroundShade[] = [];
  private occ: Occluder[] = [];

  constructor(baked = false) {
    this.baked = baked;
  }

  /** 땅 그늘 등록: 이후에 만드는 누운 면(바닥·자갈·판석)에 들어감 */
  shade(x0: number, z0: number, x1: number, z1: number, m: number, k: number, y = 0) {
    if (this.baked) this.shades.push({ x0, z0, x1, z1, m, k, y });
  }

  /** 둥근 땅 그늘 (반지름 r 안쪽은 r*0.35 까지 짙게) */
  shadeDisc(x: number, z: number, r: number, k: number, y = 0) {
    this.shade(x, z, x, z, r, k, y);
  }

  /** 어둠 상자 등록: 이후에 만드는 모든 면의 꼭짓점에 들어감 */
  occlude(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number, k: number) {
    if (this.baked) this.occ.push({ x0, y0, z0, x1, y1, z1, m, k });
  }

  /** 정해진 밝기 흔들림으로 fn 안의 부품을 만든다 */
  withJitter(j: number, fn: () => void) {
    const prev = this.jitter;
    this.jitter = j;
    fn();
    this.jitter = prev;
  }

  /** 꼭짓점 그늘 배수 */
  private shadeAt(p: V3, flat: boolean): number {
    let k = 1;
    const [x, y, z] = p;
    if (!flat) {
      // 세운 면: 바닥(0) 가까이 어둡게
      if (this.foot) k *= 1 - 0.26 * (1 - smooth(-0.3, 1.2, y));
    } else {
      for (const s of this.shades) {
        if (Math.abs(y - s.y) > 0.07) continue;
        const dx = Math.max(s.x0 - x, 0, x - s.x1);
        const dz = Math.max(s.z0 - z, 0, z - s.z1);
        const d = Math.hypot(dx, dz);
        if (d >= s.m) continue;
        // 점 그늘은 가운데 0.35 m 까지 짙게
        const core = s.x0 === s.x1 ? s.m * 0.35 : 0;
        k *= lerp(s.k, 1, smooth(core, s.m, d));
      }
    }
    for (const o of this.occ) {
      if (x < o.x0 - o.m || x > o.x1 + o.m || y < o.y0 - o.m || y > o.y1 + o.m || z < o.z0 - o.m || z > o.z1 + o.m) continue;
      const w =
        smooth(o.x0 - o.m, o.x0, x) * (1 - smooth(o.x1, o.x1 + o.m, x)) * smooth(o.y0 - o.m, o.y0, y) * (1 - smooth(o.y1, o.y1 + o.m, y)) * smooth(o.z0 - o.m, o.z0, z) * (1 - smooth(o.z1, o.z1 + o.m, z));
      if (w > 0) k *= 1 - (1 - o.k) * w;
    }
    return Math.max(0.45, k);
  }

  /** 면 하나(삼각형 1~2개)의 밝기 흔들림 배수 */
  private faceK(): number {
    if (!this.baked || this.jitter <= 0) return 1;
    this.seq += 1;
    return 1 + (rnd(this.seq * 0.7311 + 0.123) - 0.5) * 2 * this.jitter;
  }

  /** 꼭짓점마다 색이 다른 삼각형 (fk: 면 밝기 배수) */
  private emit(a: V3, b: V3, c: V3, ca: number, cb: number, cc: number, fk: number) {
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
    const flat = Math.abs(ny) > 0.8;
    const pts = [a, b, c];
    const cols = [ca, cb, cc];
    for (let i = 0; i < 3; i++) {
      const p = pts[i];
      this.c.setHex(cols[i]);
      const k = this.baked ? fk * this.shadeAt(p, flat) : 1;
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(Math.min(1, this.c.r * k), Math.min(1, this.c.g * k), Math.min(1, this.c.b * k));
    }
  }

  tri(a: V3, b: V3, c: V3, color: number) {
    this.emit(a, b, c, color, color, color, this.faceK());
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: number) {
    const fk = this.faceK();
    this.emit(a, b, c, color, color, color, fk);
    this.emit(a, c, d, color, color, color, fk);
  }

  /** 꼭짓점마다 색이 다른 삼각형 */
  triV(a: V3, b: V3, c: V3, ca: number, cb: number, cc: number) {
    this.emit(a, b, c, ca, cb, cc, this.faceK());
  }

  /** 꼭짓점마다 색이 다른 사각형 */
  quadV(a: V3, b: V3, c: V3, d: V3, ca: number, cb: number, cc: number, cd: number) {
    const fk = this.faceK();
    this.emit(a, b, c, ca, cb, cc, fk);
    this.emit(a, c, d, ca, cc, cd, fk);
  }

  /** 원판 (가운데 c, 법선 n 쪽을 봄, 반지름 r, n 각형). 가운데 색 cc 로 둥글게 칠할 수 있음 */
  disc(c: V3, n: V3, r: number, sides: number, color: number, cc = color, rot = 0) {
    const nv = new THREE.Vector3(n[0], n[1], n[2]).normalize();
    const ref = Math.abs(nv.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3().crossVectors(nv, ref).normalize();
    const t = new THREE.Vector3().crossVectors(s, nv).normalize();
    const pt = (k: number): V3 => {
      const a = rot + (k / sides) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      return [c[0] + s.x * ca + t.x * sa, c[1] + s.y * ca + t.y * sa, c[2] + s.z * ca + t.z * sa];
    };
    const fk = this.faceK();
    for (let k = 0; k < sides; k++) this.emit(c, pt(k), pt(k + 1), cc, color, color, fk);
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

  /** 돌림체: 단면 [반지름, 높이] 를 아래→위로. color 는 한 색 또는 띠(j)마다 색 */
  lathe(cx: number, cz: number, prof: [number, number][], sides: number, colorOf: number | ((j: number) => number), rot = Math.PI / sides) {
    const pt = (k: number, r: number, y: number): V3 => {
      const a = rot + (k / sides) * Math.PI * 2;
      return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    };
    for (let j = 0; j < prof.length - 1; j++) {
      const [ra, ya] = prof[j];
      const [rb, yb] = prof[j + 1];
      const color = typeof colorOf === 'number' ? colorOf : colorOf(j);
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
export const HALL_HALF_W = 17;
export const HALL_DEPTH = 8.6;

// 회랑 (양옆): 기둥 줄 x, 처마
export const COR_X = 15.5;
export const COR_OUT_X = 19.3;
export const COR_Z0 = -5.2;
export const COR_Z1 = 18.2;
export const COR_PILLARS = [-4.5, 1, 6.5, 12, 17.5];
export const COR_BEAM_Y = 5.7;
export const COR_EAVE_Y = 6.5;
export const COR_RIDGE_Y = 8.9;
// 연등 줄 (회랑 안쪽 처마 아래, 마당 양옆을 따라)
export const LINE_X = 13.9;
export const LINE_Y = 5.9;
const LINE_SAG = 0.45;

export const FLOOR_X = 15.05;
// 일주문(GATE_Z)·앞마당 배치는 templeYard (TODO 077)
// 마루 끝 (방 기준, 예전 사원의 앞마당 시작 19.5). TODO 101 에서 세계 앞마당 시작(YARD_Z0, 38)을 그대로 따라가 마루가 갈림길까지 뻗어 있었음 → TODO 103 에서 떼어 냄
export const FLOOR_Z1 = 19.5;
export const GROUND_Y = -0.3;

/** 단청 띠: x0 부터 dir 방향으로 [폭, 색] 줄무늬 (앞(+z)을 봄) */
export function stripesX(b: Builder, x0: number, dir: 1 | -1, y0: number, y1: number, z: number, seq: [number, number][]) {
  let x = x0;
  for (const [w, c] of seq) {
    const xa = x;
    const xb = x + w * dir;
    b.rectZ(Math.min(xa, xb), y0, Math.max(xa, xb), y1, z, c);
    x = xb;
  }
}

/** 머리초 (보 끝 단청): 줄무늬 묶음 */
export const MEORICHO: [number, number][] = [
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

// ───────── 디테일 부품 (TODO 083) ─────────

/** 배흘림 기둥: 아래 1/3 쯤이 가장 굵고 위로 가늘어지는 둥근 기둥 (r = 가장 굵은 반지름) */
export function pillar(b: Builder, x: number, y0: number, z: number, r: number, h: number, color: number, sides = 12) {
  b.lathe(x, z, [[r * 0.93, y0], [r, y0 + h * 0.3], [r * 0.96, y0 + h * 0.6], [r * 0.86, y0 + h], [0, y0 + h]], sides, color);
}

/**
 * 기와 지붕면: pt(u, v) 가 지붕 면 (u 0~1 가로, v 0~1 처마→용마루).
 * pairs 쌍의 암키와 골 + 수키와 등이 경사를 따라 줄지어 선다 (등은 h 만큼 솟음).
 * 꼭짓점 색에 등은 밝게, 등 옆 골은 어둡게 굽고, 기왓줄(rows)마다 톤을 조금씩 바꾼다
 */
export function tileGrid(b: Builder, pairs: number, rows: number, pt: (u: number, v: number) => V3, h: number, seed: number) {
  const us: number[] = [];
  const kind: number[] = []; // 0 골 시작, 1 등 옆 골(짙음), 2 등
  for (let p = 0; p < pairs; p++) {
    us.push(p / pairs, (p + 0.55) / pairs, (p + 0.78) / pairs);
    kind.push(0, 1, 2);
  }
  us.push(1);
  kind.push(0);
  const P = (i: number, j: number): V3 => {
    const q = pt(us[i], j / rows);
    return kind[i] === 2 ? [q[0], q[1] + h, q[2]] : q;
  };
  const base = [COL.tileB, COL.tileLo, COL.tileHi];
  b.withJitter(0.035, () => {
    for (let j = 0; j < rows; j++) {
      const f = 0.93 + rnd(seed * 17 + j * 7.3) * 0.12;
      for (let i = 0; i < us.length - 1; i++) {
        const ca = tone(base[kind[i]], f);
        const cb = tone(base[kind[i + 1]], f);
        b.quadV(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), ca, cb, cb, ca);
      }
    }
  });
}

/** 수막새: 수키와 등 끝(처마)의 둥근 마구리. tileGrid 와 같은 pt·pairs·h */
export function makse(b: Builder, pairs: number, pt: (u: number, v: number) => V3, h: number) {
  for (let p = 0; p < pairs; p++) {
    const u = (p + 0.78) / pairs;
    const e = pt(u, 0);
    const q = pt(u, 0.1);
    const c: V3 = [e[0], e[1] + h * 0.45, e[2]];
    b.disc(c, [e[0] - q[0], e[1] - q[1], e[2] - q[2]], h * 0.95 + 0.02, 7, COL.tileHi, tone(COL.tileHi, 1.3));
  }
}

/** 서까래 마구리: 흰 동그라미 + 가운데 단청 점 (n 쪽을 봄) */
export function rafterEnd(b: Builder, c: V3, n: V3, r: number, i: number) {
  b.disc(c, n, r, 6, COL.white, tone(COL.white, 0.92));
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  const o = 0.006 / l;
  b.disc([c[0] + n[0] * o, c[1] + n[1] * o, c[2] + n[2] * o], n, r * 0.5, 4, i % 2 ? COL.red : COL.blue, i % 2 ? COL.red : COL.blue, Math.PI / 4);
}

/** 풍경 (처마 귀에 매단 작은 종 + 물고기 판). y 는 매다는 점 */
export function windBell(b: Builder, x: number, y: number, z: number) {
  b.beam([x, y, z], [x, y - 0.3, z], 0.025, 0.025, COL.bronzeDark);
  b.lathe(x, z, [[0.03, y - 0.28], [0.08, y - 0.34], [0.1, y - 0.48], [0.125, y - 0.53], [0, y - 0.53]], 7, COL.bronze);
  b.beam([x, y - 0.53, z], [x, y - 0.64, z], 0.012, 0.012, COL.bronzeDark);
  b.quad([x - 0.07, y - 0.7, z], [x, y - 0.64, z], [x + 0.07, y - 0.7, z], [x, y - 0.8, z], COL.goldDark);
  b.tri([x, y - 0.78, z], [x - 0.06, y - 0.9, z], [x + 0.06, y - 0.9, z], COL.goldDark);
}

/** 작은 바위 (울퉁불퉁한 6각 돌림, 아래는 짙게) */
export function rock(b: Builder, x: number, y: number, z: number, r: number, h: number, seed: number, color: number = COL.rock) {
  const n = 6;
  const ang = Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2 + rnd(seed * 3 + k * 1.7) * 0.6);
  const ring = (rr: number, yy: number, s: number): V3[] =>
    ang.map((a, k) => {
      const q = rr * (0.75 + rnd(seed * 5 + k * 2.3 + s) * 0.45);
      return [x + Math.cos(a) * q, yy + (rnd(seed * 7 + k + s) - 0.5) * h * 0.15, z + Math.sin(a) * q * 0.85];
    });
  const A = ring(r, y - 0.03, 1);
  const B = ring(r * 0.9, y + h * 0.5, 2);
  const T = ring(r * 0.5, y + h, 3);
  b.withJitter(0.08, () => {
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      b.quadV(A[k], A[k1], B[k1], B[k], tone(color, 0.72), tone(color, 0.72), color, color);
      b.quadV(B[k], B[k1], T[k1], T[k], color, color, tone(color, 1.1), tone(color, 1.1));
    }
    for (let k = 1; k < n - 1; k++) b.tri(T[0], T[k], T[k + 1], tone(color, 1.12));
  });
}

/** 풀 포기 (가는 잎 4~5장, 뿌리는 짙고 끝은 밝게) */
export function tuft(b: Builder, x: number, y: number, z: number, h: number, seed: number) {
  const n = 4 + Math.floor(rnd(seed * 1.9) * 2);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rnd(seed * 3 + k) * 1.2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const w = 0.035 + rnd(seed * 5 + k) * 0.025;
    const hh = h * (0.6 + rnd(seed * 7 + k) * 0.6);
    const lean = hh * (0.25 + rnd(seed * 11 + k) * 0.35);
    const bx = x + ca * 0.03;
    const bz = z + sa * 0.03;
    const tip = rnd(seed * 13 + k) > 0.5 ? COL.grassLight : COL.grass;
    b.triV([bx - sa * w, y, bz + ca * w], [bx + sa * w, y, bz - ca * w], [bx + ca * lean, y + hh, bz + sa * lean], COL.grassDark, COL.grassDark, tip);
  }
}

/** 바닥: 자갈 마당 + 우물마루 (장귀틀 사이 짧은 널) + 가운데 깔개 */
function buildFloor(b: Builder, L: HallLayout) {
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
    // 널 (TODO 083): 한쪽 끝이 조금 밝은 톤 차이, 셋에 하나 꼴로 두 조각 이음 (사이로 짙은 틈)
    const PL = [COL.plankA, COL.plankB, COL.plankC, COL.plankD];
    const piece = (xa: number, xb: number, z0: number, z1: number, seed: number) => {
      const shade = PL[Math.floor(rnd(seed) * 4)];
      const t = 0.04 + rnd(seed * 1.7 + 3) * 0.06;
      const flip = rnd(seed * 2.3 + 5) > 0.5 ? 1 : -1;
      const c0 = tone(shade, 1 + t * flip);
      const c1 = tone(shade, 1 - t * flip);
      b.quadV([xa, 0, z0], [xb, 0, z0], [xb, 0, z1], [xa, 0, z1], c0, c0, c1, c1);
    };
    b.withJitter(0.03, () => {
      for (let i = 0; i < n; i++) {
        const xa = -FLOOR_X + i * BOARD + 0.014;
        const xb = Math.min(FLOOR_X, -FLOOR_X + (i + 1) * BOARD) - 0.014;
        const z0 = za + RAIL + 0.012;
        const z1 = zb - 0.012;
        if (rnd(k * 41 + i * 7 + 0.5) < 0.35 && z1 - z0 > 1) {
          const zm = lerp(z0, z1, 0.3 + rnd(k * 13 + i * 3 + 0.7) * 0.4);
          piece(xa, xb, z0, zm - 0.01, k * 97 + i);
          piece(xa, xb, zm + 0.01, z1, k * 89 + i * 5 + 1);
        } else piece(xa, xb, z0, z1, k * 97 + i);
      }
    });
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
  // 윗면 판석 (TODO 077): 제단 앞에서 뒤돌면 카메라 바로 아래에 넓게 보여, 맨 판 대신 줄눈과 돌마다 다른 색을 둔다
  slabTop(b, -hw - 0.15, bz - 0.05, hw + 0.15, fz + 0.1, top + 0.003, 5, 0.95, 7);
  // 게이지 금 틀 (바닥 그늘 없이 늘 밝게)
  b.foot = false;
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
  b.foot = true;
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

/**
 * 판석 깐 윗면: x0~x1, z0~z1 을 rows 줄로 나누고 줄마다 폭 약 w 인 돌을 엇갈려 깐다 (줄눈은 아래 바탕 색 위에 COL.joint).
 * 위(y)에서 본 면. seed 로 줄마다 무늬를 바꿈
 */
function slabTop(b: Builder, x0: number, z0: number, x1: number, z1: number, y: number, rows: number, w: number, seed: number) {
  const g = 0.035;
  b.rectY(x0, z0, x1, z1, y, COL.joint);
  const depth = (z1 - z0) / rows;
  const shades = [COL.stone, COL.stoneLight, 0xbdb7ab, 0xc4beb2];
  for (let r = 0; r < rows; r++) {
    const za = z0 + r * depth + g / 2;
    const zb = z0 + (r + 1) * depth - g / 2;
    let x = x0 + (r % 2 ? -w / 2 : 0);
    for (let i = 0; x < x1; i++) {
      const xw = w * (0.75 + rnd(seed * 131 + r * 17 + i) * 0.5);
      const xa = Math.max(x0, x) + g / 2;
      const xb = Math.min(x1, x + xw) - g / 2;
      if (xb > xa) {
        // 돌마다 모서리 톤이 조금씩 다르고, 열에 하나 꼴로 짙은 (오래된) 돌 (TODO 083)
        let c: number = shades[Math.floor(rnd(seed * 71 + r * 29 + i * 3) * shades.length)];
        if (rnd(seed * 41 + r * 7 + i * 11) < 0.1) c = tone(c, 0.85);
        const v = (q: number) => tone(c, 0.94 + rnd(seed * 61 + r * 5 + i * 3 + q * 0.37) * 0.12);
        const yy = y + 0.002;
        b.quadV([xa, yy, za], [xb, yy, za], [xb, yy, zb], [xa, yy, zb], v(1), v(2), v(3), v(4));
      }
      x += xw;
    }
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

const DOOR_COUNT = 3;
const DOOR_FRAME = 0.14; // buildDoors 문틀 두께
const DOOR_PANEL_FRAC = 0.24; // 아래 궁판 높이 비율
const DOOR_PANEL_TOP = 0.08; // 궁판 위 가로 문틀 두께

/** 수급 화면 위 빈 벽 창호 3짝이 차지하는 바깥 범위 (TODO 091). 자리가 모자라면 null */
export function doorSpan(L: HallLayout): { x0: number; x1: number; y0: number; y1: number } | null {
  const P = SCREEN_FRAME_W;
  const index = L.screens[0];
  const flow = L.screens[1];
  const lintel0 = index.y + index.h / 2 + P + 0.09;
  const y0 = flow.y + flow.h / 2 + P + 0.2;
  const y1 = lintel0 - 0.08;
  if (y1 - y0 <= 1.5) return null;
  return { x0: flow.x - flow.w / 2 - P, x1: flow.x + flow.w / 2 + P, y0, y1 };
}

/** 정자살(살 격자) 부분만의 범위: 문틀·궁판 안쪽. 이름표는 이 안에 들어간다 */
export function latticeArea(L: HallLayout): { x0: number; x1: number; y0: number; y1: number; z: number } | null {
  const d = doorSpan(L);
  if (!d) return null;
  const gy = d.y0 + (d.y1 - d.y0) * DOOR_PANEL_FRAC;
  return { x0: d.x0 + DOOR_FRAME, x1: d.x1 - DOOR_FRAME, y0: gy + DOOR_PANEL_TOP, y1: d.y1 - DOOR_FRAME, z: L.wallFrontZ };
}

const FLOW_SIGN_Z = 0.13; // 벽면(문틀 윗면 +0.1, 살 +0.05)보다 앞으로

/** 창호 위 시세판 자리 (가운데 x·y·z, 크기): 창호 3짝 전체를 덮어 뒤의 빛나는 격자를 가린다 */
export function flowSignPlacement(L: HallLayout): { x: number; y: number; z: number; w: number; h: number } | null {
  const d = doorSpan(L);
  if (!d) return null;
  return { x: (d.x0 + d.x1) / 2, y: (d.y0 + d.y1) / 2, z: L.wallFrontZ + FLOW_SIGN_Z, w: d.x1 - d.x0, h: d.y1 - d.y0 };
}

/** 창호 위 시세판 내용 (TODO 091 → 114): 그 방의 두 지수를 나란히 */
export interface FlowBoard {
  indices: readonly IndexBoardCell[];
}

/** 시세판에 그릴 게 있는지 */
export function flowBoardHasContent(b: FlowBoard | null | undefined): boolean {
  return !!b && b.indices.length > 0;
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
  const indexTop = index.y + index.h / 2 + P;
  const lintel0 = indexTop + 0.09;
  const lintel1 = lintel0 + 0.58;
  const plate1 = lintel1 + 0.3;
  const bracketTop = EAVE_Y - 0.25;
  // 처마 밑 그늘 (TODO 083): 공포·포벽·창방 윗부분이 처마 그늘에 들어간다
  b.occlude(-HALL_HALF_W - 1, plate1 - 0.2, zf - 0.3, HALL_HALF_W + 1, bracketTop + 0.6, zf + 2.6, 1.4, 0.76);

  // 건물 몸: 돌 기단 + 벽(옆·뒤 회벽) + 앞면 나무
  b.box(-HALL_HALF_W - 0.6, GROUND_Y, zb - 0.6, HALL_HALF_W + 0.6, L.altarTop, zf + 0.4, COL.stone);
  b.box(-HALL_HALF_W, L.altarTop, zb, HALL_HALF_W, bracketTop, zf - 0.02, COL.plaster);
  b.rectZ(-HALL_HALF_W, L.altarTop, HALL_HALF_W, bracketTop, zf, COL.wallWood);
  // 옆·뒤 기둥 (옆에서 볼 때)
  for (const s of [-1, 1]) {
    for (const z of [zc, zb + 0.3]) b.box(s * HALL_HALF_W - 0.3, L.altarTop, z - 0.3, s * HALL_HALF_W + 0.3, bracketTop, z + 0.3, COL.pillar);
    b.box(s * HALL_HALF_W - 0.25, lintel0, zb, s * HALL_HALF_W + 0.25, lintel1, zf, COL.green);
  }

  // 앞 기둥 (석간주, 배흘림) + 주춧돌 + 머리 단청
  for (const s of [-1, 1]) {
    const x = s * 16.35;
    const z = zf + 0.15;
    b.lathe(x, z, [[0.8, -0.05], [0.76, 0.22], [0.62, 0.3], [0, 0.3]], 12, COL.stoneLight);
    pillar(b, x, 0.3, z, 0.54, lintel0 - 0.3, COL.pillar, 16);
    b.prism(x, lintel0 - 0.55, z, 0.49, 0.48, 0.35, 16, COL.green);
    b.prism(x, lintel0 - 0.62, z, 0.5, 0.495, 0.07, 16, COL.red);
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
  const doors = doorSpan(L);
  if (doors) buildDoors(b, glow, L, doors.x0, doors.x1, doors.y0, doors.y1, DOOR_COUNT);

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
  // 처마 밑 (서까래 줄) 은 그늘이라 조금 어둡게 (TODO 083)
  const soffit = (i: number) => tone(i % 2 ? COL.green : COL.greenDark, 0.8);
  // 앞 지붕 (TODO 083): 수키와·암키와 줄 + 수막새. 뒤 지붕은 카메라에 거의 안 보여 예전 그대로 납작한 줄
  const PAIRS = 50;
  const TILE_H = 0.14;
  const frontRoof = (u: number, v: number): V3 => {
    const uu = u * 2 - 1;
    const e = eaveF(uu);
    return [lerp(e[0], uu * RIDGE_W, v), e[1] + (RIDGE_Y - e[1]) * prof(v), lerp(e[2], zc, v)];
  };
  tileGrid(b, PAIRS, 7, frontRoof, TILE_H, 1);
  makse(b, PAIRS, frontRoof, TILE_H);
  const CB = C / 2;
  b.grid(
    CB,
    R,
    (i, j) => {
      const u = (i / CB) * 2 - 1;
      const v = j / R;
      const e = eaveF(u);
      return [lerp(e[0], u * RIDGE_W, v), e[1] + (RIDGE_Y - e[1]) * prof(v), 2 * zc - lerp(e[2], zc, v)];
    },
    (i) => tile(i),
  );
  // 옆 지붕 (모임)
  const SC = 30;
  for (const s of [-1, 1]) {
    const eaveS = (t: number): V3 => {
      const k = Math.pow(Math.abs(t), 3);
      return [s * (ROOF_W - EAVE_FWD + EAVE_FWD * k), EAVE_Y + EAVE_LIFT * k, zc + t * (zFront + EAVE_FWD - zc)];
    };
    tileGrid(
      b,
      15,
      6,
      (u, v) => {
        const e = eaveS(u * 2 - 1);
        return [lerp(e[0], s * RIDGE_W, v), e[1] + (RIDGE_Y - e[1]) * prof(v), lerp(e[2], zc, v)];
      },
      TILE_H,
      s + 3,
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
      soffit,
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
      // 망와 (TODO 083): 들린 끝을 막는 둥근 와당
      b.disc([e[0] * 1.012, e[1] + 0.8, mz(e[2] + 0.28)], [sx, 0.35, back ? -1 : 1], 0.2, 8, COL.ridge, tone(COL.ridge, 1.45));
    }
  }
  b.box(-RIDGE_W, RIDGE_Y - 0.1, zc - 0.38, RIDGE_W, RIDGE_Y + 0.55, zc + 0.38, COL.ridge);
  b.box(-RIDGE_W, RIDGE_Y + 0.12, zc - 0.385, RIDGE_W, RIDGE_Y + 0.27, zc + 0.385, COL.mortar);
  // 용마루 위 착고 기와 마디 (TODO 083)
  for (let k = 0; k < 28; k++) {
    const xa = lerp(-RIDGE_W, RIDGE_W, k / 28) + 0.04;
    const xb = lerp(-RIDGE_W, RIDGE_W, (k + 1) / 28) - 0.04;
    b.quad([xa, RIDGE_Y + 0.55, zc - 0.3], [xb, RIDGE_Y + 0.55, zc - 0.3], [xb, RIDGE_Y + 0.66, zc], [xa, RIDGE_Y + 0.66, zc], tone(COL.ridge, 1.15));
    b.quad([xa, RIDGE_Y + 0.55, zc + 0.3], [xb, RIDGE_Y + 0.55, zc + 0.3], [xb, RIDGE_Y + 0.66, zc], [xa, RIDGE_Y + 0.66, zc], tone(COL.ridge, 1.15));
  }
  for (const s of [-1, 1]) {
    b.box(s * RIDGE_W - 0.45, RIDGE_Y - 0.1, zc - 0.45, s * RIDGE_W + 0.45, RIDGE_Y + 0.95, zc + 0.45, COL.ridge);
    b.box(s * RIDGE_W - 0.47, RIDGE_Y + 0.35, zc - 0.47, s * RIDGE_W + 0.47, RIDGE_Y + 0.45, zc + 0.47, COL.mortar);
    // 취두 (TODO 083): 바깥으로 솟았다 안쪽으로 말려 드는 꼬리
    const curl: [number, number, number][] = [
      [0, 0.85, 0.6],
      [0.16, 1.25, 0.55],
      [0.14, 1.62, 0.48],
      [-0.08, 1.86, 0.4],
      [-0.34, 1.84, 0.32],
      [-0.48, 1.66, 0.26],
    ];
    for (let k = 0; k < curl.length - 1; k++) {
      const [dxa, dya, wa] = curl[k];
      const [dxb, dyb] = curl[k + 1];
      b.beam([s * (RIDGE_W + dxa), RIDGE_Y + dya, zc], [s * (RIDGE_W + dxb), RIDGE_Y + dyb, zc], wa, 0.34, COL.ridge);
    }
  }
  // 앞 처마: 평고대(초록) + 서까래 마구리 (단청 점) + 수막새(위 makse), 처마 밑 서까래 줄
  for (let i = 0; i < C; i++) {
    const a = eaveF((i / C) * 2 - 1);
    const c = eaveF(((i + 1) / C) * 2 - 1);
    b.quad([a[0], a[1] - 0.3, a[2]], [c[0], c[1] - 0.3, c[2]], [c[0], c[1], c[2]], [a[0], a[1], a[2]], COL.green);
  }
  for (let p = 0; p < PAIRS; p++) {
    const a = eaveF(((p + 0.5) / PAIRS) * 2 - 1);
    rafterEnd(b, [a[0], a[1] - 0.15, a[2] + 0.012], [0, 0, 1], 0.085, p);
  }
  // 처마 귀 풍경
  for (const sx of [-1, 1]) {
    const e = eaveF(sx);
    windBell(b, e[0] + sx * 0.06, e[1] + 0.05, e[2] + 0.12);
  }
  b.grid(
    C,
    1,
    (i, j) => {
      const u = (i / C) * 2 - 1;
      const e = eaveF(u);
      return j === 0 ? [e[0], e[1] - 0.3, e[2]] : [u * (HALL_HALF_W + 0.6), bracketTop + 0.2, zf + 0.6];
    },
    soffit,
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
    soffit,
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
    // 회랑 지붕 밑 그늘 (TODO 083): 보·기둥 윗부분
    const [ox0, ox1] = X(s * 14.2, s * 20.6);
    b.occlude(ox0, 3.6, COR_Z0 - 0.7, ox1, 7, COR_Z1 + 0.7, 1.6, 0.8);
    b.withJitter(0.06, () => b.box(fx0, GROUND_Y, COR_Z0 - 0.4, fx1, 0.35, COR_Z1 + 0.4, COL.stone));
    // 기단 위 장대석 줄눈 (TODO 083)
    for (let k = 1; k < 12; k++) {
      const z = lerp(COR_Z0 - 0.4, COR_Z1 + 0.4, k / 12) + (rnd(k * 3.7 + s) - 0.5) * 0.6;
      b.rectX(z - 0.02, -0.02, z + 0.02, 0.33, s * FLOOR_X - s * 0.004, COL.joint);
    }
    // 기둥 (안쪽 줄 + 바깥 벽기둥)
    for (const z of COR_PILLARS) {
      b.lathe(xi, z, [[0.52, 0.3], [0.49, 0.4], [0.38, 0.45], [0, 0.45]], 12, COL.stoneLight);
      pillar(b, xi, 0.45, z, 0.36, COR_BEAM_Y - 0.45, COL.pillar, 12);
      b.prism(xi, COR_BEAM_Y - 0.4, z, 0.335, 0.33, 0.3, 12, COL.green);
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
      const roof = (t: number, v: number): V3 => {
        const ey = COR_EAVE_Y + lift(t);
        return [lerp(ex, ridgeX, v), ey + (COR_RIDGE_Y - ey) * Math.pow(v, 1.3), lerp(za, zb, t)];
      };
      const inner = ex === eIn;
      // 안쪽(마당 쪽) 면만 기왓골 + 수막새 (TODO 083). 바깥 면은 담 밖이라 예전 줄무늬 그대로
      if (inner) {
        tileGrid(b, 34, 4, roof, 0.1, s + 7);
        makse(b, 34, roof, 0.1);
      } else {
        b.grid(
          ZC,
          3,
          (i, j) => roof(i / ZC, j / 3),
          (i) => (i % 2 ? COL.tileA : COL.tileB),
        );
      }
      // 처마 밑
      b.grid(
        ZC,
        1,
        (i, j) => {
          const t = i / ZC;
          return j === 0 ? [ex, COR_EAVE_Y + lift(t) - 0.22, lerp(za, zb, t)] : [inner ? xi : xo, COR_BEAM_Y + 0.7, lerp(za, zb, t)];
        },
        (i) => tone(i % 2 ? COL.green : COL.greenDark, 0.8),
      );
      // 평고대 + 서까래 마구리
      for (let i = 0; i < ZC; i++) {
        const t0 = i / ZC;
        const t1 = (i + 1) / ZC;
        const y0 = COR_EAVE_Y + lift(t0);
        const y1 = COR_EAVE_Y + lift(t1);
        const z0 = lerp(za, zb, t0);
        const z1 = lerp(za, zb, t1);
        b.quad([ex, y0 - 0.22, z0], [ex, y1 - 0.22, z1], [ex, y1, z1], [ex, y0, z0], COL.green);
        if (inner && i % 2 === 0) {
          const out = -s;
          rafterEnd(b, [ex + out * 0.01, y0 - 0.11, (z0 + z1) / 2], [out, 0, 0], 0.07, i / 2);
        }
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
export function stoneLantern(b: Builder, glow: Builder, x: number, y: number, z: number, lights: V3[]) {
  b.shade(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.85, 0.6, y);
  b.box(x - 0.5, y, z - 0.5, x + 0.5, y + 0.28, z + 0.5, COL.stone);
  b.lathe(x, z, [[0.45, y + 0.28], [0.42, y + 0.36], [0.3, y + 0.44], [0, y + 0.44]], 12, COL.stoneLight); // 하대석 (연꽃 받침)
  b.lathe(x, z, [[0.15, y + 0.44], [0.13, y + 0.9], [0.14, y + 1.39], [0, y + 1.39]], 12, COL.stone); // 간주석
  b.lathe(x, z, [[0.2, y + 1.39], [0.3, y + 1.45], [0.42, y + 1.53], [0.42, y + 1.57], [0, y + 1.57]], 12, COL.stoneLight); // 상대석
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
  // 옥개석: 낙수면이 오목하게 휨 (TODO 083)
  b.lathe(x, z, [[0.64, fy + 0.6], [0.58, fy + 0.64], [0.32, fy + 0.72], [0.14, fy + 0.92], [0, fy + 0.92]], 8, COL.stone);
  b.lathe(x, z, [[0.1, fy + 0.92], [0.12, fy + 1.04], [0.15, fy + 1.1], [0.12, fy + 1.2], [0, fy + 1.27]], 12, COL.stoneLight); // 보주
}

/** 청동 향로 (세 발 + 귀 + 뚜껑). 연기 오르는 점을 돌려준다 */
function burner(b: Builder, glow: Builder, x: number, y: number, z: number): V3 {
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.3;
    const lx = x + Math.cos(a) * 0.22;
    const lz = z + Math.sin(a) * 0.22;
    b.box(lx - 0.05, y, lz - 0.05, lx + 0.05, y + 0.2, lz + 0.05, COL.bronzeDark);
  }
  b.lathe(x, z, [[0, y + 0.16], [0.26, y + 0.18], [0.38, y + 0.32], [0.42, y + 0.5], [0.44, y + 0.53], [0, y + 0.53]], 14, COL.bronze);
  b.prism(x, y + 0.45, z, 0.455, 0.455, 0.05, 14, COL.gold);
  for (const s of [-1, 1]) b.box(x + s * 0.42, y + 0.4, z - 0.05, x + s * 0.55, y + 0.62, z + 0.05, COL.bronzeDark);
  b.lathe(x, z, [[0.36, y + 0.53], [0.3, y + 0.62], [0.14, y + 0.72], [0.06, y + 0.8], [0.09, y + 0.86], [0, y + 0.9]], 14, COL.bronzeDark);
  glow.prism(x, y + 0.53, z, 0.06, 0.04, 0.03, 6, COL.ember);
  return [x, y + 0.95, z];
}

/** 연등 줄 높이 (기둥 사이에서 처지는 줄) */
export function lineY(z: number): number {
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
  // 지붕 밑 그늘 + 기둥 아래 땅 그늘 (TODO 083)
  b.occlude(-6.2, 5.2, z - 2.4, 6.2, 7.3, z + 2.4, 1.2, 0.8);
  for (const s of [-1, 1]) {
    b.shadeDisc(s * 3.2, z, 1.5, 0.62);
    b.lathe(s * 3.2, z, [[0.72, GROUND_Y], [0.7, 0.1], [0.6, 0.2], [0, 0.2]], 12, COL.stoneLight);
    pillar(b, s * 3.2, 0.2, z, 0.43, 6.2, COL.pillar, 14);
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
  const PAIRS = 16;
  for (const side of [-1, 1]) {
    const roof = (u: number, v: number): V3 => {
      const t = u * 2 - 1;
      const e = eave(t, side);
      return [lerp(e[0], t * 5.4, v), e[1] + (9.4 - e[1]) * Math.pow(v, 1.4), lerp(e[2], z, v)];
    };
    tileGrid(b, PAIRS, 4, roof, 0.1, side + 11);
    makse(b, PAIRS, roof, 0.1);
    b.grid(
      24,
      1,
      (i, j) => {
        const t = (i / 24) * 2 - 1;
        const e = eave(t, side);
        return j === 0 ? [e[0], e[1] - 0.22, e[2]] : [t * 4.4, 7.05, z + side * 0.6];
      },
      (i) => tone(i % 2 ? COL.green : COL.greenDark, 0.8),
    );
    // 평고대 + 서까래 마구리 + 귀 풍경 (TODO 083)
    for (let i = 0; i < 24; i++) {
      const p0 = eave((i / 24) * 2 - 1, side);
      const p1 = eave(((i + 1) / 24) * 2 - 1, side);
      b.quad([p0[0], p0[1] - 0.22, p0[2]], [p1[0], p1[1] - 0.22, p1[2]], p1, p0, COL.green);
    }
    for (let p = 0; p < PAIRS; p++) {
      const e = eave(((p + 0.5) / PAIRS) * 2 - 1, side);
      rafterEnd(b, [e[0], e[1] - 0.11, e[2] + side * 0.012], [0, 0, side], 0.07, p);
    }
    for (const t of [-1, 1]) {
      const e = eave(t, side);
      windBell(b, e[0] + t * 0.05, e[1] + 0.02, e[2] + side * 0.05);
    }
  }
  b.box(-5.4, 9.3, z - 0.3, 5.4, 9.75, z + 0.3, COL.ridge);
  b.box(-5.4, 9.45, z - 0.305, 5.4, 9.58, z + 0.305, COL.mortar);
  // 용마루 끝 취두 (TODO 083)
  for (const s of [-1, 1]) {
    b.box(s * 5.4 - 0.25, 9.25, z - 0.34, s * 5.4 + 0.25, 9.95, z + 0.34, COL.ridge);
    b.beam([s * 5.45, 9.9, z], [s * 5.62, 10.3, z], 0.36, 0.22, COL.ridge);
    b.beam([s * 5.62, 10.3, z], [s * 5.42, 10.55, z], 0.3, 0.2, COL.ridge);
    b.beam([s * 5.42, 10.55, z], [s * 5.18, 10.42, z], 0.24, 0.18, COL.ridge);
  }
}

// ───────── 앞마당 (TODO 077): 마루 끝에서 일주문까지 ─────────
const SQ2 = Math.SQRT2;

/** 부드러운 값 잡음 0~1 (격자 간격 cell, TODO 083) */
export function vnoise(x: number, z: number, cell: number, seed: number): number {
  const gx = x / cell;
  const gz = z / cell;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const h = (a: number, c: number) => rnd(a * 12.9898 + c * 78.233 + seed * 3.7);
  const sx = smooth(0, 1, gx - ix);
  const sz = smooth(0, 1, gz - iz);
  return lerp(lerp(h(ix, iz), h(ix + 1, iz), sx), lerp(h(ix, iz + 1), h(ix + 1, iz + 1), sx), sz);
}

/** 마당 자갈 색 (TODO 083): 얼룩진 자갈 + 담 밑·길가·연못가 이끼 */
function yardGroundColor(x: number, z: number): number {
  const xw = YARD_WALL_X - YARD_WALL_T / 2;
  const n = vnoise(x, z, 2.3, 1) * 0.7 + rnd(x * 3.17 + z * 7.31) * 0.3;
  const base = mix(COL.gravelDark, COL.gravelLight, n);
  const wall = 1 - smooth(0, 1.7, xw - Math.abs(x));
  const gate = Math.abs(x) > 3.6 ? 1 - smooth(0, 1.5, GATE_Z - YARD_WALL_T / 2 - z) : 0;
  const path = (1 - smooth(0, 0.7, Math.abs(x) - PATH_HALF_W - 0.12)) * 0.5;
  const pdx = Math.max(POND.x0 - x, 0, x - POND.x1);
  const pdz = Math.max(POND.z0 - z, 0, z - POND.z1);
  const pond = (1 - smooth(0, 0.9, Math.hypot(pdx, pdz))) * 0.7;
  const m = Math.max(wall, gate, path, pond) * (0.45 + 0.55 * vnoise(x, z, 0.9, 2));
  return mix(base, COL.moss, Math.min(0.85, m));
}

/** 마루 끝 문턱돌 + 담 안쪽 자갈 마당 (개미 발 높이에 맞춰 올림) + 자갈 알갱이. 땅 그늘을 받으므로 다른 부품 뒤에 만든다 */
function buildYardGround(b: Builder) {
  const xw = YARD_WALL_X - YARD_WALL_T / 2;
  // 자갈 땅 (TODO 083): 0.7~0.8 m 격자로 나눠 꼭짓점마다 색·그늘을 굽는다 (길 아래 칸은 건너뜀)
  const z0g = YARD_Z0 - 0.3;
  const NX = 56;
  const NZ = 20;
  const gx = (i: number) => lerp(-xw, xw, i / NX);
  const gz = (j: number) => lerp(z0g, GATE_Z, j / NZ);
  const cols: number[][] = [];
  for (let i = 0; i <= NX; i++) {
    const row: number[] = [];
    for (let j = 0; j <= NZ; j++) row.push(yardGroundColor(gx(i), gz(j)));
    cols.push(row);
  }
  for (let i = 0; i < NX; i++) {
    if (Math.max(Math.abs(gx(i)), Math.abs(gx(i + 1))) < PATH_HALF_W + 0.1) continue;
    for (let j = 0; j < NZ; j++) {
      const P = (ii: number, jj: number): V3 => [gx(ii), YARD_Y, gz(jj)];
      b.quadV(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), cols[i][j], cols[i + 1][j], cols[i + 1][j + 1], cols[i][j + 1]);
    }
  }
  const z0 = YARD_Z0;
  for (let i = 0; i < 900; i++) {
    const x = lerp(-xw + 0.2, xw - 0.2, rnd(i * 3.1 + 1));
    const z = lerp(z0, GATE_Z - 0.2, rnd(i * 5.7 + 2));
    if (Math.abs(x) < PATH_HALF_W + 0.2) continue;
    const r = 0.05 + rnd(i * 1.3 + 3) * 0.09;
    const c = rnd(i * 2.2 + 4) > 0.5 ? COL.gravelLight : COL.gravelDark;
    b.rectY(x - r, z - r * 0.8, x + r, z + r * 0.8, YARD_Y + 0.002, mix(c, yardGroundColor(x, z), 0.35));
  }
}

/**
 * 박석 한 장 (TODO 083): 옆면 + 윗면. 윗면 모서리마다 톤이 조금 다르고, 열에 하나는 짙은 (닳은) 돌,
 * 몇 장은 금이 가 두 조각 (사이로 아래 줄눈 색이 보임)
 */
export function slab(b: Builder, x0: number, z0: number, x1: number, z1: number, color: number, seed: number) {
  const y0 = -0.02;
  const y1 = 0;
  b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], tone(color, 0.8));
  b.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], tone(color, 0.8));
  b.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], tone(color, 0.8));
  b.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], tone(color, 0.8));
  const c = rnd(seed * 1.3 + 0.2) < 0.1 ? tone(color, 0.84) : color;
  const v = (q: number) => tone(c, 0.93 + rnd(seed * 2.9 + q * 0.41) * 0.13);
  const P = (x: number, z: number): V3 => [x, y1, z];
  if (rnd(seed * 3.7 + 0.9) < 0.09 && x1 - x0 > 0.5) {
    // 금 간 돌: 비스듬한 틈으로 두 조각
    const xa = lerp(x0, x1, 0.35 + rnd(seed * 5.1) * 0.3);
    const xb = xa + (rnd(seed * 6.7) - 0.5) * 0.3;
    const g = 0.012;
    b.quadV(P(x0, z0), P(xa - g, z0), P(xb - g, z1), P(x0, z1), v(1), v(5), v(6), v(4));
    b.quadV(P(xa + g, z0), P(x1, z0), P(x1, z1), P(xb + g, z1), v(5), v(2), v(3), v(6));
  } else {
    b.quadV(P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1), v(1), v(2), v(3), v(4));
  }
}

/** 박석 길: 문턱에서 일주문 너머까지 (줄마다 폭이 다른 판석) */
function buildPath(b: Builder) {
  const z0 = YARD_Z0 - 0.3;
  const z1 = GATE_Z + 0.4;
  const hw = PATH_HALF_W;
  b.box(-hw - 0.12, GROUND_Y, z0, hw + 0.12, -0.012, z1, COL.joint);
  const shades = [COL.stone, COL.stoneLight, 0xbdb7ab, 0xc4beb2];
  let z = z0;
  for (let r = 0; z < z1 - 0.05; r++) {
    const d = Math.min(z1 - z, 0.6 + rnd(r * 7 + 1) * 0.35);
    let x = -hw;
    for (let i = 0; x < hw - 0.05; i++) {
      let w = 0.8 + rnd(r * 13 + i * 5 + 2) * 0.7;
      if (hw - (x + w) < 0.35) w = hw - x;
      slab(b, x + 0.03, z + 0.03, x + w - 0.03, z + d - 0.03, shades[Math.floor(rnd(r * 19 + i * 7 + 3) * shades.length)], r * 31 + i * 7);
      x += w;
    }
    z += d;
  }
}

/**
 * 돌담: 축에 나란한 담 (alongZ 면 x = c 에서 z 방향으로 u0~u1, 아니면 z = c 에서 x 방향).
 * 양 면에 줄마다 엇갈린 돌, 위에 작은 맞배 기와
 */
export function stoneWall(b: Builder, alongZ: boolean, c: number, u0: number, u1: number, seed: number, coarse = false) {
  const T = YARD_WALL_T / 2;
  const H = YARD_WALL_H;
  const P = (u: number, y: number, v: number): V3 => (alongZ ? [c + v, y, u] : [u, y, c + v]);
  const face = (ua: number, ub: number, ya: number, yb: number, v: number, color: number) => b.quad(P(ua, ya, v), P(ub, ya, v), P(ub, yb, v), P(ua, yb, v), color);
  if (alongZ) b.box(c - T, GROUND_Y, u0, c + T, H, u1, COL.joint);
  else b.box(u0, GROUND_Y, c - T, u1, H, c + T, COL.joint);
  const shades = [COL.stone, COL.stoneDark, COL.stoneLight, 0xa39d91];
  const rows = 4;
  const rh = (H - GROUND_Y) / rows;
  const g = 0.035;
  for (const side of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const ya = GROUND_Y + r * rh;
      let u = u0 - (r % 2 ? 0.3 : 0);
      for (let i = 0; u < u1; i++) {
        // coarse (TODO 103, 긴 담): 돌을 두 배쯤 길게 (삼각형 절반)
        const w = (0.45 + rnd(seed * 37 + side * 11 + r * 13 + i) * 0.45) * (coarse ? 2 : 1);
        const ua = Math.max(u0, u) + g;
        const ub = Math.min(u1, u + w) - g;
        if (ub <= ua) {
          u += w;
          continue;
        }
        // 아랫줄 돌은 이끼가 끼어 푸르스름 (TODO 083)
        let c: number = shades[Math.floor(rnd(seed * 53 + side * 7 + r * 31 + i * 3) * shades.length)];
        if (r === 0) c = mix(c, COL.moss, 0.2 + rnd(seed * 3 + i * 1.7) * 0.35);
        else if (r === 1 && rnd(seed * 5 + i * 2.3) < 0.3) c = mix(c, COL.moss, 0.2);
        b.withJitter(0.07, () => face(ua, ub, ya + g, ya + rh - g, side * (T + 0.004), c));
        u += w;
      }
    }
  }
  // 기와 (맞배): 처마 ±e, 용마루 가운데
  const e = T + 0.16;
  const yE = H + 0.04;
  const yR = H + 0.3;
  const n = Math.max(1, Math.ceil((u1 - u0) / (coarse ? 0.56 : 0.28)));
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const ua = lerp(u0, u1, i / n);
      const ub = lerp(u0, u1, (i + 1) / n);
      // 수키와(밝음)·암키와(짙음) 번갈아, 처마 끝은 조금 어둡게 (TODO 083)
      const tc = i % 2 ? COL.tileHi : COL.tileLo;
      b.quadV(P(ua, yE, side * e), P(ub, yE, side * e), P(ub, yR, 0), P(ua, yR, 0), tone(tc, 0.85), tone(tc, 0.85), tc, tc);
    }
    b.quad(P(u0, yE, side * e), P(u1, yE, side * e), P(u1, H, side * T), P(u0, H, side * T), COL.plaster);
  }
  for (const u of [u0, u1]) b.tri(P(u, yE, -e), P(u, yE, e), P(u, yR, 0), COL.ridge);
  if (alongZ) b.box(c - 0.09, yR - 0.04, u0, c + 0.09, yR + 0.08, u1, COL.ridge);
  else b.box(u0, yR - 0.04, c - 0.09, u1, yR + 0.08, c + 0.09, COL.ridge);
}

/** 양옆 돌담 (회랑 바깥 벽을 이어 일주문까지) + 일주문 옆 담 */
function buildYardWalls(b: Builder) {
  for (const s of [-1, 1]) {
    // 긴 담은 돌을 크게 (TODO 103: 앞마당 80 × 30 m)
    stoneWall(b, true, s * YARD_WALL_X, YARD_Z0 - 0.6, GATE_Z + 0.3, s > 0 ? 3 : 5, true);
    // 북쪽 담: 회랑 바깥 벽에서 양옆 담까지 (TODO 101)
    const na = s * (COR.wallX + COR.wallT / 2);
    const nb = s * (YARD_WALL_X - YARD_WALL_T / 2);
    stoneWall(b, false, YARD_Z0 - 0.3, Math.min(na, nb), Math.max(na, nb), s > 0 ? 15 : 17, true);
    // 일주문 옆 담: 문 가까이(입장 화면)는 촘촘히, 먼 쪽은 크게
    const xa = s * 3.65;
    const xm = s * 12;
    const xb = s * (YARD_WALL_X + YARD_WALL_T / 2);
    stoneWall(b, false, GATE_Z, Math.min(xa, xm), Math.max(xa, xm), s > 0 ? 7 : 9);
    stoneWall(b, false, GATE_Z, Math.min(xm, xb), Math.max(xm, xb), s > 0 ? 8 : 10, true);
  }
}

/** 삼층석탑 (2층 기단 + 탑신 3층 + 상륜) */
function buildPagoda(b: Builder) {
  const { x, z } = PAGODA;
  // 땅 그늘 + 돌마다 밝기 흔들림 (TODO 083)
  b.shade(x - PAGODA.base, z - PAGODA.base, x + PAGODA.base, z + PAGODA.base, 1.1, 0.6);
  const prevJ = b.jitter;
  b.jitter = 0.06;
  const sq = (h: number, y0: number, y1: number, color: number) => b.box(x - h, y0, z - h, x + h, y1, z + h, color);
  // 기단 면석의 우주(모서리)·탱주(가운데) 기둥 새김
  const posts = (h: number, y0: number, y1: number, middle: boolean) => {
    const w = 0.13;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * h - w / 2, y0, z + sz * h - w / 2, x + sx * h + w / 2, y1, z + sz * h + w / 2, COL.stoneLight);
    if (!middle) return;
    for (const s of [-1, 1]) {
      b.box(x + s * h - 0.015, y0, z - w / 2, x + s * h + 0.015, y1, z + w / 2, COL.stoneLight);
      b.box(x - w / 2, y0, z + s * h - 0.015, x + w / 2, y1, z + s * h + 0.015, COL.stoneLight);
    }
  };
  sq(PAGODA.base, GROUND_Y, 0.15, COL.stoneDark); // 지대석
  sq(1.5, 0.15, 0.75, COL.stone); // 하층 기단
  posts(1.5, 0.15, 0.75, true);
  sq(1.62, 0.75, 0.88, COL.stoneLight); // 갑석
  sq(1.12, 0.88, 1.72, COL.stone); // 상층 기단
  posts(1.12, 0.88, 1.72, true);
  sq(1.24, 1.72, 1.84, COL.stoneLight);
  let y = 1.84;
  const stories: [number, number, number][] = [
    [0.62, 0.86, 1.2],
    [0.5, 0.56, 1.02],
    [0.42, 0.5, 0.88],
  ]; // [탑신 반폭, 높이, 지붕돌 반폭]
  for (const [bh, h, rh] of stories) {
    sq(bh, y, y + h, COL.stoneLight);
    posts(bh, y, y + h, false);
    y += h;
    // 옥개 받침 4단
    for (let k = 0; k < 4; k++) {
      sq(bh + 0.08 + k * 0.08, y, y + 0.05, k % 2 ? COL.stone : COL.stoneDark);
      y += 0.05;
    }
    // 지붕돌: 처마 두께 + 낙수면 (네 면 경사) + 살짝 들린 네 귀
    sq(rh, y, y + 0.09, COL.stone);
    y += 0.09;
    b.lathe(x, z, [[rh * SQ2, y], [bh * 0.7 * SQ2, y + 0.3], [0, y + 0.3]], 4, COL.stoneLight, Math.PI / 4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam([x + sx * rh * 0.82, y + 0.02, z + sz * rh * 0.82], [x + sx * (rh + 0.07), y + 0.15, z + sz * (rh + 0.07)], 0.12, 0.08, COL.stoneLight);
    y += 0.3;
  }
  // 상륜: 노반·복발·찰주·보륜·보주
  sq(0.3, y, y + 0.2, COL.stone);
  y += 0.2;
  b.lathe(x, z, [[0.26, y], [0.27, y + 0.06], [0.24, y + 0.12], [0.18, y + 0.17], [0.12, y + 0.2], [0, y + 0.22]], 12, COL.stoneLight);
  b.prism(x, y, z, 0.05, 0.04, 1.15, 8, COL.bronzeDark);
  for (let k = 0; k < 4; k++) b.lathe(x, z, [[0.17 - k * 0.02, y + 0.28 + k * 0.17], [0.18 - k * 0.02, y + 0.305 + k * 0.17], [0.17 - k * 0.02, y + 0.33 + k * 0.17], [0, y + 0.33 + k * 0.17]], 12, COL.bronze);
  b.lathe(x, z, [[0, y + 1.1], [0.07, y + 1.13], [0.095, y + 1.18], [0.08, y + 1.23], [0.04, y + 1.28], [0, y + 1.31]], 10, COL.bronze);
  b.jitter = prevJ;
}

/** 네모 연못: 돌 테두리, 물, 물결 줄, 연잎·연꽃 */
function buildPond(b: Builder) {
  const { x0, z0, x1, z1 } = POND;
  b.shade(x0, z0, x1, z1, 0.7, 0.72);
  const t = 0.35;
  const top = 0.2;
  b.box(x0, GROUND_Y, z0, x1, top, z0 + t, COL.stone);
  b.box(x0, GROUND_Y, z1 - t, x1, top, z1, COL.stone);
  b.box(x0, GROUND_Y, z0 + t, x0 + t, top, z1 - t, COL.stone);
  b.box(x1 - t, GROUND_Y, z0 + t, x1, top, z1 - t, COL.stone);
  slabTop(b, x0, z0, x1, z0 + t, top + 0.002, 1, 0.9, 31);
  slabTop(b, x0, z1 - t, x1, z1, top + 0.002, 1, 0.9, 33);
  const wx0 = x0 + t;
  const wx1 = x1 - t;
  const wz0 = z0 + t;
  const wz1 = z1 - t;
  const wy = 0.06;
  // 물 (TODO 083): 가장자리는 돌 그늘로 짙고 가운데는 밝게
  const wEdge = tone(COL.water, 0.7);
  const wi = 0.45;
  const W = (x: number, z: number): V3 => [x, wy, z];
  b.rectY(wx0 + wi, wz0 + wi, wx1 - wi, wz1 - wi, wy, COL.water);
  b.quadV(W(wx0, wz0), W(wx1, wz0), W(wx1 - wi, wz0 + wi), W(wx0 + wi, wz0 + wi), wEdge, wEdge, COL.water, COL.water);
  b.quadV(W(wx0, wz1), W(wx1, wz1), W(wx1 - wi, wz1 - wi), W(wx0 + wi, wz1 - wi), wEdge, wEdge, COL.water, COL.water);
  b.quadV(W(wx0, wz0), W(wx0, wz1), W(wx0 + wi, wz1 - wi), W(wx0 + wi, wz0 + wi), wEdge, wEdge, COL.water, COL.water);
  b.quadV(W(wx1, wz0), W(wx1, wz1), W(wx1 - wi, wz1 - wi), W(wx1 - wi, wz0 + wi), wEdge, wEdge, COL.water, COL.water);
  for (let i = 0; i < 12; i++) {
    const cx = lerp(wx0 + 0.6, wx1 - 0.6, rnd(i * 4.3 + 40));
    const cz = lerp(wz0 + 0.2, wz1 - 0.2, rnd(i * 6.1 + 41));
    const w = 0.3 + rnd(i * 2.7 + 42) * 0.35;
    b.rectY(cx - w, cz - 0.018, cx + w, cz + 0.018, wy + 0.002, COL.waterLight);
  }
  for (let i = 0; i < 11; i++) {
    const r = 0.2 + rnd(i * 3.3 + 50) * 0.2;
    const px = lerp(wx0 + r + 0.05, wx1 - r - 0.05, rnd(i * 5.9 + 51));
    const pz = lerp(wz0 + r + 0.05, wz1 - r - 0.05, rnd(i * 7.3 + 52));
    b.prism(px, wy + 0.003, pz, r, r, 0.012, 9, i % 2 ? COL.lotusPad : COL.lotusPadDark, rnd(i + 53) * 3);
    if (i % 4 !== 0) continue;
    // 연꽃: 꽃잎 6장 + 노란 꽃술
    const fy = wy + 0.015;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const P = (ang: number, rad: number, yy: number): V3 => [px + Math.cos(ang) * rad, yy, pz + Math.sin(ang) * rad];
      b.tri(P(a - 0.45, 0.04, fy), P(a + 0.45, 0.04, fy), P(a, 0.17, fy + 0.17), COL.lotus);
    }
    b.prism(px, fy, pz, 0.045, 0.04, 0.06, 6, COL.yellow);
  }
  // 연못가 돌 (TODO 083): 귀퉁이에 기댄 바위, 테두리 위·물속 작은 돌, 풀
  const rocks: [number, number, number, number, number][] = [
    [x0 - 0.05, YARD_Y, z0 + 0.1, 0.34, 0.36],
    [x1 + 0.02, YARD_Y, z1 - 0.05, 0.4, 0.42],
    [x0 + 0.15, YARD_Y, z1 + 0.05, 0.3, 0.3],
    [x1 - 0.12, YARD_Y, z0 - 0.02, 0.26, 0.26],
    [x0 + 1.4, top - 0.02, z1 - 0.17, 0.22, 0.17],
    [x1 - 2.2, top - 0.02, z1 - 0.15, 0.2, 0.15],
    [x0 + 0.17, top - 0.02, (z0 + z1) / 2 + 0.4, 0.2, 0.18],
    [wx0 + 0.5, wy - 0.06, wz0 + 0.42, 0.26, 0.2],
    [wx1 - 0.9, wy - 0.06, wz1 - 0.5, 0.2, 0.16],
  ];
  rocks.forEach(([rx, ry, rz, rr, rh], k) => rock(b, rx, ry, rz, rr, rh, 70 + k * 3, k % 3 ? COL.rock : COL.rockDark));
  for (const [tx, tz] of [
    [x0 - 0.35, z0 + 0.45],
    [x0 + 0.5, z1 + 0.25],
    [x1 + 0.3, z1 - 0.45],
    [x1 + 0.25, z0 + 0.3],
    [x0 - 0.3, z1 - 0.6],
    [(x0 + x1) / 2, z1 + 0.25],
  ])
    tuft(b, tx, YARD_Y, tz, 0.3, Math.round(tx * 13 + tz * 7));
}

/** 범종각: 돌 기단·기둥 4개·창방·모임지붕, 가운데 보에 매단 범종과 당목 */
function buildBelfry(b: Builder) {
  const { x, z, base: B, post: Pp, step } = BELFRY;
  // 땅 그늘·지붕 밑 그늘 (TODO 083)
  b.shade(x - B - step, z - B, x + B, z + B, 1.0, 0.64);
  b.shade(x - 1.2, z - 1.2, x + 1.2, z + 1.2, 1.6, 0.72, 0.465);
  b.occlude(x - 3.3, 2.9, z - 3.3, x + 3.3, 4.8, z + 3.3, 1.0, 0.8);
  b.withJitter(0.06, () => b.box(x - B, GROUND_Y, z - B, x + B, 0.38, z + B, COL.stone));
  b.box(x - B - 0.06, 0.38, z - B - 0.06, x + B + 0.06, 0.46, z + B + 0.06, COL.stoneLight);
  slabTop(b, x - B, z - B, x + B, z + B, 0.463, 4, 1.1, 21);
  // 길 쪽(−x) 디딤돌
  b.box(x - B - step, GROUND_Y, z - 0.9, x - B, 0.2, z + 0.9, COL.stoneLight);
  const Y = 0.46;
  const top = 3.75;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = x + sx * Pp;
      const pz = z + sz * Pp;
      b.lathe(px, pz, [[0.34, Y], [0.32, Y + 0.1], [0.24, Y + 0.14], [0, Y + 0.14]], 12, COL.stoneLight);
      pillar(b, px, Y + 0.14, pz, 0.22, top - Y - 0.14, COL.pillar, 12);
      b.prism(px, top - 0.3, pz, 0.21, 0.21, 0.3, 12, COL.green);
    }
  }
  // 창방 (네 면, 바깥 면 양 끝 머리초) + 평방(천장)
  const e = Pp + 0.25;
  for (const s of [-1, 1] as const) {
    b.box(x - e, top, z + s * Pp - 0.17, x + e, top + 0.32, z + s * Pp + 0.17, COL.green);
    b.box(x + s * Pp - 0.17, top, z - e, x + s * Pp + 0.17, top + 0.32, z + e, COL.green);
    const fz = z + s * (Pp + 0.173);
    stripesX(b, x - e, 1, top + 0.05, top + 0.27, fz, MEORICHO.slice(0, 5));
    stripesX(b, x + e, -1, top + 0.05, top + 0.27, fz, MEORICHO.slice(0, 5));
    const fx = x + s * (Pp + 0.173);
    for (const dir of [-1, 1]) {
      let u = z - dir * e;
      for (const [w, c] of MEORICHO.slice(0, 5)) {
        const ua = u;
        const ub = u + dir * w;
        b.rectX(Math.min(ua, ub), top + 0.05, Math.max(ua, ub), top + 0.27, fx, c);
        u = ub;
      }
    }
  }
  b.box(x - e - 0.05, top + 0.32, z - e - 0.05, x + e + 0.05, top + 0.45, z + e + 0.05, COL.blue);
  // 종 매다는 대들보 (x 방향)
  b.box(x - Pp, top + 0.02, z - 0.13, x + Pp, top + 0.3, z + 0.13, COL.greenDark);
  // 범종: 고리·용뉴·몸·띠·당좌
  b.box(x - 0.05, 3.4, z - 0.05, x + 0.05, top + 0.02, z + 0.05, COL.bronzeDark);
  b.box(x - 0.06, 3.24, z - 0.18, x + 0.06, 3.42, z + 0.18, COL.bronzeDark);
  b.lathe(x, z, [[0, 1.55], [0.74, 1.55], [0.76, 1.68], [0.68, 2.2], [0.62, 2.85], [0.55, 3.1], [0.34, 3.24], [0, 3.26]], 24, COL.bronze);
  b.lathe(x, z, [[0.765, 1.7], [0.765, 1.84]], 24, COL.bronzeDark);
  b.lathe(x, z, [[0.635, 2.78], [0.635, 2.9]], 24, COL.bronzeDark);
  b.box(x - 0.72, 1.9, z - 0.11, x - 0.66, 2.12, z + 0.11, COL.gold);
  // 당목 (종을 치는 통나무, 길 쪽에 매닮)
  b.beam([x - 1.7, 2.05, z], [x - 0.95, 2.05, z], 0.22, 0.22, COL.log);
  for (const xr of [x - 1.5, x - 1.1]) b.beam([xr, 2.13, z], [xr, top + 0.02, z], 0.03, 0.03, COL.rope);
  // 모임지붕: 네 면 기와 (처마 끝이 살짝 들림, 모서리에서 이웃 면과 만남)
  const R = 3.3;
  const ey = 4.3;
  const ry = 6.25;
  const rr = 0.22;
  const lift = (u: number) => 0.5 * Math.pow(Math.abs(u), 3);
  for (const [nx, nz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const tx = -nz;
    const tz = nx;
    const eave = (u: number): V3 => [x + nx * R + tx * u * R, ey + lift(u), z + nz * R + tz * u * R];
    const peak = (u: number): V3 => [x + nx * rr + tx * u * rr, ry, z + nz * rr + tz * u * rr];
    // 기왓골 + 수막새 (TODO 083)
    const roof = (uu: number, v: number): V3 => {
      const u = uu * 2 - 1;
      const ea = eave(u);
      const pa = peak(u);
      return [lerp(ea[0], pa[0], v), ea[1] + (pa[1] - ea[1]) * Math.pow(v, 1.3), lerp(ea[2], pa[2], v)];
    };
    tileGrid(b, 11, 4, roof, 0.09, nx * 3 + nz + 20);
    makse(b, 11, roof, 0.09);
    // 처마 밑 (서까래 줄) + 평고대
    const ce = e + 0.05;
    b.grid(
      14,
      1,
      (i, j) => {
        const u = (i / 14) * 2 - 1;
        const ea = eave(u);
        return j === 0 ? [ea[0], ea[1] - 0.2, ea[2]] : [x + nx * ce + tx * u * ce, top + 0.45, z + nz * ce + tz * u * ce];
      },
      (i) => tone(i % 2 ? COL.green : COL.greenDark, 0.8),
    );
    for (let i = 0; i < 14; i++) {
      const a = eave((i / 14) * 2 - 1);
      const c = eave(((i + 1) / 14) * 2 - 1);
      b.quad([a[0], a[1] - 0.2, a[2]], [c[0], c[1] - 0.2, c[2]], c, a, COL.green);
    }
    for (let p = 0; p < 11; p++) {
      const a = eave(((p + 0.5) / 11) * 2 - 1);
      rafterEnd(b, [a[0] + nx * 0.012, a[1] - 0.1, a[2] + nz * 0.012], [nx, 0, nz], 0.065, p);
    }
  }
  // 추녀마루 (네 귀) + 절병통
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      let prev: V3 | null = null;
      for (let j = 0; j <= 4; j++) {
        const v = j / 4;
        const p: V3 = [x + sx * lerp(R, rr, v), ey + lift(1) + (ry - ey - lift(1)) * Math.pow(v, 1.3) + 0.12, z + sz * lerp(R, rr, v)];
        if (prev) b.beam(prev, p, 0.24, 0.2, COL.ridge);
        prev = p;
      }
      b.beam([x + sx * R, ey + lift(1) + 0.08, z + sz * R], [x + sx * (R + 0.25), ey + lift(1) + 0.45, z + sz * (R + 0.25)], 0.2, 0.2, COL.ridge);
      // 귀 풍경 (TODO 083)
      windBell(b, x + sx * (R + 0.08), ey + lift(1) - 0.05, z + sz * (R + 0.08));
    }
  }
  b.prism(x, ry, z, 0.32, 0.26, 0.25, 12, COL.ridge);
  b.lathe(x, z, [[0.22, ry + 0.25], [0.3, ry + 0.45], [0.18, ry + 0.65], [0.08, ry + 0.75], [0, ry + 0.95]], 12, COL.ridge);
}

/**
 * 소나무 (TODO 083): 휘어 오르는 붉은 줄기 + 옆으로 뻗은 가지 끝마다 납작한 솔잎 층 (아래는 짙고 위는 밝게).
 * 바깥 땅은 한 장짜리라 발밑 그늘은 동그란 얼룩으로 깐다
 */
export function pine(b: Builder, x: number, z: number, h: number, seed: number) {
  const lx = (rnd(seed * 3 + 1) - 0.5) * 1.6;
  const lz = (rnd(seed * 5 + 2) - 0.5) * 1.6;
  const P = (t: number): V3 => [x + lx * t * t, GROUND_Y + h * 0.82 * t, z + lz * t * t];
  b.disc([x, GROUND_Y + 0.01, z], [0, 1, 0], h * 0.32, 10, COL.gravel, tone(COL.gravel, 0.6));
  const SEG = 3;
  for (let k = 0; k < SEG; k++) b.beam(P(k / SEG), P((k + 1) / SEG), lerp(0.48, 0.2, k / SEG), lerp(0.48, 0.2, k / SEG), k % 2 ? COL.bark : tone(COL.bark, 0.86));
  const pads: [V3, number][] = [[P(1), h * 0.2]];
  const nb = 3 + Math.floor(rnd(seed * 13) * 2);
  for (let k = 0; k < nb; k++) {
    const t = 0.48 + (k / nb) * 0.42 + rnd(seed * 17 + k) * 0.05;
    const base = P(t);
    const a = seed * 2.1 + k * 2.4 + rnd(seed * 19 + k) * 0.8;
    const len = h * (0.24 - k * 0.03) * (0.8 + rnd(seed * 23 + k) * 0.4);
    const end: V3 = [base[0] + Math.cos(a) * len, base[1] + len * 0.22, base[2] + Math.sin(a) * len];
    b.beam(base, end, 0.13, 0.13, COL.bark);
    pads.push([end, h * (0.2 - k * 0.022)]);
  }
  const greens = [tone(COL.pineDark, 0.8), COL.pine, COL.pineLight];
  b.withJitter(0.05, () => {
    pads.forEach(([c, r], k) => {
      b.lathe(c[0], c[2], [[0, c[1] - r * 0.1], [r, c[1] + r * 0.05], [r * 0.7, c[1] + r * 0.25], [0, c[1] + r * 0.33]], 7, (j) => greens[j], rnd(seed + k) * 2);
    });
  });
}

/** 소나무 자리 하나 (m): 가운데·높이·모양 씨앗 */
export interface PineSpot {
  x: number;
  z: number;
  h: number;
  seed: number;
}

/** 담 바깥·일주문 뒤 소나무 자리 (꾸밈과 카메라 흐림 상자가 같이 씀, TODO 108) */
export function pineSpots(): PineSpot[] {
  const out: PineSpot[] = [];
  let k = 0;
  for (const s of [-1, 1]) {
    // 앞마당 담 밖 (TODO 103: 담 x ±40.3, z 50..80)
    for (let i = 0; i < 5; i++) {
      const z = YARD_Z0 + 1 + i * 6.5 + rnd(k * 3 + 1) * 2;
      out.push({ x: s * (YARD_WALL_X + 4 + rnd(k * 5 + 2) * 8), z, h: 7.5 + rnd(k * 7 + 3) * 3.5, seed: k + 1 });
      k += 1;
    }
    // 회랑 양옆 빈 땅 (TODO 101 → 103: 회랑 x ±10.3, z 10..50 / 갈림길 남쪽 담 z 10.6)
    for (let i = 0; i < 9; i++) {
      const z = 13 + i * 4.2 + rnd(k * 3 + 1) * 1.5;
      out.push({ x: s * (COR.wallX + 4 + rnd(k * 5 + 2) * 44), z, h: 7 + rnd(k * 7 + 3) * 4, seed: k + 1 });
      k += 1;
    }
    // 두 방 사이 (갈림길 북쪽 담 너머, 안쪽 정원 사이 x ±18)
    for (let i = 0; i < 3; i++) {
      out.push({ x: s * (3 + i * 5 + rnd(k * 5 + 2) * 1.5), z: -12 - i * 8 - rnd(k * 3 + 1) * 4, h: 8 + rnd(k * 7 + 3) * 3, seed: k + 1 });
      k += 1;
    }
    for (let i = 0; i < 4; i++) {
      out.push({ x: s * (6.5 + i * 3.6 + rnd(k * 3 + 4) * 1.2), z: GATE_Z + 3 + rnd(k * 5 + 5) * 5, h: 8 + rnd(k * 7 + 6) * 3, seed: k + 1 });
      k += 1;
    }
  }
  return out;
}

/** 담 바깥·일주문 뒤 소나무. TODO 106·108 뒤로 카메라가 담 밖에도 가므로 흐림 상자(outsideFadeBoxes)가 있음 */
function buildPines(b: Builder) {
  for (const p of pineSpots()) pine(b, p.x, p.z, p.h, p.seed);
}

/** 대나무 무더기 자리 (담 밖): x, z, 줄기 수, 씨앗 */
const BAMBOO_SPOTS: readonly [number, number, number, number][] = [
  [-(YARD_WALL_X + 2.8), YARD_Z0 + 12.6, 7, 17],
  [YARD_WALL_X + 2.8, YARD_Z0 + 16.4, 7, 19],
];

/**
 * 담 밖 나무의 카메라 흐림 상자 (m, 6칸씩, TODO 108): 소나무(기울기 ±0.8 + 가지·잎 약 0.5h, 높이 약 0.9h), 대나무 무더기.
 * 카메라가 그 속에 들어가거나 개미를 가리면 통째로 흐려짐 (소품과 같음)
 */
export function outsideFadeBoxes(): number[] {
  const out: number[] = [];
  for (const p of pineSpots()) {
    const r = 0.8 + p.h * 0.5;
    out.push(p.x - r, -1, p.z - r, p.x + r, p.h, p.z + r);
  }
  for (const [x, z] of BAMBOO_SPOTS) out.push(x - 2.4, -1, z - 2.4, x + 2.4, 7.8, z + 2.4);
  return out;
}

/** 대나무 한 무더기 (TODO 083, 담 바깥): 마디마다 톤이 바뀌는 가는 줄기 + 위쪽 잎 다발 */
export function bamboo(b: Builder, cx: number, cz: number, n: number, seed: number) {
  b.disc([cx, GROUND_Y + 0.01, cz], [0, 1, 0], 1.6, 10, COL.gravel, tone(COL.gravel, 0.65));
  for (let i = 0; i < n; i++) {
    const a = rnd(seed * 3 + i) * Math.PI * 2;
    const d = rnd(seed * 5 + i) * 1.1;
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    const h = 5 + rnd(seed * 7 + i) * 2.2;
    const lx = Math.cos(a) * 0.5 * (0.5 + rnd(seed * 11 + i));
    const lz = Math.sin(a) * 0.5 * (0.5 + rnd(seed * 13 + i));
    const P = (t: number): V3 => [x + lx * t * t, GROUND_Y + h * t, z + lz * t * t];
    const SEG = 6;
    const w = 0.1 + rnd(seed * 17 + i) * 0.04;
    for (let k = 0; k < SEG; k++) b.beam(P(k / SEG), P((k + 1) / SEG), w * (1 - k * 0.06), w * (1 - k * 0.06), k % 2 ? COL.bamboo : COL.bambooDark);
    // 잎 다발: 위쪽 마디에서 비스듬히 늘어진 가는 잎 세 장씩
    for (let k = 0; k < 5; k++) {
      const t = 0.5 + (k / 5) * 0.5;
      const o = P(t);
      const la = rnd(seed * 19 + i * 7 + k) * Math.PI * 2;
      for (let f = -1; f <= 1; f++) {
        const fa = la + f * 0.45;
        const L = 0.45 + rnd(seed * 23 + i + k + f) * 0.2;
        const tip: V3 = [o[0] + Math.cos(fa) * L, o[1] - L * 0.35, o[2] + Math.sin(fa) * L];
        const sx = -Math.sin(fa) * 0.05;
        const sz = Math.cos(fa) * 0.05;
        const mid: V3 = [o[0] + Math.cos(fa) * L * 0.4, o[1] + 0.02, o[2] + Math.sin(fa) * L * 0.4];
        b.triV(o, [mid[0] + sx, mid[1], mid[2] + sz], tip, COL.bambooLeaf, COL.bambooLeafLight, COL.bambooLeafLight);
        b.triV(o, [mid[0] - sx, mid[1], mid[2] - sz], tip, COL.bambooLeaf, COL.bambooLeaf, COL.bambooLeafLight);
      }
    }
  }
}

/** 돌탑 (소원 빌며 쌓은 납작한 돌 무더기) */
export function stonePile(b: Builder, x: number, z: number, n: number, seed: number) {
  b.shadeDisc(x, z, 0.75, 0.66);
  let y = YARD_Y;
  for (let k = 0; k < n; k++) {
    const r = 0.34 * (1 - k * 0.11) * (0.85 + rnd(seed * 3 + k) * 0.3);
    const h = 0.1 + rnd(seed * 5 + k) * 0.05;
    const jx = (rnd(seed * 7 + k) - 0.5) * 0.06;
    const jz = (rnd(seed * 11 + k) - 0.5) * 0.06;
    rock(b, x + jx, y, z + jz, r, h, seed * 31 + k, [COL.rock, COL.rockLight, COL.rockDark][k % 3]);
    y += h * 0.85;
  }
}

/** 꽃밭 (TODO 083): 낮은 돌 테두리 + 흙 + 꽃 (줄기·잎·꽃송이) */
export function flowerBed(b: Builder, x0: number, z0: number, x1: number, z1: number, palette: number[], seed: number) {
  b.shade(x0, z0, x1, z1, 0.45, 0.75);
  // 흙 (가운데가 살짝 봉긋)
  const sy = 0.07;
  const sc = (q: number) => tone(COL.soil, 0.88 + rnd(seed * 3 + q) * 0.2);
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const S: V3[] = [
    [x0, sy, z0],
    [x1, sy, z0],
    [x1, sy, z1],
    [x0, sy, z1],
  ];
  const top: V3 = [mx, sy + 0.08, mz];
  for (let k = 0; k < 4; k++) b.triV(S[k], S[(k + 1) % 4], top, sc(k), sc(k + 1), tone(COL.soil, 1.1));
  // 돌 테두리 (짧은 돌을 이어 놓음)
  const curb = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 0.5));
    for (let i = 0; i < n; i++) {
      const t0 = i / n + 0.008;
      const t1 = (i + 1) / n - 0.008;
      const hgt = 0.12 + rnd(seed * 13 + i + ax) * 0.05;
      const pa: [number, number] = [lerp(ax, bx, t0), lerp(az, bz, t0)];
      const pb: [number, number] = [lerp(ax, bx, t1), lerp(az, bz, t1)];
      b.box(Math.min(pa[0], pb[0]) - 0.08, YARD_Y, Math.min(pa[1], pb[1]) - 0.08, Math.max(pa[0], pb[0]) + 0.08, hgt, Math.max(pa[1], pb[1]) + 0.08, [COL.stone, COL.stoneLight, COL.rock][Math.floor(rnd(seed * 17 + i + az) * 3)]);
    }
  };
  b.withJitter(0.07, () => {
    curb(x0, z0, x1, z0);
    curb(x0, z1, x1, z1);
    curb(x0, z0 + 0.16, x0, z1 - 0.16);
    curb(x1, z0 + 0.16, x1, z1 - 0.16);
  });
  // 꽃
  const n = Math.round(((x1 - x0) * (z1 - z0)) / 0.32);
  for (let i = 0; i < n; i++) {
    const fx = lerp(x0 + 0.25, x1 - 0.25, rnd(seed * 19 + i * 1.3));
    const fz = lerp(z0 + 0.25, z1 - 0.25, rnd(seed * 23 + i * 1.7));
    const fh = 0.3 + rnd(seed * 29 + i) * 0.3;
    const base = sy + 0.04;
    const fy = base + fh;
    b.triV([fx - 0.015, base, fz], [fx + 0.015, base, fz], [fx, fy, fz], COL.grassDark, COL.grassDark, COL.grass);
    const la = rnd(seed * 31 + i) * Math.PI * 2;
    b.triV([fx, base + fh * 0.3, fz], [fx + Math.cos(la) * 0.14, base + fh * 0.45, fz + Math.sin(la) * 0.14], [fx + Math.cos(la + 0.6) * 0.1, base + fh * 0.2, fz + Math.sin(la + 0.6) * 0.1], COL.grass, COL.grassLight, COL.grass);
    const col = palette[Math.floor(rnd(seed * 37 + i) * palette.length)];
    b.disc([fx, fy, fz], [0.15, 1, 0.1], 0.07 + rnd(seed * 41 + i) * 0.03, 5, col, COL.yellow, rnd(i) * 2);
  }
  for (let i = 0; i < 6; i++) tuft(b, lerp(x0 + 0.3, x1 - 0.3, rnd(seed * 43 + i)), sy + 0.03, lerp(z0 + 0.3, z1 - 0.3, rnd(seed * 47 + i)), 0.25, seed * 53 + i);
}

/**
 * 마당 풀·돌·꽃밭·돌탑·대나무 (TODO 083 → 103). 큰 것(대나무)은 담 밖에만 둔다.
 * 길가·마당 안의 풀 포기와 조약돌은 개미가 그냥 지나감 (부딪힘 없음)
 */
function buildYardPlants(b: Builder) {
  const xw = YARD_WALL_X - YARD_WALL_T / 2;
  let seed = 1;
  // 담 밑 풀
  for (const s of [-1, 1]) {
    for (let z = YARD_Z0 + 0.3; z < GATE_Z - 0.5; z += 0.45 + rnd(seed) * 0.4) {
      tuft(b, s * (xw - 0.12 - rnd(seed * 3) * 0.5), YARD_Y, z, 0.28 + rnd(seed * 5) * 0.2, seed);
      seed += 1;
    }
    for (let x = 4; x < xw - 0.3; x += 0.5 + rnd(seed) * 0.5) {
      tuft(b, s * x, YARD_Y, GATE_Z - YARD_WALL_T / 2 - 0.12 - rnd(seed * 3) * 0.45, 0.26 + rnd(seed * 5) * 0.2, seed);
      seed += 1;
    }
    // 길가 (드문드문)
    for (let z = YARD_Z0 + 0.3; z < GATE_Z; z += 0.5) {
      seed += 1;
      if (rnd(seed * 7) < 0.45) continue;
      tuft(b, s * (PATH_HALF_W + 0.2 + rnd(seed * 3) * 0.3), YARD_Y, z + rnd(seed * 5) * 0.3, 0.16 + rnd(seed * 9) * 0.12, seed);
    }
  }
  // 석탑·범종각·석등 발치
  const around = (cx: number, cz: number, half: number, n: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(seed) * 0.5;
      const rr = half * (1.05 + rnd(seed * 3) * 0.12);
      const c = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      tuft(b, cx + (Math.cos(a) * rr) / c, YARD_Y, cz + (Math.sin(a) * rr) / c, h, seed);
      seed += 1;
    }
  };
  around(PAGODA.x, PAGODA.z, PAGODA.base, 10, 0.3);
  around(BELFRY.x + 0.2, BELFRY.z, BELFRY.base, 9, 0.3);
  for (const [x, z] of [...PATH_LANTERNS, ...GATE_LANTERNS]) around(x, z, 0.52, 3, 0.22);
  // 마당 군데군데 풀 (길 밖)
  for (let i = 0; i < 90; i++) {
    const x = lerp(-xw + 0.5, xw - 0.5, rnd(i * 4.1 + 300));
    const z = lerp(YARD_Z0 + 0.6, GATE_Z - 1, rnd(i * 6.3 + 301));
    if (Math.abs(x) < PATH_HALF_W + 0.4) continue;
    tuft(b, x, YARD_Y, z, 0.14 + rnd(i * 2.9 + 302) * 0.12, 500 + i);
  }
  // 조약돌 (작은 것만 마당 안에)
  for (let i = 0; i < 22; i++) {
    const x = lerp(-xw + 0.4, xw - 0.4, rnd(i * 3.3 + 400));
    const z = lerp(YARD_Z0 + 0.6, GATE_Z - 0.8, rnd(i * 5.1 + 401));
    if (Math.abs(x) < PATH_HALF_W + 0.3) continue;
    rock(b, x, YARD_Y, z, 0.07 + rnd(i * 1.9 + 402) * 0.08, 0.06 + rnd(i * 2.3 + 403) * 0.06, 410 + i, i % 2 ? COL.rock : COL.rockLight);
  }
  // 담 밑 바위 (개미가 못 가는 담 가)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = lerp(YARD_Z0 + 0.8, GATE_Z - 1, (i + rnd(i * 3 + s)) / 6);
      const r = 0.18 + rnd(i * 5 + s * 7 + 450) * 0.16;
      b.shadeDisc(s * (xw - 0.35), z, r * 2.4, 0.72);
      rock(b, s * (xw - 0.35), YARD_Y, z, r, r * 0.9, 460 + i * 5 + s, i % 2 ? COL.rock : COL.rockDark);
    }
  }
  // 돌탑 (TODO 103: 앞마당 z 50..80 에 맞춰 넓게)
  stonePile(b, -14.6, YARD_Z0 + 3.4, 7, 3);
  stonePile(b, -30.0, YARD_Z0 + 8.3, 5, 5);
  stonePile(b, 14.8, YARD_Z0 + 3.5, 6, 7);
  stonePile(b, 31.0, YARD_Z0 + 19.6, 4, 9);
  // 꽃밭 (연못 옆·범종각 앞)
  flowerBed(b, -21.4, POND.z0 + 1.0, -18.4, POND.z1 - 1.0, [COL.red, COL.yellow, COL.white, 0xff8c3a], 11);
  flowerBed(b, 18.6, BELFRY.z + 5.4, 24.6, BELFRY.z + 8.0, [COL.lotus, COL.violet, COL.white, COL.red], 13);
  // 대나무 (담 밖)
  for (const [x, z, n, seed] of BAMBOO_SPOTS) bamboo(b, x, z, n, seed);
}

/** 시세 전광판 틀 (그림은 장면의 판, TempleScene): 일주문 기둥 앞에 매단 나무 틀 + 단청 띠 + 매다는 쇠 */
function buildTickerFrame(b: Builder) {
  const { y, z, w, h } = TICKER_BOARD;
  const f = 0.14;
  const zb = GATE_Z - 0.4;
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = y - h / 2;
  const y1 = y + h / 2;
  const zf = z - 0.02;
  b.box(x0 - f, y0 - f, zf, x1 + f, y0, zb, COL.wood);
  b.box(x0 - f, y1, zf, x1 + f, y1 + f, zb, COL.wood);
  b.box(x0 - f, y0, zf, x0, y1, zb, COL.wood);
  b.box(x1, y0, zf, x1 + f, y1, zb, COL.wood);
  b.box(x0, y0, z + 0.03, x1, y1, zb, COL.board);
  // 위 틀 앞면 단청 띠 (−z 를 봄)
  b.rectZ(x0 - f, y1 + 0.03, x1 + f, y1 + f - 0.03, zf - 0.003, COL.green);
  stripesX(b, x0 - f, 1, y1 + 0.03, y1 + f - 0.03, zf - 0.005, MEORICHO.slice(0, 5));
  stripesX(b, x1 + f, -1, y1 + 0.03, y1 + f - 0.03, zf - 0.005, MEORICHO.slice(0, 5));
  // 매다는 쇠 (창방 아래로)
  for (const s of [-1, 1]) {
    b.box(s * 2.8 - 0.05, y1 + f, z + 0.05, s * 2.8 + 0.05, 5.62, z + 0.15, COL.rope);
    b.box(s * 2.8 - 0.06, 5.52, z + 0.05, s * 2.8 + 0.06, 5.62, GATE_Z - 0.28, COL.rope);
  }
}

/**
 * 방 앞뜰 (TODO 101 B, 방 기준 좌표): 마루 끝 문턱돌 + 자갈 + 가운데 박석 + 양옆 돌담 (예전 앞마당 첫머리).
 * 갈림길 쪽(z 28)은 열려 있음
 */
function buildForecourt(b: Builder) {
  b.withJitter(0.05, () => b.box(-FLOOR_X, GROUND_Y, FLOOR_Z1, FLOOR_X, 0.004, FLOOR_Z1 + 0.45, COL.stoneLight));
  b.rectZ(-FLOOR_X, -0.06, FLOOR_X, -0.04, FLOOR_Z1 + 0.452, COL.joint);
  for (let k = 1; k < 10; k++) {
    const x = lerp(-FLOOR_X, FLOOR_X, k / 10) + (rnd(k * 5.3) - 0.5) * 1.2;
    b.rectY(x - 0.02, FLOOR_Z1 + 0.01, x + 0.02, FLOOR_Z1 + 0.44, 0.006, COL.joint);
  }
  const xw = FORECOURT.wallX - YARD_WALL_T / 2;
  for (const s of [-1, 1]) stoneWall(b, true, s * FORECOURT.wallX, FORECOURT.z0, FORECOURT.z1, s > 0 ? 23 : 29);
  const z0 = FLOOR_Z1 + 0.45;
  const z1 = FORECOURT.z1;
  const NX = 36;
  const NZ = 10;
  const gx = (i: number) => lerp(-xw, xw, i / NX);
  const gz = (j: number) => lerp(z0, z1, j / NZ);
  const col = (x: number, z: number) => {
    const n = vnoise(x, z, 2.3, 3) * 0.7 + rnd(x * 3.17 + z * 7.31) * 0.3;
    const wall = 1 - smooth(0, 1.4, xw - Math.abs(x));
    return mix(mix(COL.gravelDark, COL.gravelLight, n), COL.moss, Math.min(0.8, wall * 0.6));
  };
  for (let i = 0; i < NX; i++) {
    if (Math.max(Math.abs(gx(i)), Math.abs(gx(i + 1))) < PATH_HALF_W + 0.1) continue;
    for (let j = 0; j < NZ; j++) {
      const P = (ii: number, jj: number): V3 => [gx(ii), YARD_Y, gz(jj)];
      b.quadV(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), col(gx(i), gz(j)), col(gx(i + 1), gz(j)), col(gx(i + 1), gz(j + 1)), col(gx(i), gz(j + 1)));
    }
  }
  const hw = PATH_HALF_W;
  b.box(-hw - 0.12, GROUND_Y, z0, hw + 0.12, -0.012, z1, COL.joint);
  const shades = [COL.stone, COL.stoneLight, 0xbdb7ab, 0xc4beb2];
  let z = z0;
  for (let r = 0; z < z1 - 0.05; r++) {
    const d = Math.min(z1 - z, 0.6 + rnd(r * 7 + 41) * 0.35);
    let x = -hw;
    for (let i = 0; x < hw - 0.05; i++) {
      let w = 0.8 + rnd(r * 13 + i * 5 + 42) * 0.7;
      if (hw - (x + w) < 0.35) w = hw - x;
      slab(b, x + 0.03, z + 0.03, x + w - 0.03, z + d - 0.03, shades[Math.floor(rnd(r * 19 + i * 7 + 43) * shades.length)], r * 31 + i * 7 + 900);
      x += w;
    }
    z += d;
  }
}

/** 앞마당 전부 (세계 좌표): 일주문·석등·담·석탑·연못·범종각·소나무·전광판 틀·풀·땅·길 */
export function buildYardWorld(b: Builder, glow: Builder, lights: V3[]) {
  buildGate(b);
  b.withJitter(0.05, () => {
    for (const [x, z] of GATE_LANTERNS) stoneLantern(b, glow, x, YARD_Y, z, lights);
  });
  buildYardWalls(b);
  buildPagoda(b);
  buildPond(b);
  buildBelfry(b);
  buildPines(b);
  buildTickerFrame(b);
  for (const [x, z] of PATH_LANTERNS) stoneLantern(b, glow, x, YARD_Y, z, lights);
  buildYardPlants(b);
  // 땅은 그늘을 다 모은 뒤에 (TODO 083)
  buildYardGround(b);
  buildPath(b);
}

/**
 * 국내관 수급 알림판 틀 (TODO 111): 다리 둘 + 나무 틀 + 뒤판 + 기와 덮개. 판 가운데 발밑이 원점, 앞면이 +z (장면이 돌려 세움)
 */
export function noticeFrameGeometry(w: number, h: number, bottom: number): THREE.BufferGeometry {
  const b = new Builder(true);
  const hw = w / 2;
  const top = bottom + h;
  const F = 0.12;
  for (const s of [-1, 1]) {
    const x = s * (hw + F);
    b.box(x - 0.1, GROUND_Y, -0.1, x + 0.1, top + 0.12, 0.1, COL.pillar);
    b.box(x - 0.2, GROUND_Y, -0.28, x + 0.2, 0.14, 0.28, COL.stone);
  }
  // 뒤판과 위아래 틀 (그림 판은 앞면 z 0.05)
  b.box(-hw - 0.02, bottom, -0.05, hw + 0.02, top, 0.04, COL.wallWood, true);
  b.box(-hw - 0.02, bottom - F, -0.08, hw + 0.02, bottom, 0.08, COL.wood, true);
  b.box(-hw - 0.02, top, -0.08, hw + 0.02, top + F, 0.08, COL.wood, true);
  // 기와 덮개 (두 단)
  b.box(-hw - 0.45, top + F, -0.32, hw + 0.45, top + F + 0.1, 0.32, COL.tileA, true);
  b.box(-hw - 0.35, top + F + 0.1, -0.18, hw + 0.35, top + F + 0.2, 0.18, COL.tileB);
  b.box(-hw - 0.38, top + F + 0.2, -0.07, hw + 0.38, top + F + 0.3, 0.07, COL.ridge);
  return b.build();
}

/** 정적인 사찰 전부: lit(빛 받음) + glow(스스로 빛남) */
export function buildTemple(L: HallLayout): TempleDecor {
  const b = new Builder(true);
  const glow = new Builder();
  b.jitter = 0.035;
  // 땅 그늘 (TODO 083): 바닥·판석은 맨 나중에 만들어 그늘을 받는다
  b.shade(-L.altarHalfW, L.altarBackZ, L.altarHalfW, L.altarFrontZ + 0.6, 0.9, 0.7);
  b.shade(-FLOOR_X, L.wallFrontZ - 0.1, FLOOR_X, L.wallFrontZ, 1.3, 0.74);
  for (const s of [-1, 1]) {
    b.shade(s * FLOOR_X - 0.05, COR_Z0 - 0.4, s * FLOOR_X + 0.05, COR_Z1 + 0.4, 0.8, 0.8);
    b.shadeDisc(s * (L.altarHalfW - 0.55), L.altarFrontZ - 0.6, 0.8, 0.6, L.altarTop + 0.005);
  }
  b.withJitter(0.06, () => buildAltar(b, L));
  buildScreenFrames(b, L);
  const plaque = buildHall(b, glow, L);
  buildCorridors(b);
  const lights: V3[] = [];
  b.withJitter(0.05, () => {
    for (const s of [-1, 1]) stoneLantern(b, glow, s * 15.9, GROUND_Y, L.altarFrontZ - 0.9, lights);
  });
  buildForecourt(b);
  const smoke = [-1, 1].map((s) => burner(b, glow, s * (L.altarHalfW - 0.55), L.altarTop, L.altarFrontZ - 0.6));
  const lanterns = buildLanternLines(b);
  buildFloor(b, L);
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

/** low: 이 각도 범위(rad)는 산을 낮게 (TODO 101 B: 미국관 뒤 스카이라인 자리) */
export function backdropGeometry(low?: readonly [number, number]): Backdrop {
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
      const flat = low && a >= low[0] - 0.15 && a <= low[1] + 0.15 ? 0.25 : 1;
      const hh = flat * base + flat * amp * (0.45 * rnd(seed + (i % n)) + 0.35 * Math.abs(Math.sin(a * 3 + seed)) + 0.2 * rnd(seed * 3 + (i % n)));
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

export const BOARD_UP = '#ff6b6b';
export const BOARD_DOWN = '#6ea8ff';
export const BOARD_INK = '#f7f1e3';
export const BOARD_BG = '#17110d';
export const BOARD_EDGE = '#b8913f';
export const BOARD_MUTED = '#d9bf7a';
export const BOARD_FONT = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
export const boardColor = (sign: 'up' | 'down' | 'zero') => (sign === 'up' ? BOARD_UP : sign === 'down' ? BOARD_DOWN : BOARD_INK);

/** 글 한 조각을 폭 안에 맞춰 그림 (넘치면 글자 크기를 줄임) */
export function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight: number, color: string, maxW: number) {
  ctx.font = `${weight} ${size}px ${BOARD_FONT}`;
  const w = ctx.measureText(text).width;
  if (w > maxW) ctx.font = `${weight} ${Math.max(10, Math.floor((size * maxW) / w))}px ${BOARD_FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/**
 * 창호 위 시세판 그림 (TODO 091 → 114): 창호 3짝을 꽉 채우는 불투명 판.
 * 같은 폭의 세로 칸마다 지수 이름 · 값 · 등락 폭 · 등락률을 크게.
 */
export function flowSignTexture(board: FlowBoard | null, aspect = 2): THREE.CanvasTexture {
  const W = 1200;
  const H = Math.max(300, Math.round(W / Math.max(0.5, aspect)));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  // 판: 짙은 바탕 + 금빛 테 (뒤 격자·빛이 비치지 않게 꽉 채움)
  ctx.fillStyle = BOARD_BG;
  ctx.fillRect(0, 0, W, H);
  const B = Math.round(W * 0.012);
  ctx.strokeStyle = BOARD_EDGE;
  ctx.lineWidth = B;
  ctx.strokeRect(B, B, W - B * 2, H - B * 2);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const PAD = W * 0.05;
  const inner = W - PAD * 2;
  if (!board || !flowBoardHasContent(board)) {
    fitText(ctx, '불러오는 중…', W / 2, H / 2, Math.round(H * 0.1), 600, BOARD_MUTED, inner);
  } else {
    const n = board.indices.length;
    const colW = inner / n;
    board.indices.forEach((q, k) => {
      const cx = PAD + colW * (k + 0.5);
      const maxW = colW * 0.9;
      if (k > 0) {
        ctx.fillStyle = BOARD_EDGE;
        ctx.fillRect(PAD + colW * k - B / 4, H * 0.12, Math.max(2, B / 2), H * 0.76);
      }
      fitText(ctx, q.label, cx, H * 0.2, Math.round(H * 0.17), 800, BOARD_MUTED, maxW);
      if (q.value === undefined) {
        fitText(ctx, q.message ?? '', cx, H * 0.55, Math.round(H * 0.09), 600, BOARD_MUTED, maxW);
        return;
      }
      fitText(ctx, q.value, cx, H * 0.46, Math.round(H * 0.22), 800, BOARD_INK, maxW);
      if (q.diff) fitText(ctx, q.diff, cx, H * 0.67, Math.round(H * 0.11), 700, boardColor(q.sign), maxW);
      if (q.pct) fitText(ctx, q.pct, cx, H * 0.83, Math.round(H * 0.14), 800, boardColor(q.sign), maxW);
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
