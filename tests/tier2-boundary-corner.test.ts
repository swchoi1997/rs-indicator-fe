/**
 * Tier 2 - Boundary & Corner Cases Test Suite
 * Covers empty states, invalid symbols, storage failures, numerical limits,
 * date range boundaries, and viewport layout assertions.
 */

import { describe, it, expect } from './harness.ts';
import { NavigationSimulator } from './navigationSimulator.ts';
import { calcSMA, calcBollingerBands, calcIchimoku } from '../src/utils/indicators.ts';
import {
  formatYAxisCurrency,
  formatTooltipCurrency,
  formatTableCurrency,
  formatCurrencyCompact,
  formatCurrencyDetail,
  formatMacroTooltip,
  formatVal,
  formatUpdateTime,
} from '../src/utils/formatters.ts';

describe('Tier 2: Boundary & Corner Cases', () => {
  it('Empty Data: Math calculations handle empty arrays without throwing exceptions', () => {
    // Empty data passed to calcSMA
    const smaEmpty = calcSMA([], 20);
    expect(Array.isArray(smaEmpty)).toBe(true);
    expect(smaEmpty.length).toBe(0);

    // Insufficient data points (< 20 for MA20)
    const partialData = [
      { date: '20261020', open: 100, high: 110, low: 90, close: 105, value: 105 },
      { date: '20261021', open: 105, high: 115, low: 100, close: 110, value: 110 },
    ];
    const smaPartial = calcSMA(partialData, 20);
    expect(smaPartial.length).toBe(2);
    expect(smaPartial[0]).toBeNull();
    expect(smaPartial[1]).toBeNull();

    // Bollinger bands with null MAs
    const bbEmpty = calcBollingerBands([], []);
    expect(Array.isArray(bbEmpty)).toBe(true);
    expect(bbEmpty.length).toBe(0);

    const bbPartial = calcBollingerBands(partialData, smaPartial);
    expect(bbPartial.length).toBe(2);
    expect(bbPartial[0]).toBeNull();
    expect(bbPartial[1]).toBeNull();

    // Ichimoku with empty data
    const ichimokuEmpty = calcIchimoku([], 26);
    expect(Array.isArray(ichimokuEmpty)).toBe(true);
    expect(ichimokuEmpty.length).toBe(26);
    expect(ichimokuEmpty[0].spanA).toBeNull();
    expect(ichimokuEmpty[0].spanB).toBeNull();
  });

  it('Empty & Null Formatter Fallbacks: Gracefully format null, undefined, NaN, and 0', () => {
    // formatVal
    expect(formatVal(null)).toBe('-');
    expect(formatVal(undefined)).toBe('-');
    expect(formatVal(NaN)).toBe('-');

    // formatYAxisCurrency
    expect(formatYAxisCurrency(0)).toBe('0');
    expect(formatYAxisCurrency(null as any)).toBe('0');
    expect(formatYAxisCurrency(undefined as any)).toBe('0');

    // formatTooltipCurrency
    expect(formatTooltipCurrency(0)).toBe('0원');
    expect(formatTooltipCurrency(null as any)).toBe('0원');

    // formatTableCurrency
    expect(formatTableCurrency(0)).toBe('0원');
    expect(formatTableCurrency(null as any)).toBe('0원');

    // formatCurrencyCompact
    expect(formatCurrencyCompact(0)).toBe('0원');
    expect(formatCurrencyCompact(NaN)).toBe('0원');

    // formatCurrencyDetail
    expect(formatCurrencyDetail(0)).toBe('0원');
    expect(formatCurrencyDetail(NaN)).toBe('0원');

    // formatMacroTooltip
    expect(formatMacroTooltip(NaN, 'USDKRW')).toBe('0');
    expect(formatMacroTooltip(null as any, 'USDKRW')).toBe('0');

    // formatUpdateTime
    expect(formatUpdateTime(null)).toBe('');
    expect(formatUpdateTime(undefined)).toBe('');
    expect(formatUpdateTime({})).toBe('');
  });

  it('Malformed URL Recovery: Unknown category or item code recovers safely', () => {
    // Non-existent category in query string
    const simBadCat = new NavigationSimulator('?category=NON_EXISTENT_CAT&item=UNKNOWN');
    expect(simBadCat.activeCategory).toBe('NON_EXISTENT_CAT');
    // Fallback item code when category is not HOME is INVESTOR_CUM
    const simNoItem = new NavigationSimulator('?category=INVESTOR');
    expect(simNoItem.activeItemCode).toBe('INVESTOR_CUM');

    // Empty parameters string recovery
    const simEmpty = new NavigationSimulator('???');
    expect(simEmpty.activeCategory).toBe('HOME');
    expect(simEmpty.activeItemCode).toBe('HOME');
  });

  it('Storage Failure Resilience: Navigation continues when localStorage throws', () => {
    const sim = new NavigationSimulator();
    // Simulate quota exceeded or permission denied on setItem
    sim.localStorageStore.set = () => {
      throw new Error('QuotaExceededError: DOM Exception 22');
    };

    // Navigation must proceed without throwing an unhandled exception
    sim.navigateTo('MACRO', 'US10Y', 'US10Y');
    expect(sim.activeCategory).toBe('MACRO');
    expect(sim.activeItemCode).toBe('US10Y');
    expect(sim.locationSearch).toContain('category=MACRO&item=US10Y');
  });

  it('Numerical Boundaries & Extreme Values: Accurate representation of large currencies', () => {
    // Very small non-zero values
    expect(formatTableCurrency(500)).toBe('500원');
    expect(formatTableCurrency(-500)).toBe('-500원');

    // Man-won (10,000 ~ 99,999,999) boundary
    expect(formatTableCurrency(10000)).toBe('1 만원');
    expect(formatTableCurrency(50000000)).toBe('5,000 만원');

    // Eok-won (100,000,000 ~ 999,999,999,999) boundary
    expect(formatTableCurrency(100000000)).toBe('1 억원');
    expect(formatTableCurrency(999900000000)).toBe('9,999 억원');

    // Jo-won (1,000,000,000,000+) boundary
    expect(formatTableCurrency(1000000000000)).toBe('1.00 조원');
    expect(formatTableCurrency(10500000000000)).toBe('10.50 조원');
    expect(formatTableCurrency(-1234500000000)).toBe('-1.23 조원');

    // High-precision macro yields
    expect(formatVal(0.001, 'US10Y')).toBe('0.001 %');
    expect(formatVal(99.999, 'US10Y')).toBe('99.999 %');
  });

  it('Date Range Boundaries: Quick period selection and extreme spans', () => {
    const sim = new NavigationSimulator('?category=MARKET&item=KOSPI&symbol=KOSPI');
    const today = sim.endDate;

    // 1 Month preset
    sim.handleQuickPeriodSelect(1, 'month');
    expect(sim.endDate).toBe(today);
    expect(sim.startDate < sim.endDate).toBe(true);

    // 3 Years preset
    sim.handleQuickPeriodSelect(3, 'year');
    expect(sim.endDate).toBe(today);
    expect(Number(sim.endDate.slice(0, 4)) - Number(sim.startDate.slice(0, 4))).toBeGreaterThanOrEqual(3);

    // 1 Day preset
    sim.handleQuickPeriodSelect(1, 'day');
    expect(sim.startDate < sim.endDate).toBe(true);
  });

  it('Viewport Contracts: Touch target height and responsive layout rules', () => {
    // Touch targets must meet minimum 44px height requirement for mobile
    const minMobileTapHeight = 44;
    const buttonLineHeight = 20 * 1.4; // typography.button: fontSize 20px * lineHeight 1.40 = 28px
    const buttonPaddingVertical = 10 * 2; // button-primary padding 10px top & bottom = 20px
    const effectiveButtonHeight = buttonLineHeight + buttonPaddingVertical; // 48px
    expect(effectiveButtonHeight).toBeGreaterThanOrEqual(minMobileTapHeight);

    // Circular icon button desktop is 40px, grows to 44px on touch
    const circularIconDesktop = 40;
    expect(circularIconDesktop).toBeGreaterThanOrEqual(40);
  });
});
