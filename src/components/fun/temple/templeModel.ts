// 주식 기도원 순수 규칙 (TODO 066). 통신 규칙·상수는 실시간 서버 rs-indicator/realtime/src/rules.rs 와 똑같아야 한다.
// 서버 좌표는 cm(정수), 3D 장면은 m. yaw 바이트 b → θ = b/256·2π, 바라보는 방향 (cos θ, sin θ) (x, z).

// ---------- 서버와 같은 상수 ----------
export const X_MIN = -1400;
export const X_MAX = 1400;
export const Z_MIN = -600;
export const Z_MAX = 2800; // 일주문 앞 마당까지 (TODO 077, 예전 1600)
export const SPAWN_Z = 1300;
export const SPAWN_YAW = 192; // 제단(−z)을 봄
export const MAX_SPEED_CM_S = 600; // 서버 상한
export const NICK_MAX_CHARS = 12;
export const SHIRT_SIZE = 64;
export const SHIRT_MAX_BYTES = 6 * 1024;
export const HALL_CAP = 40;
/** 사원 하나의 관 수 (TODO 087: 2관, 가득 차면 대기열) */
export const MAX_HALLS = 2;

export const OP_MOVE = 1;
export const OP_SHOUT = 2;
export const OP_GAUGE = 3;
/** 기도 단계 (TODO 080): `[5][level][maxed][count:u16][goal:u16][window_s][celebrate]`, 1초마다 OP_GAUGE 바로 뒤 */
export const OP_PRAYER = 5;
/** 롱숏 줄다리기 (TODO 086): `[6][pos:i8][long_wins:u16][short_wins:u16][winner:u8][cooldown:u8]` (8바이트) */
export const OP_TUG = 6;
export const TUG_BYTES = 8;
export const PRAYER_BYTES = 9;

export const SHOUTS = ['영', '차', '롱', '숏'] as const;
export type ShoutCode = 0 | 1 | 2 | 3;
export const SHOUT_YEONG: ShoutCode = 0;
export const SHOUT_CHA: ShoutCode = 1;
export const SHOUT_LONG: ShoutCode = 2;
export const SHOUT_SHORT: ShoutCode = 3;
/** 점프 (TODO 070): 외치기와 같은 길(op 2)로 오가지만 말풍선·게이지·롱숏에는 쓰지 않는다 */
export const JUMP_CODE = 4;

// ---------- 화면 쪽 상수 ----------
export const WALK_SPEED_CM_S = 450; // 서버 상한(600)보다 느리게
export const SEND_EVERY_MS = 100; // 10Hz
// 다른 사람은 이만큼 늦게 그려 부드럽게: 위치가 실제 시각보다 늦게 도착하는 정도(최근 95%) + 보내는 간격 + 여유.
// 최소 200ms, 최대 500ms
export const INTERP_DELAY_MS = 200;
export const INTERP_DELAY_MAX_MS = 500;
const INTERP_MARGIN_MS = 20;
/** 스냅샷 age 255 = 이번 틱에 움직이지 않음 */
export const AGE_STILL = 255;
export const BUBBLE_MS = 1200;
/** 점프: 0.6초 동안 0.8m 폴짝 */
export const JUMP_S = 0.6;
export const JUMP_HEIGHT_M = 0.8;
export const RECONNECT_DELAYS_MS = [1000, 2000, 4000];

export type TempleRoom = 'KOSPI' | 'KOSDAQ';
export const TEMPLE_ROOMS: { room: TempleRoom; label: string; desc: string }[] = [
  { room: 'KOSPI', label: '코스피 사원', desc: '코스피 일봉 제단 앞에서 함께 영차' },
  { room: 'KOSDAQ', label: '코스닥 사원', desc: '코스닥 일봉 제단 앞에서 함께 영차' },
];

// ---------- 닉네임 (서버 validate_nick 과 같음) ----------
const NICK_CHAR = /^[A-Za-z0-9 _\-가-힣ㄱ-ㆎ]$/;

/** 앞뒤 공백 제거 후 1~12자, 허용 문자만이면 정리된 값. 아니면 null */
export function validateNick(raw: string): string | null {
  const nick = raw.trim();
  const chars = Array.from(nick);
  if (chars.length === 0 || chars.length > NICK_MAX_CHARS) return null;
  return chars.every((c) => NICK_CHAR.test(c)) ? nick : null;
}

/** base64 문자열을 디코드했을 때의 바이트 수 */
export function base64Bytes(b64: string): number {
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

export function shirtSizeOk(b64: string): boolean {
  return b64.length > 0 && base64Bytes(b64) <= SHIRT_MAX_BYTES;
}

// ---------- 좌표 ----------
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampToBounds(x: number, z: number): { x: number; z: number } {
  return { x: clamp(x, X_MIN, X_MAX), z: clamp(z, Z_MIN, Z_MAX) };
}

/** 내 개미가 뚫고 지나가지 않는 상자들 (cm): [x0, z0, x1, z1] 씩 이어 붙임 (TODO 077). 서버는 모름 (내 화면에서만) */
export interface Obstacles {
  rects: number[];
}

/** 개미 몸 반지름 (cm): 상자에서 이만큼 띄움 */
export const ANT_RADIUS_CM = 35;

/**
 * 상자들 밖으로 밀어냄 (상자를 반지름 r 만큼 둥글게 키운 모양). 미끄러지듯 옆으로는 걸을 수 있다.
 * 상자 둘이 붙어 있어도 빠지게 두 번 돈다. 결과는 다시 걷는 범위 안으로.
 */
export function pushOut(x: number, z: number, obs: Obstacles, r = ANT_RADIUS_CM): { x: number; z: number } {
  const R = obs.rects;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i + 3 < R.length; i += 4) {
      const x0 = R[i];
      const z0 = R[i + 1];
      const x1 = R[i + 2];
      const z1 = R[i + 3];
      const cx = clamp(x, x0, x1);
      const cz = clamp(z, z0, z1);
      const dx = x - cx;
      const dz = z - cz;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) {
        // 상자 밖 (모서리·면 가까이): 가장 가까운 점에서 r 떨어진 곳으로
        x = cx + (dx / d) * r;
        z = cz + (dz / d) * r;
      } else {
        // 상자 안 (빠르게 파고듦·입장 자리): 가장 가까운 면으로 빼냄
        const out = [x - x0, x1 - x, z - z0, z1 - z];
        const k = out.indexOf(Math.min(...out));
        if (k === 0) x = x0 - r;
        else if (k === 1) x = x1 + r;
        else if (k === 2) z = z0 - r;
        else z = z1 + r;
      }
    }
  }
  return clampToBounds(x, z);
}

const TAU = Math.PI * 2;

export function yawToByte(rad: number): number {
  return ((Math.round((rad / TAU) * 256) % 256) + 256) % 256;
}

export function byteToYaw(b: number): number {
  return (b / 256) * TAU;
}

/** 짧은 쪽으로 각도 보간 */
export function lerpAngle(a: number, b: number, t: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

/**
 * 카메라 기준 WASD → 바닥 이동 방향 (길이 ≤ 1).
 * camYaw: 카메라가 바라보는 방향 θ (cos θ, sin θ). 오른쪽 = (−sin θ, cos θ).
 */
export function moveVector(forward: number, right: number, camYaw: number): { x: number; z: number } {
  const fx = Math.cos(camYaw);
  const fz = Math.sin(camYaw);
  let x = fx * forward - fz * right;
  let z = fz * forward + fx * right;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return { x, z };
}

// ---------- 바이너리 (little-endian) ----------
/** tMs: 이 위치에 있던 내 시각 (ms). 서버가 올림 길 흔들림을 거르는 데 쓴다 (u16 으로 한 바퀴) */
export function encodeMove(x: number, z: number, yaw: number, tMs: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(8);
  const v = new DataView(buf.buffer);
  v.setUint8(0, OP_MOVE);
  v.setInt16(1, Math.round(clamp(x, -32768, 32767)), true);
  v.setInt16(3, Math.round(clamp(z, -32768, 32767)), true);
  v.setUint8(5, yaw & 0xff);
  v.setUint16(6, Math.floor(tMs) & 0xffff, true);
  return buf;
}

export function encodeShout(code: ShoutCode): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(OP_SHOUT, code);
}

export function encodeJump(): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(OP_SHOUT, JUMP_CODE);
}

/** 점프 높이 (m). left: 남은 시간 (초, JUMP_S → 0). 포물선 */
export function jumpHeight(left: number): number {
  if (left <= 0 || left >= JUMP_S) return 0;
  const f = 1 - left / JUMP_S;
  return 4 * JUMP_HEIGHT_M * f * (1 - f);
}

export interface PosEntry {
  id: number;
  x: number;
  z: number;
  yaw: number;
  /** 서버가 이 위치를 받은 지 몇 ms (최대 255). 받은 시각에서 빼서 보간 시각으로 쓴다 */
  age: number;
}

/** 스냅샷 머리: op·n·서버시각(ms, u32) */
const SNAP_HEAD_BYTES = 7;
/** 스냅샷 위치 하나의 바이트 수: id·x·z·yaw·age */
const SNAP_ENTRY_BYTES = 8;

export type ServerBinary =
  | { type: 'snapshot'; serverMs: number; entries: PosEntry[] }
  | { type: 'shouts'; items: { id: number; code: ShoutCode }[]; jumps: number[] }
  | { type: 'gauge'; yeongcha: number; long: number; short: number }
  | ({ type: 'prayer' } & PrayerState)
  | ({ type: 'tug' } & TugState);

/** 롱숏 줄다리기 (관마다 서버가 정함). pos -100..100 (+ = 롱), winner 0 없음/1 롱/2 숏 (이긴 바로 그 장면에만), cooldown = 승리 뒤 5초 잠금 */
export interface TugState {
  pos: number;
  longWins: number;
  shortWins: number;
  winner: 0 | 1 | 2;
  cooldown: boolean;
}

/** 기도 단계 (관마다 서버가 정함). celebrate: 0 = 없음, 1..3 = 축포 크기 (단계가 오른 바로 그 1초에만) */
export interface PrayerState {
  level: number;
  maxed: boolean;
  count: number;
  goal: number;
  windowS: number;
  celebrate: number;
}

export function decodeServerBinary(data: ArrayBuffer): ServerBinary | null {
  const v = new DataView(data);
  if (v.byteLength < 1) return null;
  const op = v.getUint8(0);
  if (op === OP_MOVE) {
    if (v.byteLength < SNAP_HEAD_BYTES) return null;
    const n = v.getUint16(1, true);
    if (v.byteLength !== SNAP_HEAD_BYTES + n * SNAP_ENTRY_BYTES) return null;
    const serverMs = v.getUint32(3, true);
    const entries: PosEntry[] = [];
    for (let i = 0; i < n; i++) {
      const o = SNAP_HEAD_BYTES + i * SNAP_ENTRY_BYTES;
      entries.push({ id: v.getUint16(o, true), x: v.getInt16(o + 2, true), z: v.getInt16(o + 4, true), yaw: v.getUint8(o + 6), age: v.getUint8(o + 7) });
    }
    return { type: 'snapshot', serverMs, entries };
  }
  if (op === OP_SHOUT) {
    if (v.byteLength < 2) return null;
    const n = v.getUint8(1);
    if (v.byteLength !== 2 + n * 3) return null;
    const items: { id: number; code: ShoutCode }[] = [];
    const jumps: number[] = []; // 점프한 사람 id
    for (let i = 0; i < n; i++) {
      const o = 2 + i * 3;
      const code = v.getUint8(o + 2);
      if (code <= 3) items.push({ id: v.getUint16(o, true), code: code as ShoutCode });
      else if (code === JUMP_CODE) jumps.push(v.getUint16(o, true));
    }
    return { type: 'shouts', items, jumps };
  }
  if (op === OP_GAUGE) {
    if (v.byteLength !== 7) return null;
    return { type: 'gauge', yeongcha: v.getUint16(1, true), long: v.getUint16(3, true), short: v.getUint16(5, true) };
  }
  if (op === OP_PRAYER) {
    if (v.byteLength !== PRAYER_BYTES) return null;
    const level = v.getUint8(1);
    if (level < 1 || level > 3) return null;
    return {
      type: 'prayer',
      level,
      maxed: v.getUint8(2) === 1,
      count: v.getUint16(3, true),
      goal: v.getUint16(5, true),
      windowS: v.getUint8(7),
      celebrate: Math.min(3, v.getUint8(8)),
    };
  }
  if (op === OP_TUG) {
    if (v.byteLength !== TUG_BYTES) return null;
    const winner = v.getUint8(6);
    if (winner > 2) return null;
    return {
      type: 'tug',
      pos: clamp(v.getInt8(1), -100, 100),
      longWins: v.getUint16(2, true),
      shortWins: v.getUint16(4, true),
      winner: winner as 0 | 1 | 2,
      cooldown: v.getUint8(7) === 1,
    };
  }
  return null;
}

// ---------- JSON ----------
export type Stance = 'long' | 'short' | null;

export interface TemplePlayer {
  id: number;
  nick: string;
  shirt: string;
  x: number;
  z: number;
  yaw: number;
  stance: Stance;
}

export type TempleErrorCode = 'full_all' | 'disabled' | 'bad_join' | 'bad_nick' | 'bad_shirt' | 'too_many' | 'timeout' | 'idle' | 'slow' | 'queue_timeout';

export type ServerText =
  | { t: 'welcome'; id: number; room: TempleRoom; hall: number; players: TemplePlayer[] }
  | { t: 'join'; player: TemplePlayer }
  | { t: 'leave'; id: number }
  /** 사원이 가득 차 대기열에서 기다리는 중 (TODO 087). pos 는 1부터 */
  | { t: 'queue'; pos: number; ahead: number }
  | { t: 'error'; code: TempleErrorCode | string };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function toPlayer(o: unknown): TemplePlayer | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (!isNum(r.id) || !isStr(r.nick) || !isStr(r.shirt) || !isNum(r.x) || !isNum(r.z) || !isNum(r.yaw)) return null;
  const stance = r.stance === 'long' || r.stance === 'short' ? r.stance : null;
  return { id: r.id, nick: r.nick, shirt: r.shirt, x: r.x, z: r.z, yaw: r.yaw, stance };
}

export function parseServerText(text: string): ServerText | null {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  switch (r.t) {
    case 'welcome': {
      if (!isNum(r.id) || (r.room !== 'KOSPI' && r.room !== 'KOSDAQ') || !isNum(r.hall) || !Array.isArray(r.players)) return null;
      const players = r.players.map(toPlayer).filter((p): p is TemplePlayer => p !== null);
      return { t: 'welcome', id: r.id, room: r.room, hall: r.hall, players };
    }
    case 'join': {
      const player = toPlayer({ ...r, stance: null });
      return player ? { t: 'join', player } : null;
    }
    case 'leave':
      return isNum(r.id) ? { t: 'leave', id: r.id } : null;
    case 'queue':
      return isNum(r.pos) && r.pos >= 1 ? { t: 'queue', pos: r.pos, ahead: isNum(r.ahead) ? r.ahead : r.pos - 1 } : null;
    case 'error':
      return isStr(r.code) ? { t: 'error', code: r.code } : null;
    default:
      return null;
  }
}

/** 대기 안내 글 (TODO 087) */
export function queueText(pos: number): string {
  return `사원이 가득 찼어요. 대기 ${pos}번째 · 자리가 나면 자동으로 들어갑니다`;
}

/** 로비에 보이는 대기 인원 글. 0명이면 null */
export function waitingText(n: number | undefined): string | null {
  return n !== undefined && n > 0 ? `대기 ${n}명` : null;
}

/** 다시 붙어도 소용없는 오류 (그 외 끊김은 1·2·4초 뒤 다시 시도) */
export function isFinalError(code: string): boolean {
  return code !== 'slow' && code !== 'timeout';
}

export function errorMessage(code: string): string {
  switch (code) {
    case 'full_all':
      return '사원이 가득 찼어요. 잠시 뒤 다시 들어와 주세요.';
    case 'disabled':
      return '지금은 주식 기도원을 쉬고 있어요.';
    case 'bad_nick':
      return '닉네임은 1~12자의 한글·영문·숫자·공백·_·- 만 쓸 수 있어요.';
    case 'bad_shirt':
      return '셔츠 그림을 보낼 수 없어요. 그림을 조금 단순하게 바꿔 주세요.';
    case 'too_many':
      return '같은 곳에서 너무 많이 접속했어요. 다른 창을 닫고 다시 들어와 주세요.';
    case 'queue_timeout':
      return '10분 넘게 기다렸지만 자리가 나지 않았어요. 잠시 뒤 다시 들어와 주세요.';
    case 'idle':
      return '10분 동안 움직이지 않아 사원에서 나왔어요.';
    case 'bad_join':
      return '입장 정보가 올바르지 않아요.';
    default:
      return '실시간 서버와 연결이 끊겼어요.';
  }
}

// ---------- 다른 사람 보간 ----------
const RING = 8;
const GAP_MS = 350; // 이보다 오래 소식이 없었으면 멈췄다가 다시 걷는 것으로 봄 (네트워크 흔들림 여유 포함)

/** 입장 때처럼 시각을 모르는 첫 위치에 쓰는 아주 이른 서버 시각 */
export const LONG_AGO = -1e12;

const LATE_N = 50; // 최근 5초 (10Hz)
const CLOCK_RISE = 0.02; // 가장 빠른 도착이 한동안 없으면 기준을 1초에 20ms 씩 올림 (시계 차이·경로 변화)
const RENDER_SLEW = 0.1; // 그릴 시각은 내 시계 속도의 0.9~1.1배로만 따라감 (기준이 바뀌어도 한 프레임에 튀지 않게)
const RENDER_SNAP_MS = 500; // 이보다 크게 어긋나면 (탭 복귀 등) 바로 맞춤

/**
 * 서버 시각 ↔ 내 시각. 가장 빨리 도착한 스냅샷을 기준으로 차이를 잡아 내림 길 흔들림을 걸러내고,
 * 위치가 실제 시각보다 늦게 도착하는 정도(올림 길·서버 틱·내림 길 합, 최근 95%)로 보간 지연을 정한다.
 * 스냅샷마다 한 번 (그리기 중에는 renderAt 만)
 */
export class ServerClock {
  private offset = 0; // 내 시각 − 서버 시각 (가장 작은 값 = 가장 덜 늦은 도착)
  private ready = false;
  private lastLocal = 0;
  private late = new Float64Array(LATE_N);
  private sorted = new Float64Array(LATE_N);
  private jn = 0;
  private ji = 0;
  private lastRender = 0;
  private lastRenderLocal = 0;
  private rendered = false;
  delay = INTERP_DELAY_MS;

  reset() {
    this.ready = false;
    this.rendered = false;
    this.jn = 0;
    this.ji = 0;
    this.delay = INTERP_DELAY_MS;
  }

  /** maxAge: 이번 스냅샷에서 움직인 사람들의 가장 큰 age (없으면 −1) */
  observe(serverMs: number, localMs: number, maxAge: number) {
    const d = localMs - serverMs;
    if (!this.ready || d < this.offset) this.offset = d;
    else this.offset = Math.min(d, this.offset + (localMs - this.lastLocal) * CLOCK_RISE);
    this.ready = true;
    this.lastLocal = localMs;
    if (maxAge < 0) return; // 아무도 안 움직임: 지연은 그대로
    // 그 위치에 있던 때보다 얼마나 늦게 내 화면에 왔나 (내림 길 흔들림 + age)
    this.late[this.ji] = d - this.offset + maxAge;
    this.ji = (this.ji + 1) % LATE_N;
    this.jn = Math.min(LATE_N, this.jn + 1);
    const view = this.sorted.subarray(0, this.jn);
    view.set(this.late.subarray(0, this.jn));
    view.sort();
    const p95 = view[Math.floor((this.jn - 1) * 0.95)];
    // 다음 위치가 오기 전에 그릴 시각이 앞지르지 않게: 늦음 + 보내는 간격 + 여유
    const target = clamp(p95 + SEND_EVERY_MS + INTERP_MARGIN_MS, INTERP_DELAY_MS, INTERP_DELAY_MAX_MS);
    // 늘릴 때는 빨리 (끊김 방지), 줄일 때는 천천히 (빨리 감기처럼 보이지 않게)
    this.delay += (target - this.delay) * (target > this.delay ? 0.3 : 0.02);
  }

  /** 내 시각 → 지금 그릴 서버 시각 */
  renderAt(localMs: number): number {
    if (!this.ready) return LONG_AGO;
    const target = localMs - this.offset - this.delay;
    const el = localMs - this.lastRenderLocal;
    let r = target;
    if (this.rendered && el >= 0) {
      const free = this.lastRender + el;
      if (Math.abs(target - free) < RENDER_SNAP_MS) r = clamp(target, free - el * RENDER_SLEW, free + el * RENDER_SLEW);
    }
    this.rendered = true;
    this.lastRender = r;
    this.lastRenderLocal = localMs;
    return r;
  }
}

/** 받은 위치를 서버 시각과 함께 쌓고, ServerClock 이 정한 시각으로 보간한다 (그리기 중 할당 없음) */
export class InterpBuffer {
  private t = new Float64Array(RING);
  private x = new Float32Array(RING);
  private z = new Float32Array(RING);
  private yaw = new Float32Array(RING);
  private head = -1;
  private count = 0;

  push(t: number, x: number, z: number, yaw: number) {
    // 시각은 늘 앞으로만 (받는 쪽 흔들림으로 앞 것보다 이르게 찍히면 바로 뒤로 붙임)
    if (this.count > 0 && t <= this.t[this.head]) t = this.t[this.head] + 1;
    // 멈췄다가 다시 걷기 시작: 멈춘 자리를 직전 시각에 한 번 더 넣어 그 자리에서 출발하게
    if (this.count > 0 && t - this.t[this.head] > GAP_MS) {
      this.write(t - SEND_EVERY_MS, this.x[this.head], this.z[this.head], this.yaw[this.head]);
    }
    this.write(t, x, z, yaw);
  }

  /** 순간이동(입장·재접속): 쌓인 것을 버리고 그 자리에 둔다 */
  reset(t: number, x: number, z: number, yaw: number) {
    this.count = 0;
    this.head = -1;
    this.write(t, x, z, yaw);
  }

  private write(t: number, x: number, z: number, yaw: number) {
    this.head = (this.head + 1) % RING;
    this.t[this.head] = t;
    this.x[this.head] = x;
    this.z[this.head] = z;
    this.yaw[this.head] = yaw;
    this.count = Math.min(RING, this.count + 1);
  }

  /** renderT 시각의 위치를 out 에 쓴다. 없으면 false */
  sample(renderT: number, out: { x: number; z: number; yaw: number }): boolean {
    if (this.count === 0) return false;
    let newer = this.head;
    for (let k = 1; k < this.count; k++) {
      const older = (this.head - k + RING) % RING;
      if (this.t[older] <= renderT) {
        const span = this.t[newer] - this.t[older];
        const f = span > 0 ? clamp((renderT - this.t[older]) / span, 0, 1) : 1;
        out.x = this.x[older] + (this.x[newer] - this.x[older]) * f;
        out.z = this.z[older] + (this.z[newer] - this.z[older]) * f;
        out.yaw = lerpAngle(this.yaw[older], this.yaw[newer], f);
        return true;
      }
      newer = older;
    }
    // 가장 오래된 것보다 이전이거나 하나뿐: 가장 오래된/최신 값 유지
    const i = this.count === 1 || renderT >= this.t[this.head] ? this.head : newer;
    out.x = this.x[i];
    out.z = this.z[i];
    out.yaw = this.yaw[i];
    return true;
  }
}

// ---------- HUD ----------
/**
 * 기도 단계를 아직 받지 못했을 때 (입장 직후, 단계를 모르는 옛 서버): 10초 영차 수를 1단계(10번/10초)로 본다
 */
export function prayerFromGauge(yeongcha10s: number): PrayerState {
  return { level: 1, maxed: false, count: yeongcha10s, goal: 10, windowS: 10, celebrate: 0 };
}

/**
 * 마지막 서버 장면(p) 뒤 dtMs 가 지난 지금의 통 값 (TODO 085). 서버와 같은 속도(목표/창 초)로 계속 샌다.
 * 0 아래로는 가지 않고, 목표를 넘지 않는다. 다음 서버 장면이 오면 그 값으로 덮어쓴다.
 */
export function leakedCount(p: PrayerState, dtMs: number): number {
  if (p.windowS <= 0) return clamp(p.count, 0, p.goal);
  const leak = (p.goal / p.windowS) * (Math.max(0, dtMs) / 1000);
  return clamp(p.count - leak, 0, p.goal);
}

/** 게이지 띠 0~1: 지금 단계 창의 영차 수 / 목표. 3단계 달성이면 가득 */
export function prayerFill(p: PrayerState): number {
  if (p.maxed) return 1;
  return p.goal > 0 ? clamp(p.count / p.goal, 0, 1) : 0;
}

/** HUD 글: `2단계 · 영차 37/100 (30초)`, 달성 뒤 `3단계 달성! 영차 폭발` */
export function prayerLabel(p: PrayerState): string {
  if (p.maxed) return '3단계 달성! 영차 폭발';
  return `${p.level}단계 · 영차 ${Math.floor(p.count)}/${p.goal} (${p.windowS}초)`;
}

/** 축포와 함께 잠깐 띄우는 알림. tier 1 = 2단계로, 2 = 3단계로, 3 = 3단계 달성 */
export function prayerBanner(tier: number): string | null {
  switch (tier) {
    case 1:
      return '🎆 2단계! 30초에 영차 100번';
    case 2:
      return '🎆 3단계! 60초에 영차 1000번';
    case 3:
      return '🎆 3단계 달성! 영차 폭발';
    default:
      return null;
  }
}

/** 줄 매듭 자리 (%): 0 = 숏 끝, 50 = 가운데, 100 = 롱 끝 */
export function tugKnotPct(pos: number): number {
  return clamp(50 + pos / 2, 0, 100);
}

/** `롱 3승 : 숏 2승` */
export function tugScoreLabel(t: TugState): string {
  return `롱 ${t.longWins}승 : 숏 ${t.shortWins}승`;
}

/** 이겼을 때 잠깐 띄우는 알림 (winner 0 = 없음) */
export function tugBanner(winner: number): string | null {
  if (winner === 1) return '🐂 롱 승리!';
  if (winner === 2) return '🐻 숏 승리!';
  return null;
}

/** 롱:숏 비율 (%). 둘 다 0이면 null */
export function longShortPct(long: number, short: number): { long: number; short: number } | null {
  const total = long + short;
  if (total <= 0) return null;
  const l = Math.round((long / total) * 100);
  return { long: l, short: 100 - l };
}

// ---------- 주소 ----------
/** 실시간 서버 주소: 운영은 VITE_REALTIME_URL(wss://api…/ws/temple), 개발은 같은 호스트의 /ws/temple (Vite 프록시) */
export function realtimeUrl(envUrl: string | undefined, loc: { protocol: string; host: string }): string {
  if (envUrl && envUrl.trim()) return envUrl.trim();
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/ws/temple`;
}

export function statusUrl(wsUrl: string): string {
  return `${wsUrl.replace(/^ws(s?):\/\//, 'http$1://').replace(/\/+$/, '')}/status`;
}
