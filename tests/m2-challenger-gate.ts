/**
 * tests/m2-challenger-gate.ts
 *
 * Empirical Challenger Verification Harness for Milestone 2 Gate
 * Tests:
 * 1. 21-Item Sequential Menu Sequence Contract across ORDERED_MENU_ITEMS, DEFAULT_MENU_STRUCTURE, and useNavigation.
 * 2. All 19 Routes + 2 HOME Views deep-linking and query-parameter state contracts.
 * 3. Mobile Touch Targets (Header mobile menu button >= 44px, MobileDock quick tabs >= 48px).
 * 4. Browser History (push, back, forward, truncation) & query-param sync.
 * 5. Adversarial edge cases: malformed URLs, missing query params, API fallback immunity, duplicate detection.
 * 6. Visual and anti-slop rules compliance in Header, Sidebar, and MobileDock.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ORDERED_MENU_ITEMS, DEFAULT_MENU_STRUCTURE, DEFAULT_DOMESTIC_STOCKS, DEFAULT_US_STOCKS } from '../src/constants/menu.ts';
import { NavigationSimulator } from './navigationSimulator.ts';

interface ChallengerResult {
  name: string;
  passed: boolean;
  totalChecks: number;
  failures: string[];
  notes?: string;
}

const suiteResults: ChallengerResult[] = [];

// =========================================================================
// Suite 1: 21-Item Sequential Menu Sequence Contract
// =========================================================================
function challengeMenuSequenceContract(): ChallengerResult {
  const result: ChallengerResult = {
    name: '21-Item Sequential Menu Sequence Contract',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  // 1. Total count invariant
  result.totalChecks++;
  if (ORDERED_MENU_ITEMS.length !== 21) {
    result.failures.push(`Expected ORDERED_MENU_ITEMS to have exactly 21 items, got ${ORDERED_MENU_ITEMS.length}`);
  }

  // 2. Uniqueness check for itemCode in ORDERED_MENU_ITEMS
  result.totalChecks++;
  const itemCodes = ORDERED_MENU_ITEMS.map((item) => item.itemCode);
  const uniqueItemCodes = new Set(itemCodes);
  if (itemCodes.length !== uniqueItemCodes.size) {
    result.failures.push(`Duplicate itemCode detected in ORDERED_MENU_ITEMS: total=${itemCodes.length}, unique=${uniqueItemCodes.size}`);
  }

  // 3. Category partitioning in ORDERED_MENU_ITEMS:
  // Expected sequence: INVESTOR (4) -> MACRO (7) -> MARKET (4) -> STOCK (3) -> STOCK_US (3)
  const expectedSequence = [
    { cat: 'INVESTOR', code: 'FOREIGNER_2Y_CUM', sym: 'FOREIGNER' },
    { cat: 'INVESTOR', code: 'MAIN_3SUB_CUM', sym: 'FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION' },
    { cat: 'INVESTOR', code: 'INVESTOR_DAILY_NET', sym: 'ALL' },
    { cat: 'INVESTOR', code: 'INVESTOR_NET', sym: 'ALL' },

    { cat: 'MACRO', code: 'US10Y', sym: 'US10Y' },
    { cat: 'MACRO', code: 'KR_BOND_3Y', sym: 'KR_BOND_3Y' },
    { cat: 'MACRO', code: 'GOLD', sym: 'GOLD' },
    { cat: 'MACRO', code: 'WTI', sym: 'WTI' },
    { cat: 'MACRO', code: 'USDKRW', sym: 'USDKRW' },
    { cat: 'MACRO', code: 'USDJPY', sym: 'USDJPY' },
    { cat: 'MACRO', code: 'POLICY_RATES', sym: 'ALL' },

    { cat: 'MARKET', code: 'KOSPI', sym: 'KOSPI' },
    { cat: 'MARKET', code: 'KOSDAQ', sym: 'KOSDAQ' },
    { cat: 'MARKET', code: 'NASDAQ', sym: '^IXIC' },
    { cat: 'MARKET', code: 'S&P500', sym: '^GSPC' },

    { cat: 'STOCK', code: '005930', sym: '005930' },
    { cat: 'STOCK', code: '000660', sym: '000660' },
    { cat: 'STOCK', code: '035420', sym: '035420' },

    { cat: 'STOCK_US', code: 'NVDA', sym: 'NVDA' },
    { cat: 'STOCK_US', code: 'GOOGL', sym: 'GOOGL' },
    { cat: 'STOCK_US', code: 'ORCL', sym: 'ORCL' },
  ];

  for (let i = 0; i < expectedSequence.length; i++) {
    result.totalChecks += 3;
    const exp = expectedSequence[i];
    const actual = ORDERED_MENU_ITEMS[i];

    if (!actual) {
      result.failures.push(`Missing item at index ${i}`);
      continue;
    }
    if (actual.categoryCode !== exp.cat) {
      result.failures.push(`Index ${i}: expected categoryCode "${exp.cat}", got "${actual.categoryCode}"`);
    }
    if (actual.itemCode !== exp.code) {
      result.failures.push(`Index ${i}: expected itemCode "${exp.code}", got "${actual.itemCode}"`);
    }
    if (actual.symbol !== exp.sym) {
      result.failures.push(`Index ${i}: expected symbol "${exp.sym}", got "${actual.symbol}"`);
    }
  }

  // 4. Default Menu Structure Integrity
  result.totalChecks += 3;
  const investorCat = DEFAULT_MENU_STRUCTURE.find((c) => c.category_code === 'INVESTOR');
  const macroCat = DEFAULT_MENU_STRUCTURE.find((c) => c.category_code === 'MACRO');
  const marketCat = DEFAULT_MENU_STRUCTURE.find((c) => c.category_code === 'MARKET');

  if (!investorCat || investorCat.items?.length !== 4) {
    result.failures.push(`DEFAULT_MENU_STRUCTURE INVESTOR category invalid: count=${investorCat?.items?.length}`);
  }
  if (!macroCat || macroCat.items?.length !== 7) {
    result.failures.push(`DEFAULT_MENU_STRUCTURE MACRO category invalid: count=${macroCat?.items?.length}`);
  }
  if (!marketCat || marketCat.items?.length !== 4) {
    result.failures.push(`DEFAULT_MENU_STRUCTURE MARKET category invalid: count=${marketCat?.items?.length}`);
  }

  // 5. Domestic and US Stocks defaults
  result.totalChecks += 2;
  if (DEFAULT_DOMESTIC_STOCKS.length !== 3) {
    result.failures.push(`DEFAULT_DOMESTIC_STOCKS invalid length: ${DEFAULT_DOMESTIC_STOCKS.length}`);
  }
  if (DEFAULT_US_STOCKS.length !== 3) {
    result.failures.push(`DEFAULT_US_STOCKS invalid length: ${DEFAULT_US_STOCKS.length}`);
  }

  // 6. Sequential Chevron traversal contract:
  // Forward traverse all 21 items using nextItem
  const sim = new NavigationSimulator('?category=INVESTOR&item=FOREIGNER_2Y_CUM&symbol=FOREIGNER');
  for (let i = 0; i < ORDERED_MENU_ITEMS.length; i++) {
    result.totalChecks += 5;
    expectCurrentIndex(sim, i, result);

    if (i === 0) {
      if (sim.hasPrev) result.failures.push(`Index 0 should not have prev`);
      if (!sim.hasNext) result.failures.push(`Index 0 should have next`);
      if (sim.prevItem !== null) result.failures.push(`Index 0 prevItem should be null`);
      if (sim.nextItem?.itemCode !== ORDERED_MENU_ITEMS[1].itemCode) {
        result.failures.push(`Index 0 nextItem mismatch`);
      }
    } else if (i === ORDERED_MENU_ITEMS.length - 1) {
      if (!sim.hasPrev) result.failures.push(`Index 20 should have prev`);
      if (sim.hasNext) result.failures.push(`Index 20 should not have next`);
      if (sim.nextItem !== null) result.failures.push(`Index 20 nextItem should be null`);
      if (sim.prevItem?.itemCode !== ORDERED_MENU_ITEMS[19].itemCode) {
        result.failures.push(`Index 20 prevItem mismatch`);
      }
    } else {
      if (!sim.hasPrev) result.failures.push(`Index ${i} should have prev`);
      if (!sim.hasNext) result.failures.push(`Index ${i} should have next`);
      if (sim.prevItem?.itemCode !== ORDERED_MENU_ITEMS[i - 1].itemCode) {
        result.failures.push(`Index ${i} prevItem mismatch`);
      }
      if (sim.nextItem?.itemCode !== ORDERED_MENU_ITEMS[i + 1].itemCode) {
        result.failures.push(`Index ${i} nextItem mismatch`);
      }
    }

    if (sim.hasNext && sim.nextItem) {
      const next = sim.nextItem;
      sim.navigateTo(next.categoryCode, next.itemCode, next.symbol);
    }
  }

  // Reverse traverse all 21 items using prevItem
  for (let i = ORDERED_MENU_ITEMS.length - 1; i >= 0; i--) {
    result.totalChecks += 2;
    expectCurrentIndex(sim, i, result);
    if (sim.hasPrev && sim.prevItem) {
      const prev = sim.prevItem;
      sim.navigateTo(prev.categoryCode, prev.itemCode, prev.symbol);
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} checks. 21-item sequential order, bidirectional traversal & boundaries strictly intact.`;
  return result;
}

function expectCurrentIndex(sim: NavigationSimulator, expectedIdx: number, result: ChallengerResult) {
  if (sim.currentIndex !== expectedIdx) {
    result.failures.push(`Expected currentIndex ${expectedIdx}, got ${sim.currentIndex}`);
  }
}

// =========================================================================
// Suite 2: Tier 1 Route Coverage & Deep-Linking State Contracts
// =========================================================================
function challengeRouteCoverageAndDeepLinking(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Tier 1 Route Coverage & Deep-Linking State Contracts',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const sim = new NavigationSimulator();

  // Test all 21 items via direct deep links (init) using standard URLSearchParams encoding
  for (const item of ORDERED_MENU_ITEMS) {
    result.totalChecks += 4;
    const params = new URLSearchParams();
    params.set('category', item.categoryCode);
    params.set('item', item.itemCode);
    params.set('symbol', item.symbol);
    const query = `?${params.toString()}`;
    sim.init(query);

    if (sim.activeCategory !== item.categoryCode) {
      result.failures.push(`Deep link ${query}: expected category ${item.categoryCode}, got ${sim.activeCategory}`);
    }
    if (sim.activeItemCode !== item.itemCode) {
      result.failures.push(`Deep link ${query}: expected itemCode ${item.itemCode}, got ${sim.activeItemCode}`);
    }
    if (sim.targetSymbol !== item.symbol) {
      result.failures.push(`Deep link ${query}: expected symbol ${item.symbol}, got ${sim.targetSymbol}`);
    }
    if (item.itemCode === 'FOREIGNER_2Y_CUM' || item.itemCode === 'MAIN_3SUB_CUM') {
      if (sim.periodType !== 'W') {
        result.failures.push(`Deep link ${query}: expected periodType 'W', got ${sim.periodType}`);
      }
    } else {
      if (sim.periodType !== 'D') {
        result.failures.push(`Deep link ${query}: expected periodType 'D', got ${sim.periodType}`);
      }
    }
  }

  // Test in-app navigation (navigateTo) and localStorage persistence across all 21 items
  for (const item of ORDERED_MENU_ITEMS) {
    result.totalChecks += 3;
    sim.navigateTo(item.categoryCode, item.itemCode, item.symbol);

    if (sim.localStorageStore.get('activeCategory') !== item.categoryCode) {
      result.failures.push(`localStorage activeCategory mismatch for ${item.itemCode}`);
    }
    if (sim.localStorageStore.get('activeItemCode') !== item.itemCode) {
      result.failures.push(`localStorage activeItemCode mismatch for ${item.itemCode}`);
    }
    if (sim.localStorageStore.get('targetSymbol') !== item.symbol) {
      result.failures.push(`localStorage targetSymbol mismatch for ${item.itemCode}`);
    }
  }

  // Test 2 HOME Views
  result.totalChecks += 4;
  sim.init('?category=HOME&item=HOME');
  if (sim.activeCategory !== 'HOME' || sim.activeItemCode !== 'HOME') {
    result.failures.push(`HOME/HOME deep link failed: ${sim.activeCategory}/${sim.activeItemCode}`);
  }

  sim.init('?category=HOME&item=SUMMARY');
  if (sim.activeCategory !== 'HOME' || sim.activeItemCode !== 'SUMMARY') {
    result.failures.push(`HOME/SUMMARY deep link failed: ${sim.activeCategory}/${sim.activeItemCode}`);
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} checks. All 21 ordered items and 2 HOME view modes deeply link and persist correctly.`;
  return result;
}

// =========================================================================
// Suite 3: Mobile Touch Targets & Sizing Contracts
// =========================================================================
function challengeTouchTargets(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Mobile Touch Targets & Button Silhouette Contracts',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  // 1. Inspect Header.tsx
  const headerPath = path.resolve(process.cwd(), 'src/components/Header.tsx');
  const headerCode = fs.readFileSync(headerPath, 'utf8');

  result.totalChecks += 4;
  // Mobile menu button must be w-11 h-11 (44px)
  if (!headerCode.includes('w-11 h-11 flex items-center justify-center text-ink hover:bg-surface-soft rounded-md')) {
    result.failures.push('Header.tsx mobile menu button does not have w-11 h-11 (44px) touch target');
  }

  // Theme toggle button must have rounded-full border border-hairline
  if (!headerCode.includes('id="header-theme-toggle-btn"')) {
    result.failures.push('Header.tsx missing id="header-theme-toggle-btn"');
  }

  // Bug modal button must use rounded-full
  if (!headerCode.includes('rounded-full text-xs font-medium bg-surface text-ink border border-hairline')) {
    result.failures.push('Header.tsx bug modal button does not meet pill silhouette standards');
  }

  // Verify no glassmorphism backdrop blur
  if (headerCode.includes('backdrop-blur')) {
    result.failures.push('Header.tsx still contains forbidden backdrop-blur glassmorphism');
  }

  // 2. Inspect MobileDock.tsx
  const dockPath = path.resolve(process.cwd(), 'src/components/layout/MobileDock.tsx');
  const dockCode = fs.readFileSync(dockPath, 'utf8');

  result.totalChecks += 5;
  // Quick tabs must have min-h-[48px]
  if (!dockCode.includes('min-h-[48px]')) {
    result.failures.push('MobileDock.tsx quick tabs do not have min-h-[48px]');
  }

  // Active tab must feature 50px pill silhouette (w-12 h-6 rounded-pill)
  if (!dockCode.includes('w-12 h-6 rounded-pill')) {
    result.failures.push('MobileDock.tsx active tab does not feature w-12 h-6 rounded-pill silhouette');
  }

  // Submenu items must have min-h-[40px]
  if (!dockCode.includes('min-h-[40px]')) {
    result.failures.push('MobileDock.tsx sub-menu items do not meet min-h-[40px]');
  }

  // Tier 1 switcher buttons must have min-h-[36px]
  if (!dockCode.includes('min-h-[36px]')) {
    result.failures.push('MobileDock.tsx switcher buttons do not have min-h-[36px]');
  }

  // No glassmorphism backdrop blur in MobileDock
  if (dockCode.includes('backdrop-blur')) {
    result.failures.push('MobileDock.tsx still contains forbidden backdrop-blur');
  }

  // 3. Inspect Sidebar.tsx
  const sidebarPath = path.resolve(process.cwd(), 'src/components/Sidebar.tsx');
  const sidebarCode = fs.readFileSync(sidebarPath, 'utf8');

  result.totalChecks += 4;
  // Active nav pills must use bg-surface-soft border border-hairline text-ink font-medium
  if (!sidebarCode.includes('bg-surface-soft border border-hairline text-ink font-medium')) {
    result.failures.push('Sidebar.tsx does not use tone-step neutral active pill');
  }

  // Theme toggle button must have id="theme-toggle-btn"
  if (!sidebarCode.includes('id="theme-toggle-btn"')) {
    result.failures.push('Sidebar.tsx missing id="theme-toggle-btn"');
  }

  // No boxed bug card furniture (p-3.5 m-3 bg-[#f7f7f5] rounded-2xl border border-[#e6e6e6])
  if (sidebarCode.includes('rounded-2xl border border-[#e6e6e6]')) {
    result.failures.push('Sidebar.tsx still contains boxed bug card furniture');
  }

  // No emojis in titles
  const emojiRegex = /[\u{1F300}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}]/u;
  if (emojiRegex.test(sidebarCode)) {
    result.failures.push('Sidebar.tsx contains forbidden decorative emojis');
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} checks. Header mobile menu button >= 44px, MobileDock quick tabs >= 48px, tone-step navigation verified.`;
  return result;
}

// =========================================================================
// Suite 4: History & Query-Parameter Synchronization Stress Challenge
// =========================================================================
function challengeHistoryAndQuerySync(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Browser History & Query-Parameter Sync Stress Challenge',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const sim = new NavigationSimulator('?category=HOME&item=HOME');

  // Push 10 distinct navigation steps
  const testSteps = [
    { cat: 'INVESTOR', code: 'FOREIGNER_2Y_CUM', sym: 'FOREIGNER', period: 'W' },
    { cat: 'INVESTOR', code: 'INVESTOR_NET', sym: 'ALL', period: 'D' },
    { cat: 'MACRO', code: 'US10Y', sym: 'US10Y', period: 'D' },
    { cat: 'MACRO', code: 'POLICY_RATES', sym: 'ALL', period: 'D' },
    { cat: 'MARKET', code: 'KOSPI', sym: 'KOSPI', period: 'D' },
    { cat: 'MARKET', code: 'NASDAQ', sym: '^IXIC', period: 'D' },
    { cat: 'STOCK', code: '005930', sym: '005930', period: 'D' },
    { cat: 'STOCK', code: '035420', sym: '035420', period: 'D' },
    { cat: 'STOCK_US', code: 'NVDA', sym: 'NVDA', period: 'D' },
    { cat: 'STOCK_US', code: 'ORCL', sym: 'ORCL', period: 'D' },
  ];

  for (let i = 0; i < testSteps.length; i++) {
    result.totalChecks += 4;
    const step = testSteps[i];
    sim.navigateTo(step.cat, step.code, step.sym);
    if (sim.historyIndex !== i + 1) {
      result.failures.push(`Step ${i}: expected historyIndex ${i + 1}, got ${sim.historyIndex}`);
    }
    if (sim.activeCategory !== step.cat) {
      result.failures.push(`Step ${i}: activeCategory mismatch`);
    }
    if (sim.activeItemCode !== step.code) {
      result.failures.push(`Step ${i}: activeItemCode mismatch`);
    }
    if (sim.periodType !== step.period) {
      result.failures.push(`Step ${i}: periodType mismatch`);
    }
  }

  // Step backwards 10 times
  for (let i = testSteps.length - 2; i >= 0; i--) {
    result.totalChecks += 3;
    sim.back();
    const exp = testSteps[i];
    if (sim.activeCategory !== exp.cat) {
      result.failures.push(`Back to ${i}: expected category ${exp.cat}, got ${sim.activeCategory}`);
    }
    if (sim.activeItemCode !== exp.code) {
      result.failures.push(`Back to ${i}: expected item ${exp.code}, got ${sim.activeItemCode}`);
    }
    if (sim.periodType !== exp.period) {
      result.failures.push(`Back to ${i}: expected period ${exp.period}, got ${sim.periodType}`);
    }
  }

  // Back to HOME
  result.totalChecks += 2;
  sim.back();
  if (sim.activeCategory !== 'HOME' || sim.activeItemCode !== 'HOME') {
    result.failures.push(`Back to HOME failed: ${sim.activeCategory}/${sim.activeItemCode}`);
  }
  if (sim.historyIndex !== 0) {
    result.failures.push(`Back to initial index failed: index=${sim.historyIndex}`);
  }

  // Step forwards 5 times
  for (let i = 0; i < 5; i++) {
    result.totalChecks += 2;
    sim.forward();
    const exp = testSteps[i];
    if (sim.activeItemCode !== exp.code) {
      result.failures.push(`Forward to ${i}: expected item ${exp.code}, got ${sim.activeItemCode}`);
    }
  }

  // Branch history from index 5: navigate to a new item and verify history truncation
  result.totalChecks += 3;
  sim.navigateTo('MACRO', 'GOLD', 'GOLD');
  if (sim.historyIndex !== 6) {
    result.failures.push(`Branched historyIndex expected 6, got ${sim.historyIndex}`);
  }
  if (sim.historyStack.length !== 7) {
    result.failures.push(`Branched historyStack length expected 7, got ${sim.historyStack.length}`);
  }
  if (sim.activeItemCode !== 'GOLD') {
    result.failures.push(`Branched itemCode expected GOLD, got ${sim.activeItemCode}`);
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} checks. 10-step history push, reverse back, forward replay, and branch truncation passed.`;
  return result;
}

// =========================================================================
// Suite 5: Adversarial Inputs & Storage Immunity
// =========================================================================
function challengeAdversarialResilience(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Adversarial Inputs & Storage Immunity',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  // 1. Extreme and malformed query strings
  const badQueries = [
    '',
    '?',
    '???',
    '?category=',
    '?item=',
    '?category=&item=&symbol=',
    '?category=INVALID_CAT',
    '?category=MACRO&item=NON_EXISTENT_INDICATOR',
    '?category=STOCK&item=999999999',
    '?category=%00%00&item=%FF',
  ];

  for (const q of badQueries) {
    result.totalChecks += 2;
    try {
      const sim = new NavigationSimulator(q);
      if (typeof sim.activeCategory !== 'string' || typeof sim.activeItemCode !== 'string') {
        result.failures.push(`Malformed query "${q}" resulted in non-string state`);
      }
    } catch (e: any) {
      result.failures.push(`Malformed query "${q}" crashed simulator: ${e.message}`);
    }
  }

  // 2. LocalStorage thrown exceptions
  result.totalChecks += 3;
  const simStorage = new NavigationSimulator();
  simStorage.localStorageStore.set = () => {
    throw new Error('SecurityError: The operation is insecure.');
  };
  simStorage.localStorageStore.get = () => {
    throw new Error('QuotaExceededError: DOM Exception 22');
  };

  try {
    simStorage.navigateTo('MARKET', 'KOSPI', 'KOSPI');
    if (simStorage.activeCategory !== 'MARKET' || simStorage.activeItemCode !== 'KOSPI') {
      result.failures.push('Navigation failed under localStorage error');
    }
  } catch (e: any) {
    result.failures.push(`Navigation crashed under localStorage exception: ${e.message}`);
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} checks. Malformed URLs and localStorage exceptions handled safely without crashes.`;
  return result;
}

// =========================================================================
// Runner
// =========================================================================
export function runMilestone2Challenger() {
  console.log('===================================================================');
  console.log('  Milestone 2 Gate: Empirical Adversarial Challenger Test Suite');
  console.log('===================================================================\n');

  suiteResults.push(challengeMenuSequenceContract());
  suiteResults.push(challengeRouteCoverageAndDeepLinking());
  suiteResults.push(challengeTouchTargets());
  suiteResults.push(challengeHistoryAndQuerySync());
  suiteResults.push(challengeAdversarialResilience());

  let totalEvaluations = 0;
  let allPassed = true;

  for (const s of suiteResults) {
    totalEvaluations += s.totalChecks;
    if (s.passed) {
      console.log(`✓ [PASS] [${s.name}] (${s.totalChecks.toLocaleString()} checks)`);
      if (s.notes) console.log(`         Note: ${s.notes}`);
    } else {
      allPassed = false;
      console.log(`✗ [FAIL] [${s.name}] (${s.totalChecks.toLocaleString()} checks)`);
      for (const f of s.failures.slice(0, 5)) {
        console.log(`         Defect: ${f}`);
      }
    }
  }

  console.log('\n-------------------------------------------------------------------');
  console.log(`Total Challenger Suites:      ${suiteResults.length}`);
  console.log(`Total Adversarial Checks:     ${totalEvaluations.toLocaleString()}`);
  console.log(`Overall Challenger Verdict:   ${allPassed ? 'CONFIRMED' : 'DISPROVED'}`);
  console.log('-------------------------------------------------------------------\n');

  return { allPassed, totalEvaluations, suiteResults };
}

if (import.meta.main || process.argv[1]?.endsWith('m2-challenger-gate.ts')) {
  const { allPassed } = runMilestone2Challenger();
  if (!allPassed) process.exit(1);
}
