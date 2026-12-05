// 미국 관심 종목 차트 (TODO 025, 026): TradingView Advanced Real-Time Chart 위젯 + 차트 바로 위 한 줄 도구모음(브라우저에 기억)
// - 주기·모양: 붙어 있는 선택 스위치 (하나만 선택, 국내 차트의 일봉/주봉 스위치와 같은 모양)
// - 보조지표: '보조지표 N' 버튼 → 체크박스 목록, 닫거나 적용할 때 한 번만 차트에 반영 (지표마다 위젯을 다시 그리지 않게)
// 위젯은 TradingView 데이터(미국 주식 지연 시세)만 보여 주고, TradingView 표기는 약관대로 항상 둠
import React, { useEffect, useRef, useState } from 'react';
import { Activity, ChartArea, ChartCandlestick, ChartLine, ChevronDown, ExternalLink, RotateCcw, type LucideIcon } from 'lucide-react';
import type { ThemeMode } from '../../types';
import {
  CHART_PREFS_KEY,
  DEFAULT_PREFS,
  INTERVALS,
  STUDIES,
  STYLES,
  loadChartPrefs,
  samePrefs,
  studySummary,
  tvSymbolUrl,
  widgetConfig,
  type ChartPrefs,
  type StudyKey,
} from './tradingViewModel';

const WIDGET_SRC = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';

const readPrefs = (): ChartPrefs => {
  try {
    return loadChartPrefs(window.localStorage.getItem(CHART_PREFS_KEY));
  } catch (err) {
    console.error('차트 설정을 읽지 못했습니다:', err);
    return DEFAULT_PREFS;
  }
};

const STYLE_ICON: Record<string, LucideIcon> = { candles: ChartCandlestick, line: ChartLine, area: ChartArea };
const FOCUS = 'outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0075de]';

// 붙어 있는 선택 스위치: 하나만 고름 (모바일은 누르기 쉽게 44px). 다크에서는 강조색이 배경과 비슷해 색을 뒤집어 대비 확보
function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center bg-surface-soft p-0.5 rounded-pill border border-hairline shrink-0">
      {options.map((o) => {
        const on = o.key === value;
        const Icon = STYLE_ICON[o.key];
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.key)}
            className={`h-10 sm:h-7 px-3 sm:px-2.5 rounded-pill text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS} ${
              on ? 'bg-primary text-on-primary dark:bg-ink dark:text-canvas' : 'text-muted hover:text-ink'
            }`}
          >
            {Icon && <Icon aria-hidden className="w-3.5 h-3.5" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// 보조지표 목록: 고르는 동안은 초안만 바꾸고, '적용'·바깥 누르기·Esc 로 닫을 때 한 번 반영
const StudiesMenu: React.FC<{ value: StudyKey[]; onApply: (next: StudyKey[]) => void }> = ({ value, onApply }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<StudyKey[]>(value);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef<StudyKey[]>(value);
  const valueRef = useRef<StudyKey[]>(value);
  valueRef.current = value;

  const setBoth = (next: StudyKey[]) => {
    draftRef.current = next;
    setDraft(next);
  };
  const openMenu = () => {
    setBoth(value);
    setOpen(true);
  };
  const closeRef = useRef<() => void>(() => undefined);
  closeRef.current = () => {
    setOpen(false);
    const next = draftRef.current;
    const cur = valueRef.current;
    if (next.length !== cur.length || next.some((k) => !cur.includes(k))) onApply(next);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (e.target instanceof Node && rootRef.current && !rootRef.current.contains(e.target)) closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = (key: StudyKey) => setBoth(draft.includes(key) ? draft.filter((k) => k !== key) : [...draft, key]);

  return (
    <div ref={rootRef} className="sm:relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="tv-studies"
        onClick={() => (open ? closeRef.current() : openMenu())}
        className={`h-11 sm:h-8 pl-3 pr-2.5 rounded-pill border bg-surface text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${FOCUS} ${
          open ? 'border-ink text-ink' : 'border-hairline text-ink hover:border-ink/60'
        }`}
      >
        <Activity aria-hidden className="w-3.5 h-3.5 text-muted" />
        보조지표
        <span className="min-w-[1.25rem] h-5 px-1.5 rounded-pill bg-surface-soft text-[11px] num inline-flex items-center justify-center">{value.length}</span>
        <ChevronDown aria-hidden className={`w-3.5 h-3.5 text-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id="tv-studies"
          role="dialog"
          aria-label="보조지표 고르기"
          className="absolute z-30 left-0 right-0 sm:right-auto top-full mt-1.5 sm:w-80 rounded-input border border-hairline bg-surface shadow-flat p-1.5"
        >
          <ul className="space-y-0.5">
            {STUDIES.map((st, i) => (
              <li key={st.key}>
                <label className="flex items-center gap-3 px-2.5 min-h-11 sm:min-h-9 rounded-md cursor-pointer hover:bg-surface-soft">
                  <input
                    ref={i === 0 ? firstRef : undefined}
                    type="checkbox"
                    checked={draft.includes(st.key)}
                    onChange={() => toggle(st.key)}
                    className="w-4 h-4 shrink-0 cursor-pointer accent-[#0075de]"
                  />
                  <span className="text-sm text-ink">{st.label}</span>
                  <span className="ml-auto text-xs text-muted">{st.desc}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-2 mt-1 pt-2 px-1.5 pb-0.5 border-t border-hairline-soft">
            <span className="text-xs text-muted num">{draft.length}개 선택</span>
            <button
              type="button"
              onClick={() => closeRef.current()}
              className={`h-10 sm:h-8 px-4 rounded-pill bg-primary text-on-primary dark:bg-ink dark:text-canvas text-xs font-medium cursor-pointer ${FOCUS}`}
            >
              적용
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const TradingViewChart: React.FC<{ symbol: string; theme: ThemeMode }> = ({ symbol, theme }) => {
  const [prefs, setPrefs] = useState<ChartPrefs>(readPrefs);
  // 스크립트를 못 불러온 설정 (설정·종목이 바뀌면 다시 시도)
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const configJson = JSON.stringify(widgetConfig(prefs, symbol, theme === 'light' ? 'light' : 'dark'));
  const failed = failedFor === configJson;

  // 설정·종목·테마가 바뀌면 위젯을 새로 그림 (위젯은 설정을 바꿔 다시 넣어야 반영됨)
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.innerHTML = '';
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container__widget';
    widget.style.height = 'calc(100% - 28px)';
    widget.style.width = '100%';
    // TradingView 표기 (위젯 약관: 항상 보이게). 공식 코드처럼 컨테이너 안에 둠 (위젯 스크립트가 이 요소를 찾음)
    const copyright = document.createElement('div');
    copyright.className = 'tradingview-widget-copyright';
    copyright.style.cssText = 'font-size:11px;line-height:28px;';
    const link = document.createElement('a');
    link.href = tvSymbolUrl(symbol);
    link.target = '_blank';
    link.rel = 'noopener nofollow';
    link.textContent = `${symbol} 차트`;
    link.style.textDecoration = 'underline';
    const by = document.createElement('span');
    by.textContent = ' by TradingView';
    copyright.append(link, by);
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = WIDGET_SRC;
    script.async = true;
    script.innerHTML = configJson;
    script.onerror = () => {
      console.error('TradingView 위젯 스크립트를 불러오지 못했습니다:', WIDGET_SRC);
      setFailedFor(configJson);
    };
    box.append(widget, copyright);
    // 한 틱 미뤄 넣음: 개발 모드(StrictMode)의 마운트→해제→마운트에서 스크립트가 두 번 실행돼
    // 떼어진 컨테이너를 찾다 오류 나는 것을 막음 (해제 때 타이머 취소)
    const timer = window.setTimeout(() => box.appendChild(script), 0);
    return () => {
      window.clearTimeout(timer);
      script.onerror = null;
      box.innerHTML = '';
    };
  }, [configJson, symbol]);

  const update = (next: ChartPrefs) => {
    setPrefs(next);
    try {
      window.localStorage.setItem(CHART_PREFS_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('차트 설정을 저장하지 못했습니다:', err);
    }
  };
  const isDefault = samePrefs(prefs, DEFAULT_PREFS);

  return (
    <div className="space-y-2.5">
      {/* 차트 바로 위 한 줄 도구모음 (이 브라우저에 저장되고 모든 미국 종목에 적용) */}
      <div role="toolbar" aria-label="차트 보기 설정" className="relative flex flex-wrap items-center gap-2">
        <Segmented label="주기" options={INTERVALS} value={prefs.interval} onChange={(interval) => update({ ...prefs, interval })} />
        <Segmented label="모양" options={STYLES} value={prefs.style} onChange={(style) => update({ ...prefs, style })} />
        <StudiesMenu value={prefs.studies} onApply={(studies) => update({ ...prefs, studies })} />
        <span className="hidden md:block min-w-0 truncate text-xs text-muted">{studySummary(prefs.studies)}</span>
        {!isDefault && (
          <button
            type="button"
            onClick={() => update(DEFAULT_PREFS)}
            title="주기·모양·보조지표를 처음 상태로"
            className={`ml-auto h-11 sm:h-8 px-2.5 rounded-pill text-xs text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer ${FOCUS}`}
          >
            <RotateCcw aria-hidden className="w-3.5 h-3.5" />
            기본값
          </button>
        )}
      </div>

      {failed ? (
        <div role="alert" className="h-[200px] rounded-md border border-hairline flex flex-col items-center justify-center gap-2 text-sm text-muted text-center px-4">
          TradingView 차트를 불러오지 못했습니다. 광고 차단이나 네트워크를 확인하세요.
          <a href={tvSymbolUrl(symbol)} target="_blank" rel="noopener nofollow" className="inline-flex items-center gap-1 text-ink underline underline-offset-4">
            TradingView에서 열기 <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      ) : (
        // 위젯 스크립트가 컨테이너 크기를 100%로 바꾸므로 바깥 상자에 높이를 둠
        <div className="h-[480px] sm:h-[640px] w-full overflow-hidden rounded-md">
          <div ref={boxRef} className="tradingview-widget-container h-full w-full text-muted" />
        </div>
      )}
    </div>
  );
};
