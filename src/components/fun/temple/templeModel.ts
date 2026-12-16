// 주식 기도원 순수 규칙 (TODO 066). 통신 규칙·상수는 실시간 서버 rs-indicator/realtime/src/rules.rs 와 똑같아야 한다.
// 서버 좌표는 cm(정수), 3D 장면은 m. yaw 바이트 b → θ = b/256·2π, 바라보는 방향 (cos θ, sin θ) (x, z).
import { X_MAX, X_MIN, Z_MAX, Z_MIN, isTpDest, roomFromByte, type Obstacles, type RoomId, type TpDest, type Zone } from './templeWorld.ts';

// ---------- 서버와 같은 상수 ----------
// 세계 범위·입장 자리·구역·순간이동 발판은 templeWorld (TODO 101 B, 서버 rules.rs "세계 배치" 와 같음)
export { SPAWN_YAW, SPAWN_Z, X_MAX, X_MIN, Z_MAX, Z_MIN, type Obstacles } from './templeWorld.ts';
export const MAX_SPEED_CM_S = 850; // 서버 상한 (TODO 103: 600 → 850)
export const NICK_MAX_CHARS = 12;
export const SHIRT_SIZE = 64;
export const SHIRT_MAX_BYTES = 6 * 1024;
/** 관 하나의 자리 (TODO 101: 세계 하나에 100명) */
export const HALL_CAP = 100;
/** 관 수 (TODO 087·101: 1관이 차야 2관이 열림, 둘 다 차면 대기열) */
export const MAX_HALLS = 2;

export const OP_MOVE = 1;
export const OP_SHOUT = 2;
export const OP_GAUGE = 3;
/** 게이지 (TODO 101: 방 바이트): `[3][room][영+차 10초:u16][long:u16][short:u16]` (8바이트) */
export const GAUGE_BYTES = 8;
/** 기도 단계 (TODO 080, 101 방 바이트): `[5][room][level][maxed][count:u16][goal:u16][window_s][celebrate]` (10바이트) */
export const OP_PRAYER = 5;
export const PRAYER_BYTES = 10;
/** 롱·숏 전체 합계 (TODO 115): `[7][players:u16][long:u16][short:u16]` (7바이트). 6 은 옛 줄다리기 번호라 다시 쓰지 않음 */
export const OP_LONG_SHORT = 7;
export const LONG_SHORT_BYTES = 7;

export const SHOUTS = ['영', '차', '롱', '숏'] as const;
export type ShoutCode = 0 | 1 | 2 | 3;
export const SHOUT_YEONG: ShoutCode = 0;
export const SHOUT_CHA: ShoutCode = 1;
export const SHOUT_LONG: ShoutCode = 2;
export const SHOUT_SHORT: ShoutCode = 3;
/** 점프 (TODO 070): 외치기와 같은 길(op 2)로 오가지만 말풍선·게이지·롱숏에는 쓰지 않는다 */
export const JUMP_CODE = 4;
/** 절 (TODO 109, 108배): 외치기와 같은 길. 받는 쪽은 그 개미의 절 수 +1. 서버 rules.rs SHOUT_BOW 와 같은 값 */
export const BOW_CODE = 5;
/** 108배 마침 (서버 → 화면만): 이 절이 108번째. 서버 SHOUT_BOW_DONE */
export const BOW_DONE_CODE = 6;
/** 108배 */
export const BOW_GOAL = 108;
/** 자동 절하기 간격 (ms): 서버 최소 간격 1.2초보다 넉넉히. 108배 = 약 2분 42초 */
export const BOW_EVERY_MS = 1500;
/** 마친 뒤 '108배 완료' 를 보이는 시간 (ms) */
export const BOW_DONE_SHOW_MS = 10_000;

/** 머리 위 절 표: 마친 뒤 10초는 완료, 절 수가 있으면 🙏 n/108, 아니면 없음 */
export function bowTagText(bows: number, doneUntil: number, now: number): string | null {
  if (doneUntil > now) return '🎉 108배 완료';
  if (bows > 0) return `🙏 ${bows}/${BOW_GOAL}`;
  return null;
}

// ---------- 화면 쪽 상수 ----------
export const WALK_SPEED_CM_S = 650; // 서버 상한(850)보다 약 30% 느리게 (TODO 103: 450 → 650)
/** 내 개미 다리 흔들기 빠르기 (rad/s, 조이스틱 끝까지): 걷기 속도를 따라 (예전 450 cm/s 에 10) */
export const WALK_LEG_RATE = (10 * WALK_SPEED_CM_S) / 450;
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

export function encodeBow(): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(OP_SHOUT, BOW_CODE);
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
  /** bows: 절한 사람 (TODO 109), done = 그 절이 108번째 */
  | { type: 'shouts'; items: { id: number; code: ShoutCode }[]; jumps: number[]; bows: { id: number; done: boolean }[] }
  | { type: 'gauge'; room: RoomId; yeongcha: number; long: number; short: number }
  | ({ type: 'prayer'; room: RoomId } & PrayerState)
  | ({ type: 'longShort' } & LongShortTotals);

/** 롱·숏 전체 합계 (TODO 115): 모든 관의 사람 수와 그 사람들의 롱·숏 개수 */
export interface LongShortTotals {
  players: number;
  long: number;
  short: number;
}

/** 기도 단계 (관마다 서버가 정함). celebrate: 0 = 없음, 1..3 = 축포 크기 (단계가 오른 바로 그 1초에만) */
export interface PrayerState {
  level: number;
  maxed: boolean;
  count: number;
  goal: number;
  /** 새는 중이면 가득 찬 통이 다 새는 시간 (초), 0 = 안 샘 (누가 외치는 중이거나 쉰 지 3초 안) */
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
    const bows: { id: number; done: boolean }[] = [];
    for (let i = 0; i < n; i++) {
      const o = 2 + i * 3;
      const code = v.getUint8(o + 2);
      if (code <= 3) items.push({ id: v.getUint16(o, true), code: code as ShoutCode });
      else if (code === JUMP_CODE) jumps.push(v.getUint16(o, true));
      else if (code === BOW_CODE || code === BOW_DONE_CODE) bows.push({ id: v.getUint16(o, true), done: code === BOW_DONE_CODE });
    }
    return { type: 'shouts', items, jumps, bows };
  }
  // 게이지·기도: op 바로 뒤 방 바이트 (TODO 101). 모르는 방이면 버림
  if (op === OP_GAUGE) {
    if (v.byteLength !== GAUGE_BYTES) return null;
    const room = roomFromByte(v.getUint8(1));
    if (!room) return null;
    return { type: 'gauge', room, yeongcha: v.getUint16(2, true), long: v.getUint16(4, true), short: v.getUint16(6, true) };
  }
  if (op === OP_PRAYER) {
    if (v.byteLength !== PRAYER_BYTES) return null;
    const room = roomFromByte(v.getUint8(1));
    const level = v.getUint8(2);
    if (!room || level < 1 || level > 3) return null;
    return {
      type: 'prayer',
      room,
      level,
      maxed: v.getUint8(3) === 1,
      count: v.getUint16(4, true),
      goal: v.getUint16(6, true),
      windowS: v.getUint8(8),
      celebrate: Math.min(3, v.getUint8(9)),
    };
  }
  if (op === OP_LONG_SHORT) {
    if (v.byteLength !== LONG_SHORT_BYTES) return null;
    return { type: 'longShort', players: v.getUint16(1, true), long: v.getUint16(3, true), short: v.getUint16(5, true) };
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
  /** 미국 사원 팻말 'NASDAQ:AAPL' (TODO 096 Phase C). 서버는 늘 보내고(없으면 null), 여기선 글일 때만 담음 */
  sign?: string;
  /** 지금 절 수 (TODO 109, welcome 에만. 0..107). 옛 서버는 없음 = 0 */
  bows?: number;
}

export type TempleErrorCode =
  | 'full_all'
  | 'disabled'
  | 'bad_join'
  | 'bad_nick'
  | 'bad_shirt'
  | 'too_many'
  | 'timeout'
  | 'idle'
  | 'slow'
  | 'queue_timeout';

export type ServerText =
  /** chat: 채팅 스위치 (TODO 093). 칸이 없는 옛 서버면 true */
  /** world: 2 = 방이 있는 세계 하나 (TODO 101, 예전 room 칸은 없음) */
  | { t: 'welcome'; id: number; world: number; hall: number; players: TemplePlayer[]; chat: boolean }
  | { t: 'join'; player: TemplePlayer }
  | { t: 'leave'; id: number }
  /** 사원이 가득 차 대기열에서 기다리는 중 (TODO 087). pos 는 1부터 */
  | { t: 'queue'; pos: number; ahead: number }
  | { t: 'error'; code: TempleErrorCode | string }
  /** 채팅 한 줄 (TODO 093): 서버가 정리한 글, 보낸 사람 id */
  | { t: 'chat'; id: number; text: string }
  | { t: 'chat_off' }
  | { t: 'chat_on' }
  /** 팻말이 바뀜 (TODO 096, 미국 사원): 보낸 나를 포함해 관 전체에. null = 내림 */
  | { t: 'sign'; id: number; sign: string | null }
  /** 순간이동 (TODO 101): 그 개미를 도착 자리(cm)로 바로 옮김 (미끄러지지 않게) */
  | { t: 'tp'; id: number; to: TpDest; x: number; z: number };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function toPlayer(o: unknown): TemplePlayer | null {
  if (typeof o !== 'object' || o === null) return null;
  const r = o as Record<string, unknown>;
  if (!isNum(r.id) || !isStr(r.nick) || !isStr(r.shirt) || !isNum(r.x) || !isNum(r.z) || !isNum(r.yaw)) return null;
  const stance = r.stance === 'long' || r.stance === 'short' ? r.stance : null;
  const p: TemplePlayer = { id: r.id, nick: r.nick, shirt: r.shirt, x: r.x, z: r.z, yaw: r.yaw, stance };
  if (validSign(r.sign)) p.sign = r.sign;
  if (isNum(r.bows) && r.bows > 0 && r.bows < BOW_GOAL) p.bows = Math.floor(r.bows);
  return p;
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
      if (!isNum(r.id) || !isNum(r.hall) || !Array.isArray(r.players)) return null;
      const players = r.players.map(toPlayer).filter((p): p is TemplePlayer => p !== null);
      return { t: 'welcome', id: r.id, world: isNum(r.world) ? r.world : 1, hall: r.hall, players, chat: r.chat !== false };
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
    case 'chat':
      return isNum(r.id) && isStr(r.text) && r.text.length > 0 ? { t: 'chat', id: r.id, text: r.text } : null;
    case 'chat_off':
      return { t: 'chat_off' };
    case 'chat_on':
      return { t: 'chat_on' };
    case 'sign':
      // 칸이 없거나 null = 내림. 모양이 틀린 글은 통째로 버림 (서버는 검사한 것만 보냄)
      if (!isNum(r.id)) return null;
      if (r.sign === null || r.sign === undefined) return { t: 'sign', id: r.id, sign: null };
      return validSign(r.sign) ? { t: 'sign', id: r.id, sign: r.sign } : null;
    case 'tp':
      return isNum(r.id) && isTpDest(r.to) && isNum(r.x) && isNum(r.z) ? { t: 'tp', id: r.id, to: r.to, x: r.x, z: r.z } : null;
    default:
      return null;
  }
}

/** 순간이동 요청 (TODO 101): 발판 위에 1초 서 있으면 보냄. 서버가 발판·3초 간격을 보고 조용히 거르거나 모두에게 tp 를 돌림 */
export function encodeTp(to: TpDest): string {
  return JSON.stringify({ t: 'tp', to });
}

// ---------- 채팅 (TODO 093) ----------
// 아무것도 저장하지 않는다: 서버는 돌리고 잊고, 화면은 최근 100줄만 메모리에 둔다 (localStorage 에도 안 씀).
// 규칙은 서버 rules.rs (sanitize_chat, ChatGuard) 와 같다. 여기서는 보내기 전에 미리 알려 주는 용도.

/** 한 줄 최대 글자 수 (유니코드 문자 기준, 서버 CHAT_MAX_CHARS) */
export const CHAT_MAX_CHARS = 80;
/** 화면에 두는 최근 채팅 수 */
export const CHAT_RING_SIZE = 100;
/** 서버 토큰 버킷과 같음: 초당 1번, 몰아서 3번. 같은 말은 5초 안에 다시 못 보냄 */
export const CHAT_RATE_PER_S = 1;
export const CHAT_BURST = 3;
export const CHAT_DUP_MS = 5000;
/** 휴대폰에서 채팅 창을 닫아 두었을 때 장면 위에 잠깐 보이는 줄 수·시간 */
export const CHAT_PEEK_COUNT = 3;
export const CHAT_PEEK_MS = 5000;

const LINK_RE = /[a-z0-9]\.([a-z]{2,})(.?)/g;
const LINK_TLDS = new Set(['com', 'net', 'org', 'kr', 'io', 'gg', 'me', 'ly', 'xyz', 'co', 'app', 'site', 'link']);

/** 서버와 같은 정리: 제어·보이지 않는 문자 → 공백, 공백 모으기(앞뒤 자르기) */
export function cleanChat(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const c = ch.codePointAt(0) ?? 0;
    // 제어 문자 (C0·DEL·C1), 보이지 않거나 글 방향을 뒤집는 문자
    const drop =
      c <= 0x1f || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x202a && c <= 0x202e) || (c >= 0x2060 && c <= 0x2064) || c === 0xfeff;
    out += drop ? ' ' : ch;
  }
  return out.split(/\s+/).filter(Boolean).join(' ');
}

/** 유니코드 문자 수 (이모지 하나 = 1) */
export const chatLength = (text: string) => Array.from(text).length;

/** http·www. 또는 `단어.끝/`·`단어.com` 꼴 (서버 has_link 와 같음) */
export function hasLink(text: string): boolean {
  const lower = text.toLowerCase();
  if (lower.includes('http') || lower.includes('www.')) return true;
  const re = new RegExp(LINK_RE.source, 'g');
  for (let m = re.exec(lower); m; m = re.exec(lower)) {
    re.lastIndex = m.index + 1; // 겹치는 후보도 봄 (open.kakao.com)
    const next = m[2];
    if (next === '/') return true;
    if (LINK_TLDS.has(m[1]) && !/[a-z0-9]/.test(next)) return true;
  }
  return false;
}

export type ChatCheck = { ok: true; text: string } | { ok: false; reason: 'empty' | 'long' | 'link' };

/** 보내기 전 검사. ok 면 정리된 글 (욕 가리기는 서버가 함) */
export function checkChat(raw: string): ChatCheck {
  const text = cleanChat(raw);
  if (!text) return { ok: false, reason: 'empty' };
  if (chatLength(text) > CHAT_MAX_CHARS) return { ok: false, reason: 'long' };
  if (hasLink(text)) return { ok: false, reason: 'link' };
  return { ok: true, text };
}

/** 서버 ChatGuard 와 같은 제한 (시각은 ms). 넘기면 서버가 조용히 버리므로 화면에서 미리 막고 알린다 */
export class ChatLimiter {
  private tokens = CHAT_BURST;
  private lastMs: number;
  private last: { text: string; at: number } | null = null;

  constructor(nowMs: number) {
    this.lastMs = nowMs;
  }

  /** 'ok' 면 보내도 됨 (몫을 씀) */
  take(text: string, nowMs: number): 'ok' | 'rate' | 'repeat' {
    if (this.last && this.last.text === text && nowMs - this.last.at < CHAT_DUP_MS) return 'repeat';
    const dt = Math.max(0, nowMs - this.lastMs) / 1000;
    this.lastMs = nowMs;
    this.tokens = Math.min(CHAT_BURST, this.tokens + dt * CHAT_RATE_PER_S);
    if (this.tokens < 1) return 'rate';
    this.tokens -= 1;
    this.last = { text, at: nowMs };
    return 'ok';
  }
}

export interface ChatEntry {
  /** 화면 key (받은 순서) */
  key: number;
  id: number;
  /** 받은 때의 닉네임 (보낸 사람이 나가도 남음) */
  nick: string;
  text: string;
  self: boolean;
  /**
   * 말한 사람이 선 구역 (TODO 101 D2). 서버 채팅 소식에는 위치가 없어서, 받은 때 화면에 그려진 그 개미 위치로
   * zoneOf 를 계산해 붙인다 (다른 사람은 보간 지연만큼 늦은 자리). 개미를 모르면 null (구역 표시 없음)
   */
  zone: Zone | null;
  /** 알림 줄 (TODO 109: 108배 마침). 이름 없이 흐린 글로 보임 */
  system?: boolean;
}

/** 크기가 정해진 원형 버퍼: 가득 차면 가장 오래된 것부터 밀려난다 */
export class ChatRing<T> {
  private buf: (T | undefined)[];
  private start = 0;
  private len = 0;
  readonly capacity: number;

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.buf = Array.from<T | undefined>({ length: this.capacity });
  }

  push(item: T) {
    if (this.len < this.capacity) {
      this.buf[(this.start + this.len) % this.capacity] = item;
      this.len += 1;
    } else {
      this.buf[this.start] = item;
      this.start = (this.start + 1) % this.capacity;
    }
  }

  get size(): number {
    return this.len;
  }

  /** 오래된 것 → 최근 것 */
  toArray(): T[] {
    const out: T[] = [];
    for (let i = 0; i < this.len; i++) {
      const v = this.buf[(this.start + i) % this.capacity];
      if (v !== undefined) out.push(v);
    }
    return out;
  }

  clear() {
    this.buf = Array.from<T | undefined>({ length: this.capacity });
    this.start = 0;
    this.len = 0;
  }
}

export function chatRejectText(reason: 'long' | 'link' | 'rate' | 'repeat'): string {
  switch (reason) {
    case 'long':
      return `${CHAT_MAX_CHARS}자까지 보낼 수 있어요.`;
    case 'link':
      return '링크·주소는 보낼 수 없어요.';
    case 'rate':
      return '조금 천천히 보내 주세요.';
    case 'repeat':
      return '같은 말은 5초 뒤에 다시 보낼 수 있어요.';
  }
}

// ---------- 팻말 (TODO 096, 미국 사원) ----------
// 한 사람에 하나, 'NASDAQ:AAPL' 꼴 (TradingView 심볼). 저장하지 않음 (이 브라우저에 마지막 팻말만 기억).
// 규칙은 서버 rules.rs (validate_sign, SignGuard) 와 같다: 서버는 틀리거나 너무 잦거나 같은 팻말을 조용히 버린다.

/** 서버 SIGN_MIN_INTERVAL_S: 입장 뒤 바꾸기는 5초에 한 번 (입장 때 든 팻말은 세지 않음) */
export const SIGN_MIN_INTERVAL_S = 5;
/** 화면에서는 이만큼 더 기다림: 보내는 길이 흔들려 서버에 5초보다 조금 빨리 닿아 버려지지 않게 */
export const SIGN_SEND_MARGIN_MS = 300;
export const SIGN_MARKET_MAX = 10;
export const SIGN_TICKER_MAX = 12;
/** 이 브라우저에 기억하는 마지막 팻말 */
export const SIGN_KEY = 'temple_sign_v1';
const SIGN_RE = /^[A-Z]{1,10}:[A-Z0-9.-]{1,12}$/;

/** 서버 validate_sign 과 같음: 시장 1~10자 A-Z, ':' , 티커 1~12자 A-Z·0-9·'.'·'-' */
export function validSign(v: unknown): v is string {
  return typeof v === 'string' && SIGN_RE.test(v);
}

/** 찾기 결과의 시장·티커 → 팻말 ('NASDAQ:AAPL'). 모양이 틀리면 null */
export function signOf(market: string, code: string): string | null {
  const s = `${market.trim().toUpperCase()}:${code.trim().toUpperCase()}`;
  return validSign(s) ? s : null;
}

/** 'NASDAQ:AAPL' → { market: 'NASDAQ', ticker: 'AAPL' } */
export function splitSign(sign: string): { market: string; ticker: string } {
  const i = sign.indexOf(':');
  return i < 0 ? { market: '', ticker: sign } : { market: sign.slice(0, i), ticker: sign.slice(i + 1) };
}

/** 저장값 → 팻말 (틀리면 null) */
export function parseStoredSign(raw: string | null): string | null {
  return validSign(raw) ? raw : null;
}

export type SignCheck = { kind: 'ok' } | { kind: 'same' } | { kind: 'wait'; waitMs: number };

/**
 * 서버 SignGuard 와 같은 제한 (시각은 ms). current = 서버가 아는 내 팻말.
 * 같은 팻말은 몫을 쓰지 않고 버리고(same), 마지막으로 받아들인 바꾸기에서 5초(+여유)가 안 지났으면 wait.
 */
export class SignLimiter {
  private current: string | null;
  private lastMs: number | null = null;

  constructor(current: string | null) {
    this.current = current;
  }

  /** 입장(다시 입장 포함): 입장 때 든 팻말은 바꾸기로 세지 않음 */
  reset(current: string | null) {
    this.current = current;
    this.lastMs = null;
  }

  /** 서버가 알린 내 팻말 (관에 돌린 sign 소식) */
  confirm(sign: string | null) {
    this.current = sign;
  }

  get sign(): string | null {
    return this.current;
  }

  /** 다음 바꾸기까지 남은 ms (0 = 지금 됨) */
  waitMs(nowMs: number): number {
    if (this.lastMs === null) return 0;
    return Math.max(0, this.lastMs + SIGN_MIN_INTERVAL_S * 1000 + SIGN_SEND_MARGIN_MS - nowMs);
  }

  check(sign: string | null, nowMs: number): SignCheck {
    if (sign === this.current) return { kind: 'same' };
    const w = this.waitMs(nowMs);
    return w > 0 ? { kind: 'wait', waitMs: w } : { kind: 'ok' };
  }

  /** ok 면 보내도 됨 (몫을 쓰고 지금 팻말로 기억) */
  take(sign: string | null, nowMs: number): SignCheck {
    const c = this.check(sign, nowMs);
    if (c.kind === 'ok') {
      this.lastMs = nowMs;
      this.current = sign;
    }
    return c;
  }
}

/** 기다려야 할 때 안내 글 (보이는 초는 여유를 뺀 서버 기준: 5 → 1) */
export function signWaitText(waitMs: number): string {
  return `잠시 후 다시 바꿀 수 있어요 (${Math.max(1, Math.ceil((waitMs - SIGN_SEND_MARGIN_MS) / 1000))}초)`;
}

export interface TempleJoinMsg {
  nick: string;
  shirt: string;
  sign?: string | null;
}

/** 입장 JSON. 사원(room)은 고르지 않음 (TODO 101: 세계 하나, 서버는 room 칸이 없어도 됨). 팻말은 모양이 맞을 때만 (어디서나 들 수 있음) */
export function encodeJoin(j: TempleJoinMsg): string {
  const msg: Record<string, string> = { t: 'join', nick: j.nick, shirt: j.shirt };
  if (validSign(j.sign)) msg.sign = j.sign;
  return JSON.stringify(msg);
}

/** 입장 뒤 팻말 바꾸기 (null = 내리기) */
export function encodeSign(sign: string | null): string {
  return JSON.stringify({ t: 'sign', sign: validSign(sign) ? sign : null });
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
 * 기도 단계를 아직 받지 못했을 때 (입장 직후, 단계를 모르는 옛 서버): 10초 영차 수를 1단계(10번)로 본다
 */
export function prayerFromGauge(yeongcha10s: number): PrayerState {
  return { level: 1, maxed: false, count: yeongcha10s, goal: 10, windowS: 0, celebrate: 0 };
}

/**
 * 마지막 서버 장면(p) 뒤 dtMs 가 지난 지금의 통 값 (TODO 085). 새는 중이면(windowS > 0) 서버와 같은 속도(목표/초)로 줄인다.
 * 외치는 동안은 windowS 가 0 이라 그대로.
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

/** HUD 글: `2단계 · 영차 37/100`, 3초 쉬어 새는 중이면 `2단계 · 37/100 줄어드는 중`, 달성 뒤 `3단계 달성! 영차 폭발` */
export function prayerLabel(p: PrayerState): string {
  if (p.maxed) return '3단계 달성! 영차 폭발';
  const n = `${Math.floor(p.count)}/${p.goal}`;
  return p.windowS > 0 && p.count > 0 ? `${p.level}단계 · ${n} 줄어드는 중` : `${p.level}단계 · 영차 ${n}`;
}

/** 축포와 함께 잠깐 띄우는 알림. tier 1 = 2단계로, 2 = 3단계로, 3 = 3단계 달성 */
export function prayerBanner(tier: number): string | null {
  switch (tier) {
    case 1:
      return '🎆 2단계! 다음은 영차 100번';
    case 2:
      return '🎆 3단계! 다음은 영차 1000번';
    case 3:
      return '🎆 3단계 달성! 영차 폭발';
    default:
      return null;
  }
}

/** 한 사람이 걸 수 있는 롱 + 숏 개수 (서버 LS_MAX_PER_PLAYER) */
export const LS_MAX_PER_PLAYER = 10;

export interface LongShortOwn {
  long: number;
  short: number;
}

/** 롱(true)/숏(false) 한 번 (서버 LongShort::press 와 같음): 10개를 다 썼으면 반대쪽에서 하나 옮겨 오고, 옮길 것이 없으면 그대로 */
export function pressLongShort(own: LongShortOwn, long: boolean): LongShortOwn {
  const full = own.long + own.short >= LS_MAX_PER_PLAYER;
  if (full && (long ? own.short : own.long) === 0) return own;
  const take = full ? 1 : 0;
  return long ? { long: own.long + 1, short: own.short - take } : { long: own.long - take, short: own.short + 1 };
}

/** 지금 들어와 있는 사람들로 채울 수 있는 최대 개수 */
export const longShortMax = (t: LongShortTotals) => t.players * LS_MAX_PER_PLAYER;

/** 막대 너비 (%, 최대 개수 대비): 롱은 왼쪽에서, 숏은 오른쪽에서. 합이 100 을 넘지 않음 */
export function longShortBar(t: LongShortTotals): { long: number; short: number } {
  const max = Math.max(longShortMax(t), t.long + t.short);
  if (max <= 0) return { long: 0, short: 0 };
  return { long: (t.long / max) * 100, short: (t.short / max) * 100 };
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

// ---------- 가로 휴대폰 (TODO 101 D5, 전 100) ----------
/** 낮은 가로 화면: 이때 사원 안이면 사이트 아래 메뉴 바를 숨김 (index.css 의 같은 조건 + pointer: coarse) */
export const LOW_LANDSCAPE_QUERY = '(orientation: landscape) and (max-height: 500px)';
/** 전체화면 안내를 봤음 (이 브라우저에 기억) */
export const LANDSCAPE_HINT_KEY = 'temple.landscapeHint';

/** "가로 화면은 전체화면(⛶)이 더 넓어요" 안내를 띄울까: 터치 기기 · 낮은 가로 · 전체화면 아님 · 입장함 · 아직 안 봄 */
export function landscapeHintVisible(o: { touch: boolean; lowLandscape: boolean; full: boolean; inside: boolean; seen: boolean }): boolean {
  return o.touch && o.lowLandscape && !o.full && o.inside && !o.seen;
}

// ---------- 휴대폰 조작 배치 (TODO 095) ----------
/** 오른손잡이(기본) = 왼쪽 아래 조이스틱 + 오른쪽 아래 행동 버튼, 왼손잡이 = 좌우를 바꿈 */
export type TouchHand = 'right' | 'left';
export const HAND_KEY = 'temple_hand_v1';

/** 저장값 → 손 (모르는 값·없음은 오른손잡이) */
export function parseHand(raw: string | null): TouchHand {
  return raw === 'left' ? 'left' : 'right';
}

/** 조이스틱 자리: 화면 아래 60% 중 엄지 쪽 절반 (위 40% 는 어느 쪽이든 카메라 끌기) */
export const STICK_ZONE_TOP = 0.4;

/** 누른 자리(덮개 안 비율 fx·fy, 0~1)가 조이스틱 자리인지 */
export function inStickZone(fx: number, fy: number, hand: TouchHand): boolean {
  if (fy < STICK_ZONE_TOP) return false;
  return hand === 'right' ? fx < 0.5 : fx >= 0.5;
}

/** 휴대폰 행동 버튼 하나: 동그라미 지름(size), 바깥 모서리(오른손잡이면 오른쪽)에서의 거리 side, 아래에서의 거리 bottom (px) */
export interface TouchActionSlot {
  id: 'yeongcha' | 'jump' | 'long' | 'short' | 'bow';
  size: number;
  side: number;
  bottom: number;
}

/** 행동 버튼 묶음 (엄지 호): 모서리에 큰 영차, 그 안쪽 위에 점프, 위에 작은 롱·숏, 롱 안쪽에 절 (TODO 109) */
export const TOUCH_ACTIONS: readonly TouchActionSlot[] = [
  { id: 'yeongcha', size: 72, side: 0, bottom: 0 },
  { id: 'jump', size: 56, side: 78, bottom: 28 },
  { id: 'long', size: 48, side: 70, bottom: 102 },
  { id: 'short', size: 48, side: 12, bottom: 88 },
  // 절 (TODO 109): 롱 바깥쪽 위 (묶음 폭 164px 안, 다른 버튼과 8px 넘게 띄움)
  { id: 'bow', size: 44, side: 120, bottom: 130 },
];

/** 묶음 상자 크기 (px): 모든 버튼을 담음. 상자 안의 틈을 눌러도 카메라가 돌지 않는다 */
export const TOUCH_ACTIONS_BOX = {
  width: Math.max(...TOUCH_ACTIONS.map((a) => a.side + a.size)),
  height: Math.max(...TOUCH_ACTIONS.map((a) => a.bottom + a.size)),
};
