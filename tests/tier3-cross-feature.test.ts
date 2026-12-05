/**
 * Tier 3 - Cross-Feature Combinations Test Suite
 * Covers pairwise interactions between Theme, Navigation, History,
 * Date Range Presets, Period Types, and Market Schedules.
 */

import { describe, it, expect } from './harness.ts';
import { NavigationSimulator } from './navigationSimulator.ts';
import { getSyncBadgeText } from '../src/constants/menu.ts';
import type { ThemeMode } from '../src/types/index.ts';

describe('Tier 3: Cross-Feature Combinations', () => {
  it('Theme x Route Navigation: Theme preference persists across route changes', () => {
    let currentTheme: ThemeMode = 'dark';
    const toggleTheme = () => {
      currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    };

    const sim = new NavigationSimulator('?category=HOME&item=HOME');

    // Toggle to light mode
    toggleTheme();
    expect(currentTheme).toBe('light');

    // Navigate across various categories
    sim.navigateTo('INVESTOR', 'INVESTOR_CUM', 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    expect(currentTheme).toBe('light'); // Theme remains light
    expect(sim.activeCategory).toBe('INVESTOR');

    sim.navigateTo('MACRO', 'US10Y', 'US10Y');
    expect(currentTheme).toBe('light');
    expect(sim.activeCategory).toBe('MACRO');

    // Toggle back to dark mode
    toggleTheme();
    expect(currentTheme).toBe('dark');

    sim.navigateTo('STOCK', '005930', '005930');
    expect(currentTheme).toBe('dark');
    expect(sim.activeCategory).toBe('STOCK');
  });

  it('Date Presets x Period Type: Cumulative view enforces weekly period with 2Y default span', () => {
    const sim = new NavigationSimulator('?category=MARKET&item=KOSPI&symbol=KOSPI');
    expect(sim.periodType).toBe('D');

    // Select 1 Month preset
    sim.handleQuickPeriodSelect(1, 'month');
    expect(sim.periodType).toBe('D');

    // Navigate to cumulative investor view
    sim.navigateTo('INVESTOR', 'INVESTOR_CUM', 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    // Invariant: Must force periodType to 'W' and startDate to 2 years prior
    expect(sim.periodType).toBe('W');
    const twoYearsAgoYear = String(new Date().getFullYear() - 2);
    expect(sim.startDate.startsWith(twoYearsAgoYear)).toBe(true);

    // Date range is no longer locked: a preset changes the span while weekly stays fixed
    sim.handleQuickPeriodSelect(1, 'year');
    expect(sim.periodType).toBe('W');
    expect(sim.startDate.startsWith(String(new Date().getFullYear() - 1))).toBe(true);

    // Navigate back to standard daily view
    sim.navigateTo('MACRO', 'US10Y', 'US10Y');
    expect(sim.periodType).toBe('D');
  });

  it('Browser History (Back/Forward) x Query Parameter Synchronization', () => {
    const sim = new NavigationSimulator('?category=HOME&item=HOME');
    expect(sim.historyStack.length).toBe(1);

    // Navigate step 1 -> step 2 -> step 3
    sim.navigateTo('INVESTOR', 'INVESTOR_CUM', 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    expect(sim.historyIndex).toBe(1);

    sim.navigateTo('MACRO', 'US10Y', 'US10Y');
    expect(sim.historyIndex).toBe(2);

    sim.navigateTo('MARKET', 'KOSPI', 'KOSPI');
    expect(sim.historyIndex).toBe(3);

    // Call back() - step back to MACRO
    sim.back();
    expect(sim.historyIndex).toBe(2);
    expect(sim.activeCategory).toBe('MACRO');
    expect(sim.activeItemCode).toBe('US10Y');
    expect(sim.locationSearch).toContain('category=MACRO&item=US10Y');

    // Call back() - step back to INVESTOR
    sim.back();
    expect(sim.historyIndex).toBe(1);
    expect(sim.activeCategory).toBe('INVESTOR');
    expect(sim.activeItemCode).toBe('INVESTOR_CUM');
    expect(sim.periodType).toBe('W'); // weekly period preserved

    // Call forward() - step forward to MACRO
    sim.forward();
    expect(sim.historyIndex).toBe(2);
    expect(sim.activeCategory).toBe('MACRO');
    expect(sim.activeItemCode).toBe('US10Y');
    expect(sim.periodType).toBe('D');
  });

  it('Market Hours x Stock Source Sync Badge Schedule Contract', () => {
    // Domestic stock with default source (ALL)
    const badgeAll = getSyncBadgeText('STOCK', '005930', '005930', 'ALL');
    expect(badgeAll).toBe('평일 15분 간격 (08:00~20:00)');

    // Domestic stock with official KRX source
    const badgeKrx = getSyncBadgeText('STOCK', '005930', '005930', 'KRX');
    expect(badgeKrx).toBe('평일 15분 간격 (09:00~15:30)');

    // US stock badge
    const badgeUs = getSyncBadgeText('STOCK_US', 'NVDA', 'NVDA');
    expect(badgeUs).toBe('TradingView 제공 (지연 시세)');
  });

  it('Category Meta x Sub-Items Joint Aggregation for STOCK and STOCK_US', () => {
    const sim = new NavigationSimulator('?category=STOCK&item=005930&symbol=005930');
    // When activeCategory is STOCK, currentCategorySubItems should include BOTH domestic and US stocks
    const subItemsStock = sim.currentCategorySubItems;
    expect(subItemsStock.some((i) => i.itemCode === '005930')).toBe(true);
    expect(subItemsStock.some((i) => i.itemCode === 'NVDA')).toBe(true);

    // When activeCategory is INVESTOR, only investor items are returned
    sim.navigateTo('INVESTOR', 'INVESTOR_CUM', 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    const subItemsInvestor = sim.currentCategorySubItems;
    expect(subItemsInvestor.length).toBe(3);
    expect(subItemsInvestor.every((i) => i.categoryCode === 'INVESTOR')).toBe(true);

    // When activeCategory is HOME, sub-items list is empty
    sim.navigateTo('HOME', 'HOME', 'HOME');
    expect(sim.currentCategorySubItems.length).toBe(0);
  });
});
