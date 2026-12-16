// 미국 사원 팻말 고르기 (TODO 096): 미국 종목 찾기(/stocks/search, 다른 종목 보기와 같은 API) → 'NASDAQ:AAPL' 팻말.
// 로비(미국 사원을 골랐을 때 '팻말 (선택)')와 사원 안('팻말' 버튼 → 창)에서 같이 쓴다. 저장하지 않고 이 브라우저에 마지막 팻말만 기억.
import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchUsStocks } from '../../../api/client';
import type { UsStockSearchItem } from '../../../api/types';
import { SEARCH_MAX_LENGTH, US_MARKETS, searchQuery, type SearchState } from '../../views/usStockSearchModel';
import { SIGN_KEY, parseStoredSign, signOf, splitSign } from './templeModel';

const DEBOUNCE_MS = 300;

/** 이 브라우저에 기억한 마지막 팻말 (없거나 못 읽으면 null) */
export function readStoredSign(): string | null {
  try {
    return parseStoredSign(localStorage.getItem(SIGN_KEY));
  } catch (err) {
    console.error('기억한 팻말을 읽지 못했습니다:', err);
    return null;
  }
}

/** 마지막 팻말 기억 (null = 지움) */
export function writeStoredSign(sign: string | null) {
  try {
    if (sign) localStorage.setItem(SIGN_KEY, sign);
    else localStorage.removeItem(SIGN_KEY);
  } catch (err) {
    console.error('팻말을 기억하지 못했습니다:', err);
  }
}

interface Option {
  sign: string;
  ticker: string;
  name: string;
  market: string;
}

/** 찾기 결과 → 팻말 후보 (미국 시장·팻말 모양이 맞는 것만) */
function toOptions(items: UsStockSearchItem[]): Option[] {
  const out: Option[] = [];
  for (const it of items) {
    const market = it.market.trim().toUpperCase();
    if (!US_MARKETS.some((m) => m === market)) continue;
    const sign = signOf(market, it.stock_code);
    if (!sign || out.some((o) => o.sign === sign)) continue;
    out.push({ sign, ticker: splitSign(sign).ticker, name: it.stock_name, market });
  }
  return out;
}

interface Props {
  /** 지금 팻말 (없으면 null) */
  value: string | null;
  onPick: (sign: string) => void;
  onRemove: () => void;
  /** 잠시 바꿀 수 없음 (5초 제한): 고르기·내리기 버튼을 막음 */
  locked?: boolean;
  /** 고르기 위에 보이는 안내 (예: '잠시 후 다시 바꿀 수 있어요 (3초)') */
  notice?: string | null;
  /** 처음 그릴 때 찾기 칸에 포커스 (마우스가 있는 기기만. 휴대폰에서 키보드가 바로 뜨지 않게) */
  autoFocus?: boolean;
}

export const TempleSignPicker: React.FC<Props> = ({ value, onPick, onRemove, locked = false, notice = null, autoFocus = false }) => {
  const [text, setText] = useState('');
  const [state, setState] = useState<SearchState>('idle');
  const [options, setOptions] = useState<Option[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const q = searchQuery(text);
  const current = value ? splitSign(value) : null;

  // 입력이 바뀌면 잠깐 기다렸다 찾음. 이전 요청은 취소하고 늦게 온 응답은 버림
  useEffect(() => {
    if (!q) {
      setState('idle');
      setOptions([]);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setState('loading');
    const timer = window.setTimeout(() => {
      searchUsStocks(q, controller.signal)
        .then((data) => {
          if (cancelled) return;
          setOptions(toOptions(data.items));
          setState('done');
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          console.error('팻말 종목 찾기 실패:', err);
          setOptions([]);
          setState('error');
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  useEffect(() => {
    if (!autoFocus) return;
    try {
      if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
    } catch (err) {
      console.error('찾기 칸에 포커스하지 못했습니다:', err);
    }
  }, [autoFocus]);

  const pick = (o: Option) => {
    if (locked) return;
    onPick(o.sign);
    setText('');
  };

  return (
    <div className="space-y-2" data-temple-sign-picker>
      {/* 지금 팻말 + 내리기 */}
      <div className="flex items-center gap-2 min-h-11">
        {current ? (
          <>
            <span className="inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-sm border border-hairline bg-canvas" data-temple-sign-current={value ?? ''}>
              <span className="font-mono text-sm font-bold text-ink">{current.ticker}</span>
              <span className="text-[11px] text-muted">{current.market}</span>
            </span>
            <button
              type="button"
              onClick={onRemove}
              disabled={locked}
              data-temple-sign-remove
              className="ml-auto h-11 sm:h-9 px-3 inline-flex items-center gap-1 rounded-pill border border-hairline text-sm text-ink hover:border-ink cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              팻말 내리기
            </button>
          </>
        ) : (
          <span className="text-xs text-muted">아직 팻말이 없어요. 종목을 찾아 골라 보세요.</span>
        )}
      </div>

      {notice && (
        <p role="status" aria-live="polite" data-temple-sign-wait className="px-3 py-2 rounded-md border border-amber-500/60 bg-canvas text-xs text-ink num">
          {notice}
        </p>
      )}

      <label className="flex items-center gap-2 h-12 sm:h-10 px-3 rounded-input border border-hairline bg-canvas focus-within:border-ink">
        <Search className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          aria-label="팻말 종목 찾기"
          value={text}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && options[0]) {
              e.preventDefault();
              pick(options[0]);
            }
          }}
          placeholder="티커나 영문 이름 (예: AAPL, apple)"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-base sm:text-sm text-ink placeholder:text-muted outline-none"
        />
        {text && (
          <button
            type="button"
            onClick={() => setText('')}
            aria-label="찾기 지우기"
            className="w-9 h-9 sm:w-7 sm:h-7 -mr-1 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-hairline cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </label>

      {options.length > 0 && (
        <ul aria-label="팻말 종목 후보" className="max-h-60 overflow-y-auto rounded-input border border-hairline bg-canvas divide-y divide-hairline">
          {options.map((o) => (
            <li key={o.sign}>
              <button
                type="button"
                onClick={() => pick(o)}
                disabled={locked}
                aria-pressed={o.sign === value}
                data-temple-sign-option={o.sign}
                className={`w-full min-h-11 px-3 py-1.5 flex items-center gap-3 text-left cursor-pointer hover:bg-surface-soft disabled:opacity-40 disabled:cursor-not-allowed ${
                  o.sign === value ? 'bg-surface-soft' : ''
                }`}
              >
                <span className="w-16 shrink-0 font-mono text-sm font-semibold text-ink truncate">{o.ticker}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{o.name}</span>
                <span className="shrink-0 text-[11px] text-muted">{o.market}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {state === 'loading' && options.length === 0 && (
        <p role="status" className="px-1 text-xs text-muted">
          찾는 중…
        </p>
      )}
      {state === 'error' && (
        <p role="alert" className="px-1 text-xs text-red-600 dark:text-red-400">
          종목을 찾지 못했습니다. 잠시 후 다시 시도하세요.
        </p>
      )}
      {state === 'done' && options.length === 0 && (
        <p role="status" className="px-1 text-xs text-muted">
          데이터가 없습니다. 티커나 영문 이름으로 찾아 보세요.
        </p>
      )}
      {state === 'idle' && <p className="px-1 text-[11px] text-subtle">나스닥·NYSE·AMEX 종목. 다른 사람이 팻말을 누르면 그 종목 차트가 열려요.</p>}
    </div>
  );
};

interface SheetProps {
  /** 창 제목 (화면 읽기 도구 이름으로도 씀) */
  title: React.ReactNode;
  /** 화면 읽기 도구용 이름 (title 이 글이 아닐 때) */
  label: string;
  onClose: () => void;
  /** picker: 휴대폰은 위쪽 창(키보드가 가리지 않게), PC 는 가운데 작은 창. chart: 휴대폰은 화면 가득, PC 는 가운데 큰 창 */
  variant: 'picker' | 'chart';
  closeLabel: string;
  children: React.ReactNode;
  /** 브라우저 점검용 표시 (data-*) */
  data?: Record<`data-${string}`, string>;
}

/**
 * 사원 위에 뜨는 창 (팻말 고르기·지표 판 창). 사원 바깥 틀(전체화면이면 그 안)에 그려 전체화면에서도 장면 위에 보인다.
 * Esc·바깥 누르기·닫기 버튼으로 닫힘. 열린 동안 뒤 페이지 스크롤을 막고, 닫으면 전에 있던 포커스로 돌아감
 */
export const TempleSheet: React.FC<SheetProps> = ({ title, label, onClose, variant, closeLabel, children, data }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      html.style.overflow = prevOverflow;
      if (prevFocus?.isConnected) prevFocus.focus();
    };
  }, []);

  const chart = variant === 'chart';
  return (
    <div
      className={`fixed inset-0 z-[90] flex justify-center bg-black/50 ${chart ? 'items-stretch md:items-center md:p-6 md:pl-[max(1.5rem,env(safe-area-inset-left))] md:pr-[max(1.5rem,env(safe-area-inset-right))]' : 'items-start md:items-center p-3 md:p-6'}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        {...data}
        className={`w-full bg-canvas text-ink overflow-y-auto shadow-float ${
          chart
            ? 'h-full md:h-auto md:max-h-[92vh] md:max-w-5xl md:rounded-panel md:border md:border-hairline p-3 md:p-5 space-y-3'
            : 'max-w-md max-h-[85svh] rounded-panel border border-hairline p-4 space-y-3'
        }`}
        style={
          chart
            ? { paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }
            : undefined
        }
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">{title}</div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            title={`${closeLabel} (Esc)`}
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full border border-hairline text-ink hover:border-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export default TempleSignPicker;
