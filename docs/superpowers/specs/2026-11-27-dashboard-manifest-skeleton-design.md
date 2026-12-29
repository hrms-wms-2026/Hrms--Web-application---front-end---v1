# Dashboard Manifest-Driven Skeleton Proposal

**Date:** 2026-11-27
**Status:** Revised 2026-11-27 after code review (gaps G1–G6); trial on separate branches
**Decision:** DEC-116, DEC-117
**Scope:** Tenant web dashboard (`My Work` first; the same mechanism also covers `My Team`)

## 1. Intent

Make the dashboard loading state have the same cards, positions and dimensions as the dashboard the signed-in user will actually receive. The solution must continue to work when the visible widgets differ because of permissions, tenant modules, breakpoint, saved customization or dashboard type.

The success condition is simple: loading content may change inside a card, but the page must not rearrange when loading finishes.

## 2. Problem found in the current implementation

The screenshots show a generic analytics skeleton with donut, bars, tiles and list cards, followed by an employee dashboard with Today at a glance, My weekly progress, Quick Actions, Today's Schedule, Action Center and Active projects. The skeleton therefore promises a different layout from the one delivered.

The code confirms the cause:

- `dashboard-skeleton.component.ts` owns a fixed five-card `CARDS` array. It does not know the current user, dashboard key, permissions, saved layout or breakpoint layout returned by the server.
- `dashboard-shell.component.ts` shows that fixed skeleton until `DashboardStore.bootstrap()` is available.
- `DashboardStore.load()` first calls `GET /dashboards/me`, then calls `GET /dashboards/{id}/bootstrap` and `GET /dashboards/{id}/widgets/available`.
- The backend bootstrap already resolves the authoritative allowed widget set, permission variant, saved/customized layout, breakpoint grid and widget dimensions.
- However, `GetDashboardBootstrapQueryHandler` also waits for all server-backed widget data providers before returning the bootstrap. By the time the authoritative layout reaches the browser, most data is already present and the useful skeleton window has passed.
- Quick Actions is a pinned, off-grid card whose measured size reserves the top-right grid cells. The final loading design must preserve this special behaviour rather than treating it as an ordinary card.

This is not primarily a styling defect. It is a loading-sequence defect: layout identity and business data are delivered in one slow response, while an unrelated hard-coded layout is shown before it.

## 3. Goals

- Use the server-authorized, personalized layout as the source of truth for both loading and loaded states.
- Preserve every widget's final `x`, `y`, `w`, `h`, grid column count, row height and gap while its content loads.
- Allow each widget to complete, fail and retry independently; one slow provider must not block the whole dashboard.
- Support `my-work`, `my-team`, permission variants, tenant module availability, saved customization and desktop/tablet/mobile layouts without separate role-specific skeleton pages.
- Keep widget chunks lazy-loaded.
- Keep accessibility behaviour, reduced-motion support and the existing dashboard customization model.

## 4. Non-goals

- Redesigning the actual dashboard cards or their data visualizations.
- Changing which roles or permissions can see a widget.
- Moving layout authority from the backend to the frontend.
- Creating one skeleton component per employee role.
- Persisting business data in browser storage.
- Changing dashboard customization, packing or save/reset behaviour except where needed to share the same geometry during loading.

## 5. Approaches considered

### A. Keep one generic skeleton and make it visually closer

Smallest change, but it still cannot match permissions, personalized layouts or dashboard type. It treats the symptom and will drift again.

### B. Maintain separate Employee, Manager, HR and Admin skeleton templates

Can match a few known defaults, but duplicates layout rules and breaks as soon as permissions or saved customization changes one user's board. The number of combinations grows with every widget and tenant module.

### C. Shared manifest with layout-first loading — selected

Return the authorized widget manifest quickly, render that exact geometry as loading cards, then load widget data independently. Both loading and loaded cards are produced from the same widget instances and layout rectangles. This is the only option that naturally covers role, permission, module, breakpoint and personalization differences.

## 6. Proposed loading model

```text
Open dashboard route
        |
        v
Measure real breakpoint
        |
        v
Fetch dashboard manifest
  - authorized visible widgets
  - saved/variant layout rectangles
  - grid specification
  - widget titles and size limits
        |
        v
Render final dashboard grid immediately
  - same widget instances
  - same x/y/w/h
  - pinned Quick Actions reserves its final corner
  - every data-backed widget starts in loading state
        |
        +-----------------------------+
        |                             |
        v                             v
Load server-backed widget data   Client-sourced widgets load
through a bounded queue          through their existing stores
        |                             |
        +-------------+---------------+
                      v
Each card replaces only its own loading body
No grid reflow; failures stay local to the card
```

Before the manifest is known, the page shows only a quiet dashboard loading shell (screen-reader text plus a subtle progress treatment), not guessed card geometry. The manifest endpoint is intentionally fast, so this state should be brief. We will not render a cached gated layout before authorization is revalidated, avoiding stale permission hints.

(G6) The shell is bounded: the manifest request uses the store's existing timeout/error handling, and once it fails or times out the page moves to the dashboard-level error and Retry state (section 10) instead of waiting indefinitely.

## 7. Shared manifest contract

### Backend

Add a layout-only endpoint:

`GET /dashboards/{dashboardId}/manifest?breakpoint=desktop|tablet|mobile`

It returns the existing layout metadata without invoking `IWidgetDataOrchestrator`:

```json
{
  "id": "dashboard-id",
  "key": "my-work",
  "title": "My Work",
  "layoutVersion": 12,
  "manifestVersion": "sha256-of-visible-layout-and-access-set",
  "grid": { "breakpoint": "desktop", "columns": 12, "rowHeight": 96, "gap": 12 },
  "widgets": [
    {
      "instanceId": "widget-id",
      "widgetKey": "today-total-time",
      "title": "My weekly progress",
      "layout": { "x": 4, "y": 0, "w": 4, "h": 3 },
      "size": { "minW": 2, "minH": 2, "maxW": 12, "maxH": 8 },
      "dataSource": "server"
    }
  ],
  "hasAllowedGatedWidgets": true,
  "capabilitiesUnavailable": false
}
```

The manifest uses the same repository lookup, ownership check, `DashboardWidgetAccess`, permission variants, breakpoint derivation and layout resolution that the current bootstrap uses. No access decision is duplicated in the frontend.

(G1) Layout persistence. Today's bootstrap GET is not read-only: when the resolved rectangles differ from the stored rows it writes them and bumps `LayoutVersion` through `SaveWithVersionAsync` (`GetDashboardBootstrapQueryHandler`). The extracted manifest builder owns this write; there is one implementation shared by `/manifest` and `/bootstrap`, so the two endpoints can never resolve different rectangles. A lost optimistic-concurrency race keeps the computed layout with the old version, exactly as today. `manifestVersion` is computed only after the save attempt, from the version actually returned.

(G2) `manifestVersion` is distinct from `layoutVersion`. It is a deterministic server-generated digest of dashboard id, user/tenant identity, breakpoint, `layoutVersion` and the sorted allowed widget key set (plus the capabilities-unavailable flag). It deliberately does not include resolved rectangles: checking it on every widget data call must be cheap (one dashboard lookup plus the access lookup the endpoint already performs), not a re-run of the full layout resolution per widget. Any change that alters the visible set changes the allowed key set or the layout version, so the digest still invalidates the manifest when permissions or modules change.

Load provider-backed data through the existing authorized per-widget endpoint, extended with the manifest version:

`GET /dashboard-widgets/{instanceId}/data?manifestVersion=...`

The frontend runs these requests through a small bounded queue (maximum four in flight). Each response is applied to its card immediately, so a slow provider cannot hold back faster cards. The endpoint rechecks dashboard ownership and current widget access, verifies that the instance belongs to the supplied manifest version, and returns `409 MANIFEST_STALE` when the current authorized layout digest no longer matches. The store then cancels the old queue and refetches the manifest once. This avoids both a wait-for-all batch and an unbounded browser request fan-out.

The existing `/bootstrap` endpoint remains during migration and can be removed only after the manifest flow is proven in UAT and no client uses it.

### Frontend

Introduce layout-only types (`DashboardManifest`, `ManifestWidget`) or refactor `DashboardBootstrap` so layout metadata is distinct from widget data state. Do not populate fake business payloads in the manifest.

`DashboardStore` gains explicit phases:

- `manifestLoading`: dashboard identity/layout is being resolved.
- `manifestReady`: the final grid can render; widgets start with `loading`, `client` or unsupported state.
- `dataLoading`: one or more bounded per-widget requests are in flight while the grid remains visible.
- `ready`: the initial queue has settled; individual card states may still be error/empty/refreshing.

After the manifest is ready and the pinned Quick Actions measurement gate has produced its reserved rectangle, the grid is mounted once. The same `DashboardGridComponent`, packing rules and saved rectangles are used for both loading and loaded states.

## 8. Skeleton ownership

The hard-coded dashboard-level `CARDS` array is removed.

Each `WIDGET_REGISTRY` entry declares its loading presentation alongside its component loader, for example:

```ts
{
  load: () => import('../feature/weekly-progress-card/...'),
  skeleton: 'weekly-progress'
}
```

The registry metadata describes only the card body's visual placeholder. It does not contain layout coordinates or permission rules. Coordinates always come from the authorized manifest.

Preferred rendering order:

1. `DashboardGridComponent` creates the final widget cell from manifest geometry.
2. `WidgetFrameComponent` lazy-loads the actual widget chunk.
3. Until the chunk is ready, the frame renders the registry's lightweight skeleton body.
4. Once the component is ready, the widget's existing `WidgetDataStore` receives `loading` state and the card renders its standard loading state.
5. Data arriving replaces the content inside the existing frame without changing grid geometry.

Where a widget already has a faithful loading state, the registry may use a shared neutral frame only for the short lazy-chunk interval. We should not create duplicate detailed skeleton markup when the actual card can own it.

Quick Actions remains pinned and client-sourced, but its current measure-then-repack behaviour cannot run after surrounding cards are visible because that would create the very layout shift this proposal removes. Once the manifest is ready, the shell first renders the real Quick Actions card in a top-right measurement gate while the rest of the grid is still withheld. (G5) The tile set depends on permissions (Settings appears only for viewers who can open a settings page) and the card's content depends on `TimeTrackingStore.loadToday()`. The gate therefore waits for both — permissions resolved and the first `today` result settled (success or error) — before accepting a measurement, with a short upper bound after which it uses the fallback rectangle. After the first non-zero `naturalSize` taken under those conditions is converted to a pinned rectangle, the shell mounts the grid once with that final reserved rectangle and projects the same card into the pinned cell. A guarded fixed fallback is used only if measurement cannot run (for example, no `ResizeObserver`), and its maximum action set is covered by browser tests. Later content changes must fit the initially reserved footprint; they do not repack the live grid. The manifest/grid must not also render the saved off-grid widget entry.

## 9. Responsive and personalized behaviour

- The shell continues measuring the container before requesting the manifest.
- Desktop, tablet and mobile request the corresponding server-resolved layout.
- A breakpoint change invalidates the in-flight manifest/data pair and requests the new manifest. Older responses are discarded using the existing sequence-token approach.
- A customized layout uses its saved rectangles; a permission-default variant uses the server's variant rectangles. Both paths are indistinguishable to the skeleton renderer.
- When allowed widgets change, refetching the manifest replaces the widget set atomically. Data from the old `manifestVersion` is not applied.
- (G3) Data retention across manifest refetches. Today `WidgetDataStore.bind()` resets each card's data on every re-bootstrap; that was invisible because bootstrap carried data. With the manifest flow a save, reset, add/remove or breakpoint change would otherwise send every card back to loading. Rule: on a manifest refetch, a widget whose `instanceId` and `widgetKey` are unchanged keeps its current data and state (re-binding only its geometry); only new instances, and all instances after an allowed-key-set change, enter the data queue. A breakpoint change keeps data too, since widget data does not depend on breakpoint.

## 10. Failure behaviour

- Manifest failure: show the existing dashboard-level error and Retry. Do not guess a role layout.
- Per-widget data failure: that widget shows its local Retry state while completed and still-loading cards continue independently.
- Network-wide failure: affected server-backed widgets move to local error states; client-sourced cards can still work. The page layout remains intact.
- Lazy chunk failure: keep the existing Unsupported/failed-widget treatment inside the correct cell.
- Capability service unavailable: preserve the current retry/empty-state semantics and never reveal unauthorized cards.
- Manifest-version conflict: cancel the old widget queue and silently refetch the manifest once; if it repeats, show the dashboard-level retry state rather than loop.

## 11. Security and privacy

- The backend remains the only authority for widget visibility.
- The data endpoint repeats ownership and access checks and accepts only dashboard/widget instances belonging to the signed-in user and tenant.
- No previous user's or previous permission set's manifest is shown from local storage.
- Skeleton variants contain no business values.
- Unsupported/retired widget keys keep their current safe placeholder behaviour.

## 12. Accessibility and motion

- The pre-manifest shell exposes one polite `Loading your dashboard` status.
- Individual decorative skeleton blocks are `aria-hidden`; they do not announce every card.
- When cards become ready, normal card semantics replace the placeholders without forced focus movement.
- Pulse/shimmer remains disabled under `prefers-reduced-motion`.
- Loading, error and retry controls keep keyboard and screen-reader support.

## 13. Delivery sequence

### Phase 0 — Baseline (G4, before any code)

- The current flow returns all data in one request with server-side bounded provider concurrency; the new flow makes 1 + N requests, each repeating the dashboard lookup and access check. Skeleton time improves, but time-to-full-content may not.
- Record, for a plain employee and a manager on desktop: `/dashboards/{id}/bootstrap` duration and SQL count (from `PerformanceBehavior` / request logging), slowest provider time, time to first meaningful card and time to last card in the browser, and dashboard CLS on a throttled profile.
- Phase 4 repeats the same measurements on the trial branches. The trial proceeds to a PR only if time-to-last-card is not worse than baseline by more than 20% and CLS meets criterion 9. Any improvement claim is stated against these numbers, never as expected.

### Phase 1 — Backend layout/data separation

- Extract the existing bootstrap layout resolution into a reusable manifest builder.
- Add manifest DTO/query/endpoint without calling widget providers.
- Extend the existing per-widget data endpoint with manifest-version binding while keeping its ownership and access checks.
- Keep `/bootstrap` unchanged for compatibility.
- Add unit and integration tests for employee/manager permission variants, customization, breakpoints, version conflict and tenant/user isolation.

### Phase 2 — Frontend manifest state

- Add manifest/data API methods and types.
- Refactor `DashboardStore` to load manifest first, render it, then apply data by `instanceId` through a maximum-four-request queue.
- Preserve cancellation, breakpoint race handling, edit-mode protection and the available-widget query.
- Keep customization disabled until the authoritative manifest is present.

### Phase 3 — Shared skeleton rendering

- Extend `WIDGET_REGISTRY` with loading presentation metadata.
- Reuse `DashboardGridComponent` for manifest loading geometry.
- Add the short lazy-chunk placeholder in `WidgetFrameComponent`.
- Add the Quick Actions measurement gate so the pinned rectangle is final before surrounding cells mount.
- Remove the fixed `CARDS` array and retire the current page-level card skeleton.
- Verify pinned Quick Actions, hidden/off-grid widgets and unsupported widgets.

### Phase 4 — Validation and rollout

- Automated frontend tests for exact manifest coordinates, per-card transitions, slow/failed cards, breakpoint changes and no unauthorized placeholders.
- Browser validation for plain employee, employee with Action Center, manager/My Team, customized layout, desktop/tablet/mobile and slow-network profiles.
- Compare screenshots before/during/after load and measure dashboard CLS.
- (G6) The new frontend flow sits behind a frontend switch (environment setting) with the `/bootstrap` path kept intact, so rollback is a configuration change, not a redeploy of old code. Enable it in UAT while retaining `/bootstrap`.
- Remove the legacy bootstrap path only in a later cleanup after UAT sign-off.

## 14. Acceptance criteria

1. For every tested user, the skeleton widget count and each visible widget's grid rectangle match the loaded dashboard.
2. A user without Action Center never sees an Action Center-shaped placeholder.
3. A customized layout loads with its saved order and sizes; it does not flash the default layout.
4. Desktop, tablet and mobile placeholders match their final breakpoint layouts.
5. One slow widget does not delay other widget content from appearing; at most four initial widget requests run concurrently.
6. A failed widget keeps its allocated space and shows a local error/retry state.
7. No unauthorized widget title, shape or data is exposed during loading.
8. Pinned Quick Actions occupies the same corner before and after other widgets finish loading.
9. Dashboard content CLS is at or below 0.05 on a controlled slow-network load, with no visible whole-grid reflow.
10. Reduced-motion mode has no pulsing/shimmer animation.
11. Frontend build, lint and unit tests complete with zero warnings; backend dashboard unit/integration tests pass.
12. Saving or resetting a customized layout, or crossing a breakpoint, does not send unchanged cards back to their loading state.
13. Time-to-last-card is within 20% of the Phase 0 baseline; the measured numbers are recorded in the PR.
14. `/manifest` and `/bootstrap` return identical rectangles for the same user, dashboard and breakpoint.

## 15. Builder calls left intentionally open

The builder may choose names for extracted internal helpers and DTO files, and may consolidate manifest/data model types where it improves clarity. Those choices must not change the endpoint semantics, server-side authorization, version binding or layout-first sequence described above.
