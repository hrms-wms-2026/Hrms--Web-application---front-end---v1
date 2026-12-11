# Dashboard data-loading skeleton validation — 2026-11-30

## Problem

The manifest trial reserved correct authorized rectangles, but `WidgetFrameComponent` stopped showing the registry skeleton as soon as the lazy component chunk resolved. On a warm load the remaining provider wait could therefore appear as a blank grid followed by the completed dashboard instead of a visible skeleton sequence.

## Correction

For a known supported widget, the frame now keeps the registry skeleton while the manifest/bootstrap input has `dataState.status === 'loading'`. The real card appears independently when that input reaches `client`, `success`, `empty`, or ordinary `error`. Unsupported widgets and chunk failures keep their existing safe treatment. A user-triggered private card refresh keeps the existing card-specific presentation.

- APIs: none.
- Database: none.
- Artificial minimum delay: none.
- Previous-manifest cache: none.

## Automated verification

| Check                                    | Result                                                                                               |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| TDD RED, Angular widget-frame suite      | 2 intended failures, 13 passes: resolved chunks incorrectly rendered while initial state was loading |
| TDD GREEN, Angular widget-frame suite    | 15/15 passed                                                                                         |
| Reviewer-fix TDD, dashboard store suite  | RED: 2 intended failures / 40 passes; GREEN: 42/42 passed                                            |
| Adjacent widget-frame/store/shell suites | 88/88 passed                                                                                         |
| `npm run check:warnings`                 | Clean production build; 0 warnings, 0 errors                                                         |
| `npm test -- --watch=false`              | 662 files, 6,304/6,304 tests passed                                                                  |
| `npm run lint`                           | Angular lint, HttpParams gate and hard-coded-colour gate clean                                       |

## Browser validation

Environment: seeded Dapi manager, 1920×1080 desktop, local development build and API.

### Controlled slow-data load

Network was set to 9 Mbps down, 1.5 Mbps up and 60 ms latency. The two server-backed widget-data responses were delayed independently to make progressive replacement observable; no UI delay was added.

- 5/5 authorized manager cells mounted.
- Lazy-chunk interval peaked at 5 registry skeletons.
- After chunks resolved, the 2 server-backed loading widgets retained shared frame skeletons until their own responses settled.
- One skeleton disappeared before the other, proving progressive per-card replacement.
- Every cell's instance id, CSS-grid row/column and bounding rectangle matched exactly during and after loading.
- CLS: `0.003997`, below the `0.05` acceptance limit.
- Final titles: Today at a glance, My weekly progress, Today's Schedule, Action Center and Active projects.

Evidence:

- `output/playwright/dashboard-data-loading-skeleton/manager-controlled-before.png`
- `output/playwright/dashboard-data-loading-skeleton/manager-controlled-during.png`
- `output/playwright/dashboard-data-loading-skeleton/manager-controlled-progressive.png`
- `output/playwright/dashboard-data-loading-skeleton/manager-controlled-after.png`

### Normal warm load

No request interception and no minimum display duration were used.

- 5 authorized cells mounted and DOM polling peaked at 5 registry skeletons during lazy-chunk resolution.
- The actual rasterized warm-load frame captured 1 remaining registry skeleton before the dashboard completed; it proves the short normal-load skeleton state was perceptible without interception.
- Skeleton interval observed by 5 ms polling: `271.6 ms`.
- First skeleton: `1,597.3 ms`; last skeleton: `1,868.9 ms` after navigation start.
- CLS: `0.000061` in the warm visual sample.
- Painted evidence: `output/playwright/dashboard-data-loading-skeleton/manager-warm-during.png`.

The authorized manifest and Quick Actions gate still precede the grid for security and stable geometry. Therefore a bounded pre-manifest interval remains; this correction does not guess or cache a user's cards before authorization resolves. Once the grid mounts, it no longer skips directly from an empty canvas to completed provider-backed cards.

### Customize-mode settlement review fix

A fresh review found that entering Customize while a provider request was pending could leave the draft widget on its cloned `loading` state after the saved dashboard settled. The store now overlays the latest provider `dataState` and payload onto matching draft instances while preserving the draft's layout and membership. Two focused tests proved both success and ordinary-error settlement: RED was 2 failures / 40 passes, then GREEN was 42/42.

### Repeat performance sample

Using the Phase 4 throttled measurement script, three manager runs produced:

|        Run | First meaningful card |      Last card |          CLS |
| ---------: | --------------------: | -------------: | -----------: |
|          1 |            1,329.9 ms |     1,394.0 ms |     0.000024 |
|          2 |            1,275.2 ms |     1,361.1 ms |     0.000047 |
|          3 |            1,292.5 ms |     1,366.8 ms |     0.000071 |
| **Median** |        **1,292.5 ms** | **1,366.8 ms** | **0.000047** |

The median last-card time is 3.7% slower than the prior Phase 4 manager sample (`1,317.6 ms`) and 18.0% slower than the original Phase 0 baseline (`1,157.9 ms`), remaining within the approved +20% gate. The correction changes presentation only; it does not hold back provider responses or card rendering.

## Result

Pass. The approved data-loading skeleton is perceptible on a normal warm load, persists through actual server-data waiting, replaces cards independently, preserves exact geometry, and keeps build/test/lint and CLS gates green. The remaining pre-manifest interval is intentional and unchanged.
