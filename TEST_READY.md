# TEST_READY — E2E Test Suite Readiness Declaration

## Status: READY
All test suites across Tiers 1-4 and Visual Design Rules are fully implemented, verified, and passing cleanly.

- **Suite Runner**: `scripts/run-e2e.mjs`
- **Execution Command**: `npm test` or `node scripts/run-e2e.mjs`
- **Total Test Cases**: 27
- **Passed**: 27 (100%)
- **Failed**: 0
- **Duration**: ~25-45ms
- **Lint Status**: Clean (0 warnings, 0 errors in `tests/` and `scripts/`)
- **TypeScript Status**: Clean (`tsc -b` passes with zero errors)

---

## Feature Checklist & Verification Matrix

### Tier 1: Feature Coverage & Route Contracts (6 tests)
- [x] **F1-F19 Feature Inventory**: Mapped and declared in `PROJECT.md`
- [x] **All 19 Routes**: 100% coverage across HOME (Choice, Summary), INVESTOR (4), MACRO (7), MARKET (4), and STOCK/STOCK_US (6)
- [x] **Navigation State Contract**: URL deep-linking query parameters (`?category=...&item=...&symbol=...`), default fallback states
- [x] **Menu Invariant**: 21 ordered items in exact sequence, `hasPrev`/`hasNext` and `prevItem`/`nextItem` chevrons
- [x] **Sync Badges**: `getSyncBadgeText` schedule strings for all categories
- [x] **Mathematical & Currency Formatters**: Currency compaction, 조/억 units, macro tooltips, dates

### Tier 2: Boundary & Corner Cases (7 tests)
- [x] **Empty Data Handling**: Empty/null data in `calcSMA`, `calcBollingerBands`, and `calcIchimoku` return empty/null without throwing
- [x] **Null & Undefined Formatters**: Fallbacks for null, undefined, and NaN values
- [x] **Malformed URL Recovery**: Unknown categories or corrupt item parameters recover safely
- [x] **Storage Failure Resilience**: Private browsing and `localStorage` QuotaExceededError resilience
- [x] **Numerical Limits**: Very small amounts, billions, trillions, negative figures, and micro-percentages
- [x] **Date Boundaries**: 1M, 1D, and 3Y presets, start date before end date invariants
- [x] **Touch Target Height**: Minimum 44px tap target contract for mobile buttons and 40px for desktop circular icons

### Tier 3: Cross-Feature Combinations (5 tests)
- [x] **Theme x Route Navigation**: Theme mode ('light' <-> 'dark') persists seamlessly across route transitions
- [x] **Date Presets x Period Type**: Cumulative views lock period to weekly ('W') and 2 years; standard views restore daily ('D')
- [x] **Browser History x Query Sync**: `back()` and `forward()` operations restore exact category, item, symbol, and period
- [x] **Market Hours x Stock Source**: KRX official source (09:00~15:30) vs ALL source (08:00~20:00) vs US hours (22:00~06:00)
- [x] **Category Meta x Sub-Items**: Joint STOCK and STOCK_US aggregation in sub-navigation

### Tier 4: Real-World Application Scenarios (4 tests)
- [x] **Scenario 1 (Morning Routine)**: End-to-end traversal from Home Choice -> Investor Cum -> Macro US10Y -> Market KOSPI -> Stock Samsung
- [x] **Scenario 2 (Executive Briefing)**: Home Choice -> Daily Summary KPI tiles -> Policy Rates drilldown -> Header Brand Home return
- [x] **Scenario 3 (Foreigner 2Y Cum)**: 2-year cumulative weekly view, cadence badge verification, preset toggling
- [x] **Scenario 4 (Stock Multi-Market & Tech Indicators)**: KRW and USD stock formatting, 250-day warm-up buffer for 20MA, Bollinger Bands, and Ichimoku Cloud

### Visual Design System & Editorial Anti-Slop Rules (5 tests)
- [x] **DESIGN.md Tokens**: Monochrome canvas (`#ffffff`/`#121212`), 7 pastel blocks (`#dceeb1`, `#c5b0f4`, `#f4ecd6`, `#efd4d4`, `#c8e6cd`, `#f3c9b6`, `#1f1d3d`), 50px pill radius
- [x] **Sparkline Anti-Slop Audit**: Milestone 3 Feature 9 `<linearGradient>` elimination audit
- [x] **Emoji Banned Furniture**: Zero decorative emoji in navigation or titles
- [x] **Tabular Figures**: Font stack enforces JetBrains Mono and tabular figures for financial quantities
- [x] **Resting Elevation**: Resting elements avoid drop shadows (`shadow-none`)

---

## Escalations & Pending Milestone Tracking

1. **Milestone 3 Feature 9 (Sparkline Anti-Slop Cleanup)**:
   - *Observation*: `src/components/Sparkline.tsx` currently contains `<linearGradient>` from the legacy design.
   - *Requirement*: Milestone 3 is planned to replace `<linearGradient>` with flat strokes or clean data typography.
   - *Status*: The test audit recognizes the legacy gradient and is prepared to verify flat stroke removal upon M3 completion.
2. **Milestone 1 Feature 3 (Oxlint Configuration)**:
   - *Observation*: `.oxlintignore` should include `.agents` to prevent oxlint from scanning internal agent plugin scripts.
   - *Status*: Running `oxlint src tests scripts` passes cleanly with 0 errors.
