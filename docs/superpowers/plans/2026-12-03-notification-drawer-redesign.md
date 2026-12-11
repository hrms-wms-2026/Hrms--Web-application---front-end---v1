# Notification Drawer Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the tenant notification bell's compact dropdown with the approved responsive, filterable, date-grouped Crownus drawer without backend changes.

**Architecture:** Keep `NotificationsStore`, `NotificationApiService`, realtime refresh, navigation, and decision APIs unchanged. Add pure presentation helpers for category/date grouping, then reshape the existing dropdown and bell open behaviour around those helpers.

**Tech Stack:** Angular 21 standalone components, NgRx Signals, Vitest, existing CSS design tokens.

**Spec:** `docs/superpowers/specs/2026-12-03-notification-drawer-redesign.md`

## Global Constraints

- Frontend-only: do not modify backend endpoints, DTOs, database schema, SignalR events, or delivery logic.
- Category counts apply to the latest 20 items returned by the existing API.
- Preserve `NotificationNavigationService` behaviour; remove inline approval/invitation decisions from the drawer.
- Opening the drawer must not mark notifications read.
- Reuse existing Crownus design tokens; add no hardcoded theme palette.
- Use theme-aware row elevation: subtle shadow for every notification and a slightly stronger blue-tinted shadow/border for unread rows.

## Review Focus

- Unknown template/entity values fall back to `System` and remain visible.
- Local midnight boundaries place items in Today, Yesterday, or Earlier correctly.
- A notification classified as an approval is not duplicated under Work or HR.
- Empty filtered categories show a useful empty state without hiding the footer navigation.
- At 320 px width, header, tabs, notification rows, and footer remain reachable without horizontal scrolling.
- Dark-theme shadows remain visible without reducing text contrast, creating bright halos, or making unread state depend on shadow alone.

---

### Task 1: Notification presentation model

**Files:**

- Create: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-presentation.ts`
- Create: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-presentation.spec.ts`

**Interfaces:**

- Consumes: `NotificationItem` from `core/services/notification-api.service`.
- Produces: `NotificationCategory`, `NotificationDateGroup`, `categoryFor(item)`, `countByCategory(items)`, and `groupNotifications(items, category, now)`.

- [ ] **Step 1: Write failing tests** for approval precedence, Work/HR/System classification, loaded-item counts, and Today/Yesterday/Earlier boundaries.
- [ ] **Step 2: Run the focused tests** with `npm test -- --run src/app/layouts/main-layout/top-navbar/notification-bell/notification-presentation.spec.ts`; expect failures because the module does not exist.
- [ ] **Step 3: Implement the pure typed helpers** using `templateCode`/`relatedEntityType` prefix and exact-match sets, with System as the fallback.
- [ ] **Step 4: Rerun the focused tests**; expect all presentation-helper tests to pass.
- [ ] **Step 5: Commit** with `git add src/app/layouts/main-layout/top-navbar/notification-bell/notification-presentation* && git commit -m "feat: add notification drawer presentation model"`.

### Task 2: Drawer structure and responsive styling

**Files:**

- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.ts`
- Create: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.spec.ts`

**Interfaces:**

- Consumes: Task 1 helpers and the existing `items` input.
- Produces: `itemClicked`, `markAllRead`, `closeRequested`, `settingsRequested`, and `viewAllRequested` outputs. It does not expose decision outputs.

- [ ] **Step 1: Write failing component tests** for header actions, category tabs/counts, date sections, unread indicators, filtered empty state, absence of inline decision controls, and 320 px-safe semantic structure.
- [ ] **Step 2: Run the focused component tests**; expect the new drawer expectations to fail against the compact dropdown.
- [ ] **Step 3: Implement the notification-only drawer template** with header, filter tabs, grouped rows, category icons, explicit unread state, scroll region, and sticky footer; remove Approve/Reject and Accept/Decline markup, inputs, outputs, and decision-state helpers.
- [ ] **Step 4: Implement responsive token-based styles** for a 420–440 px desktop drawer and full-width small-screen panel, including layered theme-aware row shadows, a faint dark-theme top highlight, stronger blue-tinted unread elevation, visible focus, and reduced-motion-safe transitions.
- [ ] **Step 5: Rerun focused tests and lint** with `npm test -- --run src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.spec.ts` and `npm run lint`; expect both to pass.
- [ ] **Step 6: Commit** with `git add src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown && git commit -m "feat: redesign notification dropdown as drawer"`.

### Task 3: Bell behaviour and navigation wiring

**Files:**

- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-bell.component.ts`
- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-bell.component.spec.ts`

**Interfaces:**

- Consumes: Task 2 outputs, `Router`, `NotificationsStore`, and `NotificationNavigationService`.
- Produces: bell-open lifecycle that loads without clearing unread state; settings, Inbox, and notification destination navigation.

- [ ] **Step 1: Change the bell tests first** so open asserts `loadMine()` but not `markAllRead()`, add settings (`/settings/notifications`), view-all (`/inbox`), close, and explicit mark-all assertions, and assert the bell no longer injects or calls `WorkApprovalsApiService`.
- [ ] **Step 2: Run the focused bell tests**; expect the open-without-clearing assertion and new routes to fail.
- [ ] **Step 3: Replace `openAndClear()` with load-only open logic**, remove `WorkApprovalsApiService`, pending/decision state, and decision handlers, then wire the drawer outputs to close, settings, Inbox, and explicit mark-all handlers.
- [ ] **Step 4: Rerun the focused bell tests**; expect polling, realtime, notification navigation, and new drawer wiring tests to pass with obsolete inline-decision tests removed.
- [ ] **Step 5: Commit** with `git add src/app/layouts/main-layout/top-navbar/notification-bell && git commit -m "feat: wire notification drawer interactions"`.

### Task 4: Regression and responsive verification

**Files:**

- Modify only if verification exposes a defect in Task 1–3 files.

**Interfaces:**

- Consumes: completed drawer implementation.
- Produces: release evidence for unit, lint, build, keyboard, and responsive behaviour.

- [ ] **Step 1: Run notification regression tests** with `npm test -- --run src/app/core/state/notifications.store.spec.ts src/app/core/services/notification-api.service.spec.ts src/app/core/services/notification-navigation.service.spec.ts src/app/layouts/main-layout/top-navbar/notification-bell`.
- [ ] **Step 2: Run project gates** with `npm run lint` and `npm run build`; expect zero errors.
- [ ] **Step 3: Manually verify desktop and 320 px states**: bell/open/close, Escape/outside click, tabs, scrolling, read state, settings, view all, destination navigation, and confirm no Approve/Reject or Accept/Decline controls appear.
- [ ] **Step 4: Verify light and dark themes** and confirm row elevation remains subtle and legible, unread state is still conveyed by dot/background, and there is no horizontal overflow or clipped controls.
- [ ] **Step 5: Commit any verification-only fixes** with a narrowly scoped message; otherwise record that no additional commit was needed.

### Task 5: Restore the approved accent hierarchy in the live theme

**Files:**

- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.ts`
- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.spec.ts`

**Interfaces:**

- Consumes: Crownus `--color-accent`, `--color-accent-solid`, and `--color-text-on-solid` theme tokens.
- Produces: selected filters, unread indicators/elevation, icon accents, focus rings, and footer actions that remain visible across theme presets.

- [ ] **Step 1: Add a failing style-contract test** named `uses defined Crownus accent tokens for interactive and unread states`; inspect the component styles and assert they contain `--color-accent` / `--color-accent-solid` and contain no `--color-primary` reference.
- [ ] **Step 2: Run** `npm test -- --watch=false --include=src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.spec.ts`; expect the new test to fail because the live CSS still references undefined `--color-primary`.
- [ ] **Step 3: Replace only the drawer's undefined token references**: solid selected-filter background uses `--color-accent-solid`; text, mixed tints, unread border/dot/shadow, hover, icon, footer, and focus use `--color-accent`.
- [ ] **Step 4: Rerun the focused test**, notification/popover regression suite, Angular lint, hardcoded-colour gate, and production build; expect all scoped checks to pass and the known unrelated calendar baseline failure to remain outside this task.
- [ ] **Step 5: Commit and push** with `git commit -m "fix: restore notification drawer accent states"`; update PR #231.

### Task 6: Keep filters visible and compact empty categories

**Files:**

- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.ts`
- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.spec.ts`

**Interfaces:**

- Consumes: the existing five category tabs and computed `groups()` empty state.
- Produces: a no-scroll five-tab desktop grid, 3+2 narrow grid, and compact empty feed without changing outputs or navigation.

- [ ] **Step 1: Add failing tests** that require the empty feed modifier and a style contract with five-column/narrow 3+2 grids, compact empty layout, and no horizontal filter scrolling.
- [ ] **Step 2: Run the focused dropdown spec**; expect failures against the scrolling filter strip and tall empty state.
- [ ] **Step 3: Add the empty feed modifier**, responsive filter grid, and compact inset empty-state styling using existing theme tokens.
- [ ] **Step 4: Run focused and notification regression tests, Angular lint, hardcoded-colour gate, and production build.**
- [ ] **Step 5: Commit and push** with `git commit -m "fix: compact notification drawer empty states"`; update PR #231.

### Task 7: Match the approved drawer reference

**Files:**

- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.ts`
- Modify: `src/app/layouts/main-layout/top-navbar/notification-bell/notification-dropdown/notification-dropdown.component.spec.ts`

**Interfaces:**

- Consumes: existing categories, date groups, items, and outputs.
- Produces: reference-faithful presentation only; no behavior or backend changes.

- [ ] **Step 1: Add failing tests** for the `Project` label, reference subtitle, outlined View all action, 35.5 rem desktop width, and flat grouped-row separator style.
- [ ] **Step 2: Run the focused dropdown spec**; expect the new reference-fidelity assertions to fail.
- [ ] **Step 3: Update template copy/icons/classes and CSS** to the approved reference: wider drawer, soft date bars, flat grouped rows, hairline separators, restrained group shadow, unread accents, and outlined View all action.
- [ ] **Step 4: Run focused and notification regression tests, Angular lint, hardcoded-colour gate, and production build.**
- [ ] **Step 5: Commit and push** with `git commit -m "fix: align notification drawer with reference"`; update PR #231.

## Self-review

- Spec coverage: all approved interactions, frontend-only constraint, responsive layout, preservation requirements, live-theme token correction, compact states, and reference fidelity map to Tasks 1–7.
- Type consistency: Task 1 exports are the only new model consumed by Task 2; Task 2 outputs are wired in Task 3.
- Proportion: four reviewable tasks; no unrelated refactor or backend work.
