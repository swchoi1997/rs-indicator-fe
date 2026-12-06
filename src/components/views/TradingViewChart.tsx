// 미국 관심 종목 차트 (TODO 025, 026): TradingView Advanced Real-Time Chart 위젯 + 차트 바로 위 한 줄 도구모음(브라우저에 기억)
// - 주기·모양: 붙어 있는 선택 스위치 (하나만 선택, 국내 차트의 일봉/주봉 스위치와 같은 모양)
// - 보조지표: '보조지표 N' 버튼 → 체크박스 목록, 체크하면 바로 차트에 반영 (TODO 049, 연달아 누르면 마지막에 한 번만 다시 그림)
// 위젯은 TradingView 데이터(미국 주식 지연 시세)만 보여 주고, TradingView 표기는 약관대로 항상 둠
import React, { useEffect, useRef, useState } from 'react';
import { Activity, ChartArea, ChartCandlestick, ChartLine, ChevronDown, ExternalLink, RotateCcw, type LucideIcon } from 'lucide-react';
import type { ThemeMode } from '../../types';
import { useIsMobile } from '../../hooks/useIsMobile';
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
function Segmented<T extends string>({ label, options, value, onChange, className = '' }: {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex items-center bg-surface-soft p-0.5 rounded-pill border border-hairline shrink-0 ${className}`}>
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

// 보조지표 목록: 체크하면 잠깐 뒤 바로 반영 (TODO 049). 연달아 누르면 마지막 상태로 한 번만 위젯을 다시 그림.
// '닫기'·바깥 누르기·Esc 로 닫을 때 아직 반영 안 된 변경이 있으면 바로 반영
const STUDY_APPLY_DELAY_MS = 400;

const StudiesMenu: React.FC<{
  value: StudyKey[];
  onApply: (next: StudyKey[]) => void;
  // 열림 상태를 부모에 알림 (열린 동안 차트 위에 탭 받는 막을 깔기 위해, TODO 048)
  onOpenChange?: (open: boolean) => void;
  className?: string;
}> = ({ value, onApply, onOpenChange, className = '' }) => {
  const [open, setOpenState] = useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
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
  // 체크 후 반영까지 기다리는 시간 (연달아 누를 때 위젯을 매번 다시 그리지 않게)
  const applyTimerRef = useRef<number | undefined>(undefined);
  const applyRef = useRef<() => void>(() => undefined);
  applyRef.current = () => {
    window.clearTimeout(applyTimerRef.current);
    const next = draftRef.current;
    const cur = valueRef.current;
    if (next.length !== cur.length || next.some((k) => !cur.includes(k))) onApply(next);
  };
  useEffect(() => () => window.clearTimeout(applyTimerRef.current), []);
  const closeRef = useRef<() => void>(() => undefined);
  closeRef.current = () => {
    setOpen(false);
    applyRef.current();
    triggerRef.current?.focus();
  };

  // 바깥 누르기·Esc·차트(iframe) 누르기로 닫고 적용 (TODO 041)
  // - pointerdown: 아이폰 Safari는 누를 수 없는 빈 곳을 탭하면 mousedown 을 보내지 않음
  // - blur: TradingView iframe 안을 누르면 우리 문서로 이벤트가 오지 않고 창 포커스만 iframe 으로 넘어감
  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !rootRef.current || rootRef.current.contains(e.target)) return;
      // 닫으며 적용하면 '기본값' 버튼 등이 손가락 아래에 새로 생길 수 있음 (TODO 048).
      // 터치 뒤 브라우저가 이어 보내는 클릭이 그 새 요소에 떨어지면 무시 (누르기 시작할 때 있던 요소는 그대로 동작)
      const under = document.elementsFromPoint(e.clientX, e.clientY);
      const swallowGhostClick = (ce: MouseEvent) => {
        if (ce.target instanceof Element && !under.includes(ce.target)) {
          ce.preventDefault();
          ce.stopPropagation();
        }
        stopWatching();
      };
      const stopWatching = () => {
        window.clearTimeout(timer);
        document.removeEventListener('click', swallowGhostClick, true);
      };
      const timer = window.setTimeout(stopWatching, 1000);
      document.addEventListener('click', swallowGhostClick, true);
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    const onBlur = () => {
      // blur 직후에야 activeElement 가 iframe 으로 바뀜
      window.setTimeout(() => {
        if (document.activeElement instanceof HTMLIFrameElement) closeRef.current();
      }, 0);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [open]);

  const toggle = (key: StudyKey) => {
    setBoth(draft.includes(key) ? draft.filter((k) => k !== key) : [...draft, key]);
    window.clearTimeout(applyTimerRef.current);
    applyTimerRef.current = window.setTimeout(() => applyRef.current(), STUDY_APPLY_DELAY_MS);
  };

  return (
    <div ref={rootRef} className={`sm:relative ${className}`}>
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
              닫기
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
  const isMobile = useIsMobile();
  const [studiesOpen, setStudiesOpen] = useState(false);
  const configJson = JSON.stringify(widgetConfig(prefs, symbol, theme === 'light' ? 'light' : 'dark', isMobile));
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
        {/* 모바일: 기본값 아이콘을 첫 줄(주기 옆)에 두려고 모양·보조지표를 뒤로 보냄 */}
        <Segmented label="모양" options={STYLES} value={prefs.style} onChange={(style) => update({ ...prefs, style })} className="max-md:order-2" />
        <StudiesMenu
          value={prefs.studies}
          onApply={(studies) => update({ ...prefs, studies })}
          onOpenChange={setStudiesOpen}
          className="max-md:order-2"
        />
        <span className="hidden md:block min-w-0 truncate text-xs text-muted">{studySummary(prefs.studies)}</span>
        {!isDefault && (
          // 모바일은 아이콘만 (주기 스위치 옆 첫 줄), 데스크톱은 글자와 함께 오른쪽 끝
          <button
            type="button"
            onClick={() => update(DEFAULT_PREFS)}
            title="주기·모양·보조지표를 처음 상태로"
            aria-label="기본값으로 되돌리기"
            className={`max-md:order-1 md:ml-auto h-11 w-11 md:w-auto md:h-8 md:px-2.5 justify-center rounded-pill text-xs text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer ${FOCUS}`}
          >
            <RotateCcw aria-hidden className="w-3.5 h-3.5" />
            <span className="hidden md:inline">기본값</span>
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
        // 모바일은 화면 높이에 맞춰 하단 독 위에 한 화면에 들어가게 (TODO 041)
        <div className="relative h-[min(64svh,520px)] md:h-[640px] w-full overflow-hidden rounded-md">
          <div ref={boxRef} className="tradingview-widget-container h-full w-full text-muted" />
          {/* 보조지표 메뉴가 열린 동안 차트 위 투명한 막: 차트(iframe)를 탭하면 우리 문서가 받아 메뉴를 닫고 적용 (TODO 048) */}
          {studiesOpen && <div aria-hidden className="absolute inset-0 z-10" />}
        </div>
      )}
    </div>
  );
};
