// 주식 기도원 화면 (TODO 066): 로비 → 연결 → 사원 안 → 오류. three.js 는 App 에서 React.lazy 로 이 묶음에만 들어간다.
// 실시간 통신은 Rust 서버(TODO 065). 아무것도 저장하지 않는다 (닉네임·마지막 셔츠만 이 브라우저에 기억).
// 일주문 아래 시세 전광판 (TODO 077): 입장할 때 지수·거시 시세를 한 번 받아 그림으로 그려 장면에 붙인다.
// 제단 뒤 큰 화면 2개에 서비스 지수 차트·실시간 수급 차트(TempleChartScreens), 전체화면 (TODO 069). 점프: 스페이스·휴대폰 버튼 (TODO 070).
// 기도 게이지 3단계 (TODO 080): 단계는 서버가 관마다 정하고(OP_PRAYER), 오를 때 축포 + 잠깐 알림.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronsUp, LogOut, Maximize, Minimize, RefreshCw, Users } from 'lucide-react';
import type { ThemeMode } from '../../../types';
import TempleChartScreens, { type ScreenId } from './TempleChartScreens';
import type { FlowBoard } from './templeDecor';
import { TempleLobby, type LobbyResult } from './TempleLobby';
import { TempleScene } from './TempleScene';
import { TempleSocket, type SocketState } from './templeSocket';
import { TempleTouch } from './TempleTouch';
import { drawTicker, type TickerPicture } from './templeTicker';
import { useTempleTicker } from './useTempleTicker';
import {
  SHOUTS,
  TEMPLE_ROOMS,
  errorMessage,
  queueText,
  longShortPct,
  tugBanner,
  tugKnotPct,
  tugScoreLabel,
  leakedCount,
  prayerBanner,
  prayerFill,
  prayerFromGauge,
  prayerLabel,
  realtimeUrl,
  statusUrl,
  type PrayerState,
  type TugState,
  type ShoutCode,
  type TempleRoom,
} from './templeModel';

/** 축포 알림을 띄워 두는 시간 */
const BANNER_MS = 3500;

interface Props {
  theme: ThemeMode;
}

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const SHOUT_KEYS: Record<string, ShoutCode> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };
const SHOUT_TONE = ['bg-(--color-notion-blue) text-white', 'bg-(--color-notion-blue) text-white', 'bg-red-600 text-white', 'bg-blue-600 text-white'];

const isTouchDevice = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

const roomLabel = (room: TempleRoom) => TEMPLE_ROOMS.find((t) => t.room === room)?.label ?? room;

/** 전체화면: 브라우저 전체화면(native) 또는, 지원하지 않는 곳(아이폰 Safari)은 화면을 덮는 고정 층(fixed) */
type FullscreenMode = 'off' | 'native' | 'fixed';

const canNativeFullscreen = (el: HTMLElement) => {
  try {
    return document.fullscreenEnabled === true && typeof el.requestFullscreen === 'function';
  } catch {
    return false;
  }
};

/** 브라우저 전체화면이 이 사원(root) 이거나, 이미 화면에서 빠진 요소면 끝낸다 */
const exitNativeFullscreen = (root: HTMLElement | null) => {
  const el = document.fullscreenElement;
  if (!el || (el !== root && el.isConnected) || typeof document.exitFullscreen !== 'function') return;
  document.exitFullscreen().catch((err: unknown) => console.error('전체화면을 끝내지 못했습니다:', err));
};

interface Entry extends LobbyResult {
  key: number;
}

const TempleView: React.FC<Props> = ({ theme }) => {
  const envUrl: string | undefined = import.meta.env.VITE_REALTIME_URL;
  const wsUrl = useMemo(() => realtimeUrl(envUrl, window.location), [envUrl]);
  const touch = useMemo(isTouchDevice, []);

  const [entry, setEntry] = useState<Entry | null>(null);
  const [lastRoom, setLastRoom] = useState<TempleRoom>('KOSPI');
  const [conn, setConn] = useState<{ state: SocketState; error?: string }>({ state: 'connecting' });
  const [hall, setHall] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [queuePos, setQueuePos] = useState<number | null>(null);
  const [gauge, setGauge] = useState({ yeongcha: 0, long: 0, short: 0 });
  const [prayer, setPrayer] = useState<PrayerState | null>(null); // 아직 못 받았으면 10초 영차를 1단계로 봄
  const [tug, setTug] = useState<TugState | null>(null); // 롱숏 줄다리기 (TODO 086): 아직 못 받았으면 줄 없이 옛 비율만
  const [fillPct, setFillPct] = useState(0); // 띠 너비 (%, 소수 한 자리): 서버 장면 사이를 새는 속도로 이어 그림 (TODO 085)
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [fs, setFs] = useState<FullscreenMode>('off');

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TempleScene | null>(null);
  const socketRef = useRef<TempleSocket | null>(null);
  const nicksRef = useRef(new Map<number, string>());
  const selfRef = useRef<number | null>(null);
  const nextYeongCha = useRef<ShoutCode>(0);
  const prayerBaseRef = useRef<{ p: PrayerState; at: number } | null>(null); // 마지막 서버 기도 장면과 받은 때 (TODO 085)
  const prayerSeenRef = useRef(false); // 이 접속에서 기도 단계를 받았나 (못 받으면 옛 게이지로 띠를 채움)
  const themeRef = useRef(theme);
  const screensRef = useRef<Partial<Record<ScreenId, HTMLCanvasElement>>>({}); // 제단 화면 최신 그림 (장면을 다시 만들면 다시 붙임)
  const tickerRef = useRef<TickerPicture | null>(null); // 전광판 최신 그림 (장면을 다시 만들면 다시 붙임)
  const ticker = useTempleTicker(entry ? entry.key : null);

  // 전광판 그림: 시세나 테마가 바뀔 때만 다시 그림
  useEffect(() => {
    let pic: TickerPicture;
    try {
      pic = drawTicker(ticker, theme);
    } catch (err) {
      console.error('시세 전광판을 그리지 못했습니다:', err);
      return;
    }
    tickerRef.current = pic;
    sceneRef.current?.setTicker(pic);
  }, [ticker, theme]);

  const onScreen = useCallback((id: ScreenId, canvas: HTMLCanvasElement) => {
    screensRef.current[id] = canvas;
    sceneRef.current?.setScreen(id, canvas);
  }, []);

  // 창호 위 시세판 (TODO 091): 최신 내용을 기억해 두고 장면을 다시 만들면 다시 붙임
  const boardRef = useRef<FlowBoard | null>(null);
  const onBoard = useCallback((board: FlowBoard) => {
    boardRef.current = board;
    sceneRef.current?.setFlowBoard(board);
  }, []);

  // 외치기: 내 말풍선은 바로 띄우고, 서버가 돌려준 내 외침은 건너뛴다
  const shout = useCallback((code: ShoutCode) => {
    const self = selfRef.current;
    if (self === null || !socketRef.current) return;
    socketRef.current.shout(code);
    sceneRef.current?.shout(self, code);
    // 내 영/차는 통에 바로 +1 (다음 서버 장면이 오면 그 값으로 덮어씀)
    const base = prayerBaseRef.current;
    if (code <= 1 && base && !base.p.maxed) {
      const now = performance.now();
      const count = Math.min(base.p.goal, leakedCount(base.p, now - base.at) + 1);
      prayerBaseRef.current = { p: { ...base.p, count }, at: now };
    }
  }, []);

  // 점프: 내 개미는 바로 뛰고, 땅 위에서 뛴 것만 보낸다 (공중에서 또 누르면 무시). 서버가 돌려준 내 점프는 건너뛴다
  const jump = useCallback(() => {
    const self = selfRef.current;
    if (self === null || !socketRef.current || !sceneRef.current) return;
    if (sceneRef.current.jump(self)) socketRef.current.jump();
  }, []);

  const shoutYeongCha = useCallback(() => {
    const code = nextYeongCha.current;
    nextYeongCha.current = code === 0 ? 1 : 0;
    shout(code);
  }, [shout]);

  // 테마는 장면을 다시 만들지 않고 색만
  useEffect(() => {
    themeRef.current = theme;
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  // 입장마다 장면 + 연결 만들기·정리
  useEffect(() => {
    const el = stageRef.current;
    if (!entry || !el) return;
    let scene: TempleScene;
    try {
      scene = new TempleScene(el, themeRef.current, {
        onLocalMove: (x, z, yaw) => socketRef.current?.setLocal(x, z, yaw),
        onTapEmpty: () => shoutYeongCha(),
      });
    } catch (err) {
      console.error('3D 화면을 만들지 못했습니다:', err);
      setConn({ state: 'closed', error: 'webgl' });
      return;
    }
    sceneRef.current = scene;
    // 개발 서버에서만: 브라우저 자동 점검용 (운영 빌드에서는 빠짐)
    if (import.meta.env.DEV) (window as Window & { __temple?: TempleScene }).__temple = scene;
    scene.setTitle(roomLabel(entry.room));
    for (const [id, canvas] of Object.entries(screensRef.current) as [ScreenId, HTMLCanvasElement][]) scene.setScreen(id, canvas);
    if (tickerRef.current) scene.setTicker(tickerRef.current);
    scene.setFlowBoard(boardRef.current);
    nicksRef.current = new Map();
    selfRef.current = null;
    setHall(null);
    setCount(0);
    setGauge({ yeongcha: 0, long: 0, short: 0 });
    setPrayer(null);
    setTug(null);
    setFillPct(0);
    setBanner(null);
    prayerSeenRef.current = false;
    prayerBaseRef.current = null;
    setQueuePos(null);

    const sock = new TempleSocket(wsUrl, { room: entry.room, nick: entry.nick, shirt: entry.shirt }, {
      onState: (state, error) => setConn({ state, error }),
      onQueue: (pos) => setQueuePos(pos),
      onWelcome: (w) => {
        setQueuePos(null);
        selfRef.current = w.id;
        nicksRef.current = new Map(w.players.map((p) => [p.id, p.nick]));
        scene.welcome(w.id, w.players);
        const me = w.players.find((p) => p.id === w.id);
        if (me) sock.resetLocal(me.x, me.z, me.yaw);
        setHall(w.hall);
        setCount(nicksRef.current.size);
        // 다시 붙으면 다른 관일 수 있음: 단계는 다음 1초 소식부터
        prayerSeenRef.current = false;
        prayerBaseRef.current = null;
        setPrayer(null);
        setTug(null);
        scene.setTug(0);
      },
      onJoin: (p) => {
        nicksRef.current.set(p.id, p.nick);
        scene.addPlayer(p);
        setCount(nicksRef.current.size);
      },
      onLeave: (id) => {
        nicksRef.current.delete(id);
        scene.removePlayer(id);
        setCount(nicksRef.current.size);
      },
      onSnapshot: (entries, serverMs, t) => scene.snapshot(entries, serverMs, t),
      onShouts: (items) => {
        for (const it of items) if (it.id !== selfRef.current) scene.shout(it.id, it.code);
      },
      onJumps: (ids) => {
        for (const id of ids) if (id !== selfRef.current) scene.jump(id);
      },
      onGauge: (g) => {
        setGauge(g);
        if (!prayerSeenRef.current) scene.setGauge(prayerFill(prayerFromGauge(g.yeongcha)), 1);
      },
      onTug: (t) => {
        setTug((cur) =>
          cur && cur.pos === t.pos && cur.longWins === t.longWins && cur.shortWins === t.shortWins && cur.cooldown === t.cooldown && t.winner === 0 ? cur : t,
        );
        scene.setTug(t.pos);
        // 숨은 탭은 축포를 건너뜀 (돌아왔을 때 지난 축포가 터지지 않게)
        const text = tugBanner(t.winner);
        if (text && !document.hidden) {
          scene.celebrateTug(t.winner === 1 ? 1 : 2);
          setBanner({ text, key: performance.now() });
        }
      },
      onPrayer: (p) => {
        prayerSeenRef.current = true;
        prayerBaseRef.current = { p, at: performance.now() };
        setPrayer(p);
        setFillPct(Math.round(prayerFill(p) * 1000) / 10);
        scene.setGauge(prayerFill(p), p.level);
        // 숨은 탭은 축포를 건너뜀 (돌아왔을 때 지난 축포가 터지지 않게)
        const text = prayerBanner(p.celebrate);
        if (text && !document.hidden) {
          scene.celebrate(p.celebrate);
          setBanner({ text, key: performance.now() });
        }
      },
    });
    socketRef.current = sock;
    sock.connect();

    // 서버 장면(0.1초마다 바뀔 때) 사이는 서버와 같은 속도로 새는 값을 이어 그림 (TODO 085)
    const leakTimer = window.setInterval(() => {
      const base = prayerBaseRef.current;
      if (!base || document.hidden) return;
      const shown = { ...base.p, count: leakedCount(base.p, performance.now() - base.at) };
      const f = prayerFill(shown);
      scene.setGauge(f, shown.level);
      setFillPct(Math.round(f * 1000) / 10);
      // 글자는 정수가 바뀔 때만 다시 그림
      setPrayer((cur) => (cur && Math.floor(cur.count) === Math.floor(shown.count) && cur.level === shown.level && cur.maxed === shown.maxed ? cur : shown));
    }, 80);

    const onVisibility = () => sock.setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(leakTimer);
      prayerBaseRef.current = null;
      sock.close();
      scene.dispose();
      socketRef.current = null;
      sceneRef.current = null;
      selfRef.current = null;
      if (import.meta.env.DEV) delete (window as Window & { __temple?: TempleScene }).__temple;
    };
  }, [entry, wsUrl, shoutYeongCha]);

  // 축포 알림은 잠깐만
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(t);
  }, [banner]);

  // 로비로 나가면 제단 화면 그림도 버림 (다음 입장은 그 사원 차트를 새로 찍음)
  useEffect(() => {
    if (!entry) {
      screensRef.current = {};
      boardRef.current = null;
    }
  }, [entry]);

  // 전체화면 켜기·끄기 (F 키·버튼)
  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (fs === 'native') {
      exitNativeFullscreen(el);
      return;
    }
    if (fs === 'fixed') {
      setFs('off');
      return;
    }
    if (canNativeFullscreen(el)) {
      // 상태는 fullscreenchange 에서 맞춘다. 브라우저가 거절하면 고정 층으로
      el.requestFullscreen().catch((err: unknown) => {
        console.error('브라우저 전체화면을 열지 못해 화면 덮기로 대신합니다:', err);
        setFs('fixed');
      });
    } else {
      setFs('fixed');
    }
  }, [fs]);

  // 브라우저 전체화면 상태 따라가기 (Esc 는 브라우저가 끝냄)
  useEffect(() => {
    const onChange = () => {
      // 전환 중 브라우저가 이동 키 keyup 을 안 줄 수 있어 누른 키를 풂 (TODO 076). 계속 누르고 있으면 반복 keydown 으로 다시 잡힘
      sceneRef.current?.clearInput();
      const native = document.fullscreenElement !== null && document.fullscreenElement === rootRef.current;
      setFs((cur) => (native ? 'native' : cur === 'native' ? 'off' : cur));
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // 나가거나 연결이 끊기면 전체화면 끝내기
  const closed = conn.state === 'closed';
  useEffect(() => {
    if (entry && !closed) return;
    exitNativeFullscreen(rootRef.current);
    setFs('off');
  }, [entry, closed]);

  // 전체화면(화면 덮기 포함)이 켜지거나 꺼지면 누른 이동 키를 풂 (TODO 076)
  useEffect(() => {
    sceneRef.current?.clearInput();
  }, [fs]);

  // 화면 덮기(fixed) 동안 뒤 페이지 스크롤 막기
  useEffect(() => {
    if (fs !== 'fixed') return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prev;
    };
  }, [fs]);

  // 다른 화면으로 옮겨 가며 사라질 때 브라우저 전체화면도 끝내기
  useEffect(() => () => exitNativeFullscreen(null), []);

  // 키보드: WASD·방향키 이동, 1~4 외치기, 스페이스 점프, F 전체화면, Esc 화면 덮기 끝내기
  useEffect(() => {
    if (!entry) return;
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        // 반복 keydown 도 넣음: 키를 푼 뒤(전체화면 전환 등) 계속 누르고 있으면 다시 걷게 (같은 키를 여러 번 넣어도 같음)
        sceneRef.current?.key(e.code, true);
      } else if (e.code === 'Space' && !closed) {
        // 사원 안에서는 스페이스로 페이지가 내려가거나 눌린 버튼이 다시 눌리지 않게 (누르고 있을 때도)
        e.preventDefault();
        if (!e.repeat) jump();
      } else if (e.code in SHOUT_KEYS && !e.repeat) {
        e.preventDefault();
        shout(SHOUT_KEYS[e.code]);
      } else if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === 'Escape' && fs === 'fixed') {
        e.preventDefault();
        setFs('off');
      }
    };
    const up = (e: KeyboardEvent) => {
      if (MOVE_KEYS.has(e.code)) sceneRef.current?.key(e.code, false);
    };
    const blur = () => sceneRef.current?.clearInput();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [entry, shout, jump, toggleFullscreen, fs, closed]);

  if (!entry) {
    return (
      <TempleLobby
        statusUrl={statusUrl(wsUrl)}
        initialRoom={lastRoom}
        onEnter={(r) => {
          setLastRoom(r.room);
          setConn({ state: 'connecting' });
          setEntry({ ...r, key: Date.now() });
        }}
      />
    );
  }

  const pr = prayer ?? prayerFromGauge(gauge.yeongcha);
  const fill = prayerFill(pr);
  const ls = longShortPct(gauge.long, gauge.short);
  const open = conn.state === 'open';
  const CHIP = 'px-2.5 py-1 rounded-pill bg-canvas/85 text-ink text-xs';
  const full = fs !== 'off';
  const ICON_BTN = 'w-11 h-11 inline-flex items-center justify-center rounded-full bg-canvas/85 text-ink cursor-pointer hover:bg-canvas';

  return (
    // 전체화면: 3D 화면이 화면 전체를 채움 (브라우저 전체화면, 안 되면 페이지를 덮는 고정 층)
    <div ref={rootRef} className={full ? 'fixed inset-0 z-[80] m-0 bg-canvas' : 'w-full max-w-5xl mx-auto space-y-3'}>
      <div
        ref={stageRef}
        className={`@container relative overflow-hidden bg-surface select-none touch-none ${
          full ? 'h-full' : 'h-[72vh] min-h-[360px] max-h-[760px] rounded-panel border border-hairline'
        }`}
      >
        {/* 위 왼쪽: 사원·인원·게이지·롱숏 */}
        <div className="absolute top-3 left-3 right-28 flex flex-col items-start gap-1.5 pointer-events-none z-20">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`${CHIP} font-semibold`}>
              {roomLabel(entry.room)}
              {hall !== null && ` ${hall}관`}
            </span>
            <span className={`${CHIP} num inline-flex items-center gap-1`}>
              <Users className="w-3.5 h-3.5" />
              {count}명
            </span>
            {conn.state === 'connecting' && <span className={CHIP}>입장 중…</span>}
            {conn.state === 'queued' && <span className={CHIP}>대기 중</span>}
            {conn.state === 'reconnecting' && <span className={CHIP}>다시 연결하는 중…</span>}
          </div>
          <div className="w-56 sm:w-64 px-3 py-2 rounded-md bg-canvas/85 text-ink space-y-1.5" aria-live="polite">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[11px]">
              <span className="font-semibold">기도 게이지</span>
              <span className={`num ${pr.maxed ? 'font-semibold text-ink' : 'text-muted'}`}>{prayerLabel(pr)}</span>
            </div>
            <div className="h-2 rounded-pill bg-ink/10 overflow-hidden">
              <div className="h-full bg-(--color-notion-blue) transition-[width] duration-150" style={{ width: `${prayer ? fillPct : Math.round(fill * 100)}%` }} />
            </div>
            {tug ? (
              <div className="space-y-1" aria-label="롱숏 줄다리기">
                <div className="flex justify-between text-[11px] num">
                  <span className="text-red-600 dark:text-red-400">롱 🐂</span>
                  <span className="font-semibold">{tugScoreLabel(tug)}</span>
                  <span className="text-blue-600 dark:text-blue-400">🐻 숏</span>
                </div>
                <div className="relative h-2 rounded-pill bg-blue-600/80 dark:bg-blue-400/80 overflow-hidden">
                  <div className="absolute inset-y-0 right-0 bg-red-600 dark:bg-red-400 transition-[width] duration-100" style={{ width: `${100 - tugKnotPct(tug.pos)}%` }} />
                  <div className="absolute inset-y-0 w-0.5 bg-canvas" style={{ left: '50%' }} />
                  <div className="absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded-pill bg-ink transition-[left] duration-100" style={{ left: `${tugKnotPct(tug.pos)}%` }} />
                </div>
                {tug.cooldown && <p className="text-[11px] text-muted">다음 판 준비 중…</p>}
                {ls && (
                  <p className="text-[11px] text-muted num">
                    롱 {ls.long}% · 숏 {ls.short}%
                  </p>
                )}
              </div>
            ) : ls ? (
              <>
                <div className="flex justify-between text-[11px] num">
                  <span className="text-red-600 dark:text-red-400">롱 {ls.long}%</span>
                  <span className="text-blue-600 dark:text-blue-400">숏 {ls.short}%</span>
                </div>
                <div className="h-1.5 rounded-pill bg-blue-600 dark:bg-blue-400 overflow-hidden">
                  <div className="h-full bg-red-600 dark:bg-red-400" style={{ width: `${ls.long}%` }} />
                </div>
              </>
            ) : (
              <p className="text-[11px] text-muted">롱·숏을 외친 사람이 아직 없어요.</p>
            )}
          </div>
        </div>

        {/* 축포 알림 (TODO 080): 단계가 오르면 잠깐. 톡 튀어나오며 빛남 (TODO 082, 움직임 줄이기 설정이면 멈춤) */}
        {banner && (
          <div
            key={banner.key}
            role="status"
            className="absolute left-1/2 top-[38%] -translate-x-1/2 z-30 pointer-events-none max-w-[calc(100%-2rem)] px-4 py-2 rounded-pill bg-canvas/90 text-ink text-sm sm:text-base font-bold text-center shadow-md animate-templeBanner"
          >
            {banner.text}
          </div>
        )}

        {/* 위 오른쪽: 전체화면 · 나가기 */}
        <div className="absolute top-2 right-2 z-30 flex gap-2">
          <button
            type="button"
            aria-label={full ? '전체화면 끝내기 (F)' : '전체화면 (F)'}
            aria-pressed={full}
            title={full ? '전체화면 끝내기 (F·Esc)' : '전체화면 (F)'}
            className={ICON_BTN}
            onClick={toggleFullscreen}
          >
            {full ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
          </button>
          <button type="button" aria-label="사원에서 나가기" title="사원에서 나가기" className={ICON_BTN} onClick={() => setEntry(null)}>
            <LogOut className="w-5 h-5" />
          </button>
        </div>

        {touch && open && <TempleTouch onStick={(x, y) => sceneRef.current?.setStick(x, y)} onLook={(dx, dy) => sceneRef.current?.look(dx, dy)} onTap={() => sceneRef.current?.tap()} onZoom={(d) => sceneRef.current?.zoom(d)} />}

        {/* 휴대폰 점프 버튼: 외치기 2×2 바로 위 (오른쪽 아래 절반은 조이스틱 자리라 비워 둠).
            onClick은 조이스틱을 누른 채(두 번째 손가락) 누르면 안 생겨서 pointerdown으로 받는다 */}
        {touch && open && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              jump();
            }}
            aria-label="점프"
            className="absolute left-3 bottom-[8.75rem] z-20 w-[7.5rem] h-12 inline-flex items-center justify-center gap-1 rounded-pill bg-canvas/85 text-ink border border-hairline text-base font-bold shadow-sm cursor-pointer active:scale-95 transition-transform"
          >
            <ChevronsUp className="w-5 h-5" />
            점프
          </button>
        )}

        {/* 외치기 버튼: PC 아래 가운데 한 줄, 휴대폰 왼쪽 아래 2×2 */}
        {open && (
          <div
            className={
              touch
                ? 'absolute left-3 bottom-3 z-20 grid grid-cols-2 gap-2'
                : 'absolute left-1/2 bottom-4 -translate-x-1/2 z-20 flex gap-2'
            }
            role="group"
            aria-label="외치기"
          >
            {SHOUTS.map((s, i) => (
              <button
                key={s}
                type="button"
                // 휴대폰은 조이스틱을 누른 채 눌러도 되게 pointerdown (onClick은 두 번째 손가락이면 안 생김), PC는 키보드도 되게 onClick
                onPointerDown={
                  touch
                    ? (e) => {
                        e.preventDefault();
                        shout(i as ShoutCode);
                      }
                    : undefined
                }
                onClick={touch ? undefined : () => shout(i as ShoutCode)}
                aria-label={`${s} 외치기 (키 ${i + 1})`}
                className={`${touch ? 'w-14 h-14 text-lg' : 'w-16 h-12 text-base'} rounded-pill font-bold shadow-sm cursor-pointer active:scale-95 transition-transform ${SHOUT_TONE[i]}`}
              >
                {s}
                {!touch && <span className="ml-1 text-[10px] font-normal opacity-80">{i + 1}</span>}
              </button>
            ))}
          </div>
        )}

        {!touch && open && (
          <p className="absolute left-3 bottom-3 z-20 max-w-[15rem] px-2.5 py-1.5 rounded-md bg-canvas/80 text-[11px] text-muted pointer-events-none hidden @3xl:block">
            WASD 이동 · 스페이스 = 점프 · 끌기 = 카메라 · 휠 = 확대 · 클릭 = 영차 · F = 전체화면
          </p>
        )}
        {conn.state === 'queued' && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-canvas/80">
            <div role="status" aria-live="polite" className="mx-4 px-5 py-4 rounded-panel bg-canvas border border-hairline text-center space-y-3 max-w-[22rem]">
              <p className="text-base font-semibold text-ink">{queueText(queuePos ?? 1)}</p>
              <p className="text-xs text-muted">이 창을 열어 두세요. 10분 넘게 자리가 나지 않으면 줄에서 빠져요.</p>
              <button type="button" onClick={() => setEntry(null)} className="h-11 px-5 rounded-pill border border-hairline text-sm text-ink hover:border-ink cursor-pointer">
                나가기
              </button>
            </div>
          </div>
        )}

        {conn.state === 'closed' && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-canvas/60">
            <div role="alert" className="mx-4 px-5 py-4 rounded-panel bg-canvas border border-hairline text-center space-y-3 max-w-[22rem]">
              <p className="text-base font-semibold text-ink">
                {conn.error === 'webgl' ? '이 기기에서는 3D 화면(WebGL)을 열 수 없습니다.' : errorMessage(conn.error ?? '')}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {conn.error !== 'webgl' && conn.error !== 'disabled' && (
                  <button
                    type="button"
                    onClick={() => {
                      setConn({ state: 'connecting' });
                      setEntry((e) => (e ? { ...e, key: e.key + 1 } : e));
                    }}
                    className="h-11 px-5 inline-flex items-center gap-2 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />다시 들어가기
                  </button>
                )}
                <button type="button" onClick={() => setEntry(null)} className="h-11 px-5 rounded-pill border border-hairline text-sm text-ink hover:border-ink cursor-pointer">
                  처음으로
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <TempleChartScreens key={entry.room} theme={theme} room={entry.room} onScreen={onScreen} onBoard={onBoard} />
      {!full && (
        <p className="text-xs text-muted">
          {entry.nick} 님으로 입장 · 채팅은 영·차·롱·숏뿐 · 아무것도 저장되지 않아요. 10분 동안 움직이거나 외치지 않으면 자동으로 나가요.
        </p>
      )}
    </div>
  );
};

export default TempleView;
