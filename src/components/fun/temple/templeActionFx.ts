// 롱·숏 동작 효과 (TODO 101 F): 롱 = 머리 위로 솟는 빨간 ▲ + 불티 몇 개, 숏 = 위에서 바닥으로 꽂히는 파란 ▼ + 먼지 고리.
// 색은 사이트의 오름(빨강)·내림(파랑)과 같은 값 (밝은 화면 600, 어두운 화면 400).
// 가벼움 규칙: 화살표·불티·먼지를 처음에 정한 수만큼 InstancedMesh 3개로 만들어 돌려 쓴다 (누를 때마다 할당 없음,
// 꽉 차면 가장 오래된 것을 덮어씀). 쉴 때는 그리지 않고, 보일 때 그리기 3번. 개미마다 투명도는 셰이더에 값 하나로.
import * as THREE from 'three';

export type ActionKind = 'long' | 'short';

/** 한 번에 살아 있을 수 있는 동작 효과 수 (화살표 수). 불티는 그 SPARKS_PER 배 */
export const FX_POOL = 16;
export const SPARKS_PER = 6;

/** 색 (밝은 화면 / 어두운 화면): Tailwind red-600·red-400, blue-600·blue-400 (홈 화면 증감 색과 같음) */
export const FX_COLORS = {
  day: { long: 0xdc2626, short: 0x2563eb },
  night: { long: 0xf87171, short: 0x60a5fa },
} as const;

/** 화살표가 사는 시간 (초) */
export const ARROW_LIFE: Record<ActionKind, number> = { long: 0.9, short: 0.8 };
/** 숏 화살표가 바닥에 닿는 시각 (초): 이때 먼지 고리가 퍼짐 */
export const SHORT_LAND_S = 0.32;
const SPARK_LIFE = 0.6;
const SPARK_DELAY = 0.08;
const DUST_LIFE = 0.5;
/** 화살표 출발 높이 (m, 발바닥 기준): 롱은 머리 위, 숏은 높이서 떨어짐 */
const LONG_FROM_Y = 2.15;
const LONG_RISE_M = 2.2;
const SHORT_FROM_Y = 3.1;
const SPARK_GRAVITY = 6;

export interface ArrowState {
  /** 높이 (m, 발바닥 기준) */
  y: number;
  /** 크기 배율 */
  scale: number;
  /** 투명도 0~1 */
  alpha: number;
}

/** 화살표 한 개의 모습 (age = 생긴 뒤 초). 수명 밖이면 alpha 0. out 에 씀 (할당 없음) */
export function arrowState(kind: ActionKind, age: number, out: ArrowState): ArrowState {
  const life = ARROW_LIFE[kind];
  if (age < 0 || age >= life) {
    out.y = 0;
    out.scale = 0;
    out.alpha = 0;
    return out;
  }
  out.scale = Math.min(1, age / 0.08);
  if (kind === 'long') {
    const u = age / life;
    out.y = LONG_FROM_Y + LONG_RISE_M * (1 - (1 - u) * (1 - u));
    out.alpha = Math.min(1, (1 - u) / 0.4);
  } else if (age < SHORT_LAND_S) {
    const u = age / SHORT_LAND_S;
    out.y = SHORT_FROM_Y * (1 - u * u);
    out.alpha = 1;
  } else {
    // 바닥에 꽂혀 조금 파고들며 사라짐
    const u = (age - SHORT_LAND_S) / (life - SHORT_LAND_S);
    out.y = -0.3 * u;
    out.alpha = 1 - u;
  }
  return out;
}

/** 먼지 고리 (age = 숏 화살표가 생긴 뒤 초): 바닥에 닿을 때부터 퍼지며 옅어짐. 반지름 배율·투명도 */
export function dustState(age: number, out: ArrowState): ArrowState {
  const t = age - SHORT_LAND_S;
  if (t < 0 || t >= DUST_LIFE) {
    out.y = 0;
    out.scale = 0;
    out.alpha = 0;
    return out;
  }
  const u = t / DUST_LIFE;
  out.y = 0.03;
  out.scale = 0.5 + 1.6 * (1 - (1 - u) * (1 - u));
  out.alpha = 0.75 * (1 - u);
  return out;
}

/** 꼭짓점이 +y 를 보는 화살표 (머리 원뿔 + 기둥), 바닥 끝이 y=0 근처, 높이 약 0.55 */
export function arrowGeometry(): THREE.BufferGeometry {
  const head = new THREE.ConeGeometry(0.2, 0.26, 4);
  head.rotateY(Math.PI / 4);
  head.translate(0, 0.42, 0);
  const shaft = new THREE.BoxGeometry(0.1, 0.3, 0.1);
  shaft.translate(0, 0.15, 0);
  const g = mergeSimple([head, shaft]);
  head.dispose();
  shaft.dispose();
  return g;
}

/** 인덱스 없는 위치만 합치기 (법선·uv 필요 없음: 빛 없이 보이는 재질) */
function mergeSimple(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const p of parts) n += p.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const a = p.getAttribute('position');
    for (let i = 0; i < a.count; i++, o += 3) {
      pos[o] = a.getX(i);
      pos[o + 1] = a.getY(i);
      pos[o + 2] = a.getZ(i);
    }
  }
  parts.forEach((p, i) => {
    if (p !== geos[i]) p.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}

/** MeshBasic 셰이더에 인스턴스마다 투명도(fxAlpha)를 끼움. 넣을 자리가 없으면 에러 (three 버전이 바뀐 경우) */
export function patchFxShader(shader: { vertexShader: string; fragmentShader: string }) {
  const v = '#include <common>';
  const vb = '#include <begin_vertex>';
  const fo = '#include <opaque_fragment>';
  if (!shader.vertexShader.includes(v) || !shader.vertexShader.includes(vb) || !shader.fragmentShader.includes(v) || !shader.fragmentShader.includes(fo)) {
    throw new Error('동작 효과 셰이더를 붙일 자리가 없습니다.');
  }
  shader.vertexShader = shader.vertexShader
    .replace(v, `${v}\nattribute float fxAlpha;\nvarying float vFxAlpha;`)
    .replace(vb, `${vb}\nvFxAlpha = fxAlpha;`);
  shader.fragmentShader = shader.fragmentShader
    .replace(v, `${v}\nvarying float vFxAlpha;`)
    .replace(fo, `diffuseColor.a *= vFxAlpha;\n${fo}`);
}

/** 빛 없이 보이는 반투명 재질 + 인스턴스마다 투명도(fxAlpha) */
function fxMaterial(): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  mat.onBeforeCompile = (shader) => patchFxShader(shader);
  mat.customProgramCacheKey = () => 'temple-action-fx-101';
  return mat;
}

interface Layer {
  mesh: THREE.InstancedMesh;
  alpha: Float32Array;
  alphaAttr: THREE.InstancedBufferAttribute;
}

function layer(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): Layer {
  const alpha = new Float32Array(count);
  const alphaAttr = new THREE.InstancedBufferAttribute(alpha, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('fxAlpha', alphaAttr);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, zero);
    mesh.setColorAt(i, new THREE.Color(0xffffff));
  }
  return { mesh, alpha, alphaAttr };
}

/** 롱·숏 동작 효과 묶음. group 을 장면에 넣고 매 프레임 step(dt) */
export class TempleActionFx {
  readonly group = new THREE.Group();
  private arrows: Layer;
  private sparks: Layer;
  private dust: Layer;
  private layers: Layer[];
  private geos: THREE.BufferGeometry[];
  private mats: THREE.Material[];
  // 효과 자리 (FX_POOL 개): 종류(0 롱, 1 숏, −1 빈 자리), 나이, 자리
  private kind = new Int8Array(FX_POOL).fill(-1);
  private age = new Float32Array(FX_POOL);
  private pos = new Float32Array(FX_POOL * 3);
  /** 불티 속도 (FX_POOL × SPARKS_PER × 3) */
  private vel = new Float32Array(FX_POOL * SPARKS_PER * 3);
  private next = 0;
  private live = 0;
  private night = false;
  private st: ArrowState = { y: 0, scale: 0, alpha: 0 };
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private qFlip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  /** 시작한 효과 수 (시험용) */
  spawned = 0;

  constructor() {
    const arrowGeo = arrowGeometry();
    const sparkGeo = new THREE.OctahedronGeometry(0.07);
    const dustGeo = new THREE.RingGeometry(0.32, 0.5, 24);
    dustGeo.rotateX(-Math.PI / 2);
    const arrowMat = fxMaterial();
    const sparkMat = fxMaterial();
    const dustMat = fxMaterial();
    this.arrows = layer(arrowGeo, arrowMat, FX_POOL);
    this.sparks = layer(sparkGeo, sparkMat, FX_POOL * SPARKS_PER);
    this.dust = layer(dustGeo, dustMat, FX_POOL);
    this.layers = [this.arrows, this.sparks, this.dust];
    this.geos = [arrowGeo, sparkGeo, dustGeo];
    this.mats = [arrowMat, sparkMat, dustMat];
    this.group.add(this.arrows.mesh, this.sparks.mesh, this.dust.mesh);
  }

  /** 개미 발밑 (x, z, m) 에서 동작 효과 시작 */
  spawn(kind: ActionKind, x: number, z: number) {
    const i = this.next;
    this.next = (this.next + 1) % FX_POOL;
    if (this.kind[i] < 0) this.live += 1;
    this.kind[i] = kind === 'long' ? 0 : 1;
    this.age[i] = 0;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = 0;
    this.pos[i * 3 + 2] = z;
    const col = this.color(kind);
    this.arrows.mesh.setColorAt(i, col);
    this.dust.mesh.setColorAt(i, col);
    for (let k = 0; k < SPARKS_PER; k++) {
      const j = i * SPARKS_PER + k;
      // 롱 불티: 머리 위에서 위·바깥으로 튐 (고르게 돌린 방향 + 조금 흔들기)
      const ang = (k / SPARKS_PER) * Math.PI * 2 + Math.random() * 0.6;
      const out = 1.2 + Math.random() * 0.8;
      this.vel[j * 3] = Math.cos(ang) * out;
      this.vel[j * 3 + 1] = 2.6 + Math.random() * 1.2;
      this.vel[j * 3 + 2] = Math.sin(ang) * out;
      this.sparks.mesh.setColorAt(j, kind === 'long' ? this.c.setHex(this.night ? 0xfde68a : 0xf59e0b) : col);
    }
    for (const l of this.layers) {
      if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true;
      l.mesh.visible = true;
    }
    this.spawned += 1;
  }

  private color(kind: ActionKind): THREE.Color {
    return this.c.setHex(FX_COLORS[this.night ? 'night' : 'day'][kind]);
  }

  setNight(night: boolean) {
    this.night = night;
  }

  /** 살아 있는 효과 수 (시험용) */
  get active(): number {
    return this.live;
  }

  step(dt: number) {
    if (this.live === 0) return;
    const st = this.st;
    for (let i = 0; i < FX_POOL; i++) {
      const k = this.kind[i];
      if (k < 0) continue;
      const kind: ActionKind = k === 0 ? 'long' : 'short';
      const age = (this.age[i] += dt);
      const x = this.pos[i * 3];
      const z = this.pos[i * 3 + 2];
      // 화살표 (숏은 거꾸로 ▼)
      arrowState(kind, age, st);
      this.q.identity();
      if (kind === 'short') this.q.copy(this.qFlip);
      // 숏 ▼ 은 뒤집혀 끝이 아래: 끝이 y 에 오게 기하 높이만큼 올림
      this.m4.compose(this.v.set(x, st.y + (kind === 'short' ? 0.55 * st.scale : 0), z), this.q, this.s.setScalar(st.scale));
      this.arrows.mesh.setMatrixAt(i, this.m4);
      this.arrows.alpha[i] = st.alpha;
      // 먼지 고리 (숏만)
      if (kind === 'short') dustState(age, st);
      else st.scale = st.alpha = 0;
      this.m4.compose(this.v.set(x, st.y, z), this.q.identity(), this.s.set(st.scale, 1, st.scale));
      this.dust.mesh.setMatrixAt(i, this.m4);
      this.dust.alpha[i] = st.alpha;
      // 불티 (롱만): 포물선
      const ts = age - SPARK_DELAY;
      const sparkOn = kind === 'long' && ts > 0 && ts < SPARK_LIFE;
      const sa = sparkOn ? 1 - ts / SPARK_LIFE : 0;
      for (let n = 0; n < SPARKS_PER; n++) {
        const j = i * SPARKS_PER + n;
        if (sparkOn) {
          this.v.set(
            x + this.vel[j * 3] * ts,
            LONG_FROM_Y + 0.3 + this.vel[j * 3 + 1] * ts - 0.5 * SPARK_GRAVITY * ts * ts,
            z + this.vel[j * 3 + 2] * ts,
          );
          this.m4.compose(this.v, this.q.identity(), this.s.setScalar(0.6 + 0.6 * sa));
        } else {
          this.m4.makeScale(0, 0, 0);
        }
        this.sparks.mesh.setMatrixAt(j, this.m4);
        this.sparks.alpha[j] = sa;
      }
      if (age >= Math.max(ARROW_LIFE[kind], kind === 'short' ? SHORT_LAND_S + DUST_LIFE : SPARK_DELAY + SPARK_LIFE)) {
        this.kind[i] = -1;
        this.live -= 1;
        this.m4.makeScale(0, 0, 0);
        this.arrows.mesh.setMatrixAt(i, this.m4);
        this.dust.mesh.setMatrixAt(i, this.m4);
        this.arrows.alpha[i] = 0;
        this.dust.alpha[i] = 0;
      }
    }
    for (const l of this.layers) {
      l.mesh.instanceMatrix.needsUpdate = true;
      l.alphaAttr.needsUpdate = true;
      l.mesh.visible = this.live > 0;
    }
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    for (const l of this.layers) l.mesh.dispose();
  }
}
