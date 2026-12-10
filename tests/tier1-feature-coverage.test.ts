/**
 * Tier 1 - Feature Coverage Test Suite
 * Covers every feature from PROJECT.md § Feature Inventory (1-19)
 * and all 18 routes across 5 categories (HOME, INVESTOR, MACRO, MARKET, STOCK/STOCK_US).
 */

import { describe, it, expect } from './harness.ts';
import { NavigationSimulator } from './navigationSimulator.ts';
import { ORDERED_MENU_ITEMS, getSyncBadgeText, getPageBreadcrumb } from '../src/constants/menu.ts';
import { INVESTOR_FLOW_SUBJECTS, CUMULATIVE_MA_PERIOD, INDEX_LINE_COLOR, INSTITUTION_DETAIL_SUBJECTS } from '../src/constants/investor.ts';
import { isDomesticLiveHours, isLivePollingWindow, LIVE_POLL_INTERVAL_MS } from '../src/utils/intradayPolling.ts';
import { buildIndexLookup, consecutiveStreak, heatAlpha, toCsvLine, weekKey } from '../src/utils/investorHistory.ts';
import dayjs from 'dayjs';
import {
  formatYAxisCurrency,
  formatTooltipCurrency,
  formatTableCurrency,
  formatCurrencyCompact,
  formatCurrencyDetail,
  formatMacroTooltip,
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
import fs from 'node:fs';
import path from 'node:path';

describe('Tier 1: Feature Coverage & Route Contracts', () => {
  it('F1-F19: Feature inventory mapping exists in PROJECT.md', () => {
    const projectMdPath = path.resolve(process.cwd(), 'PROJECT.md');
    const content = fs.readFileSync(projectMdPath, 'utf8');

    // Verify all 19 features are declared in PROJECT.md § Feature Inventory
    const requiredFeatures = [
      'Global Token Architecture',
      'Typography Scale & Tabular Numerals',
      'Oxlint Configuration',
      'Header Component Refactor',
      'Sidebar Component Refactor',
      'MobileDock Component Refactor',
      'Choice View Redesign',
      'Summary View Redesign',
      'Sparkline Anti-Slop Cleanup',
      'DateRangeControls Refactor',
      'InvestorNetView Table Neutralization',
      'Investor Cumulative & Daily Net Neutralization',
      'PolicyRatesView Editorial Layout',
      'Market Index & Macro Indicator Views',
      'StockCandleView Alignment',
      'MacroCandleChart Polishing',
      'Auxiliary Feedback Components',
      'E2E Testing Suite (Tiers 1-4)',
      'Production E2E Verification & Adversarial Hardening',
    ];

    for (const feat of requiredFeatures) {
      expect(content).toContain(feat);
    }
  });

  it('Route Coverage: Covers all 18 routes across 5 categories', () => {
    const sim = new NavigationSimulator();

    // 1. HOME Routes (2 view modes)
    sim.navigateTo('HOME', 'HOME', 'HOME');
    expect(sim.activeCategory).toBe('HOME');
    expect(sim.activeItemCode).toBe('HOME');
    expect(sim.locationSearch).toContain('category=HOME&item=HOME');

    sim.navigateTo('HOME', 'SUMMARY', 'HOME');
    expect(sim.activeCategory).toBe('HOME');
    expect(sim.activeItemCode).toBe('SUMMARY');

    // 2. INVESTOR Routes (3 items)
    const investorItems = [
      { code: 'INVESTOR_CUM', sym: 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION', period: 'W' },
      { code: 'INVESTOR_DAILY_NET', sym: 'ALL', period: 'D' },
      { code: 'INVESTOR_NET', sym: 'ALL', period: 'D' },
    ];

    for (const item of investorItems) {
      sim.navigateTo('INVESTOR', item.code, item.sym);
      expect(sim.activeCategory).toBe('INVESTOR');
      expect(sim.activeItemCode).toBe(item.code);
      expect(sim.targetSymbol).toBe(item.sym);
      expect(sim.periodType).toBe(item.period);
      expect(sim.locationSearch).toContain(`category=INVESTOR&item=${item.code}`);
    }

    // 3. MACRO Routes (7 items)
    const macroItems = ['US10Y', 'KR_BOND_3Y', 'GOLD', 'WTI', 'USDKRW', 'USDJPY', 'POLICY_RATES'];
    for (const code of macroItems) {
      const sym = code === 'POLICY_RATES' ? 'ALL' : code;
      sim.navigateTo('MACRO', code, sym);
      expect(sim.activeCategory).toBe('MACRO');
      expect(sim.activeItemCode).toBe(code);
      expect(sim.periodType).toBe('D');
      expect(sim.locationSearch).toContain(`category=MACRO&item=${code}`);
    }

    // 4. MARKET Routes (4 items)
    const marketItems = [
      { code: 'KOSPI', sym: 'KOSPI' },
      { code: 'KOSDAQ', sym: 'KOSDAQ' },
      { code: 'NASDAQ', sym: '^IXIC' },
      { code: 'S&P500', sym: '^GSPC' },
    ];
    for (const item of marketItems) {
      sim.navigateTo('MARKET', item.code, item.sym);
      expect(sim.activeCategory).toBe('MARKET');
      expect(sim.activeItemCode).toBe(item.code);
      expect(sim.targetSymbol).toBe(item.sym);
      expect(sim.periodType).toBe('D');
    }

    // 5. STOCK Routes (3 domestic + 3 US = 6 items)
    const domesticStocks = ['005930', '000660', '035420'];
    for (const code of domesticStocks) {
      sim.navigateTo('STOCK', code, code);
      expect(sim.activeCategory).toBe('STOCK');
      expect(sim.activeItemCode).toBe(code);
      expect(sim.periodType).toBe('D');
    }

    const usStocks = ['NVDA', 'GOOGL', 'ORCL'];
    for (const code of usStocks) {
      sim.navigateTo('STOCK_US', code, code);
      expect(sim.activeCategory).toBe('STOCK_US');
      expect(sim.activeItemCode).toBe(code);
      expect(sim.periodType).toBe('D');
    }
  });

  it('Navigation Contract: Default initial state and query parameter initialization', () => {
    // Empty query defaults to HOME
    const simDefault = new NavigationSimulator('');
    expect(simDefault.activeCategory).toBe('HOME');
    expect(simDefault.activeItemCode).toBe('HOME');

    // Deep link query directly parses category, item, and symbol
    const simDeep = new NavigationSimulator('?category=MACRO&item=USDKRW&symbol=USDKRW');
    expect(simDeep.activeCategory).toBe('MACRO');
    expect(simDeep.activeItemCode).toBe('USDKRW');
    expect(simDeep.targetSymbol).toBe('USDKRW');
    expect(simDeep.periodType).toBe('D');

    // Legacy cumulative deep links (pre-merge) resolve to INVESTOR_CUM, weekly, 2 years prior by default
    for (const legacy of ['FOREIGNER_2Y_CUM', 'MAIN_3SUB_CUM']) {
      const simCum = new NavigationSimulator(`?category=INVESTOR&item=${legacy}&symbol=FOREIGNER`);
      expect(simCum.activeItemCode).toBe('INVESTOR_CUM');
      expect(simCum.targetSymbol).toBe('INVESTOR_CUM');
      expect(simCum.periodType).toBe('W');
      expect(simCum.startDate).toBe(dayjs().subtract(2, 'year').format('YYYYMMDD'));
      expect(simCum.locationSearch).toContain('item=INVESTOR_CUM');
    }
  });

  it('Menu Invariant: ORDERED_MENU_ITEMS has exactly 24 items in sequential order', () => {
    // 21번째 = 미국 증시 '다른 종목 보기' (TODO 029), 22·23번째 = 재미 '그때 샀더라면'(TODO 053)·'오늘의 투표'(TODO 055), 24번째 = '주식 기도원'(TODO 066). 차트 러너(TODO 062·064)는 꺼 둠
    expect(ORDERED_MENU_ITEMS.length).toBe(24);

    // Verify first and last items
    expect(ORDERED_MENU_ITEMS[0].itemCode).toBe('INVESTOR_CUM');
    expect(ORDERED_MENU_ITEMS[ORDERED_MENU_ITEMS.length - 1].itemCode).toBe('TEMPLE');

    // Verify sequential chevron calculation
    const sim = new NavigationSimulator('?category=INVESTOR&item=INVESTOR_CUM&symbol=FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION');
    expect(sim.currentIndex).toBe(0);
    expect(sim.hasPrev).toBe(false);
    expect(sim.hasNext).toBe(true);
    expect(sim.nextItem?.itemCode).toBe('INVESTOR_DAILY_NET');

    // ORCL 다음은 '다른 종목 보기'
    sim.navigateTo('STOCK_US', 'ORCL', 'ORCL');
    expect(sim.currentIndex).toBe(19);
    expect(sim.hasNext).toBe(true);
    expect(sim.nextItem?.itemCode).toBe('US_OTHER');

    // Check last item ('다른 종목 보기', 고른 종목은 symbol 에 시장:티커)
    sim.navigateTo('STOCK_US', 'US_OTHER', 'NASDAQ:AAPL');
    expect(sim.currentIndex).toBe(20);
    expect(sim.hasPrev).toBe(true);
    expect(sim.hasNext).toBe(true);
    expect(sim.nextItem?.itemCode).toBe('WHAT_IF');
    expect(sim.prevItem?.itemCode).toBe('ORCL');
    expect(sim.locationSearch).toContain('item=US_OTHER');
  });

  it('Investor Cumulative: merged page breadcrumb, unlocked date range, subject palette', () => {
    // One-line page title "대주제 > 소주제" (menu number stripped)
    expect(getPageBreadcrumb('INVESTOR', 'INVESTOR_CUM')).toEqual({ category: '수급 분석', item: '주체별 누적 수급' });
    expect(getPageBreadcrumb('MACRO', 'US10Y')).toEqual({ category: '거시 경제', item: '미국채 10년물 금리' });
    expect(getPageBreadcrumb('STOCK', 'UNKNOWN')).toEqual({ category: '관심 종목', item: 'UNKNOWN' });

    // Default 2Y, but presets can change the range while weekly stays fixed
    const sim = new NavigationSimulator('?category=INVESTOR&item=INVESTOR_CUM');
    expect(sim.startDate).toBe(dayjs().subtract(2, 'year').format('YYYYMMDD'));
    sim.handleQuickPeriodSelect(6, 'month');
    expect(sim.startDate).toBe(dayjs().subtract(6, 'month').format('YYYYMMDD'));
    expect(sim.periodType).toBe('W');

    // Subject palette: 외국인 노랑 · 개인 초록 · 기관 파랑 · 연기금 빨강, light/dark both defined
    expect(INVESTOR_FLOW_SUBJECTS.map((s) => s.label)).toEqual(['외국인', '개인', '기관', '연기금']);
    expect(INVESTOR_FLOW_SUBJECTS.map((s) => s.color.light)).toEqual(['#CA8A04', '#16A34A', '#2563EB', '#DC2626']);
    expect(INVESTOR_FLOW_SUBJECTS.map((s) => s.color.dark)).toEqual(['#FACC15', '#4ADE80', '#60A5FA', '#F87171']);
    expect(CUMULATIVE_MA_PERIOD).toBe(4);
  });

  it('Investor Daily Net: shared palette, index overlay color, live polling window', () => {
    // Index line color is neutral and distinct from the 4 subject colors in both themes
    const subjectColors = INVESTOR_FLOW_SUBJECTS.flatMap((s) => [s.color.light, s.color.dark]);
    expect(subjectColors.includes(INDEX_LINE_COLOR.light)).toBe(false);
    expect(subjectColors.includes(INDEX_LINE_COLOR.dark)).toBe(false);
    expect(INVESTOR_FLOW_SUBJECTS.map((s) => s.netKey)).toEqual(['foreigner_net', 'individual_net', 'institution_net', 'pension_fund_net']);

    // Auto-refresh every minute only while viewing today on a weekday 08:00~20:10
    expect(LIVE_POLL_INTERVAL_MS).toBe(60000);
    const fri = dayjs('2026-10-30T10:00:00');
    expect(isLivePollingWindow(fri, '20261030')).toBe(true);
    expect(isLivePollingWindow(fri, '20261029')).toBe(false); // past date
    expect(isLivePollingWindow(fri, undefined)).toBe(false);
    expect(isLivePollingWindow(dayjs('2026-10-30T07:59:00'), '20261030')).toBe(false);
    expect(isLivePollingWindow(dayjs('2026-10-30T08:00:00'), '20261030')).toBe(true);
    expect(isLivePollingWindow(dayjs('2026-10-30T20:10:00'), '20261030')).toBe(true);
    expect(isLivePollingWindow(dayjs('2026-10-30T20:11:00'), '20261030')).toBe(false);
    expect(isLivePollingWindow(dayjs('2026-10-31T10:00:00'), '20261031')).toBe(false); // Saturday
    // TODO 078: dt 없이 장중 시간대만 보는 판정 (지수 차트·사원 화면 자동 갱신)
    expect(isDomesticLiveHours(dayjs('2026-10-30T08:00:00'))).toBe(true);
    expect(isDomesticLiveHours(dayjs('2026-10-30T20:10:00'))).toBe(true);
    expect(isDomesticLiveHours(dayjs('2026-10-30T07:59:00'))).toBe(false);
    expect(isDomesticLiveHours(dayjs('2026-10-30T20:11:00'))).toBe(false);
    expect(isDomesticLiveHours(dayjs('2026-11-01T10:00:00'))).toBe(false); // Sunday
  });

  it('Investor Net History: renamed table-only page, 1-month default range, institution breakdown columns', () => {
    expect(getPageBreadcrumb('INVESTOR', 'INVESTOR_NET')).toEqual({ category: '수급 분석', item: '주체별 수급 이력' });

    const sim = new NavigationSimulator('?category=INVESTOR&item=INVESTOR_NET&symbol=ALL');
    expect(sim.startDate).toBe(dayjs().subtract(1, 'month').format('YYYYMMDD'));
    expect(sim.periodType).toBe('D');
    sim.navigateTo('MACRO', 'US10Y', 'US10Y');
    sim.navigateTo('INVESTOR', 'INVESTOR_NET', 'ALL');
    expect(sim.startDate).toBe(dayjs().subtract(1, 'month').format('YYYYMMDD'));

    expect(INSTITUTION_DETAIL_SUBJECTS.map((s) => s.label)).toEqual(['금융투자', '투신', '사모', '은행', '보험', '기타금융']);
  });

  it('Investor Net History: streak, index join, heatmap scale, CSV escaping', () => {
    // Streak counts same-sign values from the newest row; zero breaks it
    expect(consecutiveStreak([-3, -1, -2, 5, -1])).toEqual({ sign: -1, count: 3 });
    expect(consecutiveStreak([4, 2, 0, 1])).toEqual({ sign: 1, count: 2 });
    expect(consecutiveStreak([0, 1])).toEqual({ sign: 0, count: 0 });
    expect(consecutiveStreak([])).toEqual({ sign: 0, count: 0 });

    // Weekly join key: investor W dt (mid-week) and index W date (last trading day) map to the same Monday
    expect(weekKey('20260819')).toBe('20260817');
    expect(weekKey('20260821')).toBe('20260817');
    expect(weekKey('20260817')).toBe('20260817');

    // Index lookup: change % vs previous candle close, first candle has no change
    const candles = [
      { index_code: 'KOSPI', period_type: 'D', date: '20260826', close: 110 },
      { index_code: 'KOSPI', period_type: 'D', date: '20260825', close: 100 },
    ];
    const daily = buildIndexLookup(candles, false);
    expect(daily.get('20260825')).toEqual({ close: 100, changePct: null });
    expect(daily.get('20260826')?.changePct).toBe(10);
    expect(buildIndexLookup(candles, true).get('20260824')?.close).toBe(110);

    // Heatmap alpha grows with magnitude, capped at maxAlpha, 0 for zero values
    expect(heatAlpha(0, 100)).toBe(0);
    expect(heatAlpha(100, 100)).toBe(0.32);
    expect(heatAlpha(-25, 100)).toBe(0.16);

    // CSV escaping
    expect(toCsvLine(['a', 1, null, 'x,y', 'q"t'])).toBe('a,1,,"x,y","q""t"');
  });

  it('Sync Cadence Badges: getSyncBadgeText returns correct schedule strings', () => {
    // Investor
    expect(getSyncBadgeText('INVESTOR', 'INVESTOR_DAILY_NET')).toBe('평일 5분 간격 (08:00~20:00)');
    expect(getSyncBadgeText('INVESTOR', 'INVESTOR_NET')).toBe('평일 10분 간격 (마감 확정 16시·18시·20시)');
    expect(getSyncBadgeText('INVESTOR', 'INVESTOR_CUM')).toBe('평일 장마감 후 주봉 누적 집계');

    // Market
    expect(getSyncBadgeText('MARKET', 'NASDAQ', '^IXIC')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');
    expect(getSyncBadgeText('MARKET', 'S&P500', '^GSPC')).toBe('미국 장중 10분 간격 (한국 22:00~06:00)');
    expect(getSyncBadgeText('MARKET', 'KOSPI')).toBe('평일 1분 간격 (08:00~20:00)');
    // 필라델피아 반도체·관리자가 시장 지수에 넣은 Yahoo 지표(VIX): Yahoo 30분 배치 (TODO 031)
    expect(getSyncBadgeText('MARKET', 'SOX', 'SOX')).toBe('평일 30분 간격');
    expect(getSyncBadgeText('MARKET', 'VIX', 'VIX')).toBe('평일 30분 간격');

    // Macro
    expect(getSyncBadgeText('MACRO', 'POLICY_RATES')).toBe('1시간 간격 정기 수집');
    expect(getSyncBadgeText('MACRO', 'USDKRW')).toBe('평일 15분 간격');
    expect(getSyncBadgeText('MACRO', 'USDJPY')).toBe('평일 15분 간격');
    expect(getSyncBadgeText('MACRO', 'WTI')).toBe('평일 30분 간격');
    expect(getSyncBadgeText('MACRO', 'KR_BOND_3Y')).toBe('평일 30분 간격 (09:00~16:00)');
    expect(getSyncBadgeText('MACRO', 'US10Y')).toBe('평일 10분 간격 수집');

    // Stocks
    expect(getSyncBadgeText('STOCK', '005930', '005930', 'KRX')).toBe('평일 15분 간격 (09:00~15:30)');
    expect(getSyncBadgeText('STOCK', '005930', '005930', 'ALL')).toBe('평일 15분 간격 (08:00~20:00)');
    expect(getSyncBadgeText('STOCK_US', 'NVDA', 'NVDA')).toBe('TradingView 제공 (지연 시세)');
  });

  it('Formatters Contract: Mathematical and currency string formatting', () => {
    // 1. Y-Axis currency formatting
    expect(formatYAxisCurrency(0)).toBe('0');
    expect(formatYAxisCurrency(500000000)).toBe('5억');
    expect(formatYAxisCurrency(-1200000000000)).toBe('-1.2조');
    expect(formatYAxisCurrency(2500000000000)).toBe('2.5조');
    expect(formatYAxisCurrency(999960000000)).toBe('1.0조'); // 10,000억 rollover
    expect(formatYAxisCurrency(NaN)).toBe('0');
    expect(formatYAxisCurrency(-0)).toBe('0');

    // 2. Tooltip & Table currency formatting
    expect(formatTooltipCurrency(0)).toBe('0원');
    expect(formatTooltipCurrency(1500000000000)).toBe('1.50 조원');
    expect(formatTooltipCurrency(999960000000)).toBe('1.00 조원'); // 10,000억 rollover
    expect(formatTooltipCurrency(NaN)).toBe('0원');
    expect(formatTableCurrency(0)).toBe('0원');
    expect(formatTableCurrency(999960000000)).toBe('1.00 조원'); // 10,000억 rollover
    expect(formatTableCurrency(NaN)).toBe('0원');

    // 3. Compact currency formatting with signs
    expect(formatCurrencyCompact(0)).toBe('0원');
    expect(formatCurrencyCompact(1500000000000)).toBe('+1.5조원');
    expect(formatCurrencyCompact(-35000000000)).toBe('-350억원');
    expect(formatCurrencyCompact(999960000000)).toBe('+1.0조원');
    expect(formatCurrencyCompact(-100)).toBe('0원'); // sub-unit negative zero avoided

    // 4. Currency detail formatting (조 + 억)
    expect(formatCurrencyDetail(1250000000000)).toBe('+1조 2,500억원');
    expect(formatCurrencyDetail(-80000000000)).toBe('-800억원');
    expect(formatCurrencyDetail(1999960000000)).toBe('+2조원'); // 10,000억 rollover
    expect(formatCurrencyDetail(-100)).toBe('0원');

    // 5. Macro tooltip formatting
    expect(formatMacroTooltip(1350.5, 'USDKRW')).toBe('1,350.5 원');
    expect(formatMacroTooltip(4.238, 'US10Y')).toBe('4.238 %');
    expect(formatMacroTooltip(75.42, 'WTI')).toBe('$ 75.420 / bbl');
    expect(formatMacroTooltip(-0, 'USDKRW')).toBe('0 원');
    expect(formatMacroTooltip(-0, 'US10Y')).toBe('0.000 %');
    expect(formatMacroTooltip(NaN, 'USDKRW')).toBe('0');

    // 6. General val formatting
    expect(formatVal(null)).toBe('-');
    expect(formatVal(undefined)).toBe('-');
    expect(formatVal(NaN)).toBe('-');
    expect(formatVal(Infinity)).toBe('-');
    expect(formatVal(-0)).toBe('0');
    expect(formatVal(-0, 'KOSPI')).toBe('0.00 pt');
    expect(formatVal(-0, 'USDKRW')).toBe('0 원');
    expect(formatVal(-0, 'AAPL')).toBe('$ 0.00');
    expect(formatVal(2650.45, 'KOSPI')).toBe('2,650.45 pt');
    expect(formatVal(145.2, 'NVDA')).toBe('$ 145.20');

    // 7. Date formatting contracts
    expect(toApiDate('2026-10-28')).toBe('20261028');
    expect(toInputDate('20261028')).toBe('2026-10-28');
    expect(formatDateShort('20261028')).toBe('26.10.28');
    expect(formatTableDate('20261028')).toBe('26.10.28');
    expect(formatDate('20261028')).toBe('2026-10-28');
    expect(formatDate('20261028', 'YY.MM.DD')).toBe('26.10.28');
    expect(formatDate('20261028', 'YYYY.MM.DD')).toBe('2026.10.28');
    expect(formatDate(null)).toBe('-');

    // 8. Contract Formatter: formatNumber
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(1234.5678, 2)).toBe('1,234.57');
    expect(formatNumber(0, 2)).toBe('0.00');
    expect(formatNumber(-0, 2)).toBe('0.00');
    expect(formatNumber(-0.0001, 2)).toBe('0.00'); // sub-threshold negative zero avoided
    expect(formatNumber(null)).toBe('-');
    expect(formatNumber(Infinity)).toBe('-');

    // 9. Contract Formatter: formatKoreanAmount
    expect(formatKoreanAmount(100000000)).toBe('1억원');
    expect(formatKoreanAmount(1500000000000)).toBe('1.5조원');
    expect(formatKoreanAmount(999960000000)).toBe('1.0조원'); // rollover compact
    expect(formatKoreanAmount(999960000000, { detail: true })).toBe('1조원'); // rollover detail
    expect(formatKoreanAmount(1999960000000, { detail: true })).toBe('2조원'); // rollover detail
    expect(formatKoreanAmount(1250000000000, { detail: true })).toBe('1조 2,500억원');
    expect(formatKoreanAmount(0)).toBe('0원');
    expect(formatKoreanAmount(0, { unit: ' KRW' })).toBe('0 KRW'); // custom unit on zero
    expect(formatKoreanAmount(-100)).toBe('0원'); // sub-unit negative zero avoided
    expect(formatKoreanAmount(null)).toBe('0원');

    // 10. Contract Formatter: formatPercent
    expect(formatPercent(12.3456, 2)).toBe('12.35%');
    expect(formatPercent(12.3456, 2, true)).toBe('+12.35%');
    expect(formatPercent(-5.2, 1, true)).toBe('-5.2%');
    expect(formatPercent(0, 2, true)).toBe('0.00%');
    expect(formatPercent(-0, 2, true)).toBe('0.00%');
    expect(formatPercent(-0.0001, 2, true)).toBe('0.00%'); // sub-threshold negative zero avoided
    expect(formatPercent(null)).toBe('-');
    expect(formatPercent(Infinity)).toBe('-');

    // 11. Domain Helper: formatSpread
    expect(formatSpread(0.25, 2)).toBe('+0.25%p');
    expect(formatSpread(-0.10, 2)).toBe('-0.10%p');
    expect(formatSpread(0, 2)).toBe('0.00%p');
    expect(formatSpread(-0, 2)).toBe('0.00%p');
    expect(formatSpread(0.004, 2)).toBe('0.00%p'); // sub-threshold positive zero avoided
    expect(formatSpread(-0.004, 2)).toBe('0.00%p'); // sub-threshold negative zero avoided
    expect(formatSpread(null)).toBe('-');
    expect(formatSpread(Infinity)).toBe('-');

    // 12. Domain Helper: formatDelta
    expect(formatDelta(12.5, { decimals: 2 })).toBe('+12.50');
    expect(formatDelta(-3.2, { decimals: 2 })).toBe('-3.20');
    expect(formatDelta(0, { decimals: 2 })).toBe('0.00');
    expect(formatDelta(-0, { decimals: 2 })).toBe('0.00');
    expect(formatDelta(0.001, { decimals: 2 })).toBe('0.00'); // sub-threshold positive zero avoided
    expect(formatDelta(-0.001, { decimals: 2 })).toBe('0.00'); // sub-threshold negative zero avoided
    expect(formatDelta(1250, { decimals: 0, unit: '원' })).toBe('+1,250 원');
    expect(formatDelta(null)).toBe('-');
    expect(formatDelta(Infinity)).toBe('-');

    // 13. Update Time Formatter
    expect(formatUpdateTime(null)).toBe('');
    expect(formatUpdateTime({ date: '20261028' })).toBe('2026-10-28');
    expect(formatUpdateTime({ date: '2026-10-28' })).toBe('2026-10-28');
  });
});
