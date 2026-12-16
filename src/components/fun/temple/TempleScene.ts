// 주식 기도원 3D 장면 (TODO 066): 사원 + 제단(기도 게이지) + 개미 아바타 + 3인칭 카메라. React 밖에서 돌고 콜백으로 알린다.
// 점프(TODO 070)는 몸을 위로만 띄우는 보이기 동작 (이동·충돌 없음).
// 제단 뒤 벽의 큰 화면 2개에는 서비스 차트를 찍은 그림(캔버스)을 붙인다 (TODO 069, TempleChartScreens). 바뀔 때만 올린다.
// 사찰 꾸밈 (TODO 072, templeDecor): 대웅전 앞면·회랑·연등·석등·향로. 정적인 것은 버텍스 색 몇 덩어리로 합쳐 그린다.
// 앞마당 (TODO 077, templeYard): 일주문까지 걸을 수 있고, 석탑·연못·범종각·석등은 내 개미만 비켜 감 (서버는 모름). 일주문 아래 시세 전광판.
// 개미 (TODO 084, templeAnt): 세 마디 몸·얼굴, 팔다리·더듬이 움직임은 셰이더에서, 발밑 그림자는 InstancedMesh 하나.
// 가벼움 규칙: 그림자 없음, Lambert 재질, 몸통은 모두 InstancedMesh 하나, 그리기 루프에서 새 객체를 만들지 않음,
// 프레임이 느리면 픽셀 비율을 1.5 → 1 → 0.75 로 낮춘다. 탭이 숨으면 그리기를 멈춘다.
import * as THREE from 'three';
import dayjs from 'dayjs';
import type { ThemeMode } from '../../../types';
import { SCREEN_ASPECT } from './templeChartTexture';
import { TICKER_SPEED_PX, type TickerPicture } from './templeTicker';
import { TICKER_BOARD } from './templeYard';
import { TempleFestival, twinkle } from './templeFestival';
import { TempleFireIce } from './templeFireIce';
import { noticeBoardTexture, type NoticeBoardData } from './templeNoticeBoard';
import {
  GATE_FADE,
  KR_NOTICES,
  KR_NOTICE_SIZE,
  PANEL_SLOTS,
  ROOM_IDS,
  ROOM_ORIGIN,
  TP_ARRIVE_FACING,
  TP_CHARGE_S,
  TP_PADS,
  padAt,
  roomOfZone,
  worldObstacles,
  zoneOf,
  type NoticeId,
  type RoomId,
  type TpDest,
  type Zone,
} from './templeWorld';
import { PAD_COLORS, buildWorldDecor, signGeometry, signTexture } from './templeWorldDecor';
import { TempleFireworks, type FireworksArea } from './templeFireworks';
import { TempleActionFx } from './templeActionFx';
import { CorridorPanels, type CorridorPanelInput } from './templeCorridorPanels';
import { BillboardBatch, ShirtAtlas, sortFarFirst } from './templeBatches';
import {
  PICKET_BOARD_UV,
  PICKET_CENTER_Y,
  PICKET_H,
  PICKET_FAR_M,
  NAME_FAR_M,
  NAME_MAX,
  pickNearest,
  PICKET_TOP_Y,
  PicketCache,
  ACTION_LEAN_PIVOT_Y,
  ANT_POSE_SIZE,
  BOW_S,
  actionDrop,
  actionLean,
  bowProgress,
  actionProgress,
  antBodyGeometry,
  bullHop,
  restartAction,
  antBodyMaterial,
  picketGeometry,
  type PicketPrice,
  shadowSize,
  writeAntPose,
} from './templeAnt';
import {
  CAMERA_BOUNDS,
  FADE_MAX,
  WALL_FADE_PAD,
  autoTurnYaw,
  fadeTargets,
  gateOverhead,
  insideT,
  nearReach,
  packFade,
  portraitFov,
  segmentWindow,
  smoothstep,
  stepArm,
  stepFade,
  templeSolids,
  tiltForPoint,
  type ArmState,
} from './templeCamera';
import {
  LANTERN_BODY_DY,
  SCREEN_FRAME_W,
  backdropGeometry,
  buildTemple,
  buildYardWorld,
  Builder,
  lanternGeometry,
  outsideFadeBoxes,
  paintBackdrop,
  plaqueTexture,
  flowSignPlacement,
  flowSignTexture,
  softDotTexture,
  type Backdrop,
  type FlowBoard,
  noticeFrameGeometry,
  type HallLayout,
  type LanternSpot,
  type TempleDecor,
  type V3,
} from './templeDecor';
import {
  BULB_BODY_DY,
  LED_TEX_H,
  LED_TEX_W,
  SKYLINE_SECTOR,
  buildTempleUs,
  bulbGeometry,
  ledTickerTexture,
  paintSkyline,
  skylineGeometry,
  usLedPlacement,
  usPlaqueTexture,
} from './templeDecorUs';
import {
  BOW_DONE_SHOW_MS,
  BOW_GOAL,
  BUBBLE_MS,
  AGE_STILL,
  JUMP_S,
  InterpBuffer,
  LONG_AGO,
  SHOUT_LONG,
  SHOUT_SHORT,
  ServerClock,
  WALK_LEG_RATE,
  WALK_SPEED_CM_S,
  bowTagText,
  byteToYaw,
  clamp,
  longShortBar,
  longShortMax,
  clampToBounds,
  jumpHeight,
  moveVector,
  pushOut,
  splitSign,
  yawToByte,
  type LongShortTotals,
  type PosEntry,
  type ShoutCode,
  type TemplePlayer,
} from './templeModel';

export interface TempleSceneCallbacks {
  /** 내 위치가 바뀜 (cm, yaw 바이트) */
  onLocalMove: (x: number, z: number, yaw: number) => void;
  /** 화면을 누름 (팻말이 아닌 곳: 사람 위든 빈 곳이든 같음) */
  onTapEmpty: () => void;
  /** 내가 선 구역이 바뀜 (TODO 101 B): HUD 게이지·작은 지도 */
  onZone?: (zone: Zone) => void;
  /** 발판 위에 1초 서 있음 (TODO 101 B): 서버에 순간이동 요청 */
  onTeleport?: (to: TpDest) => void;
  /** 회랑 지표 판을 누름 (TODO 101 C): 판 key (메뉴 항목 코드). 이때는 onTapEmpty(영차)를 부르지 않는다 */
  onTapPanel?: (key: string) => void;
}

const MAX_AVATARS = 128;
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
/** 머리 위 절 표 (TODO 109): 이름표 위, 팻말이 있으면 팻말 판 위 */
const BOW_TAG_Y = NAME_Y + 0.36;
const BOW_TAG_Y_SIGN = PICKET_TOP_Y + 0.24;
/** 절 표 칸에 그린 값: 완료 표시 */
const BOW_TAG_DONE = 1000;
const BUBBLE_Y = 2.5;
/** 팻말을 든 개미의 말풍선 높이 (팻말 판 위) */
const BUBBLE_Y_SIGN = PICKET_TOP_Y + 0.5;
/** 팻말 사각형을 카메라 반대쪽(개미 뒤)으로 미는 거리 (m): 막대가 머리 뒤로 지나가게 */
const PICKET_BACK = 0.28;
/** 휴대폰 누르기: 팻말을 살짝 빗나가도 잡히게 이만큼(px) 둘레도 봄 */
const TOUCH_PICK_SLOP = 14;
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
// 롱·숏 띠 (TODO 115): 기도 게이지 아래 가는 띠. 롱(빨강)은 왼쪽에서, 숏(파랑)은 오른쪽에서, 최대 개수 대비 길이
const LS_Y = 0.1;
const LS_H = 0.12;
const LS_LONG = 0xe5484d;
const LS_SHORT = 0x3e8ef7;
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
/** 배경(하늘 반구·산·스카이라인) 크기 배율 (TODO 103): 앞마당 구석(원점에서 약 90 m)에서도 산이 담 너머 멀리 */
const BACKDROP_SCALE = 1.5;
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
const HUD_CARD_PX = 142;
const HUD_CARD_PORTRAIT_PX = 172; // 좁은 화면은 글이 두 줄씩 (TODO 115)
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
// 미국 사원 LED 시세 띠가 흐르는 빠르기 (m/s)
const LED_SPEED_M_S = 1.6;
// 향 연기: 향로마다 몇 개의 부드러운 점이 올라가며 옅어짐
const SMOKE_PER = 8;
const SMOKE_RISE = 2.4;
// 방 이름 현판 (TODO 101 B: 방마다 고정)
const ROOM_TITLE: Record<RoomId, string> = { kr: '국내관', us: '미국관' };
/** 이보다 먼 방의 화면 그림은 가까이 올 때 올림 (m, 방 가운데에서) */
const ROOM_FAR_M = 45;
// 순간이동 빛 기둥 (돌려 씀)
const TP_PILLARS = 6;
const TP_PILLAR_S = 1.1;
const TP_PILLAR_H = 9;
// 순간이동 채움 고리: 각도(12시부터 시계 방향)로 progress 만큼만 보임
const CHARGE_VERT = `
varying vec2 vPos;
void main() {
  vPos = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CHARGE_FRAG = `
uniform float progress;
uniform vec3 color;
varying vec2 vPos;
void main() {
  float a = atan(vPos.x, -vPos.y);
  float u = (a < 0.0 ? a + 6.2831853 : a) / 6.2831853;
  if (u > progress) discard;
  gl_FragColor = vec4(color, 0.92);
}`;

export type TempleScreenId = 'index' | 'flow';

interface Palette {
  /** 하늘·산 (먼 배경), 안개는 지평선 색 */
  sky: { horizon: number; zenith: number; nearLow: number; nearHigh: number; farLow: number; farHigh: number; window?: number };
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

// 미국 사원 (TODO 096): 라이트 = 해 질 녘 (주황 지평선·낮은 햇살·불 켜진 창), 다크 = 도시의 밤
const PALETTES_US: Record<ThemeMode, Palette> = {
  dark: {
    sky: { horizon: 0x2d2a48, zenith: 0x070a18, nearLow: 0x0c0f17, nearHigh: 0x161b29, farLow: 0x1a1f31, farHigh: 0x252c43, window: 0xffc96b },
    fogNear: 34,
    fogFar: 95,
    hemiSky: 0x8a93c8,
    hemiGround: 0x3a3028,
    hemi: 1.15,
    sun: 0xc0c8ff,
    sunI: 0.7,
    sunPos: [12, 20, 14],
    glow: 0xffd08a,
    night: true,
    plaque: 0xe8e2d6,
    smoke: 0xc8ccd6,
    smokeA: 0.3,
    gaugeBg: 0x2f2a24,
    gauge: 0xdd5b00,
    gaugeHot: 0xffb020,
    gaugeTop: 0xff64c8,
    ring: 0x62aef0,
    screenOff: 0x1b1a18,
  },
  light: {
    sky: { horizon: 0xf4b48a, zenith: 0x5b6ea6, nearLow: 0x474c63, nearHigh: 0x5d6480, farLow: 0x8a86a2, farHigh: 0x9d9cba, window: 0xffd88f },
    fogNear: 34,
    fogFar: 115,
    hemiSky: 0xffe2c8,
    hemiGround: 0x6a5446,
    hemi: 1.35,
    sun: 0xffb478,
    sunI: 1.7,
    sunPos: [-16, 8, 18],
    glow: 0xffe6b8,
    night: false,
    plaque: 0xffffff,
    smoke: 0xe2ded8,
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
  /** 셔츠 아틀라스 칸 (TODO 101 E). −1 = 칸 없음 (민무늬 칸 0 을 씀) */
  shirtCell: number;
  shirtLoaded: boolean;
  /** 이름표 그림 (256×64, 화면에 보일 때만 이름표 아틀라스 칸으로 옮김) */
  nameCanvas: HTMLCanvasElement;
  /** 빌린 이름표 칸, 안 보이면 −1 */
  nameCell: number;
  /** 말풍선: 외친 말 (0~3), 보이는 동안 bubbleOn */
  bubbleCode: number;
  bubbleOn: boolean;
  bubbleUntil: number;
  /** 이번 프레임에 그린 높이 (이름표·말풍선 자리) */
  drawY: number;
  bobT: number;
  /** 점프 남은 시간 (초). 0 = 땅 위 */
  jumpT: number;
  /** 공중에 있을 때 온 다른 사람의 점프: 내려오면 바로 한 번 더 */
  jumpQueued: boolean;
  /** 시작한 점프 수 (시험용) */
  jumps: number;
  /** 롱·숏 동작 남은 시간 (초, TODO 101 F). 둘 중 하나만 */
  longT: number;
  shortT: number;
  /** 시작한 롱·숏 동작 수 (시험용) */
  actions: number;
  /** 절 (TODO 109, 108배): 동작 남은 시간 (초), 지금 절 수, 완료 표시가 끝나는 때 (performance.now ms) */
  bowT: number;
  bows: number;
  bowDoneUntil: number;
  /** 머리 위 절 표: 빌린 칸 (−1 = 없음), 그 칸에 그린 값 (절 수, 완료 = BOW_TAG_DONE, 없음 = −1) */
  bowCell: number;
  bowDrawn: number;
  /** 시작한 절 동작 수 (시험용) */
  bowMoves: number;
  /** 팻말 (TODO 096): 'NASDAQ:AAPL', 없으면 null. 그림은 미국 사원에서만 */
  sign: string | null;
  picket: THREE.Mesh | null;
  walk: number;
  /** 걸음 세기 (0 = 서 있음, 1 = 걷는 중): 팔다리 흔들기 크기 (TODO 084) */
  stride: number;
  interp: InterpBuffer;
  x: number; // m (그려지는 위치)
  z: number;
  yaw: number; // θ
}

/**
 * 소품 흐리기 (TODO 103): 정적 덩어리 재질에 붙임. 세계 자리가 흐린 상자(최대 FADE_MAX) 안인 점은 4×4 디더 무늬로 버림
 * (투명 정렬 없이 비쳐 보임). uniform 은 장면이 매 프레임 채움 (packFade)
 */
type FadeUniforms = { uFadeLo: { value: Float32Array }; uFadeHi: { value: Float32Array }; uFadeAmt: { value: Float32Array } };
function addPropFade(mat: THREE.Material, u: FadeUniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = 'varying vec3 vFadeW;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vFadeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader =
      `uniform vec3 uFadeLo[${FADE_MAX}];\nuniform vec3 uFadeHi[${FADE_MAX}];\nuniform float uFadeAmt[${FADE_MAX}];\nvarying vec3 vFadeW;\n` +
      'const float FADE_BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
  float fadeA = 0.0;
  for (int i = 0; i < ${FADE_MAX}; i++) {
    if (all(greaterThanEqual(vFadeW, uFadeLo[i])) && all(lessThanEqual(vFadeW, uFadeHi[i]))) fadeA = max(fadeA, uFadeAmt[i]);
  }
  if (fadeA > 0.0) {
    ivec2 fq = ivec2(mod(gl_FragCoord.xy, 4.0));
    if ((FADE_BAYER[fq.x + fq.y * 4] + 0.5) / 16.0 < fadeA) discard;
  }`,
      );
  };
  // 같은 셰이더를 쓰는 다른 재질과 프로그램이 섞이지 않게
  mat.customProgramCacheKey = () => 'temple-prop-fade';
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

function nameCanvas(nick: string, self: boolean): HTMLCanvasElement {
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
  return c;
}

/** 머리 위 절 표 그림 (TODO 109): (x, y) 에서 256×64 칸 안. 진행 중은 짙은 주황, 완료는 금색 */
function drawBowTag(ctx: CanvasRenderingContext2D, text: string, done: boolean, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.font = '700 28px system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const w = Math.min(248, ctx.measureText(text).width + 28);
  ctx.fillStyle = done ? 'rgba(202,138,4,0.92)' : 'rgba(154,52,18,0.85)';
  roundRect(ctx, (256 - w) / 2, 10, w, 44, 20);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33, 232);
  ctx.restore();
}

/** 말풍선 그림: (x, y) 에서 128×128 칸 안 */
function drawBubble(ctx: CanvasRenderingContext2D, code: number, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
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
  ctx.restore();
}

/** 아직 그림을 못 받은 사람의 셔츠 색 */
const PLAIN_SHIRT = '#e9e6e1';

/** 방 하나 (TODO 101 B): 국내관·미국관 각각의 화면 2개·현판·시세판·게이지·롱숏 띠·축포. 방 기준 배치를 ROOM_ORIGIN 만큼 옮김 */
interface RoomParts {
  id: RoomId;
  ox: number;
  oz: number;
  screens: Record<TempleScreenId, { mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture | null; pending: HTMLCanvasElement | null }>;
  titleMat: THREE.MeshBasicMaterial;
  flowSignMat: THREE.MeshBasicMaterial;
  flowSignAspect: number;
  gaugeMat: THREE.MeshBasicMaterial;
  gaugeFill: THREE.Mesh;
  gaugeShown: number;
  gaugeTarget: number;
  gaugeLevel: number;
  /** 3단계를 다 채움 (TODO 116: 축제 테마 가장 세게) */
  maxed: boolean;
  longFill: THREE.Mesh;
  shortFill: THREE.Mesh;
  fireworks: TempleFireworks;
  /** 카메라 고개 들기 점 (세계 m): [x, y, z, 0=카드 줄 | 1=맨 위 줄] */
  framePts: Float32Array;
  /** 화면 판 z (세계) */
  screenZ: number;
}

/** 순간이동 빛 기둥 (돌려 씀) */
interface TpPillar {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
}

export class TempleScene {
  private container: HTMLElement;
  private cb: TempleSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  // 먼 끝: 넓힌 세계(TODO 103)의 구석에서도 키운 배경 반구(반지름 120 × BACKDROP_SCALE)가 잘리지 않게
  private camera = new THREE.PerspectiveCamera(60, 1, 0.1, 290);
  private owned: { dispose: () => void }[] = [];
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private lastT = 0;
  private running = true;
  private pal: Palette = PALETTES.dark;
  /** 미국관 LED 시세 띠 (그림을 옆으로 흘림) */
  private ledTex: THREE.CanvasTexture | null = null;
  private ledSpeed = 0;

  // 사원 (꾸밈: 빛 받는 덩어리 / 스스로 빛나는 덩어리 / 먼 배경). 미국관 불빛은 미국 색
  private hemiLight = new THREE.HemisphereLight();
  private sunLight = new THREE.DirectionalLight();
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private glowMatUs = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /** 발판 빛: 테마 색을 곱하지 않고 밝기만 숨쉬듯 */
  private padMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  private backdrop: Backdrop;
  private skyline: Backdrop;
  private lanterns: THREE.InstancedMesh;
  private lanternSpots: LanternSpot[];
  private bulbs: THREE.InstancedMesh;
  private bulbSpots: LanternSpot[];
  private lanternLit = new THREE.MeshLambertMaterial();
  private lanternGlow = new THREE.MeshBasicMaterial();
  private halos: THREE.Points;
  private smoke: THREE.Points;
  private smokeFrom: V3[];
  private smokeMat: THREE.PointsMaterial;
  private euler = new THREE.Euler();
  private gaugeBgMat = new THREE.MeshBasicMaterial();
  private longMat = new THREE.MeshBasicMaterial({ color: LS_LONG });
  private shortMat = new THREE.MeshBasicMaterial({ color: LS_SHORT });
  /** 롱·숏 전체 합계 (TODO 115): 두 방 제단 띠가 같은 값 (0~1), 갈림길 불과 얼음 */
  private lsGoal = { long: 0, short: 0 };
  private lsShown = { long: 0, short: 0 };
  private fireIce: TempleFireIce;
  /** 3단계 축제 테마 (TODO 116) */
  private festival = new TempleFestival();
  private hazeBg = new THREE.Color();
  private hazeFog = new THREE.Fog(0);
  private haloMat: THREE.PointsMaterial;
  private bulbBase: THREE.Color[] = [];
  private tintC = new THREE.Color();
  private festShown = 0;
  private rooms: Record<RoomId, RoomParts>;
  private ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false });
  private ring: THREE.Mesh;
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
  /** 내 개미가 비켜 가는 것 (cm): 걷는 곳 밖·기둥·소품 (templeWorld) */
  private obstacles = worldObstacles();
  private screenUploads = 0;
  /** 먼 방 화면은 가까이 올 때(또는 30초마다) 올림 (TODO 101 B) */
  private pendingCheck = 0;

  // 순간이동 (TODO 101 B5): 발판 위 가만히 1초 → 요청, 서버 tp 소식 → 빛 기둥 + 순간 이동
  private readonly noticeMats: Record<NoticeId, THREE.MeshBasicMaterial> = {
    kospi: new THREE.MeshBasicMaterial({ toneMapped: false }),
    kosdaq: new THREE.MeshBasicMaterial({ toneMapped: false }),
  };
  private tpPad = -1;
  private tpCharge = 0;
  private tpSent = false;
  private tpWait = 0;
  private tpCount = 0;
  private chargeRing: THREE.Mesh;
  private chargeU = { value: 0 };
  private chargeColor = { value: new THREE.Color(0xffffff) };
  private pillars: TpPillar[] = [];
  private pillarNext = 0;
  private fadeEl: HTMLDivElement;
  private fade = 0;
  private fadeTarget = 0;
  private fadeShown = -1;
  private zone: Zone = 'yard';

  // 아바타
  private bodyGeo: THREE.BufferGeometry;
  private bodies: THREE.InstancedMesh;
  /** 개미마다 [흔들기, 영차, 롱 진행, 숏 진행] (셰이더 antPose). 행렬과 같은 자리에서 값만 씀 */
  private antPose = new Float32Array(MAX_AVATARS * ANT_POSE_SIZE);
  private antPoseAttr: THREE.InstancedBufferAttribute;
  /** 셰이더 시계 (초): 더듬이 살랑·숨쉬기 */
  private antTime = { value: 0 };
  /** 롱·숏 동작 효과 (TODO 101 F) */
  private actionFx = new TempleActionFx();
  /** 발밑 그림자: 모두 InstancedMesh 하나 (그리기 +1번) */
  private shadows: THREE.InstancedMesh;
  private shirtGeo = new THREE.BoxGeometry(0.5, 0.6, 0.32);
  /** 셔츠·이름표·말풍선: 각각 InstancedMesh 하나 (TODO 101 E) */
  private shirts: ShirtAtlas;
  private names: BillboardBatch;
  private bubbles: BillboardBatch;
  /** 머리 위 절 표 (TODO 109): 이름표처럼 칸을 빌려 씀 */
  private bowTags: BillboardBatch;
  /** 108배 마친 개미 위 작은 축포 (TODO 109): 터지는 자리는 bow() 가 그 개미로 옮김 */
  private bowFwArea: FireworksArea = { x: 0, y: 3.6, z: 0, spreadX: 1.2, spreadY: 0.6, spreadZ: 1.2, launchY: 0.4, squashZ: 1 };
  private bowFw: TempleFireworks;
  private nameOrder = new Int16Array(MAX_AVATARS);
  private avatars = new Map<number, Avatar>();
  private slots: (Avatar | null)[] = [];
  // 팻말 (TODO 096): 사각형 하나 + 심볼마다 그림 (함께 씀), 누르기는 광선으로
  private picketGeo = picketGeometry();
  private pickets = new PicketCache();
  /** 이름표 고르기 (TODO 101 E): 카메라까지 거리² · 보일지 (slot 순서, 할당 없음) */
  private nameD2 = new Float32Array(MAX_AVATARS);
  private nameOn = new Uint8Array(MAX_AVATARS);
  private namesShown = 0;
  /** 시험용 성능 (TODO 101 E): 프레임 간격·한 프레임 JS 시간 (ms, 지수 평균) */
  private perfFrameMs = 0;
  private perfCpuMs = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  /** 마우스가 회랑 지표 판 위인지 (손가락 모양) */
  private hoverSign = false;
  /** 지표 회랑 판 (TODO 101 C): 그림 한 장 + 분류 표지 */
  private corridor: CorridorPanels;
  private corridorList: readonly CorridorPanelInput[] = [];
  private selfId: number | null = null;

  // 내 상태 (cm)
  private self = { x: 0, z: 0, facing: -Math.PI / 2 };
  private keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private stickHeldS = 0; // 조이스틱만으로 계속 걸은 시간 (초, TODO 095): 카메라를 끌면 0
  private camYaw = -Math.PI / 2;
  private camPitch = 0.3;
  private clock = new ServerClock(); // 다른 사람 보간 시각
  private lookLift = 0; // 시선 높이 보정 (LOOK_LIFT_*)
  private camDist = 7.5;
  // 카메라 (TODO 074): 건물 상자, HUD 높이(NDC)
  private solids: { walls: Float32Array; props: Float32Array };
  /** 팔 길이 (TODO 103): 벽에 닿으면 바로 줄고, 풀릴 때 천천히 */
  private arm: ArmState = { limit: Infinity, hold: 0 };
  /** 소품 흐리기 (TODO 103): 상자마다 목표·지금 값, 셰이더 uniform (정적 덩어리 재질이 함께 씀) */
  private fadeGoal = new Float32Array(0);
  private fadeCur = new Float32Array(0);
  /** 흐릴 상자: 소품 + 담 밖 나무 + 일주문 윗부분, 그다음 벽 (TODO 106·108). fadeWallFrom = 첫 벽 번호, fadeGateIdx = 일주문 윗부분 */
  private fadeBoxes = new Float32Array(0);
  private fadeWallFrom = 0;
  private fadeGateIdx = 0;
  private fadeWinLo = new Float32Array(3);
  private fadeWinHi = new Float32Array(3);
  private fadeU = {
    uFadeLo: { value: new Float32Array(FADE_MAX * 3) },
    uFadeHi: { value: new Float32Array(FADE_MAX * 3) },
    uFadeAmt: { value: new Float32Array(FADE_MAX) },
  };
  private portrait = false;
  private tanHalfV = Math.tan((FOV_LANDSCAPE / 2) * (Math.PI / 180));
  private tanHalfH = 1;
  private ndcCard = 0.6;
  private ndcRow = 0.8;
  private lookY = PIVOT_Y;
  private snapCam = true;

  // 재사용 (그리기 중 할당 없음)
  private m4 = new THREE.Matrix4();
  private shirtEuler = new THREE.Euler();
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

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_STEPS[0]));
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);
    // 순간이동 때 잠깐 하얗게 (장면 위, HUD 아래)
    this.fadeEl = document.createElement('div');
    this.fadeEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:5;background:#fffaf0;';
    container.appendChild(this.fadeEl);

    this.scene.add(this.hemiLight, this.sunLight);

    // 방 배치 (방 기준 m): 예전 사원 하나와 같은 수치. 방마다 ROOM_ORIGIN 만큼 옮겨 놓는다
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
    const litMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // 개미를 가린 가는 소품은 점점이 비침 (TODO 103): 정적 덩어리 재질 셋이 같은 uniform 을 씀
    for (const mat of [litMat, this.glowMat, this.glowMatUs]) addPropFade(mat, this.fadeU);
    this.owned.push(litMat, this.glowMat, this.glowMatUs, this.padMat);
    /** 정적 덩어리 둘을 그 자리에 (방은 옮겨서) */
    const place = (lit: THREE.BufferGeometry, glow: THREE.BufferGeometry, glowMat: THREE.Material, ox: number, oz: number) => {
      for (const [geo, mat] of [
        [lit, litMat],
        [glow, glowMat],
      ] as const) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(ox, 0, oz);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        this.scene.add(mesh);
        this.owned.push(geo);
      }
    };
    const decor: Record<RoomId, TempleDecor> = { kr: buildTemple(layout), us: buildTempleUs(layout) };
    for (const r of ROOM_IDS) place(decor[r].lit, decor[r].glow, r === 'us' ? this.glowMatUs : this.glowMat, ROOM_ORIGIN[r].x, ROOM_ORIGIN[r].z);
    // 앞마당 (세계 좌표)
    const yardLit = new Builder(true);
    const yardGlow = new Builder();
    yardLit.jitter = 0.035;
    const yardLights: V3[] = [];
    buildYardWorld(yardLit, yardGlow, yardLights);
    place(yardLit.build(), yardGlow.build(), this.glowMat, 0, 0);
    // 회랑·갈림길·발판·세계 바닥
    const world = buildWorldDecor();
    place(world.lit, world.glow, this.glowMat, 0, 0);
    const padMesh = new THREE.Mesh(world.padGlow, this.padMat);
    this.scene.add(padMesh);
    this.owned.push(world.padGlow);
    // 발판·이정표 표지 (그림 한 장, 그리기 1번)
    const signGeo = signGeometry();
    const signTex = signTexture();
    signTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, side: THREE.FrontSide });
    this.scene.add(new THREE.Mesh(signGeo, signMat));
    this.owned.push(signGeo, signTex, signMat);
    // 지표 회랑 판 16칸 + 분류 표지 (값은 setPanels 로)
    this.corridor = new CorridorPanels(Math.min(4, this.renderer.capabilities.getMaxAnisotropy()));
    this.scene.add(this.corridor.group);

    // 먼 배경 (하늘 반구 + 산): 미국관 뒤는 산을 낮추고 스카이라인 (미국 색으로 따로 칠함)
    this.backdrop = backdropGeometry(SKYLINE_SECTOR);
    this.skyline = skylineGeometry({ sky: false, sector: SKYLINE_SECTOR });
    this.scene.add(this.festival.group);
    this.owned.push(this.festival);
    for (const bd of [this.backdrop, this.skyline]) {
      const backMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
      if (bd === this.backdrop) this.festival.paintSky(backMat, bd.geo, bd.kind);
      const back = new THREE.Mesh(bd.geo, backMat);
      back.renderOrder = -1;
      // 세계가 140 × 130 m 로 넓어져 (TODO 103) 산·하늘을 원점 기준으로 키움 (원점에서 보는 각도는 그대로)
      back.scale.setScalar(BACKDROP_SCALE);
      back.matrixAutoUpdate = false;
      back.updateMatrix();
      this.scene.add(back);
      this.owned.push(bd.geo, backMat);
    }

    // 연등(국내관)·줄 전구(미국관): 각각 InstancedMesh 하나, 프레임마다 살랑 (행렬만 바꿈)
    const moveSpots = (spots: LanternSpot[], r: RoomId) => spots.map((l) => ({ ...l, x: l.x + ROOM_ORIGIN[r].x, z: l.z + ROOM_ORIGIN[r].z }));
    this.lanternSpots = moveSpots(decor.kr.lanterns, 'kr');
    this.bulbSpots = moveSpots(decor.us.lanterns, 'us');
    this.bulbBase = this.bulbSpots.map((l) => new THREE.Color(l.color));
    const lanternGeo = lanternGeometry();
    const bulbGeo = bulbGeometry();
    const tmpColor = new THREE.Color();
    const instanced = (geo: THREE.BufferGeometry, spots: LanternSpot[]) => {
      const im = new THREE.InstancedMesh(geo, this.lanternLit, spots.length);
      spots.forEach((l, i) => im.setColorAt(i, tmpColor.setHex(l.color)));
      return im;
    };
    this.lanterns = instanced(lanternGeo, this.lanternSpots);
    this.bulbs = instanced(bulbGeo, this.bulbSpots);
    this.swayLanterns(0);
    this.lanterns.computeBoundingSphere();
    this.bulbs.computeBoundingSphere();
    this.scene.add(this.lanterns, this.bulbs);
    this.owned.push(lanternGeo, bulbGeo, this.lanternLit, this.lanternGlow, this.lanterns, this.bulbs);

    // 밤 빛 번짐 (연등·석등·가로등·발판): 점 하나로 한 번에, 더해지는 섞기
    const dot = softDotTexture();
    // 108배 축포 (TODO 109): 하나를 돌려 씀, 마친 개미 위로 옮겨 2발
    this.bowFw = new TempleFireworks(dot, this.bowFwArea);
    this.scene.add(this.bowFw.fx, this.bowFw.points);
    this.owned.push(this.bowFw);
    const haloPos: number[] = [];
    const haloCol: number[] = [];
    const halo = (x: number, y: number, z: number, hex: number) => {
      haloPos.push(x, y, z);
      tmpColor.setHex(hex);
      haloCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
    };
    for (const l of this.lanternSpots) halo(l.x, l.y + LANTERN_BODY_DY, l.z, l.color);
    for (const l of this.bulbSpots) halo(l.x, l.y + BULB_BODY_DY, l.z, l.color);
    for (const r of ROOM_IDS) for (const p of decor[r].lights) halo(p[0] + ROOM_ORIGIN[r].x, p[1], p[2] + ROOM_ORIGIN[r].z, r === 'us' ? 0xffd9a0 : 0xffb060);
    for (const p of [...yardLights, ...world.lights]) halo(p[0], p[1], p[2], 0xffb060);
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
    haloGeo.setAttribute('color', new THREE.Float32BufferAttribute(haloCol, 3));
    const haloMat = new THREE.PointsMaterial({ size: 2.0, map: dot, vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
    this.haloMat = haloMat;
    this.halos = new THREE.Points(haloGeo, haloMat);
    this.scene.add(this.halos);

    // 향 연기 (국내관 향로): 점 몇 개를 올리며 옅게 (RGBA 버텍스 색)
    this.smokeFrom = decor.kr.smoke.map((p): V3 => [p[0] + ROOM_ORIGIN.kr.x, p[1], p[2] + ROOM_ORIGIN.kr.z]);
    const smokeGeo = new THREE.BufferGeometry();
    const nSmoke = this.smokeFrom.length * SMOKE_PER;
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nSmoke * 3), 3));
    smokeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nSmoke * 4), 4));
    this.smokeMat = new THREE.PointsMaterial({ size: 1.1, map: dot, vertexColors: true, transparent: true, depthWrite: false });
    this.smoke = new THREE.Points(smokeGeo, this.smokeMat);
    this.smoke.frustumCulled = false;
    this.scene.add(this.smoke);
    this.owned.push(dot, haloGeo, haloMat, smokeGeo, this.smokeMat);

    // 갈림길 불과 얼음 (TODO 115)
    this.fireIce = new TempleFireIce(dot);
    this.scene.add(this.fireIce.group);
    this.owned.push(this.fireIce);

    // 롱·숏 동작 효과 (TODO 101 F): 화살표·불티·먼지, 쉴 때는 안 그림
    this.scene.add(this.actionFx.group);
    this.owned.push(this.actionFx);

    // 방마다: 게이지·롱숏 띠·현판·시세판·화면 2개·축포
    const barGeo = new THREE.PlaneGeometry(1, 1);
    const plaqueGeo = new THREE.PlaneGeometry(PLAQUE_W, PLAQUE_H);
    this.owned.push(barGeo, plaqueGeo, this.gaugeBgMat, this.longMat, this.shortMat);
    const ix = SCREEN_LAYOUT.index;
    const makeRoom = (id: RoomId): RoomParts => {
      const { x: ox, z: oz } = ROOM_ORIGIN[id];
      const d = decor[id];
      const add = (mesh: THREE.Object3D, x: number, y: number, z: number) => {
        mesh.position.set(x + ox, y, z + oz);
        this.scene.add(mesh);
        return mesh;
      };
      // 기도 게이지 + 롱·숏 띠 (제단 앞면)
      const gaugeMat = new THREE.MeshBasicMaterial();
      this.owned.push(gaugeMat);
      add(new THREE.Mesh(barGeo, this.gaugeBgMat), 0, GAUGE_Y, ALTAR_FRONT_Z + 0.01).scale.set(GAUGE_W, GAUGE_H, 1);
      const gaugeFill = add(new THREE.Mesh(barGeo, gaugeMat), 0, GAUGE_Y, ALTAR_FRONT_Z + 0.02) as THREE.Mesh;
      gaugeFill.scale.set(0.0001, GAUGE_H, 1);
      add(new THREE.Mesh(barGeo, this.gaugeBgMat), 0, LS_Y, ALTAR_FRONT_Z + 0.01).scale.set(GAUGE_W, LS_H, 1);
      const longFill = add(new THREE.Mesh(barGeo, this.longMat), 0, LS_Y, ALTAR_FRONT_Z + 0.02) as THREE.Mesh;
      const shortFill = add(new THREE.Mesh(barGeo, this.shortMat), 0, LS_Y, ALTAR_FRONT_Z + 0.02) as THREE.Mesh;
      for (const fill of [longFill, shortFill]) fill.scale.set(0.0001, LS_H, 1);
      // 현판 (방 이름 고정): 국내관 단청 현판, 미국관 남색·금 테 간판
      const titleMat = new THREE.MeshBasicMaterial({ toneMapped: false });
      titleMat.map = id === 'us' ? usPlaqueTexture(ROOM_TITLE[id]) : plaqueTexture(ROOM_TITLE[id]);
      this.owned.push(titleMat, titleMat.map);
      const plaque = add(new THREE.Mesh(plaqueGeo, titleMat), d.plaque.x, d.plaque.y, d.plaque.z);
      plaque.rotation.x = d.plaque.tilt;
      // 창호 위 시세판 (TODO 091)
      const flowSignMat = new THREE.MeshBasicMaterial({ toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      let flowSignAspect = 2;
      const flowSign = flowSignPlacement(layout);
      if (flowSign) {
        const fsGeo = new THREE.PlaneGeometry(flowSign.w, flowSign.h);
        flowSignAspect = flowSign.w / flowSign.h;
        flowSignMat.map = flowSignTexture(null, flowSignAspect);
        const sign = add(new THREE.Mesh(fsGeo, flowSignMat), flowSign.x, flowSign.y, flowSign.z);
        sign.renderOrder = 2;
        this.owned.push(fsGeo);
      }
      this.owned.push(flowSignMat);
      // 차트 화면 2개 (틀은 꾸밈 덩어리에 들어 있음)
      const screens: RoomParts['screens'] = {
        index: { mat: new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), tex: null, pending: null },
        flow: { mat: new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), tex: null, pending: null },
      };
      for (const sid of ['index', 'flow'] as const) {
        const { w, h, x, y } = SCREEN_LAYOUT[sid];
        const screenGeo = new THREE.PlaneGeometry(w, h);
        add(new THREE.Mesh(screenGeo, screens[sid].mat), x, y, SCREEN_Z);
        this.owned.push(screenGeo, screens[sid].mat);
      }
      // 축포 (TODO 080, 082): 그 방 제단 앞 공중
      const fireworks = new TempleFireworks(dot, {
        x: ox,
        y: ix.y + 1.8,
        z: FW_Z + oz,
        spreadX: SCREEN_ROW_W / 2 - 6,
        spreadY: 1.4,
        spreadZ: 2.5,
        launchY: 0.2,
        squashZ: 0.7,
      });
      this.scene.add(fireworks.fx, fireworks.points);
      this.owned.push(fireworks);
      // 카메라 고개 들기 점: 지수 화면 틀 위 끝 (카드 아래), 현판 위 양 끝 (맨 위 줄 아래)
      const topY = ix.y + ix.h / 2 + SCREEN_FRAME_W;
      const pts: number[] = [];
      for (let k = 0; k <= FRAME_SAMPLES; k++) pts.push(ox + ix.x - ix.w / 2 - SCREEN_FRAME_W + ((ix.w + 2 * SCREEN_FRAME_W) * k) / FRAME_SAMPLES, topY, oz + SCREEN_Z + 0.07, 0);
      const pTopY = d.plaque.y + (PLAQUE_H / 2) * Math.cos(d.plaque.tilt);
      const pTopZ = d.plaque.z + (PLAQUE_H / 2) * Math.sin(d.plaque.tilt);
      for (const s of [-1, 1]) pts.push(ox + d.plaque.x + (s * PLAQUE_W) / 2, pTopY, oz + pTopZ, 1);
      return {
        id,
        ox,
        oz,
        screens,
        titleMat,
        flowSignMat,
        flowSignAspect,
        gaugeMat,
        gaugeFill,
        gaugeShown: 0,
        gaugeTarget: 0,
        gaugeLevel: 1,
        maxed: false,
        longFill,
        shortFill,
        fireworks,
        framePts: new Float32Array(pts),
        screenZ: SCREEN_Z + oz,
      };
    };
    this.rooms = { kr: makeRoom('kr'), us: makeRoom('us') };

    // 국내관 수급 알림판 둘 (TODO 111, 114): 틀 + 그림 판, 입구 쪽으로 돌려 세움. 개미를 가리면 둘 다 흐려짐
    {
      const { w, h, bottom, turn } = KR_NOTICE_SIZE;
      const frameGeo = noticeFrameGeometry(w, h, bottom);
      const faceGeo = new THREE.PlaneGeometry(w, h);
      faceGeo.translate(0, bottom + h / 2, 0.05);
      for (const p of KR_NOTICES) {
        const mat = this.noticeMats[p.id];
        addPropFade(mat, this.fadeU);
        for (const mesh of [new THREE.Mesh(frameGeo, litMat), new THREE.Mesh(faceGeo, mat)]) {
          mesh.position.set(p.x, 0, p.z);
          mesh.rotation.y = -p.side * (Math.PI / 2 - turn);
          this.scene.add(mesh);
        }
        this.owned.push(mat);
        this.setNoticeBoard(p.id, null);
      }
      this.owned.push(frameGeo, faceGeo);
    }

    // 미국관 정면 LED 시세 띠 (그림을 옆으로 흘림)
    {
      const led = usLedPlacement(layout);
      const ledTex = ledTickerTexture();
      ledTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      const texW = led.h * (LED_TEX_W / LED_TEX_H);
      ledTex.repeat.set(led.w / texW, 1);
      this.ledSpeed = LED_SPEED_M_S / texW;
      this.ledTex = ledTex;
      const ledGeo = new THREE.PlaneGeometry(led.w, led.h);
      const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
      const ledMesh = new THREE.Mesh(ledGeo, ledMat);
      ledMesh.position.set(led.x + ROOM_ORIGIN.us.x, led.y, led.z + ROOM_ORIGIN.us.z);
      this.scene.add(ledMesh);
      this.owned.push(ledGeo, ledMat, ledTex);
    }

    // 시세 전광판: 일주문 기둥 앞, 마당(−z)을 봄 (판을 y 축으로 반 바퀴 → 보는 사람 기준 왼쪽에서 오른쪽으로 글이 읽힘)
    const tickerGeo = new THREE.PlaneGeometry(TICKER_BOARD.w, TICKER_BOARD.h);
    this.ticker = new THREE.Mesh(tickerGeo, this.tickerMat);
    this.ticker.position.set(0, TICKER_BOARD.y, TICKER_BOARD.z);
    this.ticker.rotation.y = Math.PI;
    this.ticker.visible = false;
    this.scene.add(this.ticker);
    this.owned.push(tickerGeo, this.tickerMat);

    // 카메라: 들어가면 안 되는 상자 (방 둘 + 앞마당·회랑·갈림길)
    this.solids = templeSolids(WALL_FRONT_Z, ALTAR_FRONT_Z);
    const whole = [...this.solids.props, ...outsideFadeBoxes(), ...GATE_FADE];
    this.fadeGateIdx = whole.length / 6 - 1;
    this.fadeWallFrom = whole.length / 6;
    this.fadeBoxes = new Float32Array(whole.length + this.solids.walls.length);
    this.fadeBoxes.set(whole);
    this.fadeBoxes.set(this.solids.walls, whole.length);
    this.fadeGoal = new Float32Array(this.fadeBoxes.length / 6);
    this.fadeCur = new Float32Array(this.fadeBoxes.length / 6);

    // 내 발밑 표시
    const ringGeo = new THREE.RingGeometry(0.42, 0.55, 28);
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.owned.push(ringGeo, this.ringMat);

    // 순간이동 채움 고리 (발판 위에서만): 각도로 잘라 0→1 로 참
    const chargeGeo = new THREE.RingGeometry(0.95, 1.15, 48);
    chargeGeo.rotateX(-Math.PI / 2);
    const chargeMat = new THREE.ShaderMaterial({
      uniforms: { progress: this.chargeU, color: this.chargeColor },
      vertexShader: CHARGE_VERT,
      fragmentShader: CHARGE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.chargeRing = new THREE.Mesh(chargeGeo, chargeMat);
    this.chargeRing.visible = false;
    this.chargeRing.renderOrder = 3;
    this.scene.add(this.chargeRing);
    this.owned.push(chargeGeo, chargeMat);
    // 빛 기둥 (떠나는 곳·도착하는 곳): 미리 만들어 돌려 씀
    const pillarGeo = new THREE.CylinderGeometry(0.85, 1.05, TP_PILLAR_H, 20, 1, true);
    pillarGeo.translate(0, TP_PILLAR_H / 2, 0);
    this.owned.push(pillarGeo);
    for (let i = 0; i < TP_PILLARS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      const mesh = new THREE.Mesh(pillarGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.scene.add(mesh);
      this.pillars.push({ mesh, mat, age: TP_PILLAR_S });
      this.owned.push(mat);
    }

    // 아바타 몸통 (모두 InstancedMesh 하나)
    // 팔다리·더듬이 움직임은 셰이더에서 (TODO 084, templeAnt)
    this.bodyGeo = antBodyGeometry();
    this.antPoseAttr = new THREE.InstancedBufferAttribute(this.antPose, ANT_POSE_SIZE);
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
    this.shirts = new ShirtAtlas(this.shirtGeo, MAX_AVATARS);
    this.scene.add(this.shirts.mesh);
    // 이름표: 256×64 칸 32개 (보이는 이름표 NAME_MAX 30 + 여유), 1.7 m × 0.425 m
    this.names = new BillboardBatch({ cellW: 256, cellH: 64, cols: 8, rows: 4, w: 1.7, h: 0.425, capacity: 32 });
    // 말풍선: 128×128 칸 4개 (영·차·롱·숏), 0.8 m
    this.bubbles = new BillboardBatch({ cellW: 128, cellH: 128, cols: 4, rows: 1, w: 0.8, h: 0.8, capacity: MAX_AVATARS });
    this.bowTags = new BillboardBatch({ cellW: 256, cellH: 64, cols: 8, rows: 4, w: 1.2, h: 0.3, capacity: 32 });
    for (let c = 0; c < 4; c++) this.bubbles.drawCell(c, (ctx, x, y) => drawBubble(ctx, c, x, y));
    this.scene.add(this.names.mesh, this.bubbles.mesh, this.bowTags.mesh);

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
    const p = PALETTES[theme];
    const us = PALETTES_US[theme];
    this.pal = p;
    this.scene.background = this.hazeBg.setHex(p.sky.horizon);
    this.hazeFog.color.setHex(p.sky.horizon);
    this.hazeFog.near = p.fogNear;
    this.hazeFog.far = p.fogFar;
    this.scene.fog = this.hazeFog;
    paintBackdrop(this.backdrop, p.sky);
    paintSkyline(this.skyline, us.sky);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemi;
    this.sunLight.color.setHex(p.sun);
    this.sunLight.intensity = p.sunI;
    this.sunLight.position.set(...p.sunPos);
    this.glowMat.color.setHex(p.glow);
    this.glowMatUs.color.setHex(us.glow);
    this.lanterns.material = p.night ? this.lanternGlow : this.lanternLit;
    this.bulbs.material = p.night ? this.lanternGlow : this.lanternLit;
    this.halos.visible = p.night;
    this.smokeMat.color.setHex(p.smoke);
    this.smokeMat.opacity = p.smokeA;
    this.gaugeBgMat.color.setHex(p.gaugeBg);
    this.actionFx.setNight(p.night);
    this.fireIce.setNight(p.night);
    this.festival.setNight(p.night);
    if (this.festShown > 0) this.tintFestival();
    this.bowFw.setNight(p.night);
    this.pickets.setNight(p.night);
    this.ringMat.color.setHex(p.ring);
    this.fadeEl.style.background = p.night ? '#0b1020' : '#fffaf0';
    this.corridor.set(this.corridorList, p.night);
    for (const r of ROOM_IDS) {
      const room = this.rooms[r];
      room.fireworks.setNight(p.night);
      room.titleMat.color.setHex(r === 'us' ? us.plaque : p.plaque);
      for (const sc of Object.values(room.screens)) if (!sc.tex) sc.mat.color.setHex(p.screenOff);
    }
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
    this.skipSlowCheck();
  }

  /** 지표 회랑 판 목록·상태 (바뀔 때만 불림, 바뀐 판만 다시 그림) */
  setPanels(list: readonly CorridorPanelInput[]) {
    this.corridorList = list;
    this.corridor.set(list, this.pal.night);
  }

  /** 그림 한 번 올리는 멈칫은 기기 느림으로 치지 않음 (픽셀 비율을 괜히 낮추지 않게) */
  private skipSlowCheck() {
    this.frameSum = 0;
    this.frameCount = 0;
    this.frameWindow = 0;
    this.skipFrames = 2;
  }

  /** 창호 위 시세판 (TODO 091): 방마다. 내용이 바뀔 때만 불림 */
  setFlowBoard(room: RoomId, board: FlowBoard | null) {
    const r = this.rooms[room];
    const old = r.flowSignMat.map;
    r.flowSignMat.map = flowSignTexture(board, r.flowSignAspect);
    r.flowSignMat.needsUpdate = true;
    old?.dispose();
  }

  /** 국내관 수급 알림판 (TODO 111): 내용이 바뀔 때만 불림 */
  setNoticeBoard(id: NoticeId, data: NoticeBoardData | null) {
    const mat = this.noticeMats[id];
    const old = mat.map;
    mat.map = noticeBoardTexture(id, data, KR_NOTICE_SIZE.w / KR_NOTICE_SIZE.h, dayjs().format('YYYYMMDD'));
    mat.needsUpdate = true;
    old?.dispose();
    this.skipSlowCheck();
  }

  /** 내가 그 방에서 먼가 (그 방 화면은 가까이 올 때 올림) */
  private roomFar(r: RoomParts): boolean {
    return Math.hypot(this.self.x / 100 - r.ox, this.self.z / 100 - (r.oz + 6)) > ROOM_FAR_M;
  }

  /**
   * 차트 화면 그림 바꾸기 (바뀔 때만 불림): 같은 캔버스면 다시 올리기만.
   * 먼 방은 첫 그림만 바로 올리고, 그 뒤 바뀐 그림은 가까이 오거나 30초가 지나면 올림 (TODO 101 B)
   */
  setScreen(room: RoomId, id: TempleScreenId, canvas: HTMLCanvasElement) {
    const r = this.rooms[room];
    const sc = r.screens[id];
    if (sc.tex && this.selfId !== null && this.roomFar(r)) {
      sc.pending = canvas;
      return;
    }
    this.uploadScreen(sc, canvas);
  }

  private uploadScreen(sc: RoomParts['screens'][TempleScreenId], canvas: HTMLCanvasElement) {
    sc.pending = null;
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
    this.skipSlowCheck();
  }

  /** 미뤄 둔 화면 그림: 가까운 방이거나 30초가 지났으면 올림 (0.5초마다 봄, 할당 없음) */
  private flushScreens(dt: number) {
    this.pendingCheck += dt;
    if (this.pendingCheck < 0.5) return;
    const force = this.pendingCheck > 30;
    for (const r of ROOM_IDS) {
      const room = this.rooms[r];
      if (!force && this.roomFar(room)) continue;
      for (const sid of ['index', 'flow'] as const) {
        const sc = room.screens[sid];
        if (sc.pending) this.uploadScreen(sc, sc.pending);
      }
    }
    if (force || !this.roomFar(this.rooms.kr) || !this.roomFar(this.rooms.us)) this.pendingCheck = 0;
    else this.pendingCheck = Math.min(this.pendingCheck, 30.1) - 0;
  }

  /** 기도 게이지 0~1, 단계 1..3 (띠 색). 방마다 */
  setGauge(room: RoomId, fill: number, level = 1, maxed = false) {
    const r = this.rooms[room];
    r.gaugeTarget = clamp(fill, 0, 1);
    r.gaugeLevel = clamp(Math.round(level), 1, 3);
    r.maxed = maxed;
  }

  /** 롱·숏 전체 합계 (TODO 115): 두 방 제단 띠 + 갈림길 불과 얼음 */
  setLongShort(t: LongShortTotals) {
    const bar = longShortBar(t);
    this.lsGoal.long = bar.long / 100;
    this.lsGoal.short = bar.short / 100;
    this.fireIce.set(t.long, t.short, longShortMax(t));
  }

  /** 축포 (TODO 080): 1 = 2단계로, 2 = 3단계로, 3 = 3단계 달성. 그 방에서 */
  celebrate(room: RoomId, tier: number) {
    this.rooms[room].fireworks.celebrate(tier);
  }

  /** 지금 내가 선 구역 */
  get selfZone(): Zone {
    return this.zone;
  }

  /**
   * 작은 지도용 위치 (cm): out 에 [x, z] 씩, 나를 맨 앞에. 쓴 사람 수를 돌려줌 (할당 없음).
   * out 이 모자라면 들어가는 만큼만
   */
  mapDots(out: Float32Array): number {
    let n = 0;
    const cap = Math.floor(out.length / 2);
    if (this.selfId !== null && cap > 0) {
      out[0] = this.self.x;
      out[1] = this.self.z;
      n = 1;
    }
    for (const a of this.slots) {
      if (!a || a.id === this.selfId || n >= cap) continue;
      out[n * 2] = a.x * 100;
      out[n * 2 + 1] = a.z * 100;
      n += 1;
    }
    return n;
  }

  /**
   * 그 개미가 지금 선 구역 (TODO 101 D2 채팅 구역 표시). 나는 내 위치, 다른 사람은 지금 그려진(보간된) 위치.
   * 모르는 id 면 null
   */
  zoneOfPlayer(id: number): Zone | null {
    if (id === this.selfId) return zoneOf(this.self.x, this.self.z);
    const a = this.avatars.get(id);
    return a ? zoneOf(a.x * 100, a.z * 100) : null;
  }

  /**
   * 순간이동 (TODO 101 B5, 서버 tp 소식): 그 개미를 도착 자리(cm)로 바로 옮김 (미끄러지지 않게).
   * 떠난 곳·도착한 곳에 빛 기둥. 나면 북쪽을 보게 하고 카메라도 바로 옮김 + 화면이 잠깐 하얗다 돌아옴
   */
  teleport(id: number, to: TpDest, x: number, z: number) {
    const a = this.avatars.get(id);
    const color = PAD_COLORS[to];
    if (a) this.spawnPillar(a.x, a.z, color);
    this.spawnPillar(x / 100, z / 100, color);
    if (id === this.selfId) {
      this.self.x = x;
      this.self.z = z;
      this.self.facing = TP_ARRIVE_FACING;
      this.camYaw = TP_ARRIVE_FACING;
      this.snapCam = true;
      this.tpCharge = 0;
      this.tpSent = false;
      this.tpPad = -1;
      this.tpCount += 1;
      this.fade = Math.max(this.fade, 0.85);
      this.fadeTarget = 0;
      this.cb.onLocalMove(this.self.x, this.self.z, yawToByte(this.self.facing));
      this.updateZone(false);
    } else if (a) {
      const yaw = TP_ARRIVE_FACING;
      a.interp.reset(LONG_AGO, x, z, yaw);
      a.x = x / 100;
      a.z = z / 100;
      a.yaw = yaw;
    }
  }

  private spawnPillar(x: number, z: number, color: number) {
    const p = this.pillars[this.pillarNext];
    this.pillarNext = (this.pillarNext + 1) % this.pillars.length;
    p.age = 0;
    p.mat.color.setHex(color);
    p.mesh.position.set(x, 0, z);
    p.mesh.visible = true;
  }

  /** 빛 기둥·하얀 화면·발판 숨쉬기 (할당 없음) */
  private stepTeleportFx(t: number, dt: number) {
    for (const p of this.pillars) {
      if (!p.mesh.visible) continue;
      p.age += dt;
      const u = p.age / TP_PILLAR_S;
      if (u >= 1) {
        p.mesh.visible = false;
        continue;
      }
      p.mat.opacity = 0.75 * Math.pow(1 - u, 1.4) * Math.min(1, u * 8);
      const w = 0.7 + u * 0.6;
      p.mesh.scale.set(w, 0.6 + Math.min(1, u * 4) * 0.4, w);
    }
    // 하얀 화면: 요청 뒤 살짝 밝아지고, 도착하면 걷힘. 답이 없으면 1.5초 뒤 걷힘
    if (this.tpSent) {
      this.tpWait += dt;
      if (this.tpWait > 1.5) this.fadeTarget = 0;
    }
    const k = this.fadeTarget > this.fade ? 10 : 3.2;
    this.fade += (this.fadeTarget - this.fade) * Math.min(1, dt * k);
    if (this.fade < 0.003 && this.fadeTarget === 0) this.fade = 0;
    const shown = Math.round(this.fade * 100) / 100;
    if (shown !== this.fadeShown) {
      this.fadeShown = shown;
      this.fadeEl.style.opacity = String(shown);
    }
    const breathe = 0.82 + 0.18 * Math.sin(t * 0.0025);
    this.padMat.color.setScalar(this.pal.night ? breathe : breathe * 0.9);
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
        // 입장 화면 (TODO 101 B): 앞마당에서 서버가 준 방향(회랑 쪽)을 보고, 방향에 맞는 거리·높이로
        this.camYaw = this.self.facing;
        const v = this.portrait ? SPAWN_VIEW.portrait : SPAWN_VIEW.landscape;
        this.camDist = v.dist;
        this.camPitch = v.pitch;
        this.snapCam = true;
      }
    }
    this.ring.visible = true;
    this.tpPad = -1;
    this.tpCharge = 0;
    this.tpSent = false;
    this.updateZone(true);
  }

  addPlayer(p: TemplePlayer) {
    if (this.avatars.has(p.id)) this.removePlayer(p.id);
    if (this.avatars.size >= MAX_AVATARS) return;
    const self = p.id === this.selfId;
    const interp = new InterpBuffer();
    interp.reset(LONG_AGO, p.x, p.z, byteToYaw(p.yaw)); // 첫 소식이 오면 이 자리에서 걷기 시작
    const slot = this.slots.length;
    const a: Avatar = {
      id: p.id,
      slot,
      shirtCell: this.shirts.take(PLAIN_SHIRT),
      shirtLoaded: false,
      nameCanvas: nameCanvas(p.nick, self),
      nameCell: -1,
      bubbleCode: 0,
      bubbleOn: false,
      bubbleUntil: 0,
      drawY: 0,
      bobT: 0,
      jumpT: 0,
      jumpQueued: false,
      jumps: 0,
      longT: 0,
      shortT: 0,
      actions: 0,
      bowT: 0,
      bows: p.bows ?? 0,
      bowDoneUntil: 0,
      bowCell: -1,
      bowDrawn: -1,
      bowMoves: 0,
      sign: null,
      picket: null,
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
    this.loadShirt(a, p.shirt);
    if (p.sign) this.setSign(p.id, p.sign);
  }

  /**
   * 팻말 들기·바꾸기·내리기 (TODO 096). 한 세계가 된 뒤(TODO 101 B)로는 어디서나 그린다.
   * 그림은 심볼마다 한 번만 그려 같은 팻말끼리 함께 쓰고, 아무도 안 쓰면 버린다.
   */
  setSign(id: number, sign: string | null) {
    const a = this.avatars.get(id);
    if (!a) return;
    const next = sign;
    if (a.sign === next) return;
    this.dropPicket(a);
    if (!next) return;
    const { market, ticker } = splitSign(next);
    let mat: THREE.MeshBasicMaterial;
    try {
      mat = this.pickets.acquire(next, ticker, market);
    } catch (err) {
      console.error('팻말 그림을 그리지 못했습니다:', err);
      return;
    }
    const mesh = new THREE.Mesh(this.picketGeo, mat);
    mesh.userData.playerId = id;
    mesh.visible = false; // 다음 프레임에 자리를 잡고 보임
    a.sign = next;
    a.picket = mesh;
    this.scene.add(mesh);
  }

  /** 팻말 아래 가격 (TODO 104, 티커 → 가격). 그림 속 가격이 달라진 팻말만 다시 그림 */
  setSignPrices(prices: ReadonlyMap<string, PicketPrice>) {
    this.pickets.setPrices(prices);
  }

  /** 지금 보이는(카메라 PICKET_FAR_M 안) 팻말의 서로 다른 심볼 (TODO 104: 가격을 받을 종목) */
  signsInRange(): string[] {
    const out = new Set<string>();
    for (const a of this.slots) if (a?.sign && a.picket?.visible) out.add(a.sign);
    return [...out];
  }

  private dropPicket(a: Avatar) {
    if (a.picket) this.scene.remove(a.picket);
    if (a.sign) this.pickets.release(a.sign);
    a.picket = null;
    a.sign = null;
  }

  private loadShirt(a: Avatar, b64: string) {
    const img = new Image();
    img.onload = () => {
      if (this.avatars.get(a.id) !== a) return; // 그 사이 나감
      this.shirts.draw(a.shirtCell, img);
      a.shirtLoaded = true;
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
    this.dropPicket(a);
    this.shirts.give(a.shirtCell);
    a.shirtCell = -1;
    this.names.give(a.nameCell);
    a.nameCell = -1;
    if (a.bowCell >= 0) this.bowTags.give(a.bowCell);
    a.bowCell = -1;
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
    a.bubbleCode = code;
    a.bubbleOn = true;
    a.bubbleUntil = performance.now() + BUBBLE_MS;
    if (code <= 1) a.bobT = BOB_S;
    // 롱·숏 동작 (TODO 101 F): 다시 누르면 올라가는 자리로 되감음, 다른 쪽은 바로 끝냄
    if (code === SHOUT_LONG || code === SHOUT_SHORT) {
      const long = code === SHOUT_LONG;
      if (long) {
        a.longT = restartAction(a.longT);
        a.shortT = 0;
      } else {
        a.shortT = restartAction(a.shortT);
        a.longT = 0;
      }
      a.actions += 1;
      this.actionFx.spawn(long ? 'long' : 'short', a.x, a.z);
    }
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

  /**
   * 절 (TODO 109): 서버가 센 절 하나 (나 포함). 숙이는 동작 + 머리 위 수 +1.
   * done = 108번째: 수는 0 으로, 10초 동안 '108배 완료' + 그 개미 위 작은 축포
   */
  bow(id: number, done: boolean) {
    const a = this.avatars.get(id);
    if (!a) return;
    a.bowT = BOW_S;
    a.bowMoves += 1;
    if (done) {
      a.bows = 0;
      a.bowDoneUntil = performance.now() + BOW_DONE_SHOW_MS;
      if (!document.hidden) {
        this.bowFwArea.x = a.x;
        this.bowFwArea.z = a.z;
        this.bowFw.celebrateBow();
      }
    } else a.bows = Math.min(BOW_GOAL - 1, a.bows + 1);
  }

  /** 내 개미 자리 (m, 그려진 위치). 아직 없으면 null (TODO 109: 자동 절하기가 움직임을 알아챔) */
  selfPos(): { x: number; z: number } | null {
    const a = this.selfId === null ? undefined : this.avatars.get(this.selfId);
    return a ? { x: a.x, z: a.z } : null;
  }

  /** 키보드 (KeyW 등) */
  key(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clearInput() {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.stickHeldS = 0;
  }

  /** 조이스틱: x 오른쪽, y 앞 (−1~1) */
  setStick(x: number, y: number) {
    this.stick = { x, y };
  }

  /** 카메라 돌리기 (px) */
  look(dx: number, dy: number, sens = TOUCH_SENS) {
    this.stickHeldS = 0; // 손으로 돌리면 저절로 돌기를 멈추고 1.5초를 다시 셈
    this.camYaw += dx * sens;
    this.camPitch = clamp(this.camPitch + dy * sens, PITCH_MIN, PITCH_MAX);
  }

  zoom(delta: number) {
    this.camDist = clamp(this.camDist * (1 + delta), CAM_DIST_MIN, CAM_DIST_MAX);
  }

  /**
   * 화면을 눌렀을 때 (x·y = 장면 기준 px). 회랑 지표 판을 눌렀으면 그 판, 아니면 (팻말 위든) 영차.
   * slop: 빗나가도 잡아 주는 둘레 (휴대폰 손가락)
   */
  tap(x?: number, y?: number, slop = 0) {
    if (x !== undefined && y !== undefined && this.cb.onTapPanel) {
      const key = this.pickPanel(x, y, slop);
      if (key) {
        this.cb.onTapPanel(key);
        return;
      }
    }
    this.cb.onTapEmpty();
  }

  /** 그 자리(장면 기준 px)의 회랑 지표 판 key (30 m 안, 앞면만). slop > 0 이면 둘레 4곳도 봄 */
  pickPanel(x: number, y: number, slop = 0): string | null {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return null;
    const tries = slop > 0 ? [0, 0, slop, 0, -slop, 0, 0, slop, 0, -slop] : [0, 0];
    for (let i = 0; i < tries.length; i += 2) {
      this.pointerNdc.set(((x + tries[i]) / w) * 2 - 1, 1 - ((y + tries[i + 1]) / h) * 2);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hit = this.corridor.pick(this.raycaster);
      if (hit) return hit.key;
    }
    return null;
  }

  /** 휴대폰 덮개에서 온 누르기 (손가락 둘레까지 봄) */
  tapTouch(x: number, y: number) {
    this.tap(x, y, TOUCH_PICK_SLOP);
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
    if (!d && e.pointerType === 'mouse') {
      this.hoverPicket(e);
      return;
    }
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP) d.moved = true;
    if (d.moved) this.look(e.movementX, e.movementY, MOUSE_SENS);
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (!d.moved) {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.tap(e.clientX - r.left, e.clientY - r.top);
    }
  };

  /** 마우스가 회랑 지표 판 위면 손가락 모양 (누르면 지표 창이 열린다는 표시) */
  private hoverPicket(e: PointerEvent) {
    if (!this.cb.onTapPanel) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const on = this.pickPanel(e.clientX - r.left, e.clientY - r.top) !== null;
    if (on === this.hoverSign) return;
    this.hoverSign = on;
    this.renderer.domElement.style.cursor = on ? 'pointer' : '';
  }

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
    const c0 = performance.now();
    const rawMs = t - this.lastT;
    if (rawMs > 0 && rawMs < 250) this.perfFrameMs += (rawMs - this.perfFrameMs) * 0.05;
    const dt = Math.min(0.1, rawMs / 1000);
    this.lastT = t;
    this.adaptPixelRatio(rawMs);
    this.stepSelf(dt);
    this.updateAvatars(t, dt);
    this.updateCamera(dt);
    const p = this.pal;
    let flash = 0;
    const kr = this.rooms.kr;
    const us = this.rooms.us;
    this.festival.step(dt, kr.gaugeLevel >= 3 || us.gaugeLevel >= 3, kr.maxed || us.maxed, this.self.x / 100, this.self.z / 100);
    const fest = this.festival.strength;
    if (fest !== this.festShown) {
      this.festShown = fest;
      this.tintFestival();
    }
    const lk = Math.min(1, dt * 8);
    this.lsShown.long += (this.lsGoal.long - this.lsShown.long) * lk;
    this.lsShown.short += (this.lsGoal.short - this.lsShown.short) * lk;
    for (const id of ROOM_IDS) {
      const r = this.rooms[id];
      r.gaugeShown += (r.gaugeTarget - r.gaugeShown) * Math.min(1, dt * 4);
      const g = Math.max(0.0001, r.gaugeShown);
      r.gaugeFill.scale.x = GAUGE_W * g;
      r.gaugeFill.position.x = r.ox + (-GAUGE_W * (1 - g)) / 2;
      r.gaugeMat.color.setHex(r.gaugeLevel >= 3 ? p.gaugeTop : r.gaugeLevel === 2 ? p.gaugeHot : p.gauge);
      const lw = GAUGE_W * this.lsShown.long;
      const sw = GAUGE_W * this.lsShown.short;
      r.longFill.scale.x = Math.max(0.0001, lw);
      r.longFill.position.x = r.ox + (lw - GAUGE_W) / 2;
      r.shortFill.scale.x = Math.max(0.0001, sw);
      r.shortFill.position.x = r.ox + (GAUGE_W - sw) / 2;
      r.fireworks.step(dt);
      // 불빛은 내가 있는 쪽 방 축포만 장면을 밝힘
      if (!this.roomFar(r)) flash = Math.max(flash, r.fireworks.flash);
    }
    this.actionFx.step(dt);
    this.fireIce.step(dt, this.camera.position, this.self.x / 100, this.self.z / 100);
    this.bowFw.step(dt);
    flash = Math.max(flash, this.bowFw.flash * 0.5);
    this.stepTeleportFx(t, dt);
    this.flushScreens(dt);
    if (this.corridor.step(dt, this.camera.position)) this.skipSlowCheck();
    // 불꽃이 터지는 순간 건물·마당이 잠깐 밝아짐 (빛 세기만, 새 빛 없음)
    this.hemiLight.intensity = p.hemi * (1 + (p.night ? FLASH_LIGHT_NIGHT : FLASH_LIGHT_DAY) * flash) * (1 + 0.14 * fest);
    this.swayLanterns(t / 1000);
    this.updateSmoke(t / 1000);
    if (this.ledTex) this.ledTex.offset.x = (this.ledTex.offset.x + this.ledSpeed * dt) % 1;
    if (this.tickerScroll) {
      const u = this.tickerMat.uniforms;
      u.offset.value = (u.offset.value + TICKER_SPEED_PX * dt) % u.stripW.value;
    }
    this.renderer.render(this.scene, this.camera);
    this.perfCpuMs += (performance.now() - c0 - this.perfCpuMs) * 0.05;
    this.raf = requestAnimationFrame(this.loop);
  };

  /** 연등 살랑임: 매다는 점을 축으로 조금씩 흔들림 (행렬만, 할당 없음) */
  private swayLanterns(s: number) {
    const live = this.festival.lively;
    this.swayOne(this.lanterns, this.lanternSpots, s, 1 + live * 1.8);
    this.swayOne(this.bulbs, this.bulbSpots, s, 1 + live);
    if (live <= 0) return;
    // 축제 때만: 미국관 전구가 색색으로 반짝임 (끝나면 tintFestival 이 원래 색으로)
    for (let i = 0; i < this.bulbBase.length; i++) this.bulbs.setColorAt(i, twinkle(this.tintC, this.bulbBase[i], i, s, live));
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
  }

  /** 축제 세기가 바뀔 때만 (TODO 116): 안개·바탕·빛 색, 연등 빛 번짐. 세기 0 이면 원래 테마 그대로 */
  private tintFestival() {
    const p = this.pal;
    const f = this.festival;
    f.tintHaze(this.hazeBg, p.sky.horizon);
    f.tintHaze(this.hazeFog.color, p.sky.horizon);
    f.tintLights(this.hemiLight, this.sunLight, p.hemiSky, p.sun);
    this.haloMat.opacity = 0.22 + 0.2 * f.strength;
    this.haloMat.size = 2 + 0.9 * f.strength;
    if (f.strength > 0) return;
    for (let i = 0; i < this.bulbBase.length; i++) this.bulbs.setColorAt(i, this.bulbBase[i]);
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
  }

  private swayOne(im: THREE.InstancedMesh, spots: LanternSpot[], s: number, amp: number) {
    for (let i = 0; i < spots.length; i++) {
      const l = spots[i];
      this.euler.set(Math.sin(s * 0.9 + l.phase * 1.7) * 0.05 * amp, 0, Math.sin(s * 1.3 + l.phase) * 0.09 * amp);
      this.q.setFromEuler(this.euler);
      this.m4.compose(this.v3.set(l.x, l.y, l.z), this.q, this.one);
      im.setMatrixAt(i, this.m4);
    }
    im.instanceMatrix.needsUpdate = true;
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
      for (const id of ROOM_IDS) this.rooms[id].fireworks.setLite(true); // 느린 기기: 축포 불티 절반
      this.bowFw.setLite(true);
      this.festival.setLite();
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
    // 조이스틱만으로 걷는 시간 (TODO 095): 키보드(PC)를 누르고 있거나 멈추면 0
    const stickPower = Math.min(1, Math.hypot(this.stick.x, this.stick.y));
    if (speed >= 0.05 && stickPower > 0 && this.keys.size === 0) this.stickHeldS += dt;
    else this.stickHeldS = 0;
    if (speed < 0.05) {
      this.stepPad(dt, false);
      return;
    }
    const step = clampToBounds(this.self.x + mv.x * WALK_SPEED_CM_S * dt, this.self.z + mv.z * WALK_SPEED_CM_S * dt);
    const next = pushOut(step.x, step.z, this.obstacles); // 석탑·연못·범종각·석등 (내 화면에서만)
    this.self.x = next.x;
    this.self.z = next.z;
    const want = Math.atan2(mv.z, mv.x);
    const d = Math.atan2(Math.sin(want - this.self.facing), Math.cos(want - this.self.facing));
    this.self.facing += d * Math.min(1, dt * 12);
    // 1.5초 넘게 조이스틱으로 걸으면 카메라가 걷는 방향(개미 뒤)으로 천천히 돎. 카메라 쪽(뒤)으로 걸을 때는 안 돎
    this.camYaw = autoTurnYaw(this.camYaw, want, this.stickHeldS, stickPower, dt);
    const a = this.selfId !== null ? this.avatars.get(this.selfId) : undefined;
    if (a) a.walk += dt * WALK_LEG_RATE * speed;
    this.cb.onLocalMove(this.self.x, this.self.z, yawToByte(this.self.facing));
    this.stepPad(dt, true);
    this.updateZone(false);
  }

  /** 구역이 바뀌면 알림 (HUD 게이지·작은 지도) */
  private updateZone(force: boolean) {
    const z = zoneOf(this.self.x, this.self.z);
    if (z === this.zone && !force) return;
    this.zone = z;
    this.cb.onZone?.(z);
  }

  /**
   * 순간이동 발판 (TODO 101 B5): 발판 위에 가만히 TP_CHARGE_S 초 → 고리가 다 차면 요청 한 번.
   * 움직이면 다시 처음부터, 발판을 벗어나면 고리를 숨김
   */
  private stepPad(dt: number, moving: boolean) {
    const pad = padAt(this.self.x, this.self.z);
    if (pad !== this.tpPad) {
      this.tpPad = pad;
      this.tpCharge = 0;
      this.tpSent = false;
      if (pad >= 0) {
        const r = TP_PADS[pad].rect;
        this.chargeRing.position.set((r.x0 + r.x1) / 200, 0.07, (r.z0 + r.z1) / 200);
        this.chargeColor.value.setHex(PAD_COLORS[TP_PADS[pad].to]);
      }
    }
    if (pad < 0) {
      this.chargeRing.visible = false;
      return;
    }
    if (moving) {
      this.tpCharge = 0;
      this.tpSent = false;
    } else if (!this.tpSent) {
      this.tpCharge = Math.min(TP_CHARGE_S, this.tpCharge + dt);
      if (this.tpCharge >= TP_CHARGE_S && this.cb.onTeleport) {
        this.tpSent = true;
        this.tpWait = 0;
        this.fadeTarget = 0.35;
        this.cb.onTeleport(TP_PADS[pad].to);
      }
    }
    this.chargeU.value = this.tpCharge / TP_CHARGE_S;
    this.chargeRing.visible = this.tpCharge > 0 && !this.tpSent;
  }

  private updateAvatars(t: number, dt: number) {
    const renderT = this.clock.renderAt(t);
    this.bubbles.begin();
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
      // 롱·숏 동작 (TODO 101 F): 황소는 깡충, 곰은 숙이며 내려앉음 (셔츠도 같이)
      if (a.longT > 0) a.longT = Math.max(0, a.longT - dt);
      if (a.shortT > 0) a.shortT = Math.max(0, a.shortT - dt);
      if (a.bowT > 0) a.bowT = Math.max(0, a.bowT - dt);
      const longU = actionProgress(a.longT);
      const shortU = actionProgress(a.shortT);
      // 절 (TODO 109): 숏 동작 중이면 숏이 먼저 (writeAntPose 와 같음)
      const bowU = shortU > 0 ? 0 : bowProgress(a.bowT);
      y += bullHop(longU);
      const lean = actionLean(longU, shortU, bowU);
      const drop = actionDrop(shortU, bowU);
      // 걸음 세기: 이번 프레임에 움직였으면 1 쪽으로, 멈추면 0 쪽으로 (팔다리가 제자리로 내려옴)
      const goal = Math.hypot(a.x - px, a.z - pz) > 0.0005 ? 1 : 0;
      // 걸으면 절 동작은 바로 끝 (TODO 109: 자동 절하기도 움직이면 멈춤)
      if (goal === 1) a.bowT = 0;
      a.stride += (goal - a.stride) * Math.min(1, dt * 8);
      writeAntPose(this.antPose, a.slot, a.walk, a.stride, a.bobT, BOB_S, a.jumpT, JUMP_S, a.longT, a.shortT, a.bowT);
      const rot = Math.PI / 2 - a.yaw;
      this.q.setFromAxisAngle(this.up, rot);
      this.m4.compose(this.v3.set(a.x, y, a.z), this.q, this.one);
      this.bodies.setMatrixAt(a.slot, this.m4);
      const sh = shadowSize(y);
      this.m4.compose(this.v3.set(a.x, 0.01, a.z), this.q, this.v3b.set(sh, 1, sh));
      this.shadows.setMatrixAt(a.slot, this.m4);
      // 셔츠: 엉덩이 축으로 숙임·내려앉음 (셰이더 몸통과 같은 식). 개미 앞(+z)은 세상에서 (sin rot, cos rot)
      const arm = SHIRT_Y - ACTION_LEAN_PIVOT_Y;
      const fwd = Math.sin(lean) * arm;
      this.shirtEuler.set(lean, rot, 0, 'YXZ');
      this.q.setFromEuler(this.shirtEuler);
      this.m4.compose(this.v3.set(a.x + Math.sin(rot) * fwd, y + ACTION_LEAN_PIVOT_Y - drop + Math.cos(lean) * arm, a.z + Math.cos(rot) * fwd), this.q, this.one);
      this.shirts.set(a.slot, this.m4, a.shirtCell);
      a.drawY = y;
      if (a.picket) {
        // 팻말: 늘 카메라를 보게 세로축으로만 돌리고(앞면만 보임), 개미 뒤로 조금 밀어 막대가 머리 뒤로 지나가게. 멀면 숨김
        const cam = this.camera.position;
        const dx = cam.x - a.x;
        const dz = cam.z - a.z;
        const dist = Math.hypot(dx, dz);
        a.picket.visible = dist < PICKET_FAR_M;
        if (a.picket.visible) {
          const k = dist > 1e-3 ? PICKET_BACK / dist : 0;
          a.picket.position.set(a.x - dx * k, y + PICKET_CENTER_Y, a.z - dz * k);
          a.picket.rotation.y = Math.atan2(dx, dz);
        }
      }
      if (a.bubbleOn) {
        if (t >= a.bubbleUntil) a.bubbleOn = false;
        else this.bubbles.push(a.x, y + (a.picket ? BUBBLE_Y_SIGN : BUBBLE_Y) + (1 - (a.bubbleUntil - t) / BUBBLE_MS) * 0.3, a.z, a.bubbleCode);
      }
      if (a.id === this.selfId) this.ring.position.set(a.x, 0.02, a.z);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    this.antPoseAttr.needsUpdate = true;
    this.shirts.end(this.slots.length);
    this.bubbles.end();
    this.pickNames();
  }

  /** 이름표: 카메라에서 NAME_FAR_M 안의 가장 가까운 NAME_MAX 명만 (내 이름표는 늘) */
  private pickNames() {
    const cam = this.camera.position;
    const n = this.slots.length;
    for (let i = 0; i < n; i++) {
      const a = this.slots[i];
      if (!a) {
        this.nameD2[i] = Infinity;
        continue;
      }
      const dx = a.x - cam.x;
      const dz = a.z - cam.z;
      this.nameD2[i] = a.id === this.selfId ? 0 : dx * dx + dz * dz;
    }
    this.namesShown = pickNearest(this.nameD2, n, NAME_MAX, NAME_FAR_M * NAME_FAR_M, this.nameOn);
    // 안 보이게 된 이름표의 칸을 먼저 돌려주고, 새로 보이는 이름표에 칸을 빌려 그림
    for (let i = 0; i < n; i++) {
      const a = this.slots[i];
      if (a && this.nameOn[i] === 0 && a.nameCell >= 0) {
        this.names.give(a.nameCell);
        a.nameCell = -1;
      }
    }
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = this.slots[i];
      if (!a || this.nameOn[i] === 0) continue;
      if (a.nameCell < 0) {
        a.nameCell = this.names.take();
        if (a.nameCell < 0) continue;
        const src = a.nameCanvas;
        this.names.drawCell(a.nameCell, (ctx, x, y) => ctx.drawImage(src, x, y));
      }
      this.nameOrder[k++] = i;
    }
    // 먼 이름표부터 (반투명 바탕이 겹쳐도 가까운 것이 위)
    sortFarFirst(this.nameOrder, k, this.nameD2);
    this.names.begin();
    for (let j = 0; j < k; j++) {
      const a = this.slots[this.nameOrder[j]];
      if (a) this.names.push(a.x, a.drawY + NAME_Y, a.z, a.nameCell);
    }
    this.names.end();
    this.pickBowTags(k);
  }

  /**
   * 머리 위 절 표 (TODO 109): 이름표가 보이는 개미 중 절 수가 있거나 막 마친 개미만. 값이 바뀔 때만 칸을 다시 그림.
   * nameOrder 앞 k 개 (먼 것부터) 를 그대로 씀
   */
  private pickBowTags(k: number) {
    const now = performance.now();
    const n = this.slots.length;
    for (let i = 0; i < n; i++) {
      const a = this.slots[i];
      if (!a || a.bowCell < 0) continue;
      const want = a.bowDoneUntil > now ? BOW_TAG_DONE : a.bows;
      if (this.nameOn[i] === 0 || want <= 0) {
        this.bowTags.give(a.bowCell);
        a.bowCell = -1;
        a.bowDrawn = -1;
      }
    }
    this.bowTags.begin();
    for (let j = 0; j < k; j++) {
      const a = this.slots[this.nameOrder[j]];
      if (!a) continue;
      const want = a.bowDoneUntil > now ? BOW_TAG_DONE : a.bows;
      if (want <= 0) continue;
      if (a.bowCell < 0) {
        a.bowCell = this.bowTags.take();
        if (a.bowCell < 0) continue;
        a.bowDrawn = -1;
      }
      if (a.bowDrawn !== want) {
        const text = bowTagText(a.bows, a.bowDoneUntil, now);
        if (!text) continue;
        this.bowTags.drawCell(a.bowCell, (ctx, x, y) => drawBowTag(ctx, text, want === BOW_TAG_DONE, x, y));
        a.bowDrawn = want;
      }
      this.bowTags.push(a.x, a.drawY + (a.picket ? BOW_TAG_Y_SIGN : BOW_TAG_Y), a.z, a.bowCell);
    }
    this.bowTags.end();
  }

  /**
   * 3인칭 카메라 (TODO 074):
   * 1) 화면 쪽을 보며 다가가면 팔을 NEAR_DIST 까지 늘림. 사용자 확대에 비례해 줄어 확대하면 가까워짐 (TODO 089, nearReach)
   * 2) 가림 (TODO 106): 벽·건물은 카메라를 당기지 않음 (사용자가 맞춘 거리 그대로). 개미 머리 → 카메라 선을 가리는 벽은
   *    그 선 둘레 창(WALL_FADE_PAD)만 흐려지고, 기둥·석등 같은 가는 소품은 통째로 흐려짐 (fadeTargets → packFade).
   *    팔은 세계 바깥 울타리(CAMERA_BOUNDS)에서만 당김 (당길 때 바로, 풀릴 때 천천히: stepArm)
   * 3) 고개 들기: 지수 화면 위 끝은 게이지 카드 아래, 현판은 맨 위 줄 아래에 오도록 위를 봄. 단 개미 발은 화면 아래 1/3 위에 남김 (TODO 076)
   */
  private updateCamera(dt: number) {
    const sx = this.self.x / 100;
    const sz = this.self.z / 100;
    const fx = Math.cos(this.camYaw);
    const fz = Math.sin(this.camYaw);
    // 방 안에서만 화면 쪽으로 고개를 듦 (TODO 101 B: 회랑·마당은 보통 카메라)
    const roomId = roomOfZone(this.zone);
    const room = roomId ? this.rooms[roomId] : null;
    const facing = room ? smoothstep(0.2, 0.7, -fz) : 0; // 화면(−z) 쪽을 보는 정도
    const near = room ? smoothstep(NEAR_FROM, NEAR_TO, sz - room.screenZ) * facing : 0;
    const reach = this.portrait ? NEAR_DIST.portrait : NEAR_DIST.landscape;
    const defDist = this.portrait ? SPAWN_VIEW.portrait.dist : SPAWN_VIEW.landscape.dist; // 기본 확대: 이때 팔은 예전과 같음
    const dist = nearReach(this.camDist, reach, near, defDist, NEAR_DIST_MIN, CAM_DIST_MAX);
    const pitch = this.camPitch;
    const flat = dist * Math.cos(pitch);
    this.camWant.set(sx - fx * flat, PIVOT_Y + dist * Math.sin(pitch), sz - fz * flat);
    const pos = this.camera.position;
    if (this.snapCam) pos.copy(this.camWant);
    else pos.lerp(this.camWant, Math.min(1, dt * 8));
    // 바깥 울타리만 팔을 당김 (TODO 106: 벽·건물은 당기지 않고 흐려짐). 당길 때는 바로, 풀릴 때는 stepArm 이 천천히
    const ax = pos.x - sx;
    const ay = pos.y - PIVOT_Y;
    const az = pos.z - sz;
    const len = Math.hypot(ax, ay, az);
    const t = insideT(sx, PIVOT_Y, sz, pos.x, pos.y, pos.z, CAMERA_BOUNDS);
    const allowed = t < 1 ? t * len : Infinity;
    if (this.snapCam) {
      this.arm.limit = allowed;
      this.arm.hold = 0;
    }
    const armLen = stepArm(this.arm, len, allowed, dt);
    if (armLen < len && len > 1e-6) {
      const k = armLen / len;
      pos.set(sx + ax * k, PIVOT_Y + ay * k, sz + az * k);
    }
    // 개미를 가리는 소품은 통째로, 벽은 선 둘레 창만 흐리게 (TODO 106)
    fadeTargets(sx, PIVOT_Y, sz, pos.x, pos.y, pos.z, this.fadeBoxes, 0.05, this.fadeGoal);
    // 카메라가 일주문 밑·문 밖이면 문 윗부분을 통째로 (입장 화면 위 처마 띠, TODO 108)
    if (gateOverhead(pos.x, pos.z, GATE_FADE)) this.fadeGoal[this.fadeGateIdx] = 1;
    if (this.snapCam) this.fadeCur.set(this.fadeGoal);
    else stepFade(this.fadeCur, this.fadeGoal, dt);
    segmentWindow(sx, PIVOT_Y, sz, pos.x, pos.y, pos.z, WALL_FADE_PAD, this.fadeWinLo, this.fadeWinHi);
    packFade(this.fadeCur, this.fadeBoxes, this.fadeU.uFadeLo.value, this.fadeU.uFadeHi.value, this.fadeU.uFadeAmt.value, this.fadeWallFrom, this.fadeWinLo, this.fadeWinHi);

    // 바라보는 점의 높이: 기본(개미 앞 AHEAD m, 높이 PIVOT_Y + lookLift) → 필요하면 위로
    const tx = sx + fx * AHEAD;
    const tz = sz + fz * AHEAD;
    const hT = Math.max(0.5, (tx - pos.x) * fx + (tz - pos.z) * fz);
    let tilt = (PIVOT_Y + this.lookLift - pos.y) / hT;
    if (room && facing > 0) {
      let need = -Infinity;
      const P = room.framePts;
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
    this.ndcCard = clamp(1 - (2 * (this.portrait ? HUD_CARD_PORTRAIT_PX : HUD_CARD_PX)) / h, 0.1, 0.9);
    this.ndcRow = clamp(1 - (2 * HUD_ROW_PX) / h, this.ndcCard, 0.95);
    this.camera.updateProjectionMatrix();
  }

  /** 시험용: 카메라 자리·바라보는 점과 주요 점의 화면 위치 (NDC, 위 +1) */
  cameraView() {
    const ndc = (x: number, y: number, z: number) => {
      const p = new THREE.Vector3(x, y, z).project(this.camera);
      return { x: +p.x.toFixed(3), y: +p.y.toFixed(3), front: p.z < 1 };
    };
    // 내가 선 방 (방 밖이면 국내관) 기준
    const room = this.rooms[roomOfZone(this.zone) ?? 'kr'];
    const P = room.framePts;
    const ox = room.ox;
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
      rowLeft: ndc(ox + ix.x - ix.w / 2 - SCREEN_FRAME_W, ix.y, room.screenZ),
      rowRight: ndc(ox + fl.x + fl.w / 2 + SCREEN_FRAME_W, fl.y, room.screenZ),
      gauge: ndc(ox, GAUGE_Y, room.oz + ALTAR_FRONT_Z),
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

  /** 시험용: 그 사람 팻말 판 가운데의 화면 좌표 (px, 장면 기준). 팻말이 없거나 화면 밖이면 null */
  screenOfSign(id: number): { x: number; y: number } | null {
    const a = this.avatars.get(id);
    if (!a?.picket?.visible) return null;
    const p = a.picket.position.clone();
    p.y = a.picket.position.y - PICKET_CENTER_Y + PICKET_TOP_Y - (PICKET_H * (1 - PICKET_BOARD_UV)) / 2;
    p.project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    return { x: ((p.x + 1) / 2) * this.container.clientWidth, y: ((1 - p.y) / 2) * this.container.clientHeight };
  }

  /** 시험용: 회랑 판 가운데의 화면 좌표 (px, 장면 기준). 판이 없거나 화면 밖이면 null */
  screenOfPanel(key: string): { x: number; y: number } | null {
    const i = this.corridor.slotOf(key);
    const s = PANEL_SLOTS[i];
    if (!s) return null;
    const p = new THREE.Vector3(s.x, s.y, s.z).project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    return { x: ((p.x + 1) / 2) * this.container.clientWidth, y: ((1 - p.y) / 2) * this.container.clientHeight };
  }

  /** 시험용 (개발 서버에서만 window.__temple 로 노출): 그리는 횟수·픽셀 비율·아바타 상태 */
  stats() {
    return {
      zone: this.zone,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      frameMs: +this.perfFrameMs.toFixed(1),
      cpuMs: +this.perfCpuMs.toFixed(2),
      names: this.namesShown,
      batches: { shirtUploads: this.shirts.uploads, nameUploads: this.names.uploads, nameCellsFree: this.names.free, bubbles: this.bubbles.shown },
      avatars: this.slots.length,
      screenUploads: this.screenUploads,
      ticker: { shown: this.ticker.visible, scroll: this.tickerScroll, uploads: this.tickerUploads, offset: Math.round(this.tickerMat.uniforms.offset.value), stripW: this.tickerMat.uniforms.stripW.value, rows: this.tickerMat.uniforms.rows.value },
      screens: Object.fromEntries(
        ROOM_IDS.map((id) => {
          const sc = this.rooms[id].screens;
          return [id, { index: sc.index.tex !== null, flow: sc.flow.tex !== null, pending: (sc.index.pending ? 1 : 0) + (sc.flow.pending ? 1 : 0) }];
        })
      ),
      pixelRatio: this.renderer.getPixelRatio(),
      gauge: Object.fromEntries(ROOM_IDS.map((id) => [id, { fill: Math.round(this.rooms[id].gaugeTarget * 100) / 100, level: this.rooms[id].gaugeLevel }])),
      festival: +this.festival.strength.toFixed(2),
      longShort: { long: +this.lsShown.long.toFixed(3), short: +this.lsShown.short.toFixed(3), fireIce: this.fireIce.state },
      fireworks: Object.fromEntries(ROOM_IDS.map((id) => [id, this.rooms[id].fireworks.active])),
      tp: { pad: this.tpPad, charge: Math.round(this.tpCharge * 100) / 100, sent: this.tpSent, count: this.tpCount, fade: Math.round(this.fade * 100) / 100, pillars: this.pillars.filter((q) => q.mesh.visible).length },
      self: { x: Math.round(this.self.x), z: Math.round(this.self.z), facing: +this.self.facing.toFixed(3), camYaw: +this.camYaw.toFixed(3) },
      actionFx: { active: this.actionFx.active, spawned: this.actionFx.spawned },
      interpDelay: Math.round(this.clock.delay),
      selfId: this.selfId,
      players: [...this.avatars.values()].map((a) => ({
        id: a.id,
        x: Math.round(a.x * 100),
        z: Math.round(a.z * 100),
        bubble: a.bubbleOn,
        jumping: a.jumpT > 0,
        jumps: a.jumps,
        action: a.longT > 0 ? 'long' : a.shortT > 0 ? 'short' : null,
        actions: a.actions,
        shirtLoaded: a.shirtLoaded,
        nameShown: a.nameCell >= 0,
        sign: a.sign,
        picketShown: a.picket?.visible ?? false,
      })),
      picketTextures: this.pickets.size,
      corridor: this.corridor.stats(),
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
    this.shirts.dispose();
    this.names.dispose();
    this.bubbles.dispose();
    this.bowTags.dispose();
    this.pickets.dispose();
    this.picketGeo.dispose();
    this.corridor.dispose();
    for (const id of ROOM_IDS) {
      const r = this.rooms[id];
      r.screens.index.tex?.dispose();
      r.screens.flow.tex?.dispose();
      r.flowSignMat.map?.dispose();
    }
    for (const p of KR_NOTICES) this.noticeMats[p.id].map?.dispose();
    this.fadeEl.remove();
    this.tickerTex?.dispose();
    this.owned.forEach((o) => o.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }
}
