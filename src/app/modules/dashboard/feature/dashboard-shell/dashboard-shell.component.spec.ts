import { Component, OnInit, inject, input, output, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NEVER, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideRouter } from '@angular/router';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { TimeTrackingStore } from '../../../attendance/state/time-tracking.store';
import { NotificationService } from '../../../../core/services/notification.service';
import { PageToolbarService } from '../../../../shared/state/page-toolbar.service';
import { PageToolbarComponent } from '../../../../shared/ui/page-toolbar/page-toolbar.component';
import { DashboardLayoutApiService } from '../../data-access/dashboard-layout-api.service';
import {
  AvailableWidget,
  BootstrapWidget,
  DashboardBootstrap,
  DashboardManifest,
} from '../../models/dashboard-layout.model';
import { DASHBOARD_MANIFEST_LOADING, DashboardStore } from '../../state/dashboard.store';
import { DashboardShellComponent } from './dashboard-shell.component';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { DashboardKey } from '../../models/dashboard-layout.model';
import { NoEmployeeProfilePanelComponent } from '../no-employee-profile-panel/no-employee-profile-panel.component';
import { QuickActionsCardComponent } from '../quick-actions-card/quick-actions-card.component';
import {
  DashboardInitialRevealCoordinator,
  DASHBOARD_REVEAL_FRAME_SCHEDULER,
  PINNED_QUICK_ACTIONS_REVEAL_ID,
} from '../../state/dashboard-initial-reveal-coordinator';
import { DashboardPerformanceMarks } from '../../performance/dashboard-performance';
import { WIDGET_REGISTRY } from '../../widgets/widget-registry';
import { InitialRouteReadyService } from '../../../../core/startup/initial-route-ready.service';

@Component({
  selector: 'app-no-employee-profile-panel',
  standalone: true,
  template: '<p data-testid="no-employee-profile-panel">panel</p>',
})
class PanelStubComponent {
  readonly profileCreated = output<void>();
}

@Component({
  selector: 'app-quick-actions-card',
  standalone: true,
  template: `
    <div data-testid="quick-actions-stub">
      @if (onTeamDashboard()) {
        <a data-testid="quick-action-my-work">My Work</a>
      } @else {
        <a data-testid="quick-action-my-team">My Team</a>
      }
    </div>
  `,
})
class QuickActionsStubComponent implements OnInit {
  private readonly store = inject(TimeTrackingStore);
  readonly onTeamDashboard = input(false);
  readonly initialSettled = output<void>();

  ngOnInit(): void {
    void this.store.loadToday();
  }
}

function widget(id: string, key: string, layout = { x: 0, y: 0, w: 4, h: 2 }): BootstrapWidget {
  return {
    instanceId: id,
    widgetKey: key,
    title: 'Title ' + key,
    layout,
    size: { minW: 2, minH: 1, maxW: 12, maxH: 6 },
    dataState: { status: 'success', fetchedAt: null, error: null },
    data: null,
  };
}

function boot(over: Partial<DashboardBootstrap> = {}): DashboardBootstrap {
  return {
    id: 'd1',
    key: 'my-work',
    title: 'My Work',
    layoutVersion: 3,
    grid: { breakpoint: 'desktop', columns: 12, rowHeight: 96, gap: 12 },
    widgets: [widget('w1', 'alpha')],
    hasAllowedGatedWidgets: true,
    capabilitiesUnavailable: false,
    ...over,
  };
}

function manifest(value: DashboardBootstrap): DashboardManifest {
  return {
    ...value,
    manifestVersion: 'manifest-v1',
    widgets: value.widgets.map(({ dataState: _state, data: _data, ...item }) => ({
      ...item,
      dataSource: 'client',
    })),
  };
}

function avail(key: string, over: Partial<AvailableWidget> = {}): AvailableWidget {
  return {
    key,
    title: 'Avail ' + key,
    description: 'Describes ' + key,
    size: { minW: 2, minH: 1, maxW: 12, maxH: 6 },
    defaultW: 4,
    defaultH: 2,
    placed: false,
    ...over,
  };
}

@Component({
  standalone: true,
  imports: [DashboardShellComponent, PageToolbarComponent],
  template: `
    <app-page-toolbar />
    <app-dashboard-shell [dashboardKey]="key()">
      <p emptyState data-testid="slot-empty">empty slot</p>
      <p retryState data-testid="slot-retry">retry slot</p>
    </app-dashboard-shell>
  `,
})
class HostComponent {
  readonly key = signal<DashboardKey>('my-team');
  readonly shell = viewChild.required(DashboardShellComponent);
}

function setup(
  opts: {
    bootstrap?: DashboardBootstrap;
    available?: AvailableWidget[];
    widthSequence?: number[];
    key?: DashboardKey;
    employeeId?: string | null;
    manifestLoading?: boolean;
    permissionsLoading?: boolean;
    pendingList?: boolean;
  } = {},
) {
  const auth = {
    authenticated: signal(true),
    employeeId: signal<string | null>(opts.employeeId === undefined ? 'emp-1' : opts.employeeId),
    loading: signal(opts.permissionsLoading ?? false),
    email: signal('a@example.test'),
    workspaceSlug: signal('acme'),
    managesPeople: signal(false),
    permissions: signal<string[]>([]),
    activeModules: signal<string[]>([]),
  };
  const api = {
    listMine: vi.fn(() =>
      opts.pendingList
        ? NEVER
        : of([{ id: 'd1', key: opts.key ?? 'my-team', title: 'x', layoutVersion: 3 }]),
    ),
    bootstrap: vi.fn(() => of(opts.bootstrap ?? boot())),
    manifestByKey: vi.fn((_key: string, _breakpoint: string) =>
      opts.pendingList ? NEVER : of(manifest(opts.bootstrap ?? boot())),
    ),
    available: vi.fn(() => of(opts.available ?? [avail('beta'), avail('gamma')])),
    widgetData: vi.fn(() => of()),
    addWidget: vi.fn(),
    removeWidget: vi.fn(),
    saveLayout: vi.fn(() => of({ layoutVersion: 4 })),
    reset: vi.fn(() => of({ layoutVersion: 4 })),
  };
  // First clientWidth read (the provisional one in the constructor) is mobile; later reads are the real, desktop width.
  const widths = [...(opts.widthSequence ?? [0])];
  let reads = 0;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => (reads++ < widths.length ? widths[reads - 1] : 1300),
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: DASHBOARD_REVEAL_FRAME_SCHEDULER,
        useValue: (callback: () => void) => {
          callback();
          return () => undefined;
        },
      },
      {
        provide: TimeTrackingStore,
        useValue: {
          today: signal(null),
          actionLoading: signal(false),
          activeAction: signal(null),
          loadToday: vi.fn(),
          startBreak: vi.fn(),
          endBreak: vi.fn(),
        },
      },
      {
        provide: PermissionService,
        useValue: { hasAnyModule: () => true, hasAnyPermission: () => true },
      },
      { provide: DASHBOARD_MANIFEST_LOADING, useValue: opts.manifestLoading ?? false },
      { provide: DashboardLayoutApiService, useValue: api },
      { provide: AuthStore, useValue: auth },
      {
        provide: NotificationService,
        useValue: { warning: vi.fn(), error: vi.fn(), success: vi.fn() },
      },
    ],
  });
  TestBed.overrideComponent(DashboardShellComponent, {
    remove: {
      imports: [NoEmployeeProfilePanelComponent, QuickActionsCardComponent],
    },
    add: {
      imports: [PanelStubComponent, QuickActionsStubComponent],
    },
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.key.set(opts.key ?? 'my-team');
  const toolbar = TestBed.inject(PageToolbarService);
  return { fixture, api, toolbar, auth, el: fixture.nativeElement as HTMLElement };
}

async function ready(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 4; i++) {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

function q(el: HTMLElement, testId: string): HTMLElement | null {
  return el.querySelector(`[data-testid="${testId}"]`);
}

function click(el: HTMLElement, testId: string) {
  (q(el, testId) as HTMLElement).click();
}

async function enterEdit(ctx: ReturnType<typeof setup>) {
  ctx.toolbar.action()!.onClick();
  ctx.fixture.detectChanges();
  await ctx.fixture.whenStable();
  ctx.fixture.detectChanges();
}

describe('DashboardShellComponent', () => {
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)['clientWidth'];
    vi.unstubAllGlobals();
  });

  it('marks the moment the initial dashboard load is requested', async () => {
    const mark = vi.fn();
    vi.stubGlobal('performance', { mark, measure: vi.fn() });
    const ctx = setup();

    await ready(ctx.fixture);

    expect(mark).toHaveBeenCalledWith(DashboardPerformanceMarks.loadRequested);
  });

  it('marks the deterministic pinned footprint as ready', async () => {
    const mark = vi.fn();
    vi.stubGlobal('performance', { mark, measure: vi.fn() });
    const ctx = setup({ manifestLoading: true });
    await ready(ctx.fixture);
    expect(mark).toHaveBeenCalledWith(DashboardPerformanceMarks.footprintReady);
  });

  it('loads_once_after_first_real_measurement_not_the_provisional_one', async () => {
    const ctx = setup();
    expect(ctx.api.listMine).not.toHaveBeenCalled();
    await ready(ctx.fixture);
    expect(ctx.api.listMine).toHaveBeenCalledTimes(1);
    expect(ctx.api.bootstrap).toHaveBeenCalledTimes(1);
    expect(ctx.api.bootstrap).toHaveBeenCalledWith('d1', 'desktop');
  });

  it('starts the key manifest in ngOnInit using the document viewport breakpoint', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 900,
    });
    try {
      const ctx = setup({ manifestLoading: true });
      ctx.fixture.detectChanges();

      expect(ctx.api.manifestByKey).toHaveBeenCalledWith('my-team', 'tablet');
      expect(ctx.api.listMine).not.toHaveBeenCalled();
    } finally {
      if (descriptor) Object.defineProperty(document.documentElement, 'clientWidth', descriptor);
      else delete (document.documentElement as unknown as Record<string, unknown>)['clientWidth'];
    }
  });

  it('clears_legacy_localStorage_customization_keys_once_on_construction', async () => {
    localStorage.setItem('onexso.dashboard_layout', '{}');
    localStorage.setItem('onexso.dashboard_layout:emp-1', '{}');
    localStorage.setItem('onexso.my_team_widget_order:emp-1', '[]');
    localStorage.setItem('unrelated.key', 'keep');
    try {
      const ctx = setup();
      await ready(ctx.fixture);
      expect(localStorage.getItem('onexso.dashboard_layout')).toBeNull();
      expect(localStorage.getItem('onexso.dashboard_layout:emp-1')).toBeNull();
      expect(localStorage.getItem('onexso.my_team_widget_order:emp-1')).toBeNull();
      expect(localStorage.getItem('unrelated.key')).toBe('keep');
    } finally {
      localStorage.removeItem('unrelated.key');
    }
  });

  it('survives_unavailable_localStorage', async () => {
    const spy = vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      localStorage.setItem('onexso.dashboard_layout', '{}');
      const ctx = setup();
      await ready(ctx.fixture);
      expect(ctx.api.listMine).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      localStorage.removeItem('onexso.dashboard_layout');
    }
  });

  it('pins_quick_actions_to_the_grid_corner_and_packs_widgets_around_it', async () => {
    const pinned = widget('qa', 'team-quick-actions', { x: 8, y: 0, w: 4, h: 4 });
    const ctx = setup({
      bootstrap: boot({
        widgets: [
          widget('w1', 'alpha', { x: 0, y: 0, w: 8, h: 2 }),
          pinned,
          widget('w2', 'beta', { x: 0, y: 2, w: 4, h: 2 }),
        ],
      }),
      available: [avail('team-quick-actions'), avail('gamma')],
    });
    await ready(ctx.fixture);
    // The three-action card gets a deterministic top-right footprint.
    const corner = q(ctx.el, 'grid-pinned')!;
    expect(corner.style.gridColumn).toBe('9 / span 4');
    expect(corner.style.gridRow).toBe('1 / span 1');
    const card = corner.querySelector('[data-testid="dashboard-pinned-quick-actions"]')!;
    // On the My Team dashboard the card links back to My Work.
    expect(card.querySelector('[data-testid="quick-action-my-work"]')).not.toBeNull();
    const cells = Array.from(ctx.el.querySelectorAll<HTMLElement>('[data-instance-id]'));
    expect(cells.map((c) => c.dataset['instanceId'])).toEqual(['w1', 'w2']);
    // beta moves up beside alpha, just under the pinned corner: never under it, and no hole where the old cell was.
    expect(cells[1].style.gridColumn).toBe('9 / span 4');
    expect(cells[1].style.gridRow).toBe('2 / span 2');
    const store = ctx.fixture.debugElement
      .query(By.directive(DashboardShellComponent))
      .injector.get(DashboardStore);
    expect(store.available().map((a) => a.key)).toEqual(['gamma']);
  });

  it('customize_button_enters_edit_mode', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    expect(ctx.toolbar.action()?.label).toBe('Customize dashboard');
    expect(ctx.toolbar.action()?.disabled()).toBe(false);
    expect(ctx.toolbar.action()?.expanded?.()).toBe(false);
    expect(q(ctx.el, 'dashboard-edit-toolbar')).toBeNull();
    expect(q(ctx.el, 'page-toolbar-close')).toBeNull();

    click(ctx.el, 'page-toolbar-open');
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();

    expect(q(ctx.el, 'page-toolbar-title')?.textContent).toContain('Customize your dashboard');
    expect(q(ctx.el, 'dashboard-edit-toolbar')).toBeNull();
    expect(ctx.toolbar.action()?.expanded?.()).toBe(true);
    expect(q(ctx.el, 'page-toolbar-open')).toBeNull();
    for (const id of [
      'dashboard-add-widget',
      'dashboard-reset',
      'page-toolbar-close',
      'dashboard-save',
    ]) {
      expect(q(ctx.el, id)).not.toBeNull();
    }
    expect(q(ctx.el, 'dashboard-add-widget')?.textContent).toContain('Add');
  });

  it('capsule_x_cancels_editing', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    click(ctx.el, 'page-toolbar-close');
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'page-toolbar-close')).toBeNull();
    expect(q(ctx.el, 'page-toolbar-open')).not.toBeNull();
  });

  it('clears_the_navbar_button_on_destroy', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    expect(ctx.toolbar.action()).not.toBeNull();
    ctx.fixture.destroy();
    expect(ctx.toolbar.action()).toBeNull();
  });

  it('drawer_lists_only_available', async () => {
    const ctx = setup({
      available: [
        avail('alpha', { placed: true }),
        avail('beta'),
        avail('gamma', { defaultW: 6, defaultH: 3 }),
      ],
    });
    await ready(ctx.fixture);
    await enterEdit(ctx);
    click(ctx.el, 'dashboard-add-widget');
    ctx.fixture.detectChanges();

    const drawer = q(ctx.el, 'widget-store-drawer')!;
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(drawer.getAttribute('aria-label')).toBeTruthy();
    expect(q(ctx.el, 'widget-store-item-alpha')).toBeNull();
    expect(q(ctx.el, 'widget-store-item-beta')?.textContent).toContain('Avail beta');
    expect(q(ctx.el, 'widget-store-item-beta')?.textContent).toContain('Describes beta');
    expect(q(ctx.el, 'widget-store-item-beta')?.textContent).toContain('4 × 2');
    expect(q(ctx.el, 'widget-store-item-gamma')?.textContent).toContain('6 × 3');
  });

  it('add_from_drawer_places_in_draft', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    click(ctx.el, 'dashboard-add-widget');
    ctx.fixture.detectChanges();

    click(ctx.el, 'widget-store-add-beta');
    ctx.fixture.detectChanges();

    expect(ctx.el.querySelector('[data-instance-id="new:beta"]')).not.toBeNull();
    expect(q(ctx.el, 'widget-store-item-beta')).toBeNull();
    expect(q(ctx.el, 'widget-store-item-gamma')).not.toBeNull();
    expect(q(ctx.el, 'widget-store-drawer')).not.toBeNull();
    expect(ctx.api.saveLayout).not.toHaveBeenCalled();
  });

  it('drawer_shows_empty_state_when_nothing_is_available', async () => {
    const ctx = setup({ available: [] });
    await ready(ctx.fixture);
    await enterEdit(ctx);
    click(ctx.el, 'dashboard-add-widget');
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'widget-store-empty')?.textContent).toContain(
      'All widgets are on your dashboard',
    );
  });

  it('reset_requires_confirmation', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);

    click(ctx.el, 'dashboard-reset');
    ctx.fixture.detectChanges();
    expect(ctx.api.reset).not.toHaveBeenCalled();
    expect(ctx.el.querySelector('app-confirm-modal [role="dialog"]')).not.toBeNull();

    // Cancelling the confirm does nothing and keeps editing.
    (ctx.el.querySelector('app-confirm-modal app-button button') as HTMLElement).click();
    ctx.fixture.detectChanges();
    expect(ctx.api.reset).not.toHaveBeenCalled();
    expect(q(ctx.el, 'page-toolbar-close')).not.toBeNull();

    click(ctx.el, 'dashboard-reset');
    ctx.fixture.detectChanges();
    const buttons = ctx.el.querySelectorAll('app-confirm-modal app-button button');
    (buttons[buttons.length - 1] as HTMLElement).click();
    await ctx.fixture.whenStable();
    expect(ctx.api.reset).toHaveBeenCalledWith('d1', 3);
  });

  it('escape_cancels', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'page-toolbar-close')).toBeNull();
    expect(ctx.toolbar.action()?.expanded?.()).toBe(false);
  });

  it('escape_during_a_drag_cancels_only_the_drag_and_keeps_the_draft', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    const store = ctx.fixture.debugElement
      .query(By.directive(DashboardShellComponent))
      .injector.get(DashboardStore);
    const handle = ctx.el.querySelector(
      '[data-instance-id="w1"] [data-drag-handle]',
    ) as HTMLElement;
    handle.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 0, clientY: 0, bubbles: true, cancelable: true }),
    );
    document.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 303, clientY: 0, bubbles: true, cancelable: true }),
    );
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'grid-ghost')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ctx.fixture.detectChanges();

    expect(q(ctx.el, 'grid-ghost')).toBeNull();
    expect(store.editing()).toBe(true);
    expect(q(ctx.el, 'page-toolbar-close')).not.toBeNull();
    expect(store.draft().map((w) => w.instanceId)).toEqual(['w1']);

    // Once the drag is over, Escape cancels editing as before.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ctx.fixture.detectChanges();
    expect(store.editing()).toBe(false);
  });

  it('escape_closes_the_drawer_first_then_cancels', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    click(ctx.el, 'dashboard-add-widget');
    ctx.fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'widget-store-drawer')).toBeNull();
    expect(q(ctx.el, 'page-toolbar-close')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'page-toolbar-close')).toBeNull();
  });

  it('save_is_disabled_while_saving', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    const saveBtn = () => q(ctx.el, 'dashboard-save') as HTMLButtonElement;
    expect(saveBtn().disabled).toBe(false);
    const store = ctx.fixture.debugElement
      .query(By.directive(DashboardShellComponent))
      .injector.get(DashboardStore);
    store.saving.set(true);
    ctx.fixture.detectChanges();
    expect(saveBtn().disabled).toBe(true);
    for (const id of ['dashboard-add-widget', 'dashboard-reset', 'page-toolbar-close']) {
      expect((q(ctx.el, id) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('escape_does_nothing_while_saving', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    const store = ctx.fixture.debugElement
      .query(By.directive(DashboardShellComponent))
      .injector.get(DashboardStore);
    store.saving.set(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ctx.fixture.detectChanges();
    expect(store.editing()).toBe(true);
  });

  it('removing_the_last_widget_from_the_keyboard_focuses_add_widget', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    const cell = ctx.el.querySelector('[data-instance-id="w1"]') as HTMLElement;
    cell.focus();
    cell.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
    );
    ctx.fixture.detectChanges();
    expect(ctx.el.querySelector('[data-instance-id="w1"]')).toBeNull();
    expect(document.activeElement).toBe(q(ctx.el, 'dashboard-add-widget'));
  });

  it('forwards_later_breakpoint_changes_to_the_store', async () => {
    // The shell's breakpoint observer is the first one created (the grid and Quick Actions card add their own).
    let resizeCb: ResizeObserverCallback | null = null;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          resizeCb ??= cb;
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
      },
    );
    try {
      const ctx = setup();
      await ready(ctx.fixture);
      expect(ctx.api.bootstrap).toHaveBeenCalledTimes(1);
      resizeCb!([{ contentRect: { width: 900 } } as ResizeObserverEntry], {} as ResizeObserver);
      await ready(ctx.fixture);
      expect(ctx.api.bootstrap).toHaveBeenLastCalledWith('d1', 'tablet');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('destroy_exits_editing_without_re_bootstrapping', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    await enterEdit(ctx);
    ctx.api.bootstrap.mockClear();
    ctx.fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(ctx.api.bootstrap).not.toHaveBeenCalled();
  });

  it('after_add_focus_moves_to_next_item_then_close_and_announces', async () => {
    const ctx = setup({ available: [avail('beta'), avail('gamma')] });
    await ready(ctx.fixture);
    await enterEdit(ctx);
    click(ctx.el, 'dashboard-add-widget');
    ctx.fixture.detectChanges();
    click(ctx.el, 'widget-store-add-beta');
    await ready(ctx.fixture);
    expect(q(ctx.el, 'widget-store-live')?.textContent).toContain('Added Avail beta');
    expect(document.activeElement).toBe(q(ctx.el, 'widget-store-add-gamma'));
    click(ctx.el, 'widget-store-add-gamma');
    await ready(ctx.fixture);
    expect(q(ctx.el, 'widget-store-live')?.textContent).toContain('Added Avail gamma');
    expect(document.activeElement).toBe(q(ctx.el, 'widget-store-close'));
  });

  it('renders_empty_state_slot_when_no_allowed_gated_widgets', async () => {
    const ctx = setup({ bootstrap: boot({ hasAllowedGatedWidgets: false, widgets: [] }) });
    await ready(ctx.fixture);
    expect(q(ctx.el, 'slot-empty')).not.toBeNull();
    expect(q(ctx.el, 'slot-retry')).toBeNull();
  });

  it('renders_retry_slot_only_when_capabilities_unavailable', async () => {
    const ctx = setup({
      bootstrap: boot({
        hasAllowedGatedWidgets: false,
        capabilitiesUnavailable: true,
        widgets: [],
      }),
    });
    await ready(ctx.fixture);
    expect(q(ctx.el, 'slot-retry')).not.toBeNull();
    expect(q(ctx.el, 'slot-empty')).toBeNull();
  });

  it('hides_the_retry_slot_and_ignores_reload_while_editing', async () => {
    const ctx = setup({
      bootstrap: boot({ hasAllowedGatedWidgets: false, capabilitiesUnavailable: true }),
    });
    await ready(ctx.fixture);
    expect(q(ctx.el, 'slot-retry')).not.toBeNull();
    await enterEdit(ctx);
    expect(q(ctx.el, 'slot-retry')).toBeNull();
    ctx.api.listMine.mockClear();
    ctx.fixture.componentInstance.shell().reload();
    expect(ctx.api.listMine).not.toHaveBeenCalled();
  });

  it('renders_neither_slot_when_gated_widgets_are_allowed', async () => {
    const ctx = setup();
    await ready(ctx.fixture);
    expect(q(ctx.el, 'slot-empty')).toBeNull();
    expect(q(ctx.el, 'slot-retry')).toBeNull();
  });

  it('flag_off_still_shows_only_the_neutral_loader_and_never_guesses_card_geometry', async () => {
    const ctx = setup({ manifestLoading: false });
    ctx.api.listMine.mockReturnValue(
      new (await import('rxjs')).Observable(() => undefined) as never,
    );
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'dashboard-manifest-loading')?.textContent?.trim()).toBe(
      'Loading your dashboard',
    );
    expect(ctx.el.querySelector('[data-testid="widget-lazy-skeleton"]')).toBeNull();
    expect(ctx.el.querySelector('[data-instance-id]')).toBeNull();
    expect(ctx.el.querySelector('app-loader')).toBeNull();
    expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();
  });

  it('manifest_mode_announces_loading_without_guessing_card_geometry', async () => {
    const ctx = setup({ manifestLoading: true, pendingList: true });
    await ready(ctx.fixture);
    const status = q(ctx.el, 'dashboard-manifest-loading');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.textContent?.trim()).toBe('Loading your dashboard');
    expect(ctx.el.querySelector('[data-testid="widget-lazy-skeleton"]')).toBeNull();
    expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();
    expect(ctx.el.querySelector('[data-instance-id]')).toBeNull();
  });

  it('manifest_mode_mounts_the_grid_once permissions determine the Quick Actions footprint', async () => {
    const ctx = setup({
      manifestLoading: true,
      permissionsLoading: true,
      bootstrap: boot({
        widgets: [
          widget('w1', 'alpha'),
          widget('qa', 'quick-actions', { x: 8, y: 0, w: 4, h: 2 }),
          widget('hidden', 'work-pattern', { x: 0, y: 2, w: 4, h: 2 }),
        ],
      }),
    });
    await ready(ctx.fixture);
    expect(ctx.api.manifestByKey).toHaveBeenCalledWith('my-team', 'desktop');
    expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();
    expect(q(ctx.el, 'quick-actions-measurement')).toBeNull();

    ctx.auth.loading.set(false);
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();
    expect(q(ctx.el, 'quick-actions-measurement')).toBeNull();
    expect(ctx.el.querySelector('app-dashboard-grid')).not.toBeNull();
    const cells = Array.from(ctx.el.querySelectorAll<HTMLElement>('[data-instance-id]'));
    expect(cells.map((cell) => cell.dataset['instanceId'])).toEqual(['w1']);
    expect(cells[0].style.gridColumn).toBe('1 / span 4');
    expect(cells[0].style.gridRow).toBe('1 / span 2');
    expect(cells[0].querySelector('[data-testid="unsupported-widget"]')).not.toBeNull();
  });

  it('uses permissions to mount one visible Quick Actions card without a hidden attendance measurement', async () => {
    const ctx = setup({ manifestLoading: true, permissionsLoading: true });
    await ready(ctx.fixture);
    expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();

    ctx.auth.loading.set(false);
    await ready(ctx.fixture);

    expect(q(ctx.el, 'quick-actions-measurement')).toBeNull();
    expect(ctx.el.querySelector('app-dashboard-grid')).not.toBeNull();
    expect(ctx.el.querySelectorAll('app-quick-actions-card')).toHaveLength(1);
    const tracking = TestBed.inject(TimeTrackingStore) as unknown as {
      loadToday: ReturnType<typeof vi.fn>;
    };
    expect(tracking.loadToday).toHaveBeenCalledTimes(1);
  });

  it('preloads accepted visible widget keys once and never loads off-grid keys', async () => {
    const registry = WIDGET_REGISTRY as Record<string, (typeof WIDGET_REGISTRY)[string]>;
    const previousAlpha = registry['alpha'];
    const previousHidden = registry['work-pattern'];
    const visibleLoad = vi.fn(() => Promise.resolve(QuickActionsStubComponent));
    const hiddenLoad = vi.fn(() => Promise.resolve(QuickActionsStubComponent));
    registry['alpha'] = { load: visibleLoad, skeleton: 'summary', initialReadiness: 'frame' };
    registry['work-pattern'] = {
      load: hiddenLoad,
      skeleton: 'summary',
      initialReadiness: 'excluded',
    };
    try {
      const ctx = setup({
        manifestLoading: true,
        bootstrap: boot({
          widgets: [
            widget('visible-1', 'alpha'),
            widget('visible-2', 'alpha', { x: 4, y: 0, w: 4, h: 2 }),
            widget('hidden', 'work-pattern', { x: 0, y: 2, w: 4, h: 2 }),
          ],
        }),
      });
      await ready(ctx.fixture);

      expect(visibleLoad).toHaveBeenCalledTimes(1);
      expect(hiddenLoad).not.toHaveBeenCalled();
    } finally {
      if (previousAlpha) registry['alpha'] = previousAlpha;
      else delete registry['alpha'];
      registry['work-pattern'] = previousHidden;
    }
  });

  it('manifest_mode_prepares_one_shared_reveal_and_keeps_mounted_content_behind_exact_skeletons', async () => {
    const ctx = setup({
      manifestLoading: true,
      bootstrap: boot({
        widgets: [widget('w1', 'alpha'), widget('w2', 'beta', { x: 4, y: 0, w: 4, h: 2 })],
      }),
    });
    ctx.fixture.detectChanges();
    const shellDebug = ctx.fixture.debugElement.query(By.directive(DashboardShellComponent));
    const coordinator = shellDebug.injector.get(DashboardInitialRevealCoordinator);
    const begin = vi.spyOn(coordinator, 'begin');
    await ready(ctx.fixture);

    const generation = coordinator.generation();
    expect(generation).toBeGreaterThan(0);
    expect(begin).toHaveBeenCalledTimes(1);
    expect({ phase: coordinator.phase(), unresolved: [...coordinator.unresolvedIds()] }).toEqual({
      phase: 'waiting',
      unresolved: [PINNED_QUICK_ACTIONS_REVEAL_ID],
    });
    expect(coordinator.isSkeletonVisible(PINNED_QUICK_ACTIONS_REVEAL_ID, generation)).toBe(true);
    expect(q(ctx.el, 'dashboard-coordinated-loading')?.getAttribute('aria-live')).toBe('polite');
    expect(q(ctx.el, 'dashboard-coordinated-loading')?.textContent?.trim()).toBe(
      'Loading your dashboard',
    );
    expect(q(ctx.el, 'dashboard-pinned-initial-reveal')).not.toBeNull();
    expect(q(ctx.el, 'dashboard-pinned-quick-actions')?.getAttribute('aria-hidden')).toBe('true');
    expect(
      ctx.el.querySelector(
        '[data-testid="dashboard-pinned-initial-reveal"] [data-skeleton="quick-actions"]',
      ),
    ).not.toBeNull();

    const mounted = ctx.fixture.debugElement.query(
      By.css('[data-testid="dashboard-pinned-quick-actions"]'),
    );
    mounted.componentInstance.initialSettled.emit();
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();

    expect(coordinator.phase()).toBe('complete');
    expect(q(ctx.el, 'dashboard-pinned-initial-reveal')).toBeNull();
    expect(q(ctx.el, 'dashboard-pinned-quick-actions')?.getAttribute('aria-hidden')).toBeNull();
    expect(q(ctx.el, 'dashboard-coordinated-loading')?.textContent?.trim()).toBe('Dashboard ready');
    expect(begin).toHaveBeenCalledTimes(1);
  });

  it('draws_initial_skeletons_only_for_manifest_widgets_in_their_exact_rectangles_and_order', async () => {
    // The manifest is already filtered by role, permission and the user's saved layout: whatever it leaves out
    // (a manager-only card for an employee, a removed card) must never get a skeleton either.
    const registry = WIDGET_REGISTRY as Record<string, (typeof WIDGET_REGISTRY)[string]>;
    const load = () => Promise.resolve(QuickActionsStubComponent);
    registry['skel-projects'] = {
      load,
      skeleton: 'active-projects',
      initialReadiness: 'component',
    };
    registry['skel-actions'] = { load, skeleton: 'action-center', initialReadiness: 'component' };
    try {
      const rects = {
        actions: { x: 0, y: 0, w: 7, h: 3 },
        projects: { x: 0, y: 3, w: 6, h: 3 },
      };
      const ctx = setup({
        manifestLoading: true,
        bootstrap: boot({
          widgets: [
            widget('actions', 'skel-actions', rects.actions),
            widget('projects', 'skel-projects', rects.projects),
          ],
        }),
      });
      await ready(ctx.fixture);

      const cells = Array.from(ctx.el.querySelectorAll<HTMLElement>('[data-instance-id]'));
      expect(cells.map((cell) => cell.dataset['instanceId'])).toEqual(['actions', 'projects']);
      const placed = cells.map((cell) => ({
        id: cell.dataset['instanceId'],
        column: cell.style.gridColumn,
        row: cell.style.gridRow,
        skeleton: cell
          .querySelector('[data-testid="widget-initial-skeleton"] [data-skeleton]')
          ?.getAttribute('data-skeleton'),
        // The live card is mounted in the same cell behind the skeleton, so the reveal swaps content, not layout.
        liveInSameCell: cell.querySelector('[data-testid="widget-live-content"]') !== null,
      }));
      expect(placed).toEqual([
        {
          id: 'actions',
          column: '1 / span 7',
          row: '1 / span 3',
          skeleton: 'action-center',
          liveInSameCell: true,
        },
        {
          id: 'projects',
          column: '1 / span 6',
          row: '4 / span 3',
          skeleton: 'active-projects',
          liveInSameCell: true,
        },
      ]);
      const skeletonKinds = Array.from(
        ctx.el.querySelectorAll('[data-testid="widget-lazy-skeleton"]'),
      ).map((el) => el.getAttribute('data-skeleton'));
      expect(skeletonKinds.sort()).toEqual(['action-center', 'active-projects', 'quick-actions']);
    } finally {
      delete registry['skel-projects'];
      delete registry['skel-actions'];
    }
  });

  it('replaces_the_required_set_before_release_but_never_rearms_after_the_first_release', async () => {
    const ctx = setup({
      manifestLoading: true,
      bootstrap: boot({ widgets: [widget('w1', 'alpha')] }),
    });
    ctx.fixture.detectChanges();
    const shell = ctx.fixture.componentInstance.shell() as unknown as {
      store: DashboardStore;
    };
    const coordinator = ctx.fixture.debugElement
      .query(By.directive(DashboardShellComponent))
      .injector.get(DashboardInitialRevealCoordinator);
    await ready(ctx.fixture);
    const firstGeneration = coordinator.generation();

    shell.store.bootstrap.set(boot({ widgets: [widget('replacement', 'beta')] }));
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();
    const replacementGeneration = coordinator.generation();
    expect(replacementGeneration).toBe(firstGeneration + 1);

    coordinator.settle(PINNED_QUICK_ACTIONS_REVEAL_ID, firstGeneration);
    expect(coordinator.phase()).toBe('waiting');
    coordinator.settle(PINNED_QUICK_ACTIONS_REVEAL_ID, replacementGeneration);
    ctx.fixture.detectChanges();
    expect(coordinator.phase()).toBe('complete');

    shell.store.bootstrap.set(boot({ widgets: [widget('after-release', 'gamma')] }));
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();
    expect(coordinator.generation()).toBe(replacementGeneration);
  });

  it('starts_a_fresh_generation_when_an_accepted_replacement_keeps_the_same_widget_ids', async () => {
    const ctx = setup({
      manifestLoading: true,
      bootstrap: boot({ widgets: [widget('w1', 'alpha')] }),
    });
    ctx.fixture.detectChanges();
    const shell = ctx.fixture.componentInstance.shell() as unknown as {
      store: DashboardStore;
    };
    const coordinator = ctx.fixture.debugElement
      .query(By.directive(DashboardShellComponent))
      .injector.get(DashboardInitialRevealCoordinator);
    await ready(ctx.fixture);
    const firstGeneration = coordinator.generation();

    shell.store.bootstrap.set(boot({ layoutVersion: 4, widgets: [widget('w1', 'alpha')] }));
    shell.store.acceptedLoadRevision.set(shell.store.acceptedLoadRevision() + 1);
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    ctx.fixture.detectChanges();

    const replacementGeneration = coordinator.generation();
    expect(replacementGeneration).toBe(firstGeneration + 1);
    coordinator.settle(PINNED_QUICK_ACTIONS_REVEAL_ID, firstGeneration);
    expect(coordinator.phase()).toBe('waiting');
  });

  it('manifest_mode_does_not_use_a_time_based_footprint_fallback', async () => {
    const ctx = setup({ manifestLoading: true, permissionsLoading: true });
    await ready(ctx.fixture);
    expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();

    await new Promise((resolve) => setTimeout(resolve, 550));
    ctx.fixture.detectChanges();
    expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();
  });

  it('releases startup work once the dashboard loads when manifest loading is off', async () => {
    // Production builds ship with the manifest switch off; the coordinated reveal never runs there.
    const ctx = setup({ manifestLoading: false });
    const routeReady = TestBed.inject(InitialRouteReadyService);

    await ready(ctx.fixture);

    expect(ctx.el.querySelector('app-dashboard-grid')).not.toBeNull();
    expect(routeReady.ready()).toBe(true);
  });

  it('releases startup work when the user leaves the dashboard before it is ready', async () => {
    const ctx = setup({ manifestLoading: true, pendingList: true });
    const routeReady = TestBed.inject(InitialRouteReadyService);
    await ready(ctx.fixture);
    expect(routeReady.ready()).toBe(false);

    ctx.fixture.destroy();

    expect(routeReady.ready()).toBe(true);
  });

  it('shows_error_state_and_reload_calls_load_again', async () => {
    const { throwError } = await import('rxjs');
    const ctx = setup();
    ctx.api.listMine.mockReturnValueOnce(throwError(() => new Error('boom')));
    await ready(ctx.fixture);
    expect(q(ctx.el, 'dashboard-error')).not.toBeNull();
    click(ctx.el, 'dashboard-retry');
    await ready(ctx.fixture);
    expect(ctx.api.listMine).toHaveBeenCalledTimes(2);
    expect(q(ctx.el, 'dashboard-error')).toBeNull();
    // the public method is what hosts call
    ctx.fixture.componentInstance.shell().reload();
    expect(ctx.api.listMine).toHaveBeenCalledTimes(3);
  });

  describe('account without an employee profile', () => {
    it('shows the no-profile panel on My Work instead of the grid and loads nothing', async () => {
      const ctx = setup({ key: 'my-work', employeeId: null, bootstrap: boot() });
      await ready(ctx.fixture);

      expect(q(ctx.el, 'no-employee-profile-panel')).not.toBeNull();
      expect(ctx.el.querySelector('app-dashboard-grid')).toBeNull();
      expect(ctx.api.listMine).not.toHaveBeenCalled();
    });

    it('keeps the normal grid on My Team even without a profile', async () => {
      const ctx = setup({ key: 'my-team', employeeId: null });
      await ready(ctx.fixture);

      expect(q(ctx.el, 'no-employee-profile-panel')).toBeNull();
      expect(ctx.api.listMine).toHaveBeenCalled();
    });

    it('keeps the normal grid on My Work for an employee', async () => {
      const ctx = setup({ key: 'my-work', employeeId: 'emp-1', bootstrap: boot() });
      await ready(ctx.fixture);

      expect(q(ctx.el, 'no-employee-profile-panel')).toBeNull();
      expect(ctx.el.querySelector('app-dashboard-grid')).not.toBeNull();
    });

    it('loads My Work once the session has a profile, wherever it was created', async () => {
      const ctx = setup({ key: 'my-work', employeeId: null, bootstrap: boot() });
      await ready(ctx.fixture);

      ctx.auth.employeeId.set('emp-1');
      await ready(ctx.fixture);

      expect(ctx.api.listMine).toHaveBeenCalledTimes(1);
    });
  });
});
