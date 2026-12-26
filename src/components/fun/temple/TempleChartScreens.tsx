// 주식 기도원 제단 화면 2개 (TODO 069): 서비스 차트를 화면 밖에 실제로 그려 두고, 바뀔 때마다 사진처럼 찍어 3D 화면에 붙인다.
// 한 세계 (TODO 101 B): 방마다 하나씩 (variant). 두 화면 모두 시장 지수 화면과 같은 MacroCandleChart (일봉, 최근 6개월)
// - 국내관(kr): 왼쪽 = 코스피, 오른쪽 = 코스닥. 장중 탭이 보일 때 1분마다 최근 봉만 새로 받음.
//   창호 위 시세판 = 두 지수 값·등락 (미국관도 같음, TODO 114). 수급(장중 1분마다)은 양옆 알림판: 왼쪽 코스피, 오른쪽 코스닥
// - 미국관(us, TODO 096): 왼쪽 = 나스닥(^IXIC), 오른쪽 = S&P500(^GSPC). 같은 /market/index-candles,
//   미국 장중(한국 시각 22:00~07:05, 배치가 10분마다 수집)에 탭이 보이면 5분마다 최근 봉만 새로 받음. 
// 화면 밖 상자는 보이지 않고(투명·inert) 누를 수도 없다. 3D 장면은 onScreen 으로 받은 캔버스만 쓴다.
import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { getIndexCandles, getInvestorDailyNet } from '../../../api/client';
import type { InvestorDailyNetItem, MacroCandleItem, MarketIndexCandle, ThemeMode } from '../../../types';
import type { MarketCode } from '../../common/MarketToggle';
import { useCandleHistory } from '../../../hooks/useCandleHistory';
import { useLiveRefreshTick } from '../../../hooks/useLiveRefreshTick';
import { MacroCandleChart } from '../../charts/MacroCandleChart';
import { marketIndexLabel, sliceToLastSync } from '../../views/InvestorDailyNetChart';
import { marketIndexFormat, toIndexCandleRows } from '../../views/marketIndexModel';
import { isDomesticLiveHours, isLivePollingWindow, isUsLiveHours, LIVE_POLL_INTERVAL_MS } from '../../../utils/intradayPolling';
import {
  CHART_VIEW_H,
  CHART_VIEW_W,
  indexBoardCell,
  indexChangeText,
  loadSvgImage,
  nextIdle,
  paintScreen,
  serializeSvgSliced,
  shortDate,
  type CaptionQuote,
  type IndexBoardCell,
  type ScreenContent,
  type ScreenPalette,
} from './templeChartTexture';
import type { FlowBoard } from './templeDecor';
import type { NoticeBoardData } from './templeNoticeBoard';
import type { NoticeId, RoomId } from './templeWorld';

export type ScreenId = 'index' | 'flow';

interface Props {
  theme: ThemeMode;
  /** 어느 방 화면인가 (TODO 101 B) */
  variant: RoomId;
  /** 화면 그림이 새로 그려짐 (같은 캔버스를 다시 줄 수 있음) */
  onScreen: (which: ScreenId, canvas: HTMLCanvasElement) => void;
  /** 창호 위 시세판 내용 (TODO 091): 두 지수 값·등락. 바뀔 때만 불림 */
  onBoard?: (board: FlowBoard) => void;
  /** 국내관 수급 알림판 내용 (TODO 111, kr 만). 바뀔 때만 불림 */
  onNotice?: (id: NoticeId, data: NoticeBoardData) => void;
}

const SNAP_DEBOUNCE_MS = 400;
const noop = () => {};
const CHART_SIZE = { width: CHART_VIEW_W, height: CHART_VIEW_H };
/** 미국 지수 다시 받기 주기 (배치는 10분마다 수집) */
const US_INDEX_LIVE_MS = 5 * 60_000;
// 방마다 두 화면의 지수 (TODO 096, 101 B)
const PAIRS: Record<RoomId, { left: { code: string; label: string }; right: { code: string; label: string } }> = {
  kr: { left: { code: 'KOSPI', label: marketIndexLabel('KOSPI') }, right: { code: 'KOSDAQ', label: marketIndexLabel('KOSDAQ') } },
  us: { left: { code: '^IXIC', label: '나스닥' }, right: { code: '^GSPC', label: 'S&P500' } },
};

/** 지수 일봉 화면 내용: 제목 + 마지막 종가·등락 (불러오는 중·오류·빈 값이면 글) */
function candleContent(
  title: string,
  candles: MacroCandleItem[],
  loading: boolean,
  error: string | null,
  probeColor: (name: 'up' | 'down') => string | undefined,
): Omit<ScreenContent, 'chart'> & { ready: boolean } {
  if (candles.length === 0) {
    const message = loading ? '차트를 불러오는 중…' : error ? '차트를 불러오지 못했어요' : '데이터가 없습니다.';
    return { title, ready: false, message };
  }
  const last = candles[candles.length - 1];
  const prev = candles.length > 1 ? candles[candles.length - 2] : null;
  const chg = indexChangeText(last.close, prev ? prev.close : null);
  const quote: CaptionQuote = { value: chg.value, change: chg.change, color: probeColor(chg.up ? 'up' : 'down'), note: ['일봉', `${shortDate(last.date)} 기준`] };
  return { title, ready: true, quote };
}

/** 새로 받는 동안에도 앞 그림을 그대로 둠 (빈 화면으로 깜빡이지 않게) */
function useStickyCandles(rows: MarketIndexCandle[]): MacroCandleItem[] {
  const fresh = useMemo(() => toIndexCandleRows(rows), [rows]);
  const [candles, setCandles] = useState<MacroCandleItem[]>([]);
  useEffect(() => {
    if (fresh.length > 0) setCandles(fresh);
  }, [fresh]);
  return candles;
}

type Flow =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: InvestorDailyNetItem[]; dt: string; lastSync?: string };

const toNotice = (f: Flow): NoticeBoardData => (f.status === 'ready' ? { status: 'ready', market: { dt: f.dt, lastSync: f.lastSync, items: f.items } } : f);

/** 주체별 순매수 (1일): 오늘(장 밖이면 서버가 마지막 거래일로), 장중 1분마다 다시 받음. market 이 null 이면 안 받음 */
function useDailyNet(market: MarketCode | null): Flow {
  const [flow, setFlow] = useState<Flow>({ status: 'loading' });
  useEffect(() => {
    if (!market) return;
    let cancelled = false;
    setFlow({ status: 'loading' });
    getInvestorDailyNet(market)
      .then((res) => {
        if (cancelled) return;
        setFlow({ status: 'ready', items: sliceToLastSync(res), dt: res.dt, lastSync: res.last_sync_at });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('제단 수급 차트를 불러오지 못했습니다:', err);
        setFlow({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [market]);

  // 장중 자동 갱신: 수급 화면과 같은 규칙 (평일 08:00~20:10, 오늘 데이터일 때 1분마다, 탭이 보일 때)
  const liveDt = flow.status === 'ready' ? flow.dt : undefined;
  useEffect(() => {
    if (!market || !isLivePollingWindow(dayjs(), liveDt)) return;
    let cancelled = false;
    const tick = () => {
      if (document.hidden || !isLivePollingWindow(dayjs(), liveDt)) return;
      getInvestorDailyNet(market, liveDt)
        .then((res) => {
          if (cancelled) return;
          setFlow({ status: 'ready', items: sliceToLastSync(res), dt: res.dt, lastSync: res.last_sync_at });
        })
        .catch((err: unknown) => {
          // 갱신 실패는 이전 그림을 그대로 둠 (다음 주기에 다시)
          if (!cancelled) console.error('제단 수급 차트 갱신 실패:', err);
        });
    };
    const timer = window.setInterval(tick, LIVE_POLL_INTERVAL_MS);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [market, liveDt]);
  return flow;
}

const TempleChartScreens: React.FC<Props> = ({ theme: appTheme, variant, onScreen, onBoard, onNotice }) => {
  // 테마 전환 (TODO 074): 화면 밖 차트는 앱의 급한 다시 그리기가 끝난 뒤 낮은 우선순위로 다시 그림 (한 프레임에 몰리지 않게)
  const theme = useDeferredValue(appTheme);
  const us = variant === 'us';
  const { left: LEFT, right: RIGHT } = PAIRS[variant];
  // ── 지수 (시장 지수 화면과 같은 데이터·캐시) ──
  const [range] = useState(() => ({ start: dayjs().subtract(6, 'month').format('YYYYMMDD'), end: dayjs().format('YYYYMMDD') }));
  // 사원에 들어와 탭이 보이는 동안 장중 1분마다 최근 봉만 다시 받음, 탭을 내리면 멈춤 (TODO 078). 미국은 미국 장중 5분마다 (TODO 096)
  const indexLiveRefresh = useLiveRefreshTick(us ? US_INDEX_LIVE_MS : LIVE_POLL_INTERVAL_MS, true, us ? isUsLiveHours : isDomesticLiveHours);
  const leftCode = LEFT.code;
  const fetcher = useCallback((start: string, end: string) => getIndexCandles(start, end, leftCode, 'D'), [leftCode]);
  const { rows, isInitialLoading, isFetching, error } = useCandleHistory<MarketIndexCandle>({
    cacheKey: `index:${leftCode}:D`,
    fetcher,
    periodType: 'D',
    windowStart: range.start,
    liveRefreshKey: indexLiveRefresh,
  });
  const candles = useStickyCandles(rows);
  const formatValue = useMemo(() => marketIndexFormat(leftCode, leftCode), [leftCode]);

  // ── 오른쪽: 코스닥 / S&P500 일봉 ──
  const rightCode = RIGHT.code;
  const rightFetcher = useCallback((start: string, end: string) => getIndexCandles(start, end, rightCode, 'D'), [rightCode]);
  const right = useCandleHistory<MarketIndexCandle>({
    cacheKey: `index:${rightCode}:D`,
    fetcher: rightFetcher,
    periodType: 'D',
    windowStart: range.start,
    liveRefreshKey: indexLiveRefresh,
  });
  const rightCandles = useStickyCandles(right.rows);
  const rightFormat = useMemo(() => marketIndexFormat(rightCode, rightCode), [rightCode]);

  // ── 주체별 순매수 (1일): 국내관 양옆 알림판 (TODO 111, 114) ──
  const flow = useDailyNet(us ? null : 'KOSPI');
  const kosdaqFlow = useDailyNet(us ? null : 'KOSDAQ');

  // ── 찍기 ──
  const rootRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const [canvases] = useState(() => ({ index: document.createElement('canvas'), flow: document.createElement('canvas') }));
  const jobs = useRef({ index: 0, flow: 0 });
  const timers = useRef<{ index?: number; flow?: number }>({});
  const onScreenRef = useRef(onScreen);
  const label = LEFT.label;

  // 지금 화면에 쓸 내용 (찍을 때 최신 값을 보도록 ref 로)
  const contentRef = useRef<Record<ScreenId, () => Omit<ScreenContent, 'chart'> & { ready: boolean }>>({
    index: () => ({ title: '', ready: false }),
    flow: () => ({ title: '', ready: false }),
  });

  const palette = useCallback((): ScreenPalette | null => {
    const root = rootRef.current;
    if (!root) return null;
    const css = (sel: string, prop: 'color' | 'backgroundColor' | 'fontFamily') => {
      const el = root.querySelector<HTMLElement>(`[data-probe="${sel}"]`);
      return el ? getComputedStyle(el)[prop] : '';
    };
    const rs = getComputedStyle(root);
    return { bg: rs.backgroundColor, caption: css('caption', 'backgroundColor'), ink: rs.color, muted: css('muted', 'color'), font: rs.fontFamily };
  }, []);

  const probeColor = useCallback((name: 'up' | 'down') => {
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-probe="${name}"]`);
    return el ? getComputedStyle(el).color : undefined;
  }, []);

  // 찍기 (TODO 074): 화면 2개를 한꺼번에 찍지 않고 한 줄로 세워 차례로, 한 번의 찍기도 쉬는 틈마다 조금씩
  // (스타일 붙이기 8ms 씩 → 그림으로 읽기 → 캔버스에 그리기·올리기). 그 사이 차트가 또 바뀌면 그만두고 새로 찍는다.
  const dirty = useRef({ index: 0, flow: 0 });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const queued = useRef({ index: false, flow: false });

  const snapshot = useCallback(
    async (which: ScreenId) => {
      const job = ++jobs.current[which];
      const seen = dirty.current[which];
      const stale = () => job !== jobs.current[which] || seen !== dirty.current[which];
      const pal = palette();
      if (!pal) return;
      const { ready, ...content } = contentRef.current[which]();
      let chart: HTMLImageElement | null = null;
      let message = content.message;
      if (ready) {
        const box = which === 'index' ? indexRef.current : flowRef.current;
        // 두 화면 모두 봉차트(MacroCandleChart): viewBox 로 찾음
        const svg = box?.querySelector<SVGSVGElement>(`svg[viewBox^="0 0 ${CHART_VIEW_W} "]`);
        try {
          if (!svg) throw new Error('차트 SVG 없음');
          const markup = await serializeSvgSliced(svg, stale);
          if (markup === null) return; // 그 사이 차트가 바뀜: 새 찍기가 이어서 함
          chart = await loadSvgImage(markup);
        } catch (err) {
          console.error('제단 화면 차트를 그림으로 바꾸지 못했습니다:', err);
          message = '차트를 불러오지 못했어요';
        }
        await nextIdle();
      }
      if (stale()) return; // 그 사이 더 새 찍기가 있음
      paintScreen(canvases[which], pal, { ...content, chart, message });
      onScreenRef.current(which, canvases[which]);
    },
    [palette, canvases]
  );

  const enqueue = useCallback(
    (which: ScreenId) => {
      if (queued.current[which]) return; // 이미 줄에 있음 (찍을 때 최신 내용을 읽음)
      queued.current[which] = true;
      queue.current = queue.current
        .then(async () => {
          await nextIdle();
          queued.current[which] = false;
          await snapshot(which);
        })
        .catch((err: unknown) => {
          queued.current[which] = false;
          console.error('제단 화면을 찍지 못했습니다:', err);
        });
    },
    [snapshot]
  );

  const schedule = useCallback(
    (which: ScreenId) => {
      dirty.current[which] += 1;
      window.clearTimeout(timers.current[which]);
      timers.current[which] = window.setTimeout(() => enqueue(which), SNAP_DEBOUNCE_MS);
    },
    [enqueue]
  );

  // 렌더마다 최신 내용·콜백을 ref 에 (찍기는 ref 로 읽음)
  useEffect(() => {
    onScreenRef.current = onScreen;
    contentRef.current.index = () => candleContent(label, candles, isInitialLoading, error, probeColor);
    contentRef.current.flow = () => candleContent(RIGHT.label, rightCandles, right.isInitialLoading, right.error, probeColor);
  });

  // 창호 위 시세판 (TODO 091 → 114): 그 방의 두 지수를 나란히. 한쪽만 못 받으면 그 칸만 안내 글
  const rightLoading = right.isInitialLoading;
  const rightError = right.error;
  const board = useMemo<FlowBoard>(() => {
    const cell = (name: string, c: MacroCandleItem[], loading: boolean, err: string | null): IndexBoardCell => {
      if (c.length === 0) return { label: name, sign: 'zero', message: loading ? '불러오는 중…' : err ? '불러오지 못했어요' : '데이터가 없습니다.' };
      return indexBoardCell(name, c[c.length - 1].close, c.length > 1 ? c[c.length - 2].close : null);
    };
    return { indices: [cell(LEFT.label, candles, isInitialLoading, error), cell(RIGHT.label, rightCandles, rightLoading, rightError)] };
  }, [candles, isInitialLoading, error, rightCandles, rightLoading, rightError, LEFT.label, RIGHT.label]);
  useEffect(() => {
    onBoard?.(board);
  }, [board, onBoard]);

  // 국내관 수급 알림판 둘 (TODO 114): 판마다 따로 (한쪽이 늦거나 실패해도 다른 쪽은 그대로)
  const kospiNotice = useMemo(() => toNotice(flow), [flow]);
  const kosdaqNotice = useMemo(() => toNotice(kosdaqFlow), [kosdaqFlow]);
  useEffect(() => {
    if (!us) onNotice?.('kospi', kospiNotice);
  }, [us, kospiNotice, onNotice]);
  useEffect(() => {
    if (!us) onNotice?.('kosdaq', kosdaqNotice);
  }, [us, kosdaqNotice, onNotice]);

  // 바뀌면 다시 찍기: 데이터·테마 변화 + 차트 DOM 변화(그리기가 끝난 뒤)
  useEffect(() => schedule('index'), [schedule, candles, isInitialLoading, error, theme, label]);
  useEffect(() => schedule('flow'), [schedule, rightCandles, right.isInitialLoading, right.error, theme, label]);
  useEffect(() => {
    const observers: MutationObserver[] = [];
    for (const [which, el] of [
      ['index', indexRef.current],
      ['flow', flowRef.current],
    ] as const) {
      if (!el) continue;
      const mo = new MutationObserver(() => schedule(which));
      mo.observe(el, { subtree: true, childList: true, attributes: true, characterData: true });
      observers.push(mo);
    }
    const t = timers.current;
    const j = jobs.current;
    return () => {
      observers.forEach((mo) => mo.disconnect());
      window.clearTimeout(t.index);
      window.clearTimeout(t.flow);
      j.index += 1; // 하던 찍기는 버림
      j.flow += 1;
    };
  }, [schedule]);

  // 차트 요소를 기억해 둠: 테마가 바뀐 급한 다시 그리기에서는 그대로 (늦춘 theme 이 바뀔 때만 다시 그림)
  const indexChart = useMemo(
    () =>
      candles.length > 0 ? (
        <MacroCandleChart
          data={candles}
          symbol={leftCode}
          visibleFrom={range.start}
          visibleTo={range.end}
          resetKey={`${leftCode}:D`}
          onReachStart={noop}
          isFetching={isFetching}
          theme={theme}
          formatValue={formatValue}
          fixedSize={CHART_SIZE}
        />
      ) : null,
    [candles, leftCode, range, isFetching, theme, formatValue]
  );
  const rightFetching = right.isFetching;
  const flowChart = useMemo(
    () =>
      rightCandles.length > 0 ? (
        <MacroCandleChart
          data={rightCandles}
          symbol={rightCode}
          visibleFrom={range.start}
          visibleTo={range.end}
          resetKey={`${rightCode}:D`}
          onReachStart={noop}
          isFetching={rightFetching}
          theme={theme}
          formatValue={rightFormat}
          fixedSize={CHART_SIZE}
        />
      ) : null,
    [rightCandles, rightCode, range, rightFetching, rightFormat, theme]
  );

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      inert
      className="bg-surface text-ink font-sans"
      style={{ position: 'fixed', left: -20000, top: 0, width: CHART_VIEW_W, opacity: 0, pointerEvents: 'none', zIndex: -1 }}
    >
      {/* 색·글꼴 견본 (제목 줄을 캔버스에 그릴 때 테마 색을 읽음) */}
      <span data-probe="caption" className="bg-surface-soft" />
      <span data-probe="muted" className="text-muted" />
      <span data-probe="up" className="text-red-600 dark:text-red-400" />
      <span data-probe="down" className="text-blue-600 dark:text-blue-400" />
      <div ref={indexRef} style={{ width: CHART_VIEW_W }}>
        {indexChart}
      </div>
      <div ref={flowRef} style={{ width: CHART_VIEW_W }}>
        {flowChart}
      </div>
    </div>
  );
};

// 사원 HUD(인원·게이지)가 자주 바뀌어도 화면 밖 차트는 다시 그리지 않게
export default memo(TempleChartScreens);
