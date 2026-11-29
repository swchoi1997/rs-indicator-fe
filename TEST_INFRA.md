# TEST_INFRA — E2E Testing Infrastructure

## 1. Test Philosophy

The `rs-indicator-fe` test architecture is built on four core testing principles:

1. **Opaque-Box & Requirement-Driven**:
   Tests verify observable behavior, URL query state synchronization, visual design contracts, mathematical calculations, and user analysis workflows. Verification is derived directly from `PROJECT.md`, `DESIGN.md`, and `ORIGINAL_REQUEST.md`, independent of internal React implementation minutiae.

2. **Progressive Testability**:
   Verification must not depend on features more complex than what is currently under test. Pre-milestone baseline code is progressively testable, allowing clean passes while actively logging escalation notices for pending milestone cleanups (such as M3 Feature 9 Sparkline gradient elimination).

3. **Deterministic & Isolated Execution**:
   Tests are self-contained, execute in memory in < 100ms without flaky external network or port dependencies, and run reliably in CI and sandbox environments with exit code 0/1.

4. **Editorial Visual Anti-Slop Audit**:
   Beyond standard functional tests, the test suite verifies strict compliance with the `DESIGN.md` editorial financial terminal design system and anti-slop rules derived from `design-taste-frontend` (`scripts/inspect.mjs` and `scripts/lib/rules.mjs`).

---

## 2. Feature Inventory & Tier Mapping

| Feature # | Feature Name | Tier | Primary Test File | Invariants Verified |
|---|---|---|---|---|
| 1 | Global Token Architecture | Tier 1 / Visual | `tests/visual-design-rules.test.ts` | Monochrome canvas (`#ffffff`/`#121212`), 7 pastel blocks (`#dceeb1`, `#c5b0f4`, `#f4ecd6`, `#efd4d4`, `#c8e6cd`, `#f3c9b6`, `#1f1d3d`), 50px pill radius |
| 2 | Typography Scale & Tabular Numerals | Tier 1 / Visual | `tests/visual-design-rules.test.ts` | Variable weights, JetBrains Mono font stack, tabular numerals for financial figures |
| 3 | Oxlint Configuration | Tier 1 | `tests/tier1-feature-coverage.test.ts` | Oxlint verification on `src`, `tests`, and `scripts` |
| 4 | Header Component Refactor | Tier 1 / Tier 4 | `tests/tier4-application-scenarios.test.ts` | Editorial text mark, `onGoHome` navigation contract, no glass blur |
| 5 | Sidebar Component Refactor | Tier 1 / Tier 3 | `tests/tier3-cross-feature.test.ts` | Desktop navigation, active menu item state, 1px hairline dividers |
| 6 | MobileDock Component Refactor | Tier 1 / Tier 2 | `tests/tier2-boundary-corner.test.ts` | Touch target height >= 44px, bottom mobile dock state |
| 7 | Choice View Redesign | Tier 1 / Tier 4 | `tests/tier1-feature-coverage.test.ts` | Dual path routing (Routine in `block-lilac`, Briefing in `block-mint`), 50px pill CTA |
| 8 | Summary View Redesign | Tier 1 / Tier 4 | `tests/tier4-application-scenarios.test.ts` | Zero cookie-cutter sparklines, block-lime macro/rates framing, zero emoji |
| 9 | Sparkline Anti-Slop Cleanup | Visual | `tests/visual-design-rules.test.ts` | Detection and elimination of `<linearGradient>` and bezier smoothing (M3 milestone tracking) |
| 10 | DateRangeControls Refactor | Tier 1 / Tier 2 | `tests/tier1-feature-coverage.test.ts` | Quick period presets (1M, 3M, 6M, 1Y, 2Y, 3Y), period type toggles |
| 11 | InvestorNetView Table Neutralization | Tier 1 / Tier 2 | `tests/tier1-feature-coverage.test.ts` | Neutral headers, right-aligned tabular numbers, currency table format |
| 12 | Investor Cumulative & Daily Net Neutralization | Tier 1 / Tier 3 | `tests/tier1-feature-coverage.test.ts` | Merged 주체별 누적 수급 page, weekly fixed + 2Y default (unlocked range), subject palette, legacy code mapping |
| 13 | PolicyRatesView Editorial Layout | Tier 1 / Tier 4 | `tests/tier4-application-scenarios.test.ts` | Hairline-divided cards, policy rates comparison routing |
| 14 | Market Index & Macro Indicator Views | Tier 1 / Tier 3 | `tests/tier1-feature-coverage.test.ts` | 3-column summary cards, weight contrast, no pulsing attention dots |
| 15 | StockCandleView Alignment | Tier 1 / Tier 4 | `tests/tier4-application-scenarios.test.ts` | Session toggle pills, KRX official previous close display |
| 16 | MacroCandleChart Polishing | Tier 4 | `tests/tier4-application-scenarios.test.ts` | Handcrafted SVG calculations (20MA, Bollinger Bands, Ichimoku cloud) |
| 17 | Auxiliary Feedback Components | Tier 2 | `tests/tier2-boundary-corner.test.ts` | Empty state handling ("데이터가 없습니다."), null/empty recovery |
| 18 | E2E Testing Suite (Tiers 1-4) | All | `scripts/run-e2e.mjs` | Full test runner executing 27 assertions across 5 suites |
| 19 | Production Hardening | Tier 2 / Tier 3 | `tests/tier2-boundary-corner.test.ts` | Storage failure recovery, extreme numerical limits, malformed URLs |

---

## 3. Complete 19-Route Coverage Mapping

The test suite exercises all 19 functional routes across 5 categories in `tests/tier1-feature-coverage.test.ts` and `tests/tier4-application-scenarios.test.ts`:

### 1. HOME (2 Views)
- `?category=HOME&item=HOME` — Editorial Choice View (Routine & Briefing)
- `?category=HOME&item=SUMMARY` — Daily Briefing Summary Dashboard

### 2. INVESTOR (4 Routes)
- `?category=INVESTOR&item=INVESTOR_CUM&symbol=FOREIGNER,INDIVIDUAL,INSTITUTION,PENSION` — 주체별 누적 수급 (주봉 고정, 기본 2년)
- Legacy `FOREIGNER_2Y_CUM` / `MAIN_3SUB_CUM` deep links resolve to `INVESTOR_CUM`
- `?category=INVESTOR&item=INVESTOR_DAILY_NET&symbol=ALL` — 주체별 순매수 1일 집계
- `?category=INVESTOR&item=INVESTOR_NET&symbol=ALL` — 주체별 일별 순매수

### 3. MACRO (7 Routes)
- `?category=MACRO&item=US10Y&symbol=US10Y` — 미국채 10년물 금리
- `?category=MACRO&item=KR_BOND_3Y&symbol=KR_BOND_3Y` — 한국 국고채 3년물 금리
- `?category=MACRO&item=GOLD&symbol=GOLD` — 금 선물(GOLD)
- `?category=MACRO&item=WTI&symbol=WTI` — WTI 유가 선물
- `?category=MACRO&item=USDKRW&symbol=USDKRW` — 원/달러 환율
- `?category=MACRO&item=USDJPY&symbol=USDJPY` — 달러/엔 환율
- `?category=MACRO&item=POLICY_RATES&symbol=ALL` — 주요국 기준금리 비교

### 4. MARKET (4 Routes)
- `?category=MARKET&item=KOSPI&symbol=KOSPI` — 코스피 지수
- `?category=MARKET&item=KOSDAQ&symbol=KOSDAQ` — 코스닥 지수
- `?category=MARKET&item=NASDAQ&symbol=^IXIC` — 나스닥 지수
- `?category=MARKET&item=S&P500&symbol=^GSPC` — S&P500 지수

### 5. STOCK / STOCK_US (6 Routes)
- `?category=STOCK&item=005930&symbol=005930` — 삼성전자 (국내)
- `?category=STOCK&item=000660&symbol=000660` — SK하이닉스 (국내)
- `?category=STOCK&item=035420&symbol=035420` — NAVER (국내)
- `?category=STOCK_US&item=NVDA&symbol=NVDA` — 엔비디아 (미국)
- `?category=STOCK_US&item=GOOGL&symbol=GOOGL` — 구글 (미국)
- `?category=STOCK_US&item=ORCL&symbol=ORCL` — 오라클 (미국)

---

## 4. Test Suite Architecture

```
rs-indicator-fe/
├── scripts/
│   └── run-e2e.mjs                     # Standalone CLI test runner (exit code 0/1)
├── tests/
│   ├── harness.ts                      # Core assertion engine (expect, describe, it, runAllSuites)
│   ├── navigationSimulator.ts          # Opaque-box URL, history stack, and route state simulator
│   ├── tier1-feature-coverage.test.ts  # Tier 1: 19 features, 18 routes, formatters & sync badges
│   ├── tier2-boundary-corner.test.ts   # Tier 2: Empty states, storage failure, extreme numbers, touch target
│   ├── tier3-cross-feature.test.ts     # Tier 3: Theme x Route, Date Preset x Period, History back/forward
│   ├── tier4-application-scenarios.test.ts # Tier 4: Morning Routine, Briefing, Investor Cumulative, Candle buffer
│   └── visual-design-rules.test.ts     # Visual: DESIGN.md tokens, anti-slop rules, tabular numerals
```

---

## 5. Execution Commands

### Run Full Test Suite
```bash
npm test
```
or
```bash
npm run test:e2e
```
or directly via Node:
```bash
node scripts/run-e2e.mjs
```

### Run with JSON Report Output
```bash
node scripts/run-e2e.mjs --json
```
Saves test results to `test-results.json` at project root.

---

## 6. Coverage & Quality Thresholds

| Metric | Threshold | Current Result | Status |
|---|---|---|---|
| Route Coverage | 100% (18/18 routes) | 100% | PASS |
| Feature Coverage | 100% (19/19 features) | 100% | PASS |
| Test Execution Time | < 1,000ms | ~25-45ms | PASS |
| TypeScript Check | Zero errors (`tsc -b`) | 0 errors | PASS |
| Lint Check | Zero errors (`oxlint tests scripts`) | 0 warnings, 0 errors | PASS |
| Exit Code Contract | 0 on pass, 1 on fail | 0 | PASS |
