import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import dayjs from 'dayjs';
import {
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Minus,
  FlipVertical2,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { MacroCandleItem, ThemeMode } from '../../../types';
import {
  calcSMA,
  calcBollingerBands,
  calcIchimoku,
} from '../../../utils/indicators';
import { formatDateShort, formatVal } from '../../../utils/formatters';
import { ChartLegend, type LegendIndicator } from './ChartLegend';

// 드롭다운·범례의 이동평균선 색 (차트 MA 5/20/60/120/200 선 색과 동일)
const MA_DOT_COLORS = ['#F59E0B', '#06B6D4', '#10B981', '#8B5CF6', '#F43F5E'];
const MA_PERIODS = [5, 20, 60, 120, 200];
const BOLLINGER_COLOR = '#60A5FA';
// 일목 구름 경계선 (선행스팬1·2) — 범례 글씨 색과 동일
const ICHIMOKU_SPAN_A_COLOR = '#F87171';
const ICHIMOKU_SPAN_B_COLOR = '#818CF8';

interface MacroCandleChartProps {
  data: MacroCandleItem[];
  symbol: string;
  // 처음 화면에 보일 구간 (상단 날짜 범위). 그 이전 데이터도 드래그로 볼 수 있음
  visibleFrom: string;
  visibleTo?: string;
  // 바뀌면 보던 위치를 처음 화면으로 초기화 (예: 심볼·봉 주기)
  resetKey?: string;
  // 왼쪽 끝 근처까지 이동했을 때 과거 데이터 추가 요청
  onReachStart?: () => void;
  isFetching?: boolean;
  theme?: ThemeMode;
  // 보조지표 줄 맨 왼쪽에 놓을 컨트롤 (예: 일/주/월봉 스위처)
  toolbarStart?: React.ReactNode;
  // 값 표시 형식 (가격축·현재가·최고/최저·십자선·범례). 없으면 심볼별 기본 규칙(formatVal)
  // 예: 관리자가 추가한 거시 지표는 자기 단위로 표시 (formatVal은 짧은 심볼을 미국 주식으로 보고 $를 붙임)
  formatValue?: (v: number) => string;
}

export const MacroCandleChart: React.FC<MacroCandleChartProps> = ({
  data: rawData,
  symbol,
  visibleFrom,
  visibleTo,
  resetKey,
  onReachStart,
  isFetching = false,
  theme = 'dark',
  toolbarStart,
  formatValue,
}) => {
  const fmtVal = (v: number | null | undefined): string =>
    formatValue && v != null && Number.isFinite(v) ? formatValue(v) : formatVal(v, symbol);
  // 1. All Hook declarations at top-level
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [showMA, setShowMA] = useState<boolean>(true);
  const [showBollinger, setShowBollinger] = useState<boolean>(false);
  const [showIchimoku, setShowIchimoku] = useState<boolean>(true);
  // 범례 눈 아이콘: 켜진 지표를 차트에서만 잠시 숨김
  const [maVisible, setMaVisible] = useState(true);
  const [bbVisible, setBbVisible] = useState(true);
  const [ichVisible, setIchVisible] = useState(true);
  const drawMA = showMA && maVisible;
  const drawBollinger = showBollinger && bbVisible;
  const drawIchimoku = showIchimoku && ichVisible;
  const [legendCollapsed, setLegendCollapsed] = useState(false);
  // 가격축 뒤집기 (TradingView 'Invert scale'): 상승·하락 편향 점검용
  const [isInverted, setIsInverted] = useState(false);
  const isPointerInsideRef = useRef(false);
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // Alt+I (맥은 Option+I 입력 문자가 달라 key 대신 code로 판정)
      if (e.altKey && e.code === 'KeyI' && isPointerInsideRef.current) {
        e.preventDefault();
        setIsInverted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
  // 모바일 두 번 탭(처음 화면으로) 판정용 직전 탭 정보
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const [isIndicatorDropdownOpen, setIsIndicatorDropdownOpen] = useState<boolean>(false);
  const [viewRange, setViewRange] = useState<{ start: number; end: number } | null>(null);
  const [isMouseDown, setIsMouseDown] = useState(false);
  // 십자선 가로선 위치 (viewBox y), 모바일 탭 고정 여부, 휠 안내 표시
  const [hoverY, setHoverY] = useState<number | null>(null);
  const [isPinned, setIsPinned] = useState(false);
  const [showWheelHint, setShowWheelHint] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wheelHintTimerRef = useRef<number | undefined>(undefined);
  const longPressTimerRef = useRef<number | undefined>(undefined);
  const wheelAccumRef = useRef(0);
  const wheelHandlerRef = useRef<(e: WheelEvent) => void>(() => {});
  const prevFirstDateRef = useRef<string | null>(null);
  // 모바일은 탭 직후 호환용 마우스 이벤트가 따라오므로 잠시 마우스 이벤트를 무시
  const lastTouchAtRef = useRef(0);

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 심볼·봉 주기·날짜 범위가 바뀔 때만 처음 화면으로 초기화
  useEffect(() => {
    setViewRange(null);
    setHoverIndex(null);
    setIsPinned(false);
  }, [resetKey, visibleFrom, visibleTo, symbol]);

  // 과거 데이터가 앞에 붙으면 보던 위치가 튀지 않도록 붙은 개수만큼 인덱스를 밀어 줌
  useLayoutEffect(() => {
    const firstDate = rawData[0]?.date ?? null;
    const prevFirst = prevFirstDateRef.current;
    prevFirstDateRef.current = firstDate;
    if (!prevFirst || !firstDate || firstDate >= prevFirst) return;
    const shift = rawData.findIndex((d) => d.date === prevFirst);
    if (shift > 0) {
      setViewRange((v) => (v ? { start: v.start + shift, end: v.end + shift } : v));
      setHoverIndex(null);
    }
  }, [rawData]);

  // 차트 바깥을 탭하면 모바일 고정 정보 해제
  useEffect(() => {
    if (!isPinned) return;
    const handleOutside = (e: TouchEvent | MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPinned(false);
        setHoverIndex(null);
        setHoverY(null);
      }
    };
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [isPinned]);

  useEffect(() => {
    return () => {
      window.clearTimeout(wheelHintTimerRef.current);
      window.clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // 보조지표 드롭다운: Esc로 닫기
  useEffect(() => {
    if (!isIndicatorDropdownOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsIndicatorDropdownOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isIndicatorDropdownOpen]);

  const indicatorOptions = [
    {
      key: 'ma',
      label: '이동평균선',
      shortLabel: '이동평균선',
      detail: '5 · 20 · 60 · 120 · 200',
      checked: showMA,
      toggle: () => {
        setShowMA((prev) => !prev);
        setMaVisible(true);
      },
      isDefault: true,
    },
    {
      key: 'bollinger',
      label: '볼린저 밴드',
      shortLabel: '볼린저',
      detail: '20, 2σ',
      checked: showBollinger,
      toggle: () => {
        setShowBollinger((prev) => !prev);
        setBbVisible(true);
      },
      isDefault: false,
    },
    {
      key: 'ichimoku',
      label: '일목균형표',
      shortLabel: '일목',
      detail: '구름대',
      checked: showIchimoku,
      toggle: () => {
        setShowIchimoku((prev) => !prev);
        setIchVisible(true);
      },
      isDefault: false,
    },
  ];

  // 터치 상태: pending(판단 전) → pan(가로 이동) / scrub(길게 눌러 훑기) / scroll(세로, 브라우저에 맡김) / pinch
  const touchRef = useRef<{
    mode: 'none' | 'pending' | 'pan' | 'scrub' | 'scroll' | 'pinch';
    startX: number;
    startY: number;
    initialDistance: number;
    initialStart: number;
    initialEnd: number;
    pinchRatio: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    initialDistance: 0,
    initialStart: 0,
    initialEnd: 0,
    pinchRatio: 0.5,
  });

  const mouseDragRef = useRef<{
    startX: number;
    initialStart: number;
    initialEnd: number;
    isDragging: boolean;
  }>({
    startX: 0,
    initialStart: 0,
    initialEnd: 0,
    isDragging: false,
  });

  // 2. Memoized full calculations
  const ma5Full = useMemo(() => (!rawData?.length ? [] : calcSMA(rawData, 5)), [rawData]);
  const ma20Full = useMemo(() => (!rawData?.length ? [] : calcSMA(rawData, 20)), [rawData]);
  const ma60Full = useMemo(() => (!rawData?.length ? [] : calcSMA(rawData, 60)), [rawData]);
  const ma120Full = useMemo(() => (!rawData?.length ? [] : calcSMA(rawData, 120)), [rawData]);
  const ma200Full = useMemo(() => (!rawData?.length ? [] : calcSMA(rawData, 200)), [rawData]);
  const bbandsFull = useMemo(() => (!rawData?.length ? [] : calcBollingerBands(rawData, ma20Full)), [rawData, ma20Full]);
  const ichimokuFull = useMemo(() => (!rawData?.length ? [] : calcIchimoku(rawData, 26)), [rawData]);

  // 3. 전체 데이터 중 보이는 구간 계산 (처음 화면 = visibleFrom ~ visibleTo)
  const baseDataCalculations = useMemo(() => {
    if (!rawData || rawData.length === 0) {
      return null;
    }

    const baseData = rawData;
    const totalCandles = baseData.length;

    let winStart = baseData.findIndex((d) => d.date >= visibleFrom);
    if (winStart < 0) winStart = Math.max(0, totalCandles - 1);
    let winEnd = totalCandles - 1;
    if (visibleTo) {
      for (let i = totalCandles - 1; i >= 0; i--) {
        if (baseData[i].date <= visibleTo) {
          winEnd = i;
          break;
        }
      }
    }
    if (winEnd < winStart) winEnd = winStart;
    const winCount = winEnd - winStart + 1;

    // 기본 우측 여백: 최근 봉까지 보일 때만, 일봉은 22칸·봉 수가 적으면 봉 수의 10% (최소 3칸)
    const DEFAULT_FUTURE_SLOTS =
      winEnd === totalCandles - 1 ? Math.min(22, Math.max(3, Math.round(winCount * 0.1))) : 0;
    const futureMarginLimit = Math.max(30, Math.round(winCount * 0.3));
    const maxAllowedEnd = totalCandles - 1 + futureMarginLimit;
    const defaultStart = winStart;
    const defaultEnd = winEnd + DEFAULT_FUTURE_SLOTS;

    const effectiveStart =
      viewRange != null
        ? Math.max(0, Math.min(viewRange.start, Math.max(0, totalCandles - 5)))
        : defaultStart;
    const effectiveEnd =
      viewRange != null
        ? Math.min(maxAllowedEnd, Math.max(viewRange.end, effectiveStart + 4))
        : defaultEnd;
    const isZoomed = effectiveStart !== defaultStart || effectiveEnd !== defaultEnd;
    const totalSlots = effectiveEnd - effectiveStart + 1;

    const sliceEnd = Math.min(totalCandles, effectiveEnd + 1);
    const data = baseData.slice(effectiveStart, sliceEnd);
    const ma5 = ma5Full.slice(effectiveStart, sliceEnd);
    const ma20 = ma20Full.slice(effectiveStart, sliceEnd);
    const ma60 = ma60Full.slice(effectiveStart, sliceEnd);
    const ma120 = ma120Full.slice(effectiveStart, sliceEnd);
    const ma200 = ma200Full.slice(effectiveStart, sliceEnd);
    const bbands = bbandsFull.slice(effectiveStart, sliceEnd);
    const ichimoku = ichimokuFull.slice(effectiveStart, effectiveEnd + 1);

    return {
      baseData,
      totalCandles,
      futureMarginLimit,
      maxAllowedEnd,
      effectiveStart,
      effectiveEnd,
      isZoomed,
      totalSlots,
      data,
      ma5,
      ma20,
      ma60,
      ma120,
      ma200,
      bbands,
      ichimoku,
    };
  }, [
    rawData,
    visibleFrom,
    visibleTo,
    viewRange,
    ma5Full,
    ma20Full,
    ma60Full,
    ma120Full,
    ma200Full,
    bbandsFull,
    ichimokuFull,
  ]);

  // 사용자가 이동해서 왼쪽 끝 근처(10봉 이내)에 닿으면 과거 데이터 추가 요청
  const reachedStart = viewRange != null && (baseDataCalculations?.effectiveStart ?? Infinity) <= 10;
  useEffect(() => {
    if (reachedStart && onReachStart) onReachStart();
  }, [reachedStart, onReachStart]);

  // 휠은 passive가 아닌 리스너로 직접 등록해야 Ctrl+휠 확대 시 페이지 스크롤을 막을 수 있음
  const hasChartData = rawData.length > 0;
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const listener = (e: WheelEvent) => wheelHandlerRef.current(e);
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, [hasChartData]);

  // 4. Early return now happens AFTER all hooks are safely declared
  if (!rawData || rawData.length === 0 || !baseDataCalculations) {
    return (
      <div className="flex items-center justify-center h-[320px] sm:h-[540px] lg:h-[580px] xl:h-[620px] text-muted font-mono text-xs sm:text-sm select-none">
        데이터가 없습니다.
      </div>
    );
  }

  const {
    baseData,
    totalCandles,
    futureMarginLimit,
    maxAllowedEnd,
    effectiveStart,
    effectiveEnd,
    isZoomed,
    totalSlots,
    data,
    ma5,
    ma20,
    ma60,
    ma120,
    ma200,
    bbands,
    ichimoku,
  } = baseDataCalculations;

  const CHART_FONT =
    '"JetBrains Mono", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace';

  const chartHeight = 560;
  const paddingTop = isMobile ? 26 : 22;
  const paddingBottom = isMobile ? 40 : 34;
  const paddingLeft = isMobile ? 18 : 20;
  const paddingRight = isMobile ? 106 : 76;
  const usableHeight = chartHeight - paddingTop - paddingBottom;
  const usableWidth = 1000 - paddingLeft - paddingRight;

  // Y-range calculation
  let allMin = Math.min(...data.map((d) => d.low));
  let allMax = Math.max(...data.map((d) => d.high));

  if (drawMA) {
    [ma5, ma20, ma60, ma120, ma200].forEach((series) => {
      series.forEach((v) => {
        if (v != null) {
          if (v < allMin) allMin = v;
          if (v > allMax) allMax = v;
        }
      });
    });
  }

  if (drawBollinger) {
    bbands.forEach((b) => {
      if (b) {
        if (b.lower < allMin) allMin = b.lower;
        if (b.upper > allMax) allMax = b.upper;
      }
    });
  }

  if (drawIchimoku) {
    ichimoku.forEach((ich) => {
      if (ich) {
        [ich.spanA, ich.spanB].forEach((v) => {
          if (v != null) {
            if (v < allMin) allMin = v;
            if (v > allMax) allMax = v;
          }
        });
      }
    });
  }

  const calculateNiceTicks = (minV: number, maxV: number, targetTicks = 6) => {
    const rangeV = maxV - minV;
    if (rangeV <= 0) return { ticks: [{ val: minV, y: paddingTop }], min: minV, max: maxV, range: 1 };

    const rawStep = rangeV / (targetTicks - 1);
    const exp = Math.floor(Math.log10(rawStep));
    const frac = rawStep / Math.pow(10, exp);

    let niceFrac = 1;
    if (frac < 1.5) niceFrac = 1;
    else if (frac < 3.5) niceFrac = 2;
    else if (frac < 7.5) niceFrac = 5;
    else niceFrac = 10;

    const step = niceFrac * Math.pow(10, exp);
    const niceMin = Math.floor(minV / step) * step;
    const niceMax = Math.ceil(maxV / step) * step;
    const niceRange = niceMax - niceMin || 1;

    const ticks: { val: number; y: number }[] = [];
    for (let val = niceMin; val <= niceMax + step * 0.0001; val += step) {
      const roundedVal = Number(val.toFixed(4));
      const ratio = (roundedVal - niceMin) / niceRange;
      const y = paddingTop + usableHeight * (isInverted ? ratio : 1 - ratio);
      ticks.push({ val: roundedVal, y });
    }

    return { ticks, min: niceMin, max: niceMax, range: niceRange };
  };

  const margin = (allMax - allMin) * 0.05 || 1;
  // 범례가 캔들과 겹치지 않도록 위쪽만 범례 줄 수에 비례해 더 비워 둠 (접으면 기본 6%)
  const legendRows = legendCollapsed ? 0 : [showMA, showIchimoku, showBollinger].filter(Boolean).length;
  const topHeadroom = (allMax - allMin) * (0.06 + 0.05 * legendRows) || 1;
  const { ticks: yTicks, min: minVal, range } = isInverted
    ? calculateNiceTicks(allMin - topHeadroom, allMax + margin, 6)
    : calculateNiceTicks(allMin - margin, allMax + topHeadroom, 6);

  // 값 → 화면 y (뒤집기 시 작은 값이 위)
  const getY = (val: number) => {
    const ratio = (val - minVal) / range;
    return paddingTop + usableHeight * (isInverted ? ratio : 1 - ratio);
  };

  // 최고가·최저가 라벨 위치: 점 위(↓) 또는 아래(↑), 화면 끝에 닿으면 반대쪽
  const placeExtremeLabel = (y: number, preferAbove: boolean) => {
    const nearTop = y < paddingTop + (isMobile ? 26 : 18);
    const nearBottom = y > chartHeight - paddingBottom - 25;
    const above = preferAbove ? !nearTop : nearBottom;
    return above
      ? { textY: y - (isMobile ? 13 : 9), arrowY: y - 2, arrow: '↓' }
      : { textY: y + (isMobile ? 26 : 18), arrowY: y + (isMobile ? 10 : 8), arrow: '↑' };
  };

  const getX = (idx: number) => {
    const slotWidth = usableWidth / totalSlots;
    return paddingLeft + idx * slotWidth + slotWidth / 2;
  };

  // 정보칸에 표시할 봉 (전체 데이터 기준 인덱스)
  const infoLocalIdx = hoverIndex !== null && hoverIndex < data.length ? hoverIndex : data.length - 1;
  const infoGlobalIdx = effectiveStart + Math.max(0, infoLocalIdx);

  let maxIdx = 0;
  let minIdx = 0;
  data.forEach((d, i) => {
    if (d.high > data[maxIdx].high) maxIdx = i;
    if (d.low < data[minIdx].low) minIdx = i;
  });

  const maxCandle = data[maxIdx];
  const minCandle = data[minIdx];
  // 현재가 표시는 보이는 구간과 관계없이 전체 데이터의 최신 봉 기준
  const latestCandle = baseData[totalCandles - 1];
  const currentPrice = latestCandle ? latestCandle.close ?? latestCandle.value : 0;

  const maxDiffPct =
    maxCandle && maxCandle.high ? ((currentPrice - maxCandle.high) / maxCandle.high) * 100 : 0;
  const minDiffPct =
    minCandle && minCandle.low ? ((currentPrice - minCandle.low) / minCandle.low) * 100 : 0;

  const getSmartAnchor = (idx: number) => {
    const x = getX(idx);
    if (x < paddingLeft + 140) return 'start';
    if (x > 1000 - paddingRight - 140) return 'end';
    return 'middle';
  };

  const maxLabels = 6;
  const labelIndices: number[] = [];
  if (totalSlots > 0) {
    for (let k = 0; k < maxLabels; k++) {
      const idx = Math.min(
        Math.floor((k * (totalSlots - 1)) / (maxLabels - 1)),
        totalSlots - 1
      );
      if (!labelIndices.includes(idx)) {
        labelIndices.push(idx);
      }
    }
  }

  const getLabelDateStr = (slotIdx: number) => {
    if (slotIdx < data.length) {
      return formatDateShort(data[slotIdx].date);
    }
    const latestDate = baseData[totalCandles - 1]?.date;
    if (!latestDate) return '';
    // 최근 봉 간격(일봉≈1.4일, 주봉≈7일, 월봉≈30일)으로 미래 슬롯 날짜 추정
    const sampleIdx = Math.max(0, totalCandles - 21);
    const sampleSpan = totalCandles - 1 - sampleIdx;
    const daysPerSlot =
      sampleSpan > 0
        ? dayjs(latestDate).diff(dayjs(baseData[sampleIdx].date), 'day') / sampleSpan
        : 1.4;
    const futureDays = Math.round((slotIdx - (data.length - 1)) * daysPerSlot);
    const futureDateStr = dayjs(latestDate).add(futureDays, 'day').format('YYYY-MM-DD');
    return formatDateShort(futureDateStr);
  };

  // 보이는 구간을 [start, end]로 지정 (데이터 범위·미래 여백 안으로 보정)
  const applyRange = (start: number, end: number) => {
    const count = end - start + 1;
    let newStart = start;
    let newEnd = end;
    if (newStart < 0) {
      newStart = 0;
      newEnd = Math.min(maxAllowedEnd, newStart + count - 1);
    }
    if (newEnd > maxAllowedEnd) {
      newEnd = maxAllowedEnd;
      newStart = Math.max(0, newEnd - count + 1);
    }
    setViewRange({ start: newStart, end: newEnd });
  };

  const panByCandles = (deltaCandles: number) => {
    applyRange(effectiveStart + deltaCandles, effectiveEnd + deltaCandles);
  };

  // ratio(0~1) 위치를 기준으로 확대/축소 (factor < 1 이면 확대)
  const zoomAt = (ratio: number, factor: number, baseStart = effectiveStart, baseEnd = effectiveEnd) => {
    const currentCount = baseEnd - baseStart + 1;
    const newCount = Math.max(5, Math.min(totalCandles + futureMarginLimit, Math.round(currentCount * factor)));
    const anchor = baseStart + ratio * currentCount;
    const newStart = Math.round(anchor - ratio * newCount);
    applyRange(newStart, newStart + newCount - 1);
  };

  const getRatioFromClientX = (rect: DOMRect, clientX: number) => {
    const viewBoxX = ((clientX - rect.left) / rect.width) * 1000;
    return Math.max(0, Math.min(1, (viewBoxX - paddingLeft) / usableWidth));
  };

  // 화면 좌표 → 봉 인덱스(보이는 구간 기준) / viewBox y
  const getPointer = (rect: DOMRect, clientX: number, clientY: number) => {
    const viewBoxX = ((clientX - rect.left) / rect.width) * 1000;
    const viewBoxY = ((clientY - rect.top) / rect.height) * chartHeight;
    if (viewBoxX < paddingLeft || viewBoxX > 1000 - paddingRight) return null;
    const index = Math.floor((viewBoxX - paddingLeft) / (usableWidth / totalSlots));
    if (index < 0 || index >= data.length) return null;
    const y = Math.max(paddingTop, Math.min(chartHeight - paddingBottom, viewBoxY));
    return { index, y };
  };

  const clearHover = () => {
    setHoverIndex(null);
    setHoverY(null);
    setIsPinned(false);
  };

  const isEmulatedMouse = () => Date.now() - lastTouchAtRef.current < 800;

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isEmulatedMouse()) return;
    if (e.button === 0) {
      setIsMouseDown(true);
      mouseDragRef.current = {
        startX: e.clientX,
        initialStart: effectiveStart,
        initialEnd: effectiveEnd,
        isDragging: false,
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isEmulatedMouse()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;

    // 드래그 이동은 확대 여부와 관계없이 항상 가능
    if (isMouseDown) {
      const deltaX = e.clientX - mouseDragRef.current.startX;
      if (mouseDragRef.current.isDragging || Math.abs(deltaX) > 2) {
        mouseDragRef.current.isDragging = true;
        const visibleCount = mouseDragRef.current.initialEnd - mouseDragRef.current.initialStart + 1;
        const deltaCandles = Math.round((-deltaX / rect.width) * visibleCount);
        applyRange(mouseDragRef.current.initialStart + deltaCandles, mouseDragRef.current.initialEnd + deltaCandles);
        setHoverIndex(null);
        return;
      }
    }

    const pointer = getPointer(rect, e.clientX, e.clientY);
    setHoverIndex(pointer ? pointer.index : null);
    setHoverY(pointer ? pointer.y : null);
  };

  const handleMouseUp = () => {
    setIsMouseDown(false);
    mouseDragRef.current.isDragging = false;
  };

  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    lastTouchAtRef.current = Date.now();
    window.clearTimeout(longPressTimerRef.current);
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const rect = e.currentTarget.getBoundingClientRect();
      touchRef.current = {
        ...touchRef.current,
        mode: 'pinch',
        initialDistance: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY),
        initialStart: effectiveStart,
        initialEnd: effectiveEnd,
        pinchRatio: getRatioFromClientX(rect, (t1.clientX + t2.clientX) / 2),
      };
      setHoverIndex(null);
      return;
    }
    if (e.touches.length !== 1) return;

    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    touchRef.current = {
      ...touchRef.current,
      mode: 'pending',
      startX: touch.clientX,
      startY: touch.clientY,
      initialStart: effectiveStart,
      initialEnd: effectiveEnd,
    };
    // 300ms 이상 누르고 있으면 날짜 훑기 모드
    longPressTimerRef.current = window.setTimeout(() => {
      if (touchRef.current.mode !== 'pending') return;
      touchRef.current.mode = 'scrub';
      const pointer = getPointer(rect, touch.clientX, touch.clientY);
      if (pointer) {
        setHoverIndex(pointer.index);
        setHoverY(pointer.y);
        setIsPinned(true);
      }
    }, 300);
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    const t = touchRef.current;
    const rect = e.currentTarget.getBoundingClientRect();

    if (t.mode === 'pinch' && e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const currentDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      if (currentDist < 5) return;
      zoomAt(t.pinchRatio, t.initialDistance / currentDist, t.initialStart, t.initialEnd);
      return;
    }
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - t.startX;
    const dy = touch.clientY - t.startY;

    if (t.mode === 'pending' && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      window.clearTimeout(longPressTimerRef.current);
      // 가로 움직임은 차트 이동, 세로 움직임은 페이지 스크롤(touch-action: pan-y)
      t.mode = Math.abs(dx) > Math.abs(dy) ? 'pan' : 'scroll';
      if (t.mode === 'pan') clearHover();
    }

    if (t.mode === 'pan') {
      const visibleCount = t.initialEnd - t.initialStart + 1;
      const deltaCandles = Math.round((-dx / rect.width) * visibleCount);
      applyRange(t.initialStart + deltaCandles, t.initialEnd + deltaCandles);
    } else if (t.mode === 'scrub') {
      const pointer = getPointer(rect, touch.clientX, touch.clientY);
      if (pointer) {
        setHoverIndex(pointer.index);
        setHoverY(pointer.y);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<SVGSVGElement>) => {
    lastTouchAtRef.current = Date.now();
    window.clearTimeout(longPressTimerRef.current);
    const t = touchRef.current;
    // 움직임 없이 뗀 탭: 해당 봉 정보 고정, 같은 봉을 다시 탭하면 해제
    // 300ms 안에 근처(20px)를 다시 탭하면 두 번 탭 → 처음 화면으로
    if (t.mode === 'pending') {
      const now = Date.now();
      const last = lastTapRef.current;
      if (last && now - last.time < 300 && Math.hypot(t.startX - last.x, t.startY - last.y) < 20) {
        lastTapRef.current = null;
        setViewRange(null);
        clearHover();
        t.mode = 'none';
        return;
      }
      lastTapRef.current = { time: now, x: t.startX, y: t.startY };
      const rect = e.currentTarget.getBoundingClientRect();
      const pointer = getPointer(rect, t.startX, t.startY);
      if (!pointer || (isPinned && pointer.index === hoverIndex)) {
        clearHover();
      } else {
        setHoverIndex(pointer.index);
        setHoverY(getY(data[pointer.index].close));
        setIsPinned(true);
      }
    }
    t.mode = 'none';
  };

  // 휠: 그냥 휠은 페이지 스크롤(안내만 표시), Ctrl/⌘+휠·트랙패드 핀치는 확대, 가로 스크롤·Shift+휠은 좌우 이동
  wheelHandlerRef.current = (e: WheelEvent) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomAt(getRatioFromClientX(rect, e.clientX), e.deltaY > 0 ? 1.15 : 0.85);
      return;
    }

    const horizontalDelta = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      const pxPerCandle = rect.width / (effectiveEnd - effectiveStart + 1);
      wheelAccumRef.current += horizontalDelta;
      const deltaCandles = Math.trunc(wheelAccumRef.current / pxPerCandle);
      if (deltaCandles !== 0) {
        wheelAccumRef.current -= deltaCandles * pxPerCandle;
        panByCandles(deltaCandles);
      }
      return;
    }

    setShowWheelHint(true);
    window.clearTimeout(wheelHintTimerRef.current);
    wheelHintTimerRef.current = window.setTimeout(() => setShowWheelHint(false), 1500);
  };

  const createPathD = (values: (number | null)[]) => {
    let d = '';
    values.forEach((v, i) => {
      if (v == null) return;
      const x = getX(i);
      const y = getY(v);
      if (d === '') d += `M ${x} ${y}`;
      else d += ` L ${x} ${y}`;
    });
    return d;
  };

  const createBandFillPath = () => {
    const upperPts: { x: number; y: number }[] = [];
    const lowerPts: { x: number; y: number }[] = [];

    bbands.forEach((b, i) => {
      if (!b) return;
      const x = getX(i);
      upperPts.push({ x, y: getY(b.upper) });
      lowerPts.push({ x, y: getY(b.lower) });
    });

    if (upperPts.length === 0) return '';

    let d = `M ${upperPts[0].x} ${upperPts[0].y}`;
    for (let i = 1; i < upperPts.length; i++) {
      d += ` L ${upperPts[i].x} ${upperPts[i].y}`;
    }
    for (let i = lowerPts.length - 1; i >= 0; i--) {
      d += ` L ${lowerPts[i].x} ${lowerPts[i].y}`;
    }
    d += ' Z';
    return d;
  };

  const createCloudSegments = () => {
    const segments: { path: string; isBullish: boolean }[] = [];

    for (let i = 1; i < ichimoku.length; i++) {
      const ichPrev = ichimoku[i - 1];
      const ichCurr = ichimoku[i];

      if (
        ichPrev &&
        ichCurr &&
        ichPrev.spanA != null &&
        ichPrev.spanB != null &&
        ichCurr.spanA != null &&
        ichCurr.spanB != null
      ) {
        const xPrev = getX(i - 1);
        const xCurr = getX(i);

        const yA_prev = getY(ichPrev.spanA);
        const yB_prev = getY(ichPrev.spanB);
        const yA_curr = getY(ichCurr.spanA);
        const yB_curr = getY(ichCurr.spanB);

        const isBullish = (ichPrev.spanA + ichCurr.spanA) / 2 >= (ichPrev.spanB + ichCurr.spanB) / 2;
        const path = `M ${xPrev} ${yA_prev} L ${xCurr} ${yA_curr} L ${xCurr} ${yB_curr} L ${xPrev} ${yB_prev} Z`;
        segments.push({ path, isBullish });
      }
    }

    return segments;
  };

  // TradingView식 범례 지표 줄 (평소엔 기간, 포인터가 있으면 그 봉의 값)
  const legendIndicators: LegendIndicator[] = [];
  if (showMA) {
    legendIndicators.push({
      key: 'ma',
      name: '이동평균선',
      visible: maVisible,
      items: [ma5Full, ma20Full, ma60Full, ma120Full, ma200Full].map((series, i) => ({
        label: String(MA_PERIODS[i]),
        value: series[infoGlobalIdx],
        color: MA_DOT_COLORS[i],
      })),
      onToggleVisible: () => setMaVisible((v) => !v),
      onRemove: () => setShowMA(false),
    });
  }
  if (showIchimoku) {
    const ich = ichimokuFull[infoGlobalIdx];
    legendIndicators.push({
      key: 'ichimoku',
      name: '일목균형표',
      visible: ichVisible,
      items: [
        { label: '선행1', value: ich?.spanA, color: ICHIMOKU_SPAN_A_COLOR },
        { label: '선행2', value: ich?.spanB, color: ICHIMOKU_SPAN_B_COLOR },
      ],
      onToggleVisible: () => setIchVisible((v) => !v),
      onRemove: () => setShowIchimoku(false),
    });
  }
  if (showBollinger) {
    const bb = bbandsFull[infoGlobalIdx];
    legendIndicators.push({
      key: 'bollinger',
      name: '볼린저 밴드',
      visible: bbVisible,
      items: [
        { label: '20', value: bb?.upper, color: BOLLINGER_COLOR },
        { label: '2σ', value: bb?.lower, color: BOLLINGER_COLOR },
      ],
      onToggleVisible: () => setBbVisible((v) => !v),
      onRemove: () => setShowBollinger(false),
    });
  }

  // 이동·확대 버튼 묶음 (PC 오버레이)
  const navButtons = [
    {
      key: 'left',
      title: '과거로 이동',
      icon: <ChevronLeft className="w-3.5 h-3.5" />,
      onClick: () => panByCandles(-Math.max(1, Math.round((effectiveEnd - effectiveStart) * 0.25))),
      disabled: effectiveStart <= 0,
    },
    {
      key: 'out',
      title: '축소',
      icon: <Minus className="w-3.5 h-3.5" />,
      onClick: () => zoomAt(0.5, 1.25),
      disabled: effectiveStart <= 0 && effectiveEnd >= maxAllowedEnd,
    },
    {
      key: 'in',
      title: '확대',
      icon: <Plus className="w-3.5 h-3.5" />,
      onClick: () => zoomAt(0.5, 0.8),
      disabled: effectiveEnd - effectiveStart + 1 <= 5,
    },
    {
      key: 'right',
      title: '최근으로 이동',
      icon: <ChevronRight className="w-3.5 h-3.5" />,
      onClick: () => panByCandles(Math.max(1, Math.round((effectiveEnd - effectiveStart) * 0.25))),
      disabled: effectiveEnd >= maxAllowedEnd,
    },
    {
      key: 'reset',
      title: '처음 화면으로 (더블클릭)',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      onClick: () => {
        setViewRange(null);
        clearHover();
      },
      disabled: !isZoomed,
    },
  ].map((btn) => (
    <button
      key={btn.key}
      type="button"
      title={btn.title}
      aria-label={btn.title}
      onClick={btn.onClick}
      disabled={btn.disabled}
      className="w-7 h-7 flex items-center justify-center rounded-pill text-ink hover:bg-surface-soft transition active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
    >
      {btn.icon}
    </button>
  ));

  return (
    <div className="space-y-3">
      {/* 차트 위 한 줄: [봉 주기 등 toolbarStart] [보조지표 드롭다운] */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
        {toolbarStart}
        <div className="sm:relative min-w-0">
          <button
            type="button"
            onClick={() => setIsIndicatorDropdownOpen(!isIndicatorDropdownOpen)}
            aria-haspopup="listbox"
            aria-expanded={isIndicatorDropdownOpen}
            className="h-7 flex items-center justify-between gap-1.5 px-2.5 rounded-pill bg-surface-soft border border-hairline text-xs text-ink hover:border-ink transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <TrendingUp className="w-3 h-3 text-ink shrink-0" />
              <span className="text-muted shrink-0">보조지표</span>
              <span className="hidden sm:inline font-semibold truncate">
                {indicatorOptions
                  .filter((opt) => opt.checked)
                  .map((opt) => opt.shortLabel)
                  .join(', ') || '선택 없음'}
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-muted transition-transform duration-200 shrink-0 ${
                isIndicatorDropdownOpen ? 'rotate-180 text-ink' : ''
              }`}
            />
          </button>

          {isIndicatorDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsIndicatorDropdownOpen(false)}
              />
              <div
                role="listbox"
                aria-multiselectable="true"
                className="absolute top-full left-0 right-0 sm:right-auto sm:w-80 mt-1.5 z-50 p-1.5 bg-surface border border-hairline rounded-input shadow-none"
              >
                {indicatorOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="option"
                    aria-selected={opt.checked}
                    onClick={opt.toggle}
                    className="w-full min-h-[36px] sm:min-h-[40px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-input text-left hover:bg-surface-soft transition cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        opt.checked
                          ? 'bg-primary border-primary text-on-primary'
                          : 'border-hairline bg-surface'
                      }`}
                    >
                      {opt.checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-xs font-semibold ${opt.checked ? 'text-ink' : 'text-muted'}`}>
                        {opt.label}
                      </span>
                      <span className="block text-[11px] text-muted font-mono num">{opt.detail}</span>
                    </span>
                    {opt.key === 'ma' && (
                      <span className="flex items-center gap-1 shrink-0">
                        {MA_DOT_COLORS.map((color) => (
                          <span
                            key={color}
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </span>
                    )}
                    {opt.isDefault && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded-pill bg-surface-soft border border-hairline text-muted shrink-0">
                        기본
                      </span>
                    )}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setIsIndicatorDropdownOpen(false)}
                  className="sm:hidden w-full h-9 mt-1 rounded-pill bg-primary text-on-primary text-xs font-medium transition cursor-pointer"
                >
                  완료
                </button>
              </div>
            </>
          )}
        </div>
        {/* 가격축 뒤집기 (Alt+I) */}
        <button
          type="button"
          onClick={() => setIsInverted((prev) => !prev)}
          aria-pressed={isInverted}
          title="가격축 뒤집기 (Alt+I)"
          className={`h-7 flex items-center gap-1.5 px-2.5 rounded-pill border text-xs transition cursor-pointer shrink-0 ${
            isInverted
              ? 'bg-primary text-on-primary border-primary'
              : 'bg-surface-soft text-ink border-hairline hover:border-ink'
          }`}
        >
          <FlipVertical2 className="w-3 h-3 shrink-0" />
          <span className="hidden sm:inline">뒤집기</span>
        </button>
        </div>

      </div>

      <div
        ref={containerRef}
        className="relative w-full h-[340px] sm:h-[560px] lg:h-[600px] xl:h-[640px] flex flex-col select-none font-sans bg-surface rounded-panel p-2 border border-hairline overflow-hidden shadow-none"
      >
        <div
          className="relative flex-1 min-h-0"
          onMouseEnter={() => {
            isPointerInsideRef.current = true;
          }}
          onMouseLeave={() => {
            isPointerInsideRef.current = false;
          }}
        >
        {/* TradingView식 범례: 지표 값 (포인터가 가리키는 봉, 없으면 보이는 구간의 최근 봉) */}
        <ChartLegend
          symbol={symbol}
          formatValue={fmtVal}
          isMobile={isMobile}
          isHovering={hoverIndex !== null}
          indicators={legendIndicators}
          collapsed={legendCollapsed}
          onToggleCollapsed={() => setLegendCollapsed((prev) => !prev)}
          footer={
            // 뒤집힌 상태 표시 (잘못 읽지 않도록)
            isInverted ? (
              <span className="inline-flex items-center gap-1 h-5 px-2 rounded-pill bg-primary text-on-primary text-[11px] font-sans">
                <FlipVertical2 className="w-3 h-3" />
                가격축 뒤집힘
              </span>
            ) : undefined
          }
        />
        <svg
          ref={svgRef}
          className="w-full h-full select-none"
          style={{ cursor: isMouseDown ? 'grabbing' : 'crosshair', touchAction: 'pan-y' }}
          viewBox={`0 0 1000 ${chartHeight}`}
          preserveAspectRatio="none"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            handleMouseUp();
            if (!isPinned) {
              setHoverIndex(null);
              setHoverY(null);
            }
          }}
          onDoubleClick={() => {
            if (!isEmulatedMouse()) setViewRange(null);
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={paddingLeft}
                y1={tick.y}
                x2={1000 - paddingRight}
                y2={tick.y}
                stroke={theme === 'light' ? '#f0f0f0' : '#2a2a2a'}
                strokeDasharray="2 2"
                strokeWidth="1"
                shapeRendering="crispEdges"
              />
              <text
                x={1000 - paddingRight + 6}
                y={tick.y + (isMobile ? 5 : 3.5)}
                fill={theme === 'light' ? '#767676' : '#a3a3a3'}
                fontSize={isMobile ? '14' : '11'}
                fontWeight={isMobile ? '500' : '400'}
                fontFamily={CHART_FONT}
                style={{ letterSpacing: '-0.2px' }}
                textAnchor="start"
                className="num"
              >
                {fmtVal(tick.val)}
              </text>
            </g>
          ))}

          {drawIchimoku && (
            <g pointerEvents="none">
              {createCloudSegments().map((seg, idx) => (
                <path
                  key={idx}
                  d={seg.path}
                  fill={seg.isBullish ? 'rgba(239, 68, 68, 0.22)' : 'rgba(59, 130, 246, 0.22)'}
                  stroke="none"
                />
              ))}
              {/* 구름 경계: 선행스팬1·2 */}
              <path d={createPathD(ichimoku.map((ich) => (ich ? ich.spanA : null)))} stroke={ICHIMOKU_SPAN_A_COLOR} strokeWidth="1" fill="none" />
              <path d={createPathD(ichimoku.map((ich) => (ich ? ich.spanB : null)))} stroke={ICHIMOKU_SPAN_B_COLOR} strokeWidth="1" fill="none" />
            </g>
          )}

          {drawBollinger && (
            <>
              <path d={createBandFillPath()} fill="rgba(96, 165, 250, 0.08)" />
              <path
                d={createPathD(bbands.map((b) => (b ? b.upper : null)))}
                stroke={BOLLINGER_COLOR}
                strokeWidth="1.2"
                strokeDasharray="3 3"
                fill="none"
              />
              <path
                d={createPathD(bbands.map((b) => (b ? b.lower : null)))}
                stroke={BOLLINGER_COLOR}
                strokeWidth="1.2"
                strokeDasharray="3 3"
                fill="none"
              />
            </>
          )}

          {drawMA && (
            <>
              <path d={createPathD(ma5)} stroke="#F59E0B" strokeWidth="1.5" fill="none" />
              <path d={createPathD(ma20)} stroke="#06B6D4" strokeWidth="1.5" fill="none" />
              <path d={createPathD(ma60)} stroke="#10B981" strokeWidth="1.5" fill="none" />
              <path d={createPathD(ma120)} stroke="#8B5CF6" strokeWidth="1.5" fill="none" />
              <path d={createPathD(ma200)} stroke="#F43F5E" strokeWidth="1.5" fill="none" />
            </>
          )}

          {labelIndices.map((i, k) => {
            const dateStr = getLabelDateStr(i);
            const x = getX(i);
            const isFirst = k === 0;
            const isLast = k === labelIndices.length - 1;
            const anchor = isFirst ? 'start' : isLast ? 'end' : 'middle';
            const posX = isFirst ? paddingLeft : isLast ? 1000 - paddingRight : x;

            return (
              <text
                key={i}
                x={posX}
                y={chartHeight - (isMobile ? 14 : 10)}
                fill={theme === 'light' ? '#767676' : '#a3a3a3'}
                fontSize={isMobile ? '14' : '11'}
                fontWeight={isMobile ? '500' : '400'}
                fontFamily={CHART_FONT}
                style={{ letterSpacing: '-0.2px' }}
                textAnchor={anchor}
                className="num"
              >
                {dateStr}
              </text>
            );
          })}

          {data.map((d, i) => {
            const slotWidth = usableWidth / totalSlots;
            const centerX = getX(i);
            const bodyWidth = Math.max(slotWidth * 0.65, 2.5);
            const candleX = centerX - bodyWidth / 2;

            const isUp = d.close >= d.open;
            const color = isUp ? '#EF4444' : '#3B82F6';

            const yOpen = getY(d.open);
            const yClose = getY(d.close);
            const yHigh = getY(d.high);
            const yLow = getY(d.low);

            const candleTop = Math.min(yOpen, yClose);
            const candleHeight = Math.max(Math.abs(yClose - yOpen), 1.5);

            return (
              <g key={i} shapeRendering="crispEdges">
                <line
                  x1={centerX}
                  y1={yHigh}
                  x2={centerX}
                  y2={yLow}
                  stroke={color}
                  strokeWidth={1.5}
                  shapeRendering="crispEdges"
                />
                <rect
                  x={candleX}
                  y={candleTop}
                  width={bodyWidth}
                  height={candleHeight}
                  fill={color}
                  stroke={color}
                  strokeWidth={1}
                  shapeRendering="crispEdges"
                />
              </g>
            );
          })}

          {currentPrice > 0 && (() => {
            const yCurrent = getY(currentPrice);
            if (yCurrent < paddingTop || yCurrent > chartHeight - paddingBottom) return null;
            const strVal = fmtVal(currentPrice);
            const isPriceUp = latestCandle && latestCandle.close >= latestCandle.open;
            const badgeColor = isPriceUp ? '#F04452' : '#3182F6';
            const badgeWidth = isMobile
              ? Math.min(Math.max(strVal.length * 9.2 + 14, 70), paddingRight - 2)
              : Math.min(Math.max(strVal.length * 6.8 + 10, 52), 84);
            const badgeX = 1000 - paddingRight + 1;
            return (
              <g pointerEvents="none">
                <line
                  x1={paddingLeft}
                  y1={yCurrent}
                  x2={1000 - paddingRight}
                  y2={yCurrent}
                  stroke={badgeColor}
                  strokeDasharray="2 2"
                  strokeWidth="1.2"
                  shapeRendering="crispEdges"
                />
                <rect
                  x={badgeX}
                  y={isMobile ? yCurrent - 11 : yCurrent - 9}
                  width={badgeWidth}
                  height={isMobile ? '22' : '18'}
                  rx={isMobile ? '4' : '3'}
                  fill={badgeColor}
                />
                <text
                  x={badgeX + badgeWidth / 2}
                  y={isMobile ? yCurrent + 4.5 : yCurrent + 3.5}
                  fill="#FFFFFF"
                  fontSize={isMobile ? '14' : '11'}
                  fontWeight="700"
                  fontFamily={CHART_FONT}
                  style={{ letterSpacing: '-0.2px' }}
                  textAnchor="middle"
                  className="num"
                >
                  {strVal}
                </text>
              </g>
            );
          })()}

          {maxCandle && maxCandle.high != null && (() => {
            const x = getX(maxIdx);
            const y = getY(maxCandle.high);
            const anchor = getSmartAnchor(maxIdx);
            const diffText = `${maxDiffPct >= 0 ? '+' : ''}${maxDiffPct.toFixed(1)}%`;

            // 평소엔 점 위, 뒤집기 시 최고가가 화면 아래쪽이므로 점 아래
            const { textY, arrowY, arrow } = placeExtremeLabel(y, !isInverted);

            return (
              <g pointerEvents="none">
                <text
                  x={x}
                  y={arrowY}
                  fill="#F04452"
                  fontSize={isMobile ? '13' : '11'}
                  fontWeight="700"
                  fontFamily={CHART_FONT}
                  textAnchor="middle"
                >
                  {arrow}
                </text>
                <text
                  x={x}
                  y={textY}
                  fill="#F04452"
                  fontSize={isMobile ? '14' : '11'}
                  fontWeight="600"
                  fontFamily={CHART_FONT}
                  style={{ letterSpacing: '-0.2px' }}
                  textAnchor={anchor}
                  className="num"
                >
                  {fmtVal(maxCandle.high)} ({diffText}, {formatDateShort(maxCandle.date)})
                </text>
              </g>
            );
          })()}

          {minCandle && minCandle.low != null && (() => {
            const x = getX(minIdx);
            const y = getY(minCandle.low);
            const anchor = getSmartAnchor(minIdx);
            const diffText = `${minDiffPct >= 0 ? '+' : ''}${minDiffPct.toFixed(1)}%`;

            // 평소엔 점 아래, 뒤집기 시 최저가가 화면 위쪽이므로 점 위
            const { textY, arrowY, arrow } = placeExtremeLabel(y, isInverted);

            return (
              <g pointerEvents="none">
                <text
                  x={x}
                  y={arrowY}
                  fill="#3182F6"
                  fontSize={isMobile ? '13' : '11'}
                  fontWeight="700"
                  fontFamily={CHART_FONT}
                  textAnchor="middle"
                >
                  {arrow}
                </text>
                <text
                  x={x}
                  y={textY}
                  fill="#3182F6"
                  fontSize={isMobile ? '14' : '11'}
                  fontWeight="600"
                  fontFamily={CHART_FONT}
                  style={{ letterSpacing: '-0.2px' }}
                  textAnchor={anchor}
                  className="num"
                >
                  {fmtVal(minCandle.low)} ({diffText}, {formatDateShort(minCandle.date)})
                </text>
              </g>
            );
          })()}

          {/* 십자선: 세로·가로 점선 + 오른쪽 가격 배지 + 아래 날짜 배지 */}
          {hoverIndex !== null && hoverIndex >= 0 && hoverIndex < data.length && (() => {
            const centerX = getX(hoverIndex);
            const lineColor = theme === 'light' ? '#8a8580' : '#8f8f8f';
            const badgeFill = theme === 'light' ? '#37352f' : '#e5e5e5';
            const badgeText = theme === 'light' ? '#ffffff' : '#111111';
            const fontSize = isMobile ? 14 : 11;
            const badgeH = isMobile ? 22 : 18;
            const yRatio = hoverY != null ? (hoverY - paddingTop) / usableHeight : 0;
            const priceVal = hoverY != null ? minVal + (isInverted ? yRatio : 1 - yRatio) * range : null;
            const priceStr = priceVal != null ? fmtVal(priceVal) : '';
            // 가격축 영역(paddingRight) 밖으로 넘치지 않게 제한
            const priceW = Math.min(
              paddingRight - 2,
              isMobile
                ? Math.max(priceStr.length * 9.2 + 14, 70)
                : Math.max(priceStr.length * 6.8 + 10, 52)
            );
            const dateStr = formatDateShort(data[hoverIndex].date);
            const dateW = isMobile ? dateStr.length * 8.8 + 14 : dateStr.length * 7 + 12;
            const dateX = Math.max(paddingLeft, Math.min(1000 - paddingRight - dateW, centerX - dateW / 2));
            const dateY = chartHeight - paddingBottom + 2;

            return (
              <g pointerEvents="none">
                <line
                  x1={centerX}
                  y1={paddingTop}
                  x2={centerX}
                  y2={chartHeight - paddingBottom}
                  stroke={lineColor}
                  strokeDasharray="4 3"
                  strokeWidth={1}
                  shapeRendering="crispEdges"
                />
                {hoverY != null && (
                  <line
                    x1={paddingLeft}
                    y1={hoverY}
                    x2={1000 - paddingRight}
                    y2={hoverY}
                    stroke={lineColor}
                    strokeDasharray="4 3"
                    strokeWidth={1}
                    shapeRendering="crispEdges"
                  />
                )}
                <circle cx={centerX} cy={getY(data[hoverIndex].close)} r={3.5} fill={lineColor} />
                {hoverY != null && (
                  <g>
                    <rect
                      x={1000 - paddingRight + 1}
                      y={hoverY - badgeH / 2}
                      width={priceW}
                      height={badgeH}
                      rx={3}
                      fill={badgeFill}
                    />
                    <text
                      x={1000 - paddingRight + 1 + priceW / 2}
                      y={hoverY + fontSize * 0.35}
                      fill={badgeText}
                      fontSize={fontSize}
                      fontWeight="600"
                      fontFamily={CHART_FONT}
                      textAnchor="middle"
                      className="num"
                    >
                      {priceStr}
                    </text>
                  </g>
                )}
                <rect x={dateX} y={dateY} width={dateW} height={badgeH} rx={3} fill={badgeFill} />
                <text
                  x={dateX + dateW / 2}
                  y={dateY + badgeH / 2 + fontSize * 0.35}
                  fill={badgeText}
                  fontSize={fontSize}
                  fontWeight="600"
                  fontFamily={CHART_FONT}
                  textAnchor="middle"
                  className="num"
                >
                  {dateStr}
                </text>
              </g>
            );
          })()}
        </svg>

        {/* 휠 안내: 그냥 휠은 페이지 스크롤 */}
        {showWheelHint && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="px-3 py-1.5 rounded-pill bg-surface border border-hairline text-xs text-ink">
              ⌘/Ctrl + 스크롤로 확대
            </div>
          </div>
        )}

        {/* 과거·추가 데이터 불러오는 중 */}
        {isFetching && (
          <div className="absolute top-1 left-2 px-2 py-0.5 rounded-pill bg-surface-soft border border-hairline text-[11px] text-muted pointer-events-none">
            불러오는 중…
          </div>
        )}

        {/* 이동·확대 버튼 (PC 전용 오버레이, 모바일은 제스처·두 번 탭으로 조작) */}
        <div className="hidden sm:flex absolute right-2 bottom-10 z-10 items-center gap-1 p-1 bg-surface border border-hairline rounded-pill">
          {navButtons}
        </div>
        </div>


      </div>

    </div>
  );
};

export default MacroCandleChart;
