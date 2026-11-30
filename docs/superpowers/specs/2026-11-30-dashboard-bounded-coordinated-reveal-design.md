# Dashboard bounded coordinated reveal design

**Date:** 2026-11-30  
**Status:** Proposed for approval  
**Decision:** DEC-140  
**Branch:** `feat/dashboard-manifest-skeleton`

## Intent

The authorized manifest already gives the dashboard's final card set and geometry, but the cards currently replace their skeletons independently. On a fast or uneven connection this can look like unrelated pieces popping into place. The initial dashboard should instead present one coherent loading surface and one coordinated content reveal, without making one slow or failed widget block the page indefinitely.

## Goals

- After authorization and Quick Actions measurement resolve, show the exact skeleton for every visible manifest card and the pinned Quick Actions card in one painted dashboard layout.
- Start all existing widget work immediately and concurrently; the reveal policy must not serialize or delay network requests.
- Reveal the ready dashboard together as soon as every initial widget has reached a presentable terminal state: success, empty, ordinary error, unsupported, or chunk-load error.
- Fail open after 1.5 seconds from the first full-skeleton paint. At the deadline, reveal every settled card together and leave only unresolved cards on their own matching skeletons.
- Never add a minimum skeleton duration. If everything settles quickly, reveal immediately.
- Preserve the exact manifest geometry and the current low-CLS behavior.

## Non-goals

- No API, database, permission, manifest, or layout contract changes.
- No previous-user manifest cache and no guessed role/permission skeletons before authorization.
- No change to later manual refresh, polling, retry, breakpoint refresh, or Customize behavior.
- No attempt to wait for optional secondary details opened after the card's primary state is presentable.
- No global application network-idle detector.

## Anti-goals

- Do not use `setTimeout` as an artificial minimum display duration.
- Do not use `Promise.all` in a way that lets one rejection cancel the entire dashboard.
- Do not wait forever for a widget that never reports readiness.
- Do not hide real content by failing to mount it; client widgets must be alive behind the skeleton so their current fetch paths can run.
- Do not expose hidden content to keyboard focus or assistive technology before reveal.

## Approaches considered

### 1. Progressive per-card reveal

Keep the current behavior: each frame swaps independently when its lazy chunk and data settle. This is the fastest perceived rendering, but it is the visual inconsistency this change is meant to remove.

### 2. Strict all-or-nothing barrier

Wait for every widget forever, then reveal the entire dashboard once. This gives a perfectly atomic reveal when all dependencies behave, but one slow request, hung client store, or missed readiness signal can hold the whole page indefinitely. Rejected.

### 3. Bounded coordinated reveal — selected

Mount the real cards behind their matching skeletons, track a small explicit initial-readiness contract, and reveal together when all cards settle. A 1.5-second fail-open deadline reveals settled cards and lets only unresolved cards continue progressively. This keeps the coherent first transition without turning the slowest card into an unbounded page-level dependency.

## Current constraints

- The dashboard store centrally owns readiness for `dataSource=server` widgets through `BootstrapWidget.dataState`.
- `dataSource=client` cards fetch inside their own components. The shell cannot infer their true readiness from HTTP activity or component chunk resolution.
- The grid dynamically imports card components through `WIDGET_REGISTRY`.
- Quick Actions is pinned outside the manifest widget grid and currently participates in a separate permission/today-data measurement gate.
- The existing server-widget queue has a concurrency cap of four and must remain unchanged.

## Design

### 1. Shell-scoped initial reveal coordinator

Add a `DashboardInitialRevealCoordinator`, provided by each `DashboardShellComponent`. It owns one initial generation only and exposes:

- `begin(requiredIds)` after the authorized grid and Quick Actions skeleton can paint;
- `settle(instanceId)` as an idempotent operation;
- `releaseState`: `waiting | complete | timedOut`;
- the set of unresolved instance ids after a timeout;
- `reset()` only for a genuinely new dashboard load generation before the first reveal.

The required set contains every visible manifest widget instance plus a stable synthetic id for pinned Quick Actions. Hidden/off-grid widgets never participate.

The 1.5-second deadline starts after the first full skeleton render, using Angular's render callback rather than consuming the budget during manifest or lazy-chunk work. The timer is cancelled when all ids settle or when the shell is destroyed.

### 2. Skeleton overlay with live, inert content underneath

Every initial `WidgetFrameComponent` mounts its real lazy component immediately so chunk loading and client fetch paths start as they do today. While the coordinator is waiting:

- the registry skeleton is the visible layer;
- the real content layer is visually hidden and marked `inert` plus `aria-hidden=true`;
- the frame keeps its final manifest rectangle;
- chunk failure and unsupported states count as terminal.

Quick Actions uses the same presentation rule: its measured real component remains mounted but hidden/inert behind a matching pinned skeleton until it settles or the deadline releases it. The pre-paint gate waits only for permission filtering and natural-size measurement. Its existing today/shift request starts immediately during that measurement and is never held back by the coordinator; if it has already reached a presentable state when `begin()` runs, its synthetic id is registered as settled immediately.

After a normal complete release, all frames remove their skeleton layer in the same Angular render. After a timed-out release, settled frames reveal together; unresolved frames keep their own skeleton and reveal individually when they later settle.

An optional 120 ms opacity transition may soften the single swap. It is disabled under `prefers-reduced-motion`. Geometry never animates.

### 3. Explicit widget readiness contract

Add an optional frame-provided `DashboardWidgetInitialReadyRef` injection token:

```ts
interface DashboardWidgetInitialReadyRef {
  settle(): void;
}
```

Outside a dashboard frame the token is absent and existing standalone card behavior is unchanged.

Readiness means the primary card surface is presentable, not that every optional secondary request has completed:

- server widget: `dataState` leaves `loading` for success or ordinary error;
- client widget: its existing primary state reaches success, empty, or error and calls `settle()` once;
- chunk load failure or unsupported widget: the frame settles itself and shows the existing safe error state;
- Quick Actions: permission filtering and its initial today/shift request reach a presentable success, empty, or error state.

Each registry card that can be visible on an initial dashboard must wire its existing primary-state transition to the optional token. The implementation plan must inventory every `WIDGET_REGISTRY` entry and tests must fail if a visible client widget has no readiness policy. Hidden widgets are excluded until they become visible products.

### 4. Release semantics

Normal path:

1. Authorization, manifest, available-widget list, and Quick Actions measurement resolve.
2. The full exact skeleton grid paints once.
3. Existing server requests and client component fetches run concurrently.
4. Each frame reports a terminal presentable state.
5. When the required set is empty, the coordinator releases every frame in one render.

Timeout path:

1. At 1.5 seconds, mark the generation `timedOut`.
2. Reveal all settled frames together.
3. Keep only unresolved frames on their own skeletons.
4. Reveal each unresolved frame when it later settles; an ordinary error is a valid terminal result.

The timeout is a maximum wait, not a minimum display time.

### 5. Refresh and navigation rules

- The barrier is initial-load only. Manual refreshes and background refreshes retain current card content and current private refresh treatment.
- A superseding dashboard load invalidates the previous generation so late signals cannot release the new page.
- If an accepted replacement manifest changes visible widget membership before the first release, discard the old required set, paint the replacement skeleton grid, and begin a fresh generation and deadline. Removed widget ids can never hold the replacement dashboard until timeout.
- Breakpoint changes that preserve the same widget set do not re-arm the barrier after the first reveal.
- After the first release, a breakpoint or membership refresh never re-arms the page-level barrier; existing retention and per-card loading behavior apply.
- Navigating to a different dashboard shell creates a new scoped coordinator and a new initial generation.
- Entering Customize does not bypass or restart the barrier; if the deadline releases during editing, the latest settled data continues to overlay draft geometry as implemented in `c016d906`.

### 6. Accessibility

- One `role=status` with polite text announces “Loading your dashboard” for the coordinated initial state; individual skeletons stay `aria-hidden`.
- Hidden real card layers are inert and `aria-hidden` until revealed.
- The release announcement occurs once; late post-timeout card changes use their existing card-level error/status semantics.
- No focus is moved during reveal.

### 7. Failure handling

- Ordinary widget errors settle the barrier and reveal the card's existing error UI.
- A missing client readiness signal cannot block longer than 1.5 seconds and is observable in development/test diagnostics.
- A manifest-stale response keeps the existing manifest retry behavior and starts a fresh generation only when the replacement authorized manifest is accepted.
- Cancellation and destroyed shells clear timers and ignore late signals.

## Testing and acceptance

### Unit/component tests

- Coordinator releases immediately when all required ids settle.
- Duplicate/unknown settle calls are harmless.
- The 1.5-second deadline reveals settled ids and retains unresolved ids.
- Destroy and superseding generation cancel/ignore late signals.
- Frames mount content while showing skeletons, and hidden content is inert/aria-hidden.
- Server success, empty-equivalent payload, ordinary error, unsupported widget, and chunk failure all settle correctly.
- Client-card primary success/empty/error transitions settle once.
- Quick Actions participates in the same initial barrier.
- Later refresh never restores the page-level barrier.

### Browser acceptance

- Manager and plain-employee dashboards show all authorized skeleton rectangles together after the secure manifest gate.
- With staggered responses below 1.5 seconds, all real cards appear in one painted transition.
- With one response delayed beyond 1.5 seconds, settled cards reveal together at the deadline and only that card remains a skeleton.
- Failed card response reveals an error card without blocking other cards.
- No unauthorized/guessed card appears before manifest authorization.
- CLS remains below 0.05.
- Median last meaningful card stays within the existing +20% performance gate; requests remain concurrent and server queue concurrency remains four.

## Rollout and observability

- Keep the existing dashboard-manifest feature switch as the rollback boundary.
- Add development/test diagnostics for generation start, complete release, timeout release, and unresolved widget keys; do not add production console noise.
- No new analytics or backend telemetry is required for this trial.

## Builder calls left open

- Exact class/file split for the coordinator and token.
- Whether the 120 ms opacity transition is implemented in the frame or grid, provided reduced-motion and no-geometry-animation requirements hold.
- Mechanical ordering of client-card readiness wiring and tests.

