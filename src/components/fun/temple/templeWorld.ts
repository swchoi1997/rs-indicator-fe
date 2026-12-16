// 주식 기도원 세계 배치 (TODO 101 B, 넓힘 TODO 103 B안 140 × 130 m): 일주문 → 앞마당(입장) → 지표 회랑 → 갈림길 → 국내관(서) · 미국관(동).
// 서버와 같은 값 (cm): 실시간 서버 rs-indicator/realtime/src/rules.rs 의 "세계 배치" 와 똑같아야 한다 (시험이 비교).
// 화면에만 있는 값 (m): 걷는 범위의 벽(내 개미 부딪힘), 카메라 상자, 회랑 기둥·지표 판 자리, 앞마당 소품 자리.
// three·DOM 없는 순수 모듈 (시험에서 바로 부름). x 는 동쪽으로, −z 가 북쪽(제단 쪽).

// ───────── 서버와 같은 값 (cm, 모서리 포함) ─────────
/** 축에 나란한 네모 (cm). x0..=x1, z0..=z1 (가장자리도 안) */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 });

/** 서버가 위치를 자르는 범위 (140 m × 130 m) */
export const WORLD = rect(-7000, 7000, -5000, 8000);
/** 국내관 (예전 광장 크기 28 m × 34 m) */
export const KR_ROOM = rect(-5400, -2600, -4000, -600);
/** 미국관 */
export const US_ROOM = rect(2600, 5400, -4000, -600);
/** 갈림길: 두 방(+양옆 정원) 앞(남쪽)을 가로지르는 띠 (16 m) */
export const CROSS = rect(-6200, 6200, -600, 1000);
/** 지표 회랑 (20 m × 40 m) */
export const CORRIDOR = rect(-1000, 1000, 1000, 5000);
/** 앞마당 (80 m × 30 m, 입장 자리, 일주문은 z 8000) */
export const YARD = rect(-4000, 4000, 5000, 8000);

export const X_MIN = WORLD.x0;
export const X_MAX = WORLD.x1;
export const Z_MIN = WORLD.z0;
export const Z_MAX = WORLD.z1;
/** 입장 자리: z, x 는 id 로 −800..800 에 흩어짐 (서버 spawn_x) */
export const SPAWN_Z = 7500;
export const SPAWN_X_HALF = 800;
/** 북쪽(−z)을 봄 */
export const SPAWN_YAW = 192;

export function rectContains(r: Rect, x: number, z: number, margin = 0): boolean {
  return x >= r.x0 - margin && x <= r.x1 + margin && z >= r.z0 - margin && z <= r.z1 + margin;
}

/** 구역 (서버 zone_of 와 같은 순서): 방 → 앞마당 → 나머지는 모두 회랑 (갈림길·벽 밖 땅 포함) */
export type Zone = 'kr_room' | 'us_room' | 'corridor' | 'yard';

export function zoneOf(x: number, z: number): Zone {
  if (rectContains(KR_ROOM, x, z)) return 'kr_room';
  if (rectContains(US_ROOM, x, z)) return 'us_room';
  if (rectContains(YARD, x, z)) return 'yard';
  return 'corridor';
}

/** 기도 게이지가 있는 방. 프레임의 room 바이트: 0 = 국내관, 1 = 미국관 */
export type RoomId = 'kr' | 'us';
export const ROOM_IDS: readonly RoomId[] = ['kr', 'us'];
export const ROOM_KR = 0;
export const ROOM_US = 1;

export function roomFromByte(b: number): RoomId | null {
  return b === ROOM_KR ? 'kr' : b === ROOM_US ? 'us' : null;
}

export function roomOfZone(zone: Zone): RoomId | null {
  return zone === 'kr_room' ? 'kr' : zone === 'us_room' ? 'us' : null;
}

export const ROOM_LABEL: Record<RoomId, string> = { kr: '국내관', us: '미국관' };
export const ZONE_LABEL: Record<Zone, string> = { kr_room: '국내관', us_room: '미국관', corridor: '회랑', yard: '앞마당' };

// ── 순간이동 (서버 TP_PADS 와 같은 순서) ──
export type TpDest = 'kr_room' | 'us_room' | 'cross' | 'yard';
export const TP_DESTS: readonly TpDest[] = ['kr_room', 'us_room', 'cross', 'yard'];

export interface TpPad {
  rect: Rect;
  to: TpDest;
  /** 발판 옆 표지 글 */
  label: string;
  /** 표지 판이 보는 방향 (+x, −x, +z, −z) */
  face: 'x+' | 'x-' | 'z+' | 'z-';
}

export const TP_PADS: readonly TpPad[] = [
  // 앞마당 셋: 입장 자리 북쪽 가운데 한 줄 (TODO 110)
  { rect: rect(-500, -300, 7100, 7300), to: 'kr_room', label: '국내관', face: 'z+' },
  { rect: rect(300, 500, 7100, 7300), to: 'us_room', label: '미국관', face: 'z+' },
  { rect: rect(-100, 100, 7100, 7300), to: 'cross', label: '갈림길', face: 'z+' },
  // 돌아가는 발판
  { rect: rect(-5200, -5000, -1200, -1000), to: 'yard', label: '앞마당으로', face: 'x+' },
  { rect: rect(5000, 5200, -1200, -1000), to: 'yard', label: '앞마당으로', face: 'x-' },
  { rect: rect(1100, 1300, 200, 400), to: 'yard', label: '앞마당으로', face: 'z+' },
];
/** 서버는 발판 네모를 사방 50 cm 넓혀 받아들임 */
export const TP_PAD_MARGIN_CM = 50;
export const TP_COOLDOWN_S = 3;
/** 도착 자리 (cm) */
export const TP_ARRIVE: Record<TpDest, readonly [number, number]> = {
  kr_room: [-4000, -1200],
  us_room: [4000, -1200],
  cross: [0, 200],
  yard: [0, 6800],
};

export function isTpDest(v: unknown): v is TpDest {
  return v === 'kr_room' || v === 'us_room' || v === 'cross' || v === 'yard';
}

/** (x, z) cm 에 있는 발판 번호 (margin cm 만큼 넓혀 봄), 없으면 −1 */
export function padAt(x: number, z: number, margin = 0): number {
  for (let i = 0; i < TP_PADS.length; i++) if (rectContains(TP_PADS[i].rect, x, z, margin)) return i;
  return -1;
}

/** 서버 tp_pad_ok 와 같음: 그 목적지로 가는 발판 위 (50 cm 여유 포함) */
export function tpPadOk(x: number, z: number, to: TpDest): boolean {
  return TP_PADS.some((p) => p.to === to && rectContains(p.rect, x, z, TP_PAD_MARGIN_CM));
}

/** 발판 위에 가만히 서 있어야 하는 시간 (초, 화면에서만) */
export const TP_CHARGE_S = 1;
/** 도착하면 바라보는 방향 θ: 모두 북쪽(−z, 화면·회랑 쪽) */
export const TP_ARRIVE_FACING = -Math.PI / 2;

// ───────── 화면에만 있는 값 (m) ─────────
const m = (cm: number) => cm / 100;

/**
 * 방 자리: 예전 사원(대웅전 앞 광장, 가운데 x 0, 제단 앞 z −6 ~ 마당 z 28)을 이만큼 옮겨 놓음.
 * 방 네모 x ±14 / z −6..28 이 그대로 KR_ROOM·US_ROOM 이 된다
 */
export const ROOM_ORIGIN: Record<RoomId, { x: number; z: number }> = {
  kr: { x: m(KR_ROOM.x0 + KR_ROOM.x1) / 2, z: m(KR_ROOM.z0) + 6 },
  us: { x: m(US_ROOM.x0 + US_ROOM.x1) / 2, z: m(US_ROOM.z0) + 6 },
};
/** 방 앞뜰 (예전 마루 끝 z 19.5 ~ 방 끝 z 28, 방 기준): 담 가운데 x (방 기준 ±) */
export const FORECOURT = { z0: 18.2, z1: 28, wallX: 14.65 } as const;

/** 앞뜰 담 두께 반 (FORECOURT.wallX ± 0.35: 방 꾸밈의 담, 카메라 상자 14.3..15.0 과 같음) */
export const FORECOURT_WALL_HALF = 0.35;

// 방 양옆 정원 (TODO 103): 방 남쪽(앞뜰 옆) 8 m × 9 m, 갈림길에서 걸어 들어감. 북쪽·바깥쪽은 낮은 돌담, 방 쪽은 앞뜰 담.
// 서버에는 그냥 회랑 구역 땅. 미국관 안쪽(서쪽) 정원에 자유의 여신상
export const GARDEN_W_CM = 800;
export const GARDEN_D_CM = 900;
export interface Garden {
  room: RoomId;
  /** 두 방 사이 쪽 (x 0 쪽) 정원이면 true */
  inner: boolean;
  rect: Rect;
}
export const GARDENS: readonly Garden[] = ROOM_IDS.flatMap((room): Garden[] => {
  const r = room === 'kr' ? KR_ROOM : US_ROOM;
  const z0 = r.z1 - GARDEN_D_CM;
  const west = rect(r.x0 - GARDEN_W_CM, r.x0, z0, r.z1);
  const east = rect(r.x1, r.x1 + GARDEN_W_CM, z0, r.z1);
  return [
    { room, inner: room === 'us', rect: west },
    { room, inner: room === 'kr', rect: east },
  ];
});

/** 자유의 여신상 (TODO 103, 미국관 안쪽 정원): 받침 가운데 (세계 m), 받침 반폭, 횃불 끝까지 높이. 남쪽(길 쪽)을 봄 */
export const LIBERTY = { x: m(US_ROOM.x0 - GARDEN_W_CM) + 3.5, z: m(US_ROOM.z1) - 4.5, base: 1.4, h: 11.5 } as const;

// 지표 회랑 (TODO 101 B → 103): 폭 20 m. 기둥은 양옆 흰 벽에 붙은 벽기둥(판 사이), 가운데는 하늘이 보이는 빈 마당.
// 지붕은 벽에서 안쪽으로 내민 외쪽 기와지붕(처마 밑 연등천장)만 양옆에
export const COR = {
  x: m(CORRIDOR.x1),
  z0: m(CORRIDOR.z0),
  z1: m(CORRIDOR.z1),
  /** 벽 가운데 x (±), 두께 */
  wallX: m(CORRIDOR.x1) + 0.2,
  wallT: 0.24,
  /** 벽 위 끝 높이 */
  wallTop: 6.0,
  /** 벽기둥 x (±, 벽 안쪽 면에 붙음), 반지름 */
  pillarX: m(CORRIDOR.x1) + 0.08 - 0.32,
  pillarR: 0.3,
  /** 벽기둥 머리·내민 보 높이 */
  beamY: 4.6,
  /** 안쪽 처마 끝 x (±)·높이, 바깥 처마 끝 x·높이, 용마루 x·높이 */
  eaveIn: m(CORRIDOR.x1) - 3.4,
  eaveY: 5.2,
  eaveOut: m(CORRIDOR.x1) + 1.4,
  eaveOutY: 5.9,
  ridgeX: m(CORRIDOR.x1) + 0.5,
  ridgeY: 6.9,
} as const;
/** 회랑 벽기둥 z (8칸) */
export const COR_PILLAR_Z: readonly number[] = Array.from({ length: 9 }, (_, k) => COR.z0 + 0.4 + (k * (COR.z1 - COR.z0 - 0.8)) / 8);

/** 지표 판 자리: 양쪽 벽에 8개씩 16개, 벽기둥 사이 가운데. nx = 판 앞면이 보는 x 방향 */
export interface PanelSlot {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  nx: 1 | -1;
}
/** 판 크기 (m): 넓은 회랑 가운데(약 9 m)에서도 읽히게 2.56 × 1.6 → 3.2 × 2.0 (TODO 103, 그림 비율 512:320 그대로) */
export const PANEL_W = 3.2;
/** 판 가운데 높이 (m): 아래 끝 1.55 m, 위 분류 표지는 보 아래 */
export const PANEL_Y = 2.55;
export const PANEL_H = 2.0;
export const PANEL_SLOTS: readonly PanelSlot[] = [-1, 1].flatMap((s) =>
  COR_PILLAR_Z.slice(0, -1).map((z, k): PanelSlot => {
    const zc = (z + COR_PILLAR_Z[k + 1]) / 2;
    return { x: s * (COR.wallX - COR.wallT / 2 - 0.06), y: PANEL_Y, z: zc, w: PANEL_W, h: PANEL_H, nx: s > 0 ? -1 : 1 };
  }),
);

// 갈림길 (방 앞 띠, 16 m): 남쪽 돌담(회랑 입구만 열림), 두 방 안쪽 정원 사이 북쪽 돌담, 양 끝 담
export const CROSS_M = { x: m(CROSS.x1), z0: m(CROSS.z0), z1: m(CROSS.z1) } as const;
/** 두 방 사이 북쪽 담 (안쪽 정원 바깥 끝까지) */
export const CROSS_NORTH_WALL_X = m(US_ROOM.x0 - GARDEN_W_CM);
/** 갈림길 이정표 (두 방 사이 담 앞) */
export const SIGNPOST = { x: 0, z: m(CROSS.z0) + 0.9 } as const;

/**
 * 불과 얼음 (TODO 115): 갈림길 북쪽, 이정표 양옆. 회랑을 나오면 정면 왼쪽에 불(롱), 오른쪽에 얼음(숏).
 * r·baseH = 받침돌 반지름·높이 (m)
 */
export const FIRE_ICE = { fire: { x: -6, z: -2.5 }, ice: { x: 6, z: -2.5 }, r: 1.3, baseH: 0.9 } as const;
/** 받침돌 위 가장 큰 높이 (m) */
export const FIRE_ICE_MAX_H = 7;

// 앞마당 (TODO 077 → 101 → 103: 일주문까지 30 m, 폭 80 m)
/** 일주문 (기둥 줄 z) */
export const GATE_Z = m(YARD.z1);
/** 앞마당 시작 (회랑 끝) */
export const YARD_Z0 = m(YARD.z0);
/** 마당 자갈 높이 (개미 발 0 보다 살짝 아래) */
export const YARD_Y = -0.03;
/** 양옆 돌담 가운데 x, 두께, 높이 */
export const YARD_WALL_X = m(YARD.x1) + 0.3;
export const YARD_WALL_T = 0.6;
export const YARD_WALL_H = 1.5;
/** 박석 길 반폭 */
export const PATH_HALF_W = 1.6;
/** 삼층석탑: 가운데, 지대석 반폭 */
export const PAGODA = { x: -20, z: YARD_Z0 + 10, base: 1.7 } as const;
/** 연못 (돌 테두리 바깥 끝) */
export const POND = { x0: -33, z0: YARD_Z0 + 15.5, x1: -23, z1: YARD_Z0 + 22 } as const;
/** 범종각: 가운데, 기단 반폭, 기둥 반 간격, 앞(−x, 길 쪽) 계단 */
export const BELFRY = { x: 21, z: YARD_Z0 + 11, base: 2.4, post: 1.75, step: 0.55 } as const;
/** 회랑 입구 양옆 석등 (x, z) */
export const PATH_LANTERNS: readonly [number, number][] = [
  [-(COR.wallX + 2.3), YARD_Z0 + 1.6],
  [COR.wallX + 2.3, YARD_Z0 + 1.6],
];
/** 석등 받침 반폭 (templeDecor.stoneLantern 의 맨 아래 돌) */
export const LANTERN_HALF = 0.5;
/** 일주문 안쪽 석등 */
export const GATE_LANTERNS: readonly [number, number][] = [
  [-5.4, GATE_Z - 1.2],
  [5.4, GATE_Z - 1.2],
];
/** 일주문 기둥 x (±) */
export const GATE_POST_X = 3.2;
/** 시세 전광판: 일주문 기둥 앞에 매단 판 (가운데 높이·판 앞면 z·크기). 그림 가로:세로 = w:h */
export const TICKER_BOARD = { y: 4.75, z: GATE_Z - 0.62, w: 8, h: 1 } as const;

// 미국관 앞뜰 소품 (방 기준 자리 → 세계)
/** 황소 동상 가운데 (세계 m), 받침 반폭 x·z */
export const US_BULL = { x: ROOM_ORIGIN.us.x - 6.5, z: ROOM_ORIGIN.us.z + 24.5, hx: 1.7, hz: 1.7 } as const;
/** 앞뜰에 선 택시 (세계 m, z 방향으로 길게) */
export const US_TAXI = { x: ROOM_ORIGIN.us.x - 11.8, z: ROOM_ORIGIN.us.z + 24, hx: 1.0, hz: 2.3 } as const;

/** 국내관 수급 알림판이 보여 주는 시장 */
export type NoticeId = 'kospi' | 'kosdaq';
export interface NoticePlace {
  id: NoticeId;
  /** −1 = 왼쪽(서쪽), 1 = 오른쪽(동쪽, 방 가운데 기준 거울 자리) */
  side: -1 | 1;
  x: number;
  z: number;
}
/** 알림판 크기 (m): w·h = 그림 판, bottom = 판 아래 끝 높이, turn = 앞면이 방 안쪽(동·서)에서 남쪽(입구)으로 돈 각 */
export const KR_NOTICE_SIZE = { w: 4.32, h: 2.88, bottom: 0.7, turn: (35 * Math.PI) / 180 } as const;
/**
 * 국내관 수급 알림판 두 개 (TODO 111 → 114): 방 안 양옆, 제단과 앞뜰 사이에 다리 둘로 선 판. 왼쪽 = 코스피, 오른쪽 = 코스닥.
 * x·z = 판 가운데 (세계 m). 입구에서 읽히고 뒷벽 두 화면은 가리지 않게
 */
export const KR_NOTICES: readonly NoticePlace[] = [
  { id: 'kospi', side: -1, x: ROOM_ORIGIN.kr.x - 12.2, z: ROOM_ORIGIN.kr.z + 4 },
  { id: 'kosdaq', side: 1, x: ROOM_ORIGIN.kr.x + 12.2, z: ROOM_ORIGIN.kr.z + 4 },
];
/** 알림판 지붕(덮개) 위 끝 높이 (m) */
export const KR_NOTICE_TOP = KR_NOTICE_SIZE.bottom + KR_NOTICE_SIZE.h + 0.45;

/** 알림판 판 방향 (판을 따라 가는 단위 벡터, 앞면 단위 벡터) */
export function noticeAxes(p: NoticePlace): { ux: number; uz: number; nx: number; nz: number } {
  const t = KR_NOTICE_SIZE.turn;
  return { ux: p.side * Math.sin(t), uz: Math.cos(t), nx: -p.side * Math.cos(t), nz: Math.sin(t) };
}

/** 알림판 발 자리 상자 (m, [x0, z0, x1, z1] 씩): 판을 따라 작은 상자 7개 (기울어진 판을 큰 네모 하나로 막지 않게) */
export function noticeFootBoxes(p: NoticePlace): number[] {
  const { ux, uz } = noticeAxes(p);
  const out: number[] = [];
  const half = KR_NOTICE_SIZE.w / 2 + 0.1;
  const n = 7;
  const r = 0.3;
  for (let k = 0; k < n; k++) {
    const s = -half + (2 * half * k) / (n - 1);
    const x = p.x + ux * s;
    const z = p.z + uz * s;
    out.push(x - r, z - r, x + r, z + r);
  }
  return out;
}

// ───────── 내 개미 부딪힘 (cm) ─────────
/** 내 개미가 뚫고 지나가지 않는 상자들 (cm): [x0, z0, x1, z1] 씩 (templeModel.pushOut) */
export interface Obstacles {
  rects: number[];
}

/**
 * 걷는 곳(방 둘·정원 넷·갈림길·회랑·앞마당) 밖을 막는 큰 상자 (cm). 서버는 세계 네모로만 자르므로 화면에서만 막는다.
 * 방·정원 뒤(북쪽), 두 방 안쪽 정원 사이, 바깥 정원 밖, 회랑 양옆, 앞마당 양옆, 방과 정원 사이 앞뜰 담
 */
/** 개미가 일주문(앞마당 남쪽 끝)에 다가갈 수 있는 거리 (cm). 입장 자리 SPAWN_Z 보다 남쪽이어야 함 */
export const GATE_KEEPOUT_CM = 400;

export function walkBlocks(): number[] {
  const out: number[] = [];
  const box = (x0: number, z0: number, x1: number, z1: number) => out.push(x0, z0, x1, z1);
  const roomZ0 = KR_ROOM.z0;
  box(WORLD.x0, WORLD.z0, WORLD.x1, roomZ0);
  const innerX = US_ROOM.x0 - GARDEN_W_CM;
  box(-innerX, roomZ0, innerX, CROSS.z0);
  for (const g of GARDENS) box(g.rect.x0, roomZ0, g.rect.x1, g.rect.z0);
  box(WORLD.x0, roomZ0, CROSS.x0, CROSS.z1);
  box(CROSS.x1, roomZ0, WORLD.x1, CROSS.z1);
  box(WORLD.x0, CORRIDOR.z0, CORRIDOR.x0, CORRIDOR.z1);
  box(CORRIDOR.x1, CORRIDOR.z0, WORLD.x1, CORRIDOR.z1);
  box(WORLD.x0, YARD.z0, YARD.x0, YARD.z1);
  box(YARD.x1, YARD.z0, WORLD.x1, YARD.z1);
  // 일주문 앞 띠: 카메라가 일주문 벽에 막힌 채 개미가 더 물러나 카메라가 개미 속으로 들어가 화면이 검어지지 않게 (103 화면 확인)
  box(YARD.x0, YARD.z1 - GATE_KEEPOUT_CM, YARD.x1, WORLD.z1 + 1000); // 세계 밖까지 늘려 늘 북쪽으로만 밀려남
  // 앞뜰 담 (방 ↔ 정원): 방 기준 x ±14.65, z 18..28
  const cm = (v: number) => Math.round(v * 100);
  for (const r of ROOM_IDS) {
    const o = ROOM_ORIGIN[r];
    for (const s of [-1, 1]) {
      const a = o.x + s * (FORECOURT.wallX - FORECOURT_WALL_HALF);
      const c = o.x + s * (FORECOURT.wallX + FORECOURT_WALL_HALF);
      box(cm(Math.min(a, c)), cm(o.z + 18), cm(Math.max(a, c)), cm(o.z + FORECOURT.z1));
    }
  }
  return out;
}

/** 내 개미가 비켜 가는 것 전부 (cm): 걷는 곳 밖 + 회랑 벽기둥 + 앞마당 소품 + 일주문 기둥 + 미국관 앞뜰 소품 + 여신상 받침 */
export function worldObstacles(): Obstacles {
  const cm = (v: number) => Math.round(v * 100);
  const rects = walkBlocks();
  const box = (x0: number, z0: number, x1: number, z1: number) => rects.push(cm(x0), cm(z0), cm(x1), cm(z1));
  const pr = COR.pillarR + 0.08;
  for (const s of [-1, 1]) for (const z of COR_PILLAR_Z) box(s * COR.pillarX - pr, z - pr, s * COR.pillarX + pr, z + pr);
  const p = PAGODA;
  box(p.x - p.base, p.z - p.base, p.x + p.base, p.z + p.base);
  box(POND.x0, POND.z0, POND.x1, POND.z1);
  const b = BELFRY;
  box(b.x - b.base - b.step, b.z - b.base, b.x + b.base, b.z + b.base);
  for (const [x, z] of [...PATH_LANTERNS, ...GATE_LANTERNS]) box(x - LANTERN_HALF, z - LANTERN_HALF, x + LANTERN_HALF, z + LANTERN_HALF);
  for (const s of [-1, 1]) box(s * GATE_POST_X - 0.5, GATE_Z - 0.5, s * GATE_POST_X + 0.5, GATE_Z + 0.5);
  box(US_BULL.x - US_BULL.hx, US_BULL.z - US_BULL.hz, US_BULL.x + US_BULL.hx, US_BULL.z + US_BULL.hz);
  box(US_TAXI.x - US_TAXI.hx, US_TAXI.z - US_TAXI.hz, US_TAXI.x + US_TAXI.hx, US_TAXI.z + US_TAXI.hz);
  box(SIGNPOST.x - 0.3, SIGNPOST.z - 0.3, SIGNPOST.x + 0.3, SIGNPOST.z + 0.3);
  for (const p of [FIRE_ICE.fire, FIRE_ICE.ice]) box(p.x - FIRE_ICE.r, p.z - FIRE_ICE.r, p.x + FIRE_ICE.r, p.z + FIRE_ICE.r);
  const L = LIBERTY;
  box(L.x - L.base, L.z - L.base, L.x + L.base, L.z + L.base);
  for (const p of KR_NOTICES) {
    const nb = noticeFootBoxes(p);
    for (let i = 0; i < nb.length; i += 4) box(nb[i], nb[i + 1], nb[i + 2], nb[i + 3]);
  }
  return { rects };
}

// ───────── 카메라 상자 (m) ─────────
/**
 * 앞마당·회랑·갈림길·정원 카메라 상자 (방은 templeCamera.hallSolids). [x0, y0, z0, x1, y1, z1] 씩.
 * walls: 개미와 카메라 사이를 막으면 당김 (지붕·벽·돌담·전광판·여신상 받침).
 * props: 가는 것 (기둥·석탑·석등·이정표·동상) — 카메라를 당기지 않고, 개미를 가리면 흐려짐 (TODO 103, templeCamera.fadeTargets)
 */
export function worldSolids(): { walls: number[]; props: number[] } {
  const walls: number[] = [];
  const props: number[] = [];
  // ── 앞마당 ──
  const b = BELFRY;
  walls.push(b.x - 3.4, 4.0, b.z - 3.4, b.x + 3.4, 6.7, b.z + 3.4); // 범종각 지붕
  walls.push(-6.7, 6.9, GATE_Z - 2.7, 6.7, 10.2, GATE_Z + 2.7); // 일주문 지붕
  const wx0 = YARD_WALL_X - YARD_WALL_T / 2 - 0.05;
  const wx1 = YARD_WALL_X + YARD_WALL_T / 2 + 0.05;
  const wy = YARD_WALL_H + 0.45;
  walls.push(wx0, -1, YARD_Z0 - 0.7, wx1, wy, GATE_Z + 0.4);
  walls.push(-wx1, -1, YARD_Z0 - 0.7, -wx0, wy, GATE_Z + 0.4);
  // 앞마당 남쪽 담 (일주문 양옆): 카메라가 담 바로 뒤에 숨어 담 윗면만 보이지 않게 높이를 넉넉히. 문 사이는 열어 둠
  for (const s of [-1, 1]) {
    const a = s * (GATE_POST_X + 0.45);
    const c = s * wx1;
    walls.push(Math.min(a, c), -1, GATE_Z - 0.35, Math.max(a, c), 3.4, GATE_Z + 0.35);
  }
  // 앞마당 북쪽 담 (회랑 입구 양옆)
  for (const s of [-1, 1]) {
    const a = s * (COR.wallX + COR.wallT / 2);
    const c = s * wx1;
    walls.push(Math.min(a, c), -1, YARD_Z0 - 0.7, Math.max(a, c), wy, YARD_Z0 + 0.05);
  }
  // 시세 전광판 (큰 판이라 벽처럼 당김)
  const t = TICKER_BOARD;
  walls.push(-t.w / 2 - 0.2, t.y - t.h / 2 - 0.2, t.z - 0.1, t.w / 2 + 0.2, t.y + t.h / 2 + 1, GATE_Z + 0.3);
  const p = PAGODA;
  props.push(p.x - p.base, -1, p.z - p.base, p.x + p.base, 6.7, p.z + p.base);
  props.push(b.x - b.base - b.step, -1, b.z - b.base, b.x + b.base, 0.6, b.z + b.base);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) props.push(b.x + sx * b.post - 0.4, -1, b.z + sz * b.post - 0.4, b.x + sx * b.post + 0.4, 4.0, b.z + sz * b.post + 0.4);
  props.push(b.x - 0.9, 1.5, b.z - 0.9, b.x + 0.9, 4.0, b.z + 0.9);
  for (const [x, z] of [...PATH_LANTERNS, ...GATE_LANTERNS]) props.push(x - 0.65, -1, z - 0.65, x + 0.65, 2.9, z + 0.65);
  for (const s of [-1, 1]) props.push(s * GATE_POST_X - 0.75, -1, GATE_Z - 0.75, s * GATE_POST_X + 0.75, 6.9, GATE_Z + 0.75);
  // ── 회랑: 양옆 외쪽 지붕(보 높이부터 용마루까지)·벽 (벽기둥은 벽에 붙어 있어 상자 없음) ──
  for (const s of [-1, 1]) {
    const r0 = s * (COR.eaveIn - 0.1);
    const r1 = s * (COR.eaveOut + 0.1);
    walls.push(Math.min(r0, r1), COR.beamY - 0.1, COR.z0 - 0.6, Math.max(r0, r1), COR.ridgeY + 0.5, COR.z1 + 0.6);
    const w0 = s * (COR.pillarX - COR.pillarR - 0.05);
    const w1 = s * (COR.wallX + COR.wallT / 2 + 0.05);
    walls.push(Math.min(w0, w1), -1, COR.z0, Math.max(w0, w1), COR.wallTop, COR.z1);
  }
  // ── 갈림길: 남쪽 담(회랑 입구 밖), 양 끝 담, 두 방 사이 북쪽 담 ──
  const cz0 = CROSS_M.z0;
  const cz1 = CROSS_M.z1;
  for (const s of [-1, 1]) {
    const a = s * (COR.wallX + COR.wallT / 2);
    const c = s * (CROSS_M.x + 0.6);
    walls.push(Math.min(a, c), -1, cz1 - 0.05, Math.max(a, c), wy, cz1 + 0.65);
    walls.push(Math.min(s * CROSS_M.x, c), -1, gardenZ0() - 0.65, Math.max(s * CROSS_M.x, c), wy, cz1 + 0.65);
  }
  walls.push(-CROSS_NORTH_WALL_X, -1, cz0 - 0.65, CROSS_NORTH_WALL_X, wy, cz0 + 0.05);
  // ── 정원: 북쪽 담, 바깥쪽(방 반대쪽) 담 ──
  for (const g of GARDENS) {
    const x0 = m(g.rect.x0);
    const x1 = m(g.rect.x1);
    const z0 = gardenZ0();
    walls.push(x0 - 0.65, -1, z0 - 0.65, x1 + 0.65, wy, z0 + 0.05);
    const far = gardenFarX(g);
    const out = Math.sign(far - (x0 + x1) / 2); // 정원 밖 쪽
    const fa = far - out * 0.05;
    const fb = far + out * 0.65;
    walls.push(Math.min(fa, fb), -1, z0 - 0.65, Math.max(fa, fb), wy, m(g.rect.z1));
  }
  props.push(SIGNPOST.x - 0.5, -1, SIGNPOST.z - 0.5, SIGNPOST.x + 0.5, 4.4, SIGNPOST.z + 0.5); // TODO 105: 기둥 4.2 m 로 높임
  // 불과 얼음 받침돌 (불길·결정은 templeFireIce 가 스스로 옅어짐)
  for (const p of [FIRE_ICE.fire, FIRE_ICE.ice]) props.push(p.x - FIRE_ICE.r - 0.1, -1, p.z - FIRE_ICE.r - 0.1, p.x + FIRE_ICE.r + 0.1, FIRE_ICE.baseH + 0.1, p.z + FIRE_ICE.r + 0.1);
  // ── 미국관 앞뜰 소품·정원 여신상 (받침은 벽, 몸은 흐려짐) ──
  props.push(US_BULL.x - US_BULL.hx, -1, US_BULL.z - US_BULL.hz, US_BULL.x + US_BULL.hx, 2.6, US_BULL.z + US_BULL.hz);
  props.push(US_TAXI.x - US_TAXI.hx, -1, US_TAXI.z - US_TAXI.hz, US_TAXI.x + US_TAXI.hx, 1.7, US_TAXI.z + US_TAXI.hz);
  const L = LIBERTY;
  walls.push(L.x - L.base - 0.1, -1, L.z - L.base - 0.1, L.x + L.base + 0.1, LIBERTY_PEDESTAL_H, L.z + L.base + 0.1);
  props.push(L.x - 1.3, LIBERTY_PEDESTAL_H, L.z - 1.3, L.x + 1.3, L.h + 0.3, L.z + 1.3);
  // 국내관 수급 알림판 (TODO 111): 개미를 가리면 흐려짐 (판을 감싸는 네모)
  for (const p of KR_NOTICES) {
    const { ux, uz, nx, nz } = noticeAxes(p);
    const along = KR_NOTICE_SIZE.w / 2 + 0.5; // 덮개 끝까지
    const hx = Math.abs(ux) * along + Math.abs(nx) * 0.35;
    const hz = Math.abs(uz) * along + Math.abs(nz) * 0.35;
    props.push(p.x - hx, -1, p.z - hz, p.x + hx, KR_NOTICE_TOP, p.z + hz);
  }
  return { walls, props };
}

/** 여신상 받침 높이 (m, templeDecorUs.buildLiberty 와 같음) */
export const LIBERTY_PEDESTAL_H = 3.2;

/** 정원 북쪽 끝 z (m) */
export function gardenZ0(): number {
  return m(KR_ROOM.z1 - GARDEN_D_CM);
}

/** 정원의 바깥쪽(방 반대쪽) 끝 x (m) */
export function gardenFarX(g: Garden): number {
  const r = g.room === 'kr' ? KR_ROOM : US_ROOM;
  return m(g.rect.x0 < r.x0 ? g.rect.x0 : g.rect.x1);
}

/** 카메라 울타리가 세계 네모보다 넓은 만큼 (m): 카메라 최대 거리(16 m)보다 커서 개미가 설 수 있는 곳 어디서도 닿지 않음 (TODO 108) */
export const CAMERA_FENCE_MARGIN = 18;
/**
 * 카메라가 나가면 안 되는 바깥 울타리 (높이 0.5..22). 배경 반구(반지름 180 m)·바닥(±200 m) 안.
 * TODO 108: 예전에는 남쪽 끝이 일주문 바로 안쪽(TODO 101 E)이라 입장 자리에서 뒤로 가면 카메라가 당겨졌음.
 * 이제 카메라는 문 밖·담 밖에도 서고, 그때 일주문 윗부분은 GATE_FADE 로, 담 밖 나무는 흐림 상자로 비쳐 보임
 */
export const CAMERA_BOUNDS: readonly number[] = [
  m(WORLD.x0) - CAMERA_FENCE_MARGIN,
  0.5,
  m(WORLD.z0) - CAMERA_FENCE_MARGIN,
  m(WORLD.x1) + CAMERA_FENCE_MARGIN,
  22,
  m(WORLD.z1) + CAMERA_FENCE_MARGIN,
];
/**
 * 일주문 윗부분 (창방·처마·지붕·전광판 틀, m 6칸, TODO 108): 카메라가 문 밑이나 문 밖(z > 앞 끝)에 서면 통째로 흐림.
 * 안 그러면 입장 화면 위에 문 처마 밑이 검은 띠로 걸림 (TODO 101 E 에서 본 것)
 */
export const GATE_FADE: readonly number[] = [-7, 3.6, GATE_Z - 2.9, 7, 10.4, GATE_Z + 2.9];

// ───────── 작은 지도 (TODO 101 B4 → 103) ─────────
/** 지도에 그릴 네모 (cm): 방·정원·회랑·갈림길·앞마당 */
export const MAP_AREAS: readonly { rect: Rect; zone: Zone | 'cross' | 'garden' }[] = [
  { rect: KR_ROOM, zone: 'kr_room' },
  { rect: US_ROOM, zone: 'us_room' },
  ...GARDENS.map((g) => ({ rect: g.rect, zone: 'garden' as const })),
  { rect: CROSS, zone: 'cross' },
  { rect: CORRIDOR, zone: 'corridor' },
  { rect: YARD, zone: 'yard' },
];

/** 지도가 담는 범위 (cm): 걷는 곳을 모두 감싸는 네모 (세계 끝의 빈 땅은 뺌, 124 m × 120 m) */
export const MAP_BOUNDS: Rect = rect(CROSS.x0, CROSS.x1, KR_ROOM.z0, YARD.z1);

/** 세계 (cm) → 지도 (px): 가로 w, 세로 h 인 상자 안에 MAP_BOUNDS 가 들어오게 (위 = 북) */
export function mapPoint(x: number, z: number, w: number, h: number, pad = 4): { x: number; y: number } {
  const b = MAP_BOUNDS;
  const ww = b.x1 - b.x0;
  const wh = b.z1 - b.z0;
  const k = Math.min((w - pad * 2) / ww, (h - pad * 2) / wh);
  const ox = (w - ww * k) / 2;
  const oy = (h - wh * k) / 2;
  return { x: ox + (x - b.x0) * k, y: oy + (z - b.z0) * k };
}
