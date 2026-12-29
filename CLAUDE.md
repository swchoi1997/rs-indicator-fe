# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Vite + React 19 SPA (TypeScript, Tailwind v4, recharts) for the Indicator Tracker. Backend lives in a separate repo (`rs-indicator`). Keywords: **MUST** · **NEVER** · **CRITICAL**.

> CRITICAL: This is NOT Next.js. NEVER use App Router, Server Components, `'use client'`, or `next/*`.

## Workflow (CRITICAL)

1. Visual work (colors, typography, spacing, components, responsive): MUST Read `DESIGN.md` and the tokens in `src/index.css` first (see Styling).
2. Fact-check (below) any API you are unsure of. Follow existing idioms; UI text and comments stay in Korean.
3. If `src/api/types.ts` or `src/api/client.ts` changed, run the API contract checklist and report the result.
4. Verify with `npm test && npm run lint && npm run build`. For a visual change, also look at the screen in a browser (mobile and desktop width, dark and light): the tests do not render anything. NEVER report an unrun check as passing.

## Commands

```bash
npm install
npm run dev     # :5173, proxies /api → http://localhost:8000
npm run build   # includes tsc -b; fails on unused locals/params
npm run lint    # oxlint
npm test        # ~1s; own runner (scripts/run-e2e.mjs + tests/harness.ts), no browser, no vitest
```

Deploy: Vercel. `vercel.json` rewrites `/api/*` to `https://api.rsindicatortracker.xyz`.

## Architecture

- **Public vs locked (CRITICAL, TODO 133):** only the temple (`/`, `/fun/temple`, unknown addresses) and `/privacy` are public. `src/components/SiteRoot.tsx` picks the screen from the address (`src/utils/siteRoute.ts`): `TempleApp`, or `SiteGate` (password) → lazy `App` with the indicator screens. Every move between the two goes through `SiteRoot`. `TempleApp` and `temple/` MUST NOT import indicator code or call an API route that needs login (the public list is `PUBLIC` in the backend's `tests/test_site_lock.py`; `tests/site-route.test.ts` checks). The login token is an HttpOnly cookie: NEVER return, read or store it in JS. Ads (TODO 134): one `AdSlot place="view"` below the temple only, NEVER on indicator screens, the password screen or `/privacy`; `AdSideSlot` and the `home` place are kept but unused.
- No router library. Indicator views are driven by the backend menu tree (`/api/v1/menu/tree`, `src/api/menu.ts`): `target_type` / `target_symbol` decide what renders. The current view comes from the URL path (`/home`, `/stock/005930`, `/market/kospi`; mapping in `src/utils/routePath.ts`, legacy `?category=` links are redirected). A new category slug also needs a `/locked` rewrite in `vercel.json` (`tests/route-meta.test.ts` checks).
- `src/App.tsx` only composes the indicator shell and picks the view. Logic lives in: `src/hooks/` (`useNavigation` = current view and period), `src/components/views/` (one file per indicator screen), `src/components/charts/` (custom SVG `MacroCandleChart`: MA / Bollinger / Ichimoku), `src/components/admin/`, `src/components/fun/` (votes, what-if, the three.js `temple`), `src/utils/` (pure functions).
- Heavy screens (admin, `temple`, `runner`) are `lazy()` chunks. NEVER import three.js or admin code from the main bundle.
- `src/components/fun/temple/templeModel.ts` mirrors the realtime server's protocol constants (`rs-indicator/realtime/src/rules.rs`). Change both together.
- Tests: a new `tests/*.test.ts` runs only after it is imported in `scripts/run-e2e.mjs`. Test pure functions from `src/utils/` and model files; some suites check source text (e.g. `visual-design-rules`).
- `PROJECT.md`, `TEST_INFRA.md`, `TEST_READY.md` record a refactoring finished on 2026-11-29. They are history: NEVER take rules, test counts or structure from them.
- SEO (TODO 050, 133): `vite build` ends with the `seo-pages` plugin (`vite.config.ts`), which writes `index.html` (temple text in the body), `privacy.html`, `locked.html` (noindex, no content), `sitemap.xml` (public pages only) and `robots.txt` from `src/seo/seoPages.ts`. `vercel.json` rewrites every indicator address to `/locked`, everything else to `/`. `src/seo/*` is loaded via `runnerImport`, so keep its value imports with explicit `.ts`. Head tags the build rewrites must stay in `index.html`, whose defaults must equal `TEMPLE_META`. In-app moves update the head through `src/utils/documentMeta.ts`; indicator and unknown paths get `noindex`.
- `src/utils/analytics.ts` pings `/api/v1/analytics/ping` (feeds DAU/WAU/MAU and a Telegram report batch; the admin `방문 통계` section `#stats`, `src/components/admin/stats/`, reads `GET /admin/analytics/live` every 30 s while visible).

## Rules

### Structure

- MUST ensure true dual-viewport responsiveness (Mobile & Desktop):
  - Mobile (≤768px): Optimize for touch targets (minimum 44px/48px), one-handed navigation (e.g. bottom dock/sheets), avoid horizontal content overflow, and keep charts readable without text overlapping.
  - Desktop (≥1024px): Utilize wide-screen space efficiently with multi-column grids, sidebar navigation, and detailed data tables.
  - NEVER design or verify a feature for only one viewport size.

- MUST call the API only through the axios instance and typed functions in `src/api/client.ts` (`baseURL: '/api/v1'`). NEVER call `axios`/`fetch` directly in components.
- MUST define response types in `src/api/types.ts` and import them with `import type` (`verbatimModuleSyntax`).
- MUST put new screens/charts in `src/components/`. NEVER put view logic in `App.tsx`. Keep moves of existing code separate from behavior changes.
- Imports: match existing relative imports (`@/` alias is configured but unused).

### Fetching / state

- MUST give `useEffect` fetches exact deps and discard stale results on unmount or dep change (cancelled flag or `AbortController`).
- MUST run independent requests in parallel with `Promise.all`.
- MUST handle loading, error, and empty states. Empty state follows the existing "데이터가 없습니다." pattern.
- MUST leave aggregates (cumulative, net buys) to the backend. Only chart-derived indicators (MA, Bollinger, Ichimoku) are computed here, with `useMemo`.
- MUST wrap `localStorage` access in `try/catch` (see `utils/analytics.ts`).
- NEVER swallow errors in `catch`. At minimum `console.error` and show a user-visible error state.

### Styling / charts

- Two sources, different jobs. `DESIGN.md` (an analysis of Notion's look) sets the direction: tone, typography, spacing, radius. `src/index.css` holds the real tokens. New code MUST use those tokens or their Tailwind classes (`bg-canvas`, `text-ink`, `border-hairline`, ...), NEVER new hardcoded hex values.
- `DESIGN.md` does not cover these, so the code decides: dark theme (`html.dark` in `src/index.css`), dense dashboard and chart layouts, and market colors: **red = up, blue = down** (Korean convention). Notion blue is for actions and links, never for "up".
- The pastel `block-*` tokens are left over from the earlier design. NEVER add new uses.
- NEVER redesign screens outside the requested scope. Align only what the task touches.
- Use Tailwind v4 utilities. For conditional classes use template strings like the existing code. When a class must override one in a shared constant (`INPUT`, `BTN_*`, `CHIP`), use `twMerge` from `tailwind-merge`, as the admin screens do.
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

- [ ] Types match the backend Pydantic models (`../rs-indicator/app/domains/<domain>/schemas.py` if available, else the live `/docs`): exact snake_case names
- [ ] `Optional[X]` → `X | null` (`?` only if the field can be absent); dates → ISO `string`; `Decimal` → `string`
- [ ] Query param names/defaults in `client.ts` match the endpoint signature
- [ ] Dev proxy (`vite.config.ts`: `/api`, `/ws`) and `vercel.json` rewrites cover any new path
- [ ] New env vars use the `VITE_` prefix and are listed in `.env.example`. `VITE_*` is bundled publicly, so NEVER put secrets there
- [ ] `npm test` and `npm run build` pass
