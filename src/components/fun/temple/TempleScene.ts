// 주식 기도원 3D 장면 (TODO 066): 사원 + 제단(기도 게이지) + 개미 아바타 + 3인칭 카메라. React 밖에서 돌고 콜백으로 알린다.
// 점프(TODO 070)는 몸을 위로만 띄우는 보이기 동작 (이동·충돌 없음).
// 제단 뒤 벽의 큰 화면 2개에는 서비스 차트를 찍은 그림(캔버스)을 붙인다 (TODO 069, TempleChartScreens). 바뀔 때만 올린다.
// 사찰 꾸밈 (TODO 072, templeDecor): 대웅전 앞면·회랑·연등·석등·향로. 정적인 것은 버텍스 색 몇 덩어리로 합쳐 그린다.
// 앞마당 (TODO 077, templeYard): 일주문까지 걸을 수 있고, 석탑·연못·범종각·석등은 내 개미만 비켜 감 (서버는 모름). 일주문 아래 시세 전광판.
// 개미 (TODO 084, templeAnt): 세 마디 몸·얼굴, 팔다리·더듬이 움직임은 셰이더에서, 발밑 그림자는 InstancedMesh 하나.
// 가벼움 규칙: 그림자 없음, Lambert 재질, 몸통은 모두 InstancedMesh 하나, 그리기 루프에서 새 객체를 만들지 않음,
// 프레임이 느리면 픽셀 비율을 1.5 → 1 → 0.75 로 낮춘다. 탭이 숨으면 그리기를 멈춘다.
import * as THREE from 'three';
import type { ThemeMode } from '../../../types';
import { SCREEN_ASPECT } from './templeChartTexture';
import { TICKER_SPEED_PX, type TickerPicture } from './templeTicker';
import { TICKER_BOARD, yardObstacles } from './templeYard';
import { TempleFireworks } from './templeFireworks';
import { antBodyGeometry, antBodyMaterial, shadowSize, writeAntPose } from './templeAnt';
import { CAMERA_YARD, armClampT, insideT, nearReach, portraitFov, smoothstep, templeSolids, tiltForPoint, yawToward } from './templeCamera';
import {
  LANTERN_BODY_DY,
  SCREEN_FRAME_W,
  backdropGeometry,
  buildTemple,
  lanternGeometry,
  paintBackdrop,
  plaqueTexture,
  flowSignPlacement,
  flowSignTexture,
  softDotTexture,
  type Backdrop,
  type FlowBoard,
  type HallLayout,
  type LanternSpot,
} from './templeDecor';
import {
  BUBBLE_MS,
  AGE_STILL,
  JUMP_S,
  InterpBuffer,
  LONG_AGO,
  ServerClock,
  WALK_SPEED_CM_S,
  byteToYaw,
  clamp,
  clampToBounds,
  jumpHeight,
  moveVector,
  pushOut,
  yawToByte,
  type PosEntry,
  type ShoutCode,
  type TemplePlayer,
} from './templeModel';

export interface TempleSceneCallbacks {
  /** 내 위치가 바뀜 (cm, yaw 바이트) */
  onLocalMove: (x: number, z: number, yaw: number) => void;
  /** 화면을 누름 (사람 위든 빈 곳이든 같음) */
  onTapEmpty: () => void;
}

const MAX_AVATARS = 64;
const CAM_DIST_MIN = 3.5;
const CAM_DIST_MAX = 16;
const PITCH_MIN = 0.12;
const PITCH_MAX = 1.15;
const MOUSE_SENS = 0.005;
const TOUCH_SENS = 0.007;
const TAP_SLOP = 6; // px: 이보다 덜 움직이면 누름
const BOB_S = 0.45;
const SHIRT_Y = 0.85;
const NAME_Y = 1.98;
const BUBBLE_Y = 2.5;
const PIXEL_STEPS = [1.5, 1, 0.75];
// 축포 번쩍임이 장면 빛(반구광)을 밝히는 정도 (번쩍임 1일 때 +몇 배)
const FLASH_LIGHT_NIGHT = 2.2;
const FLASH_LIGHT_DAY = 0.5;
const SLOW_FRAME_MS = 20;

// 사원 배치 (m)
const ALTAR_TOP = 0.8;
const ALTAR_Z = -9;
// 축포가 터지는 앞뒤 가운데: 제단 앞(ALTAR_Z + 9 = z 0), 입장 카메라(약 z 21)와 화면 사이
const FW_Z = ALTAR_Z + 9;
const ALTAR_FRONT_Z = ALTAR_Z - 0.2 + 2.3; // 제단 상자 앞면
const WALL_FRONT_Z = ALTAR_Z - 2.4; // 뒷벽 앞면
// 기도 게이지: 제단 앞면에 가로 띠
const GAUGE_W = 24;
const GAUGE_Y = ALTAR_TOP / 2;
const GAUGE_H = 0.46;
// 줄다리기 줄 (TODO 086): 기도 게이지 아래 가는 띠. 가운데에서 롱(빨강, 오른쪽)/숏(파랑, 왼쪽)으로 차오르고 끝에 매듭
const TUG_Y = 0.1;
const TUG_H = 0.12;
const TUG_LONG = 0xe5484d;
const TUG_SHORT = 0x3e8ef7;
// 차트 화면 2개 (왼쪽 지수는 크게, 오른쪽 수급은 작게): 뒷벽에 나란히, 아래쪽 선을 맞춤.
// 두 화면 + 사이 간격의 전체 폭(30m)은 같은 크기 두 개(14.5m)였던 때와 같다.
const SCREEN_ROW_W = 30;
const SCREEN_GAP = 1.0;
const INDEX_SCREEN_W = 18.5;
const FLOW_SCREEN_W = SCREEN_ROW_W - SCREEN_GAP - INDEX_SCREEN_W;
const SCREEN_BOTTOM = ALTAR_TOP + 0.7;
const SCREEN_Z = WALL_FRONT_Z + 0.22;
const FRAME_PAD = 0.28; // 제목(현판) 높이 계산용
/** 화면 하나의 크기·가운데 (가로:세로는 차트 캔버스 비율 그대로) */
const SCREEN_LAYOUT: Record<'index' | 'flow', { w: number; h: number; x: number; y: number }> = (() => {
  const box = (w: number, x: number) => ({ w, h: w / SCREEN_ASPECT, x, y: SCREEN_BOTTOM + w / SCREEN_ASPECT / 2 });
  const left = -SCREEN_ROW_W / 2;
  return {
    index: box(INDEX_SCREEN_W, left + INDEX_SCREEN_W / 2),
    flow: box(FLOW_SCREEN_W, left + INDEX_SCREEN_W + SCREEN_GAP + FLOW_SCREEN_W / 2),
  };
})();
const SCREEN_TOP = SCREEN_BOTTOM + Math.max(SCREEN_LAYOUT.index.h, SCREEN_LAYOUT.flow.h);
// 카메라 시선 높이 보정: 가로 화면도 조금 올려 화면 2개와 제목이 입장 자리에서 다 보이게, 세로는 위쪽 HUD 아래로
const LOOK_LIFT_LANDSCAPE = 1.4;
const LOOK_LIFT_PORTRAIT = 1.6;
// 카메라 (TODO 074, templeCamera)
const PIVOT_Y = 1.3; // 팔이 시작하는 높이 (개미 머리쯤)
const AHEAD = 1.2; // 바라보는 점: 개미 앞 1.2m
const HEAD_Y = 1.62; // 개미 머리 위 끝 (더듬이 아래)
const CAM_PAD = 0.3; // 건물 면에서 띄우는 거리 (가까운 면 잘림 방지)
const FOV_LANDSCAPE = 58;
const PORTRAIT_H_TAN = 0.47; // 세로 화면: 가로 시야 고정 (390×844 창에서 예전 76°와 같음)
const PORTRAIT_FOV_MAX = 92;
// 입장 화면: 화면 줄 가운데를 보고, 조금 멀리·낮게 (가로: 현판·두 화면·게이지, 세로: 두 화면이 가로로 다 들어옴)
const SPAWN_VIEW = { landscape: { dist: 8.5, pitch: 0.16 }, portrait: { dist: 12, pitch: 0.12 } };
// 화면 쪽으로 다가가면 팔을 이만큼까지 늘림 (화면 위 끝과 개미를 함께 보이게). 거리는 화면 판에서 (m)
const NEAR_DIST = { landscape: 16, portrait: 8 };
const NEAR_FROM = 16;
const NEAR_TO = 8;
const NEAR_DIST_MIN = 4; // 화면 앞에서 확대해도 팔이 이보다 짧아지지 않음 (TODO 089)
// HUD 자리 (px, 장면 위에서): 게이지 카드 아래 끝, 맨 위 칩·버튼 줄
const HUD_CARD_PX = 136;
const HUD_ROW_PX = 64;
// 개미 발이 이 화면 높이(NDC, 아래 −1) 아래로 내려가지 않게 (TODO 076: 화면 아래 1/3)
const ANT_FEET_NDC = -1 / 3;
const FRAME_SAMPLES = 16; // 지수 화면 위 끝을 나눠 보는 수 (시야 가장자리에서 잘린 곳도 잡히게)
const TITLE_Y = SCREEN_TOP + FRAME_PAD + 1.2;
// 현판 크기 (그림 1024×256 비율)
const PLAQUE_W = 7.6;
const PLAQUE_H = 1.9;
// 시세 전광판 셰이더: 띠 위치(px) → 캔버스 (줄, x). 줄 경계·띠 끝에서도 밉맵이 튀지 않게 이어진 좌표의 미분으로 읽는다
const TICKER_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const TICKER_FRAG = `
uniform sampler2D map;
uniform float rows;
uniform float stripW;
uniform float rowW;
uniform float visW;
uniform float offset;
varying vec2 vUv;
void main() {
  float u = mod(offset + vUv.x * visW, stripW);
  float r = min(floor(u / rowW), rows - 1.0);
  vec2 st = vec2((u - r * rowW) / rowW, 1.0 - (r + 1.0 - vUv.y) / rows);
  vec2 g = vec2(visW / rowW, 1.0 / rows);
  gl_FragColor = vec4(texture2DGradEXT(map, st, dFdx(vUv) * g, dFdy(vUv) * g).rgb, 1.0);
  #include <colorspace_fragment>
}`;
// 향 연기: 향로마다 몇 개의 부드러운 점이 올라가며 옅어짐
const SMOKE_PER = 8;
const SMOKE_RISE = 2.4;

export type TempleScreenId = 'index' | 'flow';

interface Palette {
  /** 하늘·산 (먼 배경), 안개는 지평선 색 */
  sky: { horizon: number; zenith: number; nearLow: number; nearHigh: number; farLow: number; farHigh: number };
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  sun: number;
  sunI: number;
  sunPos: [number, number, number];
  /** 창호지·석등 불창 색 곱 */
  glow: number;
  /** 밤: 연등이 스스로 빛나고 빛 번짐을 보임 */
  night: boolean;
  plaque: number;
  smoke: number;
  smokeA: number;
  gaugeBg: number;
  gauge: number;
  gaugeHot: number;
  /** 3단계 게이지 색 (TODO 080). 1단계 gauge → 2단계 gaugeHot → 3단계 gaugeTop */
  gaugeTop: number;
  ring: number;
  screenOff: number;
}

// 라이트 = 늦은 오후 햇살, 다크 = 연등이 빛나는 밤
const PALETTES: Record<ThemeMode, Palette> = {
  dark: {
    sky: { horizon: 0x2a3048, zenith: 0x0b1020, nearLow: 0x131925, nearHigh: 0x1a2232, farLow: 0x1e2538, farHigh: 0x252e45 },
    fogNear: 34,
    fogFar: 90,
    hemiSky: 0x8597cc,
    hemiGround: 0x3a2a1c,
    hemi: 1.15,
    sun: 0xb4c4ff,
    sunI: 0.7,
    sunPos: [12, 20, 14],
    glow: 0xf2b877,
    night: true,
    plaque: 0xd6cfc4,
    smoke: 0xb8bcc8,
    smokeA: 0.32,
    gaugeBg: 0x2f2a24,
    gauge: 0xdd5b00,
    gaugeHot: 0xffb020,
    gaugeTop: 0xff64c8,
    ring: 0x62aef0,
    screenOff: 0x1b1a18,
  },
  light: {
    sky: { horizon: 0xf4dfbf, zenith: 0x9dbfdc, nearLow: 0x95a68e, nearHigh: 0x748e7a, farLow: 0xc4cbbd, farHigh: 0xa8b8b4 },
    fogNear: 34,
    fogFar: 110,
    hemiSky: 0xfff0d8,
    hemiGround: 0x8a6a48,
    hemi: 1.35,
    sun: 0xffd29a,
    sunI: 1.9,
    sunPos: [-14, 13, 18],
    glow: 0xf2e8d4,
    night: false,
    plaque: 0xffffff,
    smoke: 0xb9b4ad,
    smokeA: 0.5,
    gaugeBg: 0xd9d1c4,
    gauge: 0xdd5b00,
    gaugeHot: 0xff9900,
    gaugeTop: 0xff64c8,
    ring: 0x0075de,
    screenOff: 0xe9e6e1,
  },
};

const BUBBLE_COLORS = ['#dd5b00', '#dd5b00', '#dc2626', '#2563eb'];
const BUBBLE_TEXT = ['영!', '차!', '롱!', '숏!'];

interface Avatar {
  id: number;
  slot: number;
  shirtMat: THREE.MeshLambertMaterial;
  shirtTex: THREE.Texture | null;
  shirt: THREE.Mesh;
  nameTex: THREE.CanvasTexture;
  nameMat: THREE.SpriteMaterial;
  name: THREE.Sprite;
  bubble: THREE.Sprite;
  bubbleUntil: number;
  bobT: number;
  /** 점프 남은 시간 (초). 0 = 땅 위 */
  jumpT: number;
  /** 공중에 있을 때 온 다른 사람의 점프: 내려오면 바로 한 번 더 */
  jumpQueued: boolean;
  /** 시작한 점프 수 (시험용) */
  jumps: number;
  walk: number;
  /** 걸음 세기 (0 = 서 있음, 1 = 걷는 중): 팔다리 흔들기 크기 (TODO 084) */
  stride: number;
  interp: InterpBuffer;
  x: number; // m (그려지는 위치)
  z: number;
  yaw: number; // θ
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

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  return [c, ctx];
}

function nameTexture(nick: string, self: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.font = '600 30px system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const w = Math.min(248, ctx.measureText(nick).width + 28);
  ctx.fillStyle = self ? 'rgba(0,117,222,0.85)' : 'rgba(0,0,0,0.55)';
  roundRect(ctx, (256 - w) / 2, 8, w, 48, 22);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nick, 128, 33, 232);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function bubbleTexture(code: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 8, 8, 112, 88, 26);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(52, 94);
  ctx.lineTo(64, 120);
  ctx.lineTo(76, 94);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = BUBBLE_COLORS[code];
  ctx.font = '800 52px system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(BUBBLE_TEXT[code], 64, 54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 아직 그림을 못 받았거나 숨긴 사람의 셔츠 */
function plainShirtTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(8, 8);
  ctx.fillStyle = '#e9e6e1';
  ctx.fillRect(0, 0, 8, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TempleScene {
  private container: HTMLElement;
  private cb: TempleSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.1, 160);
  private owned: { dispose: () => void }[] = [];
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private lastT = 0;
  private running = true;

  // 사원 (사찰 꾸밈: 빛 받는 덩어리 / 스스로 빛나는 덩어리 / 먼 배경)
  private hemiLight = new THREE.HemisphereLight();
  private sunLight = new THREE.DirectionalLight();
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private backdrop: Backdrop;
  private lanterns: THREE.InstancedMesh;
  private lanternSpots: LanternSpot[];
  private lanternLit = new THREE.MeshLambertMaterial();
  private lanternGlow = new THREE.MeshBasicMaterial();
  private halos: THREE.Points;
  private smoke: THREE.Points;
  private smokeFrom: [number, number, number][];
  private smokeMat: THREE.PointsMaterial;
  private euler = new THREE.Euler();
  private gaugeBgMat = new THREE.MeshBasicMaterial();
  private gaugeMat = new THREE.MeshBasicMaterial();
  private gaugeFill: THREE.Mesh;
  private gaugeShown = 0;
  private gaugeTarget = 0;
  private gaugeLevel = 1; // 기도 단계 1..3 (띠 색)
  private fireworks: TempleFireworks;
  private tugFill: THREE.Mesh;
  private tugKnot: THREE.Mesh;
  private tugFillMat = new THREE.MeshBasicMaterial({ color: TUG_LONG });
  private tugKnotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private tugShown = 0;
  private tugTarget = 0;
  private ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false });
  private ring: THREE.Mesh;
  /** 현판 (제목 = 사원 이름) */
  private titleMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  private flowSignMat = new THREE.MeshBasicMaterial({ toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private flowSignAspect = 2;
  /** 시세 전광판 (그림이 오기 전에는 빈 판) */
  private tickerMat = new THREE.ShaderMaterial({
    vertexShader: TICKER_VERT,
    fragmentShader: TICKER_FRAG,
    uniforms: {
      map: { value: null },
      rows: { value: 1 },
      stripW: { value: 1 },
      rowW: { value: 1 },
      visW: { value: 1 },
      offset: { value: 0 },
    },
  });
  private ticker: THREE.Mesh;
  private tickerTex: THREE.CanvasTexture | null = null;
  private tickerScroll = false;
  private tickerUploads = 0;
  /** 내 개미가 비켜 가는 것 (cm) */
  private obstacles = yardObstacles();

  // 차트 화면 (조명 없이 보이는 재질: 켜진 화면처럼)
  private screens: Record<TempleScreenId, { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null }> = {
    index: { mat: new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), tex: null },
    flow: { mat: new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), tex: null },
  };
  private screenUploads = 0;

  // 아바타
  private bodyGeo: THREE.BufferGeometry;
  private bodies: THREE.InstancedMesh;
  /** 개미마다 [흔들기, 영차] (셰이더 antPose). 행렬과 같은 자리에서 값만 씀 */
  private antPose = new Float32Array(MAX_AVATARS * 2);
  private antPoseAttr: THREE.InstancedBufferAttribute;
  /** 셰이더 시계 (초): 더듬이 살랑·숨쉬기 */
  private antTime = { value: 0 };
  /** 발밑 그림자: 모두 InstancedMesh 하나 (그리기 +1번) */
  private shadows: THREE.InstancedMesh;
  private shirtGeo = new THREE.BoxGeometry(0.5, 0.6, 0.32);
  private plainShirt: THREE.CanvasTexture;
  private bubbleMats: THREE.SpriteMaterial[];
  private avatars = new Map<number, Avatar>();
  private slots: (Avatar | null)[] = [];
  private selfId: number | null = null;

  // 내 상태 (cm)
  private self = { x: 0, z: 0, facing: -Math.PI / 2 };
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private camYaw = -Math.PI / 2;
  private camPitch = 0.3;
  private clock = new ServerClock(); // 다른 사람 보간 시각
  private lookLift = 0; // 시선 높이 보정 (LOOK_LIFT_*)
  private camDist = 7.5;
  private theme: ThemeMode;
  // 카메라 (TODO 074): 건물 상자, 화면 위 끝·현판 점 [x, y, z, 0=카드 줄 | 1=맨 위 줄], HUD 높이(NDC)
  private solids: { walls: Float32Array; props: Float32Array };
  private framePts: Float32Array;
  private portrait = false;
  private tanHalfV = Math.tan((FOV_LANDSCAPE / 2) * (Math.PI / 180));
  private tanHalfH = 1;
  private ndcCard = 0.6;
  private ndcRow = 0.8;
  private lookY = PIVOT_Y;
  private snapCam = true;

  // 재사용 (그리기 중 할당 없음)
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v3 = new THREE.Vector3();
  private v3b = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);
  private camTarget = new THREE.Vector3();
  private camWant = new THREE.Vector3();
  private sample = { x: 0, z: 0, yaw: 0 };

  // 입력
  private drag: { id: number; x: number; y: number; moved: boolean } | null = null;

  // 픽셀 비율 조정
  private pixelStep = 0;
  private frameSum = 0;
  private frameCount = 0;
  private frameWindow = 0;
  private skipFrames = 0;

  constructor(container: HTMLElement, theme: ThemeMode, cb: TempleSceneCallbacks) {
    this.container = container;
    this.cb = cb;
    this.theme = theme;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_STEPS[0]));
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.scene.add(this.hemiLight, this.sunLight);

    // 사찰: 바닥·기단(제단)·대웅전 앞면·회랑·석등·향로·연등 줄 (화면 틀 포함), 버텍스 색으로 두 덩어리
    const layout: HallLayout = {
      altarTop: ALTAR_TOP,
      altarHalfW: 13.5,
      altarBackZ: ALTAR_Z - 0.2 - 2.3,
      altarFrontZ: ALTAR_FRONT_Z,
      wallFrontZ: WALL_FRONT_Z,
      screenZ: SCREEN_Z,
      screens: [SCREEN_LAYOUT.index, SCREEN_LAYOUT.flow],
      gauge: { w: GAUGE_W, h: GAUGE_H, y: GAUGE_Y },
      plaque: { y: TITLE_Y, w: PLAQUE_W, h: PLAQUE_H },
    };
    const decor = buildTemple(layout);
    const litMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.scene.add(new THREE.Mesh(decor.lit, litMat), new THREE.Mesh(decor.glow, this.glowMat));
    this.owned.push(decor.lit, decor.glow, litMat, this.glowMat);

    // 먼 배경 (하늘 반구 + 산): 안개 없이, 색은 테마마다 다시 칠함
    this.backdrop = backdropGeometry();
    const backMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    const back = new THREE.Mesh(this.backdrop.geo, backMat);
    back.renderOrder = -1;
    this.scene.add(back);
    this.owned.push(this.backdrop.geo, backMat);

    // 연등: InstancedMesh 하나, 프레임마다 살랑 (행렬만 바꿈)
    this.lanternSpots = decor.lanterns;
    const lanternGeo = lanternGeometry();
    this.lanterns = new THREE.InstancedMesh(lanternGeo, this.lanternLit, this.lanternSpots.length);
    const tmpColor = new THREE.Color();
    this.lanternSpots.forEach((l, i) => this.lanterns.setColorAt(i, tmpColor.setHex(l.color)));
    this.swayLanterns(0);
    this.lanterns.computeBoundingSphere();
    this.scene.add(this.lanterns);
    this.owned.push(lanternGeo, this.lanternLit, this.lanternGlow, this.lanterns);

    // 밤 빛 번짐 (연등·석등): 점 하나로 한 번에, 더해지는 섞기
    const dot = softDotTexture();
    const haloPos: number[] = [];
    const haloCol: number[] = [];
    for (const l of this.lanternSpots) {
      haloPos.push(l.x, l.y + LANTERN_BODY_DY, l.z);
      tmpColor.setHex(l.color);
      haloCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    for (const p of decor.lights) {
      haloPos.push(p[0], p[1], p[2]);
      tmpColor.setHex(0xffb060);
      haloCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
    haloGeo.setAttribute('color', new THREE.Float32BufferAttribute(haloCol, 3));
    const haloMat = new THREE.PointsMaterial({ size: 2.0, map: dot, vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
    this.halos = new THREE.Points(haloGeo, haloMat);
    this.scene.add(this.halos);

    // 향 연기: 점 몇 개를 올리며 옅게 (RGBA 버텍스 색)
    this.smokeFrom = decor.smoke;
    const smokeGeo = new THREE.BufferGeometry();
    const nSmoke = this.smokeFrom.length * SMOKE_PER;
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nSmoke * 3), 3));
    smokeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nSmoke * 4), 4));
    this.smokeMat = new THREE.PointsMaterial({ size: 1.1, map: dot, vertexColors: true, transparent: true, depthWrite: false });
    this.smoke = new THREE.Points(smokeGeo, this.smokeMat);
    this.smoke.frustumCulled = false;
    this.scene.add(this.smoke);
    this.owned.push(dot, haloGeo, haloMat, smokeGeo, this.smokeMat);

    // 축포 (TODO 080, 082): 바닥에서 쏘아 화면 가운데 높이~현판 아래, 화면과 입장 카메라 사이 공중에서 크게 터짐.
    // 앞뒤 깊이를 엇갈리게 (뒷벽에는 닿지 않게 앞뒤로 조금 눌러 둠)
    const fwY = SCREEN_LAYOUT.index.y + 1.8;
    this.fireworks = new TempleFireworks(dot, {
      x: 0,
      y: fwY,
      z: FW_Z,
      spreadX: SCREEN_ROW_W / 2 - 6,
      spreadY: 1.4,
      spreadZ: 2.5,
      launchY: 0.2,
      squashZ: 0.7,
    });
    this.scene.add(this.fireworks.fx, this.fireworks.points);
    this.owned.push(this.fireworks);

    // 기도 게이지 (제단 앞면)
    const barGeo = new THREE.PlaneGeometry(1, 1);
    const gaugeBg = new THREE.Mesh(barGeo, this.gaugeBgMat);
    gaugeBg.scale.set(GAUGE_W, GAUGE_H, 1);
    gaugeBg.position.set(0, GAUGE_Y, ALTAR_FRONT_Z + 0.01);
    this.gaugeFill = new THREE.Mesh(barGeo, this.gaugeMat);
    this.gaugeFill.position.set(0, GAUGE_Y, ALTAR_FRONT_Z + 0.02);
    this.gaugeFill.scale.set(0.0001, GAUGE_H, 1);
    this.scene.add(gaugeBg, this.gaugeFill);
    this.owned.push(barGeo, this.gaugeBgMat, this.gaugeMat);

    // 줄다리기 줄 (가운데 = 0): 바탕은 게이지 바탕과 같은 색
    const tugBg = new THREE.Mesh(barGeo, this.gaugeBgMat);
    tugBg.scale.set(GAUGE_W, TUG_H, 1);
    tugBg.position.set(0, TUG_Y, ALTAR_FRONT_Z + 0.01);
    this.tugFill = new THREE.Mesh(barGeo, this.tugFillMat);
    this.tugFill.position.set(0, TUG_Y, ALTAR_FRONT_Z + 0.02);
    this.tugFill.scale.set(0.0001, TUG_H, 1);
    this.tugKnot = new THREE.Mesh(barGeo, this.tugKnotMat);
    this.tugKnot.scale.set(0.28, TUG_H * 1.7, 1);
    this.tugKnot.position.set(0, TUG_Y, ALTAR_FRONT_Z + 0.03);
    this.scene.add(tugBg, this.tugFill, this.tugKnot);
    this.owned.push(this.tugFillMat, this.tugKnotMat);

    // 현판 (사원 이름): 단청 테 + 금빛 글씨 그림, 위가 조금 앞으로 기운 판
    this.titleMat.map = plaqueTexture('');
    const plaqueGeo = new THREE.PlaneGeometry(PLAQUE_W, PLAQUE_H);
    const plaque = new THREE.Mesh(plaqueGeo, this.titleMat);
    plaque.position.set(decor.plaque.x, decor.plaque.y, decor.plaque.z);
    plaque.rotation.x = decor.plaque.tilt;
    this.scene.add(plaque);
    this.owned.push(plaqueGeo);

    // 수급 화면 위 창호: 지수·수급 최신치 시세판 (TODO 091). 창호 살 앞에 살짝 띄워 겹침 깜박임을 피하고 깊이는 쓰지 않음
    const flowSign = flowSignPlacement(layout);
    if (flowSign) {
      const signGeo = new THREE.PlaneGeometry(flowSign.w, flowSign.h);
      this.flowSignAspect = flowSign.w / flowSign.h;
      this.flowSignMat.map = flowSignTexture(null, this.flowSignAspect);
      const sign = new THREE.Mesh(signGeo, this.flowSignMat);
      sign.position.set(flowSign.x, flowSign.y, flowSign.z);
      sign.renderOrder = 2;
      this.scene.add(sign);
      this.owned.push(signGeo, this.flowSignMat);
    }

    // 시세 전광판: 일주문 기둥 앞, 마당(−z)을 봄 (판을 y 축으로 반 바퀴 → 보는 사람 기준 왼쪽에서 오른쪽으로 글이 읽힘)
    const tickerGeo = new THREE.PlaneGeometry(TICKER_BOARD.w, TICKER_BOARD.h);
    this.ticker = new THREE.Mesh(tickerGeo, this.tickerMat);
    this.ticker.position.set(0, TICKER_BOARD.y, TICKER_BOARD.z);
    this.ticker.rotation.y = Math.PI;
    this.ticker.visible = false;
    this.scene.add(this.ticker);
    this.owned.push(tickerGeo, this.tickerMat);

    // 카메라: 들어가면 안 되는 건물 상자, 화면에 보이게 맞출 점 (지수 화면 틀 위 끝 1.2m 마다 = 카드 아래, 현판 위 양 끝 = 맨 위 줄 아래)
    this.solids = templeSolids(WALL_FRONT_Z, ALTAR_FRONT_Z);
    const ix = SCREEN_LAYOUT.index;
    const topY = ix.y + ix.h / 2 + SCREEN_FRAME_W;
    const pts: number[] = [];
    for (let k = 0; k <= FRAME_SAMPLES; k++) pts.push(ix.x - ix.w / 2 - SCREEN_FRAME_W + ((ix.w + 2 * SCREEN_FRAME_W) * k) / FRAME_SAMPLES, topY, SCREEN_Z + 0.07, 0);
    const pTopY = decor.plaque.y + (PLAQUE_H / 2) * Math.cos(decor.plaque.tilt);
    const pTopZ = decor.plaque.z + (PLAQUE_H / 2) * Math.sin(decor.plaque.tilt);
    for (const s of [-1, 1]) pts.push(decor.plaque.x + (s * PLAQUE_W) / 2, pTopY, pTopZ, 1);
    this.framePts = new Float32Array(pts);

    // 차트 화면 2개 (나무 틀·단청은 사찰 덩어리에 들어 있음)
    const screenIds = ['index', 'flow'] as const;
    for (const id of screenIds) {
      const { w, h, x, y } = SCREEN_LAYOUT[id];
      const screenGeo = new THREE.PlaneGeometry(w, h);
      const m = new THREE.Mesh(screenGeo, this.screens[id].mat);
      m.position.set(x, y, SCREEN_Z);
      this.scene.add(m);
      this.owned.push(screenGeo);
    }
    this.owned.push(this.screens.index.mat, this.screens.flow.mat);

    // 내 발밑 표시
    const ringGeo = new THREE.RingGeometry(0.42, 0.55, 28);
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.owned.push(ringGeo, this.ringMat);

    // 아바타 몸통 (모두 InstancedMesh 하나)
    // 팔다리·더듬이 움직임은 셰이더에서 (TODO 084, templeAnt)
    this.bodyGeo = antBodyGeometry();
    this.antPoseAttr = new THREE.InstancedBufferAttribute(this.antPose, 2);
    this.antPoseAttr.setUsage(THREE.DynamicDrawUsage);
    this.bodyGeo.setAttribute('antPose', this.antPoseAttr);
    const bodyMat = antBodyMaterial(this.antTime);
    this.bodies = new THREE.InstancedMesh(this.bodyGeo, bodyMat, MAX_AVATARS);
    this.bodies.count = 0;
    this.bodies.frustumCulled = false; // 움직이는 인스턴스라 경계 구가 금방 낡음
    this.scene.add(this.bodies);
    this.owned.push(this.bodyGeo, bodyMat, this.shirtGeo);
    // 발밑 그림자: 바닥에 눕힌 네모 + 부드러운 점 그림 (빛 번짐과 같은 그림)
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: dot,
      color: 0x000000,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_AVATARS);
    this.shadows.count = 0;
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = -1; // 반투명 중 먼저 (이름표·말풍선 아래)
    this.scene.add(this.shadows);
    this.owned.push(shadowGeo, shadowMat);
    this.plainShirt = plainShirtTexture();
    this.bubbleMats = [0, 1, 2, 3].map((c) => new THREE.SpriteMaterial({ map: bubbleTexture(c), transparent: true, depthWrite: false }));
    this.owned.push(this.plainShirt);
    this.bubbleMats.forEach((mat) => this.owned.push(mat.map as THREE.Texture, mat));

    // 테마를 처음 바꿀 때 셰이더를 새로 만드느라 멈칫하지 않게 (TODO 074): 두 테마의 재질(연등 빛/불빛, 빛 번짐)을 미리 컴파일
    for (const t of ['light', 'dark'] as const) {
      this.setTheme(t);
      this.renderer.compile(this.scene, this.camera);
    }
    this.setTheme(theme);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ── 바깥에서 부르는 것 ──
  setTheme(theme: ThemeMode) {
    this.theme = theme;
    const p = PALETTES[theme];
    this.scene.background = new THREE.Color(p.sky.horizon);
    this.scene.fog = new THREE.Fog(p.sky.horizon, p.fogNear, p.fogFar);
    paintBackdrop(this.backdrop, p.sky);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemi;
    this.sunLight.color.setHex(p.sun);
    this.sunLight.intensity = p.sunI;
    this.sunLight.position.set(...p.sunPos);
    this.glowMat.color.setHex(p.glow);
    this.lanterns.material = p.night ? this.lanternGlow : this.lanternLit;
    this.halos.visible = p.night;
    this.smokeMat.color.setHex(p.smoke);
    this.smokeMat.opacity = p.smokeA;
    this.titleMat.color.setHex(p.plaque);
    this.gaugeBgMat.color.setHex(p.gaugeBg);
    this.fireworks.setNight(p.night);
    this.ringMat.color.setHex(p.ring);
    for (const sc of Object.values(this.screens)) if (!sc.tex) sc.mat.color.setHex(p.screenOff);
  }

  /** 시세 전광판 그림 바꾸기 (데이터나 테마가 바뀔 때만). 흐르는 위치는 이어감 */
  setTicker(pic: TickerPicture) {
    const old = this.tickerTex;
    const tex = new THREE.CanvasTexture(pic.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.tickerTex = tex;
    const u = this.tickerMat.uniforms;
    u.map.value = tex;
    u.rows.value = pic.rows;
    u.stripW.value = pic.stripW;
    u.rowW.value = pic.rowW;
    // 한 번에 보이는 띠 폭 (px) = 판 가로:세로 × 줄 높이
    u.visW.value = (TICKER_BOARD.w / TICKER_BOARD.h) * (pic.canvas.height / pic.rows);
    if (!pic.scroll) u.offset.value = 0;
    else u.offset.value = u.offset.value % pic.stripW;
    this.tickerScroll = pic.scroll;
    this.ticker.visible = true;
    old?.dispose();
    this.tickerUploads += 1;
    // 그림 한 번 올리는 멈칫은 기기 느림으로 치지 않음
    this.frameSum = 0;
    this.frameCount = 0;
    this.frameWindow = 0;
    this.skipFrames = 2;
  }

  setTitle(text: string) {
    const old = this.titleMat.map;
    this.titleMat.map = plaqueTexture(text);
    this.titleMat.needsUpdate = true;
    old?.dispose();
  }

  /** 창호 위 시세판 (TODO 091): 지수 값·등락 + 외국인·개인·기관 최신 순매수. 내용이 바뀔 때만 불림 */
  setFlowBoard(board: FlowBoard | null) {
    const old = this.flowSignMat.map;
    this.flowSignMat.map = flowSignTexture(board, this.flowSignAspect);
    this.flowSignMat.needsUpdate = true;
    old?.dispose();
  }

  /** 차트 화면 그림 바꾸기: 같은 캔버스면 다시 올리기만 (바뀔 때만 불림) */
  setScreen(id: TempleScreenId, canvas: HTMLCanvasElement) {
    const sc = this.screens[id];
    if (sc.tex && sc.tex.image === canvas) {
      sc.tex.needsUpdate = true;
    } else {
      sc.tex?.dispose();
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      sc.tex = tex;
      sc.mat.map = tex;
      sc.mat.color.setHex(0xffffff);
      sc.mat.needsUpdate = true;
    }
    this.screenUploads += 1;
    // 화면 그림을 찍고 올리는 한 번의 멈칫은 기기 느림으로 치지 않음 (픽셀 비율을 괜히 낮추지 않게)
    this.frameSum = 0;
    this.frameCount = 0;
    this.frameWindow = 0;
    this.skipFrames = 2;
  }

  /** 기도 게이지 0~1, 단계 1..3 (띠 색) */
  setGauge(fill: number, level = 1) {
    this.gaugeTarget = clamp(fill, 0, 1);
    this.gaugeLevel = clamp(Math.round(level), 1, 3);
  }

  /** 줄다리기 줄 자리 -100..100 (+ = 롱). 화면은 이 값으로 부드럽게 따라감 (예측 없음) */
  setTug(pos: number) {
    this.tugTarget = clamp(pos, -100, 100) / 100;
  }

  /** 줄다리기 승리 축포: 이긴 쪽 색 (1 = 롱 빨강, 2 = 숏 파랑), 2단계 크기 */
  celebrateTug(winner: 1 | 2) {
    this.fireworks.celebrate(2, winner);
  }

  /** 축포 (TODO 080): 1 = 2단계로, 2 = 3단계로, 3 = 3단계 달성 */
  celebrate(tier: number) {
    this.fireworks.celebrate(tier);
  }

  /** 입장(또는 다시 입장): 모두 지우고 새로 */
  welcome(selfId: number, players: TemplePlayer[]) {
    for (const id of this.avatars.keys()) this.removePlayer(id);
    this.selfId = selfId;
    this.clock.reset(); // 다시 입장하면 관(서버 시계)이 바뀔 수 있음
    for (const p of players) {
      this.addPlayer(p);
      if (p.id === selfId) {
        this.self.x = p.x;
        this.self.z = p.z;
        this.self.facing = byteToYaw(p.yaw);
        // 입장 화면 (TODO 074): 서 있는 자리(x 는 ±8m 로 흩어짐)에서 화면 줄 가운데를 보고, 방향에 맞는 거리·높이로
        this.camYaw = yawToward(p.x / 100, p.z / 100, 0, SCREEN_Z);
        const v = this.portrait ? SPAWN_VIEW.portrait : SPAWN_VIEW.landscape;
        this.camDist = v.dist;
        this.camPitch = v.pitch;
        this.snapCam = true;
      }
    }
    this.ring.visible = true;
  }

  addPlayer(p: TemplePlayer) {
    if (this.avatars.has(p.id)) this.removePlayer(p.id);
    if (this.avatars.size >= MAX_AVATARS) return;
    const self = p.id === this.selfId;
    const shirtMat = new THREE.MeshLambertMaterial({ map: this.plainShirt });
    const shirt = new THREE.Mesh(this.shirtGeo, shirtMat);
    shirt.userData.playerId = p.id;
    const nameTex = nameTexture(p.nick, self);
    const nameMat = new THREE.SpriteMaterial({ map: nameTex, transparent: true, depthWrite: false });
    const name = new THREE.Sprite(nameMat);
    name.scale.set(1.7, 0.425, 1);
    const bubble = new THREE.Sprite(this.bubbleMats[0]);
    bubble.scale.set(0.8, 0.8, 1);
    bubble.visible = false;
    const interp = new InterpBuffer();
    interp.reset(LONG_AGO, p.x, p.z, byteToYaw(p.yaw)); // 첫 소식이 오면 이 자리에서 걷기 시작
    const slot = this.slots.length;
    const a: Avatar = {
      id: p.id,
      slot,
      shirtMat,
      shirtTex: null,
      shirt,
      nameTex,
      nameMat,
      name,
      bubble,
      bubbleUntil: 0,
      bobT: 0,
      jumpT: 0,
      jumpQueued: false,
      jumps: 0,
      walk: 0,
      stride: 0,
      interp,
      x: p.x / 100,
      z: p.z / 100,
      yaw: byteToYaw(p.yaw),
    };
    this.slots.push(a);
    this.bodies.count = this.slots.length;
    this.shadows.count = this.slots.length;
    this.avatars.set(p.id, a);
    this.scene.add(shirt, name, bubble);
    this.loadShirt(a, p.shirt);
  }

  private loadShirt(a: Avatar, b64: string) {
    const img = new Image();
    img.onload = () => {
      if (this.avatars.get(a.id) !== a) return; // 그 사이 나감
      const tex = new THREE.Texture(img);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      a.shirtTex = tex;
      a.shirtMat.map = tex;
      a.shirtMat.needsUpdate = true;
    };
    img.onerror = () => console.error(`셔츠 그림을 읽지 못했습니다 (id ${a.id})`);
    img.src = `data:image/png;base64,${b64}`;
  }

  removePlayer(id: number) {
    const a = this.avatars.get(id);
    if (!a) return;
    this.avatars.delete(id);
    // 마지막 인스턴스를 빈자리로 옮김
    const last = this.slots.pop() ?? null;
    if (last && last !== a) {
      last.slot = a.slot;
      this.slots[a.slot] = last;
    }
    this.bodies.count = this.slots.length;
    this.shadows.count = this.slots.length;
    this.scene.remove(a.shirt, a.name, a.bubble);
    a.shirtMat.dispose();
    a.shirtTex?.dispose();
    a.nameMat.dispose();
    a.nameTex.dispose();
  }

  snapshot(entries: PosEntry[], serverMs: number, receivedAt: number) {
    let maxAge = -1;
    for (const e of entries) if (e.id !== this.selfId && e.age !== AGE_STILL && e.age > maxAge) maxAge = e.age;
    this.clock.observe(serverMs, receivedAt, maxAge);
    for (const e of entries) {
      if (e.id === this.selfId) continue; // 나는 내 입력으로 그림
      // 서버가 그 위치를 받은 서버 시각으로 찍음: 보내는 주기·서버 틱·네트워크 흔들림이 어긋나도 속도가 고르다
      this.avatars.get(e.id)?.interp.push(serverMs - e.age, e.x, e.z, byteToYaw(e.yaw));
    }
  }

  shout(id: number, code: ShoutCode) {
    const a = this.avatars.get(id);
    if (!a) return;
    a.bubble.material = this.bubbleMats[code];
    a.bubble.visible = true;
    a.bubbleUntil = performance.now() + BUBBLE_MS;
    if (code <= 1) a.bobT = BOB_S;
  }

  /**
   * 점프 (TODO 070). 땅 위면 바로 뛰고 true. 공중이면 나는 무시(false, 보내지 않음),
   * 다른 사람은 내려오자마자 한 번 더 (네트워크로 몰려 온 점프를 잃지 않게)
   */
  jump(id: number): boolean {
    const a = this.avatars.get(id);
    if (!a) return false;
    if (a.jumpT > 0) {
      if (id !== this.selfId) a.jumpQueued = true;
      return false;
    }
    a.jumpT = JUMP_S;
    a.jumps += 1;
    return true;
  }

  /** 키보드 (KeyW 등) */
  key(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clearInput() {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
  }

  /** 조이스틱: x 오른쪽, y 앞 (−1~1) */
  setStick(x: number, y: number) {
    this.stick = { x, y };
  }

  /** 카메라 돌리기 (px) */
  look(dx: number, dy: number, sens = TOUCH_SENS) {
    this.camYaw += dx * sens;
    this.camPitch = clamp(this.camPitch + dy * sens, PITCH_MIN, PITCH_MAX);
  }

  zoom(delta: number) {
    this.camDist = clamp(this.camDist * (1 + delta), CAM_DIST_MIN, CAM_DIST_MAX);
  }

  /** 화면을 눌렀을 때: 사람 위든 빈 곳이든 똑같이 영차 */
  tap() {
    this.cb.onTapEmpty();
  }

  // ── 포인터 (PC 마우스: 끌면 카메라, 짧게 누르면 tap) ──
  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return; // 휴대폰은 덮개(TempleTouch)가 처리
    if (this.drag) return;
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };

  private onPointerMove = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP) d.moved = true;
    if (d.moved) this.look(e.movementX, e.movementY, MOUSE_SENS);
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (!d.moved) {
      this.tap();
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag = null;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoom(Math.sign(e.deltaY) * 0.1);
  };

  private onVisibility = () => {
    if (document.hidden) {
      this.running = false;
      cancelAnimationFrame(this.raf);
      this.clearInput();
    } else if (!this.running) {
      this.running = true;
      this.lastT = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  };

  // ── 루프 ──
  private loop = (t: number) => {
    if (!this.running) return;
    const rawMs = t - this.lastT;
    const dt = Math.min(0.1, rawMs / 1000);
    this.lastT = t;
    this.adaptPixelRatio(rawMs);
    this.stepSelf(dt);
    this.updateAvatars(t, dt);
    this.updateCamera(dt);
    this.gaugeShown += (this.gaugeTarget - this.gaugeShown) * Math.min(1, dt * 4);
    const g = Math.max(0.0001, this.gaugeShown);
    this.gaugeFill.scale.x = GAUGE_W * g;
    this.gaugeFill.position.x = (-GAUGE_W * (1 - g)) / 2;
    const p = PALETTES[this.theme];
    this.gaugeMat.color.setHex(this.gaugeLevel >= 3 ? p.gaugeTop : this.gaugeLevel === 2 ? p.gaugeHot : p.gauge);
    this.tugShown += (this.tugTarget - this.tugShown) * Math.min(1, dt * 8);
    const tw = GAUGE_W * Math.abs(this.tugShown) / 2;
    this.tugFill.scale.x = Math.max(0.0001, tw);
    this.tugFill.position.x = Math.sign(this.tugShown) * tw / 2;
    this.tugFillMat.color.setHex(this.tugShown >= 0 ? TUG_LONG : TUG_SHORT);
    this.tugKnot.position.x = (GAUGE_W / 2) * this.tugShown;
    this.fireworks.step(dt);
    // 불꽃이 터지는 순간 건물·마당이 잠깐 밝아짐 (빛 세기만, 새 빛 없음)
    this.hemiLight.intensity = p.hemi * (1 + (p.night ? FLASH_LIGHT_NIGHT : FLASH_LIGHT_DAY) * this.fireworks.flash);
    this.swayLanterns(t / 1000);
    this.updateSmoke(t / 1000);
    if (this.tickerScroll) {
      const u = this.tickerMat.uniforms;
      u.offset.value = (u.offset.value + TICKER_SPEED_PX * dt) % u.stripW.value;
    }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  /** 연등 살랑임: 매다는 점을 축으로 조금씩 흔들림 (행렬만, 할당 없음) */
  private swayLanterns(s: number) {
    for (let i = 0; i < this.lanternSpots.length; i++) {
      const l = this.lanternSpots[i];
      this.euler.set(Math.sin(s * 0.9 + l.phase * 1.7) * 0.05, 0, Math.sin(s * 1.3 + l.phase) * 0.09);
      this.q.setFromEuler(this.euler);
      this.m4.compose(this.v3.set(l.x, l.y, l.z), this.q, this.one);
      this.lanterns.setMatrixAt(i, this.m4);
    }
    this.lanterns.instanceMatrix.needsUpdate = true;
  }

  /** 향 연기: 점마다 0→1 을 돌며 오르고, 가운데에서 가장 짙음 */
  private updateSmoke(s: number) {
    const pos = this.smoke.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.smoke.geometry.getAttribute('color') as THREE.BufferAttribute;
    let k = 0;
    for (let b = 0; b < this.smokeFrom.length; b++) {
      const [x, y, z] = this.smokeFrom[b];
      for (let i = 0; i < SMOKE_PER; i++) {
        const ph = (s * 0.22 + i / SMOKE_PER + b * 0.37) % 1;
        const drift = Math.sin(ph * 5 + i * 1.3 + b) * 0.22 * ph;
        pos.setXYZ(k, x + drift, y + ph * SMOKE_RISE, z + Math.cos(ph * 4 + i) * 0.12 * ph);
        col.setXYZW(k, 1, 1, 1, Math.sin(ph * Math.PI) * (1 - ph * 0.4));
        k += 1;
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  private adaptPixelRatio(frameMs: number) {
    if (this.pixelStep >= PIXEL_STEPS.length - 1 || frameMs > 250) return; // 탭 전환 등 튀는 값 제외
    if (this.skipFrames > 0) {
      this.skipFrames -= 1;
      return;
    }
    this.frameSum += frameMs;
    this.frameCount += 1;
    this.frameWindow += frameMs;
    if (this.frameWindow < 3000) return;
    const avg = this.frameSum / this.frameCount;
    this.frameSum = 0;
    this.frameCount = 0;
    this.frameWindow = 0;
    if (avg > SLOW_FRAME_MS) {
      this.pixelStep += 1;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_STEPS[this.pixelStep]));
      this.resize();
      this.fireworks.setLite(true); // 느린 기기: 축포 불티 절반
    }
  }

  private stepSelf(dt: number) {
    if (this.selfId === null) return;
    let fwd = this.stick.y;
    let right = this.stick.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
    const mv = moveVector(fwd, right, this.camYaw);
    const speed = Math.hypot(mv.x, mv.z);
    if (speed < 0.05) return;
    const step = clampToBounds(this.self.x + mv.x * WALK_SPEED_CM_S * dt, this.self.z + mv.z * WALK_SPEED_CM_S * dt);
    const next = pushOut(step.x, step.z, this.obstacles); // 석탑·연못·범종각·석등 (내 화면에서만)
    this.self.x = next.x;
    this.self.z = next.z;
    const want = Math.atan2(mv.z, mv.x);
    const d = Math.atan2(Math.sin(want - this.self.facing), Math.cos(want - this.self.facing));
    this.self.facing += d * Math.min(1, dt * 12);
    const a = this.selfId !== null ? this.avatars.get(this.selfId) : undefined;
    if (a) a.walk += dt * 10 * speed;
    this.cb.onLocalMove(this.self.x, this.self.z, yawToByte(this.self.facing));
  }

  private updateAvatars(t: number, dt: number) {
    const renderT = this.clock.renderAt(t);
    this.antTime.value = (t / 1000) % 3600;
    for (const a of this.slots) {
      if (!a) continue;
      const px = a.x;
      const pz = a.z;
      if (a.id === this.selfId) {
        a.x = this.self.x / 100;
        a.z = this.self.z / 100;
        a.yaw = this.self.facing;
      } else if (a.interp.sample(renderT, this.sample)) {
        a.x = this.sample.x / 100;
        a.z = this.sample.z / 100;
        a.yaw = this.sample.yaw;
        const moved = Math.hypot(a.x - px, a.z - pz);
        if (moved > 0.001) a.walk += moved * 9;
      }
      let y = Math.abs(Math.sin(a.walk)) * 0.06 * a.stride;
      if (a.bobT > 0) {
        a.bobT = Math.max(0, a.bobT - dt);
        y += Math.sin((1 - a.bobT / BOB_S) * Math.PI) * 0.4;
      }
      if (a.jumpT > 0) {
        a.jumpT = Math.max(0, a.jumpT - dt);
        y += jumpHeight(a.jumpT);
        if (a.jumpT === 0 && a.jumpQueued) {
          a.jumpQueued = false;
          a.jumpT = JUMP_S;
          a.jumps += 1;
        }
      }
      // 걸음 세기: 이번 프레임에 움직였으면 1 쪽으로, 멈추면 0 쪽으로 (팔다리가 제자리로 내려옴)
      const goal = Math.hypot(a.x - px, a.z - pz) > 0.0005 ? 1 : 0;
      a.stride += (goal - a.stride) * Math.min(1, dt * 8);
      writeAntPose(this.antPose, a.slot, a.walk, a.stride, a.bobT, BOB_S, a.jumpT, JUMP_S);
      const rot = Math.PI / 2 - a.yaw;
      this.q.setFromAxisAngle(this.up, rot);
      this.m4.compose(this.v3.set(a.x, y, a.z), this.q, this.one);
      this.bodies.setMatrixAt(a.slot, this.m4);
      const sh = shadowSize(y);
      this.m4.compose(this.v3.set(a.x, 0.01, a.z), this.q, this.v3b.set(sh, 1, sh));
      this.shadows.setMatrixAt(a.slot, this.m4);
      a.shirt.position.set(a.x, y + SHIRT_Y, a.z);
      a.shirt.rotation.y = rot;
      a.name.position.set(a.x, y + NAME_Y, a.z);
      if (a.bubble.visible) {
        if (t >= a.bubbleUntil) a.bubble.visible = false;
        else a.bubble.position.set(a.x, y + BUBBLE_Y + (1 - (a.bubbleUntil - t) / BUBBLE_MS) * 0.3, a.z);
      }
      if (a.id === this.selfId) this.ring.position.set(a.x, 0.02, a.z);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.antPoseAttr.needsUpdate = true;
  }

  /**
   * 3인칭 카메라 (TODO 074):
   * 1) 화면 쪽을 보며 다가가면 팔을 NEAR_DIST 까지 늘림. 사용자 확대에 비례해 줄어 확대하면 가까워짐 (TODO 089, nearReach)
   * 2) 팔 충돌: 개미 머리 → 카메라 선이 건물 상자에 닿으면 그 앞까지 당김 (대웅전 앞면 뒤·회랑 지붕 속·벽 뒤로 안 감)
   * 3) 고개 들기: 지수 화면 위 끝은 게이지 카드 아래, 현판은 맨 위 줄 아래에 오도록 위를 봄. 단 개미 발은 화면 아래 1/3 위에 남김 (TODO 076)
   */
  private updateCamera(dt: number) {
    const sx = this.self.x / 100;
    const sz = this.self.z / 100;
    const fx = Math.cos(this.camYaw);
    const fz = Math.sin(this.camYaw);
    const facing = smoothstep(0.2, 0.7, -fz); // 화면(−z) 쪽을 보는 정도
    const near = smoothstep(NEAR_FROM, NEAR_TO, sz - SCREEN_Z) * facing;
    const reach = this.portrait ? NEAR_DIST.portrait : NEAR_DIST.landscape;
    const defDist = this.portrait ? SPAWN_VIEW.portrait.dist : SPAWN_VIEW.landscape.dist; // 기본 확대: 이때 팔은 예전과 같음
    const dist = nearReach(this.camDist, reach, near, defDist, NEAR_DIST_MIN, CAM_DIST_MAX);
    const flat = dist * Math.cos(this.camPitch);
    this.camWant.set(sx - fx * flat, PIVOT_Y + dist * Math.sin(this.camPitch), sz - fz * flat);
    const pos = this.camera.position;
    if (this.snapCam) pos.copy(this.camWant);
    else pos.lerp(this.camWant, Math.min(1, dt * 8));
    // 팔 충돌 + 바깥 울타리 (부드럽게 따라간 뒤의 자리를 자름: 당길 때는 바로, 풀릴 때는 따라가며)
    const t = Math.min(
      armClampT(sx, PIVOT_Y, sz, pos.x, pos.y, pos.z, this.solids.walls, CAM_PAD),
      armClampT(sx, PIVOT_Y, sz, pos.x, pos.y, pos.z, this.solids.props, CAM_PAD, true),
      insideT(sx, PIVOT_Y, sz, pos.x, pos.y, pos.z, CAMERA_YARD)
    );
    if (t < 1) pos.set(sx + (pos.x - sx) * t, PIVOT_Y + (pos.y - PIVOT_Y) * t, sz + (pos.z - sz) * t);

    // 바라보는 점의 높이: 기본(개미 앞 AHEAD m, 높이 PIVOT_Y + lookLift) → 필요하면 위로
    const tx = sx + fx * AHEAD;
    const tz = sz + fz * AHEAD;
    const hT = Math.max(0.5, (tx - pos.x) * fx + (tz - pos.z) * fz);
    let tilt = (PIVOT_Y + this.lookLift - pos.y) / hT;
    if (facing > 0) {
      let need = -Infinity;
      const P = this.framePts;
      for (let i = 0; i < P.length; i += 4) {
        const dx = P[i] - pos.x;
        const dz = P[i + 2] - pos.z;
        const h = dx * fx + dz * fz;
        if (h < 1) continue;
        if (Math.abs(dz * fx - dx * fz) > h * this.tanHalfH) continue; // 옆으로 시야 밖
        const k = tiltForPoint(h, P[i + 1] - pos.y, P[i + 3] === 0 ? this.ndcCard : this.ndcRow, this.tanHalfV);
        if (k > need) need = k;
      }
      tilt += (Math.max(tilt, need) - tilt) * facing;
    }
    // 개미 발은 화면 아래 1/3 위에 (TODO 076): 어느 방향을 봐도 고개를 이보다 더 들지 않음
    const hH = (sx - pos.x) * fx + (sz - pos.z) * fz;
    if (hH > 0.3) tilt = Math.min(tilt, tiltForPoint(hH, -pos.y, ANT_FEET_NDC, this.tanHalfV));
    const wantY = pos.y + tilt * hT;
    if (this.snapCam) this.lookY = wantY;
    else this.lookY += (wantY - this.lookY) * Math.min(1, dt * 4);
    this.snapCam = false;
    this.camTarget.set(tx, this.lookY, tz);
    this.camera.lookAt(this.camTarget);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.portrait = aspect < 1;
    this.camera.fov = this.portrait ? portraitFov(aspect, PORTRAIT_H_TAN, PORTRAIT_FOV_MAX) : FOV_LANDSCAPE;
    this.lookLift = this.portrait ? LOOK_LIFT_PORTRAIT : LOOK_LIFT_LANDSCAPE;
    this.tanHalfV = Math.tan((this.camera.fov / 2) * (Math.PI / 180));
    this.tanHalfH = this.tanHalfV * aspect;
    // HUD 자리를 NDC 높이로 (작은 장면에서도 서로 뒤집히지 않게 범위를 둠)
    this.ndcCard = clamp(1 - (2 * HUD_CARD_PX) / h, 0.1, 0.9);
    this.ndcRow = clamp(1 - (2 * HUD_ROW_PX) / h, this.ndcCard, 0.95);
    this.camera.updateProjectionMatrix();
  }

  /** 시험용: 카메라 자리·바라보는 점과 주요 점의 화면 위치 (NDC, 위 +1) */
  cameraView() {
    const ndc = (x: number, y: number, z: number) => {
      const p = new THREE.Vector3(x, y, z).project(this.camera);
      return { x: +p.x.toFixed(3), y: +p.y.toFixed(3), front: p.z < 1 };
    };
    const P = this.framePts;
    const sx = this.self.x / 100;
    const sz = this.self.z / 100;
    const ix = SCREEN_LAYOUT.index;
    const fl = SCREEN_LAYOUT.flow;
    return {
      pos: this.camera.position.toArray().map((v) => +v.toFixed(2)),
      target: this.camTarget.toArray().map((v) => +v.toFixed(2)),
      yaw: +this.camYaw.toFixed(3),
      pitch: +this.camPitch.toFixed(3),
      camDist: +this.camDist.toFixed(2),
      arm: +this.camera.position.distanceTo(this.v3.set(sx, PIVOT_Y, sz)).toFixed(2),
      fov: +this.camera.fov.toFixed(1),
      hud: { card: +this.ndcCard.toFixed(3), row: +this.ndcRow.toFixed(3), feet: +ANT_FEET_NDC.toFixed(3) },
      indexTopL: ndc(P[0], P[1], P[2]),
      indexTopR: ndc(P[FRAME_SAMPLES * 4], P[FRAME_SAMPLES * 4 + 1], P[FRAME_SAMPLES * 4 + 2]),
      plaqueTopL: ndc(P[FRAME_SAMPLES * 4 + 4], P[FRAME_SAMPLES * 4 + 5], P[FRAME_SAMPLES * 4 + 6]),
      plaqueTopR: ndc(P[FRAME_SAMPLES * 4 + 8], P[FRAME_SAMPLES * 4 + 9], P[FRAME_SAMPLES * 4 + 10]),
      rowLeft: ndc(ix.x - ix.w / 2 - SCREEN_FRAME_W, ix.y, SCREEN_Z),
      rowRight: ndc(fl.x + fl.w / 2 + SCREEN_FRAME_W, fl.y, SCREEN_Z),
      gauge: ndc(0, GAUGE_Y, ALTAR_FRONT_Z),
      head: ndc(sx, HEAD_Y, sz),
      feet: ndc(sx, 0, sz),
    };
  }

  /** 시험용: 아바타 셔츠 가운데의 화면 좌표 (px, 장면 기준). 화면 밖이면 null */
  screenOf(id: number): { x: number; y: number } | null {
    const a = this.avatars.get(id);
    if (!a) return null;
    const p = new THREE.Vector3(a.x, SHIRT_Y, a.z).project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    return { x: ((p.x + 1) / 2) * this.container.clientWidth, y: ((1 - p.y) / 2) * this.container.clientHeight };
  }

  /** 시험용 (개발 서버에서만 window.__temple 로 노출): 그리는 횟수·픽셀 비율·아바타 상태 */
  stats() {
    return {
      calls: this.renderer.info.render.calls,
      screenUploads: this.screenUploads,
      ticker: { shown: this.ticker.visible, scroll: this.tickerScroll, uploads: this.tickerUploads, offset: Math.round(this.tickerMat.uniforms.offset.value), stripW: this.tickerMat.uniforms.stripW.value, rows: this.tickerMat.uniforms.rows.value },
      screens: { index: this.screens.index.tex !== null, flow: this.screens.flow.tex !== null },
      pixelRatio: this.renderer.getPixelRatio(),
      gauge: { fill: Math.round(this.gaugeTarget * 100) / 100, level: this.gaugeLevel },
      tug: { target: Math.round(this.tugTarget * 100), shown: Math.round(this.tugShown * 100) },
      fireworks: this.fireworks.active,
      interpDelay: Math.round(this.clock.delay),
      selfId: this.selfId,
      players: [...this.avatars.values()].map((a) => ({
        id: a.id,
        x: Math.round(a.x * 100),
        z: Math.round(a.z * 100),
        bubble: a.bubble.visible,
        jumping: a.jumpT > 0,
        jumps: a.jumps,
        shirtLoaded: a.shirtTex !== null,
      })),
    };
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerCancel);
    canvas.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver.disconnect();
    for (const id of this.avatars.keys()) this.removePlayer(id);
    this.bodies.dispose();
    this.shadows.dispose();
    this.screens.index.tex?.dispose();
    this.screens.flow.tex?.dispose();
    this.titleMat.map?.dispose();
    this.flowSignMat.map?.dispose();
    this.titleMat.dispose();
    this.tickerTex?.dispose();
    this.owned.forEach((o) => o.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }
}
