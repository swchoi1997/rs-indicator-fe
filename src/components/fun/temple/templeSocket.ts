// 주식 기도원 WebSocket (TODO 066). 이동은 10Hz 로 모아 보내고, 가만히 있으면 아무것도 보내지 않는다.
// 끊기면 1·2·4초 뒤 최대 3번 다시 붙는다 (다시 붙어도 소용없는 오류는 바로 멈춤).
import {
  RECONNECT_DELAYS_MS,
  SEND_EVERY_MS,
  decodeServerBinary,
  encodeMove,
  encodeJump,
  encodeShout,
  isFinalError,
  parseServerText,
  type PosEntry,
  type PrayerState,
  type ShoutCode,
  type TemplePlayer,
  type TugState,
  type TempleRoom,
} from './templeModel';

export interface TempleJoin {
  room: TempleRoom;
  nick: string;
  shirt: string; // base64 PNG
}

export interface TempleWelcome {
  id: number;
  room: TempleRoom;
  hall: number;
  players: TemplePlayer[];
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
  onGauge: (g: { yeongcha: number; long: number; short: number }) => void;
  /** 기도 단계 (TODO 080): 1초마다 게이지 바로 뒤. celebrate > 0 이면 막 단계가 오름 */
  onPrayer: (p: PrayerState) => void;
  /** 롱숏 줄다리기 (TODO 086): 0.1초 틱마다 바뀌었을 때, 키프레임(1초)마다. winner > 0 이면 막 이김 */
  onTug: (t: TugState) => void;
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
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', ...this.join }));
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
        this.h.onWelcome({ id: m.id, room: m.room, hall: m.hall, players: m.players });
      } else if (m.t === 'join') this.h.onJoin(m.player);
      else if (m.t === 'leave') this.h.onLeave(m.id);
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
    } else if (b.type === 'gauge') this.h.onGauge(b);
    else if (b.type === 'tug') this.h.onTug({ pos: b.pos, longWins: b.longWins, shortWins: b.shortWins, winner: b.winner, cooldown: b.cooldown });
    else this.h.onPrayer({ level: b.level, maxed: b.maxed, count: b.count, goal: b.goal, windowS: b.windowS, celebrate: b.celebrate });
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
