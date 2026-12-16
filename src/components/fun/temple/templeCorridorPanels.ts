// 지표 회랑 판 (TODO 101 C2): 판 16칸을 그림 한 장(아틀라스 2048×1280, 칸 512×320)·덩어리 하나(그리기 1번)로, 분류 표지는 또 한 장·한 덩어리.
// 판 그림은 내용(값·테마)이 바뀔 때만 칸마다 따로 캔버스에 그리고, 카메라에서 30 m 안의 바뀐 칸만 아틀라스에 옮겨 다시 올린다
// (먼 칸은 마지막 그림을 그대로. 처음 값이 오기 전 '불러오는 중' 칸만은 거리와 상관없이 바로).
// 프레임마다 하는 일(step)은 거리 보기뿐이라 할당이 없다. 누르기는 광선이 맞은 삼각형 번호 → 칸 → 판.
import * as THREE from 'three';
import { PANEL_SLOTS } from './templeWorld.ts';
import { PANEL_SECTIONS, planSlots, signSpot, sparkBars, sparkLine, type PanelSpec, type PanelState } from './templeIndicators.ts';

export const PANEL_TEX_W = 512;
export const PANEL_TEX_H = 320;
const COLS = 4;
const ROWS = Math.ceil(PANEL_SLOTS.length / COLS);
/** 이보다 먼 칸은 바뀌어도 다시 올리지 않음 (m) */
export const PANEL_NEAR_M = 30;
/** 판을 누를 수 있는 거리 (m) */
export const PANEL_PICK_M = 30;
const SIGN_W = 512;
const SIGN_H = 128;
const SIGN_COLS = 2;
const SIGN_ROWS = Math.ceil(PANEL_SECTIONS.length / SIGN_COLS);

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif';

/** 판 색 (등락은 첫 화면과 같은 빨강·파랑: Tailwind red/blue 600 낮, 400 밤) */
interface PanelInk {
  bg: string;
  edge: string;
  ink: string;
  muted: string;
  up: string;
  down: string;
  flat: string;
  tagBg: string;
  tagInk: string;
}
const INK: Record<'day' | 'night', PanelInk> = {
  day: { bg: '#f4efe4', edge: '#e3dccd', ink: '#1f1d1a', muted: '#6b6760', up: '#dc2626', down: '#2563eb', flat: '#8a857c', tagBg: '#3a2418', tagInk: '#fff4dc' },
  night: { bg: '#141922', edge: '#2a3240', ink: '#f1efe9', muted: '#9aa3ae', up: '#f87171', down: '#60a5fa', flat: '#8b94a0', tagBg: '#d8aa3c', tagInk: '#20160e' },
};

export interface CorridorPanelInput {
  spec: PanelSpec;
  state: PanelState;
}

interface SlotCell {
  key: string | null;
  /** 칸 그림 (판이 있을 때만 만듦) */
  canvas: HTMLCanvasElement | null;
  /** 마지막으로 그린 것 (같으면 다시 안 그림) */
  drawnState: PanelState | null;
  drawnTitle: string;
  drawnNight: boolean | null;
  /** 칸 그림이 아틀라스보다 새것 */
  dirty: boolean;
  /** 아틀라스에 값(또는 오류·없음)이 한 번이라도 들어감: 아니면 거리와 상관없이 바로 올림 */
  settled: boolean;
  /** 판 가운데 (세계 m) */
  x: number;
  y: number;
  z: number;
}

function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  return [c, ctx];
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const toneOf = (ink: PanelInk, v: number) => (v > 0 ? ink.up : v < 0 ? ink.down : ink.flat);

/** 그래프 좌표 (돌려 씀) */
const pts: number[] = [];

/** 판 한 칸 그리기 (512×320): 분류·제목·날짜 / 설명 / 큰 값 / 등락 / 작은 그래프 / 아래 줄. 불러오는 중·오류·없음은 제목 + 한 줄 */
export function drawPanel(ctx: CanvasRenderingContext2D, spec: PanelSpec | null, state: PanelState | null, night: boolean) {
  const ink = INK[night ? 'night' : 'day'];
  const W = PANEL_TEX_W;
  const H = PANEL_TEX_H;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = ink.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = ink.edge;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);
  if (!spec || !state) return;
  ctx.textBaseline = 'alphabetic';
  // 분류 꼬리표 + 제목
  ctx.font = `700 20px ${FONT}`;
  const tagW = ctx.measureText(spec.section).width + 20;
  ctx.fillStyle = ink.tagBg;
  roundRect(ctx, 22, 22, tagW, 32, 8);
  ctx.fill();
  ctx.fillStyle = ink.tagInk;
  ctx.textAlign = 'left';
  ctx.fillText(spec.section, 32, 45);
  ctx.fillStyle = ink.ink;
  const view = state.status === 'ok' ? state.view : null;
  ctx.font = `700 32px ${FONT}`;
  ctx.fillText(spec.title, 22 + tagW + 12, 50, W - (22 + tagW + 12) - (view ? 150 : 22));
  if (view) {
    ctx.fillStyle = ink.muted;
    ctx.font = `500 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(view.date, W - 22, 48);
    ctx.textAlign = 'left';
  }
  if (!view) {
    ctx.fillStyle = state.status === 'error' ? toneOf(ink, 1) : ink.muted;
    ctx.font = `600 30px ${FONT}`;
    ctx.textAlign = 'center';
    const msg = state.status === 'loading' ? '불러오는 중…' : state.status === 'error' ? '불러오지 못했습니다.' : '데이터가 없습니다.';
    ctx.fillText(msg, W / 2, H / 2 + 24);
    if (state.status === 'error') {
      ctx.fillStyle = ink.muted;
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText('잠시 뒤 다시 받아 옵니다', W / 2, H / 2 + 62);
    }
    ctx.textAlign = 'left';
    return;
  }
  // 설명 + 큰 값
  if (view.label) {
    ctx.fillStyle = ink.muted;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(view.label, 24, 92, W - 48);
  }
  ctx.fillStyle = ink.ink;
  ctx.font = `800 58px ${FONT}`;
  ctx.fillText(view.value, 22, 150, W - 44);
  // 등락
  ctx.fillStyle = toneOf(ink, view.change);
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(view.changeText, 24, 188, W - 48);
  // 작은 그래프 (선: 처음보다 오르면 빨강, 내리면 파랑 / 막대: 막대마다)
  const gx = 24;
  const gy = 206;
  const gw = W - 48;
  const gh = view.sub ? 62 : 86;
  const values = view.series;
  if (values.length > 1) {
    if (view.spark === 'bars') {
      const vals = values.map((p) => p.value);
      const zeroY = sparkBars(vals, gx, gy, gw, gh, pts);
      ctx.fillStyle = ink.edge;
      ctx.fillRect(gx, zeroY - 1, gw, 2);
      for (let i = 0; i < pts.length; i += 5) {
        ctx.fillStyle = pts[i + 4] >= 0 ? ink.up : ink.down;
        ctx.fillRect(pts[i], pts[i + 1], pts[i + 2], Math.max(1, pts[i + 3]));
      }
    } else {
      const vals = values.map((p) => p.value);
      sparkLine(vals, gx, gy + 3, gw, gh - 6, pts);
      const trend = vals[vals.length - 1] - vals[0];
      ctx.strokeStyle = toneOf(ink, trend);
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        if (i === 0) ctx.moveTo(pts[i], pts[i + 1]);
        else ctx.lineTo(pts[i], pts[i + 1]);
      }
      ctx.stroke();
      // 끝 점
      ctx.fillStyle = toneOf(ink, trend);
      ctx.beginPath();
      ctx.arc(pts[pts.length - 2], pts[pts.length - 1], 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (view.sub) {
    ctx.fillStyle = ink.muted;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(view.sub, 24, H - 22, W - 48);
  }
}

/** 분류 표지 그림 (회랑 표지와 같은 짙은 나무 판 + 금빛 테 + 흰 글) */
function sectionSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas2d(SIGN_W * SIGN_COLS, SIGN_H * SIGN_ROWS);
  PANEL_SECTIONS.forEach((text, i) => {
    const x = (i % SIGN_COLS) * SIGN_W;
    const y = Math.floor(i / SIGN_COLS) * SIGN_H;
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(x, y, SIGN_W, SIGN_H);
    ctx.strokeStyle = '#d8aa3c';
    ctx.lineWidth = 8;
    ctx.strokeRect(x + 8, y + 8, SIGN_W - 16, SIGN_H - 16);
    ctx.fillStyle = '#fff4dc';
    ctx.font = `700 70px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + SIGN_W / 2, y + SIGN_H / 2 + 3, SIGN_W - 48);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 벽 판 하나의 사각형 (보는 쪽 = nx): 위치·uv 를 배열에 */
function pushQuad(pos: number[], uv: number[], x: number, y: number, z: number, nx: 1 | -1, w: number, h: number, u0: number, v0: number, u1: number, v1: number) {
  // 보는 사람의 오른쪽 = z 방향 (−nx)
  const rz = -nx;
  const hw = w / 2;
  const hh = h / 2;
  const P = (a: number, b: number): [number, number, number] => [x, y + b, z + rz * a];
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

export class CorridorPanels {
  readonly group = new THREE.Group();
  private atlas: HTMLCanvasElement;
  private actx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  private mesh: THREE.Mesh;
  private signTex: THREE.CanvasTexture;
  private signMat: THREE.MeshBasicMaterial;
  private signMesh: THREE.Mesh;
  private cells: SlotCell[];
  private night = true;
  private planKey = '';
  private checkT = 0;
  private hits: THREE.Intersection[] = [];
  /** 시험용 세기 */
  uploads = 0;
  draws = 0;

  constructor(anisotropy: number) {
    [this.atlas, this.actx] = canvas2d(PANEL_TEX_W * COLS, PANEL_TEX_H * ROWS);
    this.cells = PANEL_SLOTS.map((s) => ({ key: null, canvas: null, drawnState: null, drawnTitle: '', drawnNight: null, dirty: false, settled: false, x: s.x, y: s.y, z: s.z }));
    // 빈 칸 그림 (판이 없는 자리도 같은 바탕)
    for (let i = 0; i < this.cells.length; i++) this.paintEmpty(i);
    this.tex = new THREE.CanvasTexture(this.atlas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = anisotropy;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, side: THREE.FrontSide });
    const pos: number[] = [];
    const uv: number[] = [];
    PANEL_SLOTS.forEach((s, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      pushQuad(pos, uv, s.x + s.nx * 0.004, s.y, s.z, s.nx, s.w, s.h, col / COLS, 1 - (row + 1) / ROWS, (col + 1) / COLS, 1 - row / ROWS);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.matrixAutoUpdate = false;
    this.signTex = sectionSignTexture();
    this.signTex.anisotropy = anisotropy;
    this.signMat = new THREE.MeshBasicMaterial({ map: this.signTex, toneMapped: false, side: THREE.FrontSide });
    this.signMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.signMat);
    this.signMesh.matrixAutoUpdate = false;
    this.signMesh.visible = false;
    this.group.add(this.mesh, this.signMesh);
  }

  private paintEmpty(i: number) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const ink = INK[this.night ? 'night' : 'day'];
    const x = col * PANEL_TEX_W;
    const y = row * PANEL_TEX_H;
    this.actx.fillStyle = ink.bg;
    this.actx.fillRect(x, y, PANEL_TEX_W, PANEL_TEX_H);
    this.actx.strokeStyle = ink.edge;
    this.actx.lineWidth = 4;
    this.actx.strokeRect(x + 2, y + 2, PANEL_TEX_W - 4, PANEL_TEX_H - 4);
  }

  /** 판 목록·상태·테마 (바뀐 것만 다시 그림). 목록 순서 = 회랑 순서 */
  set(list: readonly CorridorPanelInput[], night: boolean) {
    const themeChanged = night !== this.night;
    this.night = night;
    const { slots, signs } = planSlots(list.map((p) => p.spec));
    // 분류 표지 (배치가 바뀔 때만 다시 만듦)
    const planKey = signs.map((s) => `${s.section}:${s.first}-${s.last}`).join('|');
    if (planKey !== this.planKey) {
      this.planKey = planKey;
      this.buildSigns(signs);
    }
    const bySlot: (CorridorPanelInput | null)[] = this.cells.map(() => null);
    slots.forEach((slot, i) => {
      if (slot >= 0) bySlot[slot] = list[i];
    });
    let emptied = false;
    bySlot.forEach((p, i) => {
      const cell = this.cells[i];
      if (!p) {
        if (cell.key !== null || themeChanged) {
          cell.key = null;
          cell.canvas = null;
          cell.drawnState = null;
          cell.drawnNight = null;
          cell.dirty = false;
          cell.settled = false;
          this.paintEmpty(i);
          emptied = true;
        }
        return;
      }
      if (cell.key !== p.spec.key) {
        cell.key = p.spec.key;
        cell.settled = false;
        cell.drawnState = null;
      }
      if (cell.drawnState === p.state && cell.drawnNight === night && cell.drawnTitle === p.spec.title) return;
      if (!cell.canvas) cell.canvas = canvas2d(PANEL_TEX_W, PANEL_TEX_H)[0];
      const ctx = cell.canvas.getContext('2d');
      if (!ctx) return;
      drawPanel(ctx, p.spec, p.state, night);
      this.draws += 1;
      cell.drawnState = p.state;
      cell.drawnNight = night;
      cell.drawnTitle = p.spec.title;
      cell.dirty = true;
    });
    // 빈 칸 바탕만 바뀜 (판이 없는 자리): 한 번 올림
    if (emptied) {
      this.tex.needsUpdate = true;
      this.uploads += 1;
    }
    this.checkT = Infinity; // 다음 step 에서 바로 봄
  }

  private buildSigns(signs: ReturnType<typeof planSlots>['signs']) {
    const pos: number[] = [];
    const uv: number[] = [];
    for (const s of signs) {
      const spot = signSpot(s);
      const idx = PANEL_SECTIONS.indexOf(s.section);
      const col = idx % SIGN_COLS;
      const row = Math.floor(idx / SIGN_COLS);
      pushQuad(pos, uv, spot.x + spot.nx * 0.02, spot.y, spot.z, spot.nx, 1.4, 0.35, col / SIGN_COLS, 1 - (row + 1) / SIGN_ROWS, (col + 1) / SIGN_COLS, 1 - row / SIGN_ROWS);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    this.signMesh.geometry.dispose();
    this.signMesh.geometry = geo;
    this.signMesh.visible = pos.length > 0;
  }

  /** 프레임마다 (할당 없음): 0.25초마다 바뀐 칸 중 가까운 것(또는 아직 값이 없던 칸)을 아틀라스에 옮기고 한 번에 올림 */
  step(dt: number, cam: THREE.Vector3): boolean {
    this.checkT += dt;
    if (this.checkT < 0.25) return false;
    this.checkT = 0;
    let moved = false;
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (!c.dirty || !c.canvas) continue;
      const far = Math.hypot(cam.x - c.x, cam.y - c.y, cam.z - c.z) > PANEL_NEAR_M;
      if (far && c.settled) continue;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      this.actx.drawImage(c.canvas, col * PANEL_TEX_W, row * PANEL_TEX_H);
      c.dirty = false;
      if (c.drawnState && c.drawnState.status !== 'loading') c.settled = true;
      moved = true;
    }
    if (moved) {
      this.tex.needsUpdate = true;
      this.uploads += 1;
    }
    return moved;
  }

  /** 광선이 맞은 판 (가까운 것, PANEL_PICK_M 안). 앞면만 맞음 (회랑 밖에서 벽 너머로는 안 잡힘) */
  pick(ray: THREE.Raycaster): { key: string; distance: number } | null {
    this.hits.length = 0;
    this.mesh.raycast(ray, this.hits);
    let best: { key: string; distance: number } | null = null;
    for (const h of this.hits) {
      if (h.distance > PANEL_PICK_M || h.faceIndex === undefined || h.faceIndex === null) continue;
      const key = this.cells[Math.floor(h.faceIndex / 2)]?.key;
      if (key && (!best || h.distance < best.distance)) best = { key, distance: h.distance };
    }
    return best;
  }

  /** 시험용 */
  stats() {
    let shown = 0;
    let pending = 0;
    for (const c of this.cells) {
      if (c.key) shown += 1;
      if (c.dirty) pending += 1;
    }
    return { panels: shown, pending, uploads: this.uploads, draws: this.draws, signs: this.planKey ? this.planKey.split('|').length : 0, slots: this.cells.map((c) => c.key) };
  }

  /** 시험용: 칸의 화면 위치를 구하려고 */
  slotOf(key: string): number {
    return this.cells.findIndex((c) => c.key === key);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.signMesh.geometry.dispose();
    this.tex.dispose();
    this.mat.dispose();
    this.signTex.dispose();
    this.signMat.dispose();
  }
}
