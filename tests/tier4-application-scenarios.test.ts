/**
 * Tier 4 - Real-World Application Scenarios Test Suite
 * Covers end-to-end user workflows: Morning Routine, Executive Briefing,
 * Investor Cumulative Deep Dive, and Stock Candlestick Technical Inspection.
 */

import { describe, it, expect } from './harness.ts';
import { NavigationSimulator } from './navigationSimulator.ts';
import { calcSMA, calcBollingerBands, calcIchimoku } from '../src/utils/indicators.ts';
import { getSyncBadgeText } from '../src/constants/menu.ts';
import { formatVal } from '../src/utils/formatters.ts';

describe('Tier 4: Real-World Application Scenarios', () => {
  it('Scenario 1: Full Routine Analysis Workflow (Step 1 -> Step 2 -> Step 3 -> Step 4)', () => {
    // User starts at HOME
    const sim = new NavigationSimulator('?category=HOME&item=HOME');
    expect(sim.activeCategory).toBe('HOME');
    expect(sim.activeItemCode).toBe('HOME');

    // Step 1: User launches routine from Home card -> Investor Cumulative (주체별 누적 수급)
    sim.navigateTo('INVESTOR', 'INVESTOR_CUM', 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    expect(sim.activeCategory).toBe('INVESTOR');
    expect(sim.activeItemCode).toBe('INVESTOR_CUM');
    expect(sim.periodType).toBe('W');
    expect(sim.hasPrev).toBe(false);
    expect(sim.hasNext).toBe(true);

    // Traversal through Investor steps using nextItem
    while (sim.hasNext && sim.activeCategory === 'INVESTOR') {
      const next = sim.nextItem!;
      sim.navigateTo(next.categoryCode, next.itemCode, next.symbol);
    }

    // Step 2: Now in MACRO category (US10Y)
    expect(sim.activeCategory).toBe('MACRO');
    expect(sim.activeItemCode).toBe('US10Y');
    expect(sim.periodType).toBe('D');
    expect(sim.hasPrev).toBe(true);

    // Traversal through Macro steps to Market
    while (sim.hasNext && sim.activeCategory === 'MACRO') {
      const next = sim.nextItem!;
      sim.navigateTo(next.categoryCode, next.itemCode, next.symbol);
    }

    // Step 3: Now in MARKET category (KOSPI)
    expect(sim.activeCategory).toBe('MARKET');
    expect(sim.activeItemCode).toBe('KOSPI');
    expect(sim.hasPrev).toBe(true);

    // Traversal through Market steps to Stock
    while (sim.hasNext && sim.activeCategory === 'MARKET') {
      const next = sim.nextItem!;
      sim.navigateTo(next.categoryCode, next.itemCode, next.symbol);
    }

    // Step 4: Now in STOCK category (Samsung Electronics: 005930)
    expect(sim.activeCategory).toBe('STOCK');
    expect(sim.activeItemCode).toBe('005930');
    expect(sim.targetSymbol).toBe('005930');
    expect(sim.hasPrev).toBe(true);
  });

  it('Scenario 2: Executive Briefing Review Workflow', () => {
    const sim = new NavigationSimulator('?category=HOME&item=HOME');

    // 1. User selects "일일 브리핑 요약"
    sim.navigateTo('HOME', 'SUMMARY', 'HOME');
    expect(sim.activeCategory).toBe('HOME');
    expect(sim.activeItemCode).toBe('SUMMARY');

    // 2. User drills down into Policy Rates comparison
    sim.navigateTo('MACRO', 'POLICY_RATES', 'ALL');
    expect(sim.activeCategory).toBe('MACRO');
    expect(sim.activeItemCode).toBe('POLICY_RATES');
    expect(getSyncBadgeText('MACRO', 'POLICY_RATES')).toBe('1시간 간격 정기 수집');

    // 3. User clicks Header Brand Text Mark ("onGoHome")
    sim.navigateTo('HOME', 'HOME', 'HOME');
    expect(sim.activeCategory).toBe('HOME');
    expect(sim.activeItemCode).toBe('HOME');
    expect(sim.locationSearch).toContain('category=HOME&item=HOME');
  });

  it('Scenario 3: Investor Cumulative Inspection & Cadence Verification', () => {
    const sim = new NavigationSimulator('?category=INVESTOR&item=INVESTOR_CUM&symbol=FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    expect(sim.periodType).toBe('W');

    // Cadence badge check
    expect(getSyncBadgeText(sim.activeCategory, sim.activeItemCode)).toBe('평일 장마감 후 주봉 누적 집계');

    // Adjust date preset to 1 year
    sim.handleQuickPeriodSelect(1, 'year');
    expect(sim.periodType).toBe('W'); // Weekly lock holds

    // Restore to 2 years preset
    sim.handleQuickPeriodSelect(2, 'year');
    expect(sim.periodType).toBe('W');
  });

  it('Scenario 4: Stock Candlestick Technical Indicators & Warm-up Buffer', () => {
    // 1. Inspect Korean Stock (005930)
    const sim = new NavigationSimulator('?category=STOCK&item=005930&symbol=005930');
    expect(formatVal(72000, '005930')).toBe('72,000 원');

    // 2. Switch to US Stock (NVDA)
    sim.navigateTo('STOCK_US', 'NVDA', 'NVDA');
    expect(formatVal(142.5, 'NVDA')).toBe('$ 142.50');
    expect(getSyncBadgeText('STOCK_US', 'NVDA')).toBe('TradingView 제공 (지연 시세)');

    // 3. Technical Indicator Mathematics with 1-Year Warm-Up Buffer (250 trading days)
    // Generate simulated 250 days of candle data
    const mockCandles = Array.from({ length: 250 }, (_, i) => {
      const base = 100 + i * 0.2;
      return {
        date: `2025${String(i).padStart(4, '0')}`,
        open: base,
        high: base + 2,
        low: base - 2,
        close: base + 0.5,
        value: base + 0.5,
      };
    });

    // SMA 20
    const ma20 = calcSMA(mockCandles, 20);
    expect(ma20.length).toBe(250);
    expect(ma20[18]).toBeNull(); // Day 19 has null MA20
    expect(ma20[19]).not.toBeNull(); // Day 20 has valid MA20

    // Bollinger Bands
    const bb = calcBollingerBands(mockCandles, ma20);
    expect(bb.length).toBe(250);
    expect(bb[19]).not.toBeNull();
    const bbItem = bb[19]!;
    expect(bbItem.upper).toBeGreaterThan(bbItem.mid);
    expect(bbItem.lower).toBeLessThan(bbItem.mid);

    // Ichimoku Cloud (9/26/52 with futureOffset = 26)
    const ichimoku = calcIchimoku(mockCandles, 26);
    expect(ichimoku.length).toBe(250 + 26);
    // Span B requires at least 52 periods
    expect(ichimoku[26 + 50].spanB).toBeNull();
    expect(ichimoku[26 + 51].spanB).not.toBeNull();
  });
});
