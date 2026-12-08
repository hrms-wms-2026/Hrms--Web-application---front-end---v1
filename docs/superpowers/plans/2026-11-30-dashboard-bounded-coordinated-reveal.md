# Dashboard Bounded Coordinated Reveal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show every authorized dashboard skeleton together, load all existing widget work concurrently, and reveal settled cards together with a 1.5-second fail-open for slow widgets.

**Architecture:** A shell-scoped coordinator prepares a generation before the grid mounts and starts its deadline after the skeleton render. Each frame keeps its real component mounted but inert behind the skeleton; server widgets settle from `dataState`, client widgets use an optional injected readiness ref, and pinned Quick Actions emits its initial settlement to the shell.

**Tech Stack:** Angular 21 standalone components, signals/effects, Vitest through the Angular test builder, RxJS, Playwright CLI.

**Spec:** `docs/superpowers/specs/2026-11-30-dashboard-bounded-coordinated-reveal-design.md`

## Global Constraints

- The fail-open deadline is exactly `1_500` ms from the first full-skeleton render.
- The deadline is a maximum wait, never a minimum skeleton duration.
- Existing requests start immediately and retain their current concurrency; the server-widget queue remains capped at four.
- No API, database, permission, manifest, layout, or backend changes.
- No guessed or cached card set before the authorized manifest resolves.
- Hidden/off-grid widgets never participate; pinned Quick Actions does participate.
- Initial hidden real content is both `inert` and `aria-hidden`; skeletons are `aria-hidden` under one polite dashboard status.
- Ordinary widget errors, unsupported widgets, and chunk failures are terminal/presentable states.
- Manual refresh, polling, breakpoint refresh after first reveal, and Customize never re-arm the page-level barrier.
- The existing `DASHBOARD_MANIFEST_LOADING` switch remains the rollback boundary.
- Preserve user-owned untracked plan/spec files and `output/`; do not push or open a PR unless Dabi asks again.

## Review Focus

- A client card settles before the post-render deadline starts: Task 1 tests pre-settlement is retained for the prepared generation.
- A removed old frame settles after a replacement manifest: Task 1 tests generation-mismatched signals cannot release the new generation.
- One client card never signals: Task 1 and Task 2 test the 1.5-second release and that only the unresolved frame stays covered.
- Quick Actions finishes during its measurement pass: Task 2 tests it is immediately settled in the prepared generation without delaying its request.
- A first-load request errors rather than succeeds: Tasks 2–4 test error is terminal for server, My Work client, My Team client, and pinned paths.

---

### Task 1: Initial reveal coordinator and readiness contract

**Files:**

- Create: `src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.ts`
- Create: `src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.spec.ts`
- Create: `src/app/modules/dashboard/widgets/widget-initial-ready.ts`
- Modify: `src/app/modules/dashboard/widgets/widget-registry.ts`
- Create: `src/app/modules/dashboard/widgets/widget-registry.spec.ts`

**Interfaces:**

- Produces: `INITIAL_REVEAL_TIMEOUT_MS = 1_500` and `PINNED_QUICK_ACTIONS_REVEAL_ID = 'pinned:quick-actions'`.
- Produces: `InitialRevealPhase = 'idle' | 'prepared' | 'waiting' | 'complete' | 'timedOut'`.
- Produces: `DashboardInitialRevealCoordinator.prepare(requiredIds: readonly string[]): number`, `begin(generation: number): void`, `settle(instanceId: string, generation: number): void`, `isSkeletonVisible(instanceId: string, generation: number): boolean`, and `reset(): void`.
- Produces readonly coordinator signals `phase`, `generation`, and `unresolvedIds`.
- Produces: `DashboardWidgetInitialReadyRef.settle(): void`, `DASHBOARD_WIDGET_INITIAL_READY`, `WidgetInitialReadyStore.bind(instanceId: string, generation: number): void`, and `injectDashboardWidgetInitialReady(): DashboardWidgetInitialReadyRef | null`.
- Produces: `WidgetRegistryEntry.initialReadiness: 'frame' | 'component' | 'pinned' | 'excluded'`.

- [ ] **Step 1: Write coordinator RED tests**

Add tests named:

- `prepare_creates_a_new_generation_with_the_exact_required_set`
- `settlement_before_begin_is_retained_and_begin_completes_immediately_when_all_are_ready`
- `all_ids_settling_cancels_the_deadline_and_completes_without_a_minimum_wait`
- `deadline_at_1500ms_releases_settled_ids_but_keeps_unresolved_ids_covered`
- `late_settlement_after_timeout_reveals_only_that_unresolved_id`
- `old_generation_settlement_cannot_release_a_replacement_generation`
- `reset_and_destroy_cancel_the_deadline`

Use fake timers and assert `1_499` ms remains `waiting`, while the next millisecond becomes `timedOut`.

- [ ] **Step 2: Run the focused coordinator test and verify RED**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.spec.ts`

Expected: FAIL because the coordinator module does not exist.

- [ ] **Step 3: Implement the minimal generation-safe coordinator**

`prepare()` increments the generation, replaces the required/unresolved set, records settlements that arrive for that generation, and leaves the phase `prepared`. `begin()` is idempotent, starts one 1.5-second timer, and completes immediately if nothing remains. `settle()` ignores unknown ids and stale generations; during `timedOut` it removes only that id from `unresolvedIds`.

- [ ] **Step 4: Run the coordinator suite and verify GREEN**

Run the Step 2 command.

Expected: all coordinator tests pass with fake timers and no pending timers.

- [ ] **Step 5: Write readiness-token and registry-policy RED tests**

Test that `WidgetInitialReadyStore` is a no-op until bound, forwards the bound id/generation once, and rebinds safely. In `widget-registry.spec.ts`, assert the exact visible policy sets:

- `frame`: `today-total-time`, `active-projects`, `team-status`, `team-progress`, `team-attendance`, `team-schedule`;
- `component`: `today-at-a-glance`, `action-center`, `todays-schedule`, `team-plan-today`, `team-work-vs-task`, `team-module-forecast`, `team-employee-forecast`;
- `pinned`: `quick-actions`, `team-quick-actions`;
- `excluded`: every key in `HIDDEN_WIDGET_KEYS`.

- [ ] **Step 6: Implement the token/store and explicit registry policies**

The helper returns `null` outside a frame. The per-frame store captures the generation during `bind()` so a destroyed old card cannot settle the coordinator's newer generation.

- [ ] **Step 7: Run Task 1 tests and commit**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.spec.ts --include src/app/modules/dashboard/widgets/widget-registry.spec.ts`

Expected: all Task 1 tests pass.

Commit:

```bash
git add src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.ts src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.spec.ts src/app/modules/dashboard/widgets/widget-initial-ready.ts src/app/modules/dashboard/widgets/widget-registry.ts src/app/modules/dashboard/widgets/widget-registry.spec.ts
git commit -m "feat(dashboard): coordinate initial widget readiness"
```

### Task 2: Frame, grid, shell, and pinned Quick Actions presentation

**Files:**

- Modify: `src/app/modules/dashboard/ui/widget-frame/widget-frame.component.ts`
- Modify: `src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts`
- Modify: `src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.ts`
- Modify: `src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/quick-actions-card/quick-actions-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/quick-actions-card/quick-actions-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/dashboard-motion.css`

**Interfaces:**

- Consumes all Task 1 interfaces.
- Produces: `WidgetFrameComponent.initialRevealGeneration` input and `DashboardGridComponent.initialRevealGeneration` input, both `number | null`.
- Produces: `QuickActionsCardComponent.initialSettled` output, emitted exactly once after its initial today/shift path is presentable.
- Produces shell state `initialRevealGeneration: Signal<number | null>` and one pinned wrapper test id `dashboard-pinned-initial-reveal`.

- [ ] **Step 1: Write frame RED tests for mounted-behind-skeleton behavior**

Add tests proving:

- a loaded client component remains mounted while the coordinated skeleton is visible;
- hidden content has `inert` and `aria-hidden=true` and cannot be the visible layer;
- a `frame` policy settles only after both the component chunk and server `success`/ordinary `error` state are present;
- a `component` policy does not auto-settle merely because its chunk loaded;
- unsupported and chunk-failed entries settle and show the safe error UI;
- normal completion removes the overlay for every frame in one state change;
- timed-out release removes the overlay from settled frames but keeps it on the unresolved frame;
- feature-switch-off keeps legacy rendering and never waits on the coordinator.

- [ ] **Step 2: Run widget-frame tests and verify RED**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts`

Expected: the new coordinated-overlay assertions fail against the current exclusive skeleton/component template.

- [ ] **Step 3: Implement frame stacking and generation propagation through the grid**

Provide `WidgetInitialReadyStore` and the readiness token from each frame. Bind it with `widget.instanceId` plus `initialRevealGeneration`. Keep the real component layer mounted; put `WidgetLazySkeletonComponent` in an absolute overlay while `coordinator.isSkeletonVisible()` is true. Pass the generation unchanged through `DashboardGridComponent`.

Add a 120 ms opacity-only transition under the existing dashboard motion stylesheet and disable it under `prefers-reduced-motion`; never animate geometry.

- [ ] **Step 4: Run frame/grid suites and verify GREEN**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts --include src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.spec.ts`

Expected: all frame/grid tests pass.

- [ ] **Step 5: Write shell and Quick Actions RED tests**

Add tests proving:

- after the secure manifest/measurement gate, `prepare()` receives every visible instance id plus `PINNED_QUICK_ACTIONS_REVEAL_ID`;
- the grid is not rendered with an unprepared generation;
- the first post-render callback calls `begin(generation)` exactly once;
- a replacement visible widget set before release prepares a new generation and stale output cannot settle it;
- a same-set breakpoint refresh after release does not re-arm the barrier;
- a later manual reload/background refresh and entering or leaving Customize do not bypass or re-arm the barrier;
- Quick Actions starts its existing `loadToday()` immediately, emits `initialSettled` on success or failure, and emits immediately when its measurement request already settled;
- the pinned real card is mounted inert/aria-hidden behind a summary skeleton until released;
- one polite “Loading your dashboard” status exists and individual skeletons are aria-hidden.

- [ ] **Step 6: Implement shell generation lifecycle and pinned overlay**

Provide `DashboardInitialRevealCoordinator` at shell scope. Prepare only after `boot` and the Quick Actions secure measurement gate are ready; use an after-render effect to call `begin()` so the deadline starts after the skeleton paint. Replace the direct projected Quick Actions node with a `[gridPinned]` wrapper containing the live card and matching summary-skeleton overlay.

- [ ] **Step 7: Run Task 2 tests and commit**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts --include src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.spec.ts --include src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.spec.ts --include src/app/modules/dashboard/feature/quick-actions-card/quick-actions-card.component.spec.ts`

Expected: all Task 2 tests pass.

Commit:

```bash
git add src/app/modules/dashboard/ui/widget-frame src/app/modules/dashboard/ui/dashboard-grid src/app/modules/dashboard/feature/dashboard-shell src/app/modules/dashboard/feature/quick-actions-card src/app/modules/dashboard/dashboard-motion.css
git commit -m "feat(dashboard): reveal initial cards together"
```

### Task 3: My Work client-widget readiness

**Files:**

- Modify: `src/app/modules/dashboard/feature/today-at-a-glance-card/today-at-a-glance-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/today-at-a-glance-card/today-at-a-glance-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/action-center-card/action-center-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/action-center-card/action-center-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/todays-schedule-card/todays-schedule-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/todays-schedule-card/todays-schedule-card.component.spec.ts`

**Interfaces:**

- Consumes `injectDashboardWidgetInitialReady()` from Task 1.
- Produces no new cross-task interface; each component calls the optional ref exactly once for its first presentable primary state.

- [ ] **Step 1: Write My Work readiness RED tests**

For each component, provide a spy readiness ref and assert it is not called while the first primary request is pending, then called once for success/empty and once for the error path:

- Today at a glance waits for `TimeTrackingStore.loadToday()` and, when a work date exists, that date's approved-leave lookup; no work date makes the leave part immediately terminal.
- Action Center records that its first load started, then waits until every participating initial store represented by its existing `loading` computed is no longer loading; lack of approval rail does not wait for an unstarted rail request.
- Today's Schedule waits until its timezone fallback plus events/planner `forkJoin` reaches its existing `loading=false` terminal state; meetings/join-link enrichment remains secondary and does not hold the barrier.

Also assert rendering each card outside a dashboard frame still works when the token is absent.

- [ ] **Step 2: Run the three focused suites and verify RED**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/feature/today-at-a-glance-card/today-at-a-glance-card.component.spec.ts --include src/app/modules/dashboard/feature/action-center-card/action-center-card.component.spec.ts --include src/app/modules/dashboard/feature/todays-schedule-card/todays-schedule-card.component.spec.ts`

Expected: readiness spies are never called.

- [ ] **Step 3: Wire idempotent settlement to existing primary state transitions**

Use the optional ref and existing signals/effects; do not add new requests. Track only the initial generation's completion, so refresh/polling never calls or re-arms the page barrier.

- [ ] **Step 4: Run Task 3 tests and commit**

Run the Step 2 command.

Expected: all three suites pass for pending, success/empty, error, and no-token cases.

Commit:

```bash
git add src/app/modules/dashboard/feature/today-at-a-glance-card src/app/modules/dashboard/feature/action-center-card src/app/modules/dashboard/feature/todays-schedule-card
git commit -m "feat(dashboard): report my-work card readiness"
```

### Task 4: My Team client-widget readiness and architecture guard

**Files:**

- Modify: `src/app/modules/dashboard/feature/team-plan-today-card/team-plan-today-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/team-plan-today-card/team-plan-today-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/team-work-task-card/team-work-task-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/team-work-task-card/team-work-task-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/team-module-forecast-card/team-module-forecast-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/team-module-forecast-card/team-module-forecast-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/team-employee-forecast-card/team-employee-forecast-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/team-employee-forecast-card/team-employee-forecast-card.component.spec.ts`
- Create: `src/app/modules/dashboard/widgets/widget-initial-readiness.arch.spec.ts`

**Interfaces:**

- Consumes the Task 1 optional readiness ref and registry policy.
- Produces an architecture test that maps every `initialReadiness='component'` registry entry to a component readiness test, preventing a new visible client widget from silently relying on the timeout.

- [ ] **Step 1: Write My Team readiness RED tests**

Assert pending then exactly-once terminal settlement for:

- Team Plan Today: the first `load()` starts before it can settle; `finally` makes success, empty, planner-off 503, and ordinary error terminal.
- Team Work vs Task: its existing card state changes from `loading` to presentable data/empty/error.
- Team Module Forecast and Team Employee Forecast: their existing card states change from `loading` to presentable data/empty/error.

Assert subsequent filter changes, visibility reloads, and retries do not create a second initial settlement.

- [ ] **Step 2: Run the four focused suites and verify RED**

Run: `npx ng test --watch=false --include src/app/modules/dashboard/feature/team-plan-today-card/team-plan-today-card.component.spec.ts --include src/app/modules/dashboard/feature/team-work-task-card/team-work-task-card.component.spec.ts --include src/app/modules/dashboard/feature/team-module-forecast-card/team-module-forecast-card.component.spec.ts --include src/app/modules/dashboard/feature/team-employee-forecast-card/team-employee-forecast-card.component.spec.ts`

Expected: readiness spies are never called.

- [ ] **Step 3: Wire My Team initial settlement without changing fetch paths**

Use each component's existing `loading/data/error` state. Guard against the common false-ready case where a signal starts as not-loading before `ngOnInit()` starts the first request.

- [ ] **Step 4: Add and pass the registry architecture guard**

The test must enumerate `WIDGET_REGISTRY`, require an explicit policy for every entry, require all `HIDDEN_WIDGET_KEYS` to be `excluded`, and assert the seven `component` keys match the readiness-covered component set from Tasks 3–4. It must fail when a new registry key omits a policy.

Run: `npx ng test --watch=false --include src/app/modules/dashboard/widgets/widget-initial-readiness.arch.spec.ts`

Expected: PASS with the complete current registry inventory.

- [ ] **Step 5: Run adjacent dashboard suites and commit**

Run: `npx ng test --watch=false --include 'src/app/modules/dashboard/**/*.spec.ts'`

Expected: all dashboard suites pass with no warnings.

Commit:

```bash
git add src/app/modules/dashboard/feature/team-plan-today-card src/app/modules/dashboard/feature/team-work-task-card src/app/modules/dashboard/feature/team-module-forecast-card src/app/modules/dashboard/feature/team-employee-forecast-card src/app/modules/dashboard/widgets/widget-initial-readiness.arch.spec.ts
git commit -m "feat(dashboard): report my-team card readiness"
```

### Task 5: Full verification and live browser acceptance

**Files:**

- Create: `docs/reports/performance/2026-11-30-dashboard-coordinated-reveal-validation.md`
- Modify only if evidence finds a defect: files owned by Tasks 1–4, with a focused RED test first.

**Interfaces:**

- Consumes the complete coordinated-reveal behavior from Tasks 1–4.
- Produces the final test/performance/browser evidence and keep/drop recommendation.

- [ ] **Step 1: Run repository gates**

Run:

```bash
npm run check:warnings
npm test -- --watch=false
npm run lint
```

Expected: production build has 0 warnings/errors; all test files/tests pass; Angular lint, HttpParams, and hard-coded-colour gates are clean.

- [ ] **Step 2: Validate the normal manager and employee paths**

Use the already running local FE/BE and separate authenticated browser contexts. Capture normal warm-load video/screenshots for Dapi manager and the seeded plain employee. Assert:

- the secure pre-manifest gate reveals no guessed cards;
- every authorized skeleton rectangle plus pinned Quick Actions is visible in one painted frame;
- all requests start without waiting for the 1.5-second release;
- when every card settles below the deadline, real cards appear in one painted transition;
- final card set and geometry match the manifest for each account.

- [ ] **Step 3: Validate timeout and error paths with controlled interception**

Delay one client/server dependency beyond 1.5 seconds and capture frames at `1_499` ms, the deadline, and final settlement. Assert settled cards reveal together at the deadline and only the delayed card retains its skeleton. Fail one initial request and assert its error UI counts as terminal and does not block the coordinated reveal.

- [ ] **Step 4: Measure acceptance gates**

Record at least three manager runs and report median first full skeleton, coordinated reveal, last meaningful card, reveal spread, and CLS. Required:

- CLS `< 0.05`;
- median last meaningful card within `+20%` of the existing baseline;
- normal all-ready reveal spread is one painted frame;
- server queue concurrency remains four and no request waits for the reveal timer.

- [ ] **Step 5: Write the validation report and commit**

The report must state API changes: none; DB changes: none; exact tests; browser accounts/paths without secrets; normal/timeout/error evidence; performance comparison; deferred issues; and keep/drop recommendation.

Commit:

```bash
git add docs/reports/performance/2026-11-30-dashboard-coordinated-reveal-validation.md
git commit -m "docs(dashboard): validate coordinated initial reveal"
```

- [ ] **Step 6: Request one fresh whole-branch review**

Review the range from `532b37ec` through the final validation commit against the approved spec and this plan. Important findings receive one TDD fix pass followed by the full repository gates; minor findings are recorded and deferred rather than expanding scope.
