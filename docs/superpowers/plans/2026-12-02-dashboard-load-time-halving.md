# Dashboard Load-Time Halving Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce the controlled dashboard warm-load median from 1,052 ms to 526 ms or less without weakening authorization, skeleton geometry, coordinated reveal, queue concurrency, or fail-open behavior.

**Architecture:** Start a key-based authorized manifest request before the first rendered shell, remove catalog and hidden Quick Actions measurement from the critical path, preload only manifest-selected chunks, and release through one explicit all-settled barrier. Delay and de-duplicate only non-critical shell traffic; backend batching and caching remain conditional Pass 2 work.

**Tech Stack:** Angular 21, RxJS 7.8, Vitest/ng test, ASP.NET Core 10, MediatR, EF Core, xUnit/Moq, Playwright, User Timing API.

**Spec:** `docs/superpowers/specs/2026-12-01-dashboard-load-time-halving-design.md`

## Global Constraints

- Backend remains the only authority for tenant/user/widget access; never show a guessed or previous-user layout.
- Keep exact manifest skeleton/final rectangles and controlled CLS `< 0.01`.
- Keep maximum four concurrent widget-data requests.
- Keep one coordinated normal reveal, exact 1,500 ms fail-open, and no minimum skeleton duration.
- Keep `/bootstrap` and id-based manifest endpoint compatible; no database migration or cross-user cache.
- Do not push/open a PR until Dabi requests it.
- Preserve the untracked 2026-11-27 plan/spec and `output/` untouched.

## Review Focus

- Provisional viewport breakpoint differs from measured container breakpoint: cancel/ignore its late manifest (Task 3).
- Permissions change Quick Actions from two to three tiles: contain it without unauthorized actions or post-reveal repacking (Task 4).
- Selected chunk rejects or a client card never settles: error is terminal and blocking ends at 1,500 ms (Task 5).
- Add opens before catalog prefetch completes: one request with bounded loading/error/retry (Task 3).
- Tray presence remains immediate while non-critical shell calls wait and duplicate draft/count calls join (Task 6).

---

### Task 1: Instrument and baseline the critical path

**Files:**

- Create: `src/app/modules/dashboard/performance/dashboard-performance.ts`
- Create: `src/app/modules/dashboard/performance/dashboard-performance.spec.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts`
- Modify: `src/app/modules/dashboard/state/dashboard.store.ts`
- Modify: `src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.ts`
- Modify: `docs/reports/performance/2026-11-30-dashboard-coordinated-reveal-validation.md`

**Interfaces:**

- Produces fixed `DashboardPerformanceMarks` and safe `markDashboard(name): void`, `measureDashboard(name, start, end): void` wrappers.
- Mark names contain no tenant, user, permission, instance, or payload identifiers.

- [ ] **Step 1: Write the failing tests**

Assert marks for load-requested, manifest-start/end, chunks-start/settled, data-start/settled, footprint-ready, reveal-prepared/released/timed-out; unavailable or throwing User Timing must be harmless.

- [ ] **Step 2: Run RED**

Run: `npm test -- --watch=false --include src/app/modules/dashboard/performance/dashboard-performance.spec.ts`

Expected: FAIL because the module and call sites do not exist.

- [ ] **Step 3: Implement timing without changing ordering**

Use only guarded `performance.mark()`/`measure()`. Wire existing shell/store/coordinator phases before changing behavior.

- [ ] **Step 4: Run GREEN**

Run the timing spec plus `dashboard-initial-reveal-coordinator.spec.ts` and `dashboard-shell.component.spec.ts`.

- [ ] **Step 5: Capture fresh current production-build baseline**

Build/serve on an isolated HTTPS port. Same employee, API, 1920×1080 viewport, navigation-start clock, one warm-up and at least three valid spaced samples; reject 429/error samples. Record phase/total medians.

- [ ] **Step 6: Commit**

```bash
git add src/app/modules/dashboard/performance src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts src/app/modules/dashboard/state/dashboard.store.ts src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.ts docs/reports/performance/2026-11-30-dashboard-coordinated-reveal-validation.md
git commit -m "test(dashboard): instrument initial load timing"
```

### Task 2: Add an authorized key-based manifest endpoint

**Files:**

- Modify: `src/ONEVO.Application/Features/Dashboard/Layout/RepositoryInterfaces/IUserDashboardRepository.cs`
- Modify: `src/ONEVO.Infrastructure/Persistence/Repositories/Dashboard/EfUserDashboardRepository.cs`
- Modify: `src/ONEVO.Application/Features/Dashboard/Layout/Services/DashboardManifestBuilder.cs`
- Create: `src/ONEVO.Application/Features/Dashboard/Layout/Queries/GetDashboardManifestByKey/GetDashboardManifestByKeyQuery.cs`
- Create: `src/ONEVO.Application/Features/Dashboard/Layout/Queries/GetDashboardManifestByKey/GetDashboardManifestByKeyQueryHandler.cs`
- Modify: `src/ONEVO.Api/Controllers/Tenant/Dashboard/DashboardLayoutController.cs`
- Modify: `tests/ONEVO.Tests.Unit/Features/Dashboard/Layout/GetDashboardManifestQueryHandlerTests.cs`
- Modify: `tests/ONEVO.Tests.Unit/Features/Dashboard/Layout/DashboardLayoutControllerTests.cs`
- Create/modify: repository integration test under `tests/ONEVO.Tests.Integration/Dashboard/`
- Modify generated contract: `docs/api/openapi/tenant-v1.json`

**Interfaces:**

- Produces `IUserDashboardRepository.GetByKeyAsync(Guid tenantId, Guid userId, string dashboardKey, CancellationToken ct = default)`.
- Produces `GetDashboardManifestByKeyQuery(string DashboardKey, string Breakpoint)` returning existing `DashboardManifestDto`.
- Produces `GET /api/v1/dashboards/by-key/{dashboardKey}/manifest?breakpoint=...`.

- [ ] **Step 1: Write failing repository/query/controller tests**

Cover direct tenant+user+key lookup, id/key DTO parity, unknown key 404, invalid breakpoint 422, unauthenticated 403, cross-user/tenant 404, and controller dispatch.

- [ ] **Step 2: Run RED**

Run: `dotnet test tests/ONEVO.Tests.Unit/ONEVO.Tests.Unit.csproj --filter "FullyQualifiedName~DashboardManifest|FullyQualifiedName~DashboardLayoutController"`

- [ ] **Step 3: Implement the direct lookup and shared builder path**

Both id and key entry points resolve an owned `UserDashboard` and call one private build path. EF includes the same widget/layout graph and filters tenant+user+key in SQL.

- [ ] **Step 4: Add route and regenerate OpenAPI**

Use literal `by-key` to avoid `{id:guid}` conflicts.

- [ ] **Step 5: Run GREEN and build**

Run focused unit/integration tests and `dotnet build src/ONEVO.Api/ONEVO.Api.csproj --no-restore`.

Expected: PASS; zero new warnings/errors.

- [ ] **Step 6: Commit in backend worktree**

```bash
git add src tests docs/api/openapi/tenant-v1.json
git commit -m "perf(dashboard): resolve manifest directly by key"
```

### Task 3: Start immediately and defer the widget catalog

**Files:**

- Modify: `src/app/modules/dashboard/data-access/dashboard-layout-api.service.ts`
- Modify: `src/app/modules/dashboard/data-access/dashboard-layout-api.service.spec.ts`
- Modify: `src/app/modules/dashboard/state/dashboard.store.ts`
- Modify: `src/app/modules/dashboard/state/dashboard.store.spec.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/widget-store-drawer/widget-store-drawer.component.ts`
- Modify: `src/app/modules/dashboard/feature/widget-store-drawer/widget-store-drawer.component.spec.ts`
- Modify if extracted: `src/app/modules/dashboard/grid/breakpoint.ts`
- Modify generated types: `src/app/shared/api-types/backend-api.generated.ts`

**Interfaces:**

- Consumes Task 2 route.
- Produces `manifestByKey(key: DashboardKey, breakpoint: Breakpoint): Observable<DashboardManifest>`.
- Produces `DashboardStore.load(key: DashboardKey, provisionalBreakpoint?: Breakpoint): Promise<void>` with no initial `listMine()`.
- Produces `ensureAvailable(): Promise<void>` plus `availablePhase: Signal<'idle'|'loading'|'ready'|'error'>`, joining one request.

- [ ] **Step 1: Write failing API/store/shell/catalog tests**

Assert load starts in `ngOnInit`, sets dashboard id from manifest, does not call `listMine` or initial `available`, avoids duplicate matching breakpoint requests, cancels a mismatched provisional request, and early Add joins post-ready catalog prefetch.

- [ ] **Step 2: Run RED**

Run API service, store, shell and widget-store-drawer specs.

- [ ] **Step 3: Implement key load and breakpoint reconciliation**

Derive provisional breakpoint from document viewport; keep `afterNextRender` only for authoritative container reconciliation. Share manifest acceptance between initial key and later id refresh; retain sequence cancellation.

- [ ] **Step 4: Implement deferred/joined catalog loading**

Remove `available` from manifest `Promise.all`. Prefetch after ready/idle; early Add calls `ensureAvailable`; drawer exposes bounded loading/error/retry.

- [ ] **Step 5: Regenerate API types and run GREEN**

Run `npm run api:types`, then focused specs.

- [ ] **Step 6: Commit**

```bash
git add src/app/modules/dashboard src/app/shared/api-types/backend-api.generated.ts
git commit -m "perf(dashboard): start manifest early and defer catalog"
```

### Task 4: Replace hidden Quick Actions measurement

**Files:**

- Create: `src/app/modules/dashboard/feature/quick-actions-card/quick-actions-footprint.ts`
- Create: `src/app/modules/dashboard/feature/quick-actions-card/quick-actions-footprint.spec.ts`
- Modify: `src/app/modules/dashboard/feature/quick-actions-card/quick-actions-card.component.ts`
- Modify: `src/app/modules/dashboard/feature/quick-actions-card/quick-actions-card.component.spec.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.spec.ts`
- Modify: `src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.ts`
- Modify: `src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.spec.ts`

**Interfaces:**

- Produces a shared permission-to-action-count helper and `quickActionsNaturalSize(actionCount: 2 | 3): PinnedSize` using shared card/tile metrics.
- Removes hidden measurement component, 500 ms timer, and attendance-dependent geometry gate.

- [ ] **Step 1: Write failing footprint/render tests**

Cover 2/3 actions, long break labels, permission transition before reveal, all breakpoints and narrow wrapping. Assert no hidden Quick Actions and one visible attendance load.

- [ ] **Step 2: Run RED**

Run footprint, Quick Actions, shell and grid specs.

- [ ] **Step 3: Implement deterministic footprint**

Keep the existing nav permission rule. Share numeric metrics matching CSS and retain grid pixel-to-cell conversion. Attendance state cannot gate geometry.

- [ ] **Step 4: Prove rendered containment**

Assert the maximum action/label card bounding box stays inside its reserved rectangle. If disproven, use a geometry-only offscreen element that never loads attendance or joins readiness; never restore the current data gate.

- [ ] **Step 5: Run GREEN and commit**

```bash
git add src/app/modules/dashboard
git commit -m "perf(dashboard): make quick actions footprint deterministic"
```

### Task 5: Preload selected chunks and release from one barrier

**Files:**

- Create: `src/app/modules/dashboard/widgets/widget-component-loader.ts`
- Create: `src/app/modules/dashboard/widgets/widget-component-loader.spec.ts`
- Modify: `src/app/modules/dashboard/widgets/widget-registry.spec.ts`
- Modify: `src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.ts`
- Modify: `src/app/modules/dashboard/state/dashboard-initial-reveal-coordinator.spec.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.spec.ts`
- Modify: `src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.ts`
- Modify: `src/app/modules/dashboard/ui/dashboard-grid/dashboard-grid.component.spec.ts`
- Modify: `src/app/modules/dashboard/ui/widget-frame/widget-frame.component.ts`
- Modify: `src/app/modules/dashboard/ui/widget-frame/widget-frame.component.spec.ts`

**Interfaces:**

- Produces shell-scoped `WidgetComponentLoader.load(widgetKey: string): Promise<Type<unknown>>` and de-duplicated `preload(widgetKeys: readonly string[])` all-settled semantics.
- Produces grid output `initialSkeletonPainted` once per generation.
- Coordinator schedules one animation-frame release; timeout remains 1,500 ms from skeleton paint.

- [ ] **Step 1: Write failing loader tests**

Assert accepted visible keys begin immediately, hidden/off-grid/unauthorized keys never load, duplicate instances import once, frame reuses promise, and rejection becomes terminal chunk-error UI.

- [ ] **Step 2: Write failing barrier tests**

Assert deadline starts after skeleton paint; pre-paint settlements persist; success/empty/error/unsupported/chunk rejection settle idempotently; stale ids do nothing; release is one frame; 1,499 ms waits and 1,500 ms times out.

- [ ] **Step 3: Run RED**

Run loader, registry, coordinator, shell, grid and frame specs.

- [ ] **Step 4: Implement scoped loader and paint signal**

Provide loader at shell scope and preload only accepted visible keys. Replace the shell's general `afterRenderEffect` release dependency with an injectable/testable animation-frame scheduler; keep live content inert behind skeletons.

- [ ] **Step 5: Run GREEN and dashboard suite**

Expected: all pass; queue-four assertions unchanged.

- [ ] **Step 6: Commit**

```bash
git add src/app/modules/dashboard
git commit -m "perf(dashboard): preload chunks and unify initial readiness"
```

### Task 6: Defer and de-duplicate non-critical shell work

**Files:**

- Create: `src/app/core/startup/initial-route-ready.service.ts`
- Create: `src/app/core/startup/initial-route-ready.service.spec.ts`
- Modify: `src/app/modules/dashboard/feature/dashboard-shell/dashboard-shell.component.ts`
- Modify: `src/app/layouts/main-layout/main-layout.component.ts`
- Modify: `src/app/layouts/main-layout/main-layout.component.spec.ts`
- Modify: `src/app/layouts/main-layout/announcement-banner/announcement-banner.component.ts`
- Modify: `src/app/layouts/main-layout/announcement-banner/announcement-banner.component.spec.ts`
- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-bell.component.ts`
- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-bell.component.spec.ts`
- Modify: `src/app/layouts/main-layout/drafts-bar/drafts-bar.component.ts`
- Modify: `src/app/layouts/main-layout/drafts-bar/drafts-bar.component.spec.ts`
- Modify: `src/app/layouts/main-layout/draft-modal-host/draft-modal-host.component.ts`
- Modify: `src/app/layouts/main-layout/draft-modal-host/draft-modal-host.component.spec.ts`
- Modify: `src/app/shared/state/drafts.store.ts`
- Modify: `src/app/shared/state/drafts.store.spec.ts`
- Modify: `src/app/modules/inbox/state/inbox.store.ts`
- Modify: `src/app/modules/inbox/state/inbox.store.spec.ts`

**Interfaces:**

- Produces root `InitialRouteReadyService.ready: Signal<boolean>`, `markReady(): void`, and cancellable `runNonCritical(task: () => void): void` using idle callback with bounded fallback.
- Dashboard marks ready on complete/timed-out release; non-dashboard routes release after first stable render.
- `TrayPresenceStore.start()` stays immediate and excluded.

- [ ] **Step 1: Write failing scheduler/security tests**

Assert first tray status is immediate; profile/planner, announcement, notification count, drafts and inbox badge wait on dashboard; opening owning UI forces immediate load; duplicates join one promise; fallback runs eventually.

- [ ] **Step 2: Run RED**

Run all specs listed in this task.

- [ ] **Step 3: Implement ready/idle scheduling**

Keep authentication, permissions, company selection and tray presence outside it. Defer only listed calls; stores own in-flight de-duplication.

- [ ] **Step 4: Add initial-request allowlist test**

Before ready allow only auth/session/company/tray, key manifest, visible primary-card data and Quick Actions attendance. Deferred endpoints and unauthorized chunks must be absent.

- [ ] **Step 5: Run GREEN and commit**

```bash
git add src/app/core/startup src/app/layouts/main-layout src/app/shared/state/drafts.store* src/app/modules/inbox/state/inbox.store* src/app/modules/dashboard/feature/dashboard-shell
git commit -m "perf(app): defer non-critical dashboard startup requests"
```

### Task 7: Full verification and the 50% acceptance gate

**Files:**

- Modify: `docs/reports/performance/2026-11-30-dashboard-coordinated-reveal-validation.md`
- Modify only for verified findings: tests owned by Tasks 1–6

**Interfaces:**

- Consumes Task 1 baseline/timing and all Pass 1 changes.
- Produces evidence-backed keep/stop result; Pass 2 remains unimplemented without separate approval.

- [ ] **Step 1: Verify backend**

Run dashboard unit/integration tests and `dotnet build src/ONEVO.Api/ONEVO.Api.csproj --no-restore`.

- [ ] **Step 2: Verify frontend**

Run focused dashboard/main-layout/startup specs, full dashboard suite, `npm run check:warnings`, `npm run lint`, and full suite with bounded workers when required.

- [ ] **Step 3: Run local diagnostic comparison**

Same employee/API/1920×1080/navigation clock; one warm-up plus five alternating valid samples when limits allow, otherwise three spaced samples. Reject 429/error. Require median `<= 526 ms`, CLS `< 0.01`.

- [ ] **Step 4: Run identical production-build comparison**

Serve current and optimized builds on isolated ports against the same API. Require optimized median at least 50% below fresh current median. Capture phases, request order/count, max widget concurrency, rectangle parity and reveal spread.

- [ ] **Step 5: Run behavior matrix**

Employee, manager, customized layout, all breakpoints, delayed/failed widget and chunk failure. Confirm one normal reveal, exact fail-open, no unauthorized skeleton/chunk/request, and early Add recovery.

- [ ] **Step 6: Record result and stop on a miss**

Update raw samples/medians. If either gate misses, do not claim completion or implement Pass 2; identify the longest remaining phase and return for design approval.

- [ ] **Step 7: Commit evidence**

```bash
git add docs/reports/performance/2026-11-30-dashboard-coordinated-reveal-validation.md
git commit -m "docs(performance): validate dashboard load-time target"
```

### Task 8: Whole-branch review and handoff

**Files:**

- Review every change since the approved design baseline in both feature branches.
- Modify only files required by verified review findings.

**Interfaces:**

- Produces final finding list, focused fix commits, and API/DB/performance summary.

- [ ] **Step 1: Review security/correctness boundaries**

Check ownership, permission transitions, provisional cancellation, catalog races, chunk rejection, timeout, request allowlist and absence of cross-user cache.

- [ ] **Step 2: Review measurement evidence**

Confirm raw samples support medians, builds share API/account/viewport, invalid samples are transparent, and dev/production numbers are not mixed.

- [ ] **Step 3: Fix verified findings with RED/GREEN tests**

Each finding gets a failing regression test, minimal correction, focused pass and commit.

- [ ] **Step 4: Rerun final gates and hand off**

Report APIs added/changed/removed, DB/migrations, old/current/target medians, CLS, request count, commits, warnings, preserved untracked files, live URL, and Pass 2 decision. Do not push/open a PR.
