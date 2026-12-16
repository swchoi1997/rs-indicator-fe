// 기도원 개미 몸 (TODO 084): 머리·가슴·배 세 마디 + 얼굴(반짝 눈·턱·볼터치·웃는 입) + 꺾인 더듬이 + 팔꿈치·무릎 팔다리.
// 모든 부품을 버텍스 색으로 합친 기하 하나 (InstancedMesh 하나로 그림). 부품마다 'limb' 번호를 붙여 두고,
// 팔다리·더듬이·머리·배 움직임은 셰이더(onBeforeCompile)에서 개미마다 값 네 개(antPose: 흔들기, 영차, 롱 진행, 숏 진행)로 계산한다.
// 롱·숏 동작 (TODO 101 F): 롱 = 두 팔 번쩍 + 작은 깡충 + 고개 듦 (황소), 숏 = 웅크리며 앞으로 숙이고 두 팔로 할퀴듯 내려침 + 고개 숙임 (곰).
// 그리기 루프에서 새 객체를 만들지 않음: antPose 는 행렬을 바꾸는 자리에서 같은 배열에 값만 쓴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 부품 번호 (셰이더와 같은 값) */
export const LIMB = {
  rest: 0,
  armL: 1, // +x 쪽
  armR: 2, // −x 쪽
  legL: 3,
  legR: 4,
  antennaL: 5,
  antennaR: 6,
  head: 7,
  abdomen: 8,
} as const;
export const LIMB_MAX = 8;

// 관절 자리 (m, +z 가 앞). 기하와 셰이더가 같이 씀
const SHOULDER = { x: 0.24, y: 1.08, z: 0 };
const HIP = { x: 0.12, y: 0.58, z: 0 };
const ANTENNA_BASE = { x: 0.09, y: 1.66, z: 0.06 };
const NECK = { x: 0, y: 1.18, z: 0 };
const ABDOMEN_PIVOT = { x: 0, y: 0.72, z: -0.2 };

// 롱·숏 동작 (TODO 101 F): 셰이더 문자열이 쓰므로 위에 둠
/** 동작 길이 (초) */
export const ACTION_S = 0.7;
/** 세기가 1까지 오르는 비율 / 1에서 0으로 내려가는 비율 (진행 u 기준) */
const ACTION_RISE = 0.2;
const ACTION_FALL = 0.35;
/** 다시 누르면 여기로 되감음 (세기가 막 1이 된 자리: 팔이 내려갔다 툭 튀지 않고, 곰은 팔을 다시 치켜들어 또 내려침) */
export const ACTION_RESTART_U = ACTION_RISE;
/** 곰: 몸통 앞으로 숙임 (rad), 내려앉음 (m, 다리 길이의 20%) */
const BEAR_LEAN = 0.35;
const BEAR_DROP = 0.116;
/** 황소: 살짝 뒤로 젖힘 (rad) */
const BULL_LEAN_BACK = 0.08;
/** 곰 할퀴기: 팔 앞뒤 각 (rad, − = 앞 위), 진행 구간 */
const CLAW_FROM = -2.3;
const CLAW_TO = 0.45;
const CLAW_START = 0.2;
const CLAW_END = 0.6;
/** 절 (TODO 109, 108배): 길이 (초), 숙임 (rad), 내려앉음 (m), 세기가 오르는·내리는 비율. 숙인 채 잠깐 머묾 */
export const BOW_S = 1.2;
const BOW_LEAN = 1.05;
const BOW_DROP = 0.2;
const BOW_RISE = 0.3;
const BOW_FALL = 0.35;
/** 황소 깡충 높이 (m), 진행 구간 */
const HOP_M = 0.28;
const HOP_FROM = 0.12;
const HOP_TO = 0.62;

const BROWN = 0x8a4b2a;
const HEAD = 0x96532f;
const DARK = 0x3a1f12;
const FOOT = 0x4a2616;
const BELLY = 0x7e4426;
const BAND = 0x55291a;
const EYE = 0x17100c;
const SHINE = 0xffffff;
const BLUSH = 0xf09a96;
const HAND = 0xa0613a;

type Paint = number | ((x: number, y: number, z: number) => number);

const tmpColor = new THREE.Color();

/** 색칠한 부품 하나: 버텍스 색 + 부품 번호. paint 가 함수면 (변환 전) 자리마다 색을 고름 */
function part(geo: THREE.BufferGeometry, paint: Paint, m: THREE.Matrix4, limb: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const ids = new Float32Array(n).fill(limb);
  for (let i = 0; i < n; i++) {
    tmpColor.setHex(typeof paint === 'number' ? paint : paint(pos.getX(i), pos.getY(i), pos.getZ(i)));
    col[i * 3] = tmpColor.r;
    col[i * 3 + 1] = tmpColor.g;
    col[i * 3 + 2] = tmpColor.b;
  }
  geo.applyMatrix4(m);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('limb', new THREE.BufferAttribute(ids, 1));
  return geo;
}

/** 자리·회전(XYZ 순)·크기로 행렬 */
function at(x: number, y: number, z: number, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

/** a → b 막대 (끝이 열린 원기둥, a 쪽 반지름 ra, b 쪽 rb) */
function stick(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, seg: number, color: number, limb: number): THREE.BufferGeometry {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    new THREE.Vector3(1, 1, 1),
  );
  return part(new THREE.CylinderGeometry(rb, ra, len, seg, 1, true), color, m, limb);
}

function ball(r: number, ws: number, hs: number, color: Paint, m: THREE.Matrix4, limb: number): THREE.BufferGeometry {
  return part(new THREE.SphereGeometry(r, ws, hs), color, m, limb);
}

/** 셔츠를 뺀 개미 몸. +z 가 앞, 발바닥 y≈0, 더듬이 끝 y≈1.95 */
export function antBodyGeometry(): THREE.BufferGeometry {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const parts: THREE.BufferGeometry[] = [];
  // 가슴 (셔츠 상자 0.5×0.6×0.32 안에 쏙 들어감)
  parts.push(ball(0.2, 12, 8, BROWN, at(0, 0.86, 0, 0, 0, 1.1, 1.35, 0.75), LIMB.rest));
  // 배: 극을 앞뒤로 눕힌 둥근 배, 뒤쪽에 진한 줄 2개 (위도 고리에 맞춰 색칠). 엉덩이를 살짝 치켜듦
  const belly = (_x: number, y: number) => {
    const u = y / 0.25; // 뒤(−z)로 갈수록 −1
    return (u < -0.12 && u > -0.38) || (u < -0.6 && u > -0.8) ? BAND : BELLY;
  };
  parts.push(ball(0.25, 14, 11, belly, at(0, 0.72, -0.44, Math.PI / 2 + 0.3, 0, 1, 1.3, 1), LIMB.abdomen));

  // 머리
  const HY = 1.42;
  parts.push(ball(0.27, 16, 12, HEAD, at(0, HY, 0, 0, 0, 1.06, 0.96, 1), LIMB.head));
  for (const s of [1, -1]) {
    const ex = 0.1 * s;
    // 크고 까만 눈 + 하얀 빛점 (큰 것 하나, 작은 것 하나: 같은 쪽에서 빛이 오는 것처럼)
    parts.push(ball(0.075, 10, 7, EYE, at(ex, HY + 0.03, 0.235, 0, 0, 0.85, 1.15, 0.55), LIMB.head));
    parts.push(ball(0.023, 6, 4, SHINE, at(ex - 0.02, HY + 0.065, 0.27), LIMB.head));
    parts.push(ball(0.011, 5, 3, SHINE, at(ex + 0.022, HY + 0.005, 0.275), LIMB.head));
    // 볼터치
    parts.push(ball(0.05, 8, 5, BLUSH, at(0.17 * s, HY - 0.05, 0.21, 0, 0, 1.2, 0.6, 0.3), LIMB.head));
    // 작은 턱 (아래·안쪽으로 뾰족)
    parts.push(part(new THREE.ConeGeometry(0.018, 0.05, 5), FOOT, at(0.06 * s, HY - 0.165, 0.205, -0.7, Math.PI - 0.6 * s), LIMB.head));
    // 꺾인 더듬이: 위·바깥으로 한 마디, 팔꿈치에서 앞으로 한 마디, 끝은 동그랗게
    const limb = s > 0 ? LIMB.antennaL : LIMB.antennaR;
    const base = v(ANTENNA_BASE.x * s, ANTENNA_BASE.y, ANTENNA_BASE.z);
    const elbow = v(0.15 * s, 1.82, 0.04);
    const tip = v(0.21 * s, 1.9, 0.2);
    parts.push(stick(base, elbow, 0.018, 0.015, 5, DARK, limb));
    parts.push(ball(0.02, 6, 4, DARK, at(elbow.x, elbow.y, elbow.z), limb));
    parts.push(stick(elbow, tip, 0.015, 0.013, 5, DARK, limb));
    parts.push(ball(0.045, 7, 5, DARK, at(tip.x, tip.y, tip.z), limb));
  }
  // 웃는 입: 아래로 휜 반원, 얼굴 곡면을 따라 살짝 눕힘
  parts.push(part(new THREE.TorusGeometry(0.045, 0.009, 4, 8, Math.PI), DARK, at(0, HY - 0.09, 0.255, 0.45, Math.PI), LIMB.head));

  // 팔: 어깨 → 팔꿈치 → 손 (동그란 손)
  for (const s of [1, -1]) {
    const limb = s > 0 ? LIMB.armL : LIMB.armR;
    const sh = v(SHOULDER.x * s, SHOULDER.y, SHOULDER.z);
    const el = v(0.33 * s, 0.86, 0.03);
    const hd = v(0.36 * s, 0.64, 0.1);
    parts.push(stick(sh, el, 0.055, 0.045, 7, BROWN, limb));
    parts.push(ball(0.045, 6, 4, BROWN, at(el.x, el.y, el.z), limb));
    parts.push(stick(el, hd, 0.045, 0.04, 7, BROWN, limb));
    parts.push(ball(0.06, 7, 5, HAND, at(hd.x, hd.y - 0.02, hd.z + 0.01), limb));
  }
  // 다리: 엉덩이 → 무릎 → 발목, 진한 발
  for (const s of [1, -1]) {
    const limb = s > 0 ? LIMB.legL : LIMB.legR;
    const hp = v(HIP.x * s, HIP.y, HIP.z);
    const kn = v(0.13 * s, 0.3, 0.04);
    const an = v(0.13 * s, 0.07, 0);
    parts.push(stick(hp, kn, 0.065, 0.055, 7, BROWN, limb));
    parts.push(ball(0.055, 6, 4, BROWN, at(kn.x, kn.y, kn.z), limb));
    parts.push(stick(kn, an, 0.055, 0.045, 7, BROWN, limb));
    parts.push(ball(0.08, 8, 5, FOOT, at(an.x, 0.045, 0.05, 0, 0, 0.9, 0.55, 1.4), limb));
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 삼각형 수 (시험·성능 확인용) */
export function triangleCount(geo: THREE.BufferGeometry): number {
  return (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
}

const f = (n: number) => n.toFixed(3);

/** 개미 몸 재질에 붙이는 셰이더 조각 (Lambert 버텍스 셰이더의 include 자리 뒤에 넣음) */
export const ANT_VERTEX_PARS = /* glsl */ `
attribute float limb;
attribute vec4 antPose;
uniform float uAntTime;
// 롱·숏 동작 세기 (0~1): 빨리 올리고 버티다 내림 (actionEnvelope 와 같은 식)
float antBowEnv(float u) { return (u <= 0.0 || u >= 1.0) ? 0.0 : min(1.0, min(u * ${f(1 / BOW_RISE)}, (1.0 - u) * ${f(1 / BOW_FALL)})); }
float antEnv(float u) { return (u <= 0.0 || u >= 1.0) ? 0.0 : min(1.0, min(u * ${f(1 / ACTION_RISE)}, (1.0 - u) * ${f(1 / ACTION_FALL)})); }
mat3 antRotX(float a) { float c = cos(a); float s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 antRotZ(float a) { float c = cos(a); float s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
`;

// antPose.x = 걸음 흔들기 (−1~1, 서 있으면 0), antPose.y = 영차 팔 들기 (0~1),
// antPose.z / w = 롱 / 숏 동작 진행 (0~1, 안 하면 0). w 가 음수면 절 진행 (−u, TODO 109: 칸을 늘리지 않으려고 숏과 나눠 씀).
// 세기·숙임·내려앉음은 아래 TS 함수와 같은 식 (셔츠가 따라오게)
export const ANT_VERTEX_NORMAL = /* glsl */ `
int antLimb = int(limb + 0.5);
float antSwing = antPose.x;
float antCheer = antPose.y;
float antLongU = antPose.z;
float antShortU = max(antPose.w, 0.0);
float antBowE = antBowEnv(max(-antPose.w, 0.0));
float antLongE = antEnv(antLongU);
float antShortE = antEnv(antShortU);
float antActE = max(max(antLongE, antShortE), antBowE);
// 곰 할퀴기: 앞·위로 치켜든 팔이 아래로 내려침 (− = 앞 위)
float antClaw = mix(${f(CLAW_FROM)}, ${f(CLAW_TO)}, smoothstep(${f(CLAW_START)}, ${f(CLAW_END)}, antShortU)) * antShortE;
// 몸통 숙임(엉덩이 축)과 내려앉음: 다리는 그만큼 짧아짐
float antLean = antShortE * ${f(BEAR_LEAN)} - antLongE * ${f(BULL_LEAN_BACK)} + antBowE * ${f(BOW_LEAN)};
float antDrop = max(antShortE * ${f(BEAR_DROP)}, antBowE * ${f(BOW_DROP)});
mat3 antLeanR = mat3(1.0);
float antSeed = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; // 개미마다 다른 박자
mat3 antR = mat3(1.0);
mat3 antHeadR = mat3(1.0);
vec3 antPivot = vec3(0.0);
float antScale = 1.0;
float antSide = (antLimb == 1 || antLimb == 3 || antLimb == 5) ? 1.0 : -1.0;
if (antLimb == 1 || antLimb == 2) {
  // 팔: 걸을 땐 앞뒤로, 영차 땐 옆으로 번쩍, 롱이면 위로 번쩍 + 흔들흔들, 숏이면 벌려서 할퀴듯 내려침
  antPivot = vec3(${f(SHOULDER.x)} * antSide, ${f(SHOULDER.y)}, ${f(SHOULDER.z)});
  float antUp = max(antCheer * 2.5, antLongE * (2.75 + sin(antLongU * 28.0) * 0.18)) + antShortE * 0.35;
  // 절: 두 팔을 앞으로 모아 내림 (합장하듯 안쪽으로)
  antR = antRotZ(antSide * (antUp - antBowE * 0.3)) * antRotX(antSide * antSwing * 0.7 * (1.0 - antCheer) * (1.0 - antActE) + antClaw - antBowE * 0.9);
} else if (antLimb == 3 || antLimb == 4) {
  // 다리: 같은 쪽 팔과 반대로
  antPivot = vec3(${f(HIP.x)} * antSide, ${f(HIP.y)}, ${f(HIP.z)});
  antR = antRotZ(antSide * antShortE * 0.18) * antRotX(-antSide * antSwing * 0.55 + antBowE * 0.35);
} else if (antLimb == 5 || antLimb == 6) {
  // 더듬이: 늘 살랑, 걸을 땐 통통, 영차 땐 쫑긋
  antPivot = vec3(${f(ANTENNA_BASE.x)} * antSide, ${f(ANTENNA_BASE.y)}, ${f(ANTENNA_BASE.z)});
  antR = antRotZ(antSide * (sin(uAntTime * 2.3 + antSeed + antSide) * 0.14 - 0.12 * max(antCheer, antLongE)))
    * antRotX(sin(uAntTime * 1.7 + antSeed * 1.3) * 0.1 + abs(antSwing) * 0.15 + antShortE * 0.45);
} else if (antLimb == 8) {
  // 배: 숨쉬듯 부풀고, 걸을 땐 살짝 씰룩
  antPivot = vec3(${f(ABDOMEN_PIVOT.x)}, ${f(ABDOMEN_PIVOT.y)}, ${f(ABDOMEN_PIVOT.z)});
  antScale = 1.0 + 0.035 * sin(uAntTime * 2.4 + antSeed);
  antR = antRotZ(antSwing * 0.1);
}
if (antLimb >= 5 && antLimb <= 7) {
  // 머리(얼굴·더듬이 포함): 갸웃갸웃, 영차·롱 땐 위를 봄, 숏 땐 숙임
  antHeadR = antRotX(-antCheer * 0.3 - antLongE * 0.45 + antShortE * 0.15 + antBowE * 0.3) * antRotZ(sin(uAntTime * 0.9 + antSeed) * 0.06 - antSwing * 0.05);
}
bool antIsLeg = antLimb == 3 || antLimb == 4;
if (!antIsLeg) antLeanR = antRotX(antLean);
objectNormal = antLeanR * (antHeadR * (antR * objectNormal));
`;

export const ANT_VERTEX_POSITION = /* glsl */ `
transformed = antPivot + antR * ((transformed - antPivot) * antScale);
transformed = vec3(${f(NECK.x)}, ${f(NECK.y)}, ${f(NECK.z)}) + antHeadR * (transformed - vec3(${f(NECK.x)}, ${f(NECK.y)}, ${f(NECK.z)}));
if (antIsLeg) transformed.y *= 1.0 - antDrop / ${f(HIP.y)};
else transformed = vec3(0.0, ${f(HIP.y)} - antDrop, 0.0) + antLeanR * (transformed - vec3(0.0, ${f(HIP.y)}, 0.0));
`;

/** Lambert 버텍스 셰이더에 개미 움직임을 끼움. 넣을 자리가 없으면 에러 (three 버전이 바뀐 경우) */
export function patchAntShader(shader: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, time: THREE.IUniform<number>) {
  const marks = ['#include <common>', '#include <beginnormal_vertex>', '#include <begin_vertex>'];
  for (const m of marks) if (!shader.vertexShader.includes(m)) throw new Error(`개미 셰이더를 붙일 자리가 없습니다: ${m}`);
  shader.uniforms.uAntTime = time;
  shader.vertexShader = shader.vertexShader
    .replace(marks[0], `${marks[0]}\n${ANT_VERTEX_PARS}`)
    .replace(marks[1], `${marks[1]}\n${ANT_VERTEX_NORMAL}`)
    .replace(marks[2], `${marks[2]}\n${ANT_VERTEX_POSITION}`);
}

/** 개미 몸 재질 (Lambert + 버텍스 색 + 움직임). time 은 매 프레임 값만 바꿈 */
export function antBodyMaterial(time: THREE.IUniform<number>): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => patchAntShader(shader, time);
  mat.customProgramCacheKey = () => 'temple-ant-109';
  return mat;
}

/** 영차 팔 들기 정도 (0~1): 빨리 올리고 잠깐 버틴 뒤 내림. left = 남은 시간, total = 전체 */
export function cheerAmount(left: number, total: number): number {
  if (left <= 0 || left >= total) return 0;
  const u = 1 - left / total;
  return Math.min(1, u * 5, (1 - u) * 4);
}

/** antPose 칸 수 (개미 하나에 [흔들기, 영차, 롱 진행, 숏 진행]) */
export const ANT_POSE_SIZE = 4;

/**
 * 개미 한 마리의 antPose 값을 배열에 씀 (할당 없음).
 * swing = sin(걸음) × 걸음 세기, cheer = 영차 팔 들기와 점프 중 팔 들기 중 큰 것,
 * long / short = 롱·숏 동작 진행 (0~1, 남은 시간 longLeft / shortLeft 에서, 안 하면 0)
 */
export function writeAntPose(
  out: Float32Array,
  slot: number,
  walk: number,
  stride: number,
  bobLeft: number,
  bobTotal: number,
  jumpLeft: number,
  jumpTotal: number,
  longLeft = 0,
  shortLeft = 0,
  bowLeft = 0,
) {
  const o = slot * ANT_POSE_SIZE;
  out[o] = Math.sin(walk) * stride;
  const jump = jumpLeft > 0 && jumpLeft < jumpTotal ? Math.sin((1 - jumpLeft / jumpTotal) * Math.PI) * 0.45 : 0;
  out[o + 1] = Math.max(cheerAmount(bobLeft, bobTotal), jump);
  out[o + 2] = actionProgress(longLeft);
  // 절 중이면 숏 칸에 −진행 (TODO 109). 숏이 함께 오면 숏이 먼저
  const shortU = actionProgress(shortLeft);
  out[o + 3] = shortU > 0 ? shortU : -bowProgress(bowLeft);
}

// ---------- 절 (TODO 109, 108배) ----------

/** 절 남은 시간 → 진행 (0~1). 안 하면 0 */
export function bowProgress(left: number): number {
  if (left <= 0 || left >= BOW_S) return 0;
  return 1 - left / BOW_S;
}

/** 절 세기 (0~1): 숙이고 잠깐 머물다 일어남. 셰이더 antBowEnv 와 같은 식 */
export function bowEnvelope(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  return Math.min(1, u / BOW_RISE, (1 - u) / BOW_FALL);
}

// ---------- 롱·숏 동작 (TODO 101 F) ----------
// 0.7초짜리 짧은 동작. 진행 u (0~1) 를 셰이더에 넘기고, 세기·깡충·숙임은 아래 함수와 셰이더가 같은 식으로 계산한다
// (몸통 위치에 붙는 셔츠는 TS 쪽 값으로 같이 움직임).

/** 남은 시간 → 진행 (0~1). 안 하면 0 */
export function actionProgress(left: number): number {
  if (left <= 0 || left >= ACTION_S) return 0;
  return 1 - left / ACTION_S;
}

/** 동작 세기 (0~1): 빨리 올리고 버티다 내림. 셰이더 antEnv 와 같은 식 */
export function actionEnvelope(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  return Math.min(1, u / ACTION_RISE, (1 - u) / ACTION_FALL);
}

/** 롱(롱/숏)을 누를 때 새 남은 시간: 안 하고 있었으면 처음부터, 하던 중이면 올라가는 자리로 되감음 (이미 그 앞이면 그대로) */
export function restartAction(left: number): number {
  const u = actionProgress(left);
  if (u <= 0) return ACTION_S;
  if (u <= ACTION_RESTART_U) return left;
  return ACTION_S * (1 - ACTION_RESTART_U);
}

/** 황소 깡충 높이 (m): 팔을 든 뒤 한 번 */
export function bullHop(u: number): number {
  if (u <= HOP_FROM || u >= HOP_TO) return 0;
  return Math.sin(((u - HOP_FROM) / (HOP_TO - HOP_FROM)) * Math.PI) * HOP_M;
}

/** 몸통 앞 숙임 (rad, + = 앞으로): 셰이더 antLean 과 같은 식 */
export function actionLean(longU: number, shortU: number, bowU = 0): number {
  return actionEnvelope(shortU) * BEAR_LEAN - actionEnvelope(longU) * BULL_LEAN_BACK + bowEnvelope(bowU) * BOW_LEAN;
}

/** 곰 내려앉음 (m): 셰이더 antDrop 과 같은 식 */
export function actionDrop(shortU: number, bowU = 0): number {
  return Math.max(actionEnvelope(shortU) * BEAR_DROP, bowEnvelope(bowU) * BOW_DROP);
}

/** 몸통이 숙여질 때 도는 축 높이 (m, 엉덩이) */
export const ACTION_LEAN_PIVOT_Y = HIP.y;

/** 발밑 그림자 크기 (m): 뛰면 작아짐 */
export function shadowSize(height: number): number {
  return 0.95 * (1 - 0.5 * Math.min(1, Math.max(0, height) / 0.8));
}

// ---------- 팻말 (TODO 096, 미국 사원) ----------
// 개미가 머리 위로 든 팻말: 판(티커 크게·시장 작게) + 판 바로 아래 가격 띠(TODO 104) + 아래로 막대.
// 모두 한 그림(투명 바탕)에 그려 사각형 하나로 그린다 (개미 하나에 그리기 1번).
// 그림은 심볼마다 한 번만 그려 같은 팻말끼리 함께 씀 (PicketCache). 가격이 바뀔 때만 다시 그림.

/** 팻말 그림 크기 (px): 위 PICKET_BOARD_PX 는 판, 그 아래는 막대 */
export const PICKET_TEX_W = 256;
export const PICKET_TEX_H = 384;
export const PICKET_BOARD_PX = 160;
/** 팻말 사각형 크기 (m): 판 1.25 × 0.78, 막대 포함 높이 1.875 (입장 카메라 거리에서 티커가 읽히게) */
export const PICKET_W = 1.25;
export const PICKET_H = (PICKET_W * PICKET_TEX_H) / PICKET_TEX_W;
/** 판 위 끝 높이 (m, 발바닥 기준): 판 아래 가격 띠(TODO 104)까지 이름표(1.77~2.19) 위. 가격 띠 높이만큼 3.09 → 3.34 */
export const PICKET_TOP_Y = 3.34;
/** 사각형 가운데 높이 */
export const PICKET_CENTER_Y = PICKET_TOP_Y - PICKET_H / 2;
/** 판의 아래 끝 (uv.y) */
export const PICKET_BOARD_UV = 1 - PICKET_BOARD_PX / PICKET_TEX_H;
/** 카메라에서 이보다 멀면 팻말을 숨김 (안개 속, 그리기 줄이기) */
export const PICKET_FAR_M = 40;

/** 이름표 (TODO 101 E): 카메라에서 NAME_FAR_M 안의 가장 가까운 NAME_MAX 명만 보임 (사람이 많을 때 그리기 줄이기) */
export const NAME_MAX = 30;
export const NAME_FAR_M = 25;

/**
 * 거리² d2[0..n) 중 far2 안의 가장 가까운 max 개에 out[i] = 1, 나머지 0. 고른 수를 돌려줌.
 * 할당 없음: max 개를 넘을 때만 가장 가까운 것을 max 번 골라냄 (n ≤ 128 이라 충분히 빠름).
 */
export function pickNearest(d2: Float32Array, n: number, max: number, far2: number, out: Uint8Array): number {
  let inside = 0;
  for (let i = 0; i < n; i++) {
    const ok = d2[i] <= far2 ? 1 : 0;
    out[i] = ok;
    inside += ok;
  }
  if (inside <= max) return inside;
  for (let i = 0; i < n; i++) out[i] = 0;
  for (let k = 0; k < max; k++) {
    let best = -1;
    let bestD = far2;
    for (let i = 0; i < n; i++) {
      if (out[i] || d2[i] > bestD) continue;
      if (best < 0 || d2[i] < bestD) {
        best = i;
        bestD = d2[i];
      }
    }
    if (best < 0) break;
    out[best] = 1;
  }
  return max;
}

/** 글자 폭 w(px, 기준 크기 base 에서 잰 값)를 maxW 안에 넣는 글자 크기 (min~base) */
export function fitFontPx(w: number, maxW: number, base: number, min: number): number {
  if (w <= 0) return base;
  return Math.max(min, Math.min(base, Math.floor((base * maxW) / w)));
}

const PICKET_FONT = 'system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';

// ---------- 팻말 가격 띠 (TODO 104) ----------

/** 팻말 아래 가격 (API UsQuote 에서 필요한 것만). closed = 장 닫힘 (price 는 마지막 종가) */
export interface PicketPrice {
  price: number;
  changePct: number | null;
  closed: boolean;
}

/** 가격 띠 위치·크기 (px, 팻말 그림 안): 판 바로 아래 */
export const PRICE_STRIP_TOP = PICKET_BOARD_PX + 2;
export const PRICE_STRIP_H = 46;
const PRICE_FONT_PX = 28;
const PRICE_FONT_MIN = 16;
const PRICE_TAG_FONT_PX = 19;
const PRICE_PAD_X = 12;
const PRICE_GAP = 8;
/** 어두운 띠 위 글자색 (사이트처럼 오름 빨강·내림 파랑, 어두운 바탕에 맞춘 밝은 쪽). 낮·밤 같은 그림 (밤엔 재질이 조금 어두워짐) */
const PRICE_COLORS = { bg: '#1f1d1a', price: '#ffffff', up: '#f87171', down: '#60a5fa', flat: '#c9c4bb', tagBg: '#d8aa3c', tagInk: '#20160e' };

/** $189.32 · $0.5123 · $1,234.56 · $712,345 */
export function formatSignPrice(price: number): string {
  if (!Number.isFinite(price)) return '';
  const digits = price >= 100000 ? 0 : price < 1 ? 4 : 2;
  return `$${price.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** ▲1.24% · ▼0.50% · 0.00% (등락률 없으면 빈 글자) */
export function formatSignChange(pct: number | null): { text: string; dir: 'up' | 'down' | 'flat' } {
  if (pct === null || !Number.isFinite(pct)) return { text: '', dir: 'flat' };
  const abs = Math.abs(pct).toFixed(2);
  if (abs === '0.00') return { text: '0.00%', dir: 'flat' };
  return pct > 0 ? { text: `▲${abs}%`, dir: 'up' } : { text: `▼${abs}%`, dir: 'down' };
}

/** 같은 그림인지 보는 글자 (같으면 다시 그리지 않음) */
export function picketPriceKey(p: PicketPrice | null | undefined): string {
  if (!p) return '';
  return `${formatSignPrice(p.price)}|${formatSignChange(p.changePct).text}|${p.closed ? 1 : 0}`;
}

/** 가격 띠 안 글자 배치 (px): 가격 → 등락률 → (장 닫힘) 종가 표. 길면 글자를 줄여 그림 폭 안에 넣음 */
export interface PriceStripLayout {
  size: number;
  tagSize: number;
  priceW: number;
  changeW: number;
  tagW: number;
  stripW: number;
}

export function layoutPriceStrip(measure: (text: string, font: string) => number, priceText: string, changeText: string, closed: boolean): PriceStripLayout {
  const at = (size: number) => {
    const tagSize = Math.round((size * PRICE_TAG_FONT_PX) / PRICE_FONT_PX);
    const priceW = measure(priceText, `800 ${size}px ${PICKET_FONT}`);
    const changeW = changeText ? measure(changeText, `700 ${size}px ${PICKET_FONT}`) : 0;
    const tagW = closed ? measure('종가', `700 ${tagSize}px ${PICKET_FONT}`) + tagSize * 0.7 : 0;
    const parts = [priceW, changeW, tagW].filter((v) => v > 0);
    const gaps = PRICE_GAP * (parts.length - 1);
    const sum = parts.reduce((x, y) => x + y, 0);
    return { size, tagSize, priceW, changeW, tagW, gaps, sum, total: sum + gaps };
  };
  const maxW = PICKET_TEX_W - 12 - PRICE_PAD_X * 2;
  let m = at(PRICE_FONT_PX);
  const size = fitFontPx(m.total, maxW, PRICE_FONT_PX, PRICE_FONT_MIN);
  if (size !== PRICE_FONT_PX) m = at(size);
  // 가장 작은 글자로도 넘치면 띠 폭에서 멈추고 fillText 가 글자 폭을 눌러 넣음
  const scale = m.total > maxW ? Math.max(0, maxW - m.gaps) / m.sum : 1;
  return {
    size: m.size,
    tagSize: m.tagSize,
    priceW: m.priceW * scale,
    changeW: m.changeW * scale,
    tagW: m.tagW * scale,
    stripW: Math.min(PICKET_TEX_W - 12, m.sum * scale + m.gaps + PRICE_PAD_X * 2),
  };
}

/** 판 바로 아래 어두운 띠 (막대 위에 겹쳐 그림) */
export function drawPicketPrice(ctx: CanvasRenderingContext2D, p: PicketPrice) {
  const priceText = formatSignPrice(p.price);
  if (!priceText) return;
  const change = formatSignChange(p.changePct);
  const m = layoutPriceStrip(
    (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    },
    priceText,
    change.text,
    p.closed,
  );
  const x0 = (PICKET_TEX_W - m.stripW) / 2;
  const cy = PRICE_STRIP_TOP + PRICE_STRIP_H / 2;
  ctx.fillStyle = PRICE_COLORS.bg;
  ctx.beginPath();
  ctx.roundRect(x0, PRICE_STRIP_TOP, m.stripW, PRICE_STRIP_H, 12);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let x = x0 + PRICE_PAD_X;
  ctx.font = `800 ${m.size}px ${PICKET_FONT}`;
  ctx.fillStyle = PRICE_COLORS.price;
  ctx.fillText(priceText, x, cy + 1, m.priceW + 0.5);
  x += m.priceW + PRICE_GAP;
  if (change.text) {
    ctx.font = `700 ${m.size}px ${PICKET_FONT}`;
    ctx.fillStyle = PRICE_COLORS[change.dir];
    ctx.fillText(change.text, x, cy + 1, m.changeW + 0.5);
    x += m.changeW + PRICE_GAP;
  }
  if (p.closed) {
    const th = m.tagSize + 8;
    ctx.fillStyle = PRICE_COLORS.tagBg;
    ctx.beginPath();
    ctx.roundRect(x, cy - th / 2, m.tagW, th, 6);
    ctx.fill();
    ctx.font = `700 ${m.tagSize}px ${PICKET_FONT}`;
    ctx.fillStyle = PRICE_COLORS.tagInk;
    ctx.textAlign = 'center';
    ctx.fillText('종가', x + m.tagW / 2, cy + 1, m.tagW);
  }
}

/** 팻말 그림 한 장 (투명 바탕): 막대 → 판(흰 바탕·남색 테·위 빨간 띠) → 티커 → 시장 → (가격이 있으면) 가격 띠 */
export function drawPicket(ctx: CanvasRenderingContext2D, ticker: string, market: string, price: PicketPrice | null = null) {
  const W = PICKET_TEX_W;
  const B = PICKET_BOARD_PX;
  ctx.clearRect(0, 0, W, PICKET_TEX_H);
  // 막대 (나무)
  ctx.fillStyle = '#7a5532';
  ctx.fillRect(W / 2 - 8, B - 12, 16, PICKET_TEX_H - B + 12);
  ctx.fillStyle = '#5e3f23';
  ctx.fillRect(W / 2 + 3, B - 12, 5, PICKET_TEX_H - B + 12);
  // 판
  const r = 16;
  const x0 = 6;
  const y0 = 6;
  const w = W - 12;
  const h = B - 12;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
  ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
  ctx.arcTo(x0, y0 + h, x0, y0, r);
  ctx.arcTo(x0, y0, x0 + w, y0, r);
  ctx.closePath();
  ctx.fillStyle = '#fbfaf7';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#c8283c';
  ctx.fillRect(x0, y0, w, 12);
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#1f3a6e';
  ctx.stroke();
  // 티커 (크게, 판 폭에 맞춰 줄임)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111111';
  ctx.font = `800 76px ${PICKET_FONT}`;
  const size = fitFontPx(ctx.measureText(ticker).width, w - 28, 76, 30);
  ctx.font = `800 ${size}px ${PICKET_FONT}`;
  ctx.fillText(ticker, W / 2, y0 + 12 + (h - 12) * 0.43);
  // 시장 (작게)
  ctx.fillStyle = '#4a4a4a';
  ctx.font = `600 22px ${PICKET_FONT}`;
  ctx.fillText(market, W / 2, y0 + h - 22, w - 28);
  if (price) drawPicketPrice(ctx, price);
}

/** 사각형 하나 (가운데 원점, +z 를 봄). 개미마다 같은 것을 씀 */
export function picketGeometry(): THREE.PlaneGeometry {
  return new THREE.PlaneGeometry(PICKET_W, PICKET_H);
}

interface PicketEntry {
  mat: THREE.MeshBasicMaterial;
  tex: THREE.CanvasTexture;
  ctx: CanvasRenderingContext2D;
  ticker: string;
  market: string;
  /** 지금 그림의 가격 (picketPriceKey) */
  priceKey: string;
  refs: number;
}

/**
 * 심볼마다 그림·재질 하나 (같은 팻말을 든 개미끼리 함께 씀). 쓰는 개미가 없으면 바로 버림.
 * 밤(어두운 테마)에는 조금 어둡게 (빛 없이 보이는 재질이라 너무 밝지 않게)
 */
export class PicketCache {
  private map = new Map<string, PicketEntry>();
  private night = false;
  /** 티커 → 가격 (TODO 104). 새로 그리는 팻말도 이 값으로 그림 */
  private prices: ReadonlyMap<string, PicketPrice> = new Map();

  acquire(sign: string, ticker: string, market: string): THREE.MeshBasicMaterial {
    const hit = this.map.get(sign);
    if (hit) {
      hit.refs += 1;
      return hit.mat;
    }
    const c = document.createElement('canvas');
    c.width = PICKET_TEX_W;
    c.height = PICKET_TEX_H;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
    const price = this.prices.get(ticker) ?? null;
    drawPicket(ctx, ticker, market, price);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 });
    mat.color.setHex(this.night ? 0xcfcfcf : 0xffffff);
    this.map.set(sign, { mat, tex, ctx, ticker, market, priceKey: picketPriceKey(price), refs: 1 });
    return mat;
  }

  /** 가격 바꾸기 (티커 → 가격). 그림 속 가격이 달라진 팻말만 다시 그림. 다시 그린 수를 돌려줌 */
  setPrices(prices: ReadonlyMap<string, PicketPrice>): number {
    this.prices = prices;
    let redrawn = 0;
    for (const e of this.map.values()) {
      const price = prices.get(e.ticker) ?? null;
      const key = picketPriceKey(price);
      if (key === e.priceKey) continue;
      e.priceKey = key;
      drawPicket(e.ctx, e.ticker, e.market, price);
      e.tex.needsUpdate = true;
      redrawn += 1;
    }
    return redrawn;
  }

  release(sign: string) {
    const e = this.map.get(sign);
    if (!e) return;
    e.refs -= 1;
    if (e.refs > 0) return;
    this.map.delete(sign);
    e.mat.dispose();
    e.tex.dispose();
  }

  setNight(night: boolean) {
    this.night = night;
    for (const e of this.map.values()) e.mat.color.setHex(night ? 0xcfcfcf : 0xffffff);
  }

  /** 지금 쓰는 그림 수 (시험용) */
  get size(): number {
    return this.map.size;
  }

  dispose() {
    for (const e of this.map.values()) {
      e.mat.dispose();
      e.tex.dispose();
    }
    this.map.clear();
  }
}
