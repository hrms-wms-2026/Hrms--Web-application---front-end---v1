# Dashboard Manifest Skeleton — Codex Prompt and Implementation Plan

**Date:** 2026-11-27
**Decisions:** DEC-116 (approach), DEC-117 (revised gaps G1–G6, trial on separate branches)
**Spec (authoritative):** `docs/superpowers/specs/2026-11-27-dashboard-manifest-skeleton-design.md`

This file has two parts. Part A is the prompt to paste into Codex. Part B is the plan Codex follows.

---

## Part A — Prompt to paste into Codex

```text
You are implementing a trial feature in the ONEVO HRMS codebase: a manifest-driven dashboard
skeleton. The loading state must have exactly the cards, positions and sizes of the dashboard the
signed-in user will receive, and the grid must not move when data arrives.

WORKSPACES (work only here; never touch other folders or the main clones)
- Backend (.NET):  C:\wt\dash-manifest-be   branch feat/dashboard-manifest-skeleton (from origin/main)
- Frontend (Angular): C:\wt\dash-manifest-fe   branch feat/dashboard-manifest-skeleton (from origin/Development)
Do NOT edit C:\Users\User\OneDrive\Desktop\onexso\HRMS-Backend-v1, the main frontend clone, or
C:\Users\User\OneDrive\Desktop\HRMS-Backend-v1.

READ FIRST, IN THIS ORDER (these are the sources of truth; when in doubt, re-read them before guessing)
1. C:\wt\dash-manifest-fe\docs\superpowers\plans\2026-11-27-dashboard-manifest-skeleton-codex-plan.md
   (this plan, Part B — task list, files, tests, stop points)
2. C:\wt\dash-manifest-fe\docs\superpowers\specs\2026-11-27-dashboard-manifest-skeleton-design.md
   (the design; sections marked G1–G6 are review fixes and override any older wording)
3. C:\wt\dash-manifest-be\CLAUDE.md  and  C:\wt\dash-manifest-fe\CLAUDE.md
   (build/test commands, security rules, zero-warnings rule, docs layout — treat as AGENTS.md)
4. C:\wt\dash-manifest-fe\docs\design\WIDGET_CREATION_RULES.md (before touching any widget/skeleton UI)
5. Background on how the dashboard was built (read the parts relevant to your current task):
   - C:\wt\dash-manifest-be\docs\superpowers\specs\finished\2026-10-20\2026-10-20-customizable-dashboard-design.md
   - C:\wt\dash-manifest-be\docs\superpowers\plans\finished\2026-10-20\2026-10-20-customizable-dashboard.md
   - C:\wt\dash-manifest-be\docs\Improvements\person-3-api-and-pagination\task-20 Fewer, smaller requests for dashboard and calendar.md
   - C:\wt\dash-manifest-be\docs\reports\performance\ (existing timing reports and k6-dashboard-load.js)
   - C:\Users\User\.claude\skills\onevo-dev-mentor\references\backend-map.md
   - C:\Users\User\.claude\skills\onevo-dev-mentor\references\tenant-frontend-map.md
   (the two maps are navigation aids; if they disagree with the code, trust the code)

DOUBT RULE
- Order of authority: spec G1–G6 > rest of spec > repo CLAUDE.md > background docs > existing code patterns.
- If a question is still open after reading those, do not guess and do not invent behaviour.
  Add it to C:\wt\dash-manifest-fe\docs\superpowers\plans\2026-11-27-dashboard-manifest-codex-questions.md
  (question, what you found, options, your recommendation), stop that task, and continue with any task that
  does not depend on the answer.

HARD RULES
- Full, production-ready code only. No mocks, stubs, TODO placeholders or fake data in app code.
- Backend stays the only authority for widget visibility. Never decide access in the frontend.
- Every endpoint keeps [Authorize(Policy = "TenantPolicy")] (inherited from DashboardLayoutController)
  and the owner + allowed-widget checks in the handler. No new anonymous endpoint.
- No database schema change, no migration, no seed change. If you think one is needed, stop and ask.
- Do not change /bootstrap behaviour. /manifest and /bootstrap must return identical rectangles.
- Do not suppress analyzers, Angular diagnostics or tests; never use --no-verify; never raise budgets.
- Frontend: zero warnings in build, test and lint (see frontend CLAUDE.md).
- Follow existing conventions (MediatR query + handler + Result<T>, DTO records, Angular signals stores,
  standalone OnPush components). No new libraries.
- Git: commit on the feature branch after each task that passes its checks, with conventional messages
  (feat(dashboard): ..., test(dashboard): ...). No Co-Authored-By or "Generated with" trailers.
  Do NOT push and do NOT open a pull request.
- Keep docs in the repo layout rules: reports in docs/reports/<area>/YYYY-MM-DD-*.md.

STOP POINTS (stop and report, then wait)
- After Phase 0 (baseline numbers recorded).
- After Phase 1 (backend done, all backend tests green).
- After Phase 3 (frontend done, all checks green), before Phase 4 measurements.
At each stop report: what changed (APIs new/changed/removed with METHOD route; DB: none), files touched,
test commands run with their result lines, open questions.

Start with Part B, Phase 0.
```

---

## Part B — Plan

### Phase 0 — Baseline (no code changes)

Goal: numbers to compare against (spec section 13, G4).

1. The frontend worktree has no `node_modules` yet: run `npm install` in `C:\wt\dash-manifest-fe` first
   (it also enables the pre-push hook). The frontend `.certs/` folder is not in git; copy it from the main
   frontend clone if `npm start` cannot find the certificate. Run the backend and frontend from the trial
   worktrees (frontend: `npm start`; backend: `dotnet run` for
   `src/ONEVO.Api`), against the local development database.
2. For a plain employee and a manager on a desktop viewport, record:
   - `GET /api/v1/dashboards/{id}/bootstrap` duration and SQL count (request logging / `PerformanceBehavior` output);
   - slowest widget provider time (orchestrator logs);
   - browser: time to first meaningful card, time to last card, CLS (Performance panel, "Fast 4G" throttle).
3. Write `C:\wt\dash-manifest-be\docs\reports\performance\2026-11-27-dashboard-bootstrap-baseline.md`.
4. If you cannot sign in or run the app, stop and ask; do not invent numbers.

**Stop point.**

### Phase 1 — Backend (C:\wt\dash-manifest-be)

Current code to understand first:
- `src/ONEVO.Api/Controllers/Tenant/Dashboard/DashboardLayoutController.cs`
- `src/ONEVO.Application/Features/Dashboard/Layout/Queries/GetDashboardBootstrap/GetDashboardBootstrapQueryHandler.cs`
  (lines 34–79 resolve and persist the layout; line 83 loads all provider data — the slow part)
- `src/ONEVO.Application/Features/Dashboard/Layout/Queries/GetWidgetData/GetWidgetDataQueryHandler.cs`
- `src/ONEVO.Application/Features/Dashboard/Layout/Services/DashboardLayoutSupport.cs`, `Access/`, `Grid/`, `Registry/`, `DTOs/DashboardBootstrapDto.cs`
- `tests/ONEVO.Tests.Unit/Features/Dashboard/Layout/GetDashboardBootstrapQueryHandlerTests.cs`

Tasks:

1.1 **Extract the layout builder (G1).** Move lines 31–79 and `ResolveRects` / `InBounds` / `PlacementSize`
    from the bootstrap handler into one Application service (for example
    `Services/Layout/DashboardManifestBuilder.cs`, registered in `DependencyInjection.cs`). It loads the
    dashboard, checks the owner, computes allowed keys, capabilities flag, visible widgets, variant or
    resolved rects, persists changed rows with `SaveWithVersionAsync` (same lost-race behaviour), and
    returns a result object (dashboard, version, grid spec, ordered widgets with rects and size limits,
    allowed key set, hasGated, capabilitiesUnavailable).
    The bootstrap handler calls the builder and then only does the data load and `ToDto`.
    Existing bootstrap tests must pass unchanged.

1.2 **manifestVersion (G2).** Add a small deterministic helper: SHA-256 (hex) over dashboard id, tenant id,
    user id, breakpoint, layout version, the sorted allowed key set and the capabilities flag. Compute it
    after the save attempt. No rectangles in the digest.

1.3 **Manifest endpoint.** `GetDashboardManifestQuery(Guid DashboardId, string Breakpoint)` + handler +
    `DashboardManifestDto` (shape in spec section 7; `dataSource` = `server` for ShownOnWeb widgets with a
    provider, `client` otherwise, `unsupported` for unknown keys). Controller action
    `[HttpGet("{id:guid}/manifest")]` mirroring `Bootstrap`. Never calls `IWidgetDataOrchestrator`.

1.4 **Widget data binding.** `GetWidgetDataQuery` gains optional `string? ManifestVersion`; the controller
    reads it from the query string. When supplied, after the existing owner and access checks, recompute the
    digest from the dashboard's current version + allowed keys + capabilities flag (cheap; no layout
    resolution) and return 409 with code `MANIFEST_STALE` (format it so the controller's `Error()` emits
    `code`) when it differs. Without the parameter, behaviour is exactly as today.

1.5 **Tests** (unit, plus integration where the existing suite covers dashboards):
    - manifest rects equal bootstrap rects for: untouched default (permission variant), customized layout,
      each breakpoint, employee vs manager allowed sets, unknown/retired key;
    - manifest never calls the orchestrator;
    - persistence happens once and `manifestVersion` uses the saved version;
    - other user's / other tenant's dashboard returns 404;
    - widget data: matching version → 200, stale version → 409 `MANIFEST_STALE`, no version → unchanged,
      not-allowed widget → 403 still checked before the version.

Checks: `dotnet build src/ONEVO.Api/ONEVO.Api.csproj -c Release`, then
`dotnet test tests/ONEVO.Tests.Unit/ONEVO.Tests.Unit.csproj -c Release` and
`dotnet test tests/ONEVO.Tests.Architecture/ONEVO.Tests.Architecture.csproj -c Release`.
Run the integration suite too if Docker is running; otherwise say it was not run.

**Stop point.**

### Phase 2 — Frontend state (C:\wt\dash-manifest-fe)

Current code to understand first (`src/app/modules/dashboard/`):
- `state/dashboard.store.ts` (`refresh()` at ~line 353, sequence token, editing protection)
- `data-access/dashboard-layout-api.service.ts`, `models/dashboard-layout.model.ts`
- `widgets/widget-data.ts` (`WidgetDataStore.bind()` resets data — G3), `widgets/widget-registry.ts`
- `ui/widget-frame/widget-frame.component.ts`, `grid/`, `feature/dashboard-shell/dashboard-shell.component.ts`
- `ui/dashboard-skeleton/dashboard-skeleton.component.ts` (fixed `CARDS` — to be retired)

Tasks:

2.1 **Switch (G6).** Add `dashboardManifestLoading: boolean` to the environment files (true in development,
    false elsewhere until UAT sign-off). With false, the current bootstrap flow runs unchanged.

2.2 **API + types.** `manifest(id, breakpoint)` and `widgetData(instanceId, manifestVersion?)` in the API
    service; `DashboardManifest` / `ManifestWidget` types (layout only, no payloads).

2.3 **Store phases.** `manifestLoading → manifestReady → dataLoading → ready` (spec section 7). Load manifest
    + available widgets together, publish the grid, then run server widgets through a queue of max 4 in flight;
    apply each response to its card as it arrives. Keep the sequence token, breakpoint race handling and
    editing protection. Customization stays disabled until the manifest is present.

2.4 **Keep data on refetch (G3).** On a manifest refetch, an instance with the same `instanceId` and
    `widgetKey` keeps its data/state; only new instances (or all, when `manifestVersion` changed because the
    allowed key set changed) are queued. Do not call `bind()` in a way that wipes unchanged cards.

2.5 **409 handling.** On `MANIFEST_STALE`: cancel the queue, refetch the manifest once; a second conflict
    shows the dashboard-level error with Retry (no loop).

2.6 **Tests** (`*.spec.ts`, HTTP mocked, fixed clock): phase transitions, max 4 concurrent, per-card
    success/error, stale-response discard on breakpoint change, data kept after save/reset/breakpoint,
    single retry on 409, flag off = old flow.

### Phase 3 — Frontend skeleton rendering

3.1 Registry entries gain `skeleton` metadata (body placeholder only; no coordinates, no permissions).
3.2 `WidgetFrameComponent` shows that placeholder while the widget chunk lazy-loads; then the card's own
    loading state takes over. Follow `WIDGET_CREATION_RULES.md`; decorative blocks `aria-hidden`; no animation
    under `prefers-reduced-motion`.
3.3 Pre-manifest shell: one polite "Loading your dashboard" status, bounded by the store's error path (G6).
3.4 **Quick Actions gate (G5).** Render the real Quick Actions card first in the top-right; accept
    `naturalSize` only after permissions are resolved and the first `TimeTrackingStore.loadToday()` result
    has settled (success or error), with a short upper bound that falls back to a fixed rectangle. Then mount
    the grid once with that pinned rectangle. Later content changes must not repack the live grid.
3.5 Remove the `CARDS` array and the page-level skeleton when the flag is on (keep the old path for flag off).

Checks: `npm run check:warnings`, `npm test -- --watch=false`, `npm run lint` — all with 0 warnings
and 0 errors.

**Stop point.**

### Phase 4 — Validation (after Dabi's OK)

- Repeat the Phase 0 measurements on the trial branches; add them to the same report with a before/after table.
- Browser check: plain employee, employee with Action Center, manager on My Team, customized layout,
  desktop / tablet / mobile, throttled network. Screenshots before / during / after load.
- Check every acceptance criterion in spec section 14 (1–14) and list pass/fail with evidence.
- Decision for Dabi (DEC-117): keep (open PRs) only if criteria 9 and 13 pass; otherwise report and stop.

### Out of scope

Card redesign, permission changes, removing `/bootstrap`, any DB change, My Team-specific features beyond the
shared mechanism.
