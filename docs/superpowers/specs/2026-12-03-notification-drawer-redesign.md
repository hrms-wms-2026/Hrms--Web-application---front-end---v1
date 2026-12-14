# Notification Drawer Redesign

## Intent

Replace the small notification dropdown with a clearer right-side drawer inspired by Dabi's reference image, while preserving Crownus visual tokens and all existing notification behaviour.

## Goals

- Make recent notifications easier to scan by category and date.
- Keep unread state visible until the user reads an item or explicitly marks all as read.
- Preserve related-page navigation and real-time badge refresh.
- Work as a contained drawer on desktop and a full-width panel on small screens.

## Non-goals

- No backend, database, notification-delivery, or SignalR changes.
- No new notification-history page or server-side category filtering.
- No changes to notification templates or delivery preferences.
- No Approve/Reject or Accept/Decline controls inside the drawer; actions happen on the relevant destination page.

## Approved approach

### Considered

1. **Restyle the existing 320 px dropdown.** Lowest effort, but it cannot comfortably support filters and date grouping.
2. **Crownus right-side drawer — selected.** Reuses the existing bell/store/API flow while adding a 420–440 px structured panel and a responsive mobile state.
3. **New full notification centre page.** Best for long history, but adds routing, pagination UX, and likely backend filter/count work beyond this request.

### Interaction design

- Bell opens the drawer and loads the latest 20 notifications. Opening alone does not mark them read.
- Header contains the title, notification-settings link, and close action.
- Filters are `All`, `Work`, `HR`, `Approvals`, and `System`; counts are computed from the loaded items.
- Approval/invitation templates are classified as `Approvals` before other category rules. Remaining items are classified from `templateCode` and `relatedEntityType`; unknown items fall back to `System`.
- Visible items are grouped into `Today`, `Yesterday`, and `Earlier` using the browser's local date.
- Clicking a notification marks that item read, closes the drawer, and uses the existing `NotificationNavigationService`.
- `Mark all as read` remains explicit. The drawer is notification-only: it contains no inline decision buttons.
- Clicking an actionable approval or invitation notification marks it read and opens its existing destination, where the user completes the action.
- `View all notifications` opens the existing Inbox alert surface; this phase does not create a new history page.

## Visual direction

- Reuse Crownus color, typography, spacing, radius, and dark-mode tokens.
- Make the drawer the single high-emphasis surface; category icons and unread dots supply restrained status colour.
- Render each notification as a lightly elevated row. In dark theme, combine a deep outer shadow with a faint light top edge so elevation remains visible without a grey halo; unread rows receive a slightly stronger blue-tinted border/shadow.
- Keep shadows theme-aware and restrained: they separate rows but never compete with notification text or unread indicators.
- Desktop: 420–440 px width, maximum height based on available viewport, anchored below the bell/right edge.
- Mobile: panel occupies the available screen width, with sticky header/filter/footer and scrollable grouped content.

### Live-theme token correction (approved 2026-12-04)

The live drawer rendered without the preview's accent hierarchy because its CSS referenced undefined `--color-primary` variables. The selected filter therefore lost its filled state, and unread borders, dots, shadows, icon accents, focus rings, and footer links lost their intended colour.

- Use the existing Crownus theme contract: `--color-accent-solid` for solid selected-filter fills and `--color-accent` for text, borders, mixed tints, unread indicators, and focus rings.
- Keep inactive filters as clearly bordered surface pills; the selected filter is a solid accent pill with `--color-text-on-solid` text.
- Preserve the approved restrained elevation and all light/dark/accent presets; do not add a hardcoded blue or introduce a new theme token.
- No layout, category, interaction, API, or backend behaviour changes are part of this correction.

Considered approaches: mapping the drawer to existing Crownus accent tokens was selected because it follows every theme preset. Defining a new global `--color-primary` alias would broaden the change to unrelated legacy usages, while hardcoding blue would break tenant theme presets.

### Compact filters and empty categories (approved 2026-12-04)

- All five category filters remain visible: a single evenly spaced desktop row, changing to a 3+2 grid at narrow widths. Do not hide a category behind horizontal scrolling.
- An empty selected category collapses the feed to a compact inset message with its icon and helper copy; it does not preserve the normal feed's large scrolling height.
- Settings, close, Mark all as read, and View all notifications remain available in the compact state.

### Reference-fidelity correction (approved 2026-12-04)

The supplied screenshot is the visual target, not loose inspiration. Use a wider desktop drawer (about 35.5 rem), reference header copy, `Project` as the visible label for the existing Work category, soft date-heading bars, and flat grouped notification rows separated by hairlines. Remove the repeated floating-card treatment. Keep one restrained group-level lift and stronger unread accent cues, including the previously approved subtle dark-theme elevation. Render View all notifications as the outlined pill shown in the reference. Preserve the existing notification data, category keys, navigation, read actions, mobile behavior, and backend contract.

## Backend assessment

The existing endpoints already provide list, unread count, mark-one-read, and mark-all-read operations. The payload also contains `templateCode`, `relatedEntityType`, timestamps, read state, and navigation metadata, so this approved phase needs no backend or migration change. Category counts describe only the 20 loaded notifications. Accurate counts across all history or server-side filters would be a separate backend enhancement.

## Acceptance

- The drawer is keyboard accessible, closes on Escape/outside click, and remains usable at 320 px width.
- Row elevation is visible in both themes, with dark-theme contrast coming from layered shadow plus highlight rather than a bright outline.
- Unread items remain unread merely from opening the drawer.
- Category filtering, date grouping, read actions, settings navigation, and Inbox navigation are covered by component tests.
- Existing polling/realtime and notification navigation tests continue to pass; obsolete inline-decision tests and dependencies are removed.
