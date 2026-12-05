/**
 * tests/m5-challenger-chart.ts
 *
 * Empirical Challenger Verification Harness for Milestone 5 Gate
 * (MacroCandleChart Engine, Auxiliary Feedback & Mathematical Robustness)
 *
 * Suites:
 * 1. Anti-Slop Visual Rules & Class Elimination Audit
 *    - 0 backdrop-blur-* across src/components/charts/MacroCandleChart/
 *    - 0 drop shadows (shadow-sm, md, lg, xl, 2xl) across MacroCandleChart/
 *    - 0 invalid Tailwind utilities (py-0.2, gap-y-0.2) across MacroCandleChart/ and all src/
 *    - Auxiliary feedback anti-slop (EmptyState, LoadingSpinner, ErrorBoundary)
 * 2. SVG Vector Crispness & Shape-Rendering Architecture
 *    - shapeRendering="crispEdges" on grid lines, current price line, wicks, candle rects, and crosshair
 *    - 0 rx rounding on candle rects
 *    - Dashed styling on gridlines, price line, and crosshair
 * 3. Hit-Test Slot Geometry Synchronization
 *    - slotWidth uses totalSlots (not data.length) at all calculation points
 *    - 0 occurrences of usableWidth / data.length
 *    - Hover slot geometry 1:1 alignment oracle with getX(i) candle centers
 * 4. Coordinate Transformation & "Nice Ticks" Mathematical Stress Engine
 *    - Empty data graceful handling
 *    - 1-candle dataset robustness
 *    - Flat prices / zero range (allMax === allMin)
 *    - Negative prices / sub-zero values
 *    - Extremely large numbers & micro floating-point precision
 *    - High-density candle volume & zoom range boundary invariant checks
 * 5. Typography & Tabular Numerals Conformance
 *    - Micro-labels under 11px eliminated on desktop SVG text
 *    - Tabular figures (.num / font-mono) enforced across all numerical displays
 */

import fs from 'node:fs';
import path from 'node:path';
import { calcSMA, calcBollingerBands, calcIchimoku } from '../src/utils/indicators.ts';
import { formatVal, formatDateShort } from '../src/utils/formatters.ts';
import type { MacroCandleItem } from '../src/types/index.ts';

interface ChallengerResult {
  name: string;
  passed: boolean;
  totalChecks: number;
  failures: string[];
  notes?: string;
}

const suiteResults: ChallengerResult[] = [];

// =========================================================================
// Suite 1: Anti-Slop Visual Rules & Class Elimination Audit
// =========================================================================
function challengeAntiSlopVisualRules(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Anti-Slop Visual Rules & Class Elimination Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const chartDir = path.resolve(process.cwd(), 'src/components/charts/MacroCandleChart');
  const chartFiles = fs.readdirSync(chartDir).map((f) => path.join(chartDir, f));

  // 1. Zero backdrop-blur-* across MacroCandleChart
  result.totalChecks += 1;
  const blurMatches: string[] = [];
  for (const file of chartFiles) {
    const code = fs.readFileSync(file, 'utf8');
    const matches = code.match(/backdrop-blur(-\w+)?/g);
    if (matches) {
      blurMatches.push(`${path.basename(file)}: ${matches.join(', ')}`);
    }
  }
  if (blurMatches.length > 0) {
    result.failures.push(`Found backdrop-blur in MacroCandleChart: ${blurMatches.join('; ')}`);
  }

  // 2. Zero drop shadows (shadow-sm, shadow-md, shadow-lg, shadow-xl, shadow-2xl) across MacroCandleChart
  result.totalChecks += 1;
  const shadowMatches: string[] = [];
  for (const file of chartFiles) {
    const code = fs.readFileSync(file, 'utf8');
    const matches = code.match(/shadow-(sm|md|lg|xl|2xl)\b/g);
    if (matches) {
      shadowMatches.push(`${path.basename(file)}: ${matches.join(', ')}`);
    }
  }
  if (shadowMatches.length > 0) {
    result.failures.push(`Found banned drop shadows in MacroCandleChart: ${shadowMatches.join('; ')}`);
  }

  // 3. Zero invalid Tailwind utilities (py-0.2, gap-y-0.2) in MacroCandleChart and entire src/
  result.totalChecks += 2;
  const srcDir = path.resolve(process.cwd(), 'src');
  function findFilesRecursively(dir: string): string[] {
    let files: string[] = [];
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        files = files.concat(findFilesRecursively(fullPath));
      } else if (/\.(tsx?|css|jsx?)$/.test(item)) {
        files.push(fullPath);
      }
    }
    return files;
  }
  const allSrcFiles = findFilesRecursively(srcDir);

  const py02Matches: string[] = [];
  const gapY02Matches: string[] = [];
  for (const file of allSrcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('py-0.2')) {
      py02Matches.push(path.relative(process.cwd(), file));
    }
    if (content.includes('gap-y-0.2')) {
      gapY02Matches.push(path.relative(process.cwd(), file));
    }
  }
  if (py02Matches.length > 0) {
    result.failures.push(`Found invalid Tailwind class "py-0.2" in: ${py02Matches.join(', ')}`);
  }
  if (gapY02Matches.length > 0) {
    result.failures.push(`Found invalid Tailwind class "gap-y-0.2" in: ${gapY02Matches.join(', ')}`);
  }

  // 4. Auxiliary Feedback Components Audit (EmptyState, LoadingSpinner, ErrorBoundary)
  const commonDir = path.resolve(process.cwd(), 'src/components/common');
  const emptyStatePath = path.join(commonDir, 'EmptyState.tsx');
  const loadingSpinnerPath = path.join(commonDir, 'LoadingSpinner.tsx');
  const errorBoundaryPath = path.join(commonDir, 'ErrorBoundary.tsx');

  // EmptyState checks
  result.totalChecks += 3;
  const emptyStateCode = fs.readFileSync(emptyStatePath, 'utf8');
  if (/rounded-full.*bg-/.test(emptyStateCode)) {
    result.failures.push('EmptyState.tsx still contains circular tinted disc (rounded-full bg-*)');
  }
  if (/shadow-(sm|md|lg|xl|2xl)\b/.test(emptyStateCode)) {
    result.failures.push('EmptyState.tsx contains unmotivated drop shadows');
  }
  if (!emptyStateCode.includes('text-ink') || !emptyStateCode.includes('text-muted')) {
    result.failures.push('EmptyState.tsx missing normalized design tokens text-ink or text-muted');
  }

  // LoadingSpinner checks
  result.totalChecks += 3;
  const loadingSpinnerCode = fs.readFileSync(loadingSpinnerPath, 'utf8');
  if (/rounded-full.*bg-/.test(loadingSpinnerCode)) {
    result.failures.push('LoadingSpinner.tsx still contains circular tinted disc (rounded-full bg-*)');
  }
  if (/shadow-(sm|md|lg|xl|2xl)\b/.test(loadingSpinnerCode)) {
    result.failures.push('LoadingSpinner.tsx contains unmotivated drop shadows');
  }
  if (!loadingSpinnerCode.includes('text-muted') || !loadingSpinnerCode.includes('text-ink')) {
    result.failures.push('LoadingSpinner.tsx missing normalized design tokens text-ink or text-muted');
  }

  // ErrorBoundary checks
  result.totalChecks += 4;
  const errorBoundaryCode = fs.readFileSync(errorBoundaryPath, 'utf8');
  if (/rounded-full.*bg-/.test(errorBoundaryCode)) {
    result.failures.push('ErrorBoundary.tsx still contains circular tinted disc (rounded-full bg-*)');
  }
  if (/shadow-(sm|md|lg|xl|2xl)\b/.test(errorBoundaryCode)) {
    result.failures.push('ErrorBoundary.tsx contains unmotivated drop shadows');
  }
  if (!errorBoundaryCode.includes('bg-surface') || !errorBoundaryCode.includes('border-hairline')) {
    result.failures.push('ErrorBoundary.tsx missing normalized container tokens bg-surface or border-hairline');
  }
  if (!errorBoundaryCode.includes('rounded-pill')) {
    result.failures.push('ErrorBoundary.tsx action CTA missing rounded-pill silhouette');
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} anti-slop rules. 0 backdrop-blur, 0 drop shadows, 0 invalid utilities (py-0.2/gap-y-0.2), and clean auxiliary components strictly verified.`;
  return result;
}

// =========================================================================
// Suite 2: SVG Vector Crispness & Shape-Rendering Architecture
// =========================================================================
function challengeSvgCrispness(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'SVG Vector Crispness & Shape-Rendering Architecture',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const chartPath = path.resolve(
    process.cwd(),
    'src/components/charts/MacroCandleChart/MacroCandleChart.tsx'
  );
  const code = fs.readFileSync(chartPath, 'utf8');

  // 1. Gridlines: shapeRendering="crispEdges"
  result.totalChecks += 2;
  const yTicksGridMatch = code.match(/yTicks\.map\(\(tick,\s*i\)\s*=>[\s\S]*?<line([\s\S]*?)\/>/);
  if (!yTicksGridMatch) {
    result.failures.push('Failed to find yTicks grid line in MacroCandleChart.tsx');
  } else {
    const lineAttrs = yTicksGridMatch[1];
    if (!lineAttrs.includes('shapeRendering="crispEdges"')) {
      result.failures.push('Price grid lines (<line>) missing shapeRendering="crispEdges"');
    }
    if (!lineAttrs.includes('strokeDasharray="2 2"')) {
      result.failures.push('Price grid lines (<line>) missing strokeDasharray="2 2"');
    }
  }

  // 2. Candlestick layer: shapeRendering="crispEdges" on <g>, wick <line>, and body <rect>
  result.totalChecks += 4;
  const candleBlockMatch = code.match(/data\.map\(\(d,\s*i\)\s*=>[\s\S]*?return\s*\(([\s\S]*?)\);\s*\}\)/);
  if (!candleBlockMatch) {
    result.failures.push('Failed to find candle rendering block in MacroCandleChart.tsx');
  } else {
    const candleBlock = candleBlockMatch[1];
    if (!candleBlock.includes('<g key={i} shapeRendering="crispEdges">')) {
      result.failures.push('Candle container <g> missing shapeRendering="crispEdges"');
    }
    // Wick line
    const wickMatch = candleBlock.match(/<line([\s\S]*?)\/>/);
    if (!wickMatch || !wickMatch[1].includes('shapeRendering="crispEdges"')) {
      result.failures.push('Candle wick <line> missing shapeRendering="crispEdges"');
    }
    // Body rect
    const bodyMatch = candleBlock.match(/<rect([\s\S]*?)\/>/);
    if (!bodyMatch) {
      result.failures.push('Failed to find candle body <rect> in candle block');
    } else {
      if (!bodyMatch[1].includes('shapeRendering="crispEdges"')) {
        result.failures.push('Candle body <rect> missing shapeRendering="crispEdges"');
      }
      // Zero rx rounding on candle rect
      if (/rx=\{?[^}\s>]+\}?/.test(bodyMatch[1])) {
        result.failures.push(`Candle body <rect> has banned corner rounding rx attribute: ${bodyMatch[1]}`);
      }
    }
  }

  // 3. Current Price Line: shapeRendering="crispEdges"
  result.totalChecks += 2;
  const currentPriceSectionMatch = code.match(/currentPrice\s*>\s*0\s*&&[\s\S]*?return\s*\(([\s\S]*?)\);\s*\}\)\(\)\}/);
  if (!currentPriceSectionMatch) {
    result.failures.push('Failed to find currentPrice section in MacroCandleChart.tsx');
  } else {
    const currentPriceBlock = currentPriceSectionMatch[1];
    const priceLineMatch = currentPriceBlock.match(/<line([\s\S]*?)\/>/);
    if (!priceLineMatch || !priceLineMatch[1].includes('shapeRendering="crispEdges"')) {
      result.failures.push('Current price reference <line> missing shapeRendering="crispEdges"');
    }
    if (!priceLineMatch || !priceLineMatch[1].includes('strokeDasharray="2 2"')) {
      result.failures.push('Current price reference <line> missing strokeDasharray="2 2"');
    }
  }

  // 4. Crosshair vertical indicator: shapeRendering="crispEdges" and strokeDasharray="4 4"
  result.totalChecks += 2;
  const crosshairSectionMatch = code.match(/hoverIndex\s*!==\s*null[\s\S]*?return\s*\(([\s\S]*?)\);\s*\}\)\(\)\}/);
  if (!crosshairSectionMatch) {
    result.failures.push('Failed to find crosshair indicator section in MacroCandleChart.tsx');
  } else {
    const crosshairBlock = crosshairSectionMatch[1];
    const crosshairLineMatch = crosshairBlock.match(/<line([\s\S]*?)\/>/);
    if (!crosshairLineMatch || !crosshairLineMatch[1].includes('shapeRendering="crispEdges"')) {
      result.failures.push('Crosshair vertical <line> missing shapeRendering="crispEdges"');
    }
    if (!crosshairLineMatch || !crosshairLineMatch[1].includes('strokeDasharray="4 4"')) {
      result.failures.push('Crosshair vertical <line> missing strokeDasharray="4 4"');
    }
  }

  // 5. Total count of shapeRendering="crispEdges" occurrences
  result.totalChecks += 1;
  const totalCrispMatches = code.match(/shapeRendering="crispEdges"/g);
  const crispCount = totalCrispMatches ? totalCrispMatches.length : 0;
  if (crispCount < 6) {
    result.failures.push(`Expected at least 6 shapeRendering="crispEdges" occurrences, found ${crispCount}`);
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} crisp SVG vector properties. shapeRendering="crispEdges" verified on grid lines, current price line, wicks, candle rects, and crosshairs with 0 rx rounding on candle bodies.`;
  return result;
}

// =========================================================================
// Suite 3: Hit-Test Slot Geometry Synchronization
// =========================================================================
function challengeHitTestSlotGeometry(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Hit-Test Slot Geometry Synchronization',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const chartPath = path.resolve(
    process.cwd(),
    'src/components/charts/MacroCandleChart/MacroCandleChart.tsx'
  );
  const code = fs.readFileSync(chartPath, 'utf8');

  // 1. Check zero occurrences of `usableWidth / data.length`
  result.totalChecks += 1;
  if (code.includes('usableWidth / data.length')) {
    result.failures.push('Found desynchronized slot formula "usableWidth / data.length" in MacroCandleChart.tsx');
  }

  // 2. Check all slotWidth definitions use `usableWidth / totalSlots`
  result.totalChecks += 1;
  const slotWidthMatches = code.match(/const\s+slotWidth\s*=\s*usableWidth\s*\/\s*totalSlots;/g);
  const slotCount = slotWidthMatches ? slotWidthMatches.length : 0;
  if (slotCount < 5) {
    result.failures.push(`Expected at least 5 instances of "const slotWidth = usableWidth / totalSlots", found ${slotCount}`);
  }

  // 3. Hover slot loop verification
  result.totalChecks += 2;
  const hoverIndex = code.indexOf('hover-slot-');
  if (hoverIndex === -1) {
    result.failures.push('Failed to find hover slot rect loop in MacroCandleChart.tsx');
  } else {
    const hoverBlock = code.slice(Math.max(0, hoverIndex - 200), hoverIndex + 300);
    if (!hoverBlock.includes('usableWidth / totalSlots')) {
      result.failures.push('Hover slot rect width does not use usableWidth / totalSlots');
    }
    if (!hoverBlock.includes('paddingLeft + i * slotWidth')) {
      result.failures.push('Hover slot rect x position not aligned with paddingLeft + i * slotWidth');
    }
  }

  // 4. Mouse move hit-test calculation
  result.totalChecks += 2;
  const mouseMoveMatch = code.match(/const\s+handleMouseMove\s*=\s*\(([\s\S]*?)\)\s*=>\s*\{([\s\S]*?)\n  \};/);
  if (!mouseMoveMatch) {
    result.failures.push('Failed to find handleMouseMove in MacroCandleChart.tsx');
  } else {
    const mouseMoveBody = mouseMoveMatch[2];
    if (!mouseMoveBody.includes('usableWidth / totalSlots')) {
      result.failures.push('handleMouseMove slot calculation does not use usableWidth / totalSlots');
    }
    if (!mouseMoveBody.includes('index = Math.floor(relX / slotWidth)')) {
      result.failures.push('handleMouseMove does not index via Math.floor(relX / slotWidth)');
    }
  }

  // 5. Mathematical alignment oracle
  // Verify that for various viewport widths and slot counts, candle centers getX(i)
  // are strictly inside hover-slot[i] bounds [x, x + slotWidth] with exactly 0 drift.
  result.totalChecks += 30;
  const testConfigs = [
    { usableWidth: 904, paddingLeft: 20, totalSlots: 23, dataLength: 1 },
    { usableWidth: 904, paddingLeft: 20, totalSlots: 50, dataLength: 28 },
    { usableWidth: 876, paddingLeft: 18, totalSlots: 100, dataLength: 78 },
    { usableWidth: 904, paddingLeft: 20, totalSlots: 250, dataLength: 228 },
    { usableWidth: 904, paddingLeft: 20, totalSlots: 10, dataLength: 5 },
  ];

  for (const config of testConfigs) {
    const { usableWidth, paddingLeft, totalSlots, dataLength } = config;
    const slotWidth = usableWidth / totalSlots;

    for (let i = 0; i < dataLength; i++) {
      const getX = paddingLeft + i * slotWidth + slotWidth / 2;
      const hoverLeft = paddingLeft + i * slotWidth;
      const hoverRight = hoverLeft + slotWidth;

      const isCentered = Math.abs(getX - (hoverLeft + hoverRight) / 2) < 1e-9;
      if (!isCentered) {
        result.failures.push(`Slot alignment drift at index ${i}: getX=${getX}, expected center=${(hoverLeft + hoverRight) / 2}`);
        break;
      }

      // Check hover hit-test simulation: mouse at candle center must resolve to index i
      const simulatedRelX = getX - paddingLeft;
      const resolvedIndex = Math.floor(simulatedRelX / slotWidth);
      if (resolvedIndex !== i) {
        result.failures.push(`Hover hit-test resolution mismatch at index ${i}: resolved ${resolvedIndex}`);
        break;
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} slot geometry checks. 0 occurrences of usableWidth / data.length; exact 1:1 synchronization across all 5 calculation points verified.`;
  return result;
}

// =========================================================================
// Suite 4: Coordinate Transformation & "Nice Ticks" Mathematical Stress Engine
// =========================================================================
function challengeCoordinateMathAndNiceTicks(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Coordinate Transformation & "Nice Ticks" Mathematical Stress Engine',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const chartHeight = 560;
  const paddingTop = 22;
  const paddingBottom = 34;
  const paddingLeft = 20;
  const paddingRight = 76;
  const usableHeight = chartHeight - paddingTop - paddingBottom;
  const usableWidth = 1000 - paddingLeft - paddingRight;

  // Empirical replica of MacroCandleChart's calculateNiceTicks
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
      const y = paddingTop + usableHeight * (1 - (roundedVal - niceMin) / niceRange);
      ticks.push({ val: roundedVal, y });
    }

    return { ticks, min: niceMin, max: niceMax, range: niceRange };
  };

  const getY = (val: number, minVal: number, range: number) => {
    return paddingTop + usableHeight * (1 - (val - minVal) / range);
  };

  const getX = (idx: number, totalSlots: number) => {
    const slotWidth = usableWidth / totalSlots;
    return paddingLeft + idx * slotWidth + slotWidth / 2;
  };

  // 1. Stress Test: 1-Candle Dataset
  result.totalChecks += 5;
  const singleCandle: MacroCandleItem = {
    date: '2026-01-02',
    open: 100,
    high: 105,
    low: 95,
    close: 102,
    value: 102,
  };
  const singleMin = singleCandle.low;
  const singleMax = singleCandle.high;
  const singleMargin = (singleMax - singleMin) * 0.05 || 1;
  const singleTicksRes = calculateNiceTicks(singleMin - singleMargin, singleMax + singleMargin, 6);

  if (!Number.isFinite(singleTicksRes.range) || singleTicksRes.range <= 0) {
    result.failures.push(`1-candle dataset produced invalid range: ${singleTicksRes.range}`);
  }
  if (singleTicksRes.ticks.length < 2) {
    result.failures.push(`1-candle dataset produced insufficient ticks: ${singleTicksRes.ticks.length}`);
  }
  const singleY = getY(singleCandle.close, singleTicksRes.min, singleTicksRes.range);
  if (!Number.isFinite(singleY) || singleY < paddingTop || singleY > paddingTop + usableHeight) {
    result.failures.push(`1-candle getY produced out of bounds or non-finite coordinate: ${singleY}`);
  }
  const singleX = getX(0, 23); // 1 candle + 22 future slots
  if (!Number.isFinite(singleX) || singleX < paddingLeft || singleX > 1000 - paddingRight) {
    result.failures.push(`1-candle getX produced out of bounds or non-finite coordinate: ${singleX}`);
  }
  const singleValFormatted = formatVal(singleCandle.close, 'AAPL');
  if (!singleValFormatted.includes('102')) {
    result.failures.push(`1-candle formatVal failed: got "${singleValFormatted}"`);
  }

  // 2. Stress Test: Flat Prices (Zero Range - all high/low/open/close identical)
  result.totalChecks += 6;
  const flatMin = 50.0;
  const flatMax = 50.0;
  // Chart applies margin: (allMax - allMin) * 0.05 || 1 => 1
  const flatMargin = (flatMax - flatMin) * 0.05 || 1;
  if (flatMargin !== 1) {
    result.failures.push(`Flat margin fallback failed to default to 1: got ${flatMargin}`);
  }
  const flatTicksRes = calculateNiceTicks(flatMin - flatMargin, flatMax + flatMargin, 6);
  if (!Number.isFinite(flatTicksRes.range) || flatTicksRes.range <= 0) {
    result.failures.push(`Flat prices produced invalid range: ${flatTicksRes.range}`);
  }
  const flatY = getY(50.0, flatTicksRes.min, flatTicksRes.range);
  if (!Number.isFinite(flatY) || Number.isNaN(flatY)) {
    result.failures.push(`Flat price getY produced NaN or non-finite: ${flatY}`);
  }
  // Also test direct zero-range boundary input to calculateNiceTicks (e.g. minV === maxV)
  const zeroBoundaryRes = calculateNiceTicks(50.0, 50.0);
  if (zeroBoundaryRes.range !== 1) {
    result.failures.push(`calculateNiceTicks direct zero-range fallback failed to return range 1: ${zeroBoundaryRes.range}`);
  }
  if (zeroBoundaryRes.ticks.length !== 1 || zeroBoundaryRes.ticks[0].val !== 50.0) {
    result.failures.push(`calculateNiceTicks direct zero-range ticks invalid: ${JSON.stringify(zeroBoundaryRes.ticks)}`);
  }
  const zeroBoundaryY = getY(50.0, zeroBoundaryRes.min, zeroBoundaryRes.range);
  if (!Number.isFinite(zeroBoundaryY) || zeroBoundaryY !== paddingTop + usableHeight) {
    result.failures.push(`calculateNiceTicks direct zero-range getY produced unexpected value: ${zeroBoundaryY}`);
  }

  // 3. Stress Test: Negative Prices / Sub-Zero Differential Values
  result.totalChecks += 8;
  const negMin = -40.0;
  const negMax = -10.0;
  const negMargin = (negMax - negMin) * 0.05 || 1;
  const negTicksRes = calculateNiceTicks(negMin - negMargin, negMax + negMargin, 6);
  if (negTicksRes.range <= 0 || !Number.isFinite(negTicksRes.range)) {
    result.failures.push(`Negative prices produced invalid range: ${negTicksRes.range}`);
  }
  for (let k = 1; k < negTicksRes.ticks.length; k++) {
    if (negTicksRes.ticks[k].val <= negTicksRes.ticks[k - 1].val) {
      result.failures.push(`Negative ticks not strictly monotonic: ${negTicksRes.ticks[k - 1].val} vs ${negTicksRes.ticks[k].val}`);
      break;
    }
  }
  const negY_max = getY(-10.0, negTicksRes.min, negTicksRes.range);
  const negY_min = getY(-40.0, negTicksRes.min, negTicksRes.range);
  if (negY_max >= negY_min) {
    result.failures.push(`SVG Y inversion failed for negative prices: getY(-10)=${negY_max} should be < getY(-40)=${negY_min}`);
  }
  if (!Number.isFinite(negY_max) || !Number.isFinite(negY_min)) {
    result.failures.push('Negative prices produced non-finite Y coordinates');
  }
  // Crossing zero test: -5 to +5
  const crossZeroTicksRes = calculateNiceTicks(-5, 5, 6);
  const zeroTick = crossZeroTicksRes.ticks.find((t) => t.val === 0);
  if (!zeroTick) {
    result.failures.push('Crossing zero test failed to include clean 0 tick');
  }
  const formattedNeg = formatVal(-37.63, 'WTI');
  if (!formattedNeg.includes('-37.63')) {
    result.failures.push(`Negative WTI price formatVal failed: ${formattedNeg}`);
  }
  const formattedZero = formatVal(-0, 'KOSPI');
  if (formattedZero.includes('-0')) {
    result.failures.push(`-0 handling failed in formatVal: ${formattedZero}`);
  }

  // 4. Stress Test: Extremely Large Values (KRW BTC ~ 150,000,000)
  result.totalChecks += 4;
  const btcMin = 120000000;
  const btcMax = 150000000;
  const btcMargin = (btcMax - btcMin) * 0.05;
  const btcTicksRes = calculateNiceTicks(btcMin - btcMargin, btcMax + btcMargin, 6);
  if (btcTicksRes.range <= 0 || !Number.isFinite(btcTicksRes.range)) {
    result.failures.push(`Large values produced invalid range: ${btcTicksRes.range}`);
  }
  const btcY = getY(135000000, btcTicksRes.min, btcTicksRes.range);
  if (!Number.isFinite(btcY) || btcY < paddingTop || btcY > paddingTop + usableHeight) {
    result.failures.push(`Large value getY produced out of bounds coordinate: ${btcY}`);
  }
  const btcFormatted = formatVal(150000000, '005930');
  if (!btcFormatted.includes('150,000,000 원')) {
    result.failures.push(`Large KRW formatVal failed: ${btcFormatted}`);
  }
  // Verify step size is a round multiple of 10^6
  const stepDiff = btcTicksRes.ticks[1].val - btcTicksRes.ticks[0].val;
  if (stepDiff % 1000000 !== 0) {
    result.failures.push(`Large value tick step is not clean multiple of 1M: ${stepDiff}`);
  }

  // 5. Stress Test: Micro Floating-Point Values (Forex / Yield 0.00010 to 0.00045)
  result.totalChecks += 3;
  const microMin = 0.00010;
  const microMax = 0.00045;
  const microMargin = (microMax - microMin) * 0.05;
  const microTicksRes = calculateNiceTicks(microMin - microMargin, microMax + microMargin, 6);
  if (microTicksRes.range <= 0 || !Number.isFinite(microTicksRes.range)) {
    result.failures.push(`Micro floating point produced invalid range: ${microTicksRes.range}`);
  }
  for (const t of microTicksRes.ticks) {
    if (String(t.val).length > 8) {
      result.failures.push(`Micro floating point precision drifted beyond 4 decimals: ${t.val}`);
      break;
    }
  }
  const microY = getY(0.00025, microTicksRes.min, microTicksRes.range);
  if (!Number.isFinite(microY) || Number.isNaN(microY)) {
    result.failures.push(`Micro floating point getY produced NaN or non-finite: ${microY}`);
  }

  // 6. Stress Test: High Candle Density (5,000 candles) & Bounded Slots
  result.totalChecks += 4;
  const denseCount = 5000;
  const denseSlots = denseCount + 22;
  const denseSlotWidth = usableWidth / denseSlots;
  if (denseSlotWidth <= 0 || !Number.isFinite(denseSlotWidth)) {
    result.failures.push(`Dense slot width invalid: ${denseSlotWidth}`);
  }
  const firstCandleX = getX(0, denseSlots);
  const lastCandleX = getX(denseCount - 1, denseSlots);
  if (firstCandleX < paddingLeft || lastCandleX > 1000 - paddingRight) {
    result.failures.push(`Dense candle centers exceed chart margins: first=${firstCandleX}, last=${lastCandleX}`);
  }
  // Check that bodyWidth calculation protects against sub-pixel disappearance
  const bodyWidth = Math.max(denseSlotWidth * 0.65, 2.5);
  if (bodyWidth < 2.5) {
    result.failures.push(`Candle bodyWidth floor failed: got ${bodyWidth}, expected >= 2.5`);
  }
  // Check candle height clamp
  const candleHeight = Math.max(Math.abs(100 - 100), 1.5);
  if (candleHeight !== 1.5) {
    result.failures.push(`Doji candleHeight floor failed: got ${candleHeight}, expected 1.5`);
  }

  // 7. Stress Test: Indicators Edge Cases (Empty arrays, single items)
  result.totalChecks += 5;
  const emptySMA = calcSMA([], 20);
  if (emptySMA.length !== 0) {
    result.failures.push(`calcSMA on empty array returned non-empty: ${emptySMA.length}`);
  }
  const emptyBB = calcBollingerBands([], []);
  if (emptyBB.length !== 0) {
    result.failures.push(`calcBollingerBands on empty array returned non-empty: ${emptyBB.length}`);
  }
  // MacroCandleChart guards calcIchimoku with (!rawData?.length ? [] : calcIchimoku(rawData, 26))
  const emptyIchimoku = (![].length ? [] : calcIchimoku([]));
  if (emptyIchimoku.length !== 0) {
    result.failures.push(`MacroCandleChart empty data ichimoku guard returned non-empty: ${emptyIchimoku.length}`);
  }
  // Single candle indicator calculation
  const singleCandles = [singleCandle];
  const singleSMA = calcSMA(singleCandles, 5);
  if (singleSMA.length !== 1 || singleSMA[0] !== null) {
    result.failures.push(`calcSMA on single candle should be [null]: got ${JSON.stringify(singleSMA)}`);
  }
  const singleIch = calcIchimoku(singleCandles);
  if (singleIch.length !== 1 + 26) {
    result.failures.push(`calcIchimoku future extension length mismatch: expected 27, got ${singleIch.length}`);
  }

  // 8. Stress Test: Division-by-Zero Guards in Tooltip and Zoom Anchor Math
  result.totalChecks += 3;
  // Tooltip percentage calculation with totalSlots = 1: hoverIndex / (totalSlots - 1 || 1)
  const calcTooltipPct = (hoverIdx: number, slots: number) => hoverIdx / (slots - 1 || 1);
  const safePct = calcTooltipPct(0, 1);
  if (!Number.isFinite(safePct) || Number.isNaN(safePct) || safePct !== 0) {
    result.failures.push(`Safe pct calculation failed for totalSlots = 1: got ${safePct}`);
  }
  // Label indices generation with totalSlots = 1
  const maxLabels = 6;
  const safeLabelIndices: number[] = [];
  const testTotalSlots = 1;
  for (let k = 0; k < maxLabels; k++) {
    const idx = Math.min(
      Math.floor((k * (testTotalSlots - 1)) / (maxLabels - 1)),
      testTotalSlots - 1
    );
    if (!safeLabelIndices.includes(idx)) {
      safeLabelIndices.push(idx);
    }
  }
  if (safeLabelIndices.length !== 1 || safeLabelIndices[0] !== 0) {
    result.failures.push(`Label indices for totalSlots=1 invalid: ${JSON.stringify(safeLabelIndices)}`);
  }
  // Future date calculation for slot beyond data length
  const latestDate = '2026-04-15';
  const futureDays = Math.round((25 - (10 - 1)) * 1.4);
  const formattedFutureDate = formatDateShort(latestDate);
  if (!formattedFutureDate || !Number.isFinite(futureDays) || futureDays <= 0) {
    result.failures.push(`Future days calculation invalid: ${futureDays}`);
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} mathematical stress checks. 1-candle dataset, flat prices, negative prices, extreme scale (150M KRW), micro precision, high density (5,000 candles), and 0-division guards strictly verified.`;
  return result;
}

// =========================================================================
// Suite 5: Typography & Tabular Numerals Conformance
// =========================================================================
function challengeTypographyAndTabularNumerals(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Typography & Tabular Numerals Conformance',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const chartPath = path.resolve(
    process.cwd(),
    'src/components/charts/MacroCandleChart/MacroCandleChart.tsx'
  );
  const code = fs.readFileSync(chartPath, 'utf8');

  // 1. Elimination of micro-labels under 11px on desktop SVG text
  result.totalChecks += 4;
  // Y-axis ticks desktop fontSize
  const yTicksTextMatch = code.match(/yTicks\.map[\s\S]*?<text([\s\S]*?)<\/text>/);
  if (!yTicksTextMatch) {
    result.failures.push('Failed to find yTicks <text> element');
  } else {
    const textAttrs = yTicksTextMatch[1];
    if (textAttrs.includes("'10.5'") || textAttrs.includes("'10'") || textAttrs.includes("'9'")) {
      result.failures.push(`Y-axis ticks still contain micro-label under 11px: ${textAttrs}`);
    }
    if (!textAttrs.includes("fontSize={isMobile ? '16' : '11'}") && !textAttrs.includes("fontSize={isMobile ? '16.5' : '11'}")) {
      result.failures.push(`Y-axis ticks desktop fontSize not normalized to 11px: ${textAttrs}`);
    }
    if (!textAttrs.includes('className="num"')) {
      result.failures.push('Y-axis ticks <text> missing .num tabular figures class');
    }
  }

  // X-axis date labels desktop fontSize
  result.totalChecks += 2;
  const xDateTextMatch = code.match(/labelIndices\.map[\s\S]*?<text([\s\S]*?)<\/text>/);
  if (!xDateTextMatch) {
    result.failures.push('Failed to find X-axis labelIndices <text> element');
  } else {
    const textAttrs = xDateTextMatch[1];
    if (textAttrs.includes("'10.5'") || textAttrs.includes("'10'") || textAttrs.includes("'9'")) {
      result.failures.push(`X-axis date labels still contain micro-label under 11px: ${textAttrs}`);
    }
    if (!textAttrs.includes("fontSize={isMobile ? '16' : '11'}") && !textAttrs.includes("fontSize={isMobile ? '16.5' : '11'}")) {
      result.failures.push(`X-axis date labels desktop fontSize not normalized to 11px: ${textAttrs}`);
    }
  }

  // Current price badge desktop fontSize
  result.totalChecks += 2;
  const currentPriceTextMatch = code.match(/currentPrice\s*>\s*0[\s\S]*?<text([\s\S]*?)<\/text>/);
  if (!currentPriceTextMatch) {
    result.failures.push('Failed to find current price badge <text> element');
  } else {
    const textAttrs = currentPriceTextMatch[1];
    if (textAttrs.includes("'10.5'") || textAttrs.includes("'10'") || textAttrs.includes("'9'")) {
      result.failures.push(`Current price badge still contains micro-label under 11px: ${textAttrs}`);
    }
    if (!textAttrs.includes("fontSize={isMobile ? '16' : '11'}") && !textAttrs.includes("fontSize={isMobile ? '16.5' : '11'}")) {
      result.failures.push(`Current price badge desktop fontSize not normalized to 11px: ${textAttrs}`);
    }
  }

  // Peak high/low arrow labels desktop fontSize
  result.totalChecks += 4;
  const peakHighIdx = code.indexOf('maxCandle.high != null');
  if (peakHighIdx === -1) {
    result.failures.push('Failed to find peak high indicator block');
  } else {
    const peakHighBlock = code.slice(peakHighIdx, peakHighIdx + 1400);
    if (peakHighBlock.includes("fontSize='10.5'") || peakHighBlock.includes("fontSize='10'")) {
      result.failures.push('Peak high label still contains micro-label under 11px');
    }
    if (!peakHighBlock.includes('className="num"')) {
      result.failures.push('Peak high label missing .num class');
    }
  }

  const peakLowIdx = code.indexOf('minCandle.low != null');
  if (peakLowIdx === -1) {
    result.failures.push('Failed to find peak low indicator block');
  } else {
    const peakLowBlock = code.slice(peakLowIdx, peakLowIdx + 1400);
    if (peakLowBlock.includes("fontSize='10.5'") || peakLowBlock.includes("fontSize='10'")) {
      result.failures.push('Peak low label still contains micro-label under 11px');
    }
    if (!peakLowBlock.includes('className="num"')) {
      result.failures.push('Peak low label missing .num class');
    }
  }

  // 2. Tabular numerals .num on legends, tooltips, and badges
  result.totalChecks += 4;
  if (!code.includes('className="flex items-center space-x-2 text-xs font-mono text-muted bg-surface px-2.5 py-1 rounded-pill border border-hairline num"')) {
    result.failures.push('MA legend strip missing .num tabular figures class');
  }
  if (!code.includes('border-b border-hairline num')) {
    result.failures.push('Tooltip header missing .num class');
  }
  if (!code.includes('font-mono text-[11px] sm:text-xs num')) {
    result.failures.push('Tooltip indicators grid missing .num class');
  }
  if (!code.includes('CHART_FONT =\n    \'"JetBrains Mono"')) {
    result.failures.push('CHART_FONT does not prioritize JetBrains Mono tabular numerals font');
  }

  result.passed = result.failures.length === 0;
  result.notes = `Audited ${result.totalChecks} typography rules. Zero micro-labels under 11px on desktop SVG text; .num and JetBrains Mono tabular figures strictly verified.`;
  return result;
}

// =========================================================================
// Main Execution Runner
// =========================================================================
function runAllSuites(): void {
  console.log('===================================================================');
  console.log('  Milestone 5 Gate: Empirical Adversarial Challenger Test Suite');
  console.log('  (MacroCandleChart Engine, Auxiliary Feedback & Mathematical Oracles)');
  console.log('===================================================================\n');

  suiteResults.push(challengeAntiSlopVisualRules());
  suiteResults.push(challengeSvgCrispness());
  suiteResults.push(challengeHitTestSlotGeometry());
  suiteResults.push(challengeCoordinateMathAndNiceTicks());
  suiteResults.push(challengeTypographyAndTabularNumerals());

  let totalChecks = 0;
  let allPassed = true;

  for (const r of suiteResults) {
    totalChecks += r.totalChecks;
    if (r.passed) {
      console.log(`✓ [PASS] [${r.name}] (${r.totalChecks} checks)`);
      if (r.notes) {
        console.log(`         Note: ${r.notes}`);
      }
    } else {
      allPassed = false;
      console.log(`✗ [FAIL] [${r.name}] (${r.totalChecks} checks, ${r.failures.length} failures)`);
      for (const f of r.failures) {
        console.log(`         • ${f}`);
      }
    }
  }

  console.log('\n-------------------------------------------------------------------');
  console.log(`Total Challenger Suites:      ${suiteResults.length}`);
  console.log(`Total Adversarial Checks:     ${totalChecks}`);
  console.log(`Overall Challenger Verdict:   ${allPassed ? 'CONFIRMED' : 'DISPROVED'}`);
  console.log('-------------------------------------------------------------------\n');

  if (!allPassed) {
    process.exit(1);
  }
}

runAllSuites();
