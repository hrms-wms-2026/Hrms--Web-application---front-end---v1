# Dashboard bounded coordinated reveal validation — 2026-11-30

## Outcome

The coordinated-reveal implementation is code-complete on the isolated trial branch. Normal manager and plain-employee dashboard paths render the authorized card set, the manager's tracked card groups reveal in the same 25 ms polling sample, and every repository gate is green.

Keep the change on the trial branch. Do not merge it yet: a fresh controlled-browser CLS capture and delayed/error network-interception pass are still required because the available live-browser bridge did not expose performance observers or request interception.

- API changes: none.
- Database changes: none.
- Permission, manifest, layout and backend changes: none.
- Artificial minimum skeleton duration: none.
- Maximum coordinated wait: 1,500 ms.
- Existing server-widget request queue: unchanged at four.

## Automated verification

| Check                                                                    | Result                                                     |
| ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Coordinator/readiness focused suite                                      | 15/15 passed                                               |
| Frame/grid/shell/Quick Actions focused suite                             | 93/93 passed                                               |
| My Work readiness focused suite                                          | 85/85 passed                                               |
| My Team readiness/architecture focused suite                             | 46/46 passed                                               |
| Dashboard suite before Development integration                           | 121 files, 1,257 tests passed                              |
| Final shell regression after lint correction                             | 35/35 passed                                               |
| Full suite before Development integration                                | 664 files, 6,341/6,341 tests passed                        |
| Post-merge review regressions                                            | 4 files, 84/84 tests passed                                |
| Reviewer follow-up Quick Actions regression                              | RED: 1 intended failure / 15 passes; GREEN: 16/16 passed   |
| Quick Actions plus affected host specs                                   | 3 files, 23/23 tests passed                                |
| Final post-merge dashboard suite                                         | 121 files, 1,263/1,263 tests passed                        |
| Final post-merge full suite with temporary `maxWorkers: 4` runner config | 668 files, 6,373/6,373 tests passed                        |
| `npm run check:warnings`                                                 | Clean production build; 0 warnings, 0 errors               |
| `npm run lint`                                                           | Angular lint, HttpParams and hard-coded-colour gates clean |

The temporary bounded-worker Vitest config was deleted after the run and is not part of the change. The default unbounded fork pool had previously failed inside Vitest with `Worker is already running tests`; no product assertion failed, and the bounded run completed every test.

The deterministic tests cover the browser paths that could not be intercepted live: exact 1,499/1,500 ms deadline behavior, normal early completion without a minimum wait, one unresolved widget remaining covered after timeout, late settlement, ordinary error as terminal, pinned Quick Actions settlement, stale-generation isolation, and the server queue's existing concurrency behavior.

## Development integration and fresh review

`origin/Development` at `a1aeaa28` was merged into the isolated feature branch with merge commit `8e607672`; Git reported no conflicts. The merge touched six dashboard implementation/spec files and the broader Development feature set, then passed the post-merge dashboard, production build, lint and full-suite gates above.

A fresh read-only whole-branch review found five important edge cases. A focused RED run first failed to compile because the accepted-load revision and retained-settlement contract did not exist. The correction then added:

- an accepted dashboard-load revision so a same-membership superseding manifest gets a fresh coordinator generation;
- retained client-card settlement relay into that replacement generation, while frame-owned server readiness is still re-evaluated;
- Quick Actions terminal-state observation so the 500 ms measurement fallback cannot report ready while attendance is pending;
- an invisible, inert and `aria-hidden` measurement card plus an active loading status;
- one stable polite status that changes once from `Loading your dashboard` to `Dashboard ready`.

The focused GREEN run passed 84/84 tests before the broader gates.

The reviewer follow-up found one remaining de-duplication edge case: when another screen had already started `loadToday()`, the store returned immediately and the measurement instance could treat that returned promise as terminal. A new RED test reproduced the early settlement. Quick Actions now waits on the shared store's real `todayLoading` plus success/error terminal markers for both measurement and reused instances; the follow-up GREEN run passed 16/16. Two host-spec store stubs were brought up to the real signal contract, after which the final dashboard and full-suite gates passed.

## Live browser acceptance

Environment: local Dapi tenant FE at `https://dapi.onexso.com:4200/dashboard`, local API, desktop viewport.

### Manager

The authenticated Dapi owner path settled to the expected manager dashboard: Today at a glance, My weekly progress, Quick Actions, Today's Schedule, Action Center and Active projects. A captured settled frame showed the same dashboard geometry as the authorized layout.

Three warm reload samples started immediately after the browser reload completed. Polling was 25 ms; the first full registry-skeleton sample and the first sample containing all tracked final card groups were:

|        Run | First full skeleton | Coordinated final groups | Observed reveal spread |
| ---------: | ------------------: | -----------------------: | ---------------------: |
|          1 |              690 ms |                 1,610 ms |               <= 25 ms |
|          2 |              771 ms |                 1,540 ms |               <= 25 ms |
|          3 |              623 ms |                 1,462 ms |               <= 25 ms |
| **Median** |          **690 ms** |             **1,540 ms** |           **<= 25 ms** |

`My weekly progress`, `Action Center` and `Quick Actions` all became present in the same polling sample on each run. These values are post-load sampling values, not navigation-start Performance API values, so they must not be presented as a like-for-like regression percentage against the prior 1,366.8 ms navigation-start median.

### Plain employee

A separate authenticated seeded plain-employee context settled to the employee card set: Today at a glance, My weekly progress, Today's Schedule, Active projects and Quick Actions. Action Center/approvals were absent. The existing unguarded My Team quick action remained visible; that is a separately recorded product question and was intentionally not changed here.

### Security and geometry

The pre-manifest interval showed only the application/company-loading shell; no role layout was guessed before the authorized manifest. Once prepared, six registry skeleton nodes were observed together on the manager path. Real content remained mounted inert and `aria-hidden` behind its overlay until release, as enforced by the frame and shell tests.

## Acceptance items still requiring a controlled browser harness

The browser bridge used for the final live pass deliberately omitted `PerformanceObserver`, the Performance API and request interception. Therefore this run did not fabricate results for:

- a fresh CLS number (required `< 0.05`);
- screenshots exactly at 1,499 ms, 1,500 ms and delayed final settlement;
- a live failed-initial-request error capture;
- network-level proof that no request waits for the reveal timer;
- a navigation-start timing comparison with the prior 1,366.8 ms median.

The immediately preceding unchanged-geometry trial measured median CLS `0.000047` and last card `1,366.8 ms`, but those values are historical evidence, not fresh measurements of this change.

## 2026-12-02 instrumented production-optimized baseline

Task 1 of the load-time-halving plan added guarded User Timing marks without changing request or reveal ordering. The controlled run used the seeded plain employee Roshan Perera, the feature backend at `https://dapi.onexso.com:7229`, the feature frontend at `https://dapi.onexso.com:4212`, and a 1920×1080 headed Chromium viewport. The frontend was built with production optimization, licence extraction, source maps disabled and output hashing enabled while retaining the development environment replacement because `environment.prod.ts` intentionally disables manifest loading.

One warm-up (`1,021.2 ms`) was excluded. The three valid samples were spaced by 20 seconds; every sample completed through the normal coordinated-release path with no API failure or 429 response.

| Metric                           |    Run 1 |    Run 2 |    Run 3 |       Median |
| -------------------------------- | -------: | -------: | -------: | -----------: |
| Navigation → coordinated release | 578.3 ms | 676.2 ms | 491.2 ms | **578.3 ms** |
| Manifest request                 |  68.0 ms | 109.6 ms |  57.3 ms |  **68.0 ms** |
| Server-widget data               | 163.9 ms | 139.7 ms | 136.8 ms | **139.7 ms** |
| Prepared → released              | 181.8 ms | 151.5 ms | 120.3 ms | **151.5 ms** |
| CLS                              | 0.000052 | 0.000052 | 0.000052 | **0.000052** |

Median phase marks from navigation start were: load requested `206.7 ms`, manifest start `246.0 ms`, manifest end `314.0 ms`, footprint ready `396.4 ms`, data settled `478.1 ms`, reveal prepared `396.5 ms`, and reveal released `578.3 ms`.

This is the fresh pre-optimization baseline for Tasks 2–6. It does **not** yet pass the fixed `526 ms` acceptance gate: the median is `52.3 ms` over target, although one sample completed in `491.2 ms`. The final acceptance comparison must repeat the same build, account, API, viewport, clock and spacing after Pass 1.

Visual evidence: `output/playwright/.playwright-cli/page-2026-12-02T05-27-55-379Z.png`.

## 2026-12-03 Pass 1 acceptance run

The final run used the same seeded plain employee (Roshan Perera), 1920×1080 viewport, feature API on `https://dapi.onexso.com:7229`, and production-optimized manifest-enabled frontend on `https://dapi.onexso.com:4212`. A temporary observer was injected into the built artifact only (not source control) to expose User Timing, resource timing and CLS. One warm-up was excluded and the three valid samples were spaced by 20 seconds. The initial attempt accidentally reached a stale main-clone API bound to IPv6 localhost and returned 404 for the new key-manifest route; that invalid attempt was excluded. The feature API was then made the sole IPv4/IPv6 listener and all recorded runs completed normally without 429 or dashboard errors.

| Metric                           |    Run 1 |    Run 2 |      Run 3 |       Median |
| -------------------------------- | -------: | -------: | ---------: | -----------: |
| Navigation → coordinated release | 884.3 ms | 812.9 ms | 1,069.2 ms | **884.3 ms** |
| Manifest request                 |  90.7 ms |  75.1 ms |   170.7 ms |  **90.7 ms** |
| Manifest end → data settled      | 285.2 ms | 252.0 ms |   361.3 ms | **285.2 ms** |
| Prepared → released              | 348.5 ms | 332.4 ms |   401.8 ms | **348.5 ms** |
| CLS                              | 0.000051 | 0.000051 |   0.000051 | **0.000051** |

The fixed `526 ms` acceptance gate **failed**: the median is `358.3 ms` over target. Against the like-for-like pre-Pass-1 median of `578.3 ms`, this run is `306.0 ms` / `52.9%` slower. Against the older `1,366.8 ms` polling-era historical observation it appears `35.3%` faster, but that comparison is not like-for-like and is not an acceptance result.

The longest actionable phase is now prepared → released (`348.5 ms` median), followed by manifest-end → data-settled (`285.2 ms`). CLS passes comfortably. Per the approved plan, Pass 2 was not implemented after this miss.

### Final verification evidence

| Check                                                                    | Result                                                                       |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Task 6 startup/shell focused suite                                       | 10 files, 122/122 passed                                                     |
| Full dashboard frontend suite                                            | 125 files, 1,289/1,289 passed                                                |
| Full frontend suite (temporary four-worker runner setting, then removed) | 673 files, 6,403/6,403 passed                                                |
| Calendar date-boundary regression found by full suite                    | RED 1/6,403; deterministic November setup GREEN 44/44, then full suite GREEN |
| `npm run check:warnings`                                                 | Clean production build; 0 warnings, 0 errors                                 |
| `npm run lint`                                                           | Angular lint, HttpParams and hard-coded-colour gates clean                   |
| Backend dashboard unit tests                                             | 287/287 passed                                                               |
| Backend dashboard integration tests                                      | 12/12 passed                                                                 |
| Backend API Release build                                                | 0 errors; 6 existing nullable warnings                                       |

NuGet also reported existing high-severity advisories for `SQLitePCLRaw.lib.e_sqlite3` 2.1.11 in unit tests and `SSH.NET` 2025.1.0 in integration tests. They are not introduced by this branch, but remain release hygiene items.

## Recommendation

**Keep and push the trial branch for review evidence; do not merge yet.** Correctness, accessibility, security boundaries and CLS are strongly covered, but the fixed performance gate failed. A separate design decision is required before Pass 2; the first target should be the `348.5 ms` median coordinated-release phase, then the `285.2 ms` data phase.
