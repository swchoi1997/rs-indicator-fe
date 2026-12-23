// 주식 기도원 입장 전 화면 (TODO 066): 실시간 인원, 닉네임, 셔츠 그리기 (64×64 픽셀)
// 세계 하나 (TODO 101): 사원 고르기 없이 '기도원 입장' 버튼 하나. 시간 제한 없음 (096 여는 시간은 없앰).
// 팻말 (TODO 096, 101 부터 누구나): '팻말 (선택)'. 이 브라우저에 마지막 팻말만 기억
import React, { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, LogIn, RotateCcw, Trash2, Users } from 'lucide-react';
import { getTempleStatus } from '../../../api/client';
import type { TempleStatus } from '../../../api/types';
import { TempleSignPicker, readStoredSign, writeStoredSign } from './TempleSignPicker';
import { templeCountText } from '../../home/homeModel';
import {
  NICK_MAX_CHARS,
  SHIRT_SIZE,
  HALL_CAP,
  MAX_HALLS,
  shirtSizeOk,
  waitingText,
  validateNick,
} from './templeModel';

export interface LobbyResult {
  nick: string;
  shirt: string; // base64 PNG (data: 접두어 없음)
  /** 팻말 'NASDAQ:AAPL' (없음 = null) */
  sign: string | null;
}

interface Props {
  statusUrl: string;
  /** 관리자 채팅 스위치가 켜져 있는지 (꺼져 있거나 모르면 채팅 안내를 숨김) */
  chatEnabled: boolean;
  onEnter: (r: LobbyResult) => void;
}

const NICK_KEY = 'temple_nick_v1';
const SHIRT_KEY = 'temple_shirt_v1';
const BASE = '#f2efe9'; // 셔츠 바탕 (지우개도 이 색)
// 셔츠 물감 (사용자가 그리는 그림 색이라 디자인 토큰이 아님)
const PAINTS = ['#111111', '#dc2626', '#f97316', '#facc15', '#16a34a', '#2563eb', '#7c3aed', '#ffffff'];
const STATUS_EVERY_MS = 10_000;

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (err) {
    console.error('기도원 저장값을 읽지 못했습니다:', err);
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.error('기도원 저장값을 쓰지 못했습니다:', err);
  }
}

/** 기본 셔츠: 바탕 + 빨간 위 화살표 (떡상) */
function drawDefault(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = BASE;
  ctx.fillRect(0, 0, SHIRT_SIZE, SHIRT_SIZE);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(28, 24, 8, 26);
  for (let i = 0; i < 14; i++) ctx.fillRect(32 - i, 12 + i, i * 2, 1);
}

const ShirtEditor: React.FC<{ canvasRef: React.RefObject<HTMLCanvasElement | null> }> = ({ canvasRef }) => {
  const [paint, setPaint] = useState(PAINTS[1]);
  const [eraser, setEraser] = useState(false);
  const [brush, setBrush] = useState<1 | 3>(3);
  const [canUndo, setCanUndo] = useState(false);
  const undoRef = useRef<ImageData | null>(null);
  const strokeRef = useRef<{ id: number; x: number; y: number } | null>(null);

  // 처음: 지난 그림 또는 기본 셔츠
  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    drawDefault(ctx);
    const saved = readLocal(SHIRT_KEY);
    if (!saved) return;
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, SHIRT_SIZE, SHIRT_SIZE);
    img.onerror = () => console.error('지난 셔츠 그림을 읽지 못했습니다.');
    img.src = `data:image/png;base64,${saved}`;
  }, [canvasRef]);

  const ctx = () => canvasRef.current?.getContext('2d') ?? null;

  const toPixel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.floor(((e.clientX - r.left) / r.width) * SHIRT_SIZE),
      y: Math.floor(((e.clientY - r.top) / r.height) * SHIRT_SIZE),
    };
  };

  const dot = (c: CanvasRenderingContext2D, x: number, y: number) => {
    const off = brush === 3 ? 1 : 0;
    c.fillRect(x - off, y - off, brush, brush);
  };

  const line = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) dot(c, Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps));
  };

  const snapshot = () => {
    const c = ctx();
    if (!c) return;
    undoRef.current = c.getImageData(0, 0, SHIRT_SIZE, SHIRT_SIZE);
    setCanUndo(true);
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ctx();
    if (!c || strokeRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    snapshot();
    c.fillStyle = eraser ? BASE : paint;
    const p = toPixel(e);
    dot(c, p.x, p.y);
    strokeRef.current = { id: e.pointerId, ...p };
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = strokeRef.current;
    const c = ctx();
    if (!s || !c || s.id !== e.pointerId) return;
    const p = toPixel(e);
    c.fillStyle = eraser ? BASE : paint;
    line(c, s.x, s.y, p.x, p.y);
    strokeRef.current = { id: s.id, ...p };
  };

  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (strokeRef.current?.id === e.pointerId) strokeRef.current = null;
  };

  const undo = () => {
    const c = ctx();
    if (!c || !undoRef.current) return;
    c.putImageData(undoRef.current, 0, 0);
    undoRef.current = null;
    setCanUndo(false);
  };

  const clear = () => {
    const c = ctx();
    if (!c) return;
    snapshot();
    c.fillStyle = BASE;
    c.fillRect(0, 0, SHIRT_SIZE, SHIRT_SIZE);
  };

  const TOOL = 'h-11 sm:h-9 min-w-11 sm:min-w-9 px-2.5 inline-flex items-center justify-center gap-1 rounded-pill border text-sm whitespace-nowrap cursor-pointer';
  const toolTone = (on: boolean) => (on ? 'border-ink bg-ink text-canvas' : 'border-hairline text-ink hover:border-ink');

  // 화면 폭이 아니라 카드 폭(@container, 부모 section)을 본다 (TODO 073): PC 두 칸 배치에선 카드가 좁아 도구를 그림판 아래에 둔다
  return (
    <div className="flex flex-col @xl:flex-row gap-3 items-start">
      <canvas
        ref={canvasRef}
        width={SHIRT_SIZE}
        height={SHIRT_SIZE}
        aria-label="셔츠 그리기 (64×64)"
        className="w-64 h-64 max-w-full shrink-0 rounded-md border border-hairline cursor-crosshair touch-none bg-canvas"
        style={{ imageRendering: 'pixelated' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <div className="space-y-2.5 min-w-0 w-full @xl:w-auto @xl:flex-1">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="물감">
          {PAINTS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={!eraser && paint === c}
              aria-label={`색 ${c}`}
              onClick={() => {
                setPaint(c);
                setEraser(false);
              }}
              className={`w-11 h-11 sm:w-8 sm:h-8 rounded-full border-2 cursor-pointer ${!eraser && paint === c ? 'border-ink scale-110' : 'border-hairline'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setEraser(false)} className={`${TOOL} ${toolTone(!eraser)}`} aria-pressed={!eraser}>
            <Brush className="w-4 h-4" />붓
          </button>
          <button type="button" onClick={() => setEraser(true)} className={`${TOOL} ${toolTone(eraser)}`} aria-pressed={eraser}>
            <Eraser className="w-4 h-4" />지우개
          </button>
          <button type="button" onClick={() => setBrush(1)} className={`${TOOL} ${toolTone(brush === 1)}`} aria-pressed={brush === 1}>1px</button>
          <button type="button" onClick={() => setBrush(3)} className={`${TOOL} ${toolTone(brush === 3)}`} aria-pressed={brush === 3}>3px</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={undo} disabled={!canUndo} className={`${TOOL} ${toolTone(false)} disabled:opacity-40 disabled:cursor-not-allowed`}>
            <RotateCcw className="w-4 h-4" />되돌리기
          </button>
          <button type="button" onClick={clear} className={`${TOOL} ${toolTone(false)}`}>
            <Trash2 className="w-4 h-4" />모두 지우기
          </button>
        </div>
        <p className="text-[11px] text-subtle">그림은 셔츠 앞뒤에 그대로 찍혀요. 저장되지 않고 나가면 사라져요 (이 브라우저에만 마지막 그림을 기억).</p>
      </div>
    </div>
  );
};

export const TempleLobby: React.FC<Props> = ({ statusUrl, chatEnabled, onEnter }) => {
  const [nick, setNick] = useState(() => readLocal(NICK_KEY) ?? '');
  const [nickError, setNickError] = useState<string | null>(null);
  const [status, setStatus] = useState<TempleStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [sign, setSign] = useState<string | null>(readStoredSign);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 인원: 10초마다
  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = () => {
      getTempleStatus(statusUrl, ctrl.signal)
        .then((s) => {
          setStatus(s);
          setStatusError(false);
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return;
          console.error('기도원 인원을 불러오지 못했습니다:', err);
          setStatusError(true);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) timer = setTimeout(load, STATUS_EVERY_MS);
        });
    };
    load();
    return () => {
      ctrl.abort();
      if (timer) clearTimeout(timer);
    };
  }, [statusUrl]);

  const enter = () => {
    const ok = validateNick(nick);
    if (!ok) {
      setNickError(`닉네임은 1~${NICK_MAX_CHARS}자의 한글·영문·숫자·공백·_·- 만 쓸 수 있어요.`);
      return;
    }
    const c = canvasRef.current;
    if (!c) return;
    const shirt = c.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
    if (!shirtSizeOk(shirt)) {
      setNickError('셔츠 그림이 너무 복잡해요. 조금 단순하게 그려 주세요.');
      return;
    }
    setNickError(null);
    writeLocal(NICK_KEY, ok);
    writeLocal(SHIRT_KEY, shirt);
    onEnter({ nick: ok, shirt, sign });
  };

  const disabled = status?.enabled === false;
  const countLine = templeCountText(status);
  const waiting = status && !disabled ? waitingText(status.waiting) : null;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4">
      <header className="space-y-1">
        <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight">주식 기도원</h1>
        <p className="text-sm text-muted">
          큰 사원 하나에 모여 다 함께 &ldquo;영! 차!&rdquo;를 외쳐 보세요. 국내관(코스피·코스닥)과 미국관(나스닥·S&amp;P500), 지표가 걸린 회랑을 걸어 다니고, 롱·숏으로 내 생각도 표시할 수 있어요.
        </p>
      </header>

      {disabled && (
        <p role="status" className="px-4 py-3 rounded-md border border-hairline bg-surface text-sm text-ink">지금은 주식 기도원을 쉬고 있어요. 잠시 뒤 다시 찾아 주세요.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start">
        <section className="bg-surface border border-hairline rounded-panel p-4 space-y-4" aria-label="입장">
          <div className="space-y-1.5">
            <p className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-medium text-ink num" data-temple-lobby-count={status ? status.total : ''}>
              <Users className="w-4 h-4" aria-hidden="true" />
              {disabled ? '쉬는 중' : countLine ?? (statusError ? '인원 확인 불가' : '인원 확인 중…')}
              {waiting && <span className="text-muted font-normal">· {waiting}</span>}
            </p>
            <p className="text-[11px] text-subtle">
              24시간 열려 있어요. 한 관에 {HALL_CAP}명까지, 1관이 차면 2관이 열려요 (최대 {MAX_HALLS}관). 모두 차면 줄을 서서 기다려요.
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">닉네임 (저장되지 않음, 겹쳐도 괜찮아요)</span>
            <input
              type="text"
              value={nick}
              maxLength={NICK_MAX_CHARS + 4}
              onChange={(e) => {
                setNick(e.target.value);
                setNickError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') enter();
              }}
              placeholder="예: 존버개미"
              aria-invalid={nickError !== null}
              className="w-full h-12 sm:h-10 px-3 rounded-input border border-hairline bg-canvas text-ink text-base sm:text-sm outline-none focus:border-ink"
            />
          </label>
          {nickError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">{nickError}</p>
          )}

          <div className="space-y-1.5" role="group" aria-label="팻말 (선택)" data-temple-lobby-sign>
            <span className="text-xs font-medium text-muted">팻말 (선택) · 개미 머리 위에 종목 팻말을 들어요</span>
            <TempleSignPicker
              value={sign}
              onPick={(s) => {
                setSign(s);
                writeStoredSign(s);
              }}
              onRemove={() => {
                setSign(null);
                writeStoredSign(null);
              }}
            />
          </div>

          <button
            type="button"
            onClick={enter}
            disabled={disabled}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <LogIn className="w-4 h-4" />
            기도원 입장
          </button>
          <p className="text-[11px] text-subtle">
            {chatEnabled && '채팅은 같은 관 사람들과만 하고, 어디에도 저장되지 않아요. '}투자 권유가 아닌 놀이 공간입니다.
          </p>
        </section>

        <section className="@container bg-surface border border-hairline rounded-panel p-4 space-y-3 min-w-0" aria-label="셔츠 그리기">
          <span className="text-xs font-medium text-muted">내 개미 셔츠 그리기</span>
          <ShirtEditor canvasRef={canvasRef} />
        </section>
      </div>
    </div>
  );
};
