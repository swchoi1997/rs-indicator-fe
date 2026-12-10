// 기도원 개미 몸 (TODO 084): 머리·가슴·배 세 마디 + 얼굴(반짝 눈·턱·볼터치·웃는 입) + 꺾인 더듬이 + 팔꿈치·무릎 팔다리.
// 모든 부품을 버텍스 색으로 합친 기하 하나 (InstancedMesh 하나로 그림). 부품마다 'limb' 번호를 붙여 두고,
// 팔다리·더듬이·머리·배 움직임은 셰이더(onBeforeCompile)에서 개미마다 값 두 개(antPose: 흔들기, 영차)로 계산한다.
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
attribute vec2 antPose;
uniform float uAntTime;
mat3 antRotX(float a) { float c = cos(a); float s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 antRotZ(float a) { float c = cos(a); float s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
`;

// antPose.x = 걸음 흔들기 (−1~1, 서 있으면 0), antPose.y = 영차 팔 들기 (0~1)
export const ANT_VERTEX_NORMAL = /* glsl */ `
int antLimb = int(limb + 0.5);
float antSwing = antPose.x;
float antCheer = antPose.y;
float antSeed = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; // 개미마다 다른 박자
mat3 antR = mat3(1.0);
mat3 antHeadR = mat3(1.0);
vec3 antPivot = vec3(0.0);
float antScale = 1.0;
float antSide = (antLimb == 1 || antLimb == 3 || antLimb == 5) ? 1.0 : -1.0;
if (antLimb == 1 || antLimb == 2) {
  // 팔: 걸을 땐 앞뒤로, 영차 땐 옆으로 번쩍
  antPivot = vec3(${f(SHOULDER.x)} * antSide, ${f(SHOULDER.y)}, ${f(SHOULDER.z)});
  antR = antRotZ(antSide * antCheer * 2.5) * antRotX(antSide * antSwing * 0.7 * (1.0 - antCheer));
} else if (antLimb == 3 || antLimb == 4) {
  // 다리: 같은 쪽 팔과 반대로
  antPivot = vec3(${f(HIP.x)} * antSide, ${f(HIP.y)}, ${f(HIP.z)});
  antR = antRotX(-antSide * antSwing * 0.55);
} else if (antLimb == 5 || antLimb == 6) {
  // 더듬이: 늘 살랑, 걸을 땐 통통, 영차 땐 쫑긋
  antPivot = vec3(${f(ANTENNA_BASE.x)} * antSide, ${f(ANTENNA_BASE.y)}, ${f(ANTENNA_BASE.z)});
  antR = antRotZ(antSide * (sin(uAntTime * 2.3 + antSeed + antSide) * 0.14 - 0.12 * antCheer))
    * antRotX(sin(uAntTime * 1.7 + antSeed * 1.3) * 0.1 + abs(antSwing) * 0.15);
} else if (antLimb == 8) {
  // 배: 숨쉬듯 부풀고, 걸을 땐 살짝 씰룩
  antPivot = vec3(${f(ABDOMEN_PIVOT.x)}, ${f(ABDOMEN_PIVOT.y)}, ${f(ABDOMEN_PIVOT.z)});
  antScale = 1.0 + 0.035 * sin(uAntTime * 2.4 + antSeed);
  antR = antRotZ(antSwing * 0.1);
}
if (antLimb >= 5 && antLimb <= 7) {
  // 머리(얼굴·더듬이 포함): 갸웃갸웃, 영차 땐 위를 봄
  antHeadR = antRotX(-antCheer * 0.3) * antRotZ(sin(uAntTime * 0.9 + antSeed) * 0.06 - antSwing * 0.05);
}
objectNormal = antHeadR * (antR * objectNormal);
`;

export const ANT_VERTEX_POSITION = /* glsl */ `
transformed = antPivot + antR * ((transformed - antPivot) * antScale);
transformed = vec3(${f(NECK.x)}, ${f(NECK.y)}, ${f(NECK.z)}) + antHeadR * (transformed - vec3(${f(NECK.x)}, ${f(NECK.y)}, ${f(NECK.z)}));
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
  mat.customProgramCacheKey = () => 'temple-ant-084';
  return mat;
}

/** 영차 팔 들기 정도 (0~1): 빨리 올리고 잠깐 버틴 뒤 내림. left = 남은 시간, total = 전체 */
export function cheerAmount(left: number, total: number): number {
  if (left <= 0 || left >= total) return 0;
  const u = 1 - left / total;
  return Math.min(1, u * 5, (1 - u) * 4);
}

/**
 * 개미 한 마리의 antPose 값을 배열에 씀 (할당 없음).
 * swing = sin(걸음) × 걸음 세기, cheer = 영차 팔 들기와 점프 중 팔 들기 중 큰 것
 */
export function writeAntPose(out: Float32Array, slot: number, walk: number, stride: number, bobLeft: number, bobTotal: number, jumpLeft: number, jumpTotal: number) {
  out[slot * 2] = Math.sin(walk) * stride;
  const jump = jumpLeft > 0 && jumpLeft < jumpTotal ? Math.sin((1 - jumpLeft / jumpTotal) * Math.PI) * 0.45 : 0;
  out[slot * 2 + 1] = Math.max(cheerAmount(bobLeft, bobTotal), jump);
}

/** 발밑 그림자 크기 (m): 뛰면 작아짐 */
export function shadowSize(height: number): number {
  return 0.95 * (1 - 0.5 * Math.min(1, Math.max(0, height) / 0.8));
}
