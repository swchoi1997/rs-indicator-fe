// 기도 게이지 축포 (TODO 080 → 082 진짜 불꽃놀이): 단계가 오르면 제단 앞, 화면과 카메라 사이 공중에서 불꽃놀이.
// 발사체가 반짝이는 꼬리를 끌며 솟아 꼭대기에서 터지고, 불티는 꼬리(머리 + 잔상 3점)를 남긴다.
// 불꽃 종류: 둥근(peony)·국화(chrysanthemum)·버드나무(willow, 금색으로 축 처짐)·고리(ring)·갈라짐(crossette)·반짝이(crackle).
// 터지는 순간 가운데가 번쩍이고 (장면 빛도 잠깐 밝게: flash 값을 장면이 읽음), 낮에는 옅은 회색 연기가 남았다 흩어진다.
// 가벼움 규칙: 점 10240개(불티 자리 2560개 × 머리+잔상 3) + 번쩍임·연기 144개를 처음에 한 번만 만들어 돌려 쓴다.
// 그리기 루프에서 할당 없음, 쉴 때는 아무것도 그리지 않음, 터지는 동안 그리기 2번 (불티 1 + 번쩍임·연기 1).
// 느린 기기(픽셀 비율을 이미 낮춘 경우)는 setLite(true) 로 불티 수를 절반으로.
import * as THREE from 'three';

/** 불꽃이 터지는 공간 (m): 가운데와 좌우·위아래·앞뒤로 흩어지는 폭 */
export interface FireworksBox {
  x: number;
  y: number;
  z: number;
  spreadX: number;
  spreadY: number;
  spreadZ: number;
}

export interface FireworksArea extends FireworksBox {
  /** 발사체가 출발하는 높이 (바닥) */
  launchY: number;
  /** 불꽃의 앞뒤 납작함 (0~1): 뒷벽에 박히지 않게 앞뒤로만 눌러 둠 (카메라에는 둥글게 보임) */
  squashZ: number;
}

export type ShellKind = 'peony' | 'chrysanthemum' | 'willow' | 'ring' | 'crossette' | 'crackle';
export const SHELL_KINDS: readonly ShellKind[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'crossette', 'crackle'];

/** 축포 순서표 한 줄: 언제(초) 어떤 불꽃을 어디로 쏘는지 */
export interface FireworkShot {
  /** 발사 시각 (초, 축포 시작부터) */
  at: number;
  shell: ShellKind;
  /** 앞뒤 자리 −1..1 (−1 = 화면 쪽, 1 = 카메라 쪽): 3단계는 깊이를 엇갈림 */
  zn: number;
  /** 크기 배율 (퍼지는 속도·점 크기·번쩍임) */
  scale: number;
  /** 가로 자리 −1..1 (3단계는 ±1.3 까지 두 화면을 가로질러) */
  xn: number;
}

interface ShellSpec {
  /** 한 발 불티 수 (느린 기기는 절반) */
  sparks: number;
  /** 퍼지는 속도 (m/s) */
  speed: number;
  /** 불티가 사는 시간 (초) */
  life: number;
  /** 공기 저항 (1/s) */
  drag: number;
  /** 중력 (m/s²) */
  gravity: number;
  /** 잔상이 머리를 따라오는 빠르기 (1/s): 작을수록 긴 꼬리 */
  follow: number;
  /** 점 크기 (m) */
  size: number;
}

// 퍼지는 반지름 ≈ speed / drag (배율 1에서 약 5.5m: 입장 화면에서 캔버스 폭의 1/4 남짓)
export const SHELLS: Record<ShellKind, ShellSpec> = {
  peony: { sparks: 140, speed: 8.4, life: 1.9, drag: 1.5, gravity: 2.4, follow: 13, size: 0.6 },
  chrysanthemum: { sparks: 130, speed: 8.4, life: 2.2, drag: 1.4, gravity: 2.2, follow: 7, size: 0.54 },
  willow: { sparks: 110, speed: 13, life: 3.8, drag: 2.3, gravity: 1.6, follow: 2.6, size: 0.58 },
  ring: { sparks: 90, speed: 8.4, life: 1.8, drag: 1.5, gravity: 2.0, follow: 12, size: 0.6 },
  crossette: { sparks: 30, speed: 8.2, life: 0.65, drag: 1.0, gravity: 2.0, follow: 11, size: 0.7 },
  crackle: { sparks: 64, speed: 8.6, life: 1.1, drag: 1.6, gravity: 2.4, follow: 12, size: 0.5 },
};
const RING_CORE = 16; // 고리 가운데 작은 둥근 불티
const SPLIT_INTO = 4; // 갈라짐: 불티 하나가 4갈래로
const SPLIT_SPEED = 4.6;
const GLITTER = 80; // 반짝이 잔불 수

/** 단계 숫자 → 1..3 (그 밖은 0 = 축포 없음) */
export function tierOf(tier: number): 0 | 1 | 2 | 3 {
  return tier >= 3 ? 3 : tier === 2 ? 2 : tier === 1 ? 1 : 0;
}

/** 108배를 마친 개미 위 작은 축포 (TODO 109): 2발 (둥근 + 국화) */
export function bowScript(rand: () => number = Math.random): FireworkShot[] {
  return [
    { at: 0, shell: 'peony', zn: rand() * 2 - 1, scale: 1, xn: -0.55 + rand() * 0.3 },
    { at: 0.45, shell: 'chrysanthemum', zn: rand() * 2 - 1, scale: 1, xn: 0.25 + rand() * 0.3 },
  ];
}

/**
 * 단계별 축포 순서표 (TODO 116: 단계마다 확실히 커짐).
 * 1 = "2단계!" 3초에 8발 (1.5배), 2 = "3단계!" 6초에 20발 (2배, 마지막 6발 동시),
 * 3 = "3단계 달성!" 10초에 36발 (2.3배): 24발 + 피날레 7발 동시 + 금빛 버드나무 커튼 5발
 */
export function tierScript(tier: 1 | 2 | 3, rand: () => number = Math.random): FireworkShot[] {
  const shots: FireworkShot[] = [];
  const add = (at: number, shell: ShellKind, zn: number, scale: number, xn: number) => shots.push({ at, shell, zn, scale, xn });
  // 차례로 쏘는 n발: 좌우·앞뒤를 번갈아, 가로 ±wide 안에 고르지 않게
  const barrage = (n: number, every: number, kinds: ShellKind[], scale: number, wide: number) => {
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 1 ? 1 : -1;
      add(i * every + rand() * every * 0.25, kinds[i % kinds.length], (i % 4 < 2 ? 1 : -1) * (0.3 + rand() * 0.7), scale, side * (0.1 + rand() * 0.9) * wide);
    }
  };
  const salvo = (at: number, kinds: ShellKind[], scale: number, wide: number) =>
    kinds.forEach((k, i) => add(at, k, i % 2 === 0 ? -0.8 : 0.8, scale, -wide + (2 * wide * i) / (kinds.length - 1)));
  if (tier === 1) {
    barrage(8, 0.4, ['peony', 'chrysanthemum', 'ring', 'peony', 'crackle', 'chrysanthemum', 'crossette', 'peony'], 1.5, 0.9);
  } else if (tier === 2) {
    barrage(14, 0.34, ['peony', 'ring', 'chrysanthemum', 'crackle', 'willow', 'crossette', 'peony'], 1.9, 1.1);
    salvo(5.4, ['chrysanthemum', 'peony', 'crossette', 'ring', 'peony', 'chrysanthemum'], 2, 1.1);
  } else {
    barrage(24, 0.32, ['peony', 'chrysanthemum', 'ring', 'crossette', 'crackle', 'willow', 'chrysanthemum', 'peony'], 2.1, 1.3);
    salvo(8.3, ['peony', 'chrysanthemum', 'ring', 'crossette', 'crackle', 'chrysanthemum', 'peony'], 2.3, 1.3);
    // 금빛 버드나무 커튼: 화면 앞을 가로로 덮으며 천천히 늘어짐
    [-1.1, -0.55, 0, 0.55, 1.1].forEach((xn, i) => add(9.2 + i * 0.12, 'willow', -0.3, 2.3, xn));
  }
  return shots;
}

// 색은 DESIGN 스티커 팔레트 (주황·분홍·하늘·초록·보라·청록) + 금빛·흰빛
const GOLD = 0xffb020;
const PALE = 0xfff2cc;
const ORANGE = 0xdd5b00;
const WHITE = 0xffffff;
const WHITE_C = new THREE.Color(WHITE);
const TIER_COLORS: Record<1 | 2 | 3, number[]> = {
  1: [GOLD, 0xff64c8, PALE],
  2: [GOLD, 0xff64c8, 0x62aef0, 0xd6b6f6, PALE],
  3: [GOLD, 0xff64c8, 0x62aef0, 0x1aae39, 0xd6b6f6, ORANGE, 0x2a9d99, WHITE],
};
const SMOKE_DAY = 0xb9b4ad;
const SMOKE_NIGHT = 0xb8bcc8;

/** 머리 + 잔상 3점 (같은 점 묶음, 그리기 추가 없음) */
export const TRAIL = 4;
/** 불티 자리 수 (앞쪽 ROCKET_MAX 자리는 발사체 몫) */
export const SPARK_SLOTS = 2560;
/** 불티 점 버퍼 크기 (머리 + 잔상): 넘치면 가장 오래된 자리부터 다시 씀 */
export const FIREWORK_POOL = SPARK_SLOTS * TRAIL;
/** 번쩍임·연기 점 수 */
export const FX_POOL = 144;
/** 한꺼번에 나는 발사체 수 상한 */
export const ROCKET_MAX = 24;
/** 기다리는 발 수 상한 (3단계 36발 × 여러 번) */
const QUEUE_MAX = 128;

const K_SPARK = 0;
const K_EMBER = 1; // 발사체 꼬리 불똥
const K_GLITTER = 2; // 반짝이 잔불 (번쩍번쩍)
const K_SPLIT = 3; // 갈라지는 불티 (죽을 때 4갈래)
const TW_NONE = 0;
const TW_END = 1; // 끝 무렵 반짝이며 사라짐
const TW_ALWAYS = 2; // 버드나무: 내내 은은히 반짝
const FX_FLASH = 0;
const FX_SMOKE = 1;

const HOT_S = 0.14; // 터진 직후 하얗게 뜨거운 시간
const GHOST_A = [0, 0.62, 0.4, 0.22]; // 잔상 밝기
const GHOST_S = [1, 0.86, 0.72, 0.58]; // 잔상 크기
const ROCKET_FOLLOW = 24;
const ROCKET_SIZE = 0.5;
const EMBER_RATE = 70; // 발사체 꼬리 불똥 (개/초)
const FLASH_S = 0.3;
const FLASH_SCALE_MAX = 1.35; // 번쩍임은 이 배율까지만 커짐 (불꽃은 더 커져도)
const FLASH_GAP_S = 0.34; // 장면 전체 번쩍임 사이 (초)
const FLASH_SIZE = 16; // m (배율 1): 크게 번지는 빛
const FLASH_CORE_S = 0.14;
const FLASH_CORE_SIZE = 5.5; // m: 가운데 하얀 섬광
const SMOKE_S = 4.2;
const WIND = 0.35; // 연기가 옆으로 흐르는 바람 (m/s)
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 고른 구 방향 (피보나치)

// 점마다 크기·RGBA 를 갖는 점 셰이더 (PointsMaterial 과 같은 원근 크기, 안개 포함).
// 가운데는 하얗게 뜨거운 심 (core), 바깥은 불티 색 번짐.
const VERT = `
attribute float size;
attribute vec4 tint;
uniform float scale;
varying vec4 vTint;
#include <fog_pars_vertex>
void main() {
  vTint = tint;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = tint.a > 0.002 ? size * scale / -mvPosition.z : 0.0;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const FRAG = `
uniform sampler2D map;
uniform float core;
varying vec4 vTint;
#include <fog_pars_fragment>
void main() {
  float m = texture2D(map, gl_PointCoord).a;
  float a = vTint.a * m;
  if (a < 0.003) discard;
  float hot = m * m * m * m * core;
  gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0), hot), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

function pointsMaterial(dot: THREE.Texture, scale: THREE.IUniform<number>, core: number): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
  // merge 는 값을 복사하므로 그림·배율은 나중에 붙임 (배율은 두 재질이 같은 칸을 씀)
  uniforms.map = { value: dot };
  uniforms.scale = scale;
  uniforms.core = { value: core };
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export class TempleFireworks {
  /** 불티 (발사체·불티·잔상·불똥·반짝이) */
  readonly points: THREE.Points;
  /** 번쩍임·연기 */
  readonly fx: THREE.Points;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  private fxGeo = new THREE.BufferGeometry();
  private fxMat: THREE.ShaderMaterial;
  private scaleU: THREE.IUniform<number> = { value: 400 };
  private bufSize = new THREE.Vector2();

  // 점 버퍼 (불티 자리 s 의 머리 = 점 s*4, 잔상 = s*4+1..3)
  private pos = new Float32Array(FIREWORK_POOL * 3);
  private tint = new Float32Array(FIREWORK_POOL * 4);
  private size = new Float32Array(FIREWORK_POOL);
  private posAttr: THREE.BufferAttribute;
  private tintAttr: THREE.BufferAttribute;
  private sizeAttr: THREE.BufferAttribute;
  // 불티 자리마다
  private vel = new Float32Array(SPARK_SLOTS * 3);
  private base = new Float32Array(SPARK_SLOTS * 3);
  private alt = new Float32Array(SPARK_SLOTS * 3); // 식으며 바뀌는 색
  private life = new Float32Array(SPARK_SLOTS);
  private maxLife = new Float32Array(SPARK_SLOTS);
  private wait = new Float32Array(SPARK_SLOTS); // 나타나기 전 기다림 (반짝이)
  private drag = new Float32Array(SPARK_SLOTS);
  private grav = new Float32Array(SPARK_SLOTS);
  private follow = new Float32Array(SPARK_SLOTS);
  private psize = new Float32Array(SPARK_SLOTS);
  private kind = new Uint8Array(SPARK_SLOTS);
  private twk = new Uint8Array(SPARK_SLOTS);
  private next = ROCKET_MAX;
  /** 쓴 적 있는 가장 높은 자리 + 1 (올리는 범위·그리는 범위) */
  private hi = 0;
  private live = 0;
  private spawned = 0;

  // 발사체 (자리 r = 불티 자리 r)
  private rOn = new Uint8Array(ROCKET_MAX);
  private rFrom = new Float32Array(ROCKET_MAX * 3);
  private rTo = new Float32Array(ROCKET_MAX * 3);
  private rDur = new Float32Array(ROCKET_MAX);
  private rAge = new Float32Array(ROCKET_MAX);
  private rAcc = new Float32Array(ROCKET_MAX);
  private rShell = new Uint8Array(ROCKET_MAX);
  private rScale = new Float32Array(ROCKET_MAX);
  private rSquash = new Float32Array(ROCKET_MAX);
  private rC1 = new Uint32Array(ROCKET_MAX);
  private rC2 = new Uint32Array(ROCKET_MAX);
  private rockets = 0;

  // 번쩍임·연기
  private fxPos = new Float32Array(FX_POOL * 3);
  private fxTint = new Float32Array(FX_POOL * 4);
  private fxSize = new Float32Array(FX_POOL);
  private fxVel = new Float32Array(FX_POOL * 3);
  private fxCol = new Float32Array(FX_POOL * 3);
  private fxLife = new Float32Array(FX_POOL);
  private fxMax = new Float32Array(FX_POOL);
  private fxS0 = new Float32Array(FX_POOL);
  private fxS1 = new Float32Array(FX_POOL);
  private fxKind = new Uint8Array(FX_POOL);
  private fxAttrs: THREE.BufferAttribute[];
  private fxNext = 0;
  private fxLive = 0;

  // 기다리는 발
  private qAt = new Float64Array(QUEUE_MAX);
  private qShell = new Uint8Array(QUEUE_MAX);
  private qZ = new Float32Array(QUEUE_MAX);
  private qTier = new Uint8Array(QUEUE_MAX);
  private qScale = new Float32Array(QUEUE_MAX);
  private qX = new Float32Array(QUEUE_MAX);
  private qn = 0;

  private clock = 0;
  private flashV = 0;
  private flashWait = 0;
  private night = true;
  private lite = false;
  /** 첫 프레임에 셰이더를 미리 만들어 두려고 잠깐 보이게 (그릴 점 0개) */
  private warm = 2;
  private area: FireworksArea;
  private rand: () => number;
  private tmp = new THREE.Color();

  constructor(dot: THREE.Texture, area: FireworksArea, rand: () => number = Math.random) {
    this.area = area;
    this.rand = rand;
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.tintAttr = new THREE.BufferAttribute(this.tint, 4);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1);
    for (const a of [this.posAttr, this.tintAttr, this.sizeAttr]) a.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('tint', this.tintAttr);
    this.geo.setAttribute('size', this.sizeAttr);
    this.geo.setDrawRange(0, 0);
    this.mat = pointsMaterial(dot, this.scaleU, 0.6);
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2; // 반투명 화면·연기 위에

    this.fxAttrs = [new THREE.BufferAttribute(this.fxPos, 3), new THREE.BufferAttribute(this.fxTint, 4), new THREE.BufferAttribute(this.fxSize, 1)];
    this.fxAttrs.forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
    this.fxGeo.setAttribute('position', this.fxAttrs[0]);
    this.fxGeo.setAttribute('tint', this.fxAttrs[1]);
    this.fxGeo.setAttribute('size', this.fxAttrs[2]);
    this.fxGeo.setDrawRange(0, 0);
    this.fxMat = pointsMaterial(dot, this.scaleU, 0.4); // 번쩍임 가운데 하얀 심 (연기는 흰색에 가까워 티 안 남)
    this.fx = new THREE.Points(this.fxGeo, this.fxMat);
    this.fx.frustumCulled = false;
    this.fx.renderOrder = 1; // 연기는 불티 뒤에
    // 점 크기 배율 = 그리는 버퍼 높이의 절반 (PointsMaterial 과 같음). 할당 없음
    this.points.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(this.bufSize);
      this.scaleU.value = this.bufSize.y * 0.5;
    };
    this.fx.onBeforeRender = this.points.onBeforeRender;
  }

  /** 밤(다크)은 빛을 더하고, 낮(라이트)은 밝은 하늘에서 바래지 않게 보통 섞기 + 연기 */
  setNight(night: boolean) {
    this.night = night;
    const b = night ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mat.uniforms.core.value = night ? 0.6 : 0.25;
    if (this.mat.blending === b) return;
    this.mat.blending = b;
    this.fxMat.blending = b;
    this.mat.needsUpdate = true;
    this.fxMat.needsUpdate = true;
  }

  /** 느린 기기: 불티 수 절반 */
  setLite(lite: boolean) {
    this.lite = lite;
  }

  /** 터지는 순간 번쩍임 세기 0~1 (장면이 빛 밝기에 씀) */
  get flash(): number {
    return this.flashV;
  }

  /** 108배를 마친 축포 예약 (2발) */
  celebrateBow() {
    this.enqueue(bowScript(this.rand), 1);
  }

  /** 단계 축포 예약. tier 1 = 8발, 2 = 20발, 3 = 36발 (순서표는 tierScript) */
  celebrate(tier: number) {
    const t = tierOf(tier);
    if (t !== 0) this.enqueue(tierScript(t, this.rand), t);
  }

  private enqueue(shots: FireworkShot[], t: 1 | 2 | 3) {
    for (const s of shots) {
      if (this.qn >= QUEUE_MAX) break;
      this.qAt[this.qn] = this.clock + s.at;
      this.qShell[this.qn] = SHELL_KINDS.indexOf(s.shell);
      this.qZ[this.qn] = s.zn;
      this.qTier[this.qn] = t;
      this.qScale[this.qn] = s.scale;
      this.qX[this.qn] = s.xn;
      this.qn += 1;
    }
    this.warm = 0;
    this.points.visible = true;
    this.fx.visible = true;
  }

  /** 지금 살아 있는 불티 수·기다리는 발 수·나는 발사체 수·이번 축포에서 쓴 불티 수 (시험용) */
  get active(): { live: number; queued: number; rockets: number; spawned: number; fx: number } {
    return { live: this.live, queued: this.qn, rockets: this.rockets, spawned: this.spawned, fx: this.fxLive };
  }

  private get idle(): boolean {
    return this.live === 0 && this.qn === 0 && this.rockets === 0 && this.fxLive === 0;
  }

  /** 프레임마다 (dt 초) */
  step(dt: number) {
    if (this.idle) {
      // 처음 두 프레임만 보이게 해 셰이더를 만들어 두고 (점 0개), 그 뒤로는 그리지 않음
      if (this.warm > 0) {
        this.warm -= 1;
        if (this.warm === 0) {
          this.points.visible = false;
          this.fx.visible = false;
        }
      }
      return;
    }
    this.clock += dt;
    this.launchDue();
    this.stepRockets(dt);
    this.stepSparks(dt);
    this.stepFx(dt);
    this.flashV *= Math.exp(-7 * dt);
    this.flashWait = Math.max(0, this.flashWait - dt);

    const n = this.hi * TRAIL;
    this.geo.setDrawRange(0, n);
    this.upload(this.posAttr, n * 3);
    this.upload(this.tintAttr, n * 4);
    this.upload(this.sizeAttr, n);
    this.fxGeo.setDrawRange(0, FX_POOL);
    for (let i = 0; i < this.fxAttrs.length; i++) this.fxAttrs[i].needsUpdate = true;

    if (this.idle) {
      this.points.visible = false;
      this.fx.visible = false;
      this.clock = 0;
      this.flashV = 0;
      this.next = ROCKET_MAX;
      this.hi = 0;
      this.spawned = 0;
    }
  }

  private upload(attr: THREE.BufferAttribute, count: number) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count);
    attr.needsUpdate = true;
  }

  // ── 발사 ──
  private launchDue() {
    let w = 0;
    for (let r = 0; r < this.qn; r++) {
      if (this.qAt[r] <= this.clock) this.launch(r);
      else {
        this.qAt[w] = this.qAt[r];
        this.qShell[w] = this.qShell[r];
        this.qZ[w] = this.qZ[r];
        this.qTier[w] = this.qTier[r];
        this.qScale[w] = this.qScale[r];
        this.qX[w] = this.qX[r];
        w += 1;
      }
    }
    this.qn = w;
  }

  private launch(q: number) {
    const box = this.area;
    const xn = this.qX[q];
    const scale = this.qScale[q];
    const shell = this.qShell[q];
    const tx = box.x + xn * box.spreadX;
    const ty = box.y + (this.rand() * 2 - 1) * box.spreadY + (scale - 1) * 0.5; // 클수록 조금 높이 (화면 위로 잘리지 않을 만큼)
    const tz = box.z + this.qZ[q] * box.spreadZ;
    const colors = TIER_COLORS[(this.qTier[q] as 1 | 2 | 3) || 1];
    const c1 = colors[Math.floor(this.rand() * colors.length)];
    let c2 = colors[Math.floor(this.rand() * colors.length)];
    if (SHELL_KINDS[shell] === 'crackle') c2 = WHITE;
    const squash = this.area.squashZ;
    let r = 0;
    while (r < ROCKET_MAX && this.rOn[r]) r++;
    if (r === ROCKET_MAX) {
      // 발사체 자리가 모자라면 바로 터뜨림
      this.burst(tx, ty, tz, shell, scale, c1, c2, squash);
      return;
    }
    const fy = this.area.launchY;
    const fx = tx * 0.8 + (this.rand() * 2 - 1) * 0.6;
    const o = r * 3;
    this.rFrom[o] = fx;
    this.rFrom[o + 1] = fy;
    this.rFrom[o + 2] = tz + 0.3;
    this.rTo[o] = tx;
    this.rTo[o + 1] = ty;
    this.rTo[o + 2] = tz;
    // 높을수록 오래 (약 0.7~0.95초)
    this.rDur[r] = Math.min(1.1, 0.45 + 0.045 * (ty - fy));
    this.rAge[r] = 0;
    this.rAcc[r] = 0;
    this.rShell[r] = shell;
    this.rScale[r] = scale;
    this.rSquash[r] = squash;
    this.rC1[r] = c1;
    this.rC2[r] = c2;
    this.rOn[r] = 1;
    this.rockets += 1;
    if (r + 1 > this.hi) this.hi = r + 1;
    const v = r * TRAIL * 3;
    for (let j = 0; j < TRAIL; j++) {
      this.pos[v + j * 3] = fx;
      this.pos[v + j * 3 + 1] = fy;
      this.pos[v + j * 3 + 2] = tz + 0.3;
    }
    // 발사 순간 작은 불빛
    this.spawnFx(FX_FLASH, fx, fy + 0.2, tz + 0.3, 0, 0, 0, 0.12, 1.6, 1.6, PALE);
  }

  private stepRockets(dt: number) {
    if (this.rockets === 0) return;
    const kf = 1 - Math.exp(-ROCKET_FOLLOW * dt);
    const rate = EMBER_RATE * (this.lite ? 0.5 : 1);
    this.tmp.setHex(PALE);
    const hr = this.tmp.r;
    const hg = this.tmp.g;
    const hb = this.tmp.b;
    for (let r = 0; r < ROCKET_MAX; r++) {
      if (!this.rOn[r]) continue;
      const age = this.rAge[r] + dt;
      this.rAge[r] = age;
      const u = Math.min(1, age / this.rDur[r]);
      const e = 1 - Math.pow(1 - u, 2.2); // 꼭대기로 갈수록 느려짐
      const o = r * 3;
      const x = this.rFrom[o] + (this.rTo[o] - this.rFrom[o]) * e + Math.sin(age * 21 + r) * 0.05;
      const y = this.rFrom[o + 1] + (this.rTo[o + 1] - this.rFrom[o + 1]) * e;
      const z = this.rFrom[o + 2] + (this.rTo[o + 2] - this.rFrom[o + 2]) * e;
      const v = r * TRAIL;
      if (u >= 1) {
        this.rOn[r] = 0;
        this.rockets -= 1;
        for (let j = 0; j < TRAIL; j++) this.tint[(v + j) * 4 + 3] = 0;
        this.burst(x, y, z, this.rShell[r], this.rScale[r], this.rC1[r], this.rC2[r], this.rSquash[r]);
        continue;
      }
      this.moveHead(v, x, y, z, kf);
      // 머리는 흰 금빛, 꼭대기 가까이 살짝 어두워짐 (타 들어감)
      const dim = 1 - 0.35 * u;
      for (let j = 0; j < TRAIL; j++) {
        const t = (v + j) * 4;
        this.tint[t] = hr * dim;
        this.tint[t + 1] = hg * dim;
        this.tint[t + 2] = hb * dim;
        this.tint[t + 3] = j === 0 ? 1 : GHOST_A[j] * 1.2;
        this.size[v + j] = ROCKET_SIZE * GHOST_S[j];
      }
      // 반짝이는 꼬리 불똥
      this.rAcc[r] += dt * rate;
      while (this.rAcc[r] >= 1) {
        this.rAcc[r] -= 1;
        const s = this.take();
        this.spawn(s, x, y - 0.1, z, (this.rand() - 0.5) * 0.8, -0.4 - this.rand() * 0.9, (this.rand() - 0.5) * 0.8, GOLD, ORANGE, 0.3 + this.rand() * 0.35, 1.2, 3, 0, 0.26, K_EMBER, TW_NONE, 0);
      }
    }
  }

  /** 머리를 옮기고 잔상 3점이 줄지어 따라옴 (따라오는 사슬이라 휘는 길도 그대로 그려짐) */
  private moveHead(v: number, x: number, y: number, z: number, kf: number) {
    const p = this.pos;
    let h = v * 3;
    p[h] = x;
    p[h + 1] = y;
    p[h + 2] = z;
    for (let j = 1; j < TRAIL; j++) {
      const g = h + 3;
      p[g] += (p[h] - p[g]) * kf;
      p[g + 1] += (p[h + 1] - p[g + 1]) * kf;
      p[g + 2] += (p[h + 2] - p[g + 2]) * kf;
      h = g;
    }
  }

  // ── 터짐 ──
  private burst(x: number, y: number, z: number, shell: number, scale: number, c1: number, c2: number, squash: number) {
    const kind = SHELL_KINDS[shell];
    const spec = SHELLS[kind];
    const n = Math.max(4, Math.round(spec.sparks * (this.lite ? 0.5 : 1)));
    const sp = spec.speed * scale;
    const sz = spec.size * Math.sqrt(scale);
    const rot = this.rand() * Math.PI * 2;
    // 버드나무는 금빛, 국화·버드나무는 식으며 주황으로
    const a = kind === 'willow' ? GOLD : c1;
    const b = kind === 'willow' ? PALE : c2;
    const cool = kind === 'chrysanthemum' || kind === 'willow' ? ORANGE : -1;
    const tw = kind === 'willow' ? TW_ALWAYS : kind === 'crackle' ? TW_NONE : TW_END;
    const k = kind === 'crossette' ? K_SPLIT : K_SPARK;
    // 고리: 카메라 쪽으로 조금 기운 평면 (U, W)
    const ry = (this.rand() * 2 - 1) * 0.5;
    const rx = (this.rand() * 2 - 1) * 0.5;
    const ux = Math.cos(ry);
    const uz = -Math.sin(ry);
    const wx = Math.sin(rx) * Math.sin(ry);
    const wy = Math.cos(rx);
    const wz = Math.sin(rx) * Math.cos(ry);
    for (let i = 0; i < n; i++) {
      let dx: number;
      let dy: number;
      let dz: number;
      let spd = sp;
      if (kind === 'ring') {
        const th = (i / n) * Math.PI * 2 + rot;
        const c = Math.cos(th);
        const s = Math.sin(th);
        dx = c * ux + s * wx;
        dy = s * wy;
        dz = c * uz + s * wz;
        spd *= 0.96 + this.rand() * 0.04;
      } else {
        // 고른 구 껍질 (피보나치) + 조금의 흔들림: 또렷한 둥근 불꽃
        dy = 1 - (2 * (i + 0.5)) / n;
        const r = Math.sqrt(1 - dy * dy);
        const th = i * GOLDEN + rot;
        dx = Math.cos(th) * r;
        dz = Math.sin(th) * r;
        spd *= kind === 'willow' ? 0.7 + this.rand() * 0.3 : 0.9 + this.rand() * 0.1;
      }
      const col = kind === 'ring' ? c1 : i % 3 === 0 ? b : a;
      const life = spec.life * (0.85 + this.rand() * 0.3);
      const s = this.take();
      this.spawn(s, x, y, z, dx * spd, dy * spd + 0.4, dz * spd * squash, col, cool < 0 ? col : cool, life, spec.drag, spec.gravity, spec.follow, sz, k, tw, 0);
    }
    if (kind === 'ring') {
      const nc = this.lite ? RING_CORE / 2 : RING_CORE;
      for (let i = 0; i < nc; i++) {
        const dy = 1 - (2 * (i + 0.5)) / nc;
        const r = Math.sqrt(1 - dy * dy);
        const th = i * GOLDEN;
        const spd = sp * 0.32;
        this.spawn(this.take(), x, y, z, Math.cos(th) * r * spd, dy * spd, Math.sin(th) * r * spd * squash, c2, c2, spec.life * 0.8, 1.6, 2, 14, sz * 0.9, K_SPARK, TW_END, 0);
      }
    }
    if (kind === 'crackle') {
      // 터진 뒤 하얀 잔불이 여기저기서 타닥타닥
      const ng = this.lite ? GLITTER / 2 : GLITTER;
      const rad = sp * 0.55;
      for (let i = 0; i < ng; i++) {
        const dy = this.rand() * 2 - 1;
        const r = Math.sqrt(1 - dy * dy);
        const th = this.rand() * Math.PI * 2;
        const d = rad * Math.cbrt(this.rand());
        this.spawn(this.take(), x + Math.cos(th) * r * d, y + dy * d - 0.4, z + Math.sin(th) * r * d * squash, 0, -0.3, 0, WHITE, PALE, 0.25 + this.rand() * 0.25, 0.5, 1.2, 0, 0.5, K_GLITTER, TW_NONE, 0.35 + this.rand() * 0.65);
      }
    }
    // 번쩍임 + 장면 빛
    // 번쩍임: 불꽃 색으로 크게 번지는 빛 + 가운데 하얀 섬광, 장면 빛도 밝게
    const glow = Math.min(scale, FLASH_SCALE_MAX);
    this.tmp.setHex(c1).lerp(WHITE_C, 0.45);
    this.spawnFxC(FX_FLASH, x, y, z, 0, 0, 0, FLASH_S, FLASH_SIZE * glow * 0.7, FLASH_SIZE * glow * 1.1);
    this.spawnFx(FX_FLASH, x, y, z, 0, 0, 0, FLASH_CORE_S, FLASH_CORE_SIZE * glow, FLASH_CORE_SIZE * glow * 1.3, WHITE);
    // 장면 전체 번쩍임: 큰 불꽃이어도 예전 세기까지만, 1초에 3번을 넘지 않게 (TODO 116)
    if (this.flashWait <= 0) {
      this.flashV = Math.min(1, this.flashV + 0.75 * glow);
      this.flashWait = FLASH_GAP_S;
    }
    // 연기 (낮에 잘 보임, 밤에는 불빛 받은 옅은 안개)
    const puffs = this.lite ? 1 : 2;
    for (let i = 0; i < puffs; i++) {
      this.spawnFx(FX_SMOKE, x + (this.rand() - 0.5) * 3, y + (this.rand() - 0.5) * 2, z, WIND + (this.rand() - 0.5) * 0.3, 0.15 + this.rand() * 0.15, 0, SMOKE_S * (0.8 + this.rand() * 0.4), 4 * scale, 10 * scale, this.night ? SMOKE_NIGHT : SMOKE_DAY);
    }
  }

  /** 다음 불티 자리 (넘치면 가장 오래된 자리부터 다시 씀) */
  private take(): number {
    const s = this.next;
    this.next = s + 1 >= SPARK_SLOTS ? ROCKET_MAX : s + 1;
    if (s + 1 > this.hi) this.hi = s + 1;
    if (this.life[s] <= 0) this.live += 1;
    this.spawned += 1;
    return s;
  }

  private spawn(
    s: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    coolColor: number,
    life: number,
    drag: number,
    grav: number,
    follow: number,
    size: number,
    kind: number,
    tw: number,
    wait: number,
  ) {
    const o = s * 3;
    this.vel[o] = vx;
    this.vel[o + 1] = vy;
    this.vel[o + 2] = vz;
    this.tmp.setHex(color);
    this.base[o] = this.tmp.r;
    this.base[o + 1] = this.tmp.g;
    this.base[o + 2] = this.tmp.b;
    this.tmp.setHex(coolColor);
    this.alt[o] = this.tmp.r;
    this.alt[o + 1] = this.tmp.g;
    this.alt[o + 2] = this.tmp.b;
    this.life[s] = life;
    this.maxLife[s] = life;
    this.wait[s] = wait;
    this.drag[s] = drag;
    this.grav[s] = grav;
    this.follow[s] = follow;
    this.psize[s] = size;
    this.kind[s] = kind;
    this.twk[s] = tw;
    const v = s * TRAIL;
    for (let j = 0; j < TRAIL; j++) {
      const p = (v + j) * 3;
      this.pos[p] = x;
      this.pos[p + 1] = y;
      this.pos[p + 2] = z;
      this.tint[(v + j) * 4 + 3] = 0;
    }
  }

  private stepSparks(dt: number) {
    let live = 0;
    for (let s = ROCKET_MAX; s < this.hi; s++) {
      if (this.life[s] <= 0) continue;
      const v = s * TRAIL;
      if (this.wait[s] > 0) {
        this.wait[s] -= dt;
        if (this.wait[s] > 0) {
          live += 1;
          continue;
        }
        this.wait[s] = 0;
      }
      const l = this.life[s] - dt;
      if (l <= 0) {
        this.life[s] = 0;
        for (let j = 0; j < TRAIL; j++) this.tint[(v + j) * 4 + 3] = 0;
        if (this.kind[s] === K_SPLIT) this.split(s);
        continue;
      }
      live += 1;
      this.life[s] = l;
      // 물리: 공기 저항 + 중력
      const o = s * 3;
      const keep = Math.exp(-this.drag[s] * dt);
      this.vel[o] *= keep;
      this.vel[o + 1] = this.vel[o + 1] * keep - this.grav[s] * dt;
      this.vel[o + 2] *= keep;
      const h = v * 3;
      const fol = this.follow[s];
      this.moveHead(v, this.pos[h] + this.vel[o] * dt, this.pos[h + 1] + this.vel[o + 1] * dt, this.pos[h + 2] + this.vel[o + 2] * dt, fol > 0 ? 1 - Math.exp(-fol * dt) : 1);

      // 빛: 처음엔 하얗게 뜨겁고, 식으며 어두워지고 색이 바뀜
      const ml = this.maxLife[s];
      const f = l / ml; // 1 → 0
      const age = ml - l;
      const hot = age < HOT_S ? 1 - age / HOT_S : 0;
      const bright = 0.45 + 0.55 * f;
      let r = (this.alt[o] + (this.base[o] - this.alt[o]) * f) * bright;
      let g = (this.alt[o + 1] + (this.base[o + 1] - this.alt[o + 1]) * f) * bright;
      let b = (this.alt[o + 2] + (this.base[o + 2] - this.alt[o + 2]) * f) * bright;
      r += (1 - r) * hot;
      g += (1 - g) * hot;
      b += (1 - b) * hot;
      const k = this.kind[s];
      let a: number;
      let sz = this.psize[s];
      if (k === K_GLITTER) {
        // 번쩍번쩍 (켜짐·꺼짐), 처음 한 번 크게 '탁'
        a = (Math.sin(age * 70 + s * 5.1) > -0.2 ? 1 : 0.12) * Math.sqrt(f);
        sz *= age < 0.06 ? 1.8 - age / 0.06 * 0.8 : 1;
      } else if (k === K_EMBER) {
        a = f * (0.55 + 0.45 * Math.sin(age * 55 + s));
      } else {
        const tw = this.twk[s];
        a = Math.min(1, f / (tw === TW_ALWAYS ? 0.5 : 0.3));
        if (tw === TW_END && f < 0.4) {
          const t = 0.5 + 0.5 * Math.sin(age * 47 + s * 1.7);
          a *= 0.25 + 0.75 * t * t;
        } else if (tw === TW_ALWAYS) a *= 0.72 + 0.28 * Math.sin(age * 31 + s * 2.9);
      }
      const ghosts = fol > 0;
      for (let j = 0; j < TRAIL; j++) {
        const t = (v + j) * 4;
        const dim = j === 0 ? 1 : 1 - j * 0.12;
        this.tint[t] = r * dim;
        this.tint[t + 1] = g * dim;
        this.tint[t + 2] = b * dim;
        this.tint[t + 3] = j === 0 ? a : ghosts ? a * GHOST_A[j] : 0;
        this.size[v + j] = sz * GHOST_S[j];
      }
    }
    this.live = live;
  }

  /** 갈라짐: 날아가던 불티가 옆으로 4갈래 (진행 방향에 수직인 두 축의 ±) */
  private split(s: number) {
    const o = s * 3;
    const h = s * TRAIL * 3;
    const x = this.pos[h];
    const y = this.pos[h + 1];
    const z = this.pos[h + 2];
    let vx = this.vel[o];
    let vy = this.vel[o + 1];
    let vz = this.vel[o + 2];
    const vl = Math.hypot(vx, vy, vz) || 1;
    vx /= vl;
    vy /= vl;
    vz /= vl;
    // a = v × 위, b = v × a
    let ax = -vz;
    let ay = 0;
    let az = vx;
    const al = Math.hypot(ax, az) || 1;
    ax /= al;
    az /= al;
    const bx = vy * az - vz * ay;
    const by = vz * ax - vx * az;
    const bz = vx * ay - vy * ax;
    this.tmp.setRGB(this.base[o], this.base[o + 1], this.base[o + 2]);
    const color = this.tmp.getHex();
    const n = this.lite ? 2 : SPLIT_INTO;
    const spd = SPLIT_SPEED;
    for (let i = 0; i < n; i++) {
      const sg = i % 2 === 0 ? 1 : -1;
      const useA = i < 2;
      const dx = (useA ? ax : bx) * sg + vx * 0.3;
      const dy = (useA ? ay : by) * sg + vy * 0.3;
      const dz = (useA ? az : bz) * sg + vz * 0.3;
      this.spawn(this.take(), x, y, z, dx * spd, dy * spd, dz * spd, color, color, 1.0 + this.rand() * 0.3, 1.6, 2.2, 13, this.psize[s] * 0.85, K_SPARK, TW_END, 0);
    }
  }

  // ── 번쩍임·연기 ──
  private spawnFx(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, color: number) {
    this.tmp.setHex(color);
    this.spawnFxC(kind, x, y, z, vx, vy, vz, life, s0, s1);
  }

  /** this.tmp 색으로 */
  private spawnFxC(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number) {
    const i = this.fxNext;
    this.fxNext = (i + 1) % FX_POOL;
    if (this.fxLife[i] <= 0) this.fxLive += 1;
    const o = i * 3;
    this.fxPos[o] = x;
    this.fxPos[o + 1] = y;
    this.fxPos[o + 2] = z;
    this.fxVel[o] = vx;
    this.fxVel[o + 1] = vy;
    this.fxVel[o + 2] = vz;
    this.fxCol[o] = this.tmp.r;
    this.fxCol[o + 1] = this.tmp.g;
    this.fxCol[o + 2] = this.tmp.b;
    this.fxLife[i] = life;
    this.fxMax[i] = life;
    this.fxS0[i] = s0;
    this.fxS1[i] = s1;
    this.fxKind[i] = kind;
  }

  private stepFx(dt: number) {
    let n = 0;
    const flashA = this.night ? 1 : 0.55;
    const smokeA = this.night ? 0.07 : 0.26;
    const keep = Math.exp(-0.25 * dt);
    for (let i = 0; i < FX_POOL; i++) {
      if (this.fxLife[i] <= 0) continue;
      const t = i * 4;
      const l = this.fxLife[i] - dt;
      if (l <= 0) {
        this.fxLife[i] = 0;
        this.fxTint[t + 3] = 0;
        continue;
      }
      n += 1;
      this.fxLife[i] = l;
      const u = 1 - l / this.fxMax[i]; // 0 → 1
      const o = i * 3;
      let a: number;
      if (this.fxKind[i] === FX_SMOKE) {
        this.fxVel[o] *= keep;
        this.fxVel[o + 1] *= keep;
        this.fxPos[o] += this.fxVel[o] * dt;
        this.fxPos[o + 1] += this.fxVel[o + 1] * dt;
        this.fxPos[o + 2] += this.fxVel[o + 2] * dt;
        a = smokeA * Math.min(1, u / 0.12) * (1 - u);
        this.fxSize[i] = this.fxS0[i] + (this.fxS1[i] - this.fxS0[i]) * Math.sqrt(u);
      } else {
        a = flashA * (1 - u) * (1 - u);
        this.fxSize[i] = this.fxS0[i] + (this.fxS1[i] - this.fxS0[i]) * u;
      }
      this.fxTint[t] = this.fxCol[o];
      this.fxTint[t + 1] = this.fxCol[o + 1];
      this.fxTint[t + 2] = this.fxCol[o + 2];
      this.fxTint[t + 3] = a;
    }
    this.fxLive = n;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.fxGeo.dispose();
    this.fxMat.dispose();
  }
}
