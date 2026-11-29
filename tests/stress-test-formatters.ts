/**
 * Empirical Stress Test Harness for Numerical Formatters and Types
 * tests/stress-test-formatters.ts
 *
 * Executes empirical edge-case testing covering thousands of inputs:
 * 1. Double hyphen detection across all formatters
 * 2. Korean currency unit boundary transitions (조, 억, 만, 원)
 * 3. Spread formatting (+0.25%p, -0.10%p, 0.00%p)
 * 4. Delta formatting (+12.50, -3.20, 0.00)
 * 5. Sub-unit floats and micro-percentages
 * 6. Null, undefined, NaN, and negative zero (-0) handling
 * 7. TypeScript type integrity
 */

import * as F from '../src/utils/formatters.ts';
import type {
  FormatKoreanAmountOptions,
  FormatDeltaOptions,
  CandleData,
  MacroCandleItem,
  BollingerBand,
  IchimokuItem,
} from '../src/types/index.ts';

interface TestCaseResult {
  suite: string;
  name: string;
  passed: boolean;
  details?: string;
  inputsTested: number;
}

const results: TestCaseResult[] = [];

function recordResult(suite: string, name: string, passed: boolean, inputsTested: number, details?: string) {
  results.push({ suite, name, passed, details, inputsTested });
}

// -------------------------------------------------------------
// Suite 1: Double-Hyphen Elimination Stress Test (Adversarial Sweep)
// -------------------------------------------------------------
function testDoubleHyphenElimination() {
  const suite = 'Double-Hyphen Elimination';
  let totalCases = 0;
  let doubleHyphenCount = 0;
  const failures: string[] = [];

  // Formatter functions that accept a number
  const formatters: { name: string; fn: (v: number) => string } = [
    { name: 'formatYAxisCurrency', fn: F.formatYAxisCurrency },
    { name: 'formatTooltipCurrency', fn: F.formatTooltipCurrency },
    { name: 'formatTableCurrency', fn: F.formatTableCurrency },
    { name: 'formatCurrencyCompact', fn: F.formatCurrencyCompact },
    { name: 'formatCurrencyDetail', fn: F.formatCurrencyDetail },
    { name: 'formatNumber', fn: (v) => F.formatNumber(v, 2) },
    { name: 'formatPercent', fn: (v) => F.formatPercent(v, 2, true) },
    { name: 'formatSpread', fn: (v) => F.formatSpread(v, 2) },
    { name: 'formatDelta', fn: (v) => F.formatDelta(v, { decimals: 2 }) },
    { name: 'formatKoreanAmount (default)', fn: (v) => F.formatKoreanAmount(v) },
    { name: 'formatKoreanAmount (detail)', fn: (v) => F.formatKoreanAmount(v, { detail: true }) },
    { name: 'formatKoreanAmount (showSign)', fn: (v) => F.formatKoreanAmount(v, { showSign: true }) },
    { name: 'formatVal (KOSPI)', fn: (v) => F.formatVal(v, 'KOSPI') },
    { name: 'formatVal (USDKRW)', fn: (v) => F.formatVal(v, 'USDKRW') },
    { name: 'formatVal (NVDA)', fn: (v) => F.formatVal(v, 'NVDA') },
    { name: 'formatVal (WTI)', fn: (v) => F.formatVal(v, 'WTI') },
    { name: 'formatVal (US10Y)', fn: (v) => F.formatVal(v, 'US10Y') },
  ];

  // Specific edge case values
  const edgeValues = [
    -0, -1, -2, -5, -10, -50, -100, -500, -999, -1000, -5000, -9999,
    -10000, -50000, -99999, -100000, -500000, -1000000, -50000000,
    -100000000, -500000000, -1000000000, -10000000000, -50000000000,
    -100000000000, -1000000000000, -1200000000000, -5000000000000,
    -0.0000001, -0.0001, -0.001, -0.004, -0.005, -0.01, -0.09, -0.1, -0.25, -0.99,
    -Number.MAX_SAFE_INTEGER, -1e14, -1e13, -1e12, -1e11, -1e10, -1e9, -1e8, -1e7, -1e6, -1e5, -1e4,
  ];

  for (const f of formatters) {
    for (const val of edgeValues) {
      totalCases++;
      const output = f.fn(val);
      if (output.includes('--')) {
        doubleHyphenCount++;
        failures.push(`${f.name}(${val}) -> "${output}" contains double hyphen`);
      }
    }
  }

  // Generate 50,000 pseudo-random negative numbers across diverse scales
  for (let i = 0; i < 5000; i++) {
    const scale = Math.floor(Math.random() * 15);
    const val = -Math.random() * Math.pow(10, scale);
    for (const f of formatters) {
      totalCases++;
      const output = f.fn(val);
      if (output.includes('--')) {
        doubleHyphenCount++;
        failures.push(`${f.name}(${val}) -> "${output}" contains double hyphen`);
      }
    }
  }

  recordResult(
    suite,
    'Zero Double-Hyphens across all negative test runs',
    doubleHyphenCount === 0,
    totalCases,
    doubleHyphenCount > 0 ? failures.slice(0, 5).join('; ') : `Audited ${totalCases} evaluations across 17 formatter modes.`
  );
}

// -------------------------------------------------------------
// Suite 2: Korean Currency Formatting & Unit Rollover Boundaries
// -------------------------------------------------------------
function testKoreanCurrencyUnits() {
  const suite = 'Korean Currency Formatters';
  let totalCases = 0;
  const issues: string[] = [];

  // 1. Exact zero
  totalCases++;
  if (F.formatKoreanAmount(0) !== '0원') {
    issues.push(`formatKoreanAmount(0) expected "0원", got "${F.formatKoreanAmount(0)}"`);
  }

  // 2. Options unit behavior with zero
  totalCases++;
  const zeroCustomUnit = F.formatKoreanAmount(0, { unit: ' KRW' });
  if (zeroCustomUnit !== '0 KRW') {
    issues.push(`formatKoreanAmount(0, { unit: ' KRW' }) ignores unit: expected "0 KRW", got "${zeroCustomUnit}"`);
  }

  // 3. Sub-unit (below 1억) behavior
  const subEokValues = [100, 1000, 50000, 1000000, 50000000];
  for (const v of subEokValues) {
    totalCases += 2;
    const pos = F.formatKoreanAmount(v);
    const neg = F.formatKoreanAmount(-v);
    if (pos.includes('--') || neg.includes('--')) {
      issues.push(`formatKoreanAmount(${v}) contains double hyphen`);
    }
    if (neg === '-0억원') {
      issues.push(`formatKoreanAmount(-${v}) outputs signed zero "-0억원"`);
    }
  }

  // 4. Unit Rollover: 9,999.6억 -> 10,000억 vs 1조
  // When eok is 9999.6, Math.floor(eok / 1e4) = 0, but Math.round(eok % 1e4) = 10000.
  // In detail mode, this produces "10,000억원" instead of rolling over to "1조".
  totalCases++;
  const rolloverVal1 = 9999.6 * 1e8; // 999,960,000,000
  const detailRollover1 = F.formatKoreanAmount(rolloverVal1, { detail: true });
  if (detailRollover1.includes('10,000억')) {
    issues.push(`Boundary rollover defect: formatKoreanAmount(${rolloverVal1}, { detail: true }) produces "${detailRollover1}" instead of "1조원"`);
  }

  // 5. Unit Rollover above 1조: 1조 9,999.6억 -> 1조 10,000억원 vs 2조
  totalCases++;
  const rolloverVal2 = 19999.6 * 1e8; // 1,999,960,000,000
  const detailRollover2 = F.formatKoreanAmount(rolloverVal2, { detail: true });
  if (detailRollover2.includes('10,000억')) {
    issues.push(`Boundary rollover defect: formatKoreanAmount(${rolloverVal2}, { detail: true }) produces "${detailRollover2}" instead of "2조원"`);
  }

  // 6. formatCurrencyDetail rollover check
  totalCases++;
  const compactDetailRollover = F.formatCurrencyDetail(rolloverVal2);
  if (compactDetailRollover.includes('10,000억')) {
    issues.push(`Boundary rollover defect: formatCurrencyDetail(${rolloverVal2}) produces "${compactDetailRollover}" instead of "+2조원"`);
  }

  // 7. General Korean currency ranges (억, 조)
  const regularValues = [
    { val: 1e8, expectedCompact: '1억원', expectedDetail: '1억원' },
    { val: 5e8, expectedCompact: '5억원', expectedDetail: '5억원' },
    { val: 1e12, expectedCompact: '1.0조원', expectedDetail: '1조원' },
    { val: 1.5e12, expectedCompact: '1.5조원', expectedDetail: '1조 5,000억원' },
    { val: 2.345e12, expectedCompact: '2.3조원', expectedDetail: '2조 3,450억원' },
  ];
  for (const r of regularValues) {
    totalCases += 2;
    const c = F.formatKoreanAmount(r.val);
    const d = F.formatKoreanAmount(r.val, { detail: true });
    if (c !== r.expectedCompact) {
      issues.push(`formatKoreanAmount(${r.val}) expected "${r.expectedCompact}", got "${c}"`);
    }
    if (d !== r.expectedDetail) {
      issues.push(`formatKoreanAmount(${r.val}, { detail: true }) expected "${r.expectedDetail}", got "${d}"`);
    }
  }

  recordResult(
    suite,
    'Korean Currency Boundaries & Mathematical Rollover',
    issues.length === 0,
    totalCases,
    issues.length > 0 ? issues.join('; ') : 'All Korean currency transitions passed.'
  );
}

// -------------------------------------------------------------
// Suite 3: Spread Formatting (+0.25%p, -0.10%p, 0.00%p)
// -------------------------------------------------------------
function testFormatSpread() {
  const suite = 'Format Spread';
  let totalCases = 0;
  const issues: string[] = [];

  // Required contracts
  const cases: [number | null | undefined, number | undefined, string][] = [
    [0.25, 2, '+0.25%p'],
    [-0.10, 2, '-0.10%p'],
    [0.00, 2, '0.00%p'],
    [0, 2, '0.00%p'],
    [-0, 2, '0.00%p'],
    [null, 2, '-'],
    [undefined, 2, '-'],
    [NaN, 2, '-'],
    [1.5, 1, '+1.5%p'],
    [-2.75, 1, '-2.8%p'],
    [0.004, 2, '0.00%p'],
    [-0.004, 2, '0.00%p'], // micro float rounding
    [10.1234, 4, '+10.1234%p'],
    [-5.6789, 4, '-5.6789%p'],
  ];

  for (const [val, dec, expected] of cases) {
    totalCases++;
    const actual = F.formatSpread(val, dec);
    if (actual !== expected) {
      issues.push(`formatSpread(${val}, ${dec}) expected "${expected}", got "${actual}"`);
    }
  }

  // Random sweep
  for (let i = 0; i < 2000; i++) {
    totalCases++;
    const v = (Math.random() - 0.5) * 20;
    const res = F.formatSpread(v, 2);
    if (v >= 0.005 && !res.startsWith('+')) {
      issues.push(`Positive spread missing + prefix: ${v} -> ${res}`);
    } else if (v <= -0.005 && !res.startsWith('-')) {
      issues.push(`Negative spread missing - prefix: ${v} -> ${res}`);
    }
    if (!res.endsWith('%p')) {
      issues.push(`Spread missing %p suffix: ${res}`);
    }
  }

  recordResult(
    suite,
    'Spread Specification Compliance (+0.25%p, -0.10%p, 0.00%p)',
    issues.length === 0,
    totalCases,
    issues.length > 0 ? issues.slice(0, 3).join('; ') : 'Spread format adheres strictly to specification.'
  );
}

// -------------------------------------------------------------
// Suite 4: Delta Formatting (+12.50, -3.20, 0.00)
// -------------------------------------------------------------
function testFormatDelta() {
  const suite = 'Format Delta';
  let totalCases = 0;
  const issues: string[] = [];

  const cases: [number | null | undefined, FormatDeltaOptions | undefined, string][] = [
    [12.50, { decimals: 2 }, '+12.50'],
    [-3.20, { decimals: 2 }, '-3.20'],
    [0.00, { decimals: 2 }, '0.00'],
    [0, { decimals: 2 }, '0.00'],
    [-0, { decimals: 2 }, '0.00'],
    [null, {}, '-'],
    [undefined, {}, '-'],
    [NaN, {}, '-'],
    [5000, { decimals: 0 }, '+5,000'],
    [-1250000, { decimals: 0, unit: '원' }, '-1,250,000 원'],
    [3.14159, { decimals: 3, unit: 'pt' }, '+3.142 pt'],
    [-0.001, { decimals: 2 }, '0.00'], // sub-unit rounding
  ];

  for (const [val, opts, expected] of cases) {
    totalCases++;
    const actual = F.formatDelta(val, opts);
    if (actual !== expected) {
      issues.push(`formatDelta(${val}, ${JSON.stringify(opts)}) expected "${expected}", got "${actual}"`);
    }
  }

  // Random sweep
  for (let i = 0; i < 2000; i++) {
    totalCases++;
    const v = (Math.random() - 0.5) * 100000;
    const res = F.formatDelta(v, { decimals: 2 });
    if (v > 0.005 && !res.startsWith('+')) {
      issues.push(`Positive delta missing + prefix: ${v} -> ${res}`);
    } else if (v < -0.005 && !res.startsWith('-')) {
      issues.push(`Negative delta missing - prefix: ${v} -> ${res}`);
    }
  }

  recordResult(
    suite,
    'Delta Specification Compliance (+12.50, -3.20, 0.00)',
    issues.length === 0,
    totalCases,
    issues.length > 0 ? issues.slice(0, 3).join('; ') : 'Delta format adheres strictly to specification.'
  );
}

// -------------------------------------------------------------
// Suite 5: Sub-unit Currencies & Micro-percentages
// -------------------------------------------------------------
function testSubUnitAndMicroPercentages() {
  const suite = 'Sub-unit Currencies & Micro-percentages';
  let totalCases = 0;
  const issues: string[] = [];

  const micros = [1e-8, 1e-6, 1e-4, 0.001, 0.0049, 0.005, 0.009, 0.01];

  for (const m of micros) {
    totalCases += 4;
    const pPos = F.formatPercent(m, 2);
    const pNeg = F.formatPercent(-m, 2);
    const nPos = F.formatNumber(m, 4);
    const nNeg = F.formatNumber(-m, 4);

    if (pPos.includes('--') || pNeg.includes('--')) {
      issues.push(`Double minus in formatPercent for ${m}`);
    }
    if (nPos.includes('--') || nNeg.includes('--')) {
      issues.push(`Double minus in formatNumber for ${m}`);
    }
  }

  // Check formatPercent includeSign behavior
  totalCases += 3;
  if (F.formatPercent(0.05, 2, true) !== '+0.05%') {
    issues.push(`formatPercent(0.05, 2, true) expected "+0.05%", got "${F.formatPercent(0.05, 2, true)}"`);
  }
  if (F.formatPercent(-0.05, 2, true) !== '-0.05%') {
    issues.push(`formatPercent(-0.05, 2, true) expected "-0.05%", got "${F.formatPercent(-0.05, 2, true)}"`);
  }
  if (F.formatPercent(0, 2, true) !== '0.00%') {
    issues.push(`formatPercent(0, 2, true) expected "0.00%", got "${F.formatPercent(0, 2, true)}"`);
  }

  recordResult(
    suite,
    'Micro-percentage Precision & Sub-unit Handling',
    issues.length === 0,
    totalCases,
    issues.length > 0 ? issues.join('; ') : 'Micro percentages handled cleanly.'
  );
}

// -------------------------------------------------------------
// Suite 6: Null, Undefined, NaN, and Negative Zero (-0)
// -------------------------------------------------------------
function testNullUndefinedNaNAndNegativeZero() {
  const suite = 'Null, Undefined, NaN & -0 Resilience';
  let totalCases = 0;
  const issues: string[] = [];

  const invalidInputs = [null, undefined, NaN];

  // 1. Contract functions fallback check
  for (const inv of invalidInputs) {
    totalCases += 6;
    if (F.formatNumber(inv as any) !== '-') issues.push(`formatNumber(${inv}) returned "${F.formatNumber(inv as any)}"`);
    if (F.formatPercent(inv as any) !== '-') issues.push(`formatPercent(${inv}) returned "${F.formatPercent(inv as any)}"`);
    if (F.formatSpread(inv as any) !== '-') issues.push(`formatSpread(${inv}) returned "${F.formatSpread(inv as any)}"`);
    if (F.formatDelta(inv as any) !== '-') issues.push(`formatDelta(${inv}) returned "${F.formatDelta(inv as any)}"`);
    if (F.formatDate(inv as any) !== '-') issues.push(`formatDate(${inv}) returned "${F.formatDate(inv as any)}"`);
    if (F.formatVal(inv as any) !== '-') issues.push(`formatVal(${inv}) returned "${F.formatVal(inv as any)}"`);
  }

  // 2. Legacy formatter NaN vulnerability check
  totalCases += 3;
  const yAxisNaN = F.formatYAxisCurrency(NaN);
  if (yAxisNaN === 'NaN') {
    issues.push(`Vulnerability: formatYAxisCurrency(NaN) returns raw "NaN" without fallback`);
  }
  const tooltipNaN = F.formatTooltipCurrency(NaN);
  if (tooltipNaN.includes('NaN')) {
    issues.push(`Vulnerability: formatTooltipCurrency(NaN) returns "${tooltipNaN}" without fallback`);
  }
  const tableNaN = F.formatTableCurrency(NaN);
  if (tableNaN.includes('NaN')) {
    issues.push(`Vulnerability: formatTableCurrency(NaN) returns "${tableNaN}" without fallback`);
  }

  // 3. Negative zero (-0) handling check across all functions
  totalCases += 8;
  const negZero = -0;
  if (F.formatNumber(negZero) === '-0') issues.push(`formatNumber(-0) produces "-0"`);
  if (F.formatPercent(negZero) === '-0.00%') issues.push(`formatPercent(-0) produces "-0.00%"`);
  if (F.formatSpread(negZero) === '-0.00%p') issues.push(`formatSpread(-0) produces "-0.00%p"`);
  if (F.formatDelta(negZero) === '-0.00') issues.push(`formatDelta(-0) produces "-0.00"`);
  if (F.formatKoreanAmount(negZero) !== '0원') issues.push(`formatKoreanAmount(-0) returned "${F.formatKoreanAmount(negZero)}"`);
  if (F.formatCurrencyCompact(negZero) !== '0원') issues.push(`formatCurrencyCompact(-0) returned "${F.formatCurrencyCompact(negZero)}"`);

  // formatVal with -0
  const valNegZero = F.formatVal(negZero);
  if (valNegZero === '-0') {
    issues.push(`Vulnerability: formatVal(-0) produces signed zero "-0"`);
  }
  const valKospiNegZero = F.formatVal(negZero, 'KOSPI');
  if (valKospiNegZero === '-0.00 pt') {
    issues.push(`Vulnerability: formatVal(-0, "KOSPI") produces signed zero "-0.00 pt"`);
  }

  recordResult(
    suite,
    'Null, Undefined, NaN & Negative Zero Coverage',
    issues.length === 0,
    totalCases,
    issues.length > 0 ? issues.join('; ') : 'All null, undefined, NaN, and -0 cases handled cleanly.'
  );
}

// -------------------------------------------------------------
// Suite 7: Type Definition & Export Verification
// -------------------------------------------------------------
function testTypeScriptTypes() {
  const suite = 'TypeScript Types Centralization';
  let totalCases = 0;
  const issues: string[] = [];

  // Verify type compilation assignments
  totalCases++;
  const koreanOpts: FormatKoreanAmountOptions = {
    detail: true,
    showSign: true,
    unit: '원',
  };
  if (typeof koreanOpts.detail !== 'boolean') issues.push('FormatKoreanAmountOptions invalid');

  totalCases++;
  const deltaOpts: FormatDeltaOptions = {
    decimals: 2,
    unit: '%p',
  };
  if (typeof deltaOpts.decimals !== 'number') issues.push('FormatDeltaOptions invalid');

  totalCases++;
  const sampleCandle: CandleData = {
    date: '2026-10-28',
    open: 100,
    high: 110,
    low: 95,
    close: 105,
    value: 50000000,
    volume: 1200,
  };
  const macroItem: MacroCandleItem = sampleCandle;
  if (macroItem.date !== '2026-10-28') issues.push('CandleData / MacroCandleItem mismatch');

  totalCases++;
  const sampleBB: BollingerBand = {
    date: '2026-10-28',
    upper: 120,
    middle: 100,
    lower: 80,
    bandwidth: 0.4,
    percentB: 0.625,
  };
  if (sampleBB.bandwidth !== 0.4) issues.push('BollingerBand invalid');

  totalCases++;
  const sampleIchimoku: IchimokuItem = {
    date: '2026-10-28',
    tenkan: 102,
    kijun: 98,
    senkouA: 105,
    senkouB: 95,
    chikou: 101,
  };
  if (sampleIchimoku.tenkan !== 102) issues.push('IchimokuItem invalid');

  recordResult(
    suite,
    'TypeScript Interface Centralization & Aliasing',
    issues.length === 0,
    totalCases,
    issues.length > 0 ? issues.join('; ') : 'All types in src/types/index.ts match interface contracts.'
  );
}

// -------------------------------------------------------------
// Runner
// -------------------------------------------------------------
function runAll() {
  console.log('===============================================================');
  console.log('  Milestone 1 Empirical Stress Test Harness: Formatters & Types');
  console.log('===============================================================\n');

  testDoubleHyphenElimination();
  testKoreanCurrencyUnits();
  testFormatSpread();
  testFormatDelta();
  testSubUnitAndMicroPercentages();
  testNullUndefinedNaNAndNegativeZero();
  testTypeScriptTypes();

  let totalInputs = 0;
  let passCount = 0;
  let failCount = 0;

  for (const r of results) {
    totalInputs += r.inputsTested;
    if (r.passed) {
      passCount++;
      console.log(`✓ [PASS] [${r.suite}] ${r.name} (${r.inputsTested} evaluations)`);
      if (r.details) console.log(`         Note: ${r.details}`);
    } else {
      failCount++;
      console.log(`✗ [FAIL] [${r.suite}] ${r.name} (${r.inputsTested} evaluations)`);
      if (r.details) console.log(`         Defects: ${r.details}`);
    }
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`Total Test Suites: ${results.length}`);
  console.log(`Total Evaluations: ${totalInputs.toLocaleString()}`);
  console.log(`Suites Passed:     ${passCount}`);
  console.log(`Suites Failed:     ${failCount}`);
  console.log('---------------------------------------------------------------\n');

  return { results, totalInputs, passCount, failCount };
}

runAll();
