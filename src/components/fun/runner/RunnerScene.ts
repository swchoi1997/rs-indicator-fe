// 차트 러너 3D 장면 (TODO 064): 진짜 캔들 지형 + 개미 + 3인칭 카메라 + 물리 루프. React 밖에서 돌고 콜백으로 알린다.
// PC: 화면 클릭 → 마우스 잠금(방향), WASD 이동, 스페이스 꾹 = 모아 뛰기. Esc → 잠금 풀림 = 일시정지.
// 휴대폰: View 의 조이스틱·드래그·점프 버튼이 setStick/look/jumpDown/jumpUp 을 부른다.
import * as THREE from 'three';
import type { ThemeMode } from '../../../types';
import { BODY_D, BODY_W, WICK_W, type Candle3D, type CandleMap3D, type RunRecord } from './runnerModel';
import { PHYS, buildWorld, createPlayer, stepPlayer, surfaceBelow, tryJump, type Player, type World } from './physics';
import { createAnt, type Ant } from './antModel';

const FIXED_DT = 1 / 120;
const CAM_DIST = 3.8;
const CAM_SIDE = 1.1; // 살짝 오른쪽 어깨 너머: 발밑과 앞쪽 차트 오르내림이 함께 보이게
const CAM_AHEAD = 0.6; // 개미보다 조금 앞을 봄
const LOOK_SENS = 0.0025; // 마우스 픽셀당 라디안
const TOUCH_LOOK_SENS = 0.006;
const PITCH_MIN = -0.15;
const PITCH_MAX = 1.25;
const HUD_EVERY = 0.1; // 초

export type RunnerStatus = 'ready' | 'playing' | 'paused' | 'finished';

export interface HudState {
  status: RunnerStatus;
  candle: Candle3D | null; // 지금(마지막으로) 밟은 캔들
  furthest: number; // 도달한 가장 먼 캔들 번호 + 1
  total: number;
  timeMs: number;
  falls: number;
  charge: number; // 0~1
  onFloor: boolean;
  dragLook: boolean; // 마우스 잠금이 안 돼서 드래그로 방향을 돌리는 중
}

export interface SceneCallbacks {
  onHud: (h: HudState) => void;
  onFinish: (r: RunRecord) => void;
}

interface Palette {
  bg: number;
  up: number;
  down: number;
  floor: number;
  grid: number;
  ant: number;
  antLeg: number;
  flag: number;
}

const PALETTES: Record<ThemeMode, Palette> = {
  // 상승 빨강·하락 파랑: 다른 화면(red/blue-400, 600)과 같은 계열
  dark: { bg: 0x191919, up: 0xf87171, down: 0x60a5fa, floor: 0x232323, grid: 0x3a3a3a, ant: 0xa5532f, antLeg: 0x6e3220, flag: 0x1ea64a },
  light: { bg: 0xf6f5f4, up: 0xdc2626, down: 0x2563eb, floor: 0xeceae6, grid: 0xd6d3cd, ant: 0x2b1a12, antLeg: 0x1d120c, flag: 0x1ea64a },
};

export class RunnerScene {
  private container: HTMLElement;
  private map: CandleMap3D;
  private cb: SceneCallbacks;
  private touch: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
  private bodies: THREE.InstancedMesh;
  private wicks: THREE.InstancedMesh;
  private wickOwner: number[] = []; // 꼬리 인스턴스 → 캔들 번호
  private floorMat: THREE.MeshStandardMaterial;
  private gridMat: THREE.LineBasicMaterial;
  private flagMat: THREE.MeshStandardMaterial;
  private shadow: THREE.Mesh;
  private ant: Ant;
  private owned: { dispose: () => void }[] = [];
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private lastT = 0;
  private acc = 0;

  private world: World;
  private player: Player;
  private status: RunnerStatus = 'ready';
  private yaw = 0; // 0 = +x (차트 진행 방향)
  private pitch = 0.48;
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private jumpHeld = false;
  private chargeTime = 0;
  private facing = 0;
  private timeMs = 0;
  private falls = 0;
  private furthest = 1;
  private lastSupport: 'candle' | 'floor' = 'candle';
  private hudT = 0;
  private dragLook = false;

  constructor(container: HTMLElement, map: CandleMap3D, theme: ThemeMode, touch: boolean, cb: SceneCallbacks) {
    this.container = container;
    this.map = map;
    this.cb = cb;
    this.touch = touch;
    this.world = buildWorld(map.candles);
    const first = map.candles[0];
    this.player = createPlayer(first.x - BODY_W * 0.25, first.bodyTop, 0);
    this.player.ground = this.world.byCandle[0][0];

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.position.set(-6, 14, 9);
    this.scene.add(sun);

    // 캔들: 몸통·꼬리 각각 InstancedMesh
    const box = new THREE.BoxGeometry(1, 1, 1);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 });
    const wickMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    this.owned.push(box, bodyMat, wickMat);
    const n = map.candles.length;
    this.bodies = new THREE.InstancedMesh(box, bodyMat, n);
    const wickBoxes = this.world.byCandle.flatMap((list) => list.filter((b) => b.kind === 'wick'));
    this.wicks = new THREE.InstancedMesh(box, wickMat, Math.max(1, wickBoxes.length));
    this.wicks.count = wickBoxes.length;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    map.candles.forEach((c, i) => {
      m.compose(new THREE.Vector3(c.x, (c.bodyTop + c.bodyBottom) / 2, 0), q, new THREE.Vector3(BODY_W, c.bodyTop - c.bodyBottom, BODY_D));
      this.bodies.setMatrixAt(i, m);
    });
    wickBoxes.forEach((b, i) => {
      m.compose(new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0), q, new THREE.Vector3(WICK_W, b.maxY - b.minY, WICK_W));
      this.wicks.setMatrixAt(i, m);
      this.wickOwner.push(b.index);
    });
    this.scene.add(this.bodies, this.wicks);

    // 바닥 + 격자 (10캔들마다 세로줄)
    const fb = this.world.bounds;
    const floorGeo = new THREE.PlaneGeometry(fb.maxX - fb.minX, fb.maxZ - fb.minZ);
    this.floorMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    const floor = new THREE.Mesh(floorGeo, this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((fb.minX + fb.maxX) / 2, 0, 0);
    this.scene.add(floor);
    const lines: number[] = [];
    for (let i = 0; i <= n; i += 10) {
      const x = i * (map.length / n);
      lines.push(x, 0.005, fb.minZ, x, 0.005, fb.maxZ);
    }
    for (let z = fb.minZ; z <= fb.maxZ; z += 3) lines.push(fb.minX, 0.005, z, fb.maxX, 0.005, z);
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.gridMat = new THREE.LineBasicMaterial();
    this.scene.add(new THREE.LineSegments(gridGeo, this.gridMat));
    this.owned.push(floorGeo, this.floorMat, gridGeo, this.gridMat);

    // 결승 깃발: 마지막 캔들 몸통 뒤쪽 모서리
    const last = map.candles[n - 1];
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8);
    const clothGeo = new THREE.PlaneGeometry(0.7, 0.42);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
    this.flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0.35 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(last.x + BODY_W / 2 - 0.1, last.bodyTop + 0.8, -BODY_D / 2 + 0.1);
    const cloth = new THREE.Mesh(clothGeo, this.flagMat);
    cloth.position.set(pole.position.x + 0.36, last.bodyTop + 1.38, pole.position.z);
    this.scene.add(pole, cloth);
    this.owned.push(poleGeo, clothGeo, poleMat, this.flagMat);

    // 발 밑 그림자 (점프할 때 어디 떨어질지 보이게)
    const shadowGeo = new THREE.CircleGeometry(0.26, 24);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
    this.shadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    this.owned.push(shadowGeo, shadowMat);

    this.ant = createAnt();
    this.scene.add(this.ant.root);

    this.setTheme(theme);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    canvas.addEventListener('click', this.onCanvasClick);
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', this.onLockError);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    this.emitHud();
  }

  setTheme(theme: ThemeMode) {
    const p = PALETTES[theme];
    this.scene.background = new THREE.Color(p.bg);
    this.scene.fog = new THREE.Fog(p.bg, 40, 110);
    const c = new THREE.Color();
    this.map.candles.forEach((cd, i) => this.bodies.setColorAt(i, c.setHex(cd.up ? p.up : p.down)));
    this.wickOwner.forEach((idx, i) => this.wicks.setColorAt(i, c.setHex(this.map.candles[idx].up ? p.up : p.down)));
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    if (this.wicks.instanceColor) this.wicks.instanceColor.needsUpdate = true;
    this.floorMat.color.setHex(p.floor);
    this.gridMat.color.setHex(p.grid);
    this.flagMat.color.setHex(p.flag);
    this.flagMat.emissive.setHex(p.flag);
    this.ant.setColor(p.ant, p.antLeg);
  }

  // ── 입력 ──
  key(code: string, down: boolean) {
    if (code === 'Space') {
      if (down) this.jumpDown();
      else this.jumpUp();
      return;
    }
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  setStick(x: number, y: number) {
    this.stick = { x, y };
  }

  look(dx: number, dy: number, sens = TOUCH_LOOK_SENS) {
    this.yaw += dx * sens;
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch + dy * sens));
  }

  jumpDown() {
    if (this.status !== 'playing' || this.jumpHeld) return;
    this.jumpHeld = true;
    this.chargeTime = 0;
  }

  jumpUp() {
    if (!this.jumpHeld) return;
    this.jumpHeld = false;
    if (this.status === 'playing') tryJump(this.player, this.chargeTime / PHYS.CHARGE_TIME);
    this.chargeTime = 0;
  }

  /** 휴대폰: 시작·계속 */
  start() {
    if (this.status === 'ready' || this.status === 'paused') this.setStatus('playing');
  }

  private setStatus(s: RunnerStatus) {
    this.status = s;
    if (s !== 'playing') {
      this.keys.clear();
      this.jumpHeld = false;
      this.chargeTime = 0;
    }
    this.emitHud();
  }

  private onCanvasClick = () => {
    if (this.touch || this.status === 'finished') return;
    if (this.dragLook) {
      if (this.status !== 'playing') this.setStatus('playing');
      return;
    }
    try {
      const r: Promise<void> | undefined = this.renderer.domElement.requestPointerLock();
      r?.catch(() => this.onLockError());
    } catch {
      this.onLockError();
    }
  };

  private onLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked && this.status !== 'finished') this.setStatus('playing');
    else if (!locked && this.status === 'playing') this.setStatus('paused');
  };

  // 마우스 잠금이 막힌 환경: 누른 채 끌어서 방향을 돌리고, 클릭하면 바로 시작
  private onLockError = () => {
    if (!this.dragLook) console.error('마우스 잠금을 쓸 수 없어 드래그로 방향을 돌립니다.');
    this.dragLook = true;
    if (this.status !== 'finished') this.setStatus('playing');
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.touch || this.status !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement || (this.dragLook && (e.buttons & 1) === 1)) {
      this.look(e.movementX, e.movementY, LOOK_SENS);
    }
  };

  private onVisibility = () => {
    if (document.hidden && this.status === 'playing') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.setStatus('paused');
    }
  };

  // ── 루프 ──
  private loop = (t: number) => {
    const dt = Math.min(0.05, (t - this.lastT) / 1000);
    this.lastT = t;
    if (this.status === 'playing') {
      this.timeMs += dt * 1000;
      if (this.jumpHeld) this.chargeTime = Math.min(PHYS.CHARGE_TIME, this.chargeTime + dt);
      this.acc += dt;
      while (this.acc >= FIXED_DT && this.status === 'playing') {
        this.fixedStep();
        this.acc -= FIXED_DT;
      }
    } else {
      this.acc = 0;
    }
    this.updateVisuals(dt);
    this.renderer.render(this.scene, this.camera);
    this.hudT += dt;
    if (this.hudT >= HUD_EVERY) {
      this.hudT = 0;
      this.emitHud();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private moveInput() {
    let fwd = this.stick.y;
    let right = this.stick.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
    const fx = Math.cos(this.yaw);
    const fz = Math.sin(this.yaw);
    // 오른쪽 = 앞 × 위 = (−sin, 0, cos)
    return { x: fx * fwd - fz * right, z: fz * fwd + fx * right };
  }

  private fixedStep() {
    const mv = this.moveInput();
    const landed = stepPlayer(this.player, { ...mv, speedFactor: this.jumpHeld ? PHYS.CHARGE_WALK : 1 }, FIXED_DT, this.world);
    if (landed) {
      if (landed.kind === 'floor') {
        if (this.lastSupport === 'candle') this.falls += 1;
        this.lastSupport = 'floor';
      } else {
        this.lastSupport = 'candle';
      }
    }
    const g = this.player.ground;
    if (this.player.grounded && g && g.kind !== 'floor') {
      this.furthest = Math.max(this.furthest, g.index + 1);
      if (g.kind === 'body' && g.index === this.map.candles.length - 1) {
        this.status = 'finished';
        if (document.pointerLockElement) document.exitPointerLock();
        this.emitHud();
        this.cb.onFinish({ timeMs: Math.round(this.timeMs), falls: this.falls });
      }
    }
  }

  private updateVisuals(dt: number) {
    const p = this.player;
    const mv = this.status === 'playing' ? this.moveInput() : { x: 0, z: 0 };
    if (Math.hypot(mv.x, mv.z) > 0.1) {
      const d0 = Math.atan2(mv.z, mv.x) - this.facing;
      this.facing += Math.atan2(Math.sin(d0), Math.cos(d0)) * Math.min(1, dt * 12);
    }
    this.ant.root.position.set(p.x, p.y, p.z);
    this.ant.root.rotation.y = -this.facing;
    this.ant.animate(dt, {
      speed: p.grounded ? Math.min(1, Math.hypot(p.vx, p.vz) / PHYS.WALK) : 0,
      charging: this.jumpHeld ? this.chargeTime / PHYS.CHARGE_TIME : 0,
      airborne: !p.grounded,
      vy: p.vy,
    });

    const sy = surfaceBelow(this.world, p.x, p.z, p.y);
    this.shadow.position.set(p.x, sy + 0.012, p.z);
    const s = Math.max(0.35, 1 - (p.y - sy) * 0.15);
    this.shadow.scale.set(s, s, s);

    const f = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const right = new THREE.Vector3(-f.z, 0, f.x);
    const target = new THREE.Vector3(p.x, p.y + 0.3, p.z).addScaledVector(f, CAM_AHEAD);
    const want = new THREE.Vector3(p.x, p.y + 0.3, p.z).addScaledVector(f, -CAM_DIST * Math.cos(this.pitch)).addScaledVector(right, CAM_SIDE);
    want.y = Math.max(want.y + CAM_DIST * Math.sin(this.pitch), 0.25); // 바닥 밑으로 내려가지 않게
    this.camera.position.lerp(want, Math.min(1, dt * 10));
    this.camera.lookAt(target);
  }

  private emitHud() {
    const g = this.player.ground;
    const idx = g && g.kind !== 'floor' ? g.index : null;
    this.cb.onHud({
      status: this.status,
      candle: idx === null ? null : this.map.candles[idx],
      furthest: this.furthest,
      total: this.map.candles.length,
      timeMs: Math.round(this.timeMs),
      falls: this.falls,
      charge: this.jumpHeld ? this.chargeTime / PHYS.CHARGE_TIME : 0,
      onFloor: g?.kind === 'floor',
      dragLook: this.dragLook,
    });
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 72 : 60; // 세로 화면은 시야를 넓힘
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('click', this.onCanvasClick);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('pointerlockerror', this.onLockError);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    this.resizeObserver.disconnect();
    this.bodies.dispose();
    this.wicks.dispose();
    this.ant.dispose();
    this.owned.forEach((o) => o.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }
}
