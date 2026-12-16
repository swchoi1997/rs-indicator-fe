// 주식 기도원 WebSocket (TODO 066). 이동은 10Hz 로 모아 보내고, 가만히 있으면 아무것도 보내지 않는다.
// 끊기면 1·2·4초 뒤 최대 3번 다시 붙는다 (다시 붙어도 소용없는 오류는 바로 멈춤).
import {
  RECONNECT_DELAYS_MS,
  SEND_EVERY_MS,
  decodeServerBinary,
  encodeJoin,
  encodeMove,
  encodeSign,
  encodeBow,
  encodeJump,
  encodeShout,
  encodeTp,
  isFinalError,
  parseServerText,
  type LongShortTotals,
  type PosEntry,
  type PrayerState,
  type ShoutCode,
  type TemplePlayer,
} from './templeModel';
import type { RoomId, TpDest } from './templeWorld';

export interface TempleJoin {
  nick: string;
  shirt: string; // base64 PNG
  /** 팻말 'NASDAQ:AAPL' (TODO 096, 101 어디서나). 없으면 null. 다시 붙을 때도 지금 팻말로 들어감 */
  sign?: string | null;
}

export interface TempleWelcome {
  id: number;
  /** 2 = 방이 있는 세계 하나 (TODO 101) */
  world: number;
  hall: number;
  players: TemplePlayer[];
  /** 채팅 스위치 (TODO 093) */
  chat: boolean;
}

/** queued: 사원이 가득 차 대기열에서 기다리는 중 (TODO 087, 자동으로 다시 붙지 않음) */
export type SocketState = 'connecting' | 'open' | 'reconnecting' | 'queued' | 'closed';

export interface SocketHandlers {
  onState: (state: SocketState, errorCode?: string) => void;
  /** 대기열 순번 (1부터). 바뀔 때마다 */
  onQueue: (pos: number) => void;
  onWelcome: (w: TempleWelcome) => void;
  onJoin: (p: TemplePlayer) => void;
  onLeave: (id: number) => void;
  onSnapshot: (entries: PosEntry[], serverMs: number, receivedAt: number) => void;
  onShouts: (items: { id: number; code: ShoutCode }[]) => void;
  onJumps: (ids: number[]) => void;
  /** 절 (TODO 109): 나 포함. done = 108번째 절 (서버는 이미 0 으로 돌림) */
  onBows: (items: { id: number; done: boolean }[]) => void;
  /** 방마다 (TODO 101: 국내관·미국관 각각) */
  onGauge: (room: RoomId, g: { yeongcha: number; long: number; short: number }) => void;
  /** 기도 단계 (TODO 080): 1초마다 게이지 바로 뒤. celebrate > 0 이면 막 단계가 오름 */
  onPrayer: (room: RoomId, p: PrayerState) => void;
  /** 롱·숏 전체 합계 (TODO 115): 0.1초 틱마다 바뀌었을 때, 키프레임(1초)마다 */
  onLongShort: (t: LongShortTotals) => void;
  /** 순간이동 (TODO 101): 그 개미가 도착 자리(cm)로 옮겨짐 (나 포함) */
  onTeleport: (id: number, to: TpDest, x: number, z: number) => void;
  /** 채팅 한 줄 (TODO 093): 내 글도 서버를 거쳐 돌아온다 */
  onChat: (id: number, text: string) => void;
  /** 관리자 채팅 스위치가 바뀜 (welcome 의 값은 onWelcome 으로) */
  onChatEnabled: (on: boolean) => void;
  /** 팻말이 바뀜 (TODO 096): 내 바꾸기도 서버를 거쳐 돌아온다. null = 내림 */
  onSign: (id: number, sign: string | null) => void;
}

export class TempleSocket {
  private ws: WebSocket | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private closedByUs = false;
  private lastError: string | null = null;
  private joined = false;
  private queued = false;
  private paused = false;
  // 보낼 내 위치 (cm) — 바뀌었을 때만 보냄
  private local = { x: 0, z: 0, yaw: 0, t: 0, dirty: false };

  private url: string;
  private join: TempleJoin;
  private h: SocketHandlers;

  constructor(url: string, join: TempleJoin, handlers: SocketHandlers) {
    this.url = url;
    this.join = join;
    this.h = handlers;
  }

  connect() {
    this.closedByUs = false;
    this.lastError = null;
    this.joined = false;
    this.queued = false;
    this.h.onState(this.attempts === 0 ? 'connecting' : 'reconnecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch (err) {
      console.error('기도원 서버 주소로 연결하지 못했습니다:', err);
      this.onClose();
      return;
    }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(encodeJoin(this.join));
    ws.onmessage = (e: MessageEvent) => this.onMessage(e.data);
    ws.onerror = () => {
      // 이어서 onclose 가 온다
    };
    ws.onclose = () => {
      if (this.ws === ws) this.onClose();
    };
    this.ws = ws;
  }

  private onMessage(data: unknown) {
    if (typeof data === 'string') {
      const m = parseServerText(data);
      if (!m) return;
      if (m.t === 'welcome') {
        this.joined = true;
        this.queued = false;
        this.attempts = 0;
        this.local.dirty = false;
        this.startSending();
        this.h.onState('open');
        this.h.onWelcome({ id: m.id, world: m.world, hall: m.hall, players: m.players, chat: m.chat });
      } else if (m.t === 'join') this.h.onJoin(m.player);
      else if (m.t === 'chat') this.h.onChat(m.id, m.text);
      else if (m.t === 'chat_off' || m.t === 'chat_on') this.h.onChatEnabled(m.t === 'chat_on');
      else if (m.t === 'leave') this.h.onLeave(m.id);
      else if (m.t === 'sign') this.h.onSign(m.id, m.sign);
      else if (m.t === 'tp') this.h.onTeleport(m.id, m.to, m.x, m.z);
      else if (m.t === 'queue') {
        if (!this.queued) {
          this.queued = true;
          this.h.onState('queued');
        }
        this.h.onQueue(m.pos);
      } else if (m.t === 'error') this.lastError = this.queued && m.code === 'idle' ? 'queue_timeout' : m.code;
      return;
    }
    if (!(data instanceof ArrayBuffer)) return;
    const b = decodeServerBinary(data);
    if (!b) return;
    if (b.type === 'snapshot') this.h.onSnapshot(b.entries, b.serverMs, performance.now());
    else if (b.type === 'shouts') {
      if (b.items.length > 0) this.h.onShouts(b.items);
      if (b.jumps.length > 0) this.h.onJumps(b.jumps);
      if (b.bows.length > 0) this.h.onBows(b.bows);
    } else if (b.type === 'gauge') this.h.onGauge(b.room, { yeongcha: b.yeongcha, long: b.long, short: b.short });
    else if (b.type === 'longShort') this.h.onLongShort({ players: b.players, long: b.long, short: b.short });
    else this.h.onPrayer(b.room, { level: b.level, maxed: b.maxed, count: b.count, goal: b.goal, windowS: b.windowS, celebrate: b.celebrate });
  }

  private onClose() {
    this.stopSending();
    this.ws = null;
    this.joined = false;
    if (this.closedByUs) return;
    const err = this.lastError;
    // 대기 중 끊기면 줄에서 빠진 것이라 자동으로 다시 붙지 않는다 (붙으면 줄 맨 뒤로 가므로 사용자가 정함)
    if (this.queued) {
      this.queued = false;
      this.h.onState('closed', err ?? 'disconnected');
      return;
    }
    if ((err && isFinalError(err)) || this.attempts >= RECONNECT_DELAYS_MS.length) {
      this.h.onState('closed', err ?? 'disconnected');
      return;
    }
    const delay = RECONNECT_DELAYS_MS[this.attempts];
    this.attempts += 1;
    this.h.onState('reconnecting');
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private startSending() {
    this.stopSending();
    this.timer = setInterval(() => {
      if (!this.local.dirty || this.paused || !this.joined || this.ws?.readyState !== WebSocket.OPEN) return;
      this.local.dirty = false;
      this.ws.send(encodeMove(this.local.x, this.local.z, this.local.yaw, this.local.t));
    }, SEND_EVERY_MS);
  }

  private stopSending() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** 내 위치 (cm, yaw 바이트). 직전 값과 같으면 보내지 않는다 */
  setLocal(x: number, z: number, yaw: number) {
    const rx = Math.round(x);
    const rz = Math.round(z);
    if (rx === this.local.x && rz === this.local.z && yaw === this.local.yaw) return;
    this.local.x = rx;
    this.local.z = rz;
    this.local.yaw = yaw;
    this.local.t = performance.now();
    this.local.dirty = true;
  }

  /** 입장 위치로 맞춤 (보내지는 않음) */
  resetLocal(x: number, z: number, yaw: number) {
    this.local = { x: Math.round(x), z: Math.round(z), yaw, t: performance.now(), dirty: false };
  }

  shout(code: ShoutCode) {
    if (this.joined && this.ws?.readyState === WebSocket.OPEN) this.ws.send(encodeShout(code));
  }

  jump() {
    if (this.joined && this.ws?.readyState === WebSocket.OPEN) this.ws.send(encodeJump());
  }

  /** 절 하나 (TODO 109). 보냈으면 true (자동 절하기가 끊김을 알아챔) */
  bow(): boolean {
    if (!this.joined || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(encodeBow());
    return true;
  }

  /** 채팅 보내기 (TODO 093). 입장 전·끊김이면 false (글은 그대로 두게) */
  sendChat(text: string): boolean {
    if (!this.joined || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ t: 'chat', text }));
    return true;
  }

  /**
   * 팻말 바꾸기·내리기 (TODO 096). 5초 제한·같은 팻말 검사는 부르는 쪽(SignLimiter)이 먼저 한다.
   * 다시 붙을 때 들 팻말로도 기억. 입장 전·끊김이면 false
   */
  setSign(sign: string | null): boolean {
    this.join = { ...this.join, sign };
    if (!this.joined || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(encodeSign(sign));
    return true;
  }

  /** 순간이동 요청 (TODO 101). 보내기 직전에 지금 자리를 먼저 보내 서버가 발판 위로 알게 함. 입장 전·끊김이면 false */
  teleport(to: TpDest): boolean {
    if (!this.joined || this.ws?.readyState !== WebSocket.OPEN) return false;
    if (this.local.dirty) {
      this.local.dirty = false;
      this.ws.send(encodeMove(this.local.x, this.local.z, this.local.yaw, this.local.t));
    }
    this.ws.send(encodeTp(to));
    return true;
  }

  /** 탭이 숨으면 이동을 보내지 않음 */
  setPaused(paused: boolean) {
    this.paused = paused;
  }

  close() {
    this.closedByUs = true;
    this.stopSending();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const ws = this.ws;
    this.ws = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) ws.close(1000);
  }
}
