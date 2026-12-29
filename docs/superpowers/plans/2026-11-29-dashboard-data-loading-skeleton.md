# Dashboard Data-Loading Skeleton Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep each authorized manifest-aligned widget skeleton visible for its full initial server-data loading period, then reveal cards independently as their data settles.

**Architecture:** `WidgetFrameComponent` remains the single render switch. Its existing registry skeleton covers both a pending lazy chunk and the manifest widget input's initial `loading` state; terminal client/success/empty/error states render the card, while unsupported and failed chunks retain their existing treatment. No store, API, layout, or card implementation changes are expected.

**Tech Stack:** Angular standalone components, signals, Vitest/TestBed, Playwright browser validation.

**Spec:** `docs/superpowers/specs/2026-11-29-dashboard-data-loading-skeleton-design.md`

## Global Constraints

- Work only in `C:\wt\dash-manifest-fe` on `feat/dashboard-manifest-skeleton`.
- Frontend-only: APIs none; database none; dependencies none.
- Use the manifest/bootstrap input `widget().dataState.status` for the initial-load gate; do not replace the card during a private `WidgetDataStore.refresh()`.
- Preserve unsupported-widget, chunk-failure, editing, retained-data, reduced-motion, and flag-off behavior.
- No artificial delay, previous-manifest cache, warning suppression, budget increase, push, or PR.
- Tests, build and lint must finish with zero warnings and zero errors.

## Review Focus

- A resolved chunk whose initial widget state is still `loading` must remain a decorative skeleton, not render a blank card.
- Transitioning the same instance from `loading` to `success` must reveal the card and bind its payload without changing the frame.
- Ordinary `error` must render the real card so its local Retry UI remains possible; only `UNSUPPORTED_WIDGET` gets the unsupported treatment.
- A user-triggered private refresh must keep the already rendered card because the input widget state remains terminal.
- Unknown keys and rejected lazy imports must keep their existing safe placeholders.

---

### Task 1: Extend the widget-frame skeleton through initial data loading

**Files:**

- Modify: `src/app/modules/dashboard/ui/widget-frame/widget-frame.component.ts`
- Test: `src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts`

**Interfaces:**

- Consumes: `BootstrapWidget.dataState.status`, `WidgetRegistryEntry.skeleton`, existing `component()` and `loadFailed()` signals.
- Produces: `showInitialSkeleton(): boolean`, true only for a known supported widget whose manifest/bootstrap input status is `loading`; template precedence remains unsupported/chunk failure → initial/chunk skeleton → component.

- [ ] **Step 1: Write failing frame tests**

Add focused tests with these assertions:

- `resolved_chunk_keeps_registry_skeleton_while_initial_data_is_loading`: after the dynamic import resolves, a widget with `{ status: 'loading' }` still has `[data-testid="widget-lazy-skeleton"]` and has no fake card.
- `initial_loading_to_success_reveals_the_card_with_payload`: update the same component input from loading/null data to success/`fresh`; the skeleton disappears and the fake card reads `fresh`.
- `ordinary_initial_error_renders_the_card_for_local_retry`: `{ status: 'error', error: 'REFRESH_FAILED' }` renders the registered fake card, not the skeleton or unsupported component.
- `private_refresh_does_not_restore_the_full_frame_skeleton`: start from success, call injected `WIDGET_DATA.refresh()`, keep the input widget terminal, and assert the fake card remains visible while the private request is pending.

- [ ] **Step 2: Run the focused tests and verify RED**

Run:

```powershell
npx ng test --watch=false --include src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts
```

Expected: the resolved-chunk loading tests fail because the component currently renders as soon as the chunk resolves; existing tests remain green.

- [ ] **Step 3: Implement the initial-loading render gate**

In `WidgetFrameComponent`, add:

```ts
protected readonly showInitialSkeleton = computed(
  () => this.entry() !== null && this.widget().dataState.status === 'loading'
);
```

Adjust the known-entry template branch so `loadFailed()` still wins, then render `app-widget-lazy-skeleton` when `showInitialSkeleton()` is true or `component()` is not yet available; render `ngComponentOutlet` only after the chunk exists and the input state is terminal. Keep skeleton `kind` sourced from `e.skeleton`.

- [ ] **Step 4: Run the focused tests and verify GREEN**

Run the Task 1 command again.

Expected: the complete widget-frame suite passes with zero warnings.

- [ ] **Step 5: Run adjacent dashboard tests**

Run:

```powershell
npx ng test --watch=false --include src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts --include src/app/modules/dashboard/state/dashboard.store.spec.ts --include src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.spec.ts
```

Expected: all selected tests pass; retained-data, per-card progression, unsupported widgets, Quick Actions, and flag-off behavior remain green.

- [ ] **Step 6: Commit the behavior change**

```powershell
git add -- src/app/modules/dashboard/ui/widget-frame/widget-frame.component.ts src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts
git commit -m "fix(dashboard): show skeleton while card data loads"
```

### Task 2: Verify the visible experience and record the correction

**Files:**

- Create: `docs/reports/performance/2026-11-29-dashboard-data-loading-skeleton-validation.md`
- Evidence only: `output/playwright/dashboard-data-loading-skeleton/`

**Interfaces:**

- Consumes: Task 1 frame behavior and the existing local backend/frontend trial servers.
- Produces: validation report containing test results, screenshots, card geometry comparison, CLS, and API/DB change summary.

- [ ] **Step 1: Run repository verification**

Run:

```powershell
npm run check:warnings
npm test -- --watch=false
npm run lint
```

Expected: production build zero warnings/errors; full test suite zero failures/warnings; lint clean.

- [ ] **Step 2: Capture a controlled manager hard-refresh**

Using the existing authenticated local Dapi manager flow and the Phase 4 network profile (9 Mbps down, 1.5 Mbps up, 60 ms latency), capture before/during/after to `output/playwright/dashboard-data-loading-skeleton/`.

Record:

- authorized card count and titles;
- skeleton count during initial data loading;
- each cell's instance id, grid row/column and bounding rectangle during and after;
- first/last card time and CLS;
- whether the blank-grid interval from the supplied recording is absent.

Expected: five manager card skeletons are visibly present after manifest resolution, cards reveal independently, during/after geometry is identical, and CLS is `<= 0.05`.

- [ ] **Step 3: Check normal warm load without artificial delay**

Hard-refresh once more with no provider interception/minimum delay and record a short screen capture or timestamped screenshots.

Expected: whenever an actual per-card data wait exists, the matching skeleton occupies the card; fast content is never held back solely to make the skeleton visible.

- [ ] **Step 4: Write the validation report**

Create `docs/reports/performance/2026-11-29-dashboard-data-loading-skeleton-validation.md` with:

- the observed blank-grid defect;
- before/after screenshots and measurements;
- focused/full verification command result lines;
- geometry/CLS result;
- APIs: none; database: none;
- any limitation if a warm local load is too fast to visibly retain a skeleton.

- [ ] **Step 5: Commit docs and approved design/plan**

```powershell
git add -- docs/superpowers/specs/2026-11-29-dashboard-data-loading-skeleton-design.md docs/superpowers/plans/2026-11-29-dashboard-data-loading-skeleton.md docs/reports/performance/2026-11-29-dashboard-data-loading-skeleton-validation.md
git commit -m "docs(dashboard): validate data-loading skeleton"
```

- [ ] **Step 6: Final branch check**

Run:

```powershell
git diff --check
git status --short
git log -5 --oneline
```

Expected: no tracked changes; only the pre-existing user-owned untracked plan/spec and Playwright evidence may remain. Do not push or open a PR.
