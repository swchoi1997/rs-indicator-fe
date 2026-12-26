import React, { useState, useCallback, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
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
import { calculateNiceTicks } from '../../../utils/chartScale';
import { formatDateShort, formatVal } from '../../../utils/formatters';
import { BOLLINGER_LINE, CANDLE_DOWN, CANDLE_UP, CLOUD_OPACITY, MA_LINES } from '../../../constants/candleChart';
import { ChartLegend, type LegendItem } from './ChartLegend';
import { axisTexts, candleBox, clearOfEndLabels, dateTickCount, plotWidthWithRoom, shortValue, spreadLabels } from './candleChartModel';

const CHART_FONT = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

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
  // 고정 크기 (기도원 화면용): 주면 화면 폭을 재지 않고 이 크기 그대로 그림
  fixedSize?: { width: number; height: number };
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
  fixedSize,
}) => {
  const fmtVal = (v: number | null | undefined): string =>
    formatValue && v != null && Number.isFinite(v) ? formatValue(v) : formatVal(v, symbol);
  // 1. All Hook declarations at top-level
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [showMA, setShowMA] = useState<boolean>(true);
  const [showBollinger, setShowBollinger] = useState<boolean>(false);
  const [showIchimoku, setShowIchimoku] = useState<boolean>(true);
  // 차트 위 줄의 버튼: 켜 둔 지표를 하나씩 잠시 숨김 (이동평균선은 선마다)
  const [hiddenMA, setHiddenMA] = useState<number[]>([]);
  const [bbVisible, setBbVisible] = useState(true);
  const [ichVisible, setIchVisible] = useState(true);
  const drawBollinger = showBollinger && bbVisible;
  const drawIchimoku = showIchimoku && ichVisible;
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
  // 그릴 크기(px): 늘이거나 줄이지 않아야 글자와 캔들이 찌그러지지 않음
  const [measured, setMeasured] = useState({ width: 0, height: 0 });
  const plotRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new ResizeObserver(() => setMeasured({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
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
        setHiddenMA([]);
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
  const maFull = useMemo(() => MA_LINES.map((l) => (rawData?.length ? calcSMA(rawData, l.period) : [])), [rawData]);
  const bbandsFull = useMemo(() => (!rawData?.length ? [] : calcBollingerBands(rawData, calcSMA(rawData, 20))), [rawData]);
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
    const maSeries = maFull.map((series) => series.slice(effectiveStart, sliceEnd));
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
      maSeries,
      bbands,
      ichimoku,
    };
  }, [
    rawData,
    visibleFrom,
    visibleTo,
    viewRange,
    maFull,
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
      <div className="flex items-center justify-center h-[288px] sm:h-[540px] lg:h-[580px] xl:h-[620px] text-muted font-mono text-xs sm:text-sm select-none">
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
    maSeries,
    bbands,
    ichimoku,
  } = baseDataCalculations;

  const { width: chartWidth, height: chartHeight } = fixedSize ?? measured;
  const compact = isMobile && !fixedSize;
  // 기도원 화면(고정 크기)은 멀리서 보므로 크게
  const fontSize = fixedSize ? 14 : compact ? 11 : 12;
  const charW = fontSize * 0.62;
  const paddingTop = 24;
  const paddingBottom = 28;
  const paddingLeft = 2;
  const usableHeight = Math.max(1, chartHeight - paddingTop - paddingBottom);
  const upColor = CANDLE_UP[theme];
  const downColor = CANDLE_DOWN[theme];
  const maLines = MA_LINES.map((l, i) => ({ period: l.period, color: l.color[theme], values: maSeries[i] })).filter(
    (l) => showMA && !hiddenMA.includes(l.period)
  );

  // Y-range calculation
  let allMin = Math.min(...data.map((d) => d.low));
  let allMax = Math.max(...data.map((d) => d.high));

  maLines.forEach((line) => {
    line.values.forEach((v) => {
      if (v == null) return;
      if (v < allMin) allMin = v;
      if (v > allMax) allMax = v;
    });
  });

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

  // 위아래 여백 5%. 낮은 차트에서는 최고/최저 글씨가 봉을 덮지 않게 20px 까지 넓힘
  const margin = (allMax - allMin) * Math.max(0.05, 20 / Math.max(80, usableHeight - 40)) || 1;
  const { ticks: yTicks, min: minVal, range } = calculateNiceTicks(
    allMin - margin,
    allMax + margin,
    { paddingTop, usableHeight, isInverted, fit: true },
    compact ? 5 : 7
  );
  const tickTexts = axisTexts(yTicks.map((t) => fmtVal(t.val)));

  // 현재가 표시는 보이는 구간과 관계없이 전체 데이터의 최신 봉 기준
  const latestCandle = baseData[totalCandles - 1];
  const currentPrice = latestCandle ? latestCandle.close ?? latestCandle.value : 0;
  const currentText = shortValue(fmtVal(currentPrice));
  // 가격축 폭: 가장 긴 글씨에 맞춤
  const paddingRight = Math.ceil(Math.max(currentText.length, ...tickTexts.map((t) => t.length)) * charW) + 18;
  // 선 끝 숫자가 마지막 봉을 덮지 않게 오른쪽 자리를 남김
  const maLabelRoom = Math.max(0, ...maLines.map((l) => String(l.period).length * charW + 7));
  const usableWidth = plotWidthWithRoom(
    Math.max(1, chartWidth - paddingLeft - paddingRight),
    totalSlots,
    data.length,
    maLabelRoom
  );

  // 값 → 화면 y (뒤집기 시 작은 값이 위)
  const getY = (val: number) => {
    const ratio = (val - minVal) / range;
    return paddingTop + usableHeight * (isInverted ? ratio : 1 - ratio);
  };

  // 최고가·최저가 글씨 높이: 점 위 또는 아래, 화면 끝에 닿으면 반대쪽
  const extremeLabelY = (y: number, preferAbove: boolean) => {
    const above = preferAbove ? y >= paddingTop - 4 : y > chartHeight - paddingBottom - 18;
    return above ? y - 8 : y + 8 + fontSize * 0.75;
  };

  const getX = (idx: number) => {
    const slotWidth = usableWidth / totalSlots;
    return paddingLeft + idx * slotWidth + slotWidth / 2;
  };

  // 화면 끝에서 잘리지 않게 가운데 정렬 글씨의 x 를 안쪽으로
  const clampX = (x: number, width: number) =>
    Math.max(paddingLeft + width / 2, Math.min(chartWidth - paddingRight - width / 2, x));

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

  const maxLabels = dateTickCount(usableWidth);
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
    const viewBoxX = ((clientX - rect.left) / rect.width) * chartWidth;
    return Math.max(0, Math.min(1, (viewBoxX - paddingLeft) / usableWidth));
  };

  // 화면 좌표 → 봉 인덱스(보이는 구간 기준) / viewBox y
  const getPointer = (rect: DOMRect, clientX: number, clientY: number) => {
    const viewBoxX = ((clientX - rect.left) / rect.width) * chartWidth;
    const viewBoxY = ((clientY - rect.top) / rect.height) * chartHeight;
    if (viewBoxX < paddingLeft || viewBoxX > paddingLeft + usableWidth) return null;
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

  // 구름 면: 선행스팬1이 위면 상승(빨강), 아래면 하락(파랑). 두 선이 만나는 곳에서 나눔
  const cloudPath = (bullish: boolean) => {
    let path = '';
    for (let i = 1; i < ichimoku.length; i++) {
      const p = ichimoku[i - 1];
      const c = ichimoku[i];
      if (!p || !c || p.spanA == null || p.spanB == null || c.spanA == null || c.spanB == null) continue;
      const before = p.spanA - p.spanB;
      const after = c.spanA - c.spanB;
      const quad = (x1: number, a1: number, b1: number, x2: number, a2: number, b2: number) =>
        `M${x1},${getY(a1)}L${x2},${getY(a2)}L${x2},${getY(b2)}L${x1},${getY(b1)}Z`;
      const x1 = getX(i - 1);
      const x2 = getX(i);
      if (before * after < 0) {
        const t = before / (before - after);
        const xm = x1 + (x2 - x1) * t;
        const meet = p.spanA + (c.spanA - p.spanA) * t;
        path += before > 0 === bullish ? quad(x1, p.spanA, p.spanB, xm, meet, meet) : quad(xm, meet, meet, x2, c.spanA, c.spanB);
      } else if (before + after >= 0 === bullish) {
        path += quad(x1, p.spanA, p.spanB, x2, c.spanA, c.spanB);
      }
    }
    return path;
  };

  // 차트 위 줄: 눌러서 켜고 끄고, 봉을 가리키면 그 봉의 값도 보임
  const legendItems: LegendItem[] = [];
  const valueText = (v: number | null | undefined) => shortValue(fmtVal(v));
  if (showMA) {
    MA_LINES.forEach((l, i) => {
      const off = hiddenMA.includes(l.period);
      legendItems.push({
        key: `ma${l.period}`,
        label: `${l.period}`,
        name: `${l.period} 이동평균선`,
        swatch: l.color[theme],
        value: valueText(maFull[i][infoGlobalIdx]),
        visible: !off,
        onToggle: () => setHiddenMA((prev) => (off ? prev.filter((p) => p !== l.period) : [...prev, l.period])),
      });
    });
  }
  if (showIchimoku) {
    const ich = ichimokuFull[infoGlobalIdx];
    legendItems.push({
      key: 'ichimoku',
      label: '일목 구름',
      name: '일목 구름',
      swatch: `linear-gradient(90deg, ${upColor} 50%, ${downColor} 50%)`,
      value: `${valueText(ich?.spanA)} / ${valueText(ich?.spanB)}`,
      visible: ichVisible,
      onToggle: () => setIchVisible((v) => !v),
    });
  }
  if (showBollinger) {
    const bb = bbandsFull[infoGlobalIdx];
    legendItems.push({
      key: 'bollinger',
      label: '볼린저',
      name: '볼린저 밴드',
      swatch: BOLLINGER_LINE[theme],
      value: `${valueText(bb?.upper)} / ${valueText(bb?.lower)}`,
      visible: bbVisible,
      onToggle: () => setBbVisible((v) => !v),
    });
  }

  // 선 끝 숫자: 보이는 마지막 봉의 이동평균 옆 (겹치면 벌림)
  const maEnds = maLines.flatMap((l) => {
    const v = l.values[data.length - 1];
    return v == null ? [] : [{ period: l.period, color: l.color, y: getY(v) }];
  });
  const maEndYs = spreadLabels(maEnds.map((e) => e.y), fontSize + 2, paddingTop, chartHeight - paddingBottom);
  const maEndX = getX(data.length - 1) + Math.max(7, usableWidth / totalSlots / 2 + 3);
  const halo = { stroke: 'var(--bg-surface)', strokeWidth: 3, strokeLinejoin: 'round', paintOrder: 'stroke' } as const;
  const textProps = { fontSize, fontFamily: CHART_FONT, className: 'num' };

  // 현재가 배지: 최신 봉과 같은 색
  const currentY = getY(currentPrice);
  const showCurrent = currentPrice > 0 && currentY >= paddingTop && currentY <= chartHeight - paddingBottom;
  const currentColor = latestCandle && latestCandle.close < latestCandle.open ? downColor : upColor;

  // 이동·확대 버튼 묶음 (PC, 차트 아래)
  const navButtons = [
    {
      key: 'left',
      title: '과거로 이동',
      icon: <ChevronLeft className="w-4 h-4" />,
      onClick: () => panByCandles(-Math.max(1, Math.round((effectiveEnd - effectiveStart) * 0.25))),
      disabled: effectiveStart <= 0,
    },
    {
      key: 'out',
      title: '축소',
      icon: <Minus className="w-4 h-4" />,
      onClick: () => zoomAt(0.5, 1.25),
      disabled: effectiveStart <= 0 && effectiveEnd >= maxAllowedEnd,
    },
    {
      key: 'in',
      title: '확대',
      icon: <Plus className="w-4 h-4" />,
      onClick: () => zoomAt(0.5, 0.8),
      disabled: effectiveEnd - effectiveStart + 1 <= 5,
    },
    {
      key: 'right',
      title: '최근으로 이동',
      icon: <ChevronRight className="w-4 h-4" />,
      onClick: () => panByCandles(Math.max(1, Math.round((effectiveEnd - effectiveStart) * 0.25))),
      disabled: effectiveEnd >= maxAllowedEnd,
    },
    {
      key: 'reset',
      title: '처음 화면으로 (더블클릭)',
      icon: <RotateCcw className="w-4 h-4" />,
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
      className="w-9 h-8 flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft transition active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
    >
      {btn.icon}
    </button>
  ));

  return (
    <div className="space-y-3">
      {/* 차트 위 한 줄: [봉 주기 등 toolbarStart] [보조지표 드롭다운] */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-[380px]:gap-2 min-w-0">
        {toolbarStart}
        <div className="sm:relative min-w-0">
          <button
            type="button"
            onClick={() => setIsIndicatorDropdownOpen(!isIndicatorDropdownOpen)}
            aria-haspopup="listbox"
            aria-expanded={isIndicatorDropdownOpen}
            className="h-7 flex items-center justify-between gap-1 px-1.5 min-[380px]:gap-1.5 min-[380px]:px-2.5 rounded-pill bg-surface-soft border border-hairline text-xs text-ink hover:border-ink transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <TrendingUp className="hidden min-[380px]:block w-3 h-3 text-ink shrink-0" />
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
                        {MA_LINES.map(({ period, color }) => (
                          <span
                            key={period}
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: color[theme] }}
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
        className="space-y-1 select-none"
        onMouseEnter={() => {
          isPointerInsideRef.current = true;
        }}
        onMouseLeave={() => {
          isPointerInsideRef.current = false;
        }}
      >
        <ChartLegend
          items={legendItems}
          showValues={hoverIndex !== null}
          candle={baseData[infoGlobalIdx]}
          formatValue={valueText}
        />
        <div
          ref={fixedSize ? undefined : plotRef}
          className="relative w-full h-[290px] sm:h-[480px] lg:h-[520px] xl:h-[560px] overflow-hidden"
        >
        <svg
          ref={svgRef}
          className="w-full h-full select-none"
          style={{ cursor: isMouseDown ? 'grabbing' : 'crosshair', touchAction: 'pan-y' }}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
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
          {chartWidth > 0 && (
          <>
          {yTicks.map((tick, i) => (
            <g key={tick.val}>
              <line x1={0} x2={chartWidth - paddingRight} y1={tick.y} y2={tick.y} stroke="var(--border-hairline-soft)" shapeRendering="crispEdges" />
              {/* 현재가 배지와 겹치는 눈금 글씨는 뺌 */}
              {(!showCurrent || Math.abs(tick.y - currentY) > 18) && (
                <text x={chartWidth - 6} y={tick.y + fontSize * 0.35} textAnchor="end" fill="var(--text-muted)" {...textProps}>
                  {tickTexts[i]}
                </text>
              )}
            </g>
          ))}

          {drawIchimoku && (
            <g pointerEvents="none" shapeRendering="crispEdges">
              <path d={cloudPath(true)} fill={upColor} fillOpacity={CLOUD_OPACITY} />
              <path d={cloudPath(false)} fill={downColor} fillOpacity={CLOUD_OPACITY} />
            </g>
          )}

          {drawBollinger && (
            <g pointerEvents="none" fill="none" stroke={BOLLINGER_LINE[theme]}>
              <path d={createBandFillPath()} fill={BOLLINGER_LINE[theme]} fillOpacity={0.07} stroke="none" />
              <path d={createPathD(bbands.map((b) => (b ? b.upper : null)))} strokeWidth={1.2} strokeDasharray="3 3" />
              <path d={createPathD(bbands.map((b) => (b ? b.lower : null)))} strokeWidth={1.2} strokeDasharray="3 3" />
            </g>
          )}

          {labelIndices.map((i, k) => {
            const isFirst = k === 0;
            const isLast = k === labelIndices.length - 1;
            return (
              <text
                key={i}
                x={isFirst ? 0 : isLast ? paddingLeft + usableWidth : getX(i)}
                y={chartHeight - 8}
                textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                fill="var(--text-muted)"
                {...textProps}
              >
                {getLabelDateStr(i)}
              </text>
            );
          })}

          {data.map((d, i) => {
            const x = getX(i);
            const color = d.close >= d.open ? upColor : downColor;
            const box = candleBox(x, usableWidth / totalSlots, getY(d.open), getY(d.close));
            return (
              <g key={d.date}>
                <line
                  x1={x}
                  x2={x}
                  y1={getY(d.high)}
                  y2={getY(d.low)}
                  stroke={color}
                  strokeWidth={Math.min(1.2, box.width)}
                  strokeLinecap="round"
                />
                <rect x={box.x} y={box.y} width={box.width} height={box.height} rx={box.radius} fill={color} />
              </g>
            );
          })}

          <g pointerEvents="none" fill="none" strokeLinejoin="round" strokeLinecap="round">
            {maLines.map((l) => (
              <path key={l.period} d={createPathD(l.values)} stroke={l.color} strokeWidth={compact ? 1.4 : 1.6} />
            ))}
          </g>

          {showCurrent && (
            <g pointerEvents="none">
              <line
                x1={getX(data.length - 1)}
                x2={chartWidth - paddingRight}
                y1={currentY}
                y2={currentY}
                stroke={currentColor}
                strokeDasharray="2 3"
              />
              <rect x={chartWidth - paddingRight + 2} y={currentY - 11} width={paddingRight - 2} height={22} rx={11} fill={currentColor} />
              <text
                x={chartWidth - paddingRight / 2 + 1}
                y={currentY + fontSize * 0.35}
                textAnchor="middle"
                fill="#FFFFFF"
                fontWeight="700"
                {...textProps}
              >
                {currentText}
              </text>
            </g>
          )}

          <g pointerEvents="none" fontWeight="600">
            {maEnds.map((e, i) => (
              <text
                key={e.period}
                x={Math.min(maEndX, chartWidth - paddingRight - String(e.period).length * charW)}
                y={maEndYs[i] + fontSize * 0.35}
                fill={e.color}
                {...halo}
                {...textProps}
              >
                {e.period}
              </text>
            ))}
          </g>

          {[
            { name: '최고', idx: maxIdx, value: maxCandle?.high, above: !isInverted },
            { name: '최저', idx: minIdx, value: minCandle?.low, above: isInverted },
          ].map(({ name, idx, value, above }) => {
            if (value == null) return null;
            const text = `${name} ${valueText(value)}`;
            const width = text.length * charW + 10;
            const y = extremeLabelY(getY(value), above);
            return (
              <text
                key={name}
                x={clearOfEndLabels(clampX(getX(idx), width), y - fontSize * 0.35, width, maEndX, maEndYs, fontSize + 2)}
                y={y}
                textAnchor="middle"
                fill="var(--text-ink)"
                fontWeight="500"
                pointerEvents="none"
                {...halo}
                {...textProps}
              >
                {text}
              </text>
            );
          })}

          {/* 십자선: 세로·가로 점선 + 오른쪽 가격 배지 + 아래 날짜 배지 */}
          {hoverIndex !== null && hoverIndex >= 0 && hoverIndex < data.length && (() => {
            const x = getX(hoverIndex);
            const yRatio = hoverY != null ? (hoverY - paddingTop) / usableHeight : 0;
            const priceText = valueText(minVal + (isInverted ? yRatio : 1 - yRatio) * range);
            // 축 글씨보다 긴 값(소수)이면 배지를 왼쪽으로 넓힘
            const priceW = Math.max(paddingRight - 2, priceText.length * charW + 16);
            const dateText = formatDateShort(data[hoverIndex].date);
            const dateW = dateText.length * charW + 18;
            const dateX = clampX(x, dateW);
            const badgeText = { textAnchor: 'middle', fill: 'var(--bg-surface)', fontWeight: 600, ...textProps } as const;
            return (
              <g pointerEvents="none">
                <g stroke="var(--text-subtle)" strokeDasharray="3 3" shapeRendering="crispEdges">
                  <line x1={x} x2={x} y1={paddingTop - 10} y2={chartHeight - paddingBottom} />
                  {hoverY != null && <line x1={0} x2={chartWidth - paddingRight} y1={hoverY} y2={hoverY} />}
                </g>
                <circle cx={x} cy={getY(data[hoverIndex].close)} r={4} fill="var(--text-ink)" stroke="var(--bg-surface)" strokeWidth={2} />
                {hoverY != null && (
                  <>
                    <rect x={chartWidth - priceW} y={hoverY - 11} width={priceW} height={22} rx={11} fill="var(--text-ink)" />
                    <text x={chartWidth - priceW / 2} y={hoverY + fontSize * 0.35} {...badgeText}>
                      {priceText}
                    </text>
                  </>
                )}
                <rect x={dateX - dateW / 2} y={chartHeight - paddingBottom + 4} width={dateW} height={22} rx={11} fill="var(--text-ink)" />
                <text x={dateX} y={chartHeight - paddingBottom + 15 + fontSize * 0.35} {...badgeText}>
                  {dateText}
                </text>
              </g>
            );
          })()}
          </>
          )}
        </svg>

        {/* 휠 안내: 그냥 휠은 페이지 스크롤 */}
        {showWheelHint && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="px-3 py-1.5 rounded-pill bg-surface border border-hairline text-xs text-ink">
              ⌘/Ctrl + 스크롤로 확대
            </div>
          </div>
        )}

        {isInverted && (
          <div className="absolute top-0 left-1/2 -translate-x-1/2 px-2 rounded-pill bg-primary text-on-primary text-[11px] leading-5 whitespace-nowrap pointer-events-none">
            가격축 뒤집힘
          </div>
        )}

        {/* 과거·추가 데이터 불러오는 중 */}
        {isFetching && (
          <div className="absolute top-1 left-2 px-2 py-0.5 rounded-pill bg-surface-soft border border-hairline text-[11px] text-muted pointer-events-none">
            불러오는 중…
          </div>
        )}

        </div>

        {/* 이동·확대 버튼 (PC 전용, 모바일은 제스처·두 번 탭으로 조작) */}
        <div className="hidden sm:flex justify-end gap-1">{navButtons}</div>
      </div>
    </div>
  );
};

export default MacroCandleChart;
