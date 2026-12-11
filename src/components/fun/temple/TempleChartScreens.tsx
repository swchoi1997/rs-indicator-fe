// 주식 기도원 제단 화면 2개 (TODO 069): 서비스 차트를 화면 밖에 실제로 그려 두고, 바뀔 때마다 사진처럼 찍어 3D 화면에 붙인다.
// - 왼쪽(index): 시장 지수 화면과 같은 MacroCandleChart (일봉, 최근 6개월), 장중 탭이 보일 때 1분마다 최근 봉만 새로 받음
// - 오른쪽(flow): 주체별 순매수 (1일) 화면과 같은 차트, 장중에는 그 화면과 같은 주기(1분)로 새로 받음
// 화면 밖 상자는 보이지 않고(투명·inert) 누를 수도 없다. 3D 장면은 onScreen 으로 받은 캔버스만 쓴다.
import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { getIndexCandles, getInvestorDailyNet } from '../../../api/client';
import type { InvestorDailyNetItem, MacroCandleItem, MarketIndexCandle, ThemeMode } from '../../../types';
import { useCandleHistory } from '../../../hooks/useCandleHistory';
import { useLiveRefreshTick } from '../../../hooks/useLiveRefreshTick';
import { MacroCandleChart } from '../../charts/MacroCandleChart';
import {
  InvestorDailyNetChart,
  INDEX_KEY,
  marketIndexLabel,
  sliceToLastSync,
  subjectColor,
  toHHmm,
  type SeriesKey,
} from '../../views/InvestorDailyNetChart';
import { marketIndexFormat, toIndexCandleRows } from '../../views/marketIndexModel';
import { INVESTOR_FLOW_SUBJECTS } from '../../../constants/investor';
import { isLivePollingWindow, LIVE_POLL_INTERVAL_MS } from '../../../utils/intradayPolling';
import {
  CHART_VIEW_H,
  CHART_VIEW_W,
  flowNumbers,
  flowTitle,
  indexChangeText,
  loadSvgImage,
  nextIdle,
  paintScreen,
  serializeSvgSliced,
  shortDate,
  type CaptionNumber,
  type CaptionQuote,
  type ScreenContent,
  type ScreenPalette,
} from './templeChartTexture';
import type { TempleRoom } from './templeModel';
import type { FlowBoard } from './templeDecor';

export type ScreenId = 'index' | 'flow';

interface Props {
  theme: ThemeMode;
  room: TempleRoom;
  /** 화면 그림이 새로 그려짐 (같은 캔버스를 다시 줄 수 있음) */
  onScreen: (which: ScreenId, canvas: HTMLCanvasElement) => void;
  /** 창호 위 시세판 내용 (TODO 091): 지수 값·등락 + 외국인·개인·기관 최신 순매수. 바뀔 때만 불림 */
  onBoard?: (board: FlowBoard) => void;
}

const SNAP_DEBOUNCE_MS = 400;
const ALL_SERIES: ReadonlySet<SeriesKey> = new Set<SeriesKey>([...INVESTOR_FLOW_SUBJECTS.map((s) => s.key), INDEX_KEY]);
const FIXED_SIZE = { width: CHART_VIEW_W, height: CHART_VIEW_H };
const noop = () => {};
// 시세판 순서 (TODO 091): 외국인 → 개인 → 기관
const BOARD_ORDER = ['foreigner', 'individual', 'institution'] as const;

type Flow =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: InvestorDailyNetItem[]; dt: string; lastSync?: string };

const TempleChartScreens: React.FC<Props> = ({ theme: appTheme, room, onScreen, onBoard }) => {
  // 테마 전환 (TODO 074): 화면 밖 차트는 앱의 급한 다시 그리기가 끝난 뒤 낮은 우선순위로 다시 그림 (한 프레임에 몰리지 않게)
  const theme = useDeferredValue(appTheme);
  // ── 지수 (시장 지수 화면과 같은 데이터·캐시) ──
  const [range] = useState(() => ({ start: dayjs().subtract(6, 'month').format('YYYYMMDD'), end: dayjs().format('YYYYMMDD') }));
  // 사원에 들어와 탭이 보이는 동안 장중 1분마다 최근 봉만 다시 받음, 탭을 내리면 멈춤 (TODO 078)
  const indexLiveRefresh = useLiveRefreshTick(LIVE_POLL_INTERVAL_MS);
  const fetcher = useCallback((start: string, end: string) => getIndexCandles(start, end, room, 'D'), [room]);
  const { rows, isInitialLoading, isFetching, error } = useCandleHistory<MarketIndexCandle>({
    cacheKey: `index:${room}:D`,
    fetcher,
    periodType: 'D',
    windowStart: range.start,
    liveRefreshKey: indexLiveRefresh,
  });
  const fresh = useMemo(() => toIndexCandleRows(rows), [rows]);
  // 새로 받는 동안에도 앞 그림을 그대로 둠 (빈 화면으로 깜빡이지 않게)
  const [candles, setCandles] = useState<MacroCandleItem[]>([]);
  useEffect(() => {
    if (fresh.length > 0) setCandles(fresh);
  }, [fresh]);
  const formatValue = useMemo(() => marketIndexFormat(room, room), [room]);

  // ── 주체별 순매수 (1일): 오늘(장 밖이면 서버가 마지막 거래일로) ──
  const [flow, setFlow] = useState<Flow>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    setFlow({ status: 'loading' });
    getInvestorDailyNet(room)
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
  }, [room]);

  // 장중 자동 갱신: 수급 화면과 같은 규칙 (평일 08:00~20:10, 오늘 데이터일 때 1분마다, 탭이 보일 때)
  const liveDt = flow.status === 'ready' ? flow.dt : undefined;
  useEffect(() => {
    if (!isLivePollingWindow(dayjs(), liveDt)) return;
    let cancelled = false;
    const tick = () => {
      if (document.hidden || !isLivePollingWindow(dayjs(), liveDt)) return;
      getInvestorDailyNet(room, liveDt)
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
  }, [room, liveDt]);

  // ── 찍기 ──
  const rootRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const [canvases] = useState(() => ({ index: document.createElement('canvas'), flow: document.createElement('canvas') }));
  const jobs = useRef({ index: 0, flow: 0 });
  const timers = useRef<{ index?: number; flow?: number }>({});
  const onScreenRef = useRef(onScreen);
  const label = marketIndexLabel(room);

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
        const svg = box?.querySelector<SVGSVGElement>(which === 'index' ? `svg[viewBox^="0 0 ${CHART_VIEW_W} "]` : 'svg.recharts-surface');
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
    contentRef.current.index = () => {
      const title = `${label} 일봉`;
      if (candles.length === 0) {
        const message = isInitialLoading ? '차트를 불러오는 중…' : error ? '차트를 불러오지 못했어요' : '데이터가 없습니다.';
        return { title, ready: false, message };
      }
      const last = candles[candles.length - 1];
      const prev = candles.length > 1 ? candles[candles.length - 2] : null;
      const chg = indexChangeText(last.close, prev ? prev.close : null);
      const quote: CaptionQuote = {
        value: chg.value,
        change: chg.change,
        color: probeColor(chg.up ? 'up' : 'down'),
        note: `${shortDate(last.date)} 기준`,
      };
      return { title, ready: true, quote };
    };
    contentRef.current.flow = () => {
      const today = dayjs().format('YYYYMMDD');
      if (flow.status === 'loading') return { title: flowTitle(label, undefined, today), ready: false, message: '차트를 불러오는 중…' };
      if (flow.status === 'error') return { title: flowTitle(label, undefined, today), ready: false, message: '차트를 불러오지 못했어요' };
      const title = flowTitle(label, flow.dt, today);
      if (flow.items.length === 0) return { title, ready: false, message: '데이터가 없습니다.' };
      // 차트 마지막 점의 순매수를 크게 (TODO 090): 점 색 = 차트 선 색, 숫자 색 = 부호(양 빨강 / 음 파랑)
      const numbers: CaptionNumber[] = flowNumbers(flow.items).map((n) => {
        const subject = INVESTOR_FLOW_SUBJECTS.find((s) => s.key === n.key);
        return {
          label: n.label,
          value: n.text,
          dot: subject ? subjectColor(subject, theme) : undefined,
          color: n.sign === 'zero' ? undefined : probeColor(n.sign),
        };
      });
      const t = toHHmm(flow.lastSync);
      return { title, ready: true, numbers, numbersNote: t ? `${t} 수집` : undefined };
    };
  });

  // 창호 위 시세판 (TODO 091): 지수 마지막 종가·등락 + 수급 마지막 점. 벽 화면과 같은 데이터
  const board = useMemo<FlowBoard>(() => {
    let index: FlowBoard['index'];
    if (candles.length > 0) {
      const last = candles[candles.length - 1];
      const prev = candles.length > 1 ? candles[candles.length - 2] : null;
      const chg = indexChangeText(last.close, prev ? prev.close : null);
      index = { label, value: chg.value, change: chg.change, up: chg.up };
    }
    const numbers =
      flow.status === 'ready'
        ? BOARD_ORDER.flatMap((k) => flowNumbers(flow.items).filter((n) => n.key === k)).map((n) => ({ label: n.label, text: n.text, sign: n.sign }))
        : [];
    return { index, numbers };
  }, [candles, flow, label]);
  useEffect(() => {
    onBoard?.(board);
  }, [board, onBoard]);

  // 바뀌면 다시 찍기: 데이터·테마 변화 + 차트 DOM 변화(그리기가 끝난 뒤)
  useEffect(() => schedule('index'), [schedule, candles, isInitialLoading, error, theme, label]);
  useEffect(() => schedule('flow'), [schedule, flow, theme, label]);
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
          symbol={room}
          visibleFrom={range.start}
          visibleTo={range.end}
          resetKey={`${room}:D`}
          onReachStart={noop}
          isFetching={isFetching}
          theme={theme}
          formatValue={formatValue}
        />
      ) : null,
    [candles, room, range, isFetching, theme, formatValue]
  );
  const flowChart = useMemo(
    () =>
      flow.status === 'ready' && flow.items.length > 0 ? (
        <InvestorDailyNetChart data={flow.items} theme={theme} market={room} visibleKeys={ALL_SERIES} isMobile={false} fixedSize={FIXED_SIZE} />
      ) : null,
    [flow, theme, room]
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
      <div ref={flowRef} style={{ width: CHART_VIEW_W, height: CHART_VIEW_H }}>
        {flowChart}
      </div>
    </div>
  );
};

// 사원 HUD(인원·게이지)가 자주 바뀌어도 화면 밖 차트는 다시 그리지 않게
export default memo(TempleChartScreens);
