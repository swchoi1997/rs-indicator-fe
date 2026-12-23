# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Vite + React 19 SPA (TypeScript, Tailwind v4, recharts / lightweight-charts) for the Indicator Tracker. Backend lives in a separate repo (`rs-indicator`). Keywords: **MUST** · **NEVER** · **CRITICAL**.

> CRITICAL: This is NOT Next.js. NEVER use App Router, Server Components, `'use client'`, or `next/*`.

## Workflow (CRITICAL)

1. Visual work (colors, typography, spacing, components, responsive): MUST Read `DESIGN.md` first.
2. Fact-check (below) any API you are unsure of. Follow existing idioms; UI text and comments stay in Korean.
3. If `src/api/types.ts` or `src/api/client.ts` changed, run the API contract checklist and report the result.
4. Verify with `npm run build && npm run lint`. NEVER report an unrun check as passing.

## Commands

```bash
npm install
npm run dev     # :5173, proxies /api → http://localhost:8000
npm run build   # includes tsc -b; fails on unused locals/params
npm run lint    # oxlint
```

Deploy: Vercel. `vercel.json` rewrites `/api/*` to `https://api.rsindicatortracker.xyz`.

## Architecture

- No router library. Views are driven by the backend menu tree (`/api/v1/menu/tree`, `src/api/menu.ts`): `target_type` / `target_symbol` decide what renders. The current view is restored from the URL path first (`/stock/005930`, `/market/kospi`; mapping in `src/utils/routePath.ts`, legacy `?category=` links are redirected), then `localStorage` for the bare `/`.
- Most logic lives in `src/App.tsx` (~4k lines), including the custom SVG `MacroCandleChart` (MA / Bollinger / Ichimoku). Other screens: `src/components/`.
- SEO (TODO 050): `vite build` ends with the `seo-pages` plugin (`vite.config.ts`), which fetches the prod menu tree + tracked stocks (falls back to `ORDERED_MENU_ITEMS`) and writes `dist/<route>.html` (per-route Korean title/description/canonical/OG from `src/seo/routeMeta.ts`), `sitemap.xml`, `robots.txt`; `vercel.json` `cleanUrls` serves them at `/<route>`. `src/seo/*` is loaded via `runnerImport`, so keep its value imports with explicit `.ts`. Head tags the build rewrites must stay in `index.html`. `useDocumentMeta` updates them on in-app navigation; unknown paths get `noindex` (`src/main.tsx`).
- `src/utils/analytics.ts` pings `/api/v1/analytics/ping` (feeds DAU/WAU/MAU and a Telegram report batch; the admin `방문 통계` section `#stats`, `src/components/admin/stats/`, reads `GET /admin/analytics/live` every 30 s while visible).

## Rules

### Structure

- MUST ensure true dual-viewport responsiveness (Mobile & Desktop):
  - Mobile (≤768px): Optimize for touch targets (minimum 44px/48px), one-handed navigation (e.g. bottom dock/sheets), avoid horizontal content overflow, and keep charts readable without text overlapping.
  - Desktop (≥1024px): Utilize wide-screen space efficiently with multi-column grids, sidebar navigation, and detailed data tables.
  - NEVER design or verify a feature for only one viewport size.

- MUST call the API only through the axios instance and typed functions in `src/api/client.ts` (`baseURL: '/api/v1'`). NEVER call `axios`/`fetch` directly in components.
- MUST define response types in `src/api/types.ts` and import them with `import type` (`verbatimModuleSynta,x`).
- MUST put new screens/charts in `src/components/`. NEVER grow `App.tsx` further. Keep moves of existing code separate from behavior changes.
- Imports: match existing relative imports (`@/` alias is configured but unused).

### Fetching / state

- MUST give `useEffect` fetches exact deps and discard stale results on unmount or dep change (cancelled flag or `AbortController`).
- MUST run independent requests in parallel with `Promise.all`.
- MUST handle loading, error, and empty states. Empty state follows the existing "데이터가 없습니다." pattern.
- MUST leave aggregates (cumulative, net buys) to the backend. Only chart-derived indicators (MA, Bollinger, Ichimoku) are computed here, with `useMemo`.
- MUST wrap `localStorage` access in `try/catch` (see `utils/analytics.ts`).
- NEVER swallow errors in `catch`. At minimum `console.error` and show a user-visible error state.

### Styling / charts

- MUST follow `DESIGN.md` for colors, typography, spacing, radius, and responsive behavior. On conflict with existing component styles, **`DESIGN.md` takes precedence**. New or modified code MUST match `DESIGN.md`.
- NEVER copy existing hardcoded colors (e.g. `#C4C7C5`, `#E0E2EC`) into new code. Use `DESIGN.md` tokens.
- NEVER redesign screens outside the requested scope. Align only what the task touches.
- Use Tailwind v4 utilities. `clsx` + `tailwind-merge` are installed for conditional classes.
- MUST handle both dark and light themes (`theme` prop, default `dark`), including chart colors.
- MUST NOT break mobile (≤640px) or touch behavior (pinch-zoom, pan).
- MUST use `lucide-react` for icons and `dayjs` for dates. NEVER add libraries with the same role.

### TypeScript / lint

- NEVER hide type errors with `any`, `@ts-ignore`, or `as unknown as`.
- MUST follow hook rules (`react/rules-of-hooks` = error). Conditional early returns go AFTER all hook calls.

## Fact-check (CRITICAL)

- NEVER use a prop, library option, or API field you have not verified.
- Verify in order: version in `package.json` / `package-lock.json` → types in `node_modules/<pkg>/**/*.d.ts` → official docs for that version.
- MUST Grep a project function's definition before calling it. If unverifiable, leave it out and say so.
- NEVER add a dependency without proposing reason + version and getting approval.

## API contract checklist (MUST when `types.ts` / `client.ts` change)

- [ ] Types match the backend Pydantic models (in `../rs-indicator/app/api/endpoints/` if available, else the live `/docs`): exact snake_case names
- [ ] `Optional[X]` → `X | null` (`?` only if the field can be absent); dates → ISO `string`; `Decimal` → `string`
- [ ] Query param names/defaults in `client.ts` match the endpoint signature
- [ ] Dev proxy (`vite.config.ts`) and `vercel.json` rewrites cover any new path
- [ ] New env vars use the `VITE_` prefix and are listed in `.env.example`. `VITE_*` is bundled publicly, so NEVER put secrets there
- [ ] `npm run build` passes
