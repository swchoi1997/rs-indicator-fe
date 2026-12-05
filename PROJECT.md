# Project: rs-indicator-fe Production Editorial Refactoring

## Architecture
Single-Page Application built with React 19, Vite 8, and Tailwind CSS v4.
- **Routing & State**: Deep-linking URL query state (`?category=...&item=...&symbol=...`) handled by `src/hooks/useNavigation.ts` with `window.history.pushState` and `localStorage` caching.
- **Visual Design System**: Editorial financial terminal based on `DESIGN.md`:
  - Monochrome canvas (`#ffffff` / `#000000`, true neutral darks `#121212` / `#1E1E1E` for dark mode).
  - 7 oversized pastel color blocks (`block-lime: #dceeb1`, `block-lilac: #c5b0f4`, `block-cream: #f4ecd6`, `block-pink: #efd4d4`, `block-mint: #c8e6cd`, `block-coral: #f3c9b6`, `block-navy: #1f1d3d`).
  - 50px pill button silhouette (`rounded-pill`) for all primary/secondary CTAs; 32px pill presets.
  - Strict typography hierarchy: `figmaSans` / `Inter` with variable font weights carrying contrast; `figmaMono` / `JetBrains Mono` for uppercase eyebrows and tabular numerals (`tabular-nums`).
  - Flat elevation: 0 drop shadows on resting elements; 1px quiet hairline borders (`#e6e6e6` / `#2a2a2a`).
  - Zero tolerance for generic AI tells: no sparklines on KPI tiles, no area gradients, no icons in tinted circular discs, no rainbow palettes, no micro-labels under 11px, no glassmorphism, no emoji UI, no pulsing animation loops.
- **Data & Charting**:
  - Recharts for multi-series comparisons (strictly linear segments, single dominant hue + neutral steps).
  - Handcrafted SVG engine (`MacroCandleChart`) for candlestick, volume, MA, Bollinger Bands, and Ichimoku Cloud.
  - Korean market color semantics preserved: Red/Rose = Bullish/Up, Blue = Bearish/Down.
  - Mathematical integrity: 1-year pre-fetch warm-up buffer preserved for rolling indicators.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Global Token Architecture | `@theme` tokens in `src/index.css` for canvas, ink, hairlines, 7 pastels, pill radius | M1 | survey |
| 2 | Typography Scale & Tabular Numerals | Variable weight hierarchy without mid-gray soft opacity; `.num` tabular figures utility; remove `Outfit` | M1 | survey |
| 3 | Oxlint Configuration | Ignore `.agents` in `.oxlintignore` so `npm run lint` passes cleanly with zero errors | M1 | survey |
| 4 | Header Component Refactor | Editorial text mark, eliminate `backdrop-blur-md`, remove circular icon discs, flat bug modal | M2 | survey |
| 5 | Sidebar Component Refactor | Tone-step active pill navigation, clean footer links, remove boxed bug card, 1px hairlines | M2 | survey |
| 6 | MobileDock Component Refactor | Flat bottom dock, remove glass blur, clean editorial tab icons, minimal popover sheet | M2 | survey |
| 7 | Choice View Redesign | Dual path editorial cards: Routine in `block-lilac`, Briefing in `block-mint`, 50px pill CTAs | M3 | survey |
| 8 | Summary View Redesign | Eliminate cookie-cutter sparklines from all KPI tiles, frame Macro/Rates in `block-lime`, remove emoji | M3 | survey |
| 9 | Sparkline Anti-Slop Cleanup | Eliminate `<linearGradient>` and bezier smoothing; replace with flat strokes or clean data typography | M3 | survey |
| 10 | DateRangeControls Refactor | Flat toolbar container, 32px pill preset buttons, clean date inputs with hairline borders | M4 | survey |
| 11 | InvestorNetView Table Neutralization | Replace 10 rainbow table headers with neutral 12px sentence-case text and right-aligned tabular figures | M4 | survey |
| 12 | Investor Cumulative & Daily Net Neutralization | Linear segments (no monotone curves), primary accent + neutral steps (no rainbow lines) | M4 | survey |
| 13 | PolicyRatesView Editorial Layout | Hairline-divided spread cards, clean step-line color palette | M4 | survey |
| 14 | Market Index & Macro Indicator Views | Clean 3-column summary cards, weight-based contrast, remove pulsing attention dots | M4 | survey |
| 15 | StockCandleView Alignment | Session toggle pills, KRX official previous close display, clean metrics strip | M4 | survey |
| 16 | MacroCandleChart Polishing | Remove backdrop blur and heavy drop shadows from zoom toolbar/tooltips; JetBrains Mono; crisp SVG strokes | M5 | survey |
| 17 | Auxiliary Feedback Components | Remove circular discs from `EmptyState` and `LoadingSpinner`; minimal clean status typography | M5 | survey |
| 18 | E2E Testing Suite (Tiers 1-4) | Comprehensive opaque-box test runner covering all 18 routes, navigation, themes, and visual rules | E2E-Track | survey |
| 19 | Production E2E Verification & Adversarial Hardening | 100% pass on Tiers 1-4, followed by Tier 5 white-box coverage hardening with challenger | M6 | survey |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Design Tokens, Typography & Lint Config | `src/index.css`, `src/types/index.ts`, `src/utils/formatters.ts`, `.oxlintignore` | none | DONE |
| M2 | Navigation Shells (Header, Sidebar, Dock) | `src/components/Header.tsx`, `src/components/Sidebar.tsx`, `src/components/layout/MobileDock.tsx` | M1 | IN_PROGRESS |
| M3 | Home Dashboard Editorial & Mini Charts | `src/components/HomeDashboard.tsx`, `src/components/Sparkline.tsx` | M1 | PLANNED |
| M4 | Indicator Views & Filter Controls | `src/components/common/DateRangeControls.tsx`, `src/components/views/*` | M1 | PLANNED |
| M5 | Chart Engine & Auxiliary Polishing | `src/components/charts/MacroCandleChart/*`, `src/components/common/EmptyState.tsx`, `src/components/common/LoadingSpinner.tsx` | M1 | PLANNED |
| M6 | E2E Test Suite Pass & Adversarial Hardening | Full application E2E verification across Tiers 1-5 | M1, M2, M3, M4, M5, TEST_READY | PLANNED |
| E2E | E2E Test Suite Creation | `tests/*`, `scripts/run-e2e.mjs`, `TEST_INFRA.md`, `TEST_READY.md` | none (parallel track) | DONE |

## Interface Contracts

### M1 Tokens & Utilities ↔ M2, M3, M4, M5
- **Tailwind Tokens**:
  - Backgrounds: `bg-canvas` (`#ffffff` / `#121212`), `bg-surface` (`#ffffff` / `#1E1E1E`), `bg-surface-soft` (`#f7f7f5` / `#161616`)
  - Borders: `border-hairline` (`#e6e6e6` / `#2a2a2a`), `border-hairline-soft` (`#f1f1f1` / `#222222`)
  - Ink: `text-ink` (`#000000` / `#ededed`), `text-muted` (`#595959` / `#a3a3a3`)
  - Pastel Color Blocks: `bg-block-lime` (`#dceeb1`), `bg-block-lilac` (`#c5b0f4`), `bg-block-cream` (`#f4ecd6`), `bg-block-pink` (`#efd4d4`), `bg-block-mint` (`#c8e6cd`), `bg-block-coral` (`#f3c9b6`), `bg-block-navy` (`#1f1d3d`)
  - Radius: `rounded-pill` (`50px`), `rounded-panel` (`24px`), `rounded-input` (`8px`)
- **Typography Classes**:
  - Display: `font-display tracking-tight font-medium`
  - Body: `font-sans font-normal`
  - Tabular Numbers: `.num` or `font-sans tabular-nums`
  - Eyebrow: `font-mono text-xs uppercase tracking-wider`
- **Formatters Interface** (`src/utils/formatters.ts`):
  - Retain existing function signatures: `formatNumber(val, decimals)`, `formatKoreanAmount(val)`, `formatPercent(val)`, `formatDate(date, format)`. Return formatted string; formatting must not inject arbitrary HTML or change numerical value.

### Navigation State ↔ Views (M2, M3, M4)
- `useNavigation`:
  - Contract: `category`, `itemCode`, `symbol`, `navigateTo(category, itemCode, symbol?)`.
  - Invariant: Must strictly sync with `window.location.search` (`?category=...&item=...&symbol=...`).

### Chart Engine ↔ Views (M4 ↔ M5)
- `MacroCandleChart`:
  - Props: `data: CandleData[]`, `volumeData?: VolumeData[]`, `overlays: IndicatorConfig`, `onCrosshairMove?: ...`
  - Invariant: Pre-fetch 1-year buffer preserved in calling views for MA200 and Ichimoku warm-up.

## Code Layout
```
rs-indicator-fe/
├── .agents/                      # Agent orchestration metadata (DO NOT touch in app code)
├── .oxlintignore                 # Lint ignore rules (M1)
├── src/
│   ├── index.css                 # Global tokens, typography, @theme, .num utility (M1)
│   ├── types/                    # TypeScript interfaces & types (M1)
│   ├── utils/                    # Mathematics, indicators, formatters (M1)
│   ├── api/                      # Backend API client & Pydantic-mirrored types (Preserve intact)
│   ├── hooks/                    # useNavigation, useTheme (Preserve intact)
│   ├── components/
│   │   ├── Header.tsx            # Top application chrome (M2)
│   │   ├── Sidebar.tsx           # Desktop sidebar / mobile drawer (M2)
│   │   ├── layout/
│   │   │   └── MobileDock.tsx    # Mobile bottom navigation bar (M2)
│   │   ├── HomeDashboard.tsx     # Choice & Summary dashboard views (M3)
│   │   ├── Sparkline.tsx         # Flat-stroke miniature trendline (M3)
│   │   ├── common/
│   │   │   ├── DateRangeControls.tsx # Date filters & quick presets (M4)
│   │   │   ├── EmptyState.tsx        # Zero state feedback (M5)
│   │   │   ├── LoadingSpinner.tsx    # Loading indicator (M5)
│   │   │   └── ErrorBoundary.tsx     # React error boundary (Preserve)
│   │   ├── views/                # Domain views (M4)
│   │   │   ├── InvestorCumulativeView.tsx
│   │   │   ├── InvestorDailyNetView.tsx
│   │   │   ├── InvestorNetView.tsx
│   │   │   ├── MacroIndicatorView.tsx
│   │   │   ├── MarketIndexView.tsx
│   │   │   ├── PolicyRatesView.tsx
│   │   │   └── StockCandleView.tsx
│   │   └── charts/
│   │       └── MacroCandleChart/ # Handcrafted SVG candle/indicator engine (M5)
│   └── constants/                # Navigation items, market hours, policy rates (Preserve)
└── tests/                        # E2E test suite (E2E Track)
```
