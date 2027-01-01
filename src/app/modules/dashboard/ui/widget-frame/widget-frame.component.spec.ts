import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardLayoutApiService } from '../../data-access/dashboard-layout-api.service';
import { Subject } from 'rxjs';
import { BootstrapWidget, WidgetDataResponse } from '../../models/dashboard-layout.model';
import {
  DashboardInitialRevealCoordinator,
  DASHBOARD_REVEAL_FRAME_SCHEDULER,
  INITIAL_REVEAL_TIMEOUT_MS,
} from '../../state/dashboard-initial-reveal-coordinator';
import { DASHBOARD_MANIFEST_LOADING } from '../../state/dashboard.store';
import { injectWidgetData, WIDGET_DATA } from '../../widgets/widget-data';
import { DASHBOARD_WIDGET_INITIAL_READY } from '../../widgets/widget-initial-ready';
import { WIDGET_REGISTRY } from '../../widgets/widget-registry';
import { WidgetFrameComponent } from './widget-frame.component';

@Component({
  selector: 'app-fake-card',
  template: '<button data-testid="fake-btn">{{ flag() }}-{{ ctx?.data() }}</button>',
})
class FakeCardComponent {
  readonly flag = input(false);
  readonly ctx = injectWidgetData<string>();
}

const registry = WIDGET_REGISTRY as Record<string, unknown>;
const fake = () => Promise.resolve(FakeCardComponent);

function widget(over: Partial<BootstrapWidget> = {}): BootstrapWidget {
  return {
    instanceId: 'w1',
    widgetKey: 'fake',
    title: 'Fake Card',
    layout: { x: 0, y: 0, w: 3, h: 2 },
    size: { minW: 2, minH: 2, maxW: 12, maxH: 6 },
    dataState: { status: 'success', fetchedAt: null, error: null },
    data: 'seed',
    ...over,
  };
}

async function setup(w: BootstrapWidget, editing = false) {
  TestBed.configureTestingModule({
    providers: [{ provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } }],
  });
  const fixture = TestBed.createComponent(WidgetFrameComponent);
  fixture.componentRef.setInput('widget', w);
  fixture.componentRef.setInput('editing', editing);
  fixture.detectChanges();
  // The card component arrives through a dynamic import; let it resolve, then render it.
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('WidgetFrameComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DASHBOARD_REVEAL_FRAME_SCHEDULER,
          useValue: (callback: () => void) => {
            callback();
            return () => undefined;
          },
        },
      ],
    });
  });

  afterEach(() => {
    delete registry['fake'];
    delete registry['fake-two'];
    vi.useRealTimers();
  });

  describe('with a remembered copy', () => {
    const notice = (el: HTMLElement) => el.querySelector('[data-testid="widget-cached-notice"]');
    const cached = (status: 'loading' | 'error') =>
      widget({ dataState: { status, fetchedAt: null, error: null, cached: true } });

    it('says the card is updating while the server is asked again', async () => {
      registry['fake'] = { load: fake };
      const fixture = await setup(cached('loading'));
      expect(notice(fixture.nativeElement)?.textContent).toContain('Updating');
    });

    it('says the update failed and Retry fetches the card again', async () => {
      registry['fake'] = { load: fake };
      const fixture = await setup(cached('error'));
      const el = fixture.nativeElement as HTMLElement;
      const answer = new Subject<WidgetDataResponse>();
      const api = TestBed.inject(DashboardLayoutApiService);
      vi.mocked(api.widgetData).mockReturnValue(answer);
      expect(notice(el)?.textContent).toContain("Couldn't update");

      el.querySelector<HTMLButtonElement>('[data-testid="widget-cached-retry"]')!.click();
      fixture.detectChanges();
      expect(notice(el)?.textContent).toContain('Updating');

      answer.next({ instanceId: 'w1', status: 'success', fetchedAt: 'now', payload: 'new' });
      fixture.detectChanges();
      expect(notice(el)).toBeNull();
    });

    it('still says so when Retry is answered with an error status', async () => {
      registry['fake'] = { load: fake };
      const fixture = await setup(cached('error'));
      const el = fixture.nativeElement as HTMLElement;
      const answer = new Subject<WidgetDataResponse>();
      vi.mocked(TestBed.inject(DashboardLayoutApiService).widgetData).mockReturnValue(answer);

      el.querySelector<HTMLButtonElement>('[data-testid="widget-cached-retry"]')!.click();
      answer.next({ instanceId: 'w1', status: 'error', fetchedAt: null, payload: null });
      fixture.detectChanges();
      expect(notice(el)?.textContent).toContain("Couldn't update");
    });

    it('says nothing about data that came from the server', async () => {
      registry['fake'] = { load: fake };
      const fixture = await setup(widget());
      expect(notice(fixture.nativeElement)).toBeNull();
    });
  });

  it('renders_registered_component_with_inputs', async () => {
    registry['fake'] = { load: fake, inputs: { flag: true } };
    const fixture = await setup(widget());
    const btn = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="fake-btn"]');
    expect(btn?.textContent).toBe('true-seed');
    expect(fixture.nativeElement.querySelector('[data-testid="unsupported-widget"]')).toBeNull();
  });

  it('does_not_load_the_card_chunk_until_the_widget_is_rendered', async () => {
    const load = vi.fn(fake);
    registry['fake'] = { load, skeleton: 'summary' };
    expect(load).not.toHaveBeenCalled();
    await setup(widget());
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('shows_the_registry_placeholder_only_while_the_lazy_chunk_is_pending', async () => {
    let resolve!: (component: typeof FakeCardComponent) => void;
    registry['fake'] = {
      load: () => new Promise<typeof FakeCardComponent>((done) => (resolve = done)),
      skeleton: 'list',
    };
    TestBed.configureTestingModule({
      providers: [{ provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } }],
    });
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput('widget', widget());
    fixture.detectChanges();

    const placeholder = fixture.nativeElement.querySelector('[data-testid="widget-lazy-skeleton"]');
    expect(placeholder).not.toBeNull();
    expect(placeholder.getAttribute('aria-hidden')).toBe('true');
    expect(placeholder.getAttribute('data-skeleton')).toBe('list');
    expect(fixture.nativeElement.querySelector('[data-testid="fake-btn"]')).toBeNull();

    resolve(FakeCardComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="widget-lazy-skeleton"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="fake-btn"]')).not.toBeNull();
  });

  it('resolved_chunk_keeps_registry_skeleton_while_initial_data_is_loading', async () => {
    registry['fake'] = { load: fake, skeleton: 'summary' };
    const fixture = await setup(
      widget({ dataState: { status: 'loading', fetchedAt: null, error: null }, data: null }),
    );

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="widget-lazy-skeleton"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="fake-btn"]')).toBeNull();
  });

  it('initial_loading_to_success_reveals_the_card_with_payload', async () => {
    registry['fake'] = { load: fake, skeleton: 'summary' };
    TestBed.configureTestingModule({
      providers: [{ provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } }],
    });
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput(
      'widget',
      widget({ dataState: { status: 'loading', fetchedAt: null, error: null }, data: null }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="widget-lazy-skeleton"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="fake-btn"]')).toBeNull();

    fixture.componentRef.setInput(
      'widget',
      widget({ dataState: { status: 'success', fetchedAt: 'now', error: null }, data: 'fresh' }),
    );
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="widget-lazy-skeleton"]')).toBeNull();
    expect(el.querySelector('[data-testid="fake-btn"]')?.textContent).toBe('false-fresh');
  });

  it('ordinary_initial_error_renders_the_card_for_local_retry', async () => {
    registry['fake'] = { load: fake, skeleton: 'summary' };
    const fixture = await setup(
      widget({
        dataState: { status: 'error', fetchedAt: null, error: 'REFRESH_FAILED' },
        data: null,
      }),
    );

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="fake-btn"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="widget-lazy-skeleton"]')).toBeNull();
    expect(el.querySelector('[data-testid="unsupported-widget"]')).toBeNull();
  });

  it('private_refresh_does_not_restore_the_full_frame_skeleton', async () => {
    registry['fake'] = { load: fake, skeleton: 'summary' };
    const pending = new Subject<WidgetDataResponse>();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DashboardLayoutApiService,
          useValue: { widgetData: vi.fn().mockReturnValue(pending) },
        },
      ],
    });
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput('widget', widget());
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    fixture.debugElement.injector.get(WIDGET_DATA).refresh();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="fake-btn"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="widget-lazy-skeleton"]')).toBeNull();
  });

  it('coordinated_wait_keeps_the_loaded_client_card_mounted_inert_behind_its_skeleton', async () => {
    registry['fake'] = { load: fake, skeleton: 'summary', initialReadiness: 'component' };
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
      ],
    });
    const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
    const generation = coordinator.prepare(['w1']);
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput(
      'widget',
      widget({ dataState: { status: 'client', fetchedAt: null, error: null } }),
    );
    fixture.componentRef.setInput('initialRevealGeneration', generation);
    fixture.detectChanges();
    await fixture.whenStable();
    coordinator.begin(generation);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const live = el.querySelector('[data-testid="widget-live-content"]') as HTMLElement;
    expect(el.querySelector('[data-testid="fake-btn"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="widget-initial-skeleton"]')).not.toBeNull();
    expect(live.hasAttribute('inert')).toBe(true);
    expect(live.getAttribute('aria-hidden')).toBe('true');
  });

  it.each(['success', 'error'] as const)(
    'frame_policy_settles_only_after_the_chunk_and_server_%s_are_presentable',
    async (status) => {
      let resolve!: (component: typeof FakeCardComponent) => void;
      registry['fake'] = {
        load: () => new Promise<typeof FakeCardComponent>((done) => (resolve = done)),
        skeleton: 'summary',
        initialReadiness: 'frame',
      };
      TestBed.configureTestingModule({
        providers: [
          DashboardInitialRevealCoordinator,
          { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
        ],
      });
      const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
      const generation = coordinator.prepare(['w1']);
      const fixture = TestBed.createComponent(WidgetFrameComponent);
      fixture.componentRef.setInput(
        'widget',
        widget({ dataState: { status: 'loading', fetchedAt: null, error: null }, data: null }),
      );
      fixture.componentRef.setInput('initialRevealGeneration', generation);
      fixture.detectChanges();
      coordinator.begin(generation);

      fixture.componentRef.setInput(
        'widget',
        widget({
          dataState:
            status === 'success'
              ? { status: 'success', fetchedAt: 'now', error: null }
              : { status: 'error', fetchedAt: null, error: 'REFRESH_FAILED' },
          data: status === 'success' ? 'fresh' : null,
        }),
      );
      fixture.detectChanges();
      expect(coordinator.phase()).toBe('waiting');

      resolve(FakeCardComponent);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(coordinator.phase()).toBe('complete');
      expect(
        fixture.nativeElement.querySelector('[data-testid="widget-initial-skeleton"]'),
      ).toBeNull();
    },
  );

  it('component_policy_requires_the_card_readiness_ref_even_after_its_chunk_loads', async () => {
    registry['fake'] = { load: fake, skeleton: 'list', initialReadiness: 'component' };
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
      ],
    });
    const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
    const generation = coordinator.prepare(['w1']);
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput(
      'widget',
      widget({ dataState: { status: 'client', fetchedAt: null, error: null } }),
    );
    fixture.componentRef.setInput('initialRevealGeneration', generation);
    fixture.detectChanges();
    await fixture.whenStable();
    coordinator.begin(generation);
    fixture.detectChanges();

    expect(coordinator.phase()).toBe('waiting');
    fixture.debugElement.injector.get(DASHBOARD_WIDGET_INITIAL_READY).settle();
    fixture.detectChanges();
    expect(coordinator.phase()).toBe('complete');
  });

  it('retained_ready_component_settles_a_replacement_generation_without_emitting_twice', async () => {
    registry['fake'] = { load: fake, skeleton: 'list', initialReadiness: 'component' };
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
      ],
    });
    const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
    const firstGeneration = coordinator.prepare(['w1']);
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput(
      'widget',
      widget({ dataState: { status: 'client', fetchedAt: null, error: null } }),
    );
    fixture.componentRef.setInput('initialRevealGeneration', firstGeneration);
    fixture.detectChanges();
    await fixture.whenStable();
    coordinator.begin(firstGeneration);
    fixture.debugElement.injector.get(DASHBOARD_WIDGET_INITIAL_READY).settle();
    expect(coordinator.phase()).toBe('complete');

    const replacementGeneration = coordinator.prepare(['w1', 'another-card']);
    fixture.componentRef.setInput('initialRevealGeneration', replacementGeneration);
    fixture.detectChanges();
    coordinator.begin(replacementGeneration);

    expect([...coordinator.unresolvedIds()]).toEqual(['another-card']);
  });

  it.each(['unsupported', 'chunk-failed'] as const)(
    '%s_card_is_terminal_and_does_not_hold_the_coordinated_reveal',
    async (kind) => {
      if (kind === 'chunk-failed') {
        registry['fake'] = {
          load: () => Promise.reject(new Error('chunk failed')),
          skeleton: 'summary',
          initialReadiness: 'frame',
        };
      }
      TestBed.configureTestingModule({
        providers: [
          DashboardInitialRevealCoordinator,
          { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
        ],
      });
      const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
      const generation = coordinator.prepare(['w1']);
      const fixture = TestBed.createComponent(WidgetFrameComponent);
      fixture.componentRef.setInput(
        'widget',
        kind === 'unsupported' ? widget({ widgetKey: 'does-not-exist' }) : widget(),
      );
      fixture.componentRef.setInput('initialRevealGeneration', generation);
      fixture.detectChanges();
      await fixture.whenStable();
      coordinator.begin(generation);
      fixture.detectChanges();

      expect(coordinator.phase()).toBe('complete');
      expect(
        fixture.nativeElement.querySelector('[data-testid="unsupported-widget"]'),
      ).not.toBeNull();
    },
  );

  it('timeout_reveals_a_settled_frame_but_keeps_an_unresolved_frame_covered', async () => {
    vi.useFakeTimers();
    registry['fake'] = { load: fake, skeleton: 'summary', initialReadiness: 'component' };
    registry['fake-two'] = { load: fake, skeleton: 'list', initialReadiness: 'component' };
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
      ],
    });
    const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
    const generation = coordinator.prepare(['w1', 'w2']);
    const first = TestBed.createComponent(WidgetFrameComponent);
    first.componentRef.setInput(
      'widget',
      widget({ dataState: { status: 'client', fetchedAt: null, error: null } }),
    );
    first.componentRef.setInput('initialRevealGeneration', generation);
    const second = TestBed.createComponent(WidgetFrameComponent);
    second.componentRef.setInput(
      'widget',
      widget({
        instanceId: 'w2',
        widgetKey: 'fake-two',
        dataState: { status: 'client', fetchedAt: null, error: null },
      }),
    );
    second.componentRef.setInput('initialRevealGeneration', generation);
    first.detectChanges();
    second.detectChanges();
    await Promise.all([first.whenStable(), second.whenStable()]);
    coordinator.begin(generation);
    first.debugElement.injector.get(DASHBOARD_WIDGET_INITIAL_READY).settle();
    vi.advanceTimersByTime(INITIAL_REVEAL_TIMEOUT_MS);
    first.detectChanges();
    second.detectChanges();

    expect(first.nativeElement.querySelector('[data-testid="widget-initial-skeleton"]')).toBeNull();
    expect(
      second.nativeElement.querySelector('[data-testid="widget-initial-skeleton"]'),
    ).not.toBeNull();
  });

  it('feature_switch_off_keeps_legacy_rendering_without_waiting_on_the_coordinator', async () => {
    registry['fake'] = { load: fake, skeleton: 'summary', initialReadiness: 'component' };
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        { provide: DASHBOARD_MANIFEST_LOADING, useValue: false },
        { provide: DashboardLayoutApiService, useValue: { widgetData: vi.fn() } },
      ],
    });
    const coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
    const generation = coordinator.prepare(['w1']);
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    fixture.componentRef.setInput('widget', widget());
    fixture.componentRef.setInput('initialRevealGeneration', generation);
    fixture.detectChanges();
    await fixture.whenStable();
    coordinator.begin(generation);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="fake-btn"]')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="widget-initial-skeleton"]'),
    ).toBeNull();
    expect(coordinator.phase()).toBe('waiting');
  });

  it('failed_chunk_load_renders_placeholder', async () => {
    registry['fake'] = { load: () => Promise.reject(new Error('chunk failed')) };
    const fixture = await setup(widget());
    expect(
      fixture.nativeElement.querySelector('[data-testid="unsupported-widget"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="fake-btn"]')).toBeNull();
  });

  it('unknown_key_renders_placeholder', async () => {
    const fixture = await setup(widget({ widgetKey: 'does-not-exist' }));
    expect(
      fixture.nativeElement.querySelector('[data-testid="unsupported-widget"]'),
    ).not.toBeNull();
  });

  it('error_unsupported_widget_renders_placeholder', async () => {
    registry['fake'] = { load: fake };
    const fixture = await setup(
      widget({ dataState: { status: 'error', fetchedAt: null, error: 'UNSUPPORTED_WIDGET' } }),
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="unsupported-widget"]'),
    ).not.toBeNull();
  });

  it('view_mode_has_no_chrome', async () => {
    registry['fake'] = { load: fake };
    const el = (await setup(widget(), false)).nativeElement as HTMLElement;
    expect(el.querySelector('[data-drag-handle]')).toBeNull();
    expect(el.querySelector('[data-resize-handle]')).toBeNull();
    expect(el.querySelector('[data-testid="widget-edit-overlay"]')).toBeNull();
    expect(el.querySelector('button[aria-label^="Remove"]')).toBeNull();
  });

  it('view_mode_wrapper_does_not_clip_and_flagged_card_is_overflow_visible', async () => {
    registry['fake'] = { load: fake };
    let el = (await setup(widget(), false)).nativeElement as HTMLElement;
    const wrapper = el.querySelector('[data-testid="widget-content"]') as HTMLElement;
    expect(wrapper.className).not.toContain('overflow-hidden');
    expect(wrapper.className).toContain('overflow-auto');
    TestBed.resetTestingModule();
    registry['fake'] = { load: fake, overflowVisible: true };
    el = (await setup(widget(), false)).nativeElement as HTMLElement;
    const flagged = el.querySelector('[data-testid="widget-content"]') as HTMLElement;
    expect(flagged.className).toContain('overflow-visible');
    expect(flagged.className).not.toContain('overflow-auto');
  });

  it('layout_only_change_keeps_refreshed_data_and_new_instance_reseeds', async () => {
    registry['fake'] = { load: fake };
    const pending = new Subject<WidgetDataResponse>();
    const widgetData = vi.fn().mockReturnValue(pending);
    TestBed.configureTestingModule({
      providers: [{ provide: DashboardLayoutApiService, useValue: { widgetData } }],
    });
    const fixture = TestBed.createComponent(WidgetFrameComponent);
    const w = widget();
    fixture.componentRef.setInput('widget', w);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const btn = () =>
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="fake-btn"]')?.textContent;
    expect(btn()).toBe('false-seed');

    // A refresh is in flight, then the grid moves the widget (new object, same dataState/data).
    const ctx = fixture.debugElement.injector.get(WIDGET_DATA);
    ctx.refresh();
    fixture.componentRef.setInput('widget', { ...w, layout: { x: 3, y: 1, w: 3, h: 2 } });
    fixture.detectChanges();
    expect(pending.observed).toBe(true);
    pending.next({ instanceId: 'w1', status: 'success', fetchedAt: 'now', payload: 'fresh' });
    pending.complete();
    fixture.detectChanges();
    expect(btn()).toBe('false-fresh');

    // Another move after the refresh still keeps the refreshed data.
    fixture.componentRef.setInput('widget', { ...w, layout: { x: 0, y: 4, w: 3, h: 2 } });
    fixture.detectChanges();
    expect(btn()).toBe('false-fresh');

    // A different instance is re-seeded.
    fixture.componentRef.setInput('widget', { ...w, instanceId: 'w2', data: 'other' });
    fixture.detectChanges();
    expect(btn()).toBe('false-other');
  });

  it('edit_mode_blocks_card_clicks_and_shows_remove', async () => {
    registry['fake'] = { load: fake };
    const fixture = await setup(widget(), true);
    const el = fixture.nativeElement as HTMLElement;
    let removed = 0;
    fixture.componentInstance.remove.subscribe(() => removed++);
    expect(el.querySelector('[data-drag-handle]')).not.toBeNull();
    expect(el.querySelector('[data-resize-handle]')).not.toBeNull();
    const overlay = el.querySelector('[data-testid="widget-edit-overlay"]') as HTMLElement;
    expect(overlay.className).toContain('absolute');
    expect(overlay.className).toContain('inset-0');
    expect(el.querySelector('[inert]')).not.toBeNull();
    const rm = el.querySelector('button[aria-label="Remove Fake Card"]') as HTMLButtonElement;
    expect(rm).not.toBeNull();
    rm.click();
    expect(removed).toBe(1);
  });

  it('edit_mode_chrome_floats_over_the_card_without_shrinking_it', async () => {
    // Size-driven widgets pick their view from their box, so edit chrome must not take space from the card:
    // the content stays the frame's only in-flow child, and the drag handle is the overlay itself.
    registry['fake'] = { load: fake };
    const el = (await setup(widget(), true)).nativeElement as HTMLElement;
    const frame = el.querySelector('[data-testid="widget-frame"]') as HTMLElement;
    expect(frame.children.length).toBe(2); // content box + absolutely positioned resize handle
    expect(frame.className).not.toMatch(/(^|\s)p-\d/);
    expect(el.querySelector('[data-testid="widget-edit-bar"]')).toBeNull();
    expect(el.querySelector('[data-drag-handle]')?.getAttribute('data-testid')).toBe(
      'widget-edit-overlay',
    );
  });
});
