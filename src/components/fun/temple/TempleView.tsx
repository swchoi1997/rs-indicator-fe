// 주식 기도원 화면 (TODO 066): 로비 → 연결 → 사원 안 → 오류. three.js 는 TempleApp 에서 React.lazy 로 이 묶음에만 들어간다.
// 실시간 통신은 Rust 서버(TODO 065). 아무것도 저장하지 않는다 (닉네임·마지막 셔츠만 이 브라우저에 기억).
// 일주문 아래 시세 전광판 (TODO 077): 입장할 때 지수·거시 시세를 한 번 받아 그림으로 그려 장면에 붙인다.
// 제단 뒤 큰 화면 2개에 서비스 지수 차트·실시간 수급 차트(TempleChartScreens), 전체화면 (TODO 069). 점프: 스페이스·휴대폰 버튼 (TODO 070).
// 기도 게이지 3단계 (TODO 080): 단계는 서버가 관마다 정하고(OP_PRAYER), 오를 때 축포 + 잠깐 알림.
// 채팅 (TODO 093): 같은 관끼리, 저장 없음 (최근 100줄만 메모리). PC 는 스테이지 오른쪽(전체화면이면 그 안 오른쪽), 휴대폰은 '채팅' 버튼으로 여는 창.
// 휴대폰 조작 배치 (TODO 095): 왼손 = 조이스틱(왼쪽 아래), 오른손 = 영차·점프·롱·숏 묶음(오른쪽 아래). '좌우 바꾸기'로 거울처럼 바꾸고 이 브라우저에 기억.
// 팻말 (TODO 096, 101부터 어디서나): '팻말' 버튼 → 고르기 창 (5초에 한 번 바꿀 수 있음), 팻말을 누르면(PC 클릭·휴대폰 짧게 누르기) 영차 대신 TradingView 차트 창.
// 한 세계 (TODO 101 B): 국내관·미국관·회랑·앞마당이 한 장면. 게이지는 방마다 따로 받아 두고, HUD 는 내가 선(마지막으로 들어간) 방 것을 보임.
// 작은 지도(TempleMinimap)는 게이지 카드 아래. 발판에 1초 서 있으면 순간이동 요청, 서버 tp 소식으로 옮김.
// 시간 제한 없음 (TODO 101: 096 의 닫기 알림·닫힘 창은 없앰). 채팅 줄마다 말한 사람의 구역 표시 (받은 때 장면 위치로 계산).
// PC 전체화면 채팅 (TODO 101 D4, 전 098): 장면 위 오른쪽에 투명하게 뜸. 가로 휴대폰 (D5, 전 100): 사이트 아래 메뉴 바를 숨기고 전체화면 안내 한 번.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronsUp, LogOut, Maximize, MessageSquare, Minimize, RefreshCw, Signpost, Users } from 'lucide-react';
import type { ThemeMode } from '../../../types';
import TempleChartScreens, { type ScreenId } from './TempleChartScreens';
import TempleChat, { ChatZoneTag, type ChatStatus } from './TempleChat';
import { TempleControlsGuide } from './TempleControlsGuide';
import type { FlowBoard } from './templeDecor';
import type { NoticeBoardData } from './templeNoticeBoard';
import { TempleLobby, type LobbyResult } from './TempleLobby';
import { TempleScene } from './TempleScene';
import { TempleMinimap } from './TempleMinimap';
import { TempleSheet, TempleSignPicker, writeStoredSign } from './TempleSignPicker';
import { getPublicFunFeature } from '../../../api/client';
import { TempleSocket, type SocketState } from './templeSocket';
import { TempleTouch } from './TempleTouch';
import { drawTicker, type TickerPicture } from './templeTicker';
import { useTempleTicker } from './useTempleTicker';
import { useTempleIndicators } from './useTempleIndicators';
import { useTempleSignPrices } from './useTempleSignPrices';
import TempleIndicatorDetail from './TempleIndicatorDetail';
import type { PanelState } from './templeIndicators';
import type { CorridorPanelInput } from './templeCorridorPanels';
import { KR_NOTICES, ROOM_IDS, ROOM_LABEL, TP_ARRIVE_FACING, ZONE_LABEL, roomOfZone, type NoticeId, type RoomId, type Zone } from './templeWorld';
import {
  CHAT_PEEK_COUNT,
  BOW_EVERY_MS,
  BOW_GOAL,
  CHAT_PEEK_MS,
  CHAT_RING_SIZE,
  ChatLimiter,
  ChatRing,
  HAND_KEY,
  LANDSCAPE_HINT_KEY,
  LOW_LANDSCAPE_QUERY,
  landscapeHintVisible,
  SignLimiter,
  SHOUTS,
  SHOUT_LONG,
  SHOUT_SHORT,
  TOUCH_ACTIONS,
  TOUCH_ACTIONS_BOX,
  parseHand,
  chatRejectText,
  checkChat,
  errorMessage,
  queueText,
  signWaitText,
  splitSign,
  LS_MAX_PER_PLAYER,
  longShortBar,
  longShortMax,
  pressLongShort,
  yawToByte,
  leakedCount,
  prayerBanner,
  prayerFill,
  prayerFromGauge,
  prayerLabel,
  realtimeUrl,
  statusUrl,
  type ChatEntry,
  type PrayerState,
  type LongShortOwn,
  type LongShortTotals,
  type ShoutCode,
  type TouchActionSlot,
  type TouchHand,
} from './templeModel';

/** 회랑 판의 상태를 아직 모를 때 (같은 객체라 판을 다시 그리지 않음) */
const PANEL_LOADING: PanelState = { status: 'loading' };

/** 축포 알림을 띄워 두는 시간 */
const BANNER_MS = 3500;

/** 방 하나의 서버 소식 (TODO 101 B): 게이지·기도 단계. HUD 는 지금 방 것만 그림 */
interface RoomFeed {
  gauge: { yeongcha: number; long: number; short: number };
  /** 마지막 서버 기도 장면과 받은 때 (TODO 085) */
  base: { p: PrayerState; at: number } | null;
  /** 이 접속에서 기도 단계를 받았나 (못 받으면 옛 게이지로 띠를 채움) */
  seen: boolean;
}

const freshFeeds = (): Record<RoomId, RoomFeed> => ({
  kr: { gauge: { yeongcha: 0, long: 0, short: 0 }, base: null, seen: false },
  us: { gauge: { yeongcha: 0, long: 0, short: 0 }, base: null, seen: false },
});

interface Props {
  theme: ThemeMode;
  /** 지표 화면으로 (지표 판 창의 "자세히 보기"). 로그인하지 않았으면 없고, 버튼도 안 보임 (TODO 133) */
  onNavigate?: (category: string, item: string, symbol: string) => void;
}

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const SHOUT_KEYS: Record<string, ShoutCode> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };
const SHOUT_TONE = ['bg-(--color-notion-blue) text-white', 'bg-(--color-notion-blue) text-white', 'bg-red-600 text-white', 'bg-blue-600 text-white'];
/** 절 버튼 (TODO 109): 꺼짐 / 자동 절하기 중 */
const BOW_TONE_OFF = 'bg-canvas/85 text-ink border border-hairline';
const BOW_TONE_ON = 'bg-amber-700 text-white';
/** 자동 절하기: 이 간격(ms)으로 내 자리를 보고, 이만큼(m) 넘게 움직였으면 멈춤 (조이스틱·누른 곳으로 걷기·순간이동 모두) */
const BOW_CHECK_MS = 250;
const BOW_MOVE_STOP_M = 0.05;

const isTouchDevice = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

/** 낮은 가로 화면인가 (TODO 101 D5). matchMedia 가 없으면 아님 */
const matchLowLandscape = () => {
  try {
    return window.matchMedia(LOW_LANDSCAPE_QUERY).matches;
  } catch {
    return false;
  }
};

/** 가로 화면 전체화면 안내를 이미 봤나 (못 읽으면 안 본 것으로) */
const readHintSeen = () => {
  try {
    return localStorage.getItem(LANDSCAPE_HINT_KEY) === '1';
  } catch (err) {
    console.error('기도원 안내 기억을 읽지 못했습니다:', err);
    return false;
  }
};

const writeHintSeen = () => {
  try {
    localStorage.setItem(LANDSCAPE_HINT_KEY, '1');
  } catch (err) {
    console.error('기도원 안내 기억을 저장하지 못했습니다:', err);
  }
};

/** 휴대폰 조작 손 (TODO 095): 이 브라우저에 기억한 값, 못 읽으면 오른손잡이 */
const readHand = (): TouchHand => {
  try {
    return parseHand(localStorage.getItem(HAND_KEY));
  } catch (err) {
    console.error('기도원 조작 배치를 읽지 못했습니다:', err);
    return 'right';
  }
};

const writeHand = (hand: TouchHand) => {
  try {
    localStorage.setItem(HAND_KEY, hand);
  } catch (err) {
    console.error('기도원 조작 배치를 저장하지 못했습니다:', err);
  }
};

/** 버튼을 누를 때 짧은 진동 (안드로이드. 아이폰 Safari 는 vibrate 가 없어 아무 일 없음) */
const buzz = () => {
  try {
    navigator.vibrate?.(8);
  } catch (err) {
    console.error('진동을 쓰지 못했습니다:', err);
  }
};

/** 휴대폰 행동 버튼 모양·이름 (TOUCH_ACTIONS 의 자리와 짝) */
const TOUCH_ACTION_LOOK: Record<TouchActionSlot['id'], { label: string; aria: string; tone: string; text: string }> = {
  yeongcha: { label: '영차', aria: '영차 외치기 (누를 때마다 영·차 번갈아)', tone: 'bg-(--color-notion-blue) text-white', text: 'text-xl' },
  jump: { label: '점프', aria: '점프', tone: 'bg-canvas/85 text-ink border border-hairline', text: 'text-sm' },
  long: { label: '롱', aria: '롱 외치기', tone: SHOUT_TONE[SHOUT_LONG], text: 'text-base' },
  short: { label: '숏', aria: '숏 외치기', tone: SHOUT_TONE[SHOUT_SHORT], text: 'text-base' },
  bow: { label: '절', aria: '자동 절하기 (108배)', tone: BOW_TONE_OFF, text: 'text-sm' },
};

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

/** 채팅 창이 닫혀 있을 때 장면 위에 잠깐 띄우는 줄 (until = 사라질 때, performance.now 기준) */
interface Peek {
  entry: ChatEntry;
  until: number;
}

const TempleView: React.FC<Props> = ({ theme, onNavigate }) => {
  const envUrl: string | undefined = import.meta.env.VITE_REALTIME_URL;
  const wsUrl = useMemo(() => realtimeUrl(envUrl, window.location), [envUrl]);
  const touch = useMemo(isTouchDevice, []);

  const [entry, setEntry] = useState<Entry | null>(null);
  const [conn, setConn] = useState<{ state: SocketState; error?: string }>({ state: 'connecting' });
  const [hall, setHall] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [queuePos, setQueuePos] = useState<number | null>(null);
  const [gauge, setGauge] = useState({ yeongcha: 0, long: 0, short: 0 });
  const [prayer, setPrayer] = useState<PrayerState | null>(null); // 아직 못 받았으면 10초 영차를 1단계로 봄
  // 롱·숏 (TODO 115): 모든 관 합계 (아직 못 받았으면 null), 내 몫 (서버가 돌려준 내 외침으로 셈)
  const [longShort, setLongShort] = useState<LongShortTotals | null>(null);
  const [myLs, setMyLs] = useState<LongShortOwn>({ long: 0, short: 0 });
  const [fillPct, setFillPct] = useState(0); // 띠 너비 (%, 소수 한 자리): 서버 장면 사이를 새는 속도로 이어 그림 (TODO 085)
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [fs, setFs] = useState<FullscreenMode>('off');
  // 채팅 (TODO 093): 최근 100줄 (ChatRing 의 사본), 관리자 스위치, 휴대폰 창 열림, PC 전체화면 창 펼침(메모리에만 기억), 잠깐 보기
  const [chat, setChat] = useState<ChatEntry[]>([]);
  // null = 아직 모름 (채팅 UI 를 그리지 않음). 꺼지면 채팅 창·버튼·Enter·안내가 모두 없어짐 (애드핏 심사: 채팅 매체 불가)
  const [chatOn, setChatOn] = useState<boolean | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [fsChatOpen, setFsChatOpen] = useState(true);
  const [peek, setPeek] = useState<Peek[]>([]);
  const [hand, setHand] = useState<TouchHand>(readHand); // 휴대폰 조작 배치 (TODO 095)
  // 팻말 (TODO 096): 서버가 아는 내 팻말, 고르기 창, 다음 바꾸기까지 남은 ms
  const [mySign, setMySign] = useState<string | null>(null);
  const [signPickerOpen, setSignPickerOpen] = useState(false);
  const [signWaitLeft, setSignWaitLeft] = useState(0);
  // 한 세계 (TODO 101 B): 내가 선 구역, HUD 게이지가 보이는 방 (방 밖이면 마지막으로 들어간 방, 처음은 국내관)
  const [zone, setZone] = useState<Zone>('yard');
  const [hudRoom, setHudRoom] = useState<RoomId>('kr');
  // 가로 휴대폰 (TODO 101 D5): 낮은 가로 화면인가, 전체화면 안내를 봤나
  const [lowLandscape, setLowLandscape] = useState(matchLowLandscape);
  const [hintSeen, setHintSeen] = useState(readHintSeen);
  // 108배 (TODO 109): 자동 절하기 켜짐, 내 절 수 (서버가 센 값, 0..107)
  const [bowing, setBowing] = useState(false);
  const [myBows, setMyBows] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TempleScene | null>(null);
  const socketRef = useRef<TempleSocket | null>(null);
  const nicksRef = useRef(new Map<number, string>());
  const selfRef = useRef<number | null>(null);
  const nextYeongCha = useRef<ShoutCode>(0);
  const feedsRef = useRef<Record<RoomId, RoomFeed>>(freshFeeds()); // 방마다 서버 소식 (TODO 101 B)
  const hudRoomRef = useRef<RoomId>('kr');
  const zoneRef = useRef<Zone>('yard');
  const themeRef = useRef(theme);
  const screensRef = useRef<Record<RoomId, Partial<Record<ScreenId, HTMLCanvasElement>>>>({ kr: {}, us: {} }); // 방마다 제단 화면 최신 그림 (장면을 다시 만들면 다시 붙임)
  const tickerRef = useRef<TickerPicture | null>(null); // 전광판 최신 그림 (장면을 다시 만들면 다시 붙임)
  const [ring] = useState(() => new ChatRing<ChatEntry>(CHAT_RING_SIZE)); // 한 번만 만듦 (렌더마다 새로 만들지 않게)
  const chatKeyRef = useRef(0);
  const limiterRef = useRef<ChatLimiter | null>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const chatHiddenRef = useRef(false); // 채팅 창이 안 보이면 새 줄을 장면 위에 잠깐 띄움
  const focusChatRef = useRef(false); // 접힌 전체화면 창을 Enter 로 펼친 뒤 입력칸에 들어가기
  const signLimiterRef = useRef(new SignLimiter(null)); // 서버 SignGuard 와 같은 5초 제한
  const ticker = useTempleTicker(entry ? entry.key : null);
  // 팻말 아래 가격 (TODO 104): 보이는 팻말이 있을 때만 1분마다
  useTempleSignPrices(sceneRef, entry ? entry.key : null);
  // 지표 회랑 (TODO 101 C): 판 목록·상태, 열린 판 창 (하나뿐)
  const indicators = useTempleIndicators(entry !== null);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const corridorRef = useRef<CorridorPanelInput[]>([]);
  // 채팅 스위치: 입장 전(로비)에도 알도록 공개 스위치를 먼저 읽음. 입장 뒤에는 실시간 서버(welcome·chat_on/off)가 정함
  useEffect(() => {
    const ctrl = new AbortController();
    getPublicFunFeature('TEMPLE_CHAT', ctrl.signal)
      .then((f) => setChatOn((cur) => cur ?? f.is_enabled))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        // 못 읽으면 채팅을 숨긴 채로 두고, 입장하면 실시간 서버가 알려 줌
        console.error('기도원 채팅 스위치를 불러오지 못했습니다:', err);
      });
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    const list = indicators.panels.map((spec) => ({ spec, state: indicators.states[spec.key] ?? PANEL_LOADING }));
    corridorRef.current = list;
    sceneRef.current?.setPanels(list);
  }, [indicators.panels, indicators.states]);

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

  const onScreenKr = useCallback((id: ScreenId, canvas: HTMLCanvasElement) => {
    screensRef.current.kr[id] = canvas;
    sceneRef.current?.setScreen('kr', id, canvas);
  }, []);
  const onScreenUs = useCallback((id: ScreenId, canvas: HTMLCanvasElement) => {
    screensRef.current.us[id] = canvas;
    sceneRef.current?.setScreen('us', id, canvas);
  }, []);

  // 창호 위 시세판 (TODO 091): 방마다 최신 내용을 기억해 두고 장면을 다시 만들면 다시 붙임
  const boardRef = useRef<Record<RoomId, FlowBoard | null>>({ kr: null, us: null });
  const onBoardKr = useCallback((board: FlowBoard) => {
    boardRef.current.kr = board;
    sceneRef.current?.setFlowBoard('kr', board);
  }, []);
  const onBoardUs = useCallback((board: FlowBoard) => {
    boardRef.current.us = board;
    sceneRef.current?.setFlowBoard('us', board);
  }, []);

  // 국내관 수급 알림판 (TODO 111): 시세판과 같은 방식
  const noticeRef = useRef<Partial<Record<NoticeId, NoticeBoardData>>>({});
  const onNotice = useCallback((id: NoticeId, data: NoticeBoardData) => {
    noticeRef.current[id] = data;
    sceneRef.current?.setNoticeBoard(id, data);
  }, []);

  // 작은 지도 점 (장면이 없으면 0)
  const readMapDots = useCallback((out: Float32Array) => sceneRef.current?.mapDots(out) ?? 0, []);

  // HUD 에 그 방 소식을 보임 (방을 옮기거나 다시 입장할 때)
  const showRoom = useCallback((room: RoomId) => {
    const f = feedsRef.current[room];
    setGauge(f.gauge);
    if (f.base) {
      const shown = { ...f.base.p, count: leakedCount(f.base.p, performance.now() - f.base.at) };
      setPrayer(shown);
      setFillPct(Math.round(prayerFill(shown) * 1000) / 10);
    } else {
      setPrayer(null);
      setFillPct(0);
    }
  }, []);

  // 구역이 바뀜 (장면에서): 방에 들어가면 HUD 를 그 방으로
  const onZone = useCallback(
    (z: Zone) => {
      zoneRef.current = z;
      setZone(z);
      const room = roomOfZone(z);
      if (room && room !== hudRoomRef.current) {
        hudRoomRef.current = room;
        setHudRoom(room);
        showRoom(room);
      }
    },
    [showRoom],
  );

  // 외치기: 내 말풍선은 바로 띄우고, 서버가 돌려준 내 외침은 건너뛴다
  const shout = useCallback((code: ShoutCode) => {
    const self = selfRef.current;
    if (self === null || !socketRef.current) return;
    socketRef.current.shout(code);
    sceneRef.current?.shout(self, code);
    // 내 영/차는 내가 선 방 통에 바로 +1 (다음 서버 장면이 오면 그 값으로 덮어씀). 방 밖 외침은 서버도 세지 않음
    const room = roomOfZone(zoneRef.current);
    const f = room ? feedsRef.current[room] : null;
    const base = f?.base;
    if (f && code <= 1 && base && !base.p.maxed) {
      const now = performance.now();
      const count = Math.min(base.p.goal, leakedCount(base.p, now - base.at) + 1);
      f.base = { p: { ...base.p, count, windowS: 0 }, at: now }; // 외치면 바로 안 샘
    }
  }, []);

  // 점프: 내 개미는 바로 뛰고, 땅 위에서 뛴 것만 보낸다 (공중에서 또 누르면 무시). 서버가 돌려준 내 점프는 건너뛴다
  const jump = useCallback(() => {
    const self = selfRef.current;
    if (self === null || !socketRef.current || !sceneRef.current) return;
    setBowing(false); // 뛰면 자동 절하기 멈춤 (TODO 109)
    if (sceneRef.current.jump(self)) socketRef.current.jump();
  }, []);

  // 108배 (TODO 109): 한 번 누르면 자동 절하기 켜고, 다시 누르면 끔
  const toggleBow = useCallback(() => {
    if (selfRef.current === null) return;
    setBowing((v) => !v);
  }, []);

  const shoutYeongCha = useCallback(() => {
    const code = nextYeongCha.current;
    nextYeongCha.current = code === 0 ? 1 : 0;
    shout(code);
  }, [shout]);

  // 휴대폰 행동 버튼 (TODO 095): 영차 버튼은 빈 곳 누르기와 같은 차례로 영 → 차 → 영
  const touchAction = useCallback(
    (id: TouchActionSlot['id']) => {
      buzz();
      if (id === 'yeongcha') shoutYeongCha();
      else if (id === 'jump') jump();
      else if (id === 'bow') toggleBow();
      else shout(id === 'long' ? SHOUT_LONG : SHOUT_SHORT);
    },
    [shoutYeongCha, jump, shout, toggleBow],
  );

  const toggleHand = useCallback(() => {
    setHand((cur) => {
      const next: TouchHand = cur === 'right' ? 'left' : 'right';
      writeHand(next);
      return next;
    });
  }, []);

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
        // 회랑 지표 판을 누르면 영차 대신 그 지표 창
        onTapPanel: (key) => {
          scene.clearInput();
          setDetailKey(key);
        },
        onZone,
        onTeleport: (to) => socketRef.current?.teleport(to),
      });
    } catch (err) {
      console.error('3D 화면을 만들지 못했습니다:', err);
      setConn({ state: 'closed', error: 'webgl' });
      return;
    }
    sceneRef.current = scene;
    // 개발 서버에서만: 브라우저 자동 점검용 (운영 빌드에서는 빠짐)
    if (import.meta.env.DEV) (window as Window & { __temple?: TempleScene }).__temple = scene;
    for (const room of ROOM_IDS) {
      for (const [id, canvas] of Object.entries(screensRef.current[room]) as [ScreenId, HTMLCanvasElement][]) scene.setScreen(room, id, canvas);
      scene.setFlowBoard(room, boardRef.current[room]);
    }
    for (const { id } of KR_NOTICES) scene.setNoticeBoard(id, noticeRef.current[id] ?? null);
    if (tickerRef.current) scene.setTicker(tickerRef.current);
    scene.setPanels(corridorRef.current);
    nicksRef.current = new Map();
    selfRef.current = null;
    setHall(null);
    setCount(0);
    setGauge({ yeongcha: 0, long: 0, short: 0 });
    setPrayer(null);
    setLongShort(null);
    setMyLs({ long: 0, short: 0 });
    setFillPct(0);
    setBanner(null);
    feedsRef.current = freshFeeds();
    hudRoomRef.current = 'kr';
    zoneRef.current = 'yard';
    setHudRoom('kr');
    setZone('yard');
    setQueuePos(null);
    // 채팅은 입장마다 비움 (서버에도 남은 것이 없다)
    ring.clear();
    limiterRef.current = null;
    setChat([]);
    setPeek([]);
    setChatOn(true);
    const joinSign = entry.sign;
    setMySign(null);
    setSignPickerOpen(false);
    setDetailKey(null);
    signLimiterRef.current.reset(joinSign);

    const sock = new TempleSocket(wsUrl, { nick: entry.nick, shirt: entry.shirt, sign: joinSign }, {
      onState: (state, error) => {
        setConn({ state, error });
        // 끊기면 자동 절하기도 끔 (다시 붙으면 새 입장이라 절 수도 0)
        if (state !== 'open') setBowing(false);
      },
      onQueue: (pos) => setQueuePos(pos),
      onWelcome: (w) => {
        setQueuePos(null);
        setMyBows(0);
        selfRef.current = w.id;
        nicksRef.current = new Map(w.players.map((p) => [p.id, p.nick]));
        scene.welcome(w.id, w.players);
        const me = w.players.find((p) => p.id === w.id);
        if (me) sock.resetLocal(me.x, me.z, me.yaw);
        // 입장 때 든 팻말 (서버가 받아들인 것). 입장은 바꾸기로 세지 않음
        setMySign(me?.sign ?? null);
        signLimiterRef.current.reset(me?.sign ?? null);
        setHall(w.hall);
        setCount(nicksRef.current.size);
        // 다시 붙으면 다른 관일 수 있음: 단계는 다음 1초 소식부터
        feedsRef.current = freshFeeds();
        showRoom(hudRoomRef.current);
        setMyLs({ long: 0, short: 0 }); // 다시 붙으면 서버도 0 부터
        setChatOn(w.chat);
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
        for (const it of items) {
          if (it.id !== selfRef.current) scene.shout(it.id, it.code);
          else if (it.code === SHOUT_LONG || it.code === SHOUT_SHORT) setMyLs((cur) => pressLongShort(cur, it.code === SHOUT_LONG));
        }
      },
      onJumps: (ids) => {
        for (const id of ids) if (id !== selfRef.current) scene.jump(id);
      },
      // 108배 (TODO 109): 서버가 센 절 (나 포함). 108번째면 채팅에 한 줄, 내 것이면 자동 절하기 끝
      onBows: (items) => {
        for (const it of items) {
          scene.bow(it.id, it.done);
          const self = it.id === selfRef.current;
          if (self && it.done) {
            setMyBows(0);
            setBowing(false);
          } else if (self) setMyBows((n) => Math.min(BOW_GOAL - 1, n + 1));
          if (!it.done) continue;
          chatKeyRef.current += 1;
          const nick = nicksRef.current.get(it.id) ?? '개미';
          const e: ChatEntry = { key: chatKeyRef.current, id: it.id, nick, text: `${nick}님이 108배를 마쳤습니다 🎉`, self, zone: scene.zoneOfPlayer(it.id), system: true };
          ring.push(e);
          setChat(ring.toArray());
          if (chatHiddenRef.current && !document.hidden) setPeek((cur) => [...cur, { entry: e, until: performance.now() + CHAT_PEEK_MS }].slice(-CHAT_PEEK_COUNT));
        }
      },
      onGauge: (room, g) => {
        const f = feedsRef.current[room];
        f.gauge = g;
        if (room === hudRoomRef.current) setGauge(g);
        if (!f.seen) scene.setGauge(room, prayerFill(prayerFromGauge(g.yeongcha)), 1);
      },
      onLongShort: (t) => {
        setLongShort((cur) => (cur && cur.players === t.players && cur.long === t.long && cur.short === t.short ? cur : t));
        scene.setLongShort(t);
      },
      onTeleport: (id, to, x, z) => {
        scene.teleport(id, to, x, z);
        // 내 순간이동: 보내는 위치도 도착 자리로 (미끄러지지 않게)
        if (id === selfRef.current) sock.resetLocal(x, z, yawToByte(TP_ARRIVE_FACING));
      },
      onChat: (id, text) => {
        chatKeyRef.current += 1;
        // 구역은 받은 때 장면에 그려진 그 개미 자리로 (서버 채팅 소식에는 위치가 없음)
        const e: ChatEntry = { key: chatKeyRef.current, id, nick: nicksRef.current.get(id) ?? '개미', text, self: id === selfRef.current, zone: scene.zoneOfPlayer(id) };
        ring.push(e);
        setChat(ring.toArray());
        if (chatHiddenRef.current && !document.hidden) setPeek((cur) => [...cur, { entry: e, until: performance.now() + CHAT_PEEK_MS }].slice(-CHAT_PEEK_COUNT));
      },
      onChatEnabled: (on) => setChatOn(on),
      onSign: (id, sign) => {
        scene.setSign(id, sign);
        if (id === selfRef.current) {
          setMySign(sign);
          signLimiterRef.current.confirm(sign);
        }
      },
      onPrayer: (room, p) => {
        const f = feedsRef.current[room];
        f.seen = true;
        f.base = { p, at: performance.now() };
        const hud = room === hudRoomRef.current;
        if (hud) {
          setPrayer(p);
          setFillPct(Math.round(prayerFill(p) * 1000) / 10);
        }
        scene.setGauge(room, prayerFill(p), p.level, p.maxed);
        // 숨은 탭은 축포를 건너뜀 (돌아왔을 때 지난 축포가 터지지 않게)
        const text = prayerBanner(p.celebrate);
        if (text && !document.hidden) {
          scene.celebrate(room, p.celebrate);
          if (hud) setBanner({ text: `${ROOM_LABEL[room]} · ${text}`, key: performance.now() });
        }
      },
    });
    socketRef.current = sock;
    sock.connect();

    // 서버 장면(0.1초마다 바뀔 때) 사이는 서버와 같은 속도로 새는 값을 이어 그림 (TODO 085)
    const leakTimer = window.setInterval(() => {
      if (document.hidden) return;
      for (const room of ROOM_IDS) {
        const base = feedsRef.current[room].base;
        if (!base) continue;
        const shown = { ...base.p, count: leakedCount(base.p, performance.now() - base.at) };
        const fill = prayerFill(shown);
        scene.setGauge(room, fill, shown.level, shown.maxed);
        if (room !== hudRoomRef.current) continue;
        setFillPct(Math.round(fill * 1000) / 10);
        // 글자는 정수가 바뀔 때만 다시 그림
        setPrayer((cur) => (cur && Math.floor(cur.count) === Math.floor(shown.count) && cur.level === shown.level && cur.maxed === shown.maxed && cur.windowS === shown.windowS ? cur : shown));
      }
    }, 80);

    const onVisibility = () => sock.setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(leakTimer);
      feedsRef.current = freshFeeds();
      sock.close();
      scene.dispose();
      socketRef.current = null;
      sceneRef.current = null;
      selfRef.current = null;
      if (import.meta.env.DEV) delete (window as Window & { __temple?: TempleScene }).__temple;
    };
  }, [entry, wsUrl, shoutYeongCha, ring, onZone, showRoom]);

  // 채팅 보내기: 서버와 같은 규칙으로 미리 걸러 알려 준다 (서버는 넘친 것을 조용히 버림). 내 글은 서버가 돌려줄 때 보인다
  const sendChat = useCallback((raw: string): string | null => {
    const sock = socketRef.current;
    if (!sock) return '연결되면 보낼 수 있어요.';
    const c = checkChat(raw);
    if (!c.ok) return c.reason === 'empty' ? '보낼 내용이 없어요.' : chatRejectText(c.reason);
    const now = performance.now();
    limiterRef.current ??= new ChatLimiter(now);
    const r = limiterRef.current.take(c.text, now);
    if (r !== 'ok') return chatRejectText(r);
    return sock.sendChat(c.text) ? null : '연결되면 보낼 수 있어요.';
  }, []);

  // 입력칸에 들어가면 누르고 있던 이동 키를 풂 (키를 뗀 소식이 입력칸으로 가도 계속 걷지 않게)
  const onChatFocus = useCallback(() => sceneRef.current?.clearInput(), []);

  // 채팅 창이 보이는지: 휴대폰은 창을 열었을 때, PC 는 전체화면에서 접었을 때만 안 보임
  // 채팅이 꺼져 있으면 늘 안 보임 (108배 알림만 잠깐 보기로 뜸)
  const chatHidden = chatOn !== true || (touch ? !chatOpen : fs !== 'off' && !fsChatOpen);
  useEffect(() => {
    chatHiddenRef.current = chatHidden;
    if (!chatHidden) setPeek([]);
  }, [chatHidden]);

  // 잠깐 보기는 한 줄씩 5초 뒤 사라짐
  useEffect(() => {
    if (peek.length === 0) return;
    const wait = Math.max(0, Math.min(...peek.map((p) => p.until)) - performance.now());
    const t = setTimeout(() => {
      const now = performance.now();
      setPeek((cur) => cur.filter((p) => p.until > now + 50));
    }, wait + 20);
    return () => clearTimeout(t);
  }, [peek]);

  // 접힌 전체화면 채팅을 Enter 로 펼쳤으면 그려진 뒤 입력칸으로
  useEffect(() => {
    if (!fsChatOpen || !focusChatRef.current) return;
    focusChatRef.current = false;
    chatInputRef.current?.focus();
  }, [fsChatOpen]);

  // 팻말 바꾸기·내리기 (사원 안). 서버와 같은 규칙으로 먼저 보고(같으면 그냥 닫음, 5초 안이면 기다리라고 알림),
  // 보낸 뒤 내 팻말은 서버가 관에 돌려줄 때(onSign) 바뀐다
  const chooseSign = useCallback((sign: string | null) => {
    const sock = socketRef.current;
    if (!sock) return;
    const lim = signLimiterRef.current;
    const now = performance.now();
    const c = lim.check(sign, now);
    if (c.kind === 'wait') {
      setSignWaitLeft(c.waitMs);
      return;
    }
    writeStoredSign(sign);
    if (c.kind === 'ok' && sock.setSign(sign)) lim.take(sign, now);
    setSignPickerOpen(false);
  }, []);

  // 고르기 창이 열린 동안 다음 바꾸기까지 남은 시간을 셈 (0.25초마다)
  useEffect(() => {
    if (!signPickerOpen) return;
    const tick = () => setSignWaitLeft(signLimiterRef.current.waitMs(performance.now()));
    tick();
    const t = window.setInterval(tick, 250);
    return () => window.clearInterval(t);
  }, [signPickerOpen]);

  // 창(팻말 고르기·지표 판)이 열리면 누르고 있던 이동 키를 풂
  const overlay = signPickerOpen || detailKey !== null;
  useEffect(() => {
    if (overlay) sceneRef.current?.clearInput();
  }, [overlay]);

  // 축포 알림은 잠깐만
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(t);
  }, [banner]);

  // 로비로 나가면 제단 화면 그림도 버림 (다음 입장은 그 사원 차트를 새로 찍음)
  useEffect(() => {
    if (!entry) {
      screensRef.current = { kr: {}, us: {} };
      boardRef.current = { kr: null, us: null };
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
  const connOpen = conn.state === 'open';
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

  // 가로 휴대폰 (TODO 101 D5): 화면 방향을 따라감. 아래 메뉴 바는 기도원 탭에서 늘 없음 (TODO 113)
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia(LOW_LANDSCAPE_QUERY);
    } catch (err) {
      console.error('화면 방향을 볼 수 없습니다:', err);
      return;
    }
    const onChange = () => setLowLandscape(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const dismissHint = useCallback(() => {
    writeHintSeen();
    setHintSeen(true);
  }, []);

  // 다른 화면으로 옮겨 가며 사라질 때 브라우저 전체화면도 끝내기
  useEffect(() => () => exitNativeFullscreen(null), []);

  // 자동 절하기 (TODO 109): 켜면 바로 한 번, 그 뒤 BOW_EVERY_MS 마다 절. 내 개미가 움직였거나(걷기·순간이동) 보내지 못하면 멈춤.
  // 108번째 절이면 서버의 마침 소식(onBows)이 끔
  const bowLive = bowing && conn.state === 'open';
  useEffect(() => {
    if (!bowLive) return;
    const start = sceneRef.current?.selfPos() ?? null;
    let last = -Infinity;
    const tick = () => {
      const pos = sceneRef.current?.selfPos() ?? null;
      if (start && pos && Math.hypot(pos.x - start.x, pos.z - start.z) > BOW_MOVE_STOP_M) {
        setBowing(false);
        return;
      }
      const now = performance.now();
      if (now - last < BOW_EVERY_MS) return;
      if (!socketRef.current?.bow()) {
        setBowing(false);
        return;
      }
      last = now;
    };
    tick();
    const timer = setInterval(tick, BOW_CHECK_MS);
    return () => clearInterval(timer);
  }, [bowLive]);

  // 키보드: WASD·방향키 이동, 1~4 외치기, 스페이스 점프, B 절하기(자동 108배), F 전체화면, Esc 화면 덮기 끝내기, Enter 채팅 (PC, 입력칸의 Esc 는 TempleChat 이 빠져나옴)
  useEffect(() => {
    if (!entry) return;
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const down = (e: KeyboardEvent) => {
      // 창이 열린 동안은 사원 조작을 받지 않음 (Esc 는 창이 닫음)
      if (overlay || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        setBowing(false); // 걸으면 자동 절하기 멈춤 (벽에 막혀 못 움직여도)
        // 반복 keydown 도 넣음: 키를 푼 뒤(전체화면 전환 등) 계속 누르고 있으면 다시 걷게 (같은 키를 여러 번 넣어도 같음)
        sceneRef.current?.key(e.code, true);
      } else if (e.code === 'Space' && !closed) {
        // 사원 안에서는 스페이스로 페이지가 내려가거나 눌린 버튼이 다시 눌리지 않게 (누르고 있을 때도)
        e.preventDefault();
        if (!e.repeat) jump();
      } else if (e.code in SHOUT_KEYS && !e.repeat) {
        e.preventDefault();
        shout(SHOUT_KEYS[e.code]);
      } else if (e.code === 'KeyB' && !e.repeat && connOpen) {
        e.preventDefault();
        toggleBow();
      } else if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === 'Escape' && fs === 'fixed') {
        e.preventDefault();
        setFs('off');
      } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !touch && connOpen && chatOn === true && !e.repeat) {
        e.preventDefault();
        sceneRef.current?.clearInput();
        if (fs !== 'off' && !fsChatOpen) {
          focusChatRef.current = true;
          setFsChatOpen(true);
        } else chatInputRef.current?.focus();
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
  }, [entry, shout, jump, toggleBow, toggleFullscreen, fs, closed, touch, connOpen, fsChatOpen, overlay, chatOn]);

  const detailSpec = detailKey ? (indicators.panels.find((p) => p.key === detailKey) ?? null) : null;

  if (!entry) {
    return (
      <TempleLobby
        statusUrl={statusUrl(wsUrl)}
        chatEnabled={chatOn === true}
        onEnter={(r) => {
          setConn({ state: 'connecting' });
          setEntry({ ...r, key: Date.now() });
        }}
      />
    );
  }

  const pr = prayer ?? prayerFromGauge(gauge.yeongcha);
  const fill = prayerFill(pr);
  const lsBar = longShort ? longShortBar(longShort) : null;
  const open = conn.state === 'open';
  const landscapeHint = landscapeHintVisible({ touch, lowLandscape, full: fs !== 'off', inside: open, seen: hintSeen });
  const CHIP = 'px-2.5 py-1 rounded-pill bg-canvas/85 text-ink text-xs';
  const full = fs !== 'off';
  const ICON_BTN = 'w-11 h-11 inline-flex items-center justify-center rounded-full bg-canvas/85 text-ink cursor-pointer hover:bg-canvas';
  // 채팅 버튼: 휴대폰은 늘, PC 는 전체화면에서 창을 접고 펼 때만 (평소 PC 는 오른쪽에 늘 보임)
  const chatVisible = chatOn === true;
  const chatBtn = chatVisible && (touch || full);
  const chatStatus: ChatStatus = !chatOn ? 'off' : open ? 'ready' : 'waiting';
  const chatWaitHint = conn.state === 'queued' ? '입장하면 채팅할 수 있어요' : closed ? '연결이 끊겨 보낼 수 없어요' : '연결되면 채팅할 수 있어요';
  // PC 평소 = 스테이지 옆 칸, PC 전체화면 = 장면 위 오른쪽에 뜨는 투명 창 (TODO 101 D4, 접을 수 있음)
  const sideChat = chatVisible && !touch && !full;
  const floatChat = chatVisible && !touch && full && fsChatOpen;
  // 휴대폰 조작 여백 (TODO 095): 전체화면이면 홈 바·노치(안전 영역)만큼 더 띄움
  const thumbSide = hand === 'right' ? 'right' : 'left'; // 행동 버튼 쪽
  const stickSide = hand === 'right' ? 'left' : 'right'; // 조이스틱 쪽
  const edgePad = (edge: 'left' | 'right' | 'bottom') => (full ? `calc(1rem + env(safe-area-inset-${edge}))` : '1rem');
  // 휴대폰 채팅 창 자리 (오른손 배치일 때만 행동 버튼과 겹침)
  // - 세로: 위 버튼 두 줄(나가기 줄 + 팻말·좌우 바꾸기 줄, 7rem) 아래부터 행동 버튼 상자 위 0.5rem까지 (TODO 101 D3: 팻말 버튼을 가리지 않게)
  // - 낮은 가로: 행동 버튼 상자 왼쪽 0.5rem까지, 너비는 무대 가운데까지(최소 13rem), 높이는 아래 여백까지
  const chatMaxH = `calc(100% - 7rem - ${TOUCH_ACTIONS_BOX.height}px - ${edgePad('bottom')} - 0.5rem)`;
  const chatSideR = `calc(${edgePad('right')} + ${TOUCH_ACTIONS_BOX.width}px + 0.5rem)`;
  const chatBoxVars = {
    '--chat-max-h': chatMaxH,
    '--chat-min-h': `min(13rem, ${chatMaxH})`,
    '--chat-side-r': chatSideR,
    '--chat-side-w': `max(13rem, calc(50% - ${chatSideR}))`,
    '--chat-side-h': `calc(100% - 4rem - ${edgePad('bottom')})`,
    '--chat-edge-r': full ? 'calc(0.5rem + env(safe-area-inset-right))' : '0.5rem',
  } as React.CSSProperties;
  // 팻말 버튼 (미국 사원, 입장 뒤): PC 는 위 오른쪽 버튼 줄 맨 앞, 휴대폰은 그 아래 '좌우 바꾸기' 옆 (아래 행동 묶음과 겹치지 않게)
  const signBtn = open;
  const myTicker = mySign ? splitSign(mySign).ticker : null;
  // 위 오른쪽 첫 줄 버튼 수 → 위 왼쪽 HUD 가 비켜 둘 폭
  const topBtns = 2 + (chatBtn ? 1 : 0) + (signBtn && !touch ? 1 : 0);
  const hudRight = topBtns >= 4 ? 'right-56' : topBtns === 3 ? 'right-40' : 'right-28';
  // 전체화면 위쪽 HUD·버튼 (TODO 099): 가로 휴대폰의 노치(안전 영역)만큼 안쪽으로. 평소에는 클래스 위치 그대로
  const hudRightRem = topBtns >= 4 ? 14 : topBtns === 3 ? 10 : 7;
  const hudStyle: React.CSSProperties | undefined = full
    ? {
        top: 'calc(0.75rem + env(safe-area-inset-top))',
        left: 'calc(0.75rem + env(safe-area-inset-left))',
        right: `calc(${hudRightRem}rem + env(safe-area-inset-right))`,
      }
    : undefined;
  const topBtnStyle: React.CSSProperties | undefined = full
    ? { top: 'calc(0.5rem + env(safe-area-inset-top))', right: 'calc(0.5rem + env(safe-area-inset-right))' }
    : undefined;
  const signButton = signBtn && (
    <button
      type="button"
      aria-label={myTicker ? `팻말 바꾸기 (지금: ${myTicker})` : '팻말 고르기'}
      aria-haspopup="dialog"
      title={myTicker ? `팻말: ${myTicker} (바꾸기·내리기)` : '팻말 들기'}
      data-temple-sign-btn={mySign ?? ''}
      className={`${ICON_BTN} relative ${mySign ? 'ring-2 ring-(--color-notion-blue)' : ''}`}
      onClick={() => setSignPickerOpen(true)}
    >
      <Signpost className="w-5 h-5" />
    </button>
  );

  return (
    // 전체화면: 3D 화면이 화면 전체를 채움 (브라우저 전체화면, 안 되면 페이지를 덮는 고정 층)
    // PC 평소: 넓힌 틀에서 스테이지 | 채팅 (1024px 아래는 채팅이 스테이지 밑). 스테이지 요소는 늘 같은 자리라 장면이 다시 만들어지지 않는다
    <div ref={rootRef} className={full ? 'fixed inset-0 z-[80] m-0 bg-canvas' : `w-full ${touch ? 'max-w-5xl' : 'max-w-[1536px]'} mx-auto space-y-3`}>
      <div className={full ? 'flex h-full' : touch ? '' : sideChat ? 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]' : 'grid'}>
      <div
        ref={stageRef}
        className={`@container relative overflow-hidden bg-surface select-none touch-none ${
          full
            ? 'h-full flex-1 min-w-0'
            : touch && lowLandscape
              ? // 낮은 가로 휴대폰 (TODO 101 E): 머리글(3.5rem)·여백 아래 보이는 높이에 딱 맞춤 → 조이스틱·영차가 스크롤 없이 보임
                'h-[calc(100dvh-5.5rem)] min-h-[240px] rounded-panel border border-hairline'
              : 'h-[72vh] min-h-[360px] max-h-[760px] rounded-panel border border-hairline'
        }`}
      >
        {/* 위 왼쪽: 사원·인원·방 게이지·전체 롱숏 */}
        <div className={`absolute top-3 left-3 ${hudRight} flex flex-col items-start gap-1.5 pointer-events-none z-20`} style={hudStyle}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`${CHIP} font-semibold`}>
              {ZONE_LABEL[zone]}
              {hall !== null && ` · ${hall}관`}
            </span>
            <span className={`${CHIP} num inline-flex items-center gap-1`}>
              <Users className="w-3.5 h-3.5" />
              {count}명
            </span>
            {conn.state === 'connecting' && <span className={CHIP}>입장 중…</span>}
            {conn.state === 'queued' && <span className={CHIP}>대기 중</span>}
            {conn.state === 'reconnecting' && <span className={CHIP}>다시 연결하는 중…</span>}
          </div>
          <div data-temple-gauge className={`${chatBtn ? 'w-48' : 'w-56'} sm:w-64 px-3 py-2 rounded-md bg-canvas/85 text-ink space-y-1.5`} aria-live="polite">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[11px]">
              <span className="font-semibold">기도 게이지 · {ROOM_LABEL[hudRoom]}</span>
              <span className={`num ${pr.maxed ? 'font-semibold text-ink' : 'text-muted'}`}>{prayerLabel(pr)}</span>
            </div>
            <div className="h-2 rounded-pill bg-ink/10 overflow-hidden">
              <div className="h-full bg-(--color-notion-blue) transition-[width] duration-150" style={{ width: `${prayer ? fillPct : Math.round(fill * 100)}%` }} />
            </div>
            {longShort && lsBar ? (
              <div className="space-y-1" aria-label="롱·숏 전체 개수">
                <div className="flex justify-between text-xs font-semibold num">
                  <span className="text-red-600 dark:text-red-400">🔥 롱 {longShort.long}</span>
                  <span className="text-blue-600 dark:text-blue-400">숏 {longShort.short} 🧊</span>
                </div>
                <div className="flex justify-between h-2 rounded-pill bg-ink/10 overflow-hidden">
                  <div className="h-full bg-red-600 dark:bg-red-400 transition-[width] duration-150" style={{ width: `${lsBar.long}%` }} />
                  <div className="h-full bg-blue-600 dark:bg-blue-400 transition-[width] duration-150" style={{ width: `${lsBar.short}%` }} />
                </div>
                <div className="flex flex-wrap justify-between gap-x-2 text-[11px] leading-tight num">
                  <span className="text-muted">
                    입장 {longShort.players}명 · 최대 {longShortMax(longShort)}개
                  </span>
                  <span>
                    내 롱 {myLs.long} · 숏 {myLs.short} ({myLs.long + myLs.short}/{LS_MAX_PER_PLAYER})
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-muted">롱·숏 개수를 불러오는 중…</p>
            )}
          </div>
          {/* 작은 지도 (TODO 101 B4): 게이지 카드 아래, 접을 수 있음 */}
          {open && <TempleMinimap readDots={readMapDots} zone={zone} defaultOpen={!touch} className={touch ? 'w-32' : 'w-40'} />}
          {/* 채팅 창이 안 보일 때 새 줄을 5초씩 잠깐 (최근 3줄) */}
          {chatHidden && peek.length > 0 && (
            <div className={`${chatBtn ? 'w-48' : 'w-56'} sm:w-64 space-y-1`} aria-live="polite">
              {peek.map((p) => (
                <p key={p.entry.key} className="px-2.5 py-1 rounded-md bg-canvas/85 text-ink text-xs leading-snug line-clamp-2 break-words animate-templeChatPeek">
                  {p.entry.system ? (
                    <span className="text-muted">{p.entry.text}</span>
                  ) : (
                    <>
                      {p.entry.zone && <ChatZoneTag zone={p.entry.zone} />}
                      <span className={`font-semibold mr-1 ${p.entry.self ? 'text-(--color-notion-blue)' : 'text-muted'}`}>{p.entry.nick}</span>
                      {p.entry.text}
                    </>
                  )}
                </p>
              ))}
            </div>
          )}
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

        {/* 위 오른쪽: (채팅) · 전체화면 · 나가기, 휴대폰은 그 아래 '좌우 바꾸기' */}
        <div className="absolute top-2 right-2 z-30 flex flex-col items-end gap-2" style={topBtnStyle}>
          <div className="flex gap-2">
            {!touch && signButton}
            {chatBtn && (
              <button
                type="button"
                aria-label={(touch ? chatOpen : fsChatOpen) ? '채팅 닫기' : '채팅 열기'}
                aria-pressed={touch ? chatOpen : fsChatOpen}
                title={touch ? '채팅' : fsChatOpen ? '채팅 접기' : '채팅 펼치기 (Enter)'}
                className={ICON_BTN}
                onClick={() => (touch ? setChatOpen((v) => !v) : setFsChatOpen((v) => !v))}
              >
                <MessageSquare className="w-5 h-5" />
              </button>
            )}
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
          {touch && open && (
            <div className="flex gap-2">
              {signButton}
              <button
                type="button"
                aria-label="좌우 바꾸기"
                aria-pressed={hand === 'left'}
                title={hand === 'left' ? '좌우 바꾸기 (지금: 조이스틱 오른쪽)' : '좌우 바꾸기 (지금: 조이스틱 왼쪽)'}
                data-temple-hand={hand}
                className={`${ICON_BTN} ${hand === 'left' ? 'ring-2 ring-(--color-notion-blue)' : ''}`}
                onClick={toggleHand}
              >
                <ArrowLeftRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* PC 전체화면 채팅 (TODO 101 D4): 장면 위 오른쪽, 위 버튼 줄 아래부터 아래 1rem까지. 그 띠 안에서만 마우스를 받음 */}
        {floatChat && (
          <TempleChat
            variant="float"
            messages={chat}
            status={chatStatus}
            waitingHint={chatWaitHint}
            onSend={sendChat}
            inputRef={chatInputRef}
            onInputFocus={onChatFocus}
            onClose={() => setFsChatOpen(false)}
            closeLabel="채팅 접기"
            className="absolute top-16 bottom-4 w-80 z-20 select-text"
            style={{ right: 'calc(0.5rem + env(safe-area-inset-right))' }}
          />
        )}

        {/* 휴대폰 채팅 창: 오른쪽 위, 장면 위에 (조이스틱·외치기 버튼은 아래라 가리지 않음) */}
        {touch && chatVisible && chatOpen && (
          // 행동 버튼(영차·점프·롱·숏)과 겹치지 않게 (TODO 095): 세로는 버튼 위에서 끝나고,
          // 낮은 가로 화면(높이 500px 이하)은 버튼 왼쪽 옆에 세움 (왼쪽 절반 조이스틱 자리는 비움)
          <div
            className={`absolute right-(--chat-edge-r) top-28 [@media(max-height:500px)]:top-16 z-40 w-[min(20rem,calc(100%-1rem))] h-[45%] flex flex-col ${
              hand === 'right'
                ? 'max-h-(--chat-max-h) min-h-(--chat-min-h) [@media(max-height:500px)]:right-(--chat-side-r) [@media(max-height:500px)]:w-(--chat-side-w) [@media(max-height:500px)]:h-(--chat-side-h) [@media(max-height:500px)]:max-h-none [@media(max-height:500px)]:min-h-0'
                : 'min-h-[13rem]'
            }`}
            style={chatBoxVars}
          >
            <TempleChat
              variant="overlay"
              messages={chat}
              status={chatStatus}
              waitingHint={chatWaitHint}
              onSend={sendChat}
              inputRef={chatInputRef}
              onInputFocus={onChatFocus}
              onClose={() => setChatOpen(false)}
              className="flex-1 select-text touch-pan-y"
            />
          </div>
        )}

        {touch && open && (
          <TempleTouch
            hand={hand}
            padSide={edgePad(stickSide)}
            padBottom={edgePad('bottom')}
            onStick={(x, y) => sceneRef.current?.setStick(x, y)}
            onLook={(dx, dy) => sceneRef.current?.look(dx, dy)}
            onTap={(x, y) => sceneRef.current?.tapTouch(x, y)}
            onZoom={(d) => sceneRef.current?.zoom(d)}
          />
        )}

        {/* 휴대폰 행동 버튼 (TODO 095): 엄지 쪽 아래 모서리에 영차(크게)·점프·롱·숏을 호 모양으로.
            onClick은 조이스틱을 누른 채(두 번째 손가락) 누르면 안 생겨서 pointerdown으로 받는다.
            묶음 상자가 틈까지 받아서, 버튼을 살짝 빗나가도 카메라가 돌거나 영차가 나가지 않는다 */}
        {touch && open && (
          <div
            role="group"
            aria-label="행동"
            data-temple-actions={hand}
            className="absolute z-20 touch-none select-none"
            style={{ [thumbSide]: edgePad(thumbSide), bottom: edgePad('bottom'), width: TOUCH_ACTIONS_BOX.width, height: TOUCH_ACTIONS_BOX.height }}
            onPointerDown={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
          >
            {TOUCH_ACTIONS.map((a) => {
              const look = TOUCH_ACTION_LOOK[a.id];
              return (
                <button
                  key={a.id}
                  type="button"
                  data-temple-action={a.id}
                  aria-label={look.aria}
                  aria-pressed={a.id === 'bow' ? bowing : undefined}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    touchAction(a.id);
                  }}
                  className={`absolute inline-flex flex-col items-center justify-center rounded-pill font-bold shadow-sm cursor-pointer active:scale-95 transition-transform ${a.id === 'bow' && bowing ? BOW_TONE_ON : look.tone} ${look.text}`}
                  style={{ [thumbSide]: a.side, bottom: a.bottom, width: a.size, height: a.size }}
                >
                  {a.id === 'jump' && <ChevronsUp className="w-4 h-4 -mb-0.5" aria-hidden="true" />}
                  {look.label}
                  {a.id === 'bow' && (bowing || myBows > 0) && <span className="text-[9px] font-medium leading-none tabular-nums">{myBows}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 가로 휴대폰 전체화면 안내 (TODO 101 D5): 한 번만, 누르면 닫히고 이 브라우저에 기억 */}
        {landscapeHint && (
          <button
            type="button"
            data-temple-landscape-hint
            aria-label="가로 화면은 전체화면이 더 넓어요 (눌러서 닫기)"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={dismissHint}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40 max-w-[calc(100%-2rem)] min-h-11 px-4 py-2.5 inline-flex items-center gap-2 rounded-pill bg-canvas/90 text-ink text-sm font-medium shadow-md cursor-pointer"
          >
            {/* ⛶ 글자는 휴대폰 글꼴에 없을 수 있어 전체화면 버튼과 같은 아이콘으로 */}
            <span>
              가로 화면은 전체화면(
              <Maximize className="inline w-3.5 h-3.5 align-[-2px]" aria-hidden="true" />
              )이 더 넓어요
            </span>
            <span className="text-[11px] text-muted font-normal">눌러서 닫기</span>
          </button>
        )}

        {/* 외치기 버튼: PC 아래 가운데 한 줄 (휴대폰은 위의 행동 묶음) */}
        {!touch && open && (
          <div className="absolute left-1/2 bottom-4 -translate-x-1/2 z-20 flex gap-2" role="group" aria-label="외치기">
            {SHOUTS.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => shout(i as ShoutCode)}
                aria-label={`${s} 외치기 (키 ${i + 1})`}
                className={`w-16 h-12 text-base rounded-pill font-bold shadow-sm cursor-pointer active:scale-95 transition-transform ${SHOUT_TONE[i]}`}
              >
                {s}
                <span className="ml-1 text-[10px] font-normal opacity-80">{i + 1}</span>
              </button>
            ))}
            {/* 절 (TODO 109): 누르면 자동 108배, 다시 누르면 멈춤. 켜졌거나 센 절이 있으면 n/108 */}
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur(); // 초점이 남으면 스페이스·Enter 가 이 버튼을 다시 누름
                toggleBow();
              }}
              aria-pressed={bowing}
              aria-label={bowing ? `자동 절하기 멈추기 (키 B, 지금 ${myBows}배)` : '자동 절하기 시작 (키 B, 108배)'}
              className={`h-12 px-4 text-base rounded-pill font-bold shadow-sm cursor-pointer active:scale-95 transition-transform ${bowing ? BOW_TONE_ON : BOW_TONE_OFF}`}
            >
              절
              <span className="ml-1 text-[10px] font-normal opacity-80 tabular-nums">{bowing || myBows > 0 ? `${myBows}/${BOW_GOAL}` : 'B'}</span>
            </button>
          </div>
        )}

        {!touch && open && (
          <TempleControlsGuide chat={chatVisible} className="absolute left-3 bottom-3 z-20 hidden @3xl:block" />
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
            <div role="alert" data-temple-closed={conn.error ?? 'disconnected'} className="mx-4 px-5 py-4 rounded-panel bg-canvas border border-hairline text-center space-y-3 max-w-[22rem]">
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
      {/* PC 평소 채팅: 스테이지 오른쪽 (좁으면 밑) */}
      {sideChat && (
        <TempleChat
          variant="side"
          messages={chat}
          status={chatStatus}
          waitingHint={chatWaitHint}
          onSend={sendChat}
          inputRef={chatInputRef}
          onInputFocus={onChatFocus}
          className="h-80 lg:h-[72vh] lg:min-h-[360px] lg:max-h-[760px] rounded-panel border border-hairline overflow-hidden"
        />
      )}
      </div>
      {/* 팻말 고르기 창 (미국 사원): 사원 틀 안(전체화면이면 그 안)에 그려 장면 위에 뜸 */}
      {signPickerOpen && signBtn && (
        <TempleSheet
          variant="picker"
          label="팻말 고르기"
          closeLabel="팻말 창 닫기"
          onClose={() => setSignPickerOpen(false)}
          data={{ 'data-temple-sign-dialog': mySign ?? '' }}
          title={
            <div>
              <h2 className="text-base font-semibold text-ink">팻말</h2>
              <p className="text-xs text-muted">한 사람에 하나. 고른 종목이 개미 머리 위 팻말에 보여요.</p>
            </div>
          }
        >
          <TempleSignPicker
            value={mySign}
            onPick={(s) => chooseSign(s)}
            onRemove={() => chooseSign(null)}
            locked={signWaitLeft > 0}
            notice={signWaitLeft > 0 ? signWaitText(signWaitLeft) : null}
            autoFocus
          />
        </TempleSheet>
      )}
      {/* 지표 판 창 (회랑 판을 누름) */}
      {detailSpec && (
        <TempleIndicatorDetail
          spec={detailSpec}
          state={indicators.states[detailSpec.key]}
          onClose={() => setDetailKey(null)}
          onOpen={onNavigate && (() => onNavigate(detailSpec.nav.category, detailSpec.nav.item, detailSpec.nav.symbol))}
        />
      )}
      <TempleChartScreens theme={theme} variant="kr" onScreen={onScreenKr} onBoard={onBoardKr} onNotice={onNotice} />
      <TempleChartScreens theme={theme} variant="us" onScreen={onScreenUs} onBoard={onBoardUs} />
      {!full && (
        <p className="text-xs text-muted">
          {entry.nick} 님으로 입장 ·{' '}
          {chatVisible
            ? '채팅은 같은 관 사람에게만 보이고, 채팅을 포함해 아무것도 저장되지 않아요. 10분 동안 움직이거나 외치거나 채팅하지 않으면 자동으로 나가요.'
            : '아무것도 저장되지 않아요. 10분 동안 움직이거나 외치지 않으면 자동으로 나가요.'}
        </p>
      )}
    </div>
  );
};

export default TempleView;
