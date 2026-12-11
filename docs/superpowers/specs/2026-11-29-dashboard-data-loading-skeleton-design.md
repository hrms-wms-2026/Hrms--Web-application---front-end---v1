# Dashboard Data-Loading Skeleton — Design

**Date:** 2026-11-29  
**Decision:** DEC-124  
**Scope:** frontend trial branch only

## Intent

The manifest trial already reserves the correct authorized card rectangles, but on a warm local load the registry placeholder disappears as soon as the lazy component chunk resolves. The remaining per-card data wait can therefore look like a blank grid. Keep the manifest-aligned placeholder visible throughout each card's initial server-data loading period so the normal experience visibly matches the intended skeleton.

## Goals

- In each authorized manifest cell, show its registry skeleton while either the component chunk is pending or the manifest widget's initial `dataState.status` is `loading`.
- Replace each skeleton independently as that card reaches `client`, `success`, `empty`, or `error`.
- Preserve exact grid geometry, reduced-motion behavior, per-card progressive rendering, and retained data across manifest/breakpoint refetches.

## Non-goals

- No artificial minimum skeleton duration.
- No previous-manifest browser cache.
- No API, authorization, manifest, database, card redesign, or manual-refresh behavior change.
- No change to the pre-manifest security gate: before the authorized manifest arrives, the shell still shows only its bounded loading status and Quick Actions measurement gate.

## Approaches considered

1. **Extend the frame skeleton through initial data loading — selected.** Uses the authoritative manifest widget state, adds no wait, and lets fast cards reveal themselves independently.
2. **Force a minimum visible duration.** Rejected because it deliberately delays fast content and worsens the performance metric solely for animation visibility.
3. **Render a cached previous manifest immediately.** Rejected because it adds stale-permission/previous-user exposure risk and substantially increases invalidation complexity.

## Design

`WidgetFrameComponent` remains the single switch between the registry skeleton, unsupported state, and real card component.

- Unknown/retired widget or `UNSUPPORTED_WIDGET`: keep the existing unsupported treatment.
- Lazy chunk failure: keep the existing unsupported treatment.
- Known widget with chunk pending: show its registry skeleton, as today.
- Known widget whose manifest-provided `widget.dataState.status` is `loading`: continue showing the same registry skeleton even after the chunk resolves.
- `client`, `success`, `empty`, or ordinary `error`: render the loaded card component. Error must render the card so its local Retry UI remains available.

The frame uses the manifest/bootstrap input state for this initial-load gate, not the card's private `WidgetDataStore.refresh()` state. Therefore a user-triggered refresh keeps the current card-specific refresh presentation rather than replacing an already visible card with a full-frame skeleton. Matching retained cards keep their non-loading state on breakpoint/save/reset refetches and do not flash.

## Verification

- TDD component tests: resolved chunk + initial loading still shows the skeleton; loading→success swaps in the card; ordinary error renders the card retry path; unsupported/chunk-failure behavior remains unchanged.
- Existing store tests continue proving independent per-card completion and retained data.
- Run focused tests, zero-warning build, full frontend tests, and lint.
- Browser hard-refresh on the local manager dashboard: capture before/during/after and confirm the skeleton is perceptible without artificial delay, authorized card count/rectangles match, and final CLS remains at or below 0.05.

## Change summary

- APIs: none.
- Database: none.
- Expected production files: `widget-frame.component.ts` and its spec only unless a test exposes a necessary adjacent correction.
