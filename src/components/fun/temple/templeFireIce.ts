// 갈림길의 불과 얼음 (TODO 115): 롱·숏 전체 개수를 보여 주는 한 쌍. 왼쪽(서쪽) 불 = 롱, 오른쪽(동쪽) 얼음 = 숏.
// 우세한 쪽이 커지고 화려해진다: 불은 불길·불티·빛 번짐, 얼음은 결정·반짝임·찬 안개가 늘어남.
// 가벼움 규칙: 새 조명 없음. 불길 네모 1 + 결정 InstancedMesh 1 + 점 묶음 1 + 이름판 2 (그리기 최대 5번).
// 점은 시각으로만 정해지는 자리라 상태가 없고, 그리기 루프에서 할당하지 않는다. 멀면 통째로 그리지 않음.
import * as THREE from 'three';
import { segmentBoxT } from './templeCamera.ts';
import { BOARD_BG, BOARD_EDGE, BOARD_FONT } from './templeDecor.ts';
import { FIRE_ICE, FIRE_ICE_MAX_H } from './templeWorld.ts';

export type FireIceSide = 'fire' | 'ice';

/** 한 쪽의 모습: h = 받침 위 높이 (m), fancy = 화려함 0~1 (우세할 때만 0 보다 큼) */
export interface FireIceLevel {
  h: number;
  fancy: number;
}

/** 아무도 안 눌렀을 때 (작은 불씨·작은 결정) */
export const IDLE_H = 0.8;
const MIN_H = 1.5;

/**
 * 크기: 전체 롱·숏 중 그 쪽 몫(share)이 크게, 최대 개수 대비 찬 정도(full)가 조금 정함.
 * 비기면 둘이 같고, 지는 쪽은 1.5 m 까지 작아지고, 모두 한쪽으로 가득 차면 7 m
 */
export function fireIceLevels(long: number, short: number, max: number): Record<FireIceSide, FireIceLevel> {
  const total = long + short;
  if (total <= 0) return { fire: { h: IDLE_H, fancy: 0 }, ice: { h: IDLE_H, fancy: 0 } };
  const full = Math.sqrt(Math.min(1, total / Math.max(1, max)));
  const one = (n: number): FireIceLevel => {
    const share = n / total;
    return {
      h: MIN_H + (FIRE_ICE_MAX_H - MIN_H) * share * (0.65 + 0.35 * full),
      fancy: Math.max(0, share * 2 - 1) * (0.5 + 0.5 * full),
    };
  };
  return { fire: one(long), ice: one(short) };
}

/** 얼음 결정 하나: 가운데에서 떨어진 자리, 기울기, 높이·굵기 비율, 나타나기 시작하는 화려함 (음수 = 늘 있음) */
interface Crystal {
  x: number;
  z: number;
  tiltX: number;
  tiltZ: number;
  h: number;
  r: number;
  from: number;
}
export const CRYSTALS: readonly Crystal[] = [
  { x: 0, z: 0, tiltX: 0.02, tiltZ: -0.04, h: 1, r: 0.17, from: -1 },
  { x: -0.34, z: 0.16, tiltX: 0.1, tiltZ: 0.24, h: 0.62, r: 0.12, from: -1 },
  { x: 0.36, z: 0.1, tiltX: 0.08, tiltZ: -0.27, h: 0.7, r: 0.13, from: -1 },
  { x: 0.06, z: 0.42, tiltX: 0.3, tiltZ: -0.05, h: 0.45, r: 0.11, from: -1 },
  { x: -0.2, z: -0.36, tiltX: -0.24, tiltZ: 0.16, h: 0.74, r: 0.12, from: 0.05 },
  { x: 0.28, z: -0.34, tiltX: -0.22, tiltZ: -0.18, h: 0.56, r: 0.11, from: 0.15 },
  { x: -0.62, z: -0.06, tiltX: -0.03, tiltZ: 0.46, h: 0.5, r: 0.1, from: 0.25 },
  { x: 0.64, z: -0.04, tiltX: -0.02, tiltZ: -0.5, h: 0.52, r: 0.1, from: 0.35 },
  { x: -0.34, z: 0.5, tiltX: 0.42, tiltZ: 0.3, h: 0.36, r: 0.09, from: 0.45 },
  { x: 0.42, z: 0.48, tiltX: 0.4, tiltZ: -0.34, h: 0.38, r: 0.09, from: 0.55 },
  { x: 0.02, z: -0.62, tiltX: -0.5, tiltZ: 0.02, h: 0.46, r: 0.1, from: 0.65 },
];

const EMBERS = 44;
const GLINTS = 26;
const MISTS = 14;
const GLOWS = 2; // 불·얼음 뒤 빛 번짐
/** 점 수 (시험용) */
export const FIRE_ICE_POINTS = EMBERS + GLINTS + MISTS + GLOWS;
/** 이보다 멀면 안 그림 (m) */
const FAR_M = 85;
const EASE_PER_S = 3.2; // 크기가 따라가는 빠르기 (약 1초)
const LABEL_EVERY_S = 0.2;
const BASE_TOP = FIRE_ICE.baseH;

const FLAME_VERT = `
uniform float uW;
uniform float uH;
varying vec2 vP;
void main() {
  // y 축으로만 카메라를 보는 네모 (x −1..1, y 0..1)
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 d = cameraPosition - c;
  vec3 r = normalize(vec3(d.z, 0.0, -d.x));
  vP = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + r * position.x * uW + vec3(0.0, position.y * uH, 0.0), 1.0);
}`;
const FLAME_FRAG = `
uniform float uTime;
uniform float uFancy;
uniform float uAlpha;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
varying vec2 vP;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 3.1) * 0.15; }
void main() {
  float y = vP.y;
  float freq = mix(2.0, 3.0, uFancy);
  float n = fbm(vec2(vP.x * freq, y * 2.6 - uTime * 1.5));
  float lick = fbm(vec2(vP.x * freq * 1.8 + 11.0, y * 1.7 - uTime * 2.1));
  float x = vP.x + (n - 0.5) * 0.75 * y;
  // 아래는 둥글고 위로 갈수록 좁아짐. 화려할수록 갈래가 많고 넓음
  float w = mix(0.62, 0.8, uFancy) * pow(max(0.0, 1.0 - y), 0.72) * smoothstep(-0.12, 0.2, y);
  float v = 1.0 - abs(x) / (w + 0.02) + (lick - 0.5) * (0.5 + 1.3 * y);
  v -= y * 0.28;
  float a = smoothstep(0.0, 0.07, v) * smoothstep(1.0, 0.9, y) * smoothstep(1.0, 0.85, abs(vP.x));
  if (a * uAlpha < 0.01) discard;
  vec3 c = mix(uC0, uC1, smoothstep(0.08, 0.14, v));
  c = mix(c, uC2, smoothstep(0.34, 0.4, v));
  c = mix(c, uC3, smoothstep(0.66, 0.72, v));
  // 미리 곱한 알파: 살짝 더하는 섞기라 밤에는 빛나고 낮에도 바래지 않음
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a * uAlpha, a * uAlpha * 0.88);
}`;

const DOT_VERT = `
attribute float size;
attribute vec4 tint;
attribute float add;
uniform float scale;
varying vec4 vTint;
varying float vAdd;
void main() {
  vTint = tint;
  vAdd = add;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = tint.a > 0.004 ? size * scale / -mv.z : 0.0;
  gl_Position = projectionMatrix * mv;
}`;
const DOT_FRAG = `
uniform sampler2D map;
varying vec4 vTint;
varying float vAdd;
void main() {
  float a = texture2D(map, gl_PointCoord).a * vTint.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vTint.rgb, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vAdd));
}`;

/** 육각 결정 (높이 1, 반지름 1): 아래는 짙은 파랑, 끝은 거의 흰색 */
function crystalGeometry(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.86, 1, 0.74, 6, 1, true);
  body.translate(0, 0.37, 0);
  const tip = new THREE.ConeGeometry(0.86, 0.26, 6, 1, true);
  tip.translate(0, 0.87, 0);
  const pos: number[] = [];
  const col: number[] = [];
  const lo = new THREE.Color(0x3f8fd6);
  const hi = new THREE.Color(0xe6f8ff);
  const c = new THREE.Color();
  for (const g of [body, tip]) {
    const flat = g.toNonIndexed();
    const p = flat.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      c.copy(lo).lerp(hi, Math.pow(Math.max(0, p.getY(i)), 0.8));
      col.push(c.r, c.g, c.b);
    }
    flat.dispose();
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

const fract = (v: number) => v - Math.floor(v);
/** 번호로 정해지는 0~1 */
const rnd = (i: number) => fract(Math.sin(i * 127.1 + 3.7) * 43758.5453);

interface Label {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  text: string;
}

export class TempleFireIce {
  readonly group = new THREE.Group();
  private flameMat: THREE.ShaderMaterial;
  private iceMat = new THREE.MeshPhongMaterial({
    vertexColors: true,
    flatShading: true,
    specular: 0xffffff,
    shininess: 70,
    emissive: 0x16405f,
    transparent: true,
    opacity: 0.92,
  });
  private ice: THREE.InstancedMesh;
  private dots: THREE.Points;
  private dotMat: THREE.ShaderMaterial;
  private pos = new Float32Array(FIRE_ICE_POINTS * 3);
  private tint = new Float32Array(FIRE_ICE_POINTS * 4);
  private size = new Float32Array(FIRE_ICE_POINTS);
  private attrs: THREE.BufferAttribute[] = [];
  private disposables: { dispose: () => void }[] = [];
  private labels: Record<FireIceSide, Label | null> = { fire: null, ice: null };
  private counts = { long: 0, short: 0 };
  private labelWait = 0;
  private labelDirty = false;
  private goal = fireIceLevels(0, 0, 0);
  private shown = fireIceLevels(0, 0, 0);
  private iceDrawn = -1;
  private seen: Record<FireIceSide, number> = { fire: 1, ice: 1 };
  private night = true;
  private time = 0;
  private bufSize = new THREE.Vector2();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  /** 개미를 가리는지 볼 상자 (불, 얼음) */
  private boxes = new Float32Array(12);

  constructor(dot: THREE.Texture) {
    const flameGeo = new THREE.PlaneGeometry(2, 1);
    flameGeo.translate(0, 0.5, 0);
    this.flameMat = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uW: { value: 1 },
        uH: { value: 1 },
        uFancy: { value: 0 },
        uAlpha: { value: 1 },
        uC0: { value: new THREE.Color(0xd42a12) },
        uC1: { value: new THREE.Color(0xff6a13) },
        uC2: { value: new THREE.Color(0xffb52b) },
        uC3: { value: new THREE.Color(0xfff3b8) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const flame = new THREE.Mesh(flameGeo, this.flameMat);
    flame.position.set(FIRE_ICE.fire.x, BASE_TOP - 0.1, FIRE_ICE.fire.z);
    flame.frustumCulled = false; // 크기를 셰이더에서 정함

    const iceGeo = crystalGeometry();
    this.ice = new THREE.InstancedMesh(iceGeo, this.iceMat, CRYSTALS.length);
    this.ice.position.set(FIRE_ICE.ice.x, BASE_TOP - 0.12, FIRE_ICE.ice.z);
    this.ice.frustumCulled = false;

    const dotGeo = new THREE.BufferGeometry();
    const add = new Float32Array(FIRE_ICE_POINTS).fill(1);
    add.fill(0, EMBERS + GLINTS, EMBERS + GLINTS + MISTS); // 안개만 보통 섞기
    this.attrs = [new THREE.BufferAttribute(this.pos, 3), new THREE.BufferAttribute(this.tint, 4), new THREE.BufferAttribute(this.size, 1)];
    this.attrs.forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
    dotGeo.setAttribute('position', this.attrs[0]);
    dotGeo.setAttribute('tint', this.attrs[1]);
    dotGeo.setAttribute('size', this.attrs[2]);
    dotGeo.setAttribute('add', new THREE.BufferAttribute(add, 1));
    this.dotMat = new THREE.ShaderMaterial({
      vertexShader: DOT_VERT,
      fragmentShader: DOT_FRAG,
      uniforms: { map: { value: dot }, scale: { value: 400 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.dots = new THREE.Points(dotGeo, this.dotMat);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 1;
    this.dots.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(this.bufSize);
      this.dotMat.uniforms.scale.value = this.bufSize.y * 0.5;
    };
    this.group.add(flame, this.ice, this.dots);
    this.disposables.push(flameGeo, this.flameMat, iceGeo, this.iceMat, this.ice, dotGeo, this.dotMat);

    // 받침돌 앞 이름판 (남쪽을 봄)
    const plateGeo = new THREE.PlaneGeometry(1.9, 0.7);
    this.disposables.push(plateGeo);
    for (const side of ['fire', 'ice'] as const) {
      const canvas = document.createElement('canvas');
      canvas.width = 380;
      canvas.height = 140;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const mesh = new THREE.Mesh(plateGeo, mat);
      mesh.position.set(FIRE_ICE[side].x, 0.46, FIRE_ICE[side].z + FIRE_ICE.r + 0.04);
      this.group.add(mesh);
      this.labels[side] = { canvas, tex, text: '' };
      this.disposables.push(tex, mat);
    }
    this.drawLabels();

    (['fire', 'ice'] as const).forEach((side, i) => {
      const p = FIRE_ICE[side];
      this.boxes.set([p.x - FIRE_ICE.r, 0, p.z - FIRE_ICE.r, p.x + FIRE_ICE.r, BASE_TOP + FIRE_ICE_MAX_H, p.z + FIRE_ICE.r], i * 6);
    });
  }

  setNight(night: boolean) {
    this.night = night;
    this.iceMat.emissive.setHex(night ? 0x1d5c8a : 0x0d2f48);
  }

  /** 전체 개수가 바뀜 */
  set(long: number, short: number, max: number) {
    this.goal = fireIceLevels(long, short, max);
    if (long === this.counts.long && short === this.counts.short) return;
    this.counts.long = long;
    this.counts.short = short;
    this.labelDirty = true;
  }

  /** 시험용 */
  get state() {
    const r = (v: number) => Math.round(v * 100) / 100;
    return { fire: r(this.shown.fire.h), ice: r(this.shown.ice.h), fireFancy: r(this.shown.fire.fancy), iceFancy: r(this.shown.ice.fancy), visible: this.group.visible };
  }

  /** 프레임마다. cam = 카메라, (ax, az) = 내 개미 자리 (m): 개미를 가리면 옅어짐 */
  step(dt: number, cam: THREE.Vector3, ax: number, az: number) {
    this.time = (this.time + dt) % 3600;
    const k = 1 - Math.exp(-EASE_PER_S * dt);
    for (const side of ['fire', 'ice'] as const) {
      this.shown[side].h += (this.goal[side].h - this.shown[side].h) * k;
      this.shown[side].fancy += (this.goal[side].fancy - this.shown[side].fancy) * k;
    }
    this.labelWait -= dt;
    const d = Math.hypot(cam.x, cam.z - FIRE_ICE.fire.z);
    this.group.visible = d < FAR_M;
    if (!this.group.visible) return;
    if (this.labelDirty && this.labelWait <= 0) this.drawLabels();

    const far = Math.min(1, Math.max(0, (FAR_M - d) / 30));
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 'fire' : 'ice';
      const hides = segmentBoxT(ax, 1, az, cam.x, cam.y, cam.z, this.boxes, i, 0.3) < 1;
      this.seen[side] += ((hides ? 0.3 : 1) - this.seen[side]) * Math.min(1, dt * 6);
    }
    this.stepFlame(far);
    this.stepIce();
    this.stepDots(far);
  }

  private stepFlame(far: number) {
    const { h, fancy } = this.shown.fire;
    const u = this.flameMat.uniforms;
    u.uTime.value = this.time;
    u.uH.value = h * (1 + 0.03 * Math.sin(this.time * 5.3));
    u.uW.value = 0.55 + h * (0.26 + 0.06 * fancy);
    u.uFancy.value = fancy;
    u.uAlpha.value = far * this.seen.fire;
  }

  /** 결정 행렬은 크기가 바뀔 때만 다시 씀 */
  private stepIce() {
    this.iceMat.opacity = 0.92 * this.seen.ice;
    const { h, fancy } = this.shown.ice;
    const key = h + fancy * 100;
    if (Math.abs(key - this.iceDrawn) < 0.002) return;
    this.iceDrawn = key;
    const spread = 0.5 + h * 0.13;
    const thick = 0.75 + h * 0.5;
    for (let i = 0; i < CRYSTALS.length; i++) {
      const c = CRYSTALS[i];
      const on = c.from < 0 ? 1 : Math.min(1, Math.max(0, (fancy - c.from) / 0.15));
      this.e.set(c.tiltX, i * 1.3, c.tiltZ);
      this.q.setFromEuler(this.e);
      this.v.set(c.x * spread, 0, c.z * spread);
      const r = Math.max(0.0001, c.r * thick * on);
      this.s.set(r, Math.max(0.0001, h * c.h * on), r);
      this.ice.setMatrixAt(i, this.m4.compose(this.v, this.q, this.s));
    }
    this.ice.instanceMatrix.needsUpdate = true;
  }

  private dot(i: number, x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number) {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.size[i] = size;
    this.tint[i * 4] = r;
    this.tint[i * 4 + 1] = g;
    this.tint[i * 4 + 2] = b;
    this.tint[i * 4 + 3] = a;
  }

  private stepDots(far: number) {
    const t = this.time;
    const f = this.shown.fire;
    const c = this.shown.ice;
    const fp = FIRE_ICE.fire;
    const ip = FIRE_ICE.ice;
    const fa = far * this.seen.fire;
    const ia = far * this.seen.ice;
    let i = 0;
    // 불티: 불길을 타고 흔들리며 올라감. 화려할수록 많고 높이
    const nEmber = 6 + Math.round((EMBERS - 6) * f.fancy);
    for (let k = 0; k < EMBERS; k++, i++) {
      const u = fract(t * (0.22 + rnd(k) * 0.2) + rnd(k + 50));
      const ang = rnd(k + 90) * Math.PI * 2 + t * (rnd(k + 7) - 0.5) * 1.5;
      const rad = (0.2 + f.h * 0.16 * rnd(k + 20)) * (0.6 + u);
      const a = k < nEmber ? Math.min(1, u / 0.1) * (1 - u) * fa : 0;
      this.dot(i, fp.x + Math.cos(ang) * rad, BASE_TOP + u * f.h * (1.05 + 0.45 * rnd(k + 33)), fp.z + Math.sin(ang) * rad, 0.14 + 0.12 * rnd(k + 5), 1, 0.45 + 0.3 * (1 - u), 0.12, a);
    }
    // 얼음 반짝임: 결정 둘레에서 반짝 켜졌다 꺼짐
    const nGlint = 4 + Math.round((GLINTS - 4) * c.fancy);
    for (let k = 0; k < GLINTS; k++, i++) {
      const cyc = t * (0.35 + rnd(k + 200) * 0.3) + rnd(k + 210);
      const turn = Math.floor(cyc);
      const tw = Math.sin(fract(cyc) * Math.PI);
      const ang = rnd(k + 220 + turn * 1.7) * Math.PI * 2;
      const y = rnd(k + 230 + turn * 2.3);
      const rad = (0.25 + c.h * 0.13) * (1.1 - 0.7 * y);
      this.dot(i, ip.x + Math.cos(ang) * rad, BASE_TOP + 0.1 + y * c.h * 0.95, ip.z + Math.sin(ang) * rad, 0.3 + 0.3 * c.fancy, 0.8, 0.95, 1, k < nGlint ? tw * tw * tw * ia : 0);
    }
    // 찬 안개: 받침 위에서 바깥으로 흘러내림 (우세할 때)
    for (let k = 0; k < MISTS; k++, i++) {
      const u = fract(t * 0.11 + k / MISTS);
      const ang = k * 2.4 + t * 0.05;
      const rad = 0.5 + u * (1.4 + c.h * 0.2);
      const a = Math.sin(u * Math.PI) * (this.night ? 0.16 : 0.3) * Math.min(1, c.fancy * 1.6) * ia;
      this.dot(i, ip.x + Math.cos(ang) * rad, 0.35 + (1 - u) * BASE_TOP, ip.z + Math.sin(ang) * rad, 1.5 + u * 1.6, 0.72, 0.87, 0.97, a);
    }
    // 빛 번짐 (조명 대신)
    const glow = this.night ? 0.34 : 0.1;
    this.dot(i++, fp.x, BASE_TOP + f.h * 0.4, fp.z, 2 + f.h * 1.9, 1, 0.42, 0.1, glow * (0.55 + 0.45 * f.fancy) * (0.94 + 0.06 * Math.sin(t * 7.1)) * fa);
    this.dot(i, ip.x, BASE_TOP + c.h * 0.4, ip.z, 2 + c.h * 1.7, 0.25, 0.6, 1, glow * (0.4 + 0.6 * c.fancy) * ia);
    for (let k = 0; k < this.attrs.length; k++) this.attrs[k].needsUpdate = true;
  }

  private drawLabels() {
    this.labelDirty = false;
    this.labelWait = LABEL_EVERY_S;
    this.drawLabel('fire', `롱 ${this.counts.long}`, '#ff6b6b');
    this.drawLabel('ice', `숏 ${this.counts.short}`, '#6ea8ff');
  }

  private drawLabel(side: FireIceSide, text: string, color: string) {
    const l = this.labels[side];
    if (!l || l.text === text) return;
    const ctx = l.canvas.getContext('2d');
    if (!ctx) return;
    l.text = text;
    const { width: w, height: h } = l.canvas;
    ctx.fillStyle = BOARD_BG;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = BOARD_EDGE;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 88px ${BOARD_FONT}`;
    ctx.fillText(text, w / 2, h / 2 + 4, w - 40);
    l.tex.needsUpdate = true;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
