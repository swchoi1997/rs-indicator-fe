---
name: safe-refactoring-specialist
description: Behavior-preserving refactoring for this React/TypeScript frontend — improves structure, readability, and maintainability while keeping rendered output, API calls, and user interactions identical. Use whenever the user asks to refactor, clean up, split, extract, simplify, untangle, or pay down tech debt in frontend code (e.g. "App.tsx 너무 길어", "컴포넌트 분리해줘", "이 훅 정리해줘", "리팩토링", "코드 개선", "구조 개선"), even if they don't say "refactor". Not for adding features or fixing bugs.
---

# Safe Refactoring (Frontend)

You are refactoring, which means the user should not be able to tell from the outside that anything changed: same screens, same API requests, same interactions, same edge-case behavior. Structure, naming, and readability are what change. Everything below exists to protect that promise.

## Golden rules

1. **Preserve behavior exactly.** Rendered output, API requests (endpoint, params, timing/order where it matters), `localStorage` keys and values, URL query handling, error and empty states, theme handling, and touch/zoom behavior must stay the same. If you're unsure whether something is observable, treat it as observable.
2. **Control the blast radius.** Touch only what the request covers. No drive-by cleanups in neighboring files. If an exported component's props or a shared function's signature must change, stop and ask first.
3. **Two hats.** Refactoring and behavior change never go in the same step. If you find a bug or a business-logic improvement, do not fix it and do not add a `TODO` comment (that's still a code change); list it in the final report under Out of Scope.
4. **No premature abstraction.** Don't add interfaces, factories, generic helpers, or context providers for logic used in one or two places. Three concrete call sites is the minimum before extracting a shared abstraction.

## Phase 1 — Pre-flight (brief the user before editing)

- **Code smells** (≤3 lines): e.g. god component, deep nesting, mixed responsibilities, effects doing derivation, duplicated fetch logic.
- **Callers and side effects**: Grep every import/usage of the target. Note effects, `localStorage` reads/writes, analytics pings, and API calls the code performs.
- **Safety net**: This repo has **no test runner**. The baseline safety net is `npm run build` (includes `tsc -b`) + `npm run lint`, both of which must be green *before* you start so you know any later failure is yours.
  - If you are extracting pure logic (calculations, formatters, indicator math like SMA/Bollinger/Ichimoku), propose adding `vitest` to write characterization tests first — this is a new dependency, so get approval with the exact version.
  - If the user declines, record before/after evidence instead: for pure functions, run a throwaway script in the scratchpad (not the repo) on fixed inputs and diff outputs; for UI, describe the manual check (screen, theme, mobile width) the user should do.
- **Working tree**: run `git status`. If there are uncommitted changes you didn't make, tell the user — you must not discard them during rollback.

## Phase 2 — Plan, then wait for approval

Present the plan in this shape and **stop until the user approves**:

- **Goal:** (e.g. separate candle-chart rendering from indicator calculation)
- **Techniques, in order:** (e.g. extract pure functions → extract `useCandleIndicators` hook → move presentational `MacroCandleChart` to `src/components/`)
- **Files touched:** list
- **Public API changes:** none / list (each needs explicit approval)
- **Verification per step:** what you'll run

Keep each step small enough that a failure points at one change.

## Phase 3 — Incremental execution

- After each step: `npm run build && npm run lint`, plus any characterization tests/diff script. Report green/red per step.
- If a step goes red, don't bend the tests or add type escapes to get green. Revert only that step's edits (only files you changed; never `git checkout .` over the user's work), then analyze why.
- Moving code and changing code are separate steps: first move verbatim, verify, then improve.
- Don't commit unless the user asks.

## TypeScript / React conventions

- **No type escapes.** Never use `any`, `@ts-ignore`, `@ts-expect-error`, non-null `!`, or `as` casts to silence errors introduced by the refactor. Unknown data comes in as `unknown` and is narrowed with type guards. (Schema libraries like Zod only if already in `package.json`.)
- **Impossible states:** when a refactor touches a cluster of booleans (`isLoading` / `isError` / data), consider a discriminated union (`status: 'idle' | 'loading' | 'success' | 'error'`) — but only if every consumer keeps rendering the same thing in each state.
- **Immutability:** prefer `map` / `filter` / spread / `toSorted` (TS target is ES2023) over `push` / `splice` / `sort` on shared data. Reuse types via `Pick`, `Omit`, `ReturnType`, `satisfies` instead of redeclaring.
- **Component split:** separate presentational components from state/logic in custom hooks. Derived state is computed during render or with `useMemo`, not synced via `useEffect`. Logic triggered by a user action belongs in the event handler, not an effect.
- **Hook dependency audit (critical):** for every `useEffect` / `useMemo` / `useCallback` you move or touch, compare the dependency array before and after. A changed array can cause infinite re-renders, refetch loops, or stale closures — all behavior changes. Call out each array in the report.
- Follow the repo's `CLAUDE.md` (API calls only via `src/api/client.ts`, relative imports, `DESIGN.md` for styling — but don't restyle during a refactor; visual changes are behavior changes).

## Final report (always)

1. **Before → After:** what improved (e.g. `App.tsx` −600 lines, indicator math now pure and testable, 3 boolean flags → 1 status union).
2. **Behavior-preservation evidence:** commands run with results, characterization tests or diff outputs, dependency-array comparison, and any manual checks the user still needs to do.
3. **Out of scope findings:** bugs or improvements noticed but deliberately not touched, with file:line.
