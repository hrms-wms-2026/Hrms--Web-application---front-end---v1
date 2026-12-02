import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal/confirm-modal.component';
import { PageToolbarService } from '../../../../shared/state/page-toolbar.service';
import { breakpointForWidth, injectBreakpoint } from '../../grid/breakpoint';
import { DashboardKey } from '../../models/dashboard-layout.model';
import { DASHBOARD_MANIFEST_LOADING, DashboardStore } from '../../state/dashboard.store';
import {
  DashboardGridComponent,
  GridReorderEvent,
  GridResizeEvent,
  PinnedSize,
} from '../../ui/dashboard-grid/dashboard-grid.component';
import { DashboardSkeletonComponent } from '../../ui/dashboard-skeleton/dashboard-skeleton.component';
import { QuickActionsCardComponent } from '../quick-actions-card/quick-actions-card.component';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { NoEmployeeProfilePanelComponent } from '../no-employee-profile-panel/no-employee-profile-panel.component';
import { WidgetStoreDrawerComponent } from '../widget-store-drawer/widget-store-drawer.component';
import {
  DashboardInitialRevealCoordinator,
  PINNED_QUICK_ACTIONS_REVEAL_ID,
} from '../../state/dashboard-initial-reveal-coordinator';
import { WidgetLazySkeletonComponent } from '../../ui/widget-lazy-skeleton/widget-lazy-skeleton.component';
import { DashboardPerformanceMarks, markDashboard } from '../../performance/dashboard-performance';

/** localStorage key prefixes written by the pre-server-side customize implementation; cleared once. */
const LEGACY_STORAGE_PREFIXES = ['onexso.dashboard_layout', 'onexso.my_team_widget_order'];
const QUICK_ACTIONS_GATE_TIMEOUT_MS = 500;

function clearLegacyDashboardStorage(): void {
  try {
    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    if (!storage) return;
    const stale: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && LEGACY_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) stale.push(key);
    }
    stale.forEach((key) => storage.removeItem(key));
  } catch {
    // Storage unavailable (private mode, blocked): nothing to clean.
  }
}

/**
 * Hosts one customizable dashboard: loads it (at the container's real breakpoint), renders the grid and,
 * in edit mode, the widget store drawer. Registers the navbar "Customize" circle, which
 * opens into the Add / Reset / Save capsule while editing (its X cancels). Provides its own DashboardStore.
 *
 * Content slots for the host page:
 *  - [emptyState]: shown below the grid when no gated widget is allowed for the viewer (and capabilities loaded).
 *  - [retryState]: shown when the capabilities query failed (hidden while editing); the host's "Try again" button
 *    calls reload(), which is a no-op while editing.
 */
@Component({
  selector: 'app-dashboard-shell',
  standalone: true,
  providers: [DashboardStore, DashboardInitialRevealCoordinator],
  imports: [
    DashboardGridComponent,
    WidgetStoreDrawerComponent,
    ConfirmModalComponent,
    DashboardSkeletonComponent,
    QuickActionsCardComponent,
    NoEmployeeProfilePanelComponent,
    WidgetLazySkeletonComponent,
  ],
  host: {
    class: 'block',
    '[class.dashboard-shell--team]': "dashboardKey() === 'my-team'",
    '(document:keydown.escape)': 'onEscape($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let boot = store.bootstrap();
    <div class="flex flex-col gap-3" data-testid="dashboard-shell">
      @if (noEmployeeProfile()) {
        <!-- My Work is all about your own work; without an employee profile every widget would fail. -->
        <app-no-employee-profile-panel />
      } @else if (boot) {
        @if (!manifestLoadingEnabled || (quickActionsGateReady() && initialRevealGeneration() !== null)) {
          <app-dashboard-grid
            [widgets]="store.visibleWidgets()"
            [columns]="boot.grid.columns"
            [rowHeight]="boot.grid.rowHeight"
            [gap]="boot.grid.gap"
            [editing]="store.editing()"
            [pinnedSize]="quickActionsSize()"
            [initialRevealGeneration]="initialRevealGeneration()"
            (reordered)="onReordered($event)"
            (resized)="onResized($event)"
            (removed)="store.remove($event)"
            (pinnedChange)="store.setReserved($event)"
            (focusOutside)="focusAddWidget()"
          >
            <!-- Pinned to the grid's top-right corner on both dashboards: never dragged, resized or removed. -->
            <div
              gridPinned
              class="relative h-full min-w-0"
              [attr.inert]="pinnedInitialSkeletonVisible() ? '' : null"
            >
              <app-quick-actions-card
                class="dash-initial-live block h-full"
                data-testid="dashboard-pinned-quick-actions"
                [class.dash-initial-live--hidden]="pinnedInitialSkeletonVisible()"
                [attr.aria-hidden]="pinnedInitialSkeletonVisible() ? 'true' : null"
                [onTeamDashboard]="dashboardKey() === 'my-team'"
                [waitForTodayMeasurement]="false"
                [loadTodayOnInit]="!manifestLoadingEnabled"
                (naturalSize)="onQuickActionsNaturalSize($event)"
                (initialSettled)="onQuickActionsInitialSettled()"
              />
              @if (pinnedInitialSkeletonVisible()) {
                <div
                  class="dash-initial-skeleton absolute inset-0"
                  data-testid="dashboard-pinned-initial-reveal"
                  animate.leave="dash-initial-skeleton--leave"
                >
                  <app-widget-lazy-skeleton kind="summary" />
                </div>
              }
            </div>
          </app-dashboard-grid>
          @if (initialRevealGeneration() !== null) {
            <div class="sr-only" role="status" aria-live="polite" data-testid="dashboard-coordinated-loading">
              {{ coordinatedRevealStatus() }}
            </div>
          }
        } @else if (!quickActionsGateReady() && permissionsReady()) {
          <div role="status" aria-live="polite" data-testid="dashboard-manifest-loading">
            <span class="sr-only">Loading your dashboard</span>
            <span class="mx-auto block h-1 w-24 overflow-hidden rounded-full bg-[var(--color-surface-secondary)]" aria-hidden="true"></span>
          </div>
          <!-- Keep the permission-filtered measurement measurable but never visible, focusable or exposed to AT. -->
          <div
            class="pointer-events-none invisible absolute right-0 top-0 w-fit max-w-full"
            data-testid="quick-actions-measurement"
            inert
            aria-hidden="true"
          >
            <app-quick-actions-card
              [onTeamDashboard]="dashboardKey() === 'my-team'"
              [waitForTodayMeasurement]="true"
              [loadTodayOnInit]="true"
              (naturalSize)="acceptQuickActionsMeasurement($event)"
              (initialSettled)="onQuickActionsInitialSettled()"
            />
          </div>
        } @else {
          <div role="status" aria-live="polite" data-testid="dashboard-manifest-loading">
            <span class="sr-only">Loading your dashboard</span>
            <span class="mx-auto block h-1 w-24 overflow-hidden rounded-full bg-[var(--color-surface-secondary)]" aria-hidden="true"></span>
          </div>
        }
        @if ((!manifestLoadingEnabled || quickActionsGateReady()) && boot.capabilitiesUnavailable) {
          <!-- "Try again" reloads the dashboard, which must not happen under an open draft. -->
          @if (!store.editing()) {
            <ng-content select="[retryState]" />
          }
        } @else if ((!manifestLoadingEnabled || quickActionsGateReady()) && !boot.hasAllowedGatedWidgets) {
          <ng-content select="[emptyState]" />
        }
      } @else if (store.error()) {
        <div
          class="rounded-2xl border border-[var(--color-border)]/80 bg-[var(--color-surface)] px-4 py-8 text-center"
          data-testid="dashboard-error"
          role="alert"
        >
          <p class="text-sm font-semibold text-[var(--color-text-primary)]">
            Couldn't load your dashboard
          </p>
          <p class="mt-1 text-xs text-[var(--color-text-secondary)]">{{ store.error() }}</p>
          <button
            type="button"
            class="mt-2 text-sm font-semibold text-[var(--color-accent)] hover:underline"
            data-testid="dashboard-retry"
            (click)="reload()"
          >
            Try again
          </button>
        </div>
      } @else {
        @if (manifestLoadingEnabled) {
          <!-- Before authorization resolves, announce one bounded load without guessing gated card geometry. -->
          <div role="status" aria-live="polite" data-testid="dashboard-manifest-loading">
            <span class="sr-only">Loading your dashboard</span>
            <span class="mx-auto block h-1 w-24 overflow-hidden rounded-full bg-[var(--color-surface-secondary)]" aria-hidden="true"></span>
          </div>
        } @else {
          <!-- Compatibility path while the manifest switch is off. -->
          <app-dashboard-skeleton />
        }
      }
    </div>

    <app-widget-store-drawer
      [open]="drawerOpen()"
      [items]="store.available()"
      [phase]="store.availablePhase()"
      (added)="store.add($event)"
      (closed)="closeDrawer()"
      (retry)="loadAvailable()"
    />

    <app-confirm-modal
      [open]="confirmingReset()"
      title="Reset dashboard"
      message="Reset your dashboard to the default layout? Your current layout will be replaced."
      confirmLabel="Reset"
      (confirmed)="confirmReset()"
      (cancelled)="confirmingReset.set(false)"
    />
  `,
  styles: `
    /* Dark mode (2026-11-27 mockup): every widget's outer frame - the outermost rounded box in its grid cell - gets
       a faint top highlight and a deep soft shadow, so the cards read as raised glass panels on the page. */
    :host-context(html.dark) ::ng-deep :where([data-instance-id], [data-testid='grid-pinned'])
      :is(.rounded-2xl, app-widget-card > section):not(.rounded-2xl .rounded-2xl),
    :host-context([data-mode='dark']) ::ng-deep :where([data-instance-id], [data-testid='grid-pinned'])
      :is(.rounded-2xl, app-widget-card > section):not(.rounded-2xl .rounded-2xl) {
      box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.05), 0 12px 32px -14px rgb(0 0 0 / 0.6);
    }
    /* My Team widgets sit on a light gray instead of the plain surface; their inner gray (bar tracks, chips,
       skeletons) moves one step darker so it still shows against the card. */
    :host(.dashboard-shell--team) {
      --widget-card-bg: var(--color-dashboard-team-widget-bg);
      /* Flat look: KPI tiles and summary cards inside My Team widgets and their popups lose their outlines too. */
      --kpi-tile-border: transparent;
      --kpi-tile-shadow: none;
      --dashboard-kpi-border: transparent;
    }
    :host(.dashboard-shell--team) ::ng-deep app-widget-card > section {
      --color-surface-secondary: var(--color-dashboard-team-widget-inset);
    }
    /* Widget popups open inside the shell and take the same theme-tinted gray as the widget cards. */
    :host(.dashboard-shell--team) ::ng-deep app-modal [role='dialog'] {
      --color-surface-secondary: var(--color-dashboard-team-widget-inset);
      background: var(--color-dashboard-team-widget-bg);
    }
    /* The popups' sticky headers paint over the body, so they take the same gray. */
    :host(.dashboard-shell--team)
      ::ng-deep
      app-modal
      [role='dialog']
      :is(
        .tp-head,
        .tad-head,
        .tad-sticky,
        .efd-head,
        .efd-sticky,
        .mfd-head,
        .mfd-sticky,
        .tsd-head,
        .tsd-sticky,
        .wbld-head,
        .wtd-head,
        .wtd-sticky,
        .wwp-head
      ) {
      background: var(--color-dashboard-team-widget-bg);
    }
    /* The loading skeleton matches: My Team's gray cards, no outline, darker blocks. */
    :host(.dashboard-shell--team) app-dashboard-skeleton {
      --dsk-card-border: transparent;
      --dsk-block: var(--color-dashboard-team-widget-inset);
    }
    /* Flat gray cards on the page: no outline or shadow (border kept transparent so sizes don't shift). */
    :host(.dashboard-shell--team) ::ng-deep app-widget-card > section,
    :host(.dashboard-shell--team) ::ng-deep .qa-card {
      border-color: transparent;
      box-shadow: none;
    }
    /* ...and the page behind them is white with a touch of the theme colour (only while My Team is on screen). */
    ::ng-deep main.main-content:has(app-dashboard-shell.dashboard-shell--team) {
      background: var(--color-dashboard-team-page-bg);
    }
  `,
})
export class DashboardShellComponent implements OnInit {
  readonly dashboardKey = input.required<DashboardKey>();

  protected readonly store = inject(DashboardStore);
  protected readonly initialReveal = inject(DashboardInitialRevealCoordinator);
  private readonly auth = inject(AuthStore);
  protected readonly manifestLoadingEnabled = inject(DASHBOARD_MANIFEST_LOADING);

  /** Signed in, on My Work, with no employee profile (e.g. a company owner who has not added themselves). */
  protected readonly noEmployeeProfile = computed(
    () =>
      this.dashboardKey() === 'my-work' &&
      this.auth.authenticated() &&
      this.auth.employeeId() === null,
  );
  private readonly pageToolbar = inject(PageToolbarService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly breakpoint = injectBreakpoint(this.host);
  private readonly measured = signal(false);
  private drawerOpener: HTMLElement | null = null;
  private readonly document = inject(DOCUMENT);

  protected readonly drawerOpen = signal(false);
  /** The pinned Quick Actions card's natural size; the grid turns it into the cells of its top-right corner. */
  protected readonly quickActionsSize = signal<PinnedSize | null>(null);
  protected readonly quickActionsGateReady = signal(!this.manifestLoadingEnabled);
  protected readonly initialRevealGeneration = signal<number | null>(null);
  protected readonly coordinatedRevealStatus = computed(() => {
    const phase = this.initialReveal.phase();
    return phase === 'complete' || phase === 'timedOut'
      ? 'Dashboard ready'
      : 'Loading your dashboard';
  });
  protected readonly pinnedInitialSkeletonVisible = computed(() => {
    const generation = this.initialRevealGeneration();
    return generation !== null && this.initialReveal.isSkeletonVisible(PINNED_QUICK_ACTIONS_REVEAL_ID, generation);
  });
  protected readonly permissionsReady = computed(() => !this.auth.loading());
  protected readonly confirmingReset = signal(false);
  private quickActionsGateTimer: ReturnType<typeof setTimeout> | null = null;
  private preparedRevealSignature: string | null = null;
  private initialRevealFinished = false;
  private quickActionsInitiallySettled = false;

  constructor() {
    clearLegacyDashboardStorage();

    // The document viewport gives manifest mode an immediate provisional request. The real container width is
    // authoritative after render and either joins that request or replaces it.
    afterNextRender(() => {
      void this.store.setBreakpoint(breakpointForWidth(this.host.nativeElement.clientWidth));
      if (!this.manifestLoadingEnabled && !this.noEmployeeProfile()) this.requestLoad();
      this.measured.set(true);
    });

    // The profile was created after the first render (the My Work panel or the floating setup guide): the session
    // now has an employee, so load the normal dashboard that was skipped.
    let lackedProfile = false;
    effect(() => {
      if (this.noEmployeeProfile()) {
        lackedProfile = true;
        return;
      }
      if (lackedProfile && this.measured()) {
        lackedProfile = false;
        untracked(() => this.requestLoad());
      }
    });

    effect(() => {
      const bp = this.breakpoint();
      if (untracked(this.measured)) {
        void this.store.setBreakpoint(bp);
      }
    });

    effect(() => {
      const boot = this.store.bootstrap();
      if (
        !this.manifestLoadingEnabled ||
        !boot ||
        this.quickActionsGateReady() ||
        this.quickActionsGateTimer !== null
      ) {
        return;
      }
      this.quickActionsGateTimer = setTimeout(() => {
        this.quickActionsGateTimer = null;
        markDashboard(DashboardPerformanceMarks.footprintReady);
        this.quickActionsGateReady.set(true);
      }, QUICK_ACTIONS_GATE_TIMEOUT_MS);
    });

    effect(() => {
      const boot = this.store.bootstrap();
      const gateReady = this.quickActionsGateReady();
      const widgets = this.store.visibleWidgets();
      const acceptedLoadRevision = this.store.acceptedLoadRevision();
      const phase = this.initialReveal.phase();
      const generation = this.initialRevealGeneration();

      if (
        generation !== null &&
        generation === this.initialReveal.generation() &&
        (phase === 'complete' || phase === 'timedOut')
      ) {
        this.initialRevealFinished = true;
      }
      if (!this.manifestLoadingEnabled || !boot || !gateReady || this.initialRevealFinished) return;

      const requiredIds = [...widgets.map((widget) => widget.instanceId), PINNED_QUICK_ACTIONS_REVEAL_ID];
      const signature = `${acceptedLoadRevision}:${[...requiredIds].sort().join('|')}`;
      if (signature === this.preparedRevealSignature) return;

      const nextGeneration = this.initialReveal.prepare(requiredIds);
      this.preparedRevealSignature = signature;
      this.initialRevealGeneration.set(nextGeneration);
      if (this.quickActionsInitiallySettled) {
        this.initialReveal.settle(PINNED_QUICK_ACTIONS_REVEAL_ID, nextGeneration);
      }
    });

    afterRenderEffect(() => {
      const generation = this.initialRevealGeneration();
      if (generation === null) return;
      untracked(() => this.initialReveal.begin(generation));
    });

    // "Customize" lives in the top navbar as a small circle; while editing it opens into a capsule with
    // Add / Reset / Save, and the circle (now an X) cancels.
    const busy = () => this.store.saving();
    this.pageToolbar.set({
      label: 'Customize dashboard',
      disabled: () =>
        this.store.bootstrap() === null ||
        (this.manifestLoadingEnabled && !this.quickActionsGateReady()),
      onClick: () => this.store.startEditing(),
      expanded: () => this.store.editing(),
      title: 'Customize your dashboard',
      hint: 'Drag a widget by its handle, resize from the corner, or use the arrow keys on a focused widget.',
      collapseLabel: 'Cancel customizing',
      collapseDisabled: busy,
      onCollapse: () => this.cancel(),
      items: [
        {
          id: 'dashboard-add-widget',
          label: () => 'Add',
          icon: 'add',
          disabled: busy,
          onClick: (e) => this.openDrawer(e),
        },
        {
          id: 'dashboard-reset',
          label: () => 'Reset',
          icon: 'reset',
          disabled: busy,
          onClick: () => this.confirmingReset.set(true),
        },
        {
          id: 'dashboard-save',
          label: () => (busy() ? 'Saving…' : 'Save'),
          icon: 'save',
          primary: true,
          disabled: busy,
          onClick: () => void this.store.save(),
        },
      ],
    });

    inject(DestroyRef).onDestroy(() => {
      if (this.quickActionsGateTimer !== null) clearTimeout(this.quickActionsGateTimer);
      this.store.dispose();
      this.pageToolbar.clear();
    });
  }

  ngOnInit(): void {
    if (this.manifestLoadingEnabled && !this.noEmployeeProfile()) {
      this.requestLoad(breakpointForWidth(this.document.documentElement.clientWidth));
    }
  }

  /** Loads the dashboard again (hosts call this from their "Try again" button). */
  reload(): void {
    if (this.store.editing()) return;
    this.requestLoad();
  }

  protected onReordered(e: GridReorderEvent): void {
    this.store.reorder(e.id, e.index);
  }

  protected onResized(e: GridResizeEvent): void {
    this.store.resize(e.id, e.w, e.h);
  }

  protected acceptQuickActionsMeasurement(size: PinnedSize): void {
    if (this.quickActionsGateReady()) return;
    this.quickActionsSize.set(size);
    markDashboard(DashboardPerformanceMarks.footprintReady);
    this.quickActionsGateReady.set(true);
    if (this.quickActionsGateTimer !== null) {
      clearTimeout(this.quickActionsGateTimer);
      this.quickActionsGateTimer = null;
    }
  }

  protected onQuickActionsNaturalSize(size: PinnedSize): void {
    // Manifest mode locks the first accepted footprint so later tile/content changes never repack the live grid.
    if (!this.manifestLoadingEnabled) this.quickActionsSize.set(size);
  }

  protected onQuickActionsInitialSettled(): void {
    this.quickActionsInitiallySettled = true;
    const generation = this.initialRevealGeneration();
    if (generation !== null) {
      this.initialReveal.settle(PINNED_QUICK_ACTIONS_REVEAL_ID, generation);
    }
  }

  private requestLoad(provisionalBreakpoint?: ReturnType<typeof breakpointForWidth>): void {
    markDashboard(DashboardPerformanceMarks.loadRequested);
    void this.store.load(this.dashboardKey(), provisionalBreakpoint);
  }

  /** The grid removed its last focusable widget from the keyboard: keep focus in the edit UI. */
  protected focusAddWidget(): void {
    // The Add button sits in the navbar capsule, outside this component's view.
    this.document.querySelector<HTMLButtonElement>('[data-testid="dashboard-add-widget"]')?.focus();
  }

  protected cancel(): void {
    this.closeDrawer();
    void this.store.cancel();
  }

  protected openDrawer(event?: Event): void {
    this.drawerOpener = (event?.currentTarget as HTMLElement | null) ?? null;
    this.drawerOpen.set(true);
    void this.store.ensureAvailable();
  }

  protected loadAvailable(): void {
    void this.store.ensureAvailable();
  }

  protected closeDrawer(): void {
    if (!this.drawerOpen()) return;
    this.drawerOpen.set(false);
    const opener = this.drawerOpener;
    this.drawerOpener = null;
    if (opener?.isConnected) opener.focus();
  }

  protected confirmReset(): void {
    this.confirmingReset.set(false);
    this.closeDrawer();
    void this.store.resetToDefault();
  }

  /** Escape closes the confirm dialog, then the drawer, then cancels editing. Dialogs handle their own Escape when focused. */
  protected onEscape(event: Event): void {
    const target = event.target;
    if (target instanceof Element && target.closest('[role="dialog"]')) return;
    if (this.store.saving()) return;
    if (this.confirmingReset()) {
      this.confirmingReset.set(false);
    } else if (this.drawerOpen()) {
      this.closeDrawer();
    } else if (this.store.editing()) {
      this.cancel();
    }
  }
}
