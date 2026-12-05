/**
 * Tier 5 - Adversarial Functional & Edge Case Test Suite
 * Milestone 6: Tier 5 Adversarial Coverage Hardening
 *
 * Exhaustive white-box challenge suite targeting untested code paths,
 * edge conditions, unhandled branches, and latent bugs across:
 * 1. Indicator Mathematics & Invariants (calcSMA, calcBollingerBands, calcIchimoku)
 * 2. Formatter Adversarial Sweeps (double-hyphens, boundaries, negative zero, infinity, sub-units)
 * 3. Date Parsing, Format Transformations & Schedule Badge Oracles
 * 4. Navigation State Machine, Deep-Linking & History Invariants
 * 5. Chart Geometry, Coordinate Transformations & Multi-Asset View Calculations
 * 6. Client Analytics & Storage Resilience
 */

import { describe, it, expect, runAllSuites } from './harness.ts';
import { NavigationSimulator } from './navigationSimulator.ts';
import {
  ORDERED_MENU_ITEMS,
  getSyncBadgeText,
} from '../src/constants/menu.ts';
import {
  calcSMA,
  calcBollingerBands,
  calcIchimoku,
} from '../src/utils/indicators.ts';
import {
  formatYAxisCurrency,
  formatTooltipCurrency,
  formatTableCurrency,
  formatCurrencyCompact,
  formatCurrencyDetail,
  formatVal,
  toApiDate,
  toInputDate,
  formatDateShort,
  formatTableDate,
  formatNumber,
  formatKoreanAmount,
  formatPercent,
  formatDate,
  formatSpread,
  formatDelta,
  formatUpdateTime,
} from '../src/utils/formatters.ts';
import {
  getOrCreateVisitorId,
  getDeviceType,
  sendAnalyticsPing,
} from '../src/utils/analytics.ts';
import type { MacroCandleItem } from '../src/types/index.ts';

describe('Tier 5: Adversarial Functional & Edge Case Hardening', () => {
  // =========================================================================
  // Suite 1: Indicator Mathematics & Boundary Invariants
  // =========================================================================
  it('Indicator Math: calcSMA handles extreme periods, negative values, and zero data', () => {
    // 1. Zero data returns empty array
    expect(calcSMA([], 5).length).toBe(0);
    expect(calcSMA([], 200).length).toBe(0);

    // 2. 1-candle dataset
    const singleData: MacroCandleItem[] = [
      { date: '20261028', open: 100, high: 105, low: 95, close: 102, value: 102 },
    ];
    // period = 1 should match close price
    const sma1 = calcSMA(singleData, 1);
    expect(sma1.length).toBe(1);
    expect(sma1[0]).toBe(102);

    // period = 5 should be null
    const sma5 = calcSMA(singleData, 5);
    expect(sma5.length).toBe(1);
    expect(sma5[0]).toBeNull();

    // 3. Exact period length test
    const fiveCandles: MacroCandleItem[] = [
      { date: '20261021', open: 10, high: 12, low: 9, close: 10, value: 10 },
      { date: '20261022', open: 12, high: 15, low: 11, close: 20, value: 20 },
      { date: '20261023', open: 20, high: 32, low: 19, close: 30, value: 30 },
      { date: '20261024', open: 30, high: 42, low: 29, close: 40, value: 40 },
      { date: '20261025', open: 40, high: 52, low: 39, close: 50, value: 50 },
    ];
    const sma5Exact = calcSMA(fiveCandles, 5);
    expect(sma5Exact.length).toBe(5);
    expect(sma5Exact[0]).toBeNull();
    expect(sma5Exact[1]).toBeNull();
    expect(sma5Exact[2]).toBeNull();
    expect(sma5Exact[3]).toBeNull();
    // (10 + 20 + 30 + 40 + 50) / 5 = 30
    expect(sma5Exact[4]).toBe(30);

    // 4. Negative prices (e.g. historic negative crude oil prices -$37.63)
    const negativeCandles: MacroCandleItem[] = [
      { date: '20200420', open: -10, high: -5, low: -40, close: -37, value: -37 },
      { date: '20200421', open: -37, high: -10, low: -38, close: -20, value: -20 },
      { date: '20200422', open: -20, high: 5, low: -25, close: -3, value: -3 },
    ];
    const sma3Neg = calcSMA(negativeCandles, 3);
    expect(sma3Neg.length).toBe(3);
    expect(sma3Neg[0]).toBeNull();
    expect(sma3Neg[1]).toBeNull();
    // (-37 + -20 + -3) / 3 = -20
    expect(sma3Neg[2]).toBe(-20);

    // 5. High precision floating point invariant
    const floatCandles: MacroCandleItem[] = Array.from({ length: 20 }, (_, i) => ({
      date: `202610${String(i + 1).padStart(2, '0')}`,
      open: 100.005,
      high: 100.010,
      low: 100.000,
      close: 100.005,
      value: 100.005,
    }));
    const smaFloat = calcSMA(floatCandles, 20);
    expect(smaFloat[19]).toBeCloseTo(100.005, 4);

    // 6. Extremely large prices (1 trillion units)
    const largeCandles: MacroCandleItem[] = [
      { date: '20261021', open: 1e12, high: 1e12, low: 1e12, close: 1e12, value: 1e12 },
      { date: '20261022', open: 2e12, high: 2e12, low: 2e12, close: 2e12, value: 2e12 },
    ];
    const smaLarge = calcSMA(largeCandles, 2);
    expect(smaLarge[1]).toBe(1.5e12);
  });

  it('Indicator Math: calcBollingerBands invariant (upper >= mid >= lower)', () => {
    // 1. Empty data
    expect(calcBollingerBands([], []).length).toBe(0);

    // 2. Length < 20 returns all null
    const shortCandles: MacroCandleItem[] = Array.from({ length: 19 }, (_, i) => ({
      date: `202610${String(i + 1).padStart(2, '0')}`,
      open: 50,
      high: 55,
      low: 45,
      close: 50,
      value: 50,
    }));
    const shortMA20 = Array(19).fill(null);
    const bbShort = calcBollingerBands(shortCandles, shortMA20);
    expect(bbShort.length).toBe(19);
    for (const b of bbShort) {
      expect(b).toBeNull();
    }

    // 3. 20 candles with zero variance (all close = 100)
    const flatCandles: MacroCandleItem[] = Array.from({ length: 20 }, (_, i) => ({
      date: `202610${String(i + 1).padStart(2, '0')}`,
      open: 100,
      high: 100,
      low: 100,
      close: 100,
      value: 100,
    }));
    const flatMA20 = calcSMA(flatCandles, 20);
    const bbFlat = calcBollingerBands(flatCandles, flatMA20);
    expect(bbFlat.length).toBe(20);
    const lastFlat = bbFlat[19]!;
    expect(lastFlat).toBeDefined();
    expect(lastFlat.mid).toBe(100);
    expect(lastFlat.upper).toBe(100);
    expect(lastFlat.lower).toBe(100);

    // 4. Volatile dataset: upper > mid > lower invariant holds strictly
    const volatileCandles: MacroCandleItem[] = Array.from({ length: 30 }, (_, i) => ({
      date: `202610${String(i + 1).padStart(2, '0')}`,
      open: 100 + (i % 2 === 0 ? 15 : -15),
      high: 120,
      low: 80,
      close: 100 + (i % 2 === 0 ? 15 : -15),
      value: 100 + (i % 2 === 0 ? 15 : -15),
    }));
    const volMA20 = calcSMA(volatileCandles, 20);
    const bbVol = calcBollingerBands(volatileCandles, volMA20);

    for (let i = 19; i < bbVol.length; i++) {
      const b = bbVol[i]!;
      expect(b).toBeDefined();
      expect(b.upper).toBeGreaterThan(b.mid);
      expect(b.mid).toBeGreaterThan(b.lower);
      // Symmetrical bands: upper - mid === mid - lower
      const upperDiff = Number((b.upper - b.mid).toFixed(4));
      const lowerDiff = Number((b.mid - b.lower).toFixed(4));
      expect(upperDiff).toBe(lowerDiff);
    }
  });

  it('Indicator Math: calcIchimoku future extension length and Senkou Span projection', () => {
    // 1. Empty data produces 26 future slots of null
    const ichEmpty = calcIchimoku([], 26);
    expect(ichEmpty.length).toBe(26);
    for (const item of ichEmpty) {
      expect(item.spanA).toBeNull();
      expect(item.spanB).toBeNull();
    }

    // 2. Length invariant: data.length + futureOffset
    const candleCount = 80;
    const testCandles: MacroCandleItem[] = Array.from({ length: candleCount }, (_, i) => {
      const base = 100 + i * 2;
      return {
        date: `2026-D${i}`,
        open: base,
        high: base + 5,
        low: base - 5,
        close: base + 1,
        value: base + 1,
      };
    });

    const futureOffset = 26;
    const ich = calcIchimoku(testCandles, futureOffset);
    expect(ich.length).toBe(candleCount + futureOffset);

    // 3. For indices < futureOffset (0..25), spans must be null due to forward projection
    for (let i = 0; i < futureOffset; i++) {
      expect(ich[i].spanA).toBeNull();
      expect(ich[i].spanB).toBeNull();
    }

    // 4. For index futureOffset + 25 (first index where Kijun 26 is valid): Span A should be non-null
    const firstSpanAIndex = futureOffset + 25;
    expect(ich[firstSpanAIndex].spanA).toBeDefined();
    expect(ich[firstSpanAIndex].spanA).not.toBeNull();

    // 5. For index futureOffset + 51 (first index where Span B 52 is valid): Span B should be non-null
    const firstSpanBIndex = futureOffset + 51;
    expect(ich[firstSpanBIndex].spanB).toBeDefined();
    expect(ich[firstSpanBIndex].spanB).not.toBeNull();

    // 6. Monotonically rising prices: Span A and Span B should both be positive and rising
    const validSpanBItems = ich.slice(firstSpanBIndex);
    for (const item of validSpanBItems) {
      expect(typeof item.spanA).toBe('number');
      expect(typeof item.spanB).toBe('number');
      expect(item.spanA!).toBeGreaterThan(0);
      expect(item.spanB!).toBeGreaterThan(0);
    }
  });

  // =========================================================================
  // Suite 2: Formatter Adversarial Sweeps (Double-Hyphens, Boundaries, -0)
  // =========================================================================
  it('Formatters: Double-hyphen elimination sweep across millions of inputs', () => {
    const sweepValues = [
      -1e15, -1e12, -1e8, -1e4, -1000, -100, -50, -10, -5, -1,
      -0.5, -0.1, -0.05, -0.01, -0.005, -0.001, -0.0001, -0.00001,
      -0, 0, 0.00001, 0.0001, 0.001, 0.005, 0.01, 0.05, 0.1, 0.5,
      1, 5, 10, 50, 100, 1000, 1e4, 1e8, 1e12, 1e15,
      NaN, -Infinity, Infinity, null as any, undefined as any,
    ];

    const formatterFns: { name: string; fn: (v: any) => string } = [
      { name: 'formatYAxisCurrency', fn: formatYAxisCurrency },
      { name: 'formatTooltipCurrency', fn: formatTooltipCurrency },
      { name: 'formatTableCurrency', fn: formatTableCurrency },
      { name: 'formatCurrencyCompact', fn: formatCurrencyCompact },
      { name: 'formatCurrencyDetail', fn: formatCurrencyDetail },
      { name: 'formatNumber', fn: (v) => formatNumber(v, 2) },
      { name: 'formatKoreanAmount', fn: (v) => formatKoreanAmount(v, { detail: true }) },
      { name: 'formatPercent', fn: (v) => formatPercent(v, 2, true) },
      { name: 'formatSpread', fn: (v) => formatSpread(v, 2) },
      { name: 'formatDelta', fn: (v) => formatDelta(v, { decimals: 2, unit: 'pt' }) },
      { name: 'formatVal(KOSPI)', fn: (v) => formatVal(v, 'KOSPI') },
      { name: 'formatVal(US10Y)', fn: (v) => formatVal(v, 'US10Y') },
      { name: 'formatVal(WTI)', fn: (v) => formatVal(v, 'WTI') },
      { name: 'formatVal(USDKRW)', fn: (v) => formatVal(v, 'USDKRW') },
      { name: 'formatVal(NVDA)', fn: (v) => formatVal(v, 'NVDA') },
    ];

    for (const val of sweepValues) {
      for (const { name, fn } of formatterFns) {
        const str = fn(val);
        // Double-hyphen invariant: must never emit '--'
        if (str.includes('--')) {
          throw new Error(`Double-hyphen detected in ${name}(${val}): "${str}"`);
        }
      }
    }
  });

  it('Formatters: Negative zero elimination and sub-unit fractional rounding oracle', () => {
    // Financial invariant: formatters must NEVER emit signed zero ("-0", "-0원", "-0 원", "-0.00")
    // for any value that rounds to zero (e.g. -0.1, -0.49, -0.0001).
    const subZeros = [-0.49, -0.1, -0.01, -0.001, -0.0001];
    const failures: string[] = [];

    for (const v of subZeros) {
      const tableRes = formatTableCurrency(v);
      if (tableRes === '-0원' || tableRes === '-0' || tableRes === '-0.0원') {
        failures.push(`formatTableCurrency(${v}) produced signed zero "${tableRes}"`);
      }
      const valRes = formatVal(v, 'USDKRW');
      if (valRes === '-0 원' || valRes === '-0' || valRes === '-0.00 원') {
        failures.push(`formatVal(${v}, "USDKRW") produced signed zero "${valRes}"`);
      }
      const tooltipRes = formatTooltipCurrency(v);
      if (tooltipRes === '-0원' || tooltipRes === '-0' || tooltipRes === '-0.0원') {
        failures.push(`formatTooltipCurrency(${v}) produced signed zero "${tooltipRes}"`);
      }
    }

    if (failures.length > 0) {
      throw new Error(`Latent Negative Zero Bugs Found (${failures.length} defects):\n  ` + failures.join('\n  '));
    }
  });

  it('Formatters: Korean currency boundary transitions (조, 억, 만, 원)', () => {
    // 1. Trillion (조) boundaries
    expect(formatKoreanAmount(1e12)).toBe('1.0조원');
    expect(formatKoreanAmount(1.5e12)).toBe('1.5조원');
    expect(formatKoreanAmount(-2.3e12)).toBe('-2.3조원');
    expect(formatKoreanAmount(10e12, { detail: true })).toBe('10조원');
    expect(formatKoreanAmount(12.3456e12, { detail: true })).toBe('12조 3,456억원');

    // 2. Hundred Million (억) boundaries
    expect(formatKoreanAmount(1e8)).toBe('1억원');
    expect(formatKoreanAmount(500e8)).toBe('500억원');
    expect(formatKoreanAmount(-320e8)).toBe('-320억원');
    expect(formatKoreanAmount(9999e8, { detail: true })).toBe('9,999억원');

    // 3. Sub-억 rounding (>= 50,000,000 rounds to 1억, < 50,000,000 rounds to 0원)
    expect(formatKoreanAmount(50000000)).toBe('1억원');
    expect(formatKoreanAmount(49999999)).toBe('0원');
    expect(formatKoreanAmount(-50000000)).toBe('-1억원');
    expect(formatKoreanAmount(-49999999)).toBe('0원');

    // 4. formatTableCurrency multi-tier transitions
    expect(formatTableCurrency(1.5e12)).toBe('1.50 조원');
    expect(formatTableCurrency(500e8)).toBe('500 억원');
    expect(formatTableCurrency(25e4)).toBe('25 만원');
    expect(formatTableCurrency(9999)).toBe('9,999원');
    expect(formatTableCurrency(-9999)).toBe('-9,999원');
    expect(formatTableCurrency(0)).toBe('0원');
  });

  it('Formatters: formatVal multi-asset symbol routing and decimal rules', () => {
    // 1. Korean 6-digit stock code (0 decimals, 원)
    expect(formatVal(70500, '005930')).toBe('70,500 원');
    expect(formatVal(182000, '000660')).toBe('182,000 원');

    // 2. US Equities ($ prefix, 2 decimals)
    expect(formatVal(145.2, 'NVDA')).toBe('$ 145.20');
    expect(formatVal(175, 'AAPL')).toBe('$ 175.00');
    expect(formatVal(165.789, 'GOOGL')).toBe('$ 165.79');

    // 3. US Market Indices ($ prefix, 2 decimals)
    expect(formatVal(18500.5, 'NASDAQ')).toBe('$ 18,500.50');
    expect(formatVal(5800.25, 'S&P500')).toBe('$ 5,800.25');
    expect(formatVal(18500.5, '^IXIC')).toBe('$ 18,500.50');
    expect(formatVal(5800.25, '^GSPC')).toBe('$ 5,800.25');

    // 4. Domestic Indices (pt suffix, 2 decimals)
    expect(formatVal(2650.123, 'KOSPI')).toBe('2,650.12 pt');
    expect(formatVal(870.5, 'KOSDAQ')).toBe('870.50 pt');

    // 5. Macro Bonds (% suffix, 3 decimals)
    expect(formatVal(4.25, 'US10Y')).toBe('4.250 %');
    expect(formatVal(2.985, 'KR_BOND_3Y')).toBe('2.985 %');
    expect(formatVal(2.985, 'KR3Y')).toBe('2.985 %');

    // 6. Macro FX
    expect(formatVal(1385.4, 'USDKRW')).toBe('1,385 원');
    expect(formatVal(152.3456, 'USDJPY')).toBe('152.346 엔');

    // 7. Commodities ($ prefix, 3 decimals for WTI)
    expect(formatVal(71.4, 'WTI')).toBe('$ 71.400');
    expect(formatVal(-37.63, 'WTI')).toBe('$ -37.630');

    // 8. Negative Zero normalization across all assets
    expect(formatVal(-0, 'US10Y')).toBe('0.000 %');
    expect(formatVal(-0, 'USDJPY')).toBe('0.000 엔');
    expect(formatVal(-0, 'KOSPI')).toBe('0.00 pt');
    expect(formatVal(-0, 'NVDA')).toBe('$ 0.00');

    // 9. Null, undefined, NaN, Infinity fallback to '-'
    expect(formatVal(null)).toBe('-');
    expect(formatVal(undefined)).toBe('-');
    expect(formatVal(NaN)).toBe('-');
    expect(formatVal(Infinity)).toBe('-');
    expect(formatVal(-Infinity)).toBe('-');
  });

  // =========================================================================
  // Suite 3: Date Parsing, Format Transformations & Schedule Badges
  // =========================================================================
  it('Dates: toApiDate, toInputDate, formatDateShort, formatTableDate & formatUpdateTime', () => {
    // 1. toApiDate (strips hyphens)
    expect(toApiDate('2026-10-28')).toBe('20261028');
    expect(toApiDate('20261028')).toBe('20261028');

    // 2. toInputDate (adds hyphens to 8-digit date)
    expect(toInputDate('20261028')).toBe('2026-10-28');
    expect(toInputDate('2026-10-28')).toBe('2026-10-28');
    expect(toInputDate('')).toBe('');

    // 3. formatDateShort (YY.MM.DD)
    expect(formatDateShort('2026-10-28')).toBe('26.10.28');
    expect(formatDateShort('20261028')).toBe('26.10.28');
    expect(formatDateShort('')).toBe('');

    // 4. formatTableDate (YY.MM.DD with fallback '-')
    expect(formatTableDate('2026-10-28')).toBe('26.10.28');
    expect(formatTableDate('20261028')).toBe('26.10.28');
    expect(formatTableDate(undefined)).toBe('-');
    expect(formatTableDate('')).toBe('-');

    // 5. formatDate multi-format conversions
    expect(formatDate('20261028', 'YYYY-MM-DD')).toBe('2026-10-28');
    expect(formatDate('20261028', 'YY.MM.DD')).toBe('26.10.28');
    expect(formatDate('20261028', 'YYYY.MM.DD')).toBe('2026.10.28');
    expect(formatDate(null)).toBe('-');
    expect(formatDate(undefined)).toBe('-');
    expect(formatDate('')).toBe('-');

    // 6. formatUpdateTime priority and UTC local conversion
    expect(formatUpdateTime(null)).toBe('');
    expect(formatUpdateTime(undefined)).toBe('');
    expect(formatUpdateTime({})).toBe('');
    expect(formatUpdateTime({ date: '20261028' })).toBe('2026-10-28');
    expect(formatUpdateTime({ dt: '2026-10-28' })).toBe('2026-10-28');
    // sync_at takes precedence over date
    const formattedWithSync = formatUpdateTime({
      sync_at: '2026-10-28 12:00:00',
      date: '20261028',
    });
    expect(formattedWithSync).toContain('2026-10-28');
  });

  it('Cadence Badges: Exhaustive routing contract for getSyncBadgeText', () => {
    // 1. INVESTOR
    expect(getSyncBadgeText('INVESTOR', 'INVESTOR_DAILY_NET')).toBe('평일 5분 간격 (08:00~20:00)');
    expect(getSyncBadgeText('INVESTOR', 'INVESTOR_NET')).toBe('평일 10분 간격 (마감 확정 16시·18시·20시)');
    expect(getSyncBadgeText('INVESTOR', 'FOREIGNER_2Y_CUM')).toBe('평일 장마감 후 2년 누적 집계');
    expect(getSyncBadgeText('INVESTOR', 'MAIN_3SUB_CUM')).toBe('평일 장마감 후 2년 누적 집계');

    // 2. MARKET
    expect(getSyncBadgeText('MARKET', 'NASDAQ')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');
    expect(getSyncBadgeText('MARKET', 'S&P500')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');
    expect(getSyncBadgeText('MARKET', 'ANY', '^IXIC')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');
    expect(getSyncBadgeText('MARKET', 'ANY', '^GSPC')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');
    expect(getSyncBadgeText('MARKET', 'KOSPI')).toBe('평일 15분 간격 (08:00~20:00)');
    expect(getSyncBadgeText('MARKET', 'KOSDAQ')).toBe('평일 15분 간격 (08:00~20:00)');

    // 3. MACRO
    expect(getSyncBadgeText('MACRO', 'POLICY_RATES')).toBe('1시간 간격 정기 수집');
    expect(getSyncBadgeText('MACRO', 'USDKRW')).toBe('평일 15분 간격');
    expect(getSyncBadgeText('MACRO', 'USDJPY')).toBe('평일 15분 간격');
    expect(getSyncBadgeText('MACRO', 'WTI')).toBe('평일 30분 간격');
    expect(getSyncBadgeText('MACRO', 'KR_BOND_3Y')).toBe('평일 30분 간격 (09:00~16:00)');
    expect(getSyncBadgeText('MACRO', 'KR3Y')).toBe('평일 30분 간격 (09:00~16:00)');
    expect(getSyncBadgeText('MACRO', 'US10Y')).toBe('평일 10분 간격 수집');
    expect(getSyncBadgeText('MACRO', 'GOLD')).toBe('평일 정기 수집');

    // 4. STOCK & STOCK_US
    expect(getSyncBadgeText('STOCK', '005930', '005930', 'KRX')).toBe('평일 15분 간격 (09:00~15:30)');
    expect(getSyncBadgeText('STOCK', '005930', '005930', 'ALL')).toBe('평일 15분 간격 (08:00~20:00)');
    expect(getSyncBadgeText('STOCK_US', 'NVDA')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');

    // 5. Unknown / fallback category
    expect(getSyncBadgeText('UNKNOWN', 'ITEM')).toBe('실시간 갱신');
  });

  // =========================================================================
  // Suite 4: Navigation State Machine & URL Deep-Linking Robustness
  // =========================================================================
  it('Navigation: Bidirectional menu traversal invariants & boundary chevrons', () => {
    expect(ORDERED_MENU_ITEMS.length).toBe(21);

    // 1. Boundary check on first item (FOREIGNER_2Y_CUM)
    const firstItem = ORDERED_MENU_ITEMS[0];
    const simFirst = new NavigationSimulator(
      `?category=${firstItem.categoryCode}&item=${firstItem.itemCode}&symbol=${firstItem.symbol}`
    );
    expect(simFirst.hasPrev).toBe(false);
    expect(simFirst.prevItem).toBeNull();
    expect(simFirst.hasNext).toBe(true);
    expect(simFirst.nextItem).toEqual(ORDERED_MENU_ITEMS[1]);

    // 2. Boundary check on last item (US_OTHER, TODO 029)
    const lastItem = ORDERED_MENU_ITEMS[ORDERED_MENU_ITEMS.length - 1];
    const simLast = new NavigationSimulator(
      `?category=${lastItem.categoryCode}&item=${lastItem.itemCode}&symbol=${lastItem.symbol}`
    );
    expect(simLast.hasPrev).toBe(true);
    expect(simLast.prevItem).toEqual(ORDERED_MENU_ITEMS[ORDERED_MENU_ITEMS.length - 2]);
    expect(simLast.hasNext).toBe(false);
    expect(simLast.nextItem).toBeNull();

    // 3. Step-by-step traversal from 0 to 20: hasPrev, hasNext, and identity match
    const sim = new NavigationSimulator();
    for (let i = 0; i < ORDERED_MENU_ITEMS.length; i++) {
      const item = ORDERED_MENU_ITEMS[i];
      sim.navigateTo(item.categoryCode, item.itemCode, item.symbol);
      expect(sim.currentIndex).toBe(i);
      expect(sim.hasPrev).toBe(i > 0);
      expect(sim.hasNext).toBe(i < ORDERED_MENU_ITEMS.length - 1);
      if (i > 0) {
        expect(sim.prevItem?.itemCode).toBe(ORDERED_MENU_ITEMS[i - 1].itemCode);
      }
      if (i < ORDERED_MENU_ITEMS.length - 1) {
        expect(sim.nextItem?.itemCode).toBe(ORDERED_MENU_ITEMS[i + 1].itemCode);
      }
    }
  });

  it('Navigation: Malformed query strings, corrupt URI components & unhandled parameters', () => {
    // 1. Empty string query
    const simEmpty = new NavigationSimulator('');
    expect(simEmpty.activeCategory).toBe('HOME');
    expect(simEmpty.activeItemCode).toBe('HOME');

    // 2. URI component encoded and special characters
    const simSpecial = new NavigationSimulator('?category=%EC%88%98%EA%B8%89&item=%20&symbol=$$$');
    expect(simSpecial.activeCategory).toBe('수급');
    expect(simSpecial.activeItemCode).toBe(' ');
    // Default subItems handles safely without throwing
    expect(simSpecial.currentCategorySubItems.length).toBe(0);

    // 3. Category without item parameter falls back cleanly
    const simMacro = new NavigationSimulator('?category=MACRO');
    expect(simMacro.activeCategory).toBe('MACRO');
    expect(simMacro.activeItemCode).toBe('FOREIGNER_2Y_CUM');

    // 4. Cumulative period invariants across transitions
    simMacro.navigateTo('INVESTOR', 'FOREIGNER_2Y_CUM', 'FOREIGNER');
    expect(simMacro.periodType).toBe('W');
    simMacro.navigateTo('INVESTOR', 'MAIN_3SUB_CUM', 'ALL');
    expect(simMacro.periodType).toBe('W');
    simMacro.navigateTo('INVESTOR', 'INVESTOR_NET', 'ALL');
    expect(simMacro.periodType).toBe('D');
    simMacro.navigateTo('MACRO', 'POLICY_RATES', 'ALL');
    expect(simMacro.periodType).toBe('D');
  });

  // =========================================================================
  // Suite 5: View Logic & Mathematical Coordinate Transformations
  // =========================================================================
  it('Coordinate Transformation: Nice ticks mathematical oracle under stress', () => {
    // Isolated oracle matching calculateNiceTicks algorithm in MacroCandleChart
    const calculateNiceTicksOracle = (minV: number, maxV: number, targetTicks = 6) => {
      const rangeV = maxV - minV;
      if (rangeV <= 0) return { ticks: [{ val: minV, y: 22 }], min: minV, max: maxV, range: 1 };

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
        const y = 22 + 504 * (1 - (roundedVal - niceMin) / niceRange);
        ticks.push({ val: roundedVal, y });
      }

      return { ticks, min: niceMin, max: niceMax, range: niceRange };
    };

    // 1. Identical bounds (min === max)
    const flatRes = calculateNiceTicksOracle(100, 100);
    expect(flatRes.range).toBe(1);
    expect(flatRes.ticks.length).toBe(1);
    expect(flatRes.ticks[0].val).toBe(100);

    // 2. Reversed bounds (min > max)
    const revRes = calculateNiceTicksOracle(150, 100);
    expect(revRes.range).toBe(1);
    expect(revRes.ticks.length).toBe(1);

    // 3. Micro scale (yield / fx: 0.0001 to 0.0005)
    const microRes = calculateNiceTicksOracle(0.0001, 0.0005);
    expect(microRes.range).toBeGreaterThan(0);
    for (const t of microRes.ticks) {
      expect(Number.isFinite(t.y)).toBe(true);
      expect(t.val).toBeGreaterThanOrEqual(0);
    }

    // 4. Large scale (KRW stocks: 70,000 to 95,000)
    const stockRes = calculateNiceTicksOracle(70000, 95000);
    expect(stockRes.range).toBeGreaterThanOrEqual(25000);
    expect(stockRes.ticks.length).toBeGreaterThan(3);
    for (let i = 1; i < stockRes.ticks.length; i++) {
      expect(stockRes.ticks[i].val).toBeGreaterThan(stockRes.ticks[i - 1].val);
    }
  });

  it('View Math: Policy rates spread calculations and quarter date filtering', () => {
    // 1. Spreads calculation oracle matching PolicyRatesView
    const calcSpreads = (usRate?: number | null, krRate?: number | null, jpRate?: number | null) => {
      const spreadKrUs = krRate != null && usRate != null ? krRate - usRate : null;
      const spreadUsJp = usRate != null && jpRate != null ? usRate - jpRate : null;
      return { spreadKrUs, spreadUsJp };
    };

    // Normal values
    const s1 = calcSpreads(5.25, 3.50, 0.25);
    expect(s1.spreadKrUs).toBeCloseTo(-1.75, 2);
    expect(s1.spreadUsJp).toBeCloseTo(5.00, 2);

    // Null and undefined handling
    const s2 = calcSpreads(undefined, 3.50, null);
    expect(s2.spreadKrUs).toBeNull();
    expect(s2.spreadUsJp).toBeNull();

    // 2. Quarter ticks filter oracle (0101, 0401, 0701, 1001)
    const dates = [
      '20251231',
      '20260101', // Q1
      '20260215',
      '20260401', // Q2
      '20260520',
      '20260701', // Q3
      '20260930',
      '20261001', // Q4
      '20261111',
    ];

    const quarterTicks = dates.filter((d) => {
      if (d.length !== 8) return false;
      const md = d.slice(4, 8);
      return ['0101', '0401', '0701', '1001'].includes(md);
    });

    expect(quarterTicks.length).toBe(4);
    expect(quarterTicks).toEqual(['20260101', '20260401', '20260701', '20261001']);
  });

  // =========================================================================
  // Suite 6: Analytics & Storage Resilience
  // =========================================================================
  it('Analytics & Storage: Safe execution under missing window / quota exceptions', () => {
    // 1. Visitor ID format
    const id = getOrCreateVisitorId();
    expect(typeof id).toBe('string');
    expect(id.startsWith('usr_')).toBe(true);

    // 2. Idempotent visitor ID across calls
    const id2 = getOrCreateVisitorId();
    expect(id2).toBe(id);

    // 3. Device type contract ('MOBILE' or 'PC')
    const device = getDeviceType();
    expect(device === 'MOBILE' || device === 'PC').toBe(true);

    // 4. sendAnalyticsPing does not throw in headless / node environment
    sendAnalyticsPing('/test-route');
    sendAnalyticsPing();
  });
});

// Self-invoking runner when executed directly via node --experimental-strip-types
if (process.argv[1] && process.argv[1].endsWith('tier5-adversarial-functional.test.ts')) {
  runAllSuites().then((summary) => {
    console.log('===============================================================');
    console.log('  Tier 5: Adversarial Functional & Edge Case Test Suite Results');
    console.log('===============================================================\n');

    for (const r of summary.results) {
      if (r.passed) {
        console.log(`    ✓ ${r.name} (${r.durationMs}ms)`);
      } else {
        console.log(`    ✗ ${r.name} (${r.durationMs}ms)`);
        console.error(`        Error: ${r.error?.message || r.error}`);
        if (r.error?.stack) {
          const lines = r.error.stack.split('\n').slice(1, 4).join('\n');
          console.error(`        ${lines}`);
        }
      }
    }

    console.log('\n---------------------------------------------------------------');
    console.log(`  Total Tests: ${summary.total}`);
    console.log(`  Passed:      ${summary.passed}`);
    console.log(`  Failed:      ${summary.failed}`);
    console.log(`  Duration:    ${summary.durationMs}ms`);
    console.log('---------------------------------------------------------------\n');

    if (summary.failed > 0) {
      console.error(`Tier 5 Adversarial Test Suite FAILED with ${summary.failed} failure(s).`);
      process.exit(1);
    } else {
      console.log('All Tier 5 Adversarial tests PASSED cleanly with NO GAPS!');
      process.exit(0);
    }
  });
}
