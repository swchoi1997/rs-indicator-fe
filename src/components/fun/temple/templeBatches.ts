// 사람이 많을 때 그리기 줄이기 (TODO 101 E): 개미마다 따로 그리던 셔츠·이름표·말풍선을 그림 한 장(아틀라스) + InstancedMesh 하나씩으로.
// 100명이 한 화면에 있으면 셔츠 100 + 이름표 30 + 말풍선 수십 번이던 그리기가 3번이 된다.
// - 셔츠: 64×64 칸 128개 (1024×512). 칸은 사람마다 하나 (들어올 때 받고 나갈 때 돌려줌). 빛 받는 재질에 칸 좌표만 끼움
// - 이름표·말풍선: 늘 카메라를 보는 네모 (스프라이트처럼). 이름표 칸은 보이는 동안만 빌림 (NAME_MAX 30 ≤ 칸 32)
import * as THREE from 'three';

/** 칸 번호 → 그림 좌표 (u0, v0, 칸 폭, 칸 높이). 캔버스는 위가 0번 줄, 텍스처는 flipY 라 v 가 뒤집힘 */
export function cellUv(cell: number, cols: number, rows: number, out: Float32Array, o = 0): Float32Array {
  const c = cell % cols;
  const r = Math.floor(cell / cols);
  out[o] = c / cols;
  out[o + 1] = 1 - (r + 1) / rows;
  return out;
}

/** 빈 칸 목록 (할당 없음): 0..n-1 */
export class CellPool {
  private free: Int16Array;
  private top: number;
  constructor(n: number) {
    this.free = new Int16Array(n);
    for (let i = 0; i < n; i++) this.free[i] = n - 1 - i;
    this.top = n;
  }
  /** 빈 칸 하나 (작은 번호부터), 없으면 −1 */
  take(): number {
    return this.top > 0 ? this.free[--this.top] : -1;
  }
  give(cell: number) {
    if (cell >= 0 && this.top < this.free.length) this.free[this.top++] = cell;
  }
  get available() {
    return this.top;
  }
}

/** idx[0..n) 를 key 가 큰 것부터 (먼 것부터 그려야 반투명이 겹쳐도 앞이 위). 삽입 정렬, n ≤ 128 */
export function sortFarFirst(idx: Int16Array, n: number, key: Float32Array) {
  for (let i = 1; i < n; i++) {
    const v = idx[i];
    const k = key[v];
    let j = i - 1;
    while (j >= 0 && key[idx[j]] < k) {
      idx[j + 1] = idx[j];
      j--;
    }
    idx[j + 1] = v;
  }
}

const BILLBOARD_VERT = `
attribute vec2 cellUv;
uniform vec2 cellSize;
uniform vec2 quad;
varying vec2 vUv;
void main() {
  vec4 mv = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  mv.xy += position.xy * quad;
  gl_Position = projectionMatrix * mv;
  vUv = cellUv + uv * cellSize;
}`;
const BILLBOARD_FRAG = `
uniform sampler2D map;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.02) discard;
  gl_FragColor = t;
  #include <colorspace_fragment>
}`;

/** 카메라를 보는 네모 여러 개 (그림 한 장의 칸). begin → push … → end 를 프레임마다 */
export class BillboardBatch {
  readonly mesh: THREE.InstancedMesh;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly cellW: number;
  readonly cellH: number;
  readonly cols: number;
  readonly rows: number;
  private tex: THREE.CanvasTexture;
  private uv: Float32Array;
  private uvAttr: THREE.InstancedBufferAttribute;
  private cellUvs: Float32Array;
  private count = 0;
  private dirty = false;
  private pool: CellPool;
  /** 그림을 다시 올린 수 (시험용) */
  uploads = 0;

  constructor(opts: { cellW: number; cellH: number; cols: number; rows: number; w: number; h: number; capacity: number }) {
    const { cellW, cellH, cols, rows, w, h, capacity } = opts;
    this.cellW = cellW;
    this.cellH = cellH;
    this.cols = cols;
    this.rows = rows;
    this.canvas = document.createElement('canvas');
    this.canvas.width = cellW * cols;
    this.canvas.height = cellH * rows;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('이름표 그림판을 만들 수 없습니다.');
    this.ctx = ctx;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.cellUvs = new Float32Array(cols * rows * 2);
    for (let i = 0; i < cols * rows; i++) cellUv(i, cols, rows, this.cellUvs, i * 2);
    this.pool = new CellPool(cols * rows);
    const geo = new THREE.PlaneGeometry(1, 1);
    this.uv = new Float32Array(capacity * 2);
    this.uvAttr = new THREE.InstancedBufferAttribute(this.uv, 2);
    this.uvAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('cellUv', this.uvAttr);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, cellSize: { value: new THREE.Vector2(1 / cols, 1 / rows) }, quad: { value: new THREE.Vector2(w, h) } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: BILLBOARD_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; // 움직이는 인스턴스라 경계 구가 금방 낡음
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  /** 빈 칸 빌리기 (없으면 −1) · 돌려주기 */
  take(): number {
    return this.pool.take();
  }
  give(cell: number) {
    this.pool.give(cell);
  }
  get free() {
    return this.pool.available;
  }

  /** 칸 하나에 그림 그리기: draw(ctx, x, y) 는 (x, y) 에서 cellW × cellH 안에 그림 */
  drawCell(cell: number, draw: (ctx: CanvasRenderingContext2D, x: number, y: number) => void) {
    const x = (cell % this.cols) * this.cellW;
    const y = Math.floor(cell / this.cols) * this.cellH;
    this.ctx.clearRect(x, y, this.cellW, this.cellH);
    draw(this.ctx, x, y);
    this.dirty = true;
  }

  begin() {
    this.count = 0;
  }

  push(x: number, y: number, z: number, cell: number) {
    const i = this.count;
    if (i >= this.mesh.instanceMatrix.count) return;
    const m = this.mesh.instanceMatrix.array as Float32Array;
    const o = i * 16;
    m[o] = 1;
    m[o + 5] = 1;
    m[o + 10] = 1;
    m[o + 15] = 1;
    m[o + 12] = x;
    m[o + 13] = y;
    m[o + 14] = z;
    this.uv[i * 2] = this.cellUvs[cell * 2];
    this.uv[i * 2 + 1] = this.cellUvs[cell * 2 + 1];
    this.count = i + 1;
  }

  end() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.uvAttr.needsUpdate = true;
    }
    if (this.dirty) {
      this.dirty = false;
      this.tex.needsUpdate = true;
      this.uploads += 1;
    }
  }

  get shown() {
    return this.count;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
    this.mesh.dispose();
  }
}

/** 셔츠 아틀라스: 사람마다 64×64 칸 하나. 빛 받는 재질(Lambert)의 map 좌표를 칸으로 옮김 */
export const SHIRT_CELL = 64;
export const SHIRT_COLS = 16;
export const SHIRT_ROWS = 8;

/** Lambert 셰이더에 인스턴스마다 셔츠 칸(shirtUv)을 끼움. 넣을 자리가 없으면 에러 (three 버전이 바뀐 경우) */
export function patchShirtShader(shader: { vertexShader: string }) {
  const c = '#include <common>';
  const u = '#include <uv_vertex>';
  if (!shader.vertexShader.includes(c) || !shader.vertexShader.includes(u)) throw new Error('셔츠 셰이더를 붙일 자리가 없습니다.');
  shader.vertexShader = shader.vertexShader
    .replace(c, `${c}\nattribute vec2 shirtUv;`)
    .replace(u, `${u}\n#ifdef USE_MAP\nvMapUv = shirtUv + vMapUv * vec2(${(1 / SHIRT_COLS).toFixed(6)}, ${(1 / SHIRT_ROWS).toFixed(6)});\n#endif`);
}

export class ShirtAtlas {
  readonly mesh: THREE.InstancedMesh;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private uv: Float32Array;
  private uvAttr: THREE.InstancedBufferAttribute;
  private cellUvs: Float32Array;
  private pool: CellPool;
  private dirty = false;
  uploads = 0;

  constructor(geo: THREE.BufferGeometry, capacity: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SHIRT_CELL * SHIRT_COLS;
    this.canvas.height = SHIRT_CELL * SHIRT_ROWS;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('셔츠 그림판을 만들 수 없습니다.');
    this.ctx = ctx;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const cells = SHIRT_COLS * SHIRT_ROWS;
    this.pool = new CellPool(cells);
    this.cellUvs = new Float32Array(cells * 2);
    for (let i = 0; i < cells; i++) cellUv(i, SHIRT_COLS, SHIRT_ROWS, this.cellUvs, i * 2);
    this.uv = new Float32Array(capacity * 2);
    this.uvAttr = new THREE.InstancedBufferAttribute(this.uv, 2);
    this.uvAttr.setUsage(THREE.DynamicDrawUsage);
    const g = geo.clone();
    g.setAttribute('shirtUv', this.uvAttr);
    const mat = new THREE.MeshLambertMaterial({ map: this.tex });
    mat.onBeforeCompile = (shader) => patchShirtShader(shader);
    mat.customProgramCacheKey = () => 'temple-shirt-atlas-101';
    this.mesh = new THREE.InstancedMesh(g, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** 새 사람의 칸: 아직 그림이 없을 때의 민무늬로 칠해 둠. 칸이 없으면 −1 */
  take(plain: string): number {
    const cell = this.pool.take();
    if (cell < 0) return -1;
    const x = (cell % SHIRT_COLS) * SHIRT_CELL;
    const y = Math.floor(cell / SHIRT_COLS) * SHIRT_CELL;
    this.ctx.fillStyle = plain;
    this.ctx.fillRect(x, y, SHIRT_CELL, SHIRT_CELL);
    this.dirty = true;
    return cell;
  }

  draw(cell: number, img: CanvasImageSource) {
    if (cell < 0) return;
    const x = (cell % SHIRT_COLS) * SHIRT_CELL;
    const y = Math.floor(cell / SHIRT_COLS) * SHIRT_CELL;
    this.ctx.clearRect(x, y, SHIRT_CELL, SHIRT_CELL);
    this.ctx.drawImage(img, x, y, SHIRT_CELL, SHIRT_CELL);
    this.dirty = true;
  }

  give(cell: number) {
    this.pool.give(cell);
  }

  /** 인스턴스 slot 의 자리·칸 */
  set(slot: number, m: THREE.Matrix4, cell: number) {
    this.mesh.setMatrixAt(slot, m);
    const c = cell < 0 ? 0 : cell;
    this.uv[slot * 2] = this.cellUvs[c * 2];
    this.uv[slot * 2 + 1] = this.cellUvs[c * 2 + 1];
  }

  /** 프레임 끝: 그린 수 반영, 바뀐 그림은 한 번만 올림 */
  end(count: number) {
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.uvAttr.needsUpdate = true;
    if (this.dirty) {
      this.dirty = false;
      this.tex.needsUpdate = true;
      this.uploads += 1;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
    this.mesh.dispose();
  }
}
