// 주식 기도원 세계 꾸밈 (TODO 101 B → 103): 방 둘 사이를 잇는 곳 — 지표 회랑(20 m, 벽기둥 + 판 자리 16 + 외쪽 지붕), 갈림길(박석 띠·돌담·이정표), 방 옆 정원·자유의 여신상,
// 순간이동 발판(빛나는 돌 발판 + 한글 표지), 세계 바닥. 방(templeDecor / templeDecorUs)·앞마당(templeDecor.buildYardWorld)은 따로.
// 072 의 원칙 그대로: 움직이지 않는 것은 빛 받는 덩어리(lit)·스스로 빛나는 덩어리(glow)에 합친다.
// 발판 빛은 따로 한 덩어리(padGlow: 테마 색을 곱하지 않고 숨쉬듯 밝기만 바꿈), 표지 글은 그림 한 장(아틀라스)을 쓰는 한 덩어리.
// 기하 함수는 three·DOM 없이 시험에서 바로 부른다 (그림 함수만 캔버스를 씀).
import * as THREE from 'three';
import { Builder, COL, GROUND_Y, MEORICHO, flowerBed, lerp, makse, mix, pillar, rafterEnd, rnd, slab, stonePile, stoneWall, tileGrid, tone, tuft, vnoise, type V3 } from './templeDecor.ts';
import { buildLiberty } from './templeDecorUs.ts';
import {
  COR,
  COR_PILLAR_Z,
  CROSS_M,
  CROSS_NORTH_WALL_X,
  FIRE_ICE,
  GARDENS,
  LIBERTY,
  PANEL_SLOTS,
  SIGNPOST,
  TP_PADS,
  YARD_WALL_T,
  YARD_Y,
  gardenFarX,
  gardenZ0,
  type TpDest,
} from './templeWorld.ts';

/** 발판 빛 색 (목적지마다) */
export const PAD_COLORS: Record<TpDest, number> = {
  kr_room: 0xffb35c,
  us_room: 0x7fb0ff,
  cross: 0x8fe3bf,
  yard: 0xf2e6c8,
};

export interface WorldDecor {
  lit: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  /** 발판 빛 (따로: 밝기만 숨쉬듯) */
  padGlow: THREE.BufferGeometry;
  /** 밤에 은은히 빛나는 점 */
  lights: V3[];
}

/**
 * 회랑 한쪽 (s = −1 서쪽, 1 동쪽, TODO 103): 흰 벽 + 벽기둥(판 사이) + 벽에서 안쪽으로 내민 외쪽 기와지붕.
 * 기둥 머리에서 내민 보·까치발이 안쪽 도리를 받치고, 처마 밑은 연등천장. 지붕 밑 바닥은 마루, 가운데는 하늘이 보이는 마당
 */
function cloister(b: Builder, s: 1 | -1) {
  const X = (a: number, c: number): [number, number] => [Math.min(a, c), Math.max(a, c)];
  const xp = s * COR.pillarX;
  const xw = s * (COR.wallX - COR.wallT / 2); // 벽 안쪽 면
  const xwo = s * (COR.wallX + COR.wallT / 2); // 벽 바깥 면
  const xd = s * (COR.eaveIn + 0.55); // 안쪽 도리
  const z0 = COR.z0;
  const z1 = COR.z1;
  const za = z0 - 0.5;
  const zb = z1 + 0.5;
  const yc = COR.beamY + 0.42; // 천장 아래 면
  // 지붕 밑 그늘
  const [ox0, ox1] = X(s * (COR.eaveIn - 0.2), xw);
  b.occlude(ox0, 2.4, za, ox1, 5.6, zb, 1.2, 0.8);
  // 지붕 밑 마루 (처마 끝 ~ 벽): 널 띠 (길게 깐 널, 0.9 m)
  const [fx0, fx1] = X(s * (COR.eaveIn - 0.1), xw);
  b.box(fx0, GROUND_Y, z0, fx1, -0.004, z1, COL.plankGap);
  const PL = [COL.plankA, COL.plankB, COL.plankC, COL.plankD];
  b.withJitter(0.03, () => {
    for (let k = 0; z0 + k * 0.9 < z1; k++) {
      const pa = z0 + k * 0.9 + 0.012;
      const pb = Math.min(z1, z0 + (k + 1) * 0.9) - 0.012;
      b.rectY(fx0 + 0.02, pa, fx1 - 0.02, pb, 0, PL[Math.floor(rnd(k * 7 + s * 3 + 11) * 4)]);
    }
  });
  // 흰 벽 + 아래·가운데 나무 띠 (안쪽 면)
  const [wx0, wx1] = X(xw, xwo);
  b.box(wx0, GROUND_Y, z0, wx1, COR.wallTop, z1, COL.plaster);
  const [lx0, lx1] = X(xw - s * 0.03, xwo + s * 0.03);
  b.box(lx0, GROUND_Y, z0, lx1, 0.55, z1, COL.wood);
  b.box(lx0, 3.95, z0, lx1, 4.12, z1, COL.wood);
  // 벽기둥 + 주춧돌 + 머리 띠 + 내민 보 + 까치발
  for (const z of COR_PILLAR_Z) {
    b.lathe(xp, z, [[0.46, -0.02], [0.44, 0.08], [0.33, 0.13], [0, 0.13]], 10, COL.stoneLight);
    pillar(b, xp, 0.13, z, COR.pillarR, COR.beamY - 0.13, COL.pillar, 10);
    b.prism(xp, COR.beamY - 0.35, z, COR.pillarR - 0.02, COR.pillarR - 0.03, 0.28, 10, COL.green);
    const [hx0, hx1] = X(xd - s * 0.25, xp);
    b.box(hx0, COR.beamY - 0.05, z - 0.14, hx1, COR.beamY + 0.3, z + 0.14, COL.green);
    b.beam([xp - s * 0.2, COR.beamY - 1.25, z], [s * (COR.eaveIn + 1.3), COR.beamY - 0.05, z], 0.14, 0.14, COL.wood);
  }
  // 안쪽 도리 + 단청 (마당 쪽 면)
  const [dx0, dx1] = X(xd - s * 0.2, xd + s * 0.2);
  b.box(dx0, COR.beamY, za + 0.3, dx1, yc, zb - 0.3, COL.green);
  const faceX = xd - s * 0.203;
  for (const z of COR_PILLAR_Z) {
    let p = z - 0.5;
    for (const [w, c] of MEORICHO.slice(0, 7)) {
      b.rectX(p, COR.beamY + 0.04, p + w * 0.75, yc - 0.04, faceX, c);
      p += w * 0.75;
    }
  }
  // 연등천장: 받침 + 흰 회벽 + 초록 서까래 (0.6 m 마다)
  const [tx0, tx1] = X(s * (COR.eaveIn + 0.1), xw);
  b.box(tx0, yc, za + 0.3, tx1, yc + 0.16, zb - 0.3, COL.greenDark);
  b.box(tx0, yc - 0.015, za + 0.3, tx1, yc, zb - 0.3, COL.plaster);
  for (let z = za + 0.55; z < zb - 0.4; z += 0.6) b.box(tx0, yc - 0.09, z - 0.06, tx1, yc - 0.015, z + 0.06, COL.green);
  // 외쪽 지붕: 안쪽 처마 → 용마루(벽 위) → 바깥 처마 (짧게)
  const ridgeX = s * COR.ridgeX;
  const eIn = s * COR.eaveIn;
  const eOut = s * COR.eaveOut;
  const ZC = 56;
  const lift = (t: number) => 0.3 * Math.pow(Math.abs(t * 2 - 1), 4);
  for (const ex of [eIn, eOut]) {
    const inner = ex === eIn;
    const eY = inner ? COR.eaveY : COR.eaveOutY;
    const roof = (t: number, v: number): V3 => {
      const ey = eY + lift(t);
      return [lerp(ex, ridgeX, v), ey + (COR.ridgeY - ey) * Math.pow(v, 1.3), lerp(za, zb, t)];
    };
    if (inner) {
      tileGrid(b, 48, 3, roof, 0.09, s + 31);
      makse(b, 48, roof, 0.09);
    } else {
      b.grid(
        ZC,
        1,
        (i, j) => roof(i / ZC, j),
        (i) => (i % 2 ? COL.tileA : COL.tileB),
      );
    }
    // 처마 밑 (안쪽은 천장 끝까지, 바깥은 벽 위 끝까지)
    b.grid(
      ZC,
      1,
      (i, j) => {
        const t = i / ZC;
        return j === 0 ? [ex, eY + lift(t) - 0.2, lerp(za, zb, t)] : inner ? [s * (COR.eaveIn + 0.1), yc + 0.16, lerp(za, zb, t)] : [xwo, COR.wallTop, lerp(za, zb, t)];
      },
      (i) => tone(i % 2 ? COL.green : COL.greenDark, 0.8),
    );
    for (let i = 0; i < ZC; i++) {
      const t0 = i / ZC;
      const t1 = (i + 1) / ZC;
      const y0 = eY + lift(t0);
      const y1 = eY + lift(t1);
      const q0 = lerp(za, zb, t0);
      const q1 = lerp(za, zb, t1);
      b.quad([ex, y0 - 0.2, q0], [ex, y1 - 0.2, q1], [ex, y1, q1], [ex, y0, q0], COL.green);
      if (inner && i % 2 === 0) rafterEnd(b, [ex - s * 0.01, y0 - 0.1, (q0 + q1) / 2], [-s, 0, 0], 0.065, i / 2);
    }
  }
  const [rx0, rx1] = X(ridgeX - 0.26, ridgeX + 0.26);
  b.box(rx0, COR.ridgeY - 0.1, za, rx1, COR.ridgeY + 0.3, zb, COL.ridge);
  b.box(rx0 - 0.005, COR.ridgeY + 0.06, za, rx1 + 0.005, COR.ridgeY + 0.17, zb, COL.mortar);
  // 박공 (양 끝): 천장 끝 ~ 벽 바깥 ~ 용마루, 바깥 처마 쪽
  for (const z of [za + 0.3, zb - 0.3]) {
    b.tri([s * (COR.eaveIn + 0.1), yc + 0.16, z], [xwo, yc + 0.16, z], [ridgeX, COR.ridgeY - 0.1, z], COL.wood);
    b.tri([xwo, yc + 0.16, z], [eOut, COR.eaveOutY - 0.2, z], [ridgeX, COR.ridgeY - 0.1, z], COL.wood);
  }
}

/** 지표 판 자리 (C 단계에서 판 그림을 끼움): 나무 틀 + 단청 윗띠 + 비어 있는 짙은 바탕 */
function panelFrames(b: Builder) {
  const f = 0.1;
  for (const p of PANEL_SLOTS) {
    const xb = p.x - p.nx * 0.03; // 벽 쪽
    const xf = p.x + p.nx * 0.05; // 틀 앞
    const X = (a: number, c: number): [number, number] => [Math.min(a, c), Math.max(a, c)];
    const [x0, x1] = X(xb, xf);
    const y0 = p.y - p.h / 2;
    const y1 = p.y + p.h / 2;
    const zl = p.z - p.w / 2;
    const zr = p.z + p.w / 2;
    b.box(x0, y0 - f, zl - f, x1, y0, zr + f, COL.wood);
    b.box(x0, y1, zl - f, x1, y1 + f, zr + f, COL.wood);
    b.box(x0, y0, zl - f, x1, y1, zl, COL.wood);
    b.box(x0, y0, zr, x1, y1, zr + f, COL.wood);
    b.rectX(zl - f, y1 + 0.02, zr + f, y1 + f - 0.02, xf + p.nx * 0.003, COL.green);
    b.rectX(zl, y0, zr, y1, p.x - p.nx * 0.01, COL.board);
  }
}

/** 자갈 띠 (꼭짓점 색 잡음): x0..x1 × z0..z1 을 nx × nz 칸으로 */
function gravel(b: Builder, x0: number, x1: number, z0: number, z1: number, nx: number, nz: number, seed: number, skip?: (qa: number, qb: number) => boolean) {
  const col = (x: number, z: number) => {
    const n = vnoise(x, z, 2.6, seed) * 0.7 + rnd(x * 2.7 + z * 5.3) * 0.3;
    return mix(COL.gravelDark, COL.gravelLight, n);
  };
  for (let i = 0; i < nx; i++) {
    const xa = lerp(x0, x1, i / nx);
    const xb = lerp(x0, x1, (i + 1) / nx);
    for (let j = 0; j < nz; j++) {
      const qa = lerp(z0, z1, j / nz);
      const qb = lerp(z0, z1, (j + 1) / nz);
      if (skip?.(qa, qb)) continue;
      b.quadV([xa, YARD_Y, qa], [xb, YARD_Y, qa], [xb, YARD_Y, qb], [xa, YARD_Y, qb], col(xa, qa), col(xb, qa), col(xb, qb), col(xa, qb));
    }
  }
}

/** 박석 깐 띠: alongZ 면 z 방향으로 줄을 이어 (u = z, v = x), 아니면 x 방향으로. 판석 길이 d0..d0+dv, 폭 w0..w0+wv */
function pavedStrip(b: Builder, alongZ: boolean, u0: number, u1: number, v0: number, v1: number, d0: number, dv: number, w0: number, wv: number, seed: number) {
  if (alongZ) b.box(v0 - 0.05, GROUND_Y, u0, v1 + 0.05, -0.012, u1, COL.joint);
  else b.box(u0, GROUND_Y, v0 - 0.08, u1, -0.012, v1 + 0.08, COL.joint);
  const shades = [COL.stone, COL.stoneLight, 0xbdb7ab, 0xc4beb2];
  let u = u0;
  for (let r = 0; u < u1 - 0.05; r++) {
    const d = Math.min(u1 - u, d0 + rnd(r * 7 + seed) * dv);
    let v = v0;
    for (let i = 0; v < v1 - 0.05; i++) {
      let w = w0 + rnd(r * 13 + i * 5 + seed + 1) * wv;
      if (v1 - (v + w) < 0.45) w = v1 - v;
      const c = shades[Math.floor(rnd(r * 19 + i * 7 + seed + 2) * shades.length)];
      if (alongZ) slab(b, v + 0.03, u + 0.03, v + w - 0.03, u + d - 0.03, c, r * 37 + i * 11 + seed * 10);
      else slab(b, u + 0.03, v + 0.03, u + d - 0.03, v + w - 0.03, c, r * 41 + i * 13 + seed * 10);
      v += w;
    }
    u += d;
  }
}

/** 회랑 가운데 박석 길 반폭 (m) */
export const COR_PATH_HALF_W = 3;

/** 회랑 마당 (TODO 103): 가운데 박석 길 (6 m) + 양옆 자갈 (지붕 밑 마루까지), 하늘이 보이는 빈 곳 */
function corridorPath(b: Builder) {
  const hw = COR_PATH_HALF_W;
  pavedStrip(b, true, COR.z0, COR.z1, -hw, hw, 0.8, 0.4, 1.1, 0.9, 300);
  for (const s of [-1, 1]) {
    const a = s * (hw + 0.05);
    const c = s * (COR.eaveIn - 0.1);
    gravel(b, Math.min(a, c), Math.max(a, c), COR.z0, COR.z1, 4, 40, s > 0 ? 9 : 11);
  }
}

/**
 * 갈림길 (16 m): 자갈 띠 + 가운데 박석 길 + 담 (남쪽: 회랑 입구만 열림, 양 끝, 두 방 안쪽 정원 사이 북쪽) + 정원 담 + 이정표 기둥.
 * 담은 길어서 돌을 크게 (coarse)
 */
function crossroad(b: Builder) {
  const x1 = CROSS_M.x;
  const z0 = CROSS_M.z0;
  const z1 = CROSS_M.z1;
  const T = YARD_WALL_T;
  const gz0 = gardenZ0();
  for (const s of [-1, 1] as const) {
    const a = s * (COR.wallX + COR.wallT / 2);
    const c = s * (x1 + T / 2);
    stoneWall(b, false, z1 + T / 2, Math.min(a, c), Math.max(a, c), s > 0 ? 41 : 43, true);
    // 양 끝 담: 바깥 정원 북쪽 끝부터 갈림길 남쪽 담까지
    stoneWall(b, true, s * (x1 + T / 2), gz0 - T, z1 + T, s > 0 ? 45 : 47, true);
  }
  stoneWall(b, false, z0 - T / 2, -CROSS_NORTH_WALL_X - T, CROSS_NORTH_WALL_X + T, 49, true);
  // 정원: 북쪽 담, 안쪽 정원은 두 방 사이 쪽 담 (바깥 정원은 갈림길 끝 담이 이어짐)
  GARDENS.forEach((g, k) => {
    const gx0 = g.rect.x0 / 100;
    const gx1 = g.rect.x1 / 100;
    const far = gardenFarX(g);
    const out = Math.sign(far - (gx0 + gx1) / 2); // 정원 밖 쪽
    stoneWall(b, false, gz0 - T / 2, Math.min(gx0, far + out * T), Math.max(gx1, far + out * T), 61 + k * 2, true);
    if (g.inner) stoneWall(b, true, far + out * (T / 2), gz0 - T, z0, 71 + k * 2, true);
  });
  // 자갈 띠 + 박석 길 (긴 띠: 판석 크게)
  const PH = 2.0;
  const zc = (z0 + z1) / 2;
  gravel(b, -x1, x1, z0, z1, 96, 8, 7, (qa, qb) => qa >= zc - PH - 0.01 && qb <= zc + PH + 0.01);
  pavedStrip(b, false, -x1, x1, zc - PH, zc + PH, 1.4, 0.6, 1.2, 0.8, 500);
  // 이정표 기둥 (판 글은 표지 덩어리)
  const sp = SIGNPOST;
  b.box(sp.x - 0.45, GROUND_Y, sp.z - 0.45, sp.x + 0.45, 0.18, sp.z + 0.45, COL.stone);
  b.box(sp.x - SIGNPOST_HALF, 0.18, sp.z - SIGNPOST_HALF, sp.x + SIGNPOST_HALF, SIGNPOST_TOP, sp.z + SIGNPOST_HALF, COL.log);
  b.prism(sp.x, SIGNPOST_TOP, sp.z, 0.24, 0.02, 0.28, 4, COL.ridge);
  // 불과 얼음 받침돌 (TODO 115): 팔각 두 단 + 넓은 윗돌
  const fi = FIRE_ICE;
  for (const p of [fi.fire, fi.ice]) {
    b.prism(p.x, GROUND_Y, p.z, fi.r, fi.r * 0.96, 0.14 - GROUND_Y, 8, COL.stone);
    b.prism(p.x, 0.14, p.z, fi.r * 0.88, fi.r * 0.84, fi.baseH - 0.28, 8, COL.stone);
    b.prism(p.x, fi.baseH - 0.14, p.z, fi.r * 0.98, fi.r * 0.92, 0.14, 8, COL.stoneLight);
  }
}

/** 방 옆 정원 (TODO 103): 풀밭 + 꽃밭 + 돌탑 + 풀 포기 (개미는 꽃밭·풀 위로 그냥 지나감). 미국관 안쪽 정원은 여신상 자리를 비움 */
function gardens(b: Builder) {
  const gz0 = gardenZ0();
  GARDENS.forEach((g, k) => {
    const x0 = g.rect.x0 / 100;
    const x1 = g.rect.x1 / 100;
    const z1 = g.rect.z1 / 100;
    const NX = 5;
    const NZ = 6;
    const col = (x: number, z: number) => mix(COL.moss, COL.grass, vnoise(x, z, 1.8, 20 + k) * 0.8 + rnd(x * 3.1 + z * 1.7) * 0.2);
    const gy = YARD_Y + 0.004;
    for (let i = 0; i < NX; i++) {
      const xa = lerp(x0, x1, i / NX);
      const xb = lerp(x0, x1, (i + 1) / NX);
      for (let j = 0; j < NZ; j++) {
        const qa = lerp(gz0, z1, j / NZ);
        const qb = lerp(gz0, z1, (j + 1) / NZ);
        b.quadV([xa, gy, qa], [xb, gy, qa], [xb, gy, qb], [xa, gy, qb], col(xa, qa), col(xb, qa), col(xb, qb), col(xa, qb));
      }
    }
    const statue = g.room === 'us' && g.inner;
    const cx = (x0 + x1) / 2;
    if (statue) {
      // 여신상 앞(남쪽) 작은 꽃밭 둘
      flowerBed(b, LIBERTY.x - 2.6, z1 - 2.6, LIBERTY.x - 0.6, z1 - 1.2, [COL.red, COL.white, 0x4f8fe8], 81);
      flowerBed(b, LIBERTY.x + 0.6, z1 - 2.6, LIBERTY.x + 2.6, z1 - 1.2, [COL.red, COL.white, 0x4f8fe8], 83);
    } else {
      const pal = g.room === 'kr' ? [COL.red, COL.yellow, COL.white, 0xff8c3a] : [COL.lotus, COL.violet, COL.white, COL.red];
      flowerBed(b, cx - 1.6, gz0 + 1.2, cx + 1.6, gz0 + 3.4, pal, 85 + k * 2);
      stonePile(b, cx + (g.inner ? 2.2 : -2.2), z1 - 2.4, 5, 90 + k);
    }
    for (let i = 0; i < 10; i++) {
      const tx = lerp(x0 + 0.4, x1 - 0.4, rnd(k * 17 + i * 3.1));
      const tz = lerp(gz0 + 0.4, z1 - 0.4, rnd(k * 19 + i * 4.7));
      if (statue && Math.abs(tx - LIBERTY.x) < LIBERTY.base + 0.3 && Math.abs(tz - LIBERTY.z) < LIBERTY.base + 0.3) continue;
      tuft(b, tx, YARD_Y, tz, 0.2 + rnd(k * 23 + i) * 0.14, 900 + k * 20 + i);
    }
  });
}

/** 발판 (2 m × 2 m): 다듬은 돌 + 테두리 돌, 빛: 가운데 원 + 바깥 고리 + 네 귀 점 (padGlow) */
function pads(b: Builder, glow: Builder, lights: V3[]) {
  for (const p of TP_PADS) {
    const x0 = p.rect.x0 / 100;
    const x1 = p.rect.x1 / 100;
    const z0 = p.rect.z0 / 100;
    const z1 = p.rect.z1 / 100;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const c = PAD_COLORS[p.to];
    b.shade(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, 0.6, 0.8, YARD_Y);
    b.box(x0 - 0.12, GROUND_Y, z0 - 0.12, x1 + 0.12, 0.012, z1 + 0.12, COL.stoneDark);
    b.box(x0, 0.012, z0, x1, 0.03, z1, COL.stoneLight);
    // 빛: 바깥 고리 (조각 32) + 안쪽 원판 + 네 귀
    const R0 = 0.78;
    const R1 = 0.9;
    const N = 32;
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * Math.PI * 2;
      const a1 = ((k + 1) / N) * Math.PI * 2;
      const P = (a: number, r: number): V3 => [cx + Math.cos(a) * r, 0.034, cz + Math.sin(a) * r];
      glow.quad(P(a0, R0), P(a1, R0), P(a1, R1), P(a0, R1), c);
    }
    glow.disc([cx, 0.033, cz], [0, 1, 0], 0.42, 16, tone(c, 0.55), c);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) glow.rectY(cx + sx * 0.82 - 0.07, cz + sz * 0.82 - 0.07, cx + sx * 0.82 + 0.07, cz + sz * 0.82 + 0.07, 0.034, c);
    lights.push([cx, 0.5, cz]);
  }
}

/** 표지 판 받침 (lit 덩어리): 발판 표지는 판 양 끝 바깥 다리 둘, 이정표 판은 큰 기둥에 두른 띠 (TODO 105: 기둥이 글을 뚫지 않게) */
function signPosts(b: Builder) {
  for (const m of signMounts()) b.box(m.x0, m.y0, m.z0, m.x1, m.y1, m.z1, m.stone ? COL.stone : COL.log);
}

/** 상자 (m, 세계 좌표) */
export interface MountBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  stone: boolean;
}

/** 표지 받침 상자 목록 (다리·받침돌·기둥 띠). 테스트가 판 글 칸과 겹치지 않는지 봄 */
export function signMounts(): MountBox[] {
  const out: MountBox[] = [];
  const sp = SIGNPOST;
  for (const s of signBoards()) {
    const [rx, rz] = signAxes(s.face);
    const top = s.y + s.h / 2 + SIGN_RIM;
    if (s.mount === 'legs') {
      // 다리 둘: 판 몸통 양 끝 바로 바깥
      const off = s.w / 2 + SIGN_RIM + LEG_HALF;
      for (const k of [-1, 1]) {
        const lx = s.x + rx * off * k;
        const lz = s.z + rz * off * k;
        out.push({ x0: lx - LEG_HALF, y0: GROUND_Y, z0: lz - LEG_HALF, x1: lx + LEG_HALF, y1: top + 0.05, z1: lz + LEG_HALF, stone: false });
        out.push({ x0: lx - 0.16, y0: GROUND_Y, z0: lz - 0.16, x1: lx + 0.16, y1: 0.1, z1: lz + 0.16, stone: true });
      }
    } else {
      // 큰 기둥에 두른 띠 둘 (판 위·아래 끝). 옆 판은 기둥 옆면까지, 앞 판은 판 몸통 뒷면까지
      const bottom = s.y - s.h / 2 - SIGN_RIM;
      const cw = SIGNPOST_HALF + 0.02;
      const front = s.z > sp.z + SIGNPOST_HALF ? s.z - SIGN_FACE_OFF - 0.005 : sp.z + cw;
      for (const y of [top - 0.12, bottom + 0.02]) {
        out.push({ x0: sp.x - cw, y0: y, z0: sp.z - cw, x1: sp.x + cw, y1: y + 0.1, z1: front, stone: false });
      }
    }
  }
  return out;
}

/** 세계 바닥 + 회랑 + 갈림길 + 발판 + 표지 기둥 */
export function buildWorldDecor(): WorldDecor {
  const b = new Builder(true);
  const glow = new Builder();
  const padGlow = new Builder();
  b.jitter = 0.035;
  const lights: V3[] = [];
  // 회랑 벽 밑 땅 그늘
  for (const s of [-1, 1]) b.shade(s * COR.pillarX - 0.4, COR.z0, s * COR.pillarX + 0.4, COR.z1, 0.7, 0.8, 0);
  cloister(b, 1);
  cloister(b, -1);
  b.foot = false;
  panelFrames(b);
  b.foot = true;
  signPosts(b);
  pads(b, padGlow, lights);
  buildLiberty(b, glow, lights);
  crossroad(b);
  gardens(b);
  corridorPath(b);
  // 세계 바닥 (먼 데까지 자갈)
  b.rectY(-200, -200, 200, 200, GROUND_Y, COL.gravel);
  return { lit: b.build(), glow: glow.build(), padGlow: padGlow.build(), lights };
}

// ───────── 표지 판 (글은 그림 한 장) ─────────
/** 표지 하나: 가운데·크기·보는 방향, 그림 칸 번호 */
export interface SignBoard {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  face: 'x+' | 'x-' | 'z+' | 'z-';
  cell: number;
  /** legs: 발판 표지 (다리 둘), post: 갈림길 이정표 기둥에 매닮 */
  mount: 'legs' | 'post';
}

/** 판의 오른쪽 방향·앞 방향 (보는 쪽에서 볼 때) */
function signAxes(face: SignBoard['face']): [number, number, number, number] {
  return face === 'z+' ? [1, 0, 0, 1] : face === 'z-' ? [-1, 0, 0, -1] : face === 'x+' ? [0, -1, 1, 0] : [0, 1, -1, 0];
}

/** 글 면은 판 가운데에서 ±SIGN_FACE_OFF (m), 나무 몸통은 ±SIGN_BODY_HALF, 글 면 둘레로 SIGN_RIM 만큼 더 큼 (TODO 105) */
const SIGN_FACE_OFF = 0.03;
const SIGN_BODY_HALF = 0.02;
const SIGN_RIM = 0.05;
/** 발판 표지 다리 반폭 (m) */
const LEG_HALF = 0.06;
/** 몸통 칸 (그림의 남는 칸, 나무 색 한 가지) */
const SIGN_BODY_CELL = 7;

/** 표지 글 (칸 순서) */
export const SIGN_TEXTS: readonly string[] = ['국내관', '미국관', '갈림길', '앞마당으로', '← 국내관', '미국관 →', '↓ 회랑 · 앞마당'];
const SIGN_CELL_W = 1024;
const SIGN_CELL_H = 256;
/** 이정표 기둥 반폭·높이 (m): 판은 기둥 옆·앞에 붙어 기둥이 글을 뚫지 않게 */
const SIGNPOST_HALF = 0.13;
/** TODO 105: 판을 키우며 3.8 → 4.2 (위 화살표 판 위 끝 3.9) */
const SIGNPOST_TOP = 4.2;
const SIGN_COLS = 2;
const SIGN_ROWS = 4;

/** 발판마다 하나 + 이정표 판 셋 */
export function signBoards(): SignBoard[] {
  const out: SignBoard[] = [];
  const cellOf: Record<string, number> = { 국내관: 0, 미국관: 1, 갈림길: 2, 앞마당으로: 3 };
  for (const p of TP_PADS) {
    const cx = (p.rect.x0 + p.rect.x1) / 200;
    const cz = (p.rect.z0 + p.rect.z1) / 200;
    // 판은 발판 바깥 (보는 쪽의 반대편 가장자리 1.6 m)
    const d = 1.6;
    const [x, z] = p.face === 'z+' ? [cx, cz - d] : p.face === 'z-' ? [cx, cz + d] : p.face === 'x+' ? [cx - d, cz] : [cx + d, cz];
    // 낮은 표지 (위 끝 약 1.2 m): 입장 자리 뒤 카메라와 개미 사이를 가리지 않게. TODO 105: 1.7 × 0.425 → 2.3 × 0.575
    out.push({ x, y: 0.8, z, w: 2.3, h: 0.575, face: p.face, cell: cellOf[p.label] ?? 0, mount: 'legs' });
  }
  const sp = SIGNPOST;
  // 화살표 판 둘: 기둥 왼쪽·오른쪽에 붙임 (몸통 안쪽 끝이 기둥 옆면 바로 바깥). 아래 판: 기둥 앞에 붙임 (뒷면이 기둥 앞면보다 앞)
  // TODO 105: 판 약 1.3 배 (화살표 2.4 × 0.6 → 3.2 × 0.8, 아래 2.8 × 0.7 → 3.6 × 0.9), 높이는 서로 안 겹치게 다시 잡음
  const aw = 3.2;
  const side = SIGNPOST_HALF + 0.02 + SIGN_RIM + aw / 2;
  out.push({ x: sp.x - side, y: 3.45, z: sp.z, w: aw, h: 0.8, face: 'z+', cell: 4, mount: 'post' });
  out.push({ x: sp.x + side, y: 2.55, z: sp.z, w: aw, h: 0.8, face: 'z+', cell: 5, mount: 'post' });
  out.push({ x: sp.x, y: 1.55, z: sp.z + SIGNPOST_HALF + 0.06, w: 3.6, h: 0.9, face: 'z+', cell: 6, mount: 'post' });
  return out;
}

/**
 * 판 나무 몸통 (TODO 105): 글 면보다 SIGN_RIM 만큼 크고 글 면 사이에 들어가는 얇은 상자 6면, 그림의 몸통 칸 한 색.
 * 글 면과 같은 덩어리라 소품 흐리기에 걸리지 않음 (글만 남고 몸통만 흐려지는 일 없음)
 */
function signBody(pos: number[], uv: number[], s: SignBoard, rx: number, rz: number, nx: number, nz: number) {
  const u = ((SIGN_BODY_CELL % SIGN_COLS) + 0.5) / SIGN_COLS;
  const v = 1 - (Math.floor(SIGN_BODY_CELL / SIGN_COLS) + 0.5) / SIGN_ROWS;
  const hw = s.w / 2 + SIGN_RIM;
  const hh = s.h / 2 + SIGN_RIM;
  const hd = SIGN_BODY_HALF;
  const R: V3 = [rx, 0, rz];
  const U: V3 = [0, 1, 0];
  const N: V3 = [nx, 0, nz];
  const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
  // 면 하나: 가운데 c, 오른쪽 r, 위 up (r × up = 바깥 방향 → 바깥에서 볼 때 반시계)
  const face = (c: number, axis: V3, r: V3, up: V3, a: number, b: number) => {
    const cx = s.x + axis[0] * c;
    const cy = s.y + axis[1] * c;
    const cz = s.z + axis[2] * c;
    const P = (i: number, j: number): V3 => [cx + r[0] * a * i + up[0] * b * j, cy + r[1] * a * i + up[1] * b * j, cz + r[2] * a * i + up[2] * b * j];
    const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[i]);
      uv.push(u, v);
    }
  };
  face(hd, N, R, U, hw, hh); // 앞
  face(-hd, N, neg(R), U, hw, hh); // 뒤
  face(hw, R, neg(N), U, hd, hh); // 오른쪽 옆
  face(-hw, R, N, U, hd, hh); // 왼쪽 옆
  face(hh, U, R, neg(N), hw, hd); // 위
  face(-hh, U, R, N, hw, hd); // 아래
}

/** 표지 판 덩어리 (나무 몸통 + 앞·뒤 글 면, 뒤에서도 글이 바로 읽히게 uv 를 뒤집음). 위치·uv 만 */
export function signGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const s of signBoards()) {
    const col = s.cell % SIGN_COLS;
    const row = Math.floor(s.cell / SIGN_COLS);
    const u0 = col / SIGN_COLS;
    const u1 = (col + 1) / SIGN_COLS;
    const v1 = 1 - row / SIGN_ROWS;
    const v0 = 1 - (row + 1) / SIGN_ROWS;
    // 판의 오른쪽 방향 (보는 쪽에서 볼 때)
    const [rx, rz, nx, nz] = signAxes(s.face);
    const hw = s.w / 2;
    const hh = s.h / 2;
    signBody(pos, uv, s, rx, rz, nx, nz);
    for (const side of [1, -1]) {
      const off = side * SIGN_FACE_OFF;
      const cx = s.x + nx * off;
      const cz = s.z + nz * off;
      // side −1 (뒷면): 오른쪽이 반대 → 글이 바로 읽힘
      const r = side;
      const P = (a: number, y: number): [number, number, number] => [cx + rx * a * r, s.y + y, cz + rz * a * r];
      const q = [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)];
      const t = [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...q[i]);
        uv.push(t[i][0], t[i][1]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** 표지 글 그림: 짙은 나무 판 + 금빛 테 + 흰 글 (칸마다 하나) */
export function signTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = SIGN_CELL_W * SIGN_COLS;
  c.height = SIGN_CELL_H * SIGN_ROWS;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  // 몸통 칸: 나무 한 색 (signBody 가 이 칸 가운데만 씀)
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect((SIGN_BODY_CELL % SIGN_COLS) * SIGN_CELL_W, Math.floor(SIGN_BODY_CELL / SIGN_COLS) * SIGN_CELL_H, SIGN_CELL_W, SIGN_CELL_H);
  SIGN_TEXTS.forEach((text, i) => {
    const x = (i % SIGN_COLS) * SIGN_CELL_W;
    const y = Math.floor(i / SIGN_COLS) * SIGN_CELL_H;
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(x, y, SIGN_CELL_W, SIGN_CELL_H);
    ctx.strokeStyle = '#d8aa3c';
    ctx.lineWidth = 16;
    ctx.strokeRect(x + 16, y + 16, SIGN_CELL_W - 32, SIGN_CELL_H - 32);
    ctx.fillStyle = '#fff4dc';
    // TODO 105: 글 128 → 156px (판 높이의 약 61%), 좌우 여백도 줄임
    ctx.font = '700 156px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + SIGN_CELL_W / 2, y + SIGN_CELL_H / 2 + 8, SIGN_CELL_W - 80);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
