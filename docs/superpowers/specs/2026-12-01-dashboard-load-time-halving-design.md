# Dashboard load-time halving design

**Date:** 2026-12-01
**Status:** Approved
**Decisions:** DEC-153, DEC-155, DEC-157
**Branch:** `feat/dashboard-manifest-skeleton`

## Intent

Reduce the measured warm employee-dashboard navigation-start median from **1,052 ms** to **526 ms or less** while preserving the authorized manifest, exact skeleton geometry, one coordinated reveal, the maximum-four widget-data queue, and the 1.5-second fail-open.

The measured regression is mostly frontend critical-path delay rather than document loading or layout shift: DOMContentLoaded changed only from 76 ms to 79 ms, while the manifest started about 89 ms later and the interval from the last relevant dashboard response to coordinated release grew by about 161 ms.

## Goals

- Start authorized dashboard work earlier.
- Remove serial and non-critical requests from the initial path.
- Remove the hidden Quick Actions data/measurement gate without changing its visible actions.
- Fetch the required lazy chunks as soon as the manifest identifies them.
- Keep one atomic first reveal, but release it on one explicit readiness barrier without extra render turns.
- Defer unrelated application polling and duplicate status reads until after the dashboard is ready.
- Reach the absolute diagnostic target of 526 ms or less in the same local setup, and show at least a 50% current-to-optimized reduction in a separate identical production-build comparison; if Pass 1 misses, continue to the separately approved Pass 2.

## Non-goals

- No role, permission, tenant-module, card-content, saved-layout, or Customize behavior changes.
- No progressive per-card reveal on the normal path.
- No increase to the widget-data concurrency cap of four.
- No cross-user or previous-permission manifest cache.
- No artificial minimum skeleton duration.
- No removal of the 1.5-second fail-open.
- No database schema or migration change in Pass 1.

## Anti-goals

- Do not claim success from a dev-server-only number; use identical old/current production builds for the acceptance result.
- Do not hide a slower API behind animation.
- Do not wait for global network idle.
- Do not let an optional request, drawer catalog, background poll, or secondary card detail join the initial barrier.
- Do not duplicate backend authorization decisions in the frontend.

## Evidence and constraints

- Valid controlled samples (same employee, viewport, browser, API; 20-second spacing) were old `807/769/774 ms`, median `774 ms`, and current `1052/915/1057 ms`, median `1052 ms`.
- Current is 278 ms / 35.9% slower than the comparison revision.
- CLS remains excellent (`0.000103` current), so geometry must not be traded for speed.
- `DashboardShellComponent` waits for `afterNextRender()` before calling `DashboardStore.load()`.
- `DashboardStore.load()` serially fetches `/dashboards/me` before manifest and available-widget requests.
- `/widgets/available` is awaited on the initial path even though it is needed only by Customize.
- Quick Actions mounts an invisible real component, waits for permissions and the shared attendance-today terminal state, measures DOM, and has a 500 ms fallback before the grid can mount.
- Card chunks begin loading only after the manifest, Quick Actions gate, grid, and frame exist.
- The coordinated reveal uses per-frame settlement signals plus `afterRenderEffect()`.
- Several unrelated app-shell reads and repeated monitoring-activation reads compete with the dashboard and caused local rate-limit interference during measurement.

## Approaches considered

### A. Frontend critical-path compression — selected Pass 1

Start earlier, remove serial/non-critical gates, preload known chunks, replace the Quick Actions hidden measurement with a deterministic footprint, centralize readiness, and defer unrelated polling. This directly addresses the measured 89 ms pre-manifest and 161 ms post-data gaps with the lowest security risk.

### B. API aggregation and manifest-query consolidation — conditional Pass 2

Add a batched widget-data endpoint and consolidate capability reads in the manifest builder. This can reduce network and database overhead, especially on higher latency, but expands backend scope and is unnecessary if Pass 1 reaches 526 ms.

### C. Authorized manifest caching — not selected

Use ETag or user-scoped caching keyed by permission and layout versions. This helps warm revisits but introduces invalidation and security complexity, and does not improve a genuinely cold authorized load. It is not part of this implementation.

## Selected design: Pass 1

### 1. Instrument the critical path first

Add production-safe User Timing marks/measures for:

- dashboard load requested;
- dashboard identity resolved;
- manifest request start/end;
- initial card chunks requested/settled;
- widget data queue start/settled;
- Quick Actions footprint ready;
- reveal barrier prepared/released/timed out.

No user, tenant, widget payload, or permission values are recorded. Tests assert mark ordering. The validation report records medians and the longest phase; optimization is driven by measured phase changes rather than total-time guesses.

### 2. Start loading before the first render

Derive a provisional breakpoint synchronously from the viewport and call `store.load()` during shell initialization rather than from `afterNextRender()`. The first container measurement remains authoritative:

- if it matches, no additional request occurs;
- if it differs, cancel the provisional generation and request the correct manifest;
- late provisional responses retain the existing sequence-token protection and cannot update the page.

This preserves responsive correctness while removing one render turn from the common full-width dashboard path.

### 3. Resolve the dashboard and manifest in one request

Add an authorized key-based manifest endpoint, for example:

`GET /dashboards/by-key/{dashboardKey}/manifest?breakpoint=desktop`

It performs the same current-user, tenant, ownership, access, layout and manifest-version work as the id-based endpoint and returns the dashboard id required for later mutations. The existing id-based manifest and `/bootstrap` endpoints remain compatible. Initial load no longer waits for `/dashboards/me`; reloads may use the already-known id.

### 4. Remove available widgets from initial readiness

The initial manifest flow no longer awaits `/widgets/available`. Fetch the catalog after the first reveal using a low-priority task, or on the first Customize/Add action if it is not ready. The drawer shows its existing bounded loading/error treatment. Save/reset/layout behavior is unchanged.

### 5. Replace hidden Quick Actions measurement with a deterministic footprint

Quick Actions geometry depends on breakpoint and the permission-filtered action count; attendance-today changes state/label, not the number of tiles or their minimum cell footprint. Introduce one pure footprint function shared by the shell and tests:

`quickActionsFootprint(breakpoint, actionCount) -> pinned grid rectangle`

Permissions remain sourced from the authenticated permission store. The shell calculates the footprint as soon as permissions are ready, mounts the final grid once, and lets the visible Quick Actions instance load attendance normally behind its matching skeleton. Remove the invisible duplicate component, 500 ms measurement timeout, and its duplicate readiness coupling.

Contract tests cover 2/3-action variants, every breakpoint, long labels, wrapping, zoom/reduced-width cases, and assert that the visible card stays inside the reserved rectangle. If those tests show a deterministic footprint cannot contain all supported cases, retain one offscreen geometry-only element that never loads attendance and is not part of the reveal barrier; do not restore the current data-dependent gate.

### 6. Preload manifest-selected card chunks

When the manifest is accepted, immediately call each visible registry entry's loader and de-duplicate by widget key. Store the resulting promises in a shell-scoped component cache used by `WidgetFrameComponent`; the frame must reuse the promise rather than trigger a second import. Chunk failure becomes the existing terminal error state and settles the barrier.

This is selective preloading only: unauthorized, hidden and unselected widget chunks are never requested.

### 7. Use one explicit initial-readiness barrier

Keep the current `DashboardInitialRevealCoordinator` semantics, but feed it promises/signals owned by the store/frame rather than relying on an additional `afterRenderEffect()` turn for release:

- server widget: data leaves `loading` and its component chunk is settled;
- client widget: its explicit primary-state readiness and chunk are settled;
- Quick Actions: attendance success/empty/error and its visible component chunk are settled;
- ordinary error/unsupported/chunk failure is terminal;
- every terminal input behaves as `allSettled`, never fail-fast.

Prepare the required id set when the manifest is accepted. Mount live inert content and skeletons in the next render. Start the 1.5-second timeout after that skeleton paint. When the barrier is empty, schedule exactly one render-frame release for all settled cards. The timeout path and unresolved-card behavior remain exactly as DEC-140/141 specify.

### 8. Defer and de-duplicate non-critical startup work

Inventory app-shell requests observed during dashboard navigation. A request stays on the initial path only when it is needed for authentication, authorization, company selection, manifest contents, visible card primary state, or Quick Actions primary state.

- Run announcements, notification refreshes, monitoring activation refreshes, drafts and similar background work after the dashboard-ready signal or during idle time.
- Share identical in-flight/status reads with `shareReplay` or the existing signal store instead of issuing one request per consumer.
- Visibility/focus polling resumes normally after initial readiness.
- Authentication and authorization requests are never deferred.

Architecture tests maintain an allowlist of initial dashboard requests and fail on accidental duplicates.

## Conditional Pass 2

Pass 2 is not implemented unless the approved Pass 1 production-build median remains above 526 ms.

1. Add one authorized batch data endpoint that accepts manifest-bound instance ids, preserves per-widget states/errors, runs providers at maximum concurrency four, and never lets one failure fail the whole response.
2. Consolidate `GetAllowedKeysAsync` and `CapabilitiesUnavailableAsync` into one access snapshot and remove redundant capability/database reads.
3. Move avoidable layout normalization writes out of the steady-state manifest GET while preserving optimistic concurrency and rectangle parity.

Pass 2 requires its own measured bottleneck evidence and design amendment before implementation.

## Loading sequence

```text
Route activates
  -> provisional breakpoint + key-based manifest request immediately
  -> auth/permission readiness in parallel
  -> manifest accepted
       -> exact grid/skeleton model
       -> deterministic Quick Actions footprint
       -> selected chunks preload
       -> max-4 widget data queue
  -> one explicit all-settled readiness barrier
  -> one coordinated reveal frame
  -> deferred catalog and background polling
```

## Failure, security and accessibility

- Manifest authorization and tenant/user ownership remain backend-only.
- No cached or guessed gated layout is shown before the manifest.
- Provisional-breakpoint cancellation cannot apply stale data.
- Quick Actions action visibility continues to use the existing permissions; only geometry calculation changes.
- Hidden live content remains `inert` and `aria-hidden` until release.
- Manifest, chunk, widget and deferred-request failures retain their current bounded error semantics.
- One polite status changes from loading to ready once; no focus movement is introduced.

## Testing

### Automated

- Provisional breakpoint starts immediately, reconciles once, and discards stale responses.
- Key-based manifest has id-based endpoint parity and tenant/user isolation.
- Initial load does not await `/dashboards/me` or `/widgets/available`.
- Quick Actions footprint variants match the rendered rectangle without hidden attendance loading.
- Only authorized selected chunks preload, once per key.
- Barrier releases once, in one frame, for success/empty/error/chunk failure.
- Timeout remains exactly 1,500 ms and unresolved cards remain covered.
- Background requests wait for ready/idle and identical requests are shared.
- Existing full dashboard, build, lint and backend tests remain green with zero new warnings.

### Controlled browser acceptance

- Same account, viewport, API and navigation-start clock. Run the local diagnostic setup and an identical current-vs-optimized production-build comparison separately; never mix their numbers.
- One warm-up and at least five alternating valid samples when rate limits allow; otherwise three samples with documented spacing.
- Local diagnostic median last meaningful dashboard `<= 526 ms`; production-build optimized median is at least 50% below its freshly measured current-build median.
- CLS `< 0.01` and no skeleton/final rectangle mismatch.
- Employee, manager, customized layout and desktop/tablet/mobile paths pass.
- Delayed and failed widgets preserve coordinated release and 1.5-second fail-open.
- Request trace proves maximum four widget-data calls and no unauthorized chunk/request.

## Delivery and rollback

- Keep the existing manifest feature switch as the rollback boundary.
- Implement Pass 1 in small measured commits: instrumentation; early/key-based manifest; deferred catalog; deterministic Quick Actions; chunk preload/barrier; background request deferral; validation.
- Record the median after each step so a regression can be reverted independently.
- Do not push or open a PR until Dabi requests it and the acceptance report is approved.

## Builder calls

- Exact User Timing mark names and internal helper filenames.
- Whether post-ready prefetch uses `requestIdleCallback` with a timeout or Angular's scheduler abstraction, provided it is cancellable and has a deterministic test fallback.
- The smallest request allowlist that preserves authenticated shell correctness.
