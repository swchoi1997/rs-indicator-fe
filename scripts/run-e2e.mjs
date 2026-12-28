#!/usr/bin/env node
/**
 * Opaque-Box E2E Test Suite Runner for rs-indicator-fe
 * Executes every suite imported below (Tiers 1-5, visual design rules, feature suites).
 * Exits with code 0 on all passed, or code 1 on failure.
 */

import { runAllSuites } from '../tests/harness.ts';
import fs from 'node:fs';
import path from 'node:path';

// Import all test suites to register tests
import '../tests/tier1-feature-coverage.test.ts';
import '../tests/tier2-boundary-corner.test.ts';
import '../tests/tier3-cross-feature.test.ts';
import '../tests/tier4-application-scenarios.test.ts';
import '../tests/tier5-adversarial-functional.test.ts';
import '../tests/visual-design-rules.test.ts';
import '../tests/admin-collection.test.ts';
import '../tests/stock-trends.test.ts';
import '../tests/admin-collection-screen.test.ts';
import '../tests/admin-collection-dashboard.test.ts';
import '../tests/admin-path.test.ts';
import '../tests/admin-stock-add.test.ts';
import '../tests/home-model.test.ts';
import '../tests/investor-cumulative.test.ts';
import '../tests/candle-chart.test.ts';
import '../tests/macro-series.test.ts';
import '../tests/tradingview-model.test.ts';
import '../tests/us-stock-search.test.ts';
import '../tests/menu-order.test.ts';
import '../tests/market-index.test.ts';
import '../tests/ads.test.ts';
import '../tests/mobile-dock.test.ts';
import '../tests/period-range.test.ts';
import '../tests/route-path.test.ts';
import '../tests/route-meta.test.ts';
import '../tests/content-docs.test.ts';
import '../tests/markdown.test.ts';
import '../tests/notice-storage.test.ts';
import '../tests/visitor-stats.test.ts';
import '../tests/what-if-model.test.ts';
import '../tests/vote-model.test.ts';
import '../tests/vote-calendar.test.ts';
import '../tests/runner-model.test.ts';
import '../tests/runner-physics.test.ts';
import '../tests/temple-model.test.ts';
import '../tests/temple-chart-texture.test.ts';
import '../tests/temple-camera.test.ts';
import '../tests/temple-yard.test.ts';
import '../tests/temple-decor.test.ts';
import '../tests/temple-decor-us.test.ts';
import '../tests/temple-fireworks.test.ts';
import '../tests/temple-ant.test.ts';
import '../tests/temple-action-fx.test.ts';
import '../tests/temple-world.test.ts';
import '../tests/temple-indicators.test.ts';
import '../tests/temple-batches.test.ts';
import '../tests/temple-sign-prices.test.ts';
import '../tests/temple-notice-board.test.ts';
import '../tests/temple-fire-ice.test.ts';
import '../tests/temple-festival.test.ts';
import '../tests/section-tabs.test.ts';
import '../tests/site-route.test.ts';

const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');

async function main() {
  console.log('===============================================================');
  console.log('  rs-indicator-fe Opaque-Box E2E Test Suite (Tiers 1-5 & Visual)');
  console.log('===============================================================\n');

  const summary = await runAllSuites();

  // Group by suite
  const suites = new Map();
  for (const r of summary.results) {
    if (!suites.has(r.suite)) suites.set(r.suite, []);
    suites.get(r.suite).push(r);
  }

  for (const [suiteName, tests] of suites.entries()) {
    console.log(`\n• ${suiteName}`);
    for (const t of tests) {
      if (t.passed) {
        console.log(`    ✓ ${t.name} (${t.durationMs}ms)`);
      } else {
        console.log(`    ✗ ${t.name} (${t.durationMs}ms)`);
        console.error(`        Error: ${t.error?.message || t.error}`);
        if (t.error?.stack) {
          const lines = t.error.stack.split('\n').slice(1, 4).join('\n');
          console.error(`        ${lines}`);
        }
      }
    }
  }

  console.log('\n---------------------------------------------------------------');
  console.log(`  Total Tests: ${summary.total}`);
  console.log(`  Passed:      ${summary.passed}`);
  console.log(`  Failed:      ${summary.failed}`);
  console.log(`  Duration:    ${summary.durationMs}ms`);
  console.log('---------------------------------------------------------------\n');

  if (jsonOutput) {
    const outputPath = path.resolve(process.cwd(), 'test-results.json');
    fs.writeFileSync(outputPath, JSON.stringify(summary, null, 2), 'utf8');
    console.log(`JSON report saved to: ${outputPath}`);
  }

  if (summary.failed > 0) {
    console.error(`E2E Test Suite FAILED with ${summary.failed} failure(s).`);
    process.exit(1);
  } else {
    console.log('All E2E test suites PASSED cleanly!');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
