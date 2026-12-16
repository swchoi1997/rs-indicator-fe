// 3단계 축제 테마 (TODO 116): 국내관·미국관 어느 쪽이든 기도 3단계가 되면 사원 전체가 잔치 분위기로 바뀐다.
// 하늘은 보라·금빛에 느린 빛 띠, 조금 더 따뜻한 빛, 흔들리는 연등과 반짝이는 전구, 금빛 꽃잎(서쪽)·색종이(동쪽), 두 방 뒤 빛기둥.
// 가벼움 규칙: 새 조명 없음. 꽃잎·색종이 InstancedMesh 하나 + 빛기둥 하나 (그리기 2번), 움직임은 모두 셰이더가 시각으로 계산.
// 꽃잎은 내 개미 둘레 상자 안에서만 돌려 쓰므로 세계 어디에 있어도 같은 수. 쉴 때는 그리지도 계산하지도 않음.
// 움직임 줄이기(prefers-reduced-motion)면 색만 바뀐다. 차트·시세판은 손대지 않는다.
import * as THREE from 'three';
import { COR, KR_ROOM, ROOM_IDS, ROOM_ORIGIN } from './templeWorld.ts';

/** 3단계에 막 오른 뒤 적어도 이만큼 이어짐 (초): 사람이 적으면 3단계가 금방 내려가서 */
export const FESTIVAL_HOLD_S = 30;
export const FESTIVAL_IN_S = 1.5;
export const FESTIVAL_OUT_S = 3;
/** 3단계 세기, 3단계를 다 채우면 1 */
export const FESTIVAL_LEVEL3 = 0.7;

/** 테마 세기 0~1 (시간만 보는 순수한 시계) */
export class FestivalClock {
  value = 0;
  private left = 0;
  private was = false;
  private peak = 0;

  /** on = 두 방 가운데 하나라도 3단계, maxed = 하나라도 3단계를 다 채움 */
  step(dt: number, on: boolean, maxed: boolean): number {
    if (on && !this.was) this.left = FESTIVAL_HOLD_S;
    else this.left = Math.max(0, this.left - dt);
    this.was = on;
    if (on) this.peak = maxed ? 1 : FESTIVAL_LEVEL3;
    const goal = on || this.left > 0 ? this.peak : 0;
    if (this.value < goal) this.value = Math.min(goal, this.value + dt / FESTIVAL_IN_S);
    else if (this.value > goal) this.value = Math.max(goal, this.value - dt / FESTIVAL_OUT_S);
    return this.value;
  }
}

/** 꽃잎·색종이 수 (느린 기기는 절반) */
export const PETALS = 260;
const BEAMS_PER_ROOM = 5;
/** 빛기둥 자리 (m): 두 방 건물보다 확실히 뒤 (차트 화면 앞에 겹치지 않게) */
const BEAM_Z = KR_ROOM.z0 / 100 - 22;
const BOX = { w: 36, h: 13 };

const SKY = {
  night: { horizon: 0xa8603c, mid: 0x55246f, zenith: 0x180a38, band: 0xf2b25c },
  day: { horizon: 0xffd48f, mid: 0xd79ad0, zenith: 0x8467c4, band: 0xfff0c2 },
} as const;
/** 빛에 섞는 색 */
const WARM = new THREE.Color(0xffc98a);
const VIOLET = new THREE.Color(0xb48cff);

const f1 = (v: number) => v.toFixed(2);

const PETAL_VERT = `
attribute vec4 seed;
uniform float uTime;
uniform float uS;
uniform vec3 uC;
varying vec3 vCol;
varying vec2 vUv;
varying float vPetal;
vec3 pick(float k) {
  if (k < 0.2) return vec3(1.0, 0.13, 0.38);
  if (k < 0.4) return vec3(0.12, 0.43, 0.9);
  if (k < 0.6) return vec3(1.0, 0.62, 0.05);
  if (k < 0.8) return vec3(0.05, 0.55, 0.22);
  return vec3(0.62, 0.38, 0.95);
}
void main() {
  vUv = uv * 2.0 - 1.0;
  float t = uTime;
  float fall = 0.55 + seed.w * 0.6;
  vec2 p = seed.xz * ${f1(BOX.w)} + vec2(t * 0.22, 0.0) + vec2(sin(t * 0.9 + seed.w * 40.0), cos(t * 0.7 + seed.y * 40.0)) * 0.7;
  vec2 rel = fract((p - uC.xz) / ${f1(BOX.w)} + 0.5) - 0.5;
  float y01 = fract(seed.y - t * fall / ${f1(BOX.h)});
  vec3 w = vec3(uC.x + rel.x * ${f1(BOX.w)}, y01 * ${f1(BOX.h)}, uC.z + rel.y * ${f1(BOX.w)});
  // 세기에 따라 하나씩 나타남, 상자 끝·천장·바닥·카메라 바로 앞에서는 작아짐
  float s = smoothstep(seed.w * 0.7, seed.w * 0.7 + 0.3, uS);
  s *= smoothstep(0.5, 0.42, max(abs(rel.x), abs(rel.y))) * smoothstep(1.0, 0.93, y01) * smoothstep(0.0, 0.03, y01);
  s *= smoothstep(4.0, 9.0, distance(w, cameraPosition));
  // 회랑 처마 밑과 방 제단(차트 화면) 앞에는 날리지 않음
  if (w.z > ${f1(COR.z0)} && w.z < ${f1(COR.z1)} && abs(w.x) > ${f1(COR.eaveIn)} && abs(w.x) < ${f1(COR.eaveOut)}) s = 0.0;
  if (w.z < uC.y) s = 0.0;
  vPetal = step(smoothstep(-14.0, 14.0, w.x), fract(seed.w * 7.31));
  vCol = vPetal > 0.5 ? mix(vec3(1.0, 0.5, 0.1), vec3(1.0, 0.78, 0.36), fract(seed.x * 9.7)) : pick(fract(seed.x * 9.7));
  float a = t * (1.2 + seed.x * 1.6) + seed.y * 20.0;
  float b = t * (0.8 + seed.z * 1.4) + seed.x * 20.0;
  vec2 q = position.xy * vec2(1.0, vPetal > 0.5 ? 0.7 : 0.6) * (0.12 + 0.07 * seed.z) * s;
  vec3 u = vec3(cos(a), 0.0, sin(a));
  vec3 v = vec3(-sin(a) * sin(b), cos(b), cos(a) * sin(b));
  vCol *= 0.75 + 0.25 * abs(cos(b));
  gl_Position = projectionMatrix * viewMatrix * vec4(w + u * q.x + v * q.y, 1.0);
}`;
const PETAL_FRAG = `
varying vec3 vCol;
varying vec2 vUv;
varying float vPetal;
void main() {
  if (vPetal > 0.5 && dot(vUv, vUv) > 1.0) discard;
  gl_FragColor = vec4(vCol, 1.0);
  #include <colorspace_fragment>
}`;

const BEAM_VERT = `
attribute vec3 base;
attribute vec3 swing;
attribute vec3 tone;
uniform float uTime;
varying vec2 vP;
varying vec3 vCol;
void main() {
  float a = swing.x + sin(uTime * 0.22 + swing.y) * swing.z;
  vec2 d = vec2(sin(a), cos(a));
  float y = position.y;
  vec2 p = d * y * 62.0 + vec2(d.y, -d.x) * position.x * (1.0 + 7.0 * y);
  vP = vec2(position.x * 2.0, y);
  vCol = tone;
  gl_Position = projectionMatrix * viewMatrix * vec4(base + vec3(p, 0.0), 1.0);
}`;
const BEAM_FRAG = `
uniform float uS;
uniform float uDay;
varying vec2 vP;
varying vec3 vCol;
void main() {
  float e = max(0.0, 1.0 - abs(vP.x));
  float a = e * e * pow(1.0 - vP.y, 1.3) * smoothstep(0.0, 0.08, vP.y) * uS * mix(0.42, 0.55, uDay);
  gl_FragColor = vec4(vCol, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * uDay);
}`;

/** 제단 앞 이 선(z, m)보다 북쪽에는 꽃잎이 없음 */
const PETAL_NORTH_Z = ROOM_ORIGIN.kr.z + 7;

export class TempleFestival {
  readonly group = new THREE.Group();
  private clock = new FestivalClock();
  private uS: THREE.IUniform<number> = { value: 0 };
  private uTime: THREE.IUniform<number> = { value: 0 };
  private uC: THREE.IUniform<THREE.Vector3> = { value: new THREE.Vector3(0, PETAL_NORTH_Z, 0) };
  private uDay: THREE.IUniform<number> = { value: 0 };
  private uHor: THREE.IUniform<THREE.Color> = { value: new THREE.Color() };
  private uMid: THREE.IUniform<THREE.Color> = { value: new THREE.Color() };
  private uTop: THREE.IUniform<THREE.Color> = { value: new THREE.Color() };
  private uBand: THREE.IUniform<THREE.Color> = { value: new THREE.Color() };
  private petalGeo = new THREE.InstancedBufferGeometry();
  private owned: { dispose: () => void }[] = [];
  private motion: MediaQueryList | null;

  constructor(rand: () => number = Math.random) {
    this.motion = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const quad = new THREE.PlaneGeometry(2, 2);
    this.petalGeo.setIndex(quad.getIndex());
    this.petalGeo.setAttribute('position', quad.getAttribute('position'));
    this.petalGeo.setAttribute('uv', quad.getAttribute('uv'));
    const seed = new Float32Array(PETALS * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rand();
    this.petalGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    this.petalGeo.instanceCount = PETALS;
    const petalMat = new THREE.ShaderMaterial({ vertexShader: PETAL_VERT, fragmentShader: PETAL_FRAG, uniforms: { uS: this.uS, uTime: this.uTime, uC: this.uC }, side: THREE.DoubleSide });
    const petals = new THREE.Mesh(this.petalGeo, petalMat);

    // 빛기둥: 두 방 뒤 담 너머에서 하늘로, 천천히 좌우로
    const ray = new THREE.PlaneGeometry(1, 1, 1, 8);
    ray.translate(0, 0.5, 0);
    const beamGeo = new THREE.InstancedBufferGeometry();
    beamGeo.setIndex(ray.getIndex());
    beamGeo.setAttribute('position', ray.getAttribute('position'));
    const n = ROOM_IDS.length * BEAMS_PER_ROOM;
    const base = new Float32Array(n * 3);
    const swing = new Float32Array(n * 3);
    const tone = new Float32Array(n * 3);
    const c = new THREE.Color();
    const tones = { kr: [0xffc24d, 0xff9a5c, 0xffe3a0], us: [0x8ec5ff, 0xff8fd0, 0xffe3a0] };
    ROOM_IDS.forEach((r, ri) => {
      for (let i = 0; i < BEAMS_PER_ROOM; i++) {
        const k = ri * BEAMS_PER_ROOM + i;
        const u = i / (BEAMS_PER_ROOM - 1) - 0.5;
        base.set([ROOM_ORIGIN[r].x + u * 24, 2, BEAM_Z], k * 3);
        swing.set([u * 0.7, i * 1.9 + ri, 0.2], k * 3);
        c.setHex(tones[r][i % 3]);
        tone.set([c.r, c.g, c.b], k * 3);
      }
    });
    beamGeo.setAttribute('base', new THREE.InstancedBufferAttribute(base, 3));
    beamGeo.setAttribute('swing', new THREE.InstancedBufferAttribute(swing, 3));
    beamGeo.setAttribute('tone', new THREE.InstancedBufferAttribute(tone, 3));
    beamGeo.instanceCount = n;
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      uniforms: { uS: this.uS, uTime: this.uTime, uDay: this.uDay },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const beams = new THREE.Mesh(beamGeo, beamMat);
    for (const o of [petals, beams]) {
      o.frustumCulled = false;
      this.group.add(o);
    }
    this.group.visible = false;
    this.owned.push(quad, this.petalGeo, petalMat, ray, beamGeo, beamMat);
    this.setNight(true);
  }

  /** 먼 배경 재질에 축제 하늘을 섞음 (kind 0 = 하늘, 그 밖 = 산: 살짝만 물듦) */
  paintSky(mat: THREE.MeshBasicMaterial, geo: THREE.BufferGeometry, kind: Float32Array) {
    geo.setAttribute('aSky', new THREE.BufferAttribute(Float32Array.from(kind, (k) => (k === 0 ? 1 : 0)), 1));
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uFestS: this.uS, uFestT: this.uTime, uHor: this.uHor, uMid: this.uMid, uTop: this.uTop, uBand: this.uBand });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSky;\nvarying float vSky;\nvarying vec3 vDir;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSky = aSky;\nvDir = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uFestS;\nuniform float uFestT;\nuniform vec3 uHor;\nuniform vec3 uMid;\nuniform vec3 uTop;\nuniform vec3 uBand;\nvarying float vSky;\nvarying vec3 vDir;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (uFestS > 0.0) {
    float h = clamp(normalize(vDir).y, 0.0, 1.0);
    vec3 f = mix(uHor, uMid, smoothstep(0.02, 0.3, h));
    f = mix(f, uTop, smoothstep(0.28, 0.8, h));
    float a = atan(vDir.z, vDir.x);
    float b = sin(a * 4.0 + uFestT * 0.1 + sin(h * 8.0 + uFestT * 0.16) * 0.9) * 0.6 + sin(a * 7.0 - uFestT * 0.07 + h * 5.0) * 0.4;
    f += uBand * smoothstep(0.25, 0.95, b) * smoothstep(0.06, 0.25, h) * smoothstep(0.95, 0.45, h) * 0.32;
    diffuseColor.rgb = mix(diffuseColor.rgb, vSky > 0.5 ? f : uMid, uFestS * (vSky > 0.5 ? 1.0 : 0.3));
  }`,
        );
    };
    mat.customProgramCacheKey = () => 'temple-festival-sky';
  }

  setNight(night: boolean) {
    const c = night ? SKY.night : SKY.day;
    this.uHor.value.setHex(c.horizon);
    this.uMid.value.setHex(c.mid);
    this.uTop.value.setHex(c.zenith);
    this.uBand.value.setHex(c.band);
    this.uDay.value = night ? 0 : 1;
  }

  /** 느린 기기: 꽃잎 절반 */
  setLite() {
    this.petalGeo.instanceCount = PETALS / 2;
  }

  /** 지금 세기 0~1 */
  get strength(): number {
    return this.clock.value;
  }

  /** 움직임 세기 0~1 (움직임 줄이기면 늘 0): 연등 흔들림·전구 반짝임 */
  get lively(): number {
    return this.still ? 0 : this.clock.value;
  }

  private get still(): boolean {
    return this.motion?.matches ?? false;
  }

  /** 프레임마다. (ax, az) = 내 개미 자리 (m) */
  step(dt: number, on: boolean, maxed: boolean, ax: number, az: number) {
    const s = this.clock.step(dt, on, maxed);
    this.uS.value = s;
    const still = this.still;
    this.group.visible = s > 0 && !still;
    if (s <= 0 || still) return;
    this.uTime.value = (this.uTime.value + dt) % 7200;
    this.uC.value.x = ax;
    this.uC.value.z = az;
  }

  /** 안개·바탕색: 테마 색(base)에서 축제 지평선 색으로 */
  tintHaze(out: THREE.Color, base: number) {
    out.setHex(base).lerp(this.uHor.value, this.clock.value * 0.75);
  }

  /** 하늘빛은 보라, 햇빛·달빛은 금빛으로 조금 */
  tintLights(hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, hemiBase: number, sunBase: number) {
    hemi.color.setHex(hemiBase).lerp(VIOLET, this.clock.value * 0.3);
    sun.color.setHex(sunBase).lerp(WARM, this.clock.value * 0.7);
  }

  dispose() {
    for (const o of this.owned) o.dispose();
  }
}

const TWINKLE = [0xff64c8, 0x62aef0, 0xffb020, 0x3ddc6a, 0xd6b6f6, 0xff5a3c].map((h) => new THREE.Color(h));

/** 전구 i 의 색: 원래 색에서 색색으로 천천히 바뀌며 (전구마다 어긋나게) 은은히 반짝임. 깜빡임은 1초에 한 번 아래 */
export function twinkle(out: THREE.Color, base: THREE.Color, i: number, t: number, s: number): THREE.Color {
  const u = t * 0.45 + i * 0.37;
  const k = Math.floor(u);
  const f = Math.min(1, (u - k) * 3);
  const bright = 0.72 + 0.28 * Math.sin(t * 3.4 + i * 2.1);
  out.copy(TWINKLE[(k + i) % TWINKLE.length]).lerp(TWINKLE[(k + i + 1) % TWINKLE.length], f).multiplyScalar(bright);
  return out.lerp(base, 1 - s);
}
