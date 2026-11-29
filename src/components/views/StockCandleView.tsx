import { useState, useEffect, useCallback, useMemo } from 'react';
import dayjs from 'dayjs';
import { getTrackedStocks, getStockCandles } from '../../api';
import type { StockCandle, TrackedStock, PeriodType, ThemeMode } from '../../types';
import { toInputDate, formatUpdateTime } from '../../utils/formatters';
import { getSyncBadgeText, US_OTHER_ITEM } from '../../constants/menu';
import { MacroCandleChart } from '../charts/MacroCandleChart';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { PeriodSwitch, type PeriodOption } from '../common/PeriodSwitch';
import { useCandleHistory } from '../../hooks/useCandleHistory';
import { StockDailyTrends } from './StockDailyTrends';
import { TradingViewChart } from './TradingViewChart';
import { tvSymbol } from './tradingViewModel';
import { UsOtherStockView } from './UsOtherStockView';

// 종목 캔들은 일봉·주봉만 제공
const PERIOD_OPTIONS: PeriodOption[] = [
  { value: 'D', label: '일봉' },
  { value: 'W', label: '주봉' },
];

interface StockCandleViewProps {
  activeCategory: string;
  activeItemCode: string;
  targetSymbol: string;
  startDate: string;
  endDate: string;
  periodType: PeriodType;
  onPeriodTypeChange: (val: PeriodType) => void;
  theme: ThemeMode;
  onSelectStock: (categoryCode: string, itemCode: string, symbol: string) => void;
  refreshKey?: number;
}

export function StockCandleView({
  activeCategory,
  activeItemCode,
  targetSymbol,
  startDate,
  endDate,
  periodType,
  onPeriodTypeChange,
  theme,
  onSelectStock,
  refreshKey = 0,
}: StockCandleViewProps) {
  const [trackedStocks, setTrackedStocks] = useState<TrackedStock[]>([]);
  const [stocksLoading, setStocksLoading] = useState(true);
  const [stocksError, setStocksError] = useState<string | null>(null);
  const [stockMarketSource, setStockMarketSource] = useState<'KRX' | 'ALL'>('ALL');
  const [krxPrevFetched, setKrxPrevFetched] = useState<{ date: string; close: number } | null>(null);

  const isUsCategory = activeCategory === 'STOCK_US';
  // 미국 '다른 종목 보기' 메뉴 (TODO 029): 관심 종목 밖 종목을 찾아 봄. 첫 종목으로 되돌리기·캔들 조회를 하지 않음
  const isUsOther = isUsCategory && activeItemCode === US_OTHER_ITEM;

  // 종목 목록은 화면 진입·새로고침 때만 조회 (날짜 변경과 무관)
  useEffect(() => {
    let cancelled = false;
    setStocksLoading(true);
    getTrackedStocks()
      .then((stocks) => {
        if (cancelled) return;
        setTrackedStocks(stocks || []);
        setStocksError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load tracked stocks:', err);
        setStocksError('종목 목록을 불러오지 못했습니다.');
      })
      .finally(() => {
        if (!cancelled) setStocksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const currentCategoryStocks = useMemo(() => {
    return trackedStocks.filter((s) =>
      isUsCategory
        ? ['NASDAQ', 'NYSE', 'AMEX'].includes((s.market || '').toUpperCase())
        : !['NASDAQ', 'NYSE', 'AMEX'].includes((s.market || '').toUpperCase())
    );
  }, [trackedStocks, isUsCategory]);

  // 요청 종목이 현재 카테고리 목록에 없으면 첫 종목으로 대체
  const requestedCode = targetSymbol || activeItemCode;
  const code =
    isUsOther || currentCategoryStocks.length === 0
      ? null
      : currentCategoryStocks.some((s) => s.stock_code === requestedCode)
      ? requestedCode
      : currentCategoryStocks[0].stock_code;

  useEffect(() => {
    if (code && code !== requestedCode) {
      onSelectStock(activeCategory, code, code);
    }
  }, [code, requestedCode, activeCategory, onSelectStock]);

  const sourceParam: 'KRX' | 'ALL' = isUsCategory ? 'ALL' : stockMarketSource;
  const fetcher = useCallback(
    (start: string, end: string) => getStockCandles(start, end, code ?? '', periodType, sourceParam),
    [code, periodType, sourceParam]
  );
  // 캔들은 넉넉히 받아 두고(캐시) 상단 날짜 범위는 보이는 구간만 결정
  const {
    rows: stockCandles,
    isInitialLoading,
    isFetching,
    error: candlesError,
    loadOlder,
  } = useCandleHistory<StockCandle>({
    // 미국 종목은 TradingView 위젯으로 보여 주므로 우리 시세를 조회하지 않음 (TODO 025, 수집도 꺼짐)
    cacheKey: code && !isUsCategory ? `stock:${code}:${periodType}:${sourceParam}` : null,
    fetcher,
    periodType,
    windowStart: startDate,
    refreshKey,
  });

  // 시세 요약은 종료일까지의 데이터 기준
  const quoteCandles = useMemo(
    () => stockCandles.filter((c) => c.date <= endDate),
    [stockCandles, endDate]
  );
  const latestQuoteDate = quoteCandles[quoteCandles.length - 1]?.date;

  // 국내 통합 시세 모드: 최신 봉 기준 15일 KRX 데이터로 직전 거래일 공식 종가 확보 (종목·최신 봉이 바뀔 때만)
  useEffect(() => {
    if (activeCategory !== 'STOCK' || stockMarketSource !== 'ALL' || !code || !latestQuoteDate) {
      setKrxPrevFetched(null);
      return;
    }
    let cancelled = false;
    // 조회 종료일이 아니라 최신 봉 기준 15일 (데이터 수집이 늦거나 연휴가 길어도 직전 종가를 찾도록)
    const recentKrxStart = dayjs(toInputDate(latestQuoteDate)).subtract(15, 'day').format('YYYYMMDD');
    getStockCandles(recentKrxStart, latestQuoteDate, code, 'D', 'KRX')
      .then((krxCandles: StockCandle[]) => {
        if (cancelled) return;
        if (krxCandles.length === 0) {
          setKrxPrevFetched(null);
          return;
        }
        const prevKrx = krxCandles.filter((c) => c.date < latestQuoteDate);
        const lastPrev =
          prevKrx.length > 0
            ? prevKrx[prevKrx.length - 1]
            : krxCandles.length > 1
            ? krxCandles[krxCandles.length - 2]
            : krxCandles[0];
        setKrxPrevFetched({ date: lastPrev.date, close: lastPrev.close });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load KRX previous close:', err);
        setKrxPrevFetched(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCategory, stockMarketSource, code, latestQuoteDate]);

  // KRX 모드는 받은 시세의 직전 봉이 곧 KRX 직전 종가
  const krxPrevCandle =
    activeCategory !== 'STOCK'
      ? null
      : stockMarketSource === 'KRX'
      ? quoteCandles.length > 1
        ? { date: quoteCandles[quoteCandles.length - 2].date, close: quoteCandles[quoteCandles.length - 2].close }
        : null
      : krxPrevFetched;

  const processedStockData = useMemo(() => {
    return stockCandles.map((d, i) => {
      const prevClose = i > 0 ? (stockCandles[i - 1].close ?? 0) : (d.close ?? d.open ?? 0);
      const open = d.open != null ? d.open : prevClose;
      const close = d.close != null ? d.close : open;
      const high = d.high != null ? d.high : Math.max(open, close);
      const low = d.low != null ? d.low : Math.min(open, close);
      return {
        ...d,
        open,
        high,
        low,
        close,
        value: close,
      };
    });
  }, [stockCandles]);
  const quoteStockData = useMemo(
    () => processedStockData.filter((d) => d.date <= endDate),
    [processedStockData, endDate]
  );

  const isUsStock = useMemo(() => {
    return (
      activeCategory === 'STOCK_US' ||
      ['NASDAQ', 'NYSE', 'AMEX'].includes(
        (trackedStocks.find((s) => s.stock_code === activeItemCode)?.market || '').toUpperCase()
      ) ||
      stockCandles[0]?.currency === 'USD'
    );
  }, [activeCategory, trackedStocks, activeItemCode, stockCandles]);

  if (isUsOther) {
    return (
      <UsOtherStockView
        symbol={targetSymbol}
        defaultCodes={currentCategoryStocks.map((s) => s.stock_code)}
        theme={theme}
        onNavigate={(itemCode, symbol) => onSelectStock(activeCategory, itemCode, symbol)}
      />
    );
  }

  // 미국 관심 종목: TradingView 차트 (종목 선택·목록은 같음)
  if (isUsCategory) {
    if (stocksLoading && trackedStocks.length === 0) return <LoadingSpinner message="종목 목록을 불러오는 중..." />;
    if (stocksError) {
      return <div className="bg-surface rounded-panel p-6 border border-hairline text-center text-rose-500 font-bold">{stocksError}</div>;
    }
    const stock = currentCategoryStocks.find((s) => s.stock_code === code);
    return (
      <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-ink truncate">{stock?.stock_name ?? '미국 관심 종목'}</h2>
            {stock && (
              <p className="text-xs text-muted">
                <span className="font-mono">{stock.stock_code}</span> · {stock.market}
              </p>
            )}
          </div>
          <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1.5 shrink-0 min-w-0">
            <select
              value={code ?? ''}
              onChange={(e) => onSelectStock(activeCategory, e.target.value, e.target.value)}
              aria-label="종목 선택"
              className="h-9 sm:h-7 bg-surface-soft text-ink font-medium text-xs px-2.5 rounded-pill border border-hairline hover:border-ink focus:outline-none cursor-pointer max-w-[200px] sm:max-w-[240px] truncate"
            >
              {currentCategoryStocks.map((s) => (
                <option key={s.stock_code} value={s.stock_code} className="bg-surface text-ink">
                  {s.stock_name} ({s.stock_code})
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
              <span className="truncate">{getSyncBadgeText(activeCategory, activeItemCode)}</span>
            </div>
          </div>
        </div>
        {code ? (
          <div className="pt-3 sm:pt-4 border-t border-hairline">
            <TradingViewChart symbol={tvSymbol(stock?.market, code)} theme={theme} />
          </div>
        ) : (
          <p className="text-sm text-muted py-8 text-center">데이터가 없습니다.</p>
        )}
      </div>
    );
  }

  if ((stocksLoading && trackedStocks.length === 0) || isInitialLoading) {
    return <LoadingSpinner message="종목 시세 데이터를 불러오는 중..." />;
  }

  const loadError = stocksError ?? (stockCandles.length === 0 ? candlesError : null);
  if (loadError) {
    return (
      <div className="bg-surface rounded-panel p-6 border border-hairline border-rose-500/20 text-center text-rose-500 font-bold">
        {loadError}
      </div>
    );
  }

  // 시세 헤더 계산 (국내 일봉은 KRX 직전 종가 기준)
  const latest = quoteStockData[quoteStockData.length - 1];
  const fallbackPrev = quoteStockData.length > 1 ? quoteStockData[quoteStockData.length - 2] : null;
  const latestVal = latest ? latest.close ?? latest.value : 0;
  const useKrxPrev = activeCategory === 'STOCK' && periodType === 'D' && krxPrevCandle != null;
  const prevVal = useKrxPrev && krxPrevCandle
    ? krxPrevCandle.close
    : fallbackPrev
    ? fallbackPrev.close ?? fallbackPrev.value
    : latestVal;
  const prevDate = useKrxPrev && krxPrevCandle ? krxPrevCandle.date : fallbackPrev?.date;
  const diff = latestVal - prevVal;
  const diffPct = prevVal ? (diff / Math.abs(prevVal)) * 100 : 0;
  const isUp = diff >= 0;
  // 비교 기준 봉 이름 (일봉: 전일, 주봉: 전주), 국내 일봉은 KRX 종가 기준임을 표시
  const prevLabel = periodType === 'W' ? '전주' : useKrxPrev ? '전일(KRX)' : '전일';

  const formatVal = (v: number) =>
    isUsStock
      ? `$ ${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `${Number(v).toLocaleString()} 원`;

  const formatDiff = (v: number) =>
    isUsStock
      ? `${v >= 0 ? '+' : '-'}$${Math.abs(Number(v)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `${v >= 0 ? '+' : ''}${v.toLocaleString()}원`;

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3 sm:space-y-4">
      {/* 시세 헤더: 최신가를 크게, 등락·기준 시각·전일 종가는 보조 정보로 */}
      {latest && (
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="text-xl sm:text-3xl font-bold tracking-tight text-ink font-mono num">
                {formatVal(latestVal)}
              </span>
              <span
                className={`text-sm sm:text-base font-semibold font-mono num ${
                  isUp ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {isUp ? '▲ ' : '▼ '}
                {formatDiff(diff)} ({diffPct >= 0 ? '+' : ''}
                {diffPct.toFixed(2)}%)
              </span>
            </div>
            <div className="text-xs text-muted">
              <span className="num">{formatUpdateTime(latest)}</span> 기준
              {prevDate && (
                <>
                  {' · '}
                  <span title={`${prevLabel} 기준일: ${formatUpdateTime({ date: prevDate })}`}>
                    {prevLabel} <span className="font-mono num text-ink">{formatVal(prevVal)}</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* 종목 선택 + 수집 주기 */}
          <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1.5 shrink-0 min-w-0">
            <select
              value={activeItemCode}
              onChange={(e) => {
                const nextCode = e.target.value;
                onSelectStock(activeCategory, nextCode, nextCode);
              }}
              aria-label="종목 선택"
              className="h-7 bg-surface-soft text-ink font-medium text-xs px-2.5 rounded-pill border border-hairline hover:border-ink focus:outline-none cursor-pointer max-w-[180px] sm:max-w-[240px] truncate"
            >
              {currentCategoryStocks.map((stock) => (
                <option key={stock.stock_code} value={stock.stock_code} className="bg-surface text-ink">
                  {stock.stock_name} ({stock.stock_code})
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
              <span className="truncate">
                {getSyncBadgeText(activeCategory, activeItemCode, undefined, stockMarketSource)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 봉차트 (차트 위 한 줄: 일/주봉 + 통합/KRX + 보조지표) */}
      <div className="pt-3 sm:pt-4 border-t border-hairline">
        <MacroCandleChart
          data={processedStockData}
          symbol={activeItemCode}
          visibleFrom={startDate}
          visibleTo={endDate}
          resetKey={`${code}:${periodType}:${sourceParam}`}
          onReachStart={loadOlder}
          isFetching={isFetching}
          theme={theme}
          toolbarStart={
            <>
              <PeriodSwitch options={PERIOD_OPTIONS} value={periodType} onChange={onPeriodTypeChange} />
              {/* 국내 주식: 통합 시세(08:00~20:00) / KRX 정규장(09:00~15:30) */}
              {activeCategory === 'STOCK' && (
                <div
                  className="flex items-center bg-surface-soft p-0.5 rounded-pill border border-hairline shrink-0"
                  title="통합 시세(08:00~20:00) / KRX 정규장(09:00~15:30) 전환"
                >
                  {(['ALL', 'KRX'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setStockMarketSource(src)}
                      className={`h-6 px-2.5 rounded-pill text-xs font-medium transition-colors cursor-pointer ${
                        stockMarketSource === src ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {src === 'ALL' ? '통합' : 'KRX'}
                    </button>
                  ))}
                </div>
              )}
            </>
          }
        />
      </div>

      {/* 국내 종목만: 토스 투자자·프로그램·공매도·신용·대차 (미국 종목은 토스 API 미제공) */}
      {activeCategory === 'STOCK' && code && (
        <StockDailyTrends stockCode={code} startDate={startDate} endDate={endDate} theme={theme} refreshKey={refreshKey} />
      )}
    </div>
  );
}
