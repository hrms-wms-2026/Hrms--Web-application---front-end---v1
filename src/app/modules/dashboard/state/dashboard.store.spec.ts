import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { afterEach, vi } from 'vitest';
import { AuthStore } from '../../../core/auth/state/auth.store';
import { ServerChangesService } from '../../../core/state/server-changes.service';
import { NotificationService } from '../../../core/services/notification.service';
import { DashboardLayoutApiService } from '../data-access/dashboard-layout-api.service';
import {
  AvailableWidget,
  BootstrapWidget,
  DashboardBootstrap,
  DashboardManifest,
  ManifestWidget,
} from '../models/dashboard-layout.model';
import { DASHBOARD_MANIFEST_LOADING, DashboardStore } from './dashboard.store';
import { DashboardPerformanceMarks } from '../performance/dashboard-performance';

const size = { minW: 2, minH: 2, maxW: 12, maxH: 6 };

function widget(
  instanceId: string,
  widgetKey: string,
  x: number,
  y: number,
  w = 6,
  h = 2,
): BootstrapWidget {
  return {
    instanceId,
    widgetKey,
    title: widgetKey,
    layout: { x, y, w, h },
    size,
    dataState: { status: 'success', fetchedAt: null, error: null },
    data: null,
  };
}

function bootstrapOf(
  widgets: BootstrapWidget[],
  layoutVersion = 3,
  breakpoint: 'desktop' | 'tablet' | 'mobile' = 'desktop',
): DashboardBootstrap {
  return {
    id: 'dash-1',
    key: 'my-work',
    title: 'My Work',
    layoutVersion,
    grid: {
      breakpoint,
      columns: breakpoint === 'desktop' ? 12 : breakpoint === 'tablet' ? 6 : 4,
      rowHeight: 96,
      gap: 12,
    },
    widgets,
    hasAllowedGatedWidgets: true,
    capabilitiesUnavailable: false,
  };
}

function manifestWidget(
  instanceId: string,
  widgetKey: string,
  dataSource: 'server' | 'client' | 'unsupported',
  x: number,
  y: number,
): ManifestWidget {
  return {
    instanceId,
    widgetKey,
    title: widgetKey,
    layout: { x, y, w: 6, h: 2 },
    size,
    dataSource,
  };
}

function manifestOf(
  widgets: ManifestWidget[],
  manifestVersion = 'manifest-1',
  breakpoint: 'desktop' | 'tablet' | 'mobile' = 'desktop',
  layoutVersion = 3,
): DashboardManifest {
  return {
    id: 'dash-1',
    key: 'my-work',
    title: 'My Work',
    layoutVersion,
    manifestVersion,
    grid: {
      breakpoint,
      columns: breakpoint === 'desktop' ? 12 : breakpoint === 'tablet' ? 6 : 4,
      rowHeight: 96,
      gap: 12,
    },
    widgets,
    hasAllowedGatedWidgets: true,
    capabilitiesUnavailable: false,
  };
}

const availableList: AvailableWidget[] = [
  { key: 'a', title: 'A', description: '', size, defaultW: 6, defaultH: 2, placed: true },
  { key: 'b', title: 'B', description: '', size, defaultW: 6, defaultH: 2, placed: true },
  { key: 'c', title: 'C', description: '', size, defaultW: 4, defaultH: 3, placed: false },
  { key: 'd', title: 'D', description: '', size, defaultW: 3, defaultH: 2, placed: false },
];

function conflict(): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 409,
    error: { code: 'VERSION_CONFLICT', currentVersion: 9 },
  });
}

function manifestStale(): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 409,
    error: { code: 'MANIFEST_STALE', codes: ['MANIFEST_STALE'] },
  });
}

const signedIn = {
  authenticated: signal(true),
  email: signal('a@example.test'),
  workspaceSlug: signal('acme'),
  employeeId: signal('emp-1'),
  managesPeople: signal(false),
  permissions: signal<string[]>([]),
  activeModules: signal<string[]>([]),
};

describe('DashboardStore', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup(
    initial: BootstrapWidget[] = [widget('i-a', 'a', 0, 0), widget('i-b', 'b', 6, 0)],
    manifestLoading = false,
  ) {
    const api = {
      listMine: vi
        .fn()
        .mockReturnValue(
          of([{ id: 'dash-1', key: 'my-work', title: 'My Work', layoutVersion: 3 }]),
        ),
      bootstrap: vi.fn().mockReturnValue(of(bootstrapOf(initial))),
      manifestByKey: vi.fn((_key: string, _breakpoint: string) => of(manifestOf([]))),
      available: vi.fn().mockReturnValue(of(availableList)),
      widgetData: vi.fn(),
      addWidget: vi.fn(),
      removeWidget: vi.fn(),
      saveLayout: vi.fn(),
      reset: vi.fn(),
    };
    const notifications = { error: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        DashboardStore,
        { provide: DASHBOARD_MANIFEST_LOADING, useValue: manifestLoading },
        { provide: DashboardLayoutApiService, useValue: api },
        { provide: NotificationService, useValue: notifications },
        { provide: AuthStore, useValue: signedIn },
      ],
    });
    return { store: TestBed.inject(DashboardStore), api, notifications };
  }

  async function loaded(initial?: BootstrapWidget[]) {
    const ctx = setup(initial);
    await ctx.store.load('my-work');
    return ctx;
  }

  describe('coming back to My Work', () => {
    const answer = (instanceId: string, payload: unknown) =>
      of({ instanceId, status: 'success' as const, fetchedAt: 'first', payload });
    const layout = () =>
      manifestOf([
        manifestWidget('i-week', 'today-total-time', 'server', 0, 0),
        manifestWidget('i-actions', 'action-center', 'server', 6, 0),
        manifestWidget('i-clock', 'today-at-a-glance', 'client', 0, 2),
      ]);
    const widgetOf = (store: DashboardStore, id: string) =>
      store.bootstrap()?.widgets.find((w) => w.instanceId === id);

    /** Visits the dashboard once, leaves it, and returns with every next request still pending. */
    async function visitThenReturn(between: () => void = () => undefined) {
      const { store: first, api } = setup([], true);
      api.manifestByKey.mockReturnValue(of(layout()));
      api.widgetData.mockImplementation((id: string) => answer(id, `old ${id}`));
      await first.load('my-work', 'desktop');
      first.dispose();
      between();

      const manifest = new Subject<DashboardManifest>();
      const data: Record<string, Subject<unknown>> = {
        'i-week': new Subject(),
        'i-actions': new Subject(),
      };
      api.manifestByKey.mockReset().mockReturnValue(manifest);
      api.widgetData.mockReset().mockImplementation((id: string) => data[id]);
      const store = TestBed.runInInjectionContext(() => new DashboardStore());
      const done = store.load('my-work', 'desktop');
      const manifestArrives = async () => {
        manifest.next(layout());
        manifest.complete();
        await vi.waitFor(() => expect(api.widgetData).toHaveBeenCalled());
      };
      return { store, api, manifest, data, done, manifestArrives };
    }

    it('shows the remembered layout and card at once, marked as not confirmed', async () => {
      const { store } = await visitThenReturn();
      expect(widgetOf(store, 'i-week')).toMatchObject({
        data: 'old i-week',
        dataState: { status: 'loading', cached: true },
      });
    });

    it('shows approvals as loading, never as an old list', async () => {
      const { store } = await visitThenReturn();
      expect(widgetOf(store, 'i-actions')).toMatchObject({
        data: null,
        dataState: { status: 'loading' },
      });
      expect(widgetOf(store, 'i-actions')?.dataState.cached).toBeUndefined();
    });

    it('always asks the server again, once per card, and replaces the old data', async () => {
      const { store, api, data, manifestArrives } = await visitThenReturn();
      await manifestArrives();
      expect(widgetOf(store, 'i-week')).toMatchObject({ data: 'old i-week' });
      expect(api.widgetData.mock.calls.map(([id]) => id).sort()).toEqual(['i-actions', 'i-week']);

      data['i-week'].next({
        instanceId: 'i-week',
        status: 'success',
        fetchedAt: 'second',
        payload: 'new',
      });
      await vi.waitFor(() => expect(widgetOf(store, 'i-week')?.data).toBe('new'));
      expect(widgetOf(store, 'i-week')?.dataState).toEqual({
        status: 'success',
        fetchedAt: 'second',
        error: null,
      });
    });

    it('says so when the refresh fails instead of passing the old data off as current', async () => {
      const { store, data, manifestArrives } = await visitThenReturn();
      await manifestArrives();
      data['i-week'].error(new HttpErrorResponse({ status: 500 }));
      await vi.waitFor(() =>
        expect(widgetOf(store, 'i-week')?.dataState).toMatchObject({
          status: 'error',
          error: 'REFRESH_FAILED',
          cached: true,
        }),
      );
    });

    it('says so when the server answers with an error status, too', async () => {
      const { store, data, manifestArrives } = await visitThenReturn();
      await manifestArrives();
      data['i-week'].next({
        instanceId: 'i-week',
        status: 'error',
        fetchedAt: null,
        payload: null,
      });
      await vi.waitFor(() => expect(widgetOf(store, 'i-week')?.dataState.status).toBe('error'));
      expect(widgetOf(store, 'i-week')).toMatchObject({
        data: 'old i-week',
        dataState: { cached: true },
      });
    });

    it('removes the remembered dashboard and shows the error when the layout cannot be confirmed', async () => {
      const { store, manifest, done } = await visitThenReturn();
      manifest.error(new HttpErrorResponse({ status: 403 }));
      await done;
      expect(store.bootstrap()).toBeNull();
      expect(store.error()).not.toBeNull();
    });

    it('does not allow customizing until the layout is confirmed', async () => {
      const { store } = await visitThenReturn();
      store.startEditing();
      expect(store.editing()).toBe(false);
    });

    it('loads card data normally after the user changed a task', async () => {
      const { store } = await visitThenReturn(() =>
        TestBed.inject(ServerChangesService).markData(),
      );
      expect(widgetOf(store, 'i-week')).toMatchObject({ data: null });
      expect(widgetOf(store, 'i-week')?.dataState.cached).toBeUndefined();
    });

    it('remembers nothing after the user or company changed', async () => {
      const { store } = await visitThenReturn(() =>
        TestBed.inject(ServerChangesService).markContext(),
      );
      expect(store.bootstrap()).toBeNull();
    });
  });

  it('releases cards that wait for data when the dashboard gives up on them', async () => {
    const { store, api } = setup([], true);
    api.manifestByKey.mockReturnValue(
      of(manifestOf([manifestWidget('i-server', 'server-card', 'server', 0, 0)])),
    );
    api.widgetData.mockReturnValue(throwError(() => manifestStale()));

    await store.load('my-work', 'desktop');

    expect(store.bootstrap()?.widgets[0].dataState.status).toBe('error');
  });

  it('load finds the dashboard by key then bootstraps and fetches available', async () => {
    const { store, api } = await loaded();
    expect(api.bootstrap).toHaveBeenCalledWith('dash-1', 'desktop');
    expect(api.manifestByKey).not.toHaveBeenCalled();
    expect(api.available).toHaveBeenCalledWith('dash-1', 'desktop');
    expect(store.widgets().map((w) => w.instanceId)).toEqual(['i-a', 'i-b']);
    expect(store.editing()).toBe(false);
  });

  it('manifest load starts directly by key and does not put discovery or catalog on the critical path', async () => {
    const { store, api } = setup([], true);
    const manifest = new Subject<DashboardManifest>();
    api.manifestByKey.mockReturnValue(manifest);
    api.available.mockReturnValue(NEVER);

    const pending = store.load('my-work', 'tablet');
    await vi.waitFor(() => expect(api.manifestByKey).toHaveBeenCalledWith('my-work', 'tablet'));
    expect(api.listMine).not.toHaveBeenCalled();
    expect(api.available).not.toHaveBeenCalled();

    manifest.next(manifestOf([], 'manifest-tablet', 'tablet'));
    manifest.complete();
    await pending;

    expect(store.bootstrap()?.id).toBe('dash-1');
    expect(store.phase()).toBe('ready');
  });

  it('does not duplicate a pending key request when the authoritative breakpoint matches', async () => {
    const { store, api } = setup([], true);
    const manifest = new Subject<DashboardManifest>();
    api.manifestByKey.mockReturnValue(manifest);

    const load = store.load('my-work', 'desktop');
    await vi.waitFor(() => expect(api.manifestByKey).toHaveBeenCalledTimes(1));
    const reconcile = store.setBreakpoint('desktop');
    expect(api.manifestByKey).toHaveBeenCalledTimes(1);

    manifest.next(manifestOf([]));
    manifest.complete();
    await Promise.all([load, reconcile]);
  });

  it('cancels a provisional key request when the authoritative breakpoint differs', async () => {
    const { store, api } = setup([], true);
    const desktop = new Subject<DashboardManifest>();
    const mobile = new Subject<DashboardManifest>();
    api.manifestByKey.mockReturnValueOnce(desktop).mockReturnValueOnce(mobile);

    const provisional = store.load('my-work', 'desktop');
    await vi.waitFor(() => expect(api.manifestByKey).toHaveBeenCalledTimes(1));
    const reconcile = store.setBreakpoint('mobile');
    await vi.waitFor(() => expect(api.manifestByKey).toHaveBeenCalledTimes(2));
    expect(api.manifestByKey.mock.calls).toEqual([
      ['my-work', 'desktop'],
      ['my-work', 'mobile'],
    ]);

    mobile.next(manifestOf([], 'manifest-mobile', 'mobile'));
    mobile.complete();
    await Promise.all([provisional, reconcile]);
    expect(store.bootstrap()?.grid.breakpoint).toBe('mobile');
  });

  it('joins one deferred catalog request when Add is opened early', async () => {
    const { store, api } = setup([], true);
    const catalog = new Subject<AvailableWidget[]>();
    api.manifestByKey.mockReturnValue(of(manifestOf([])));
    api.available.mockReturnValue(catalog);

    await store.load('my-work', 'desktop');
    await Promise.resolve();
    expect(api.available).toHaveBeenCalledTimes(1);
    expect(store.availablePhase()).toBe('loading');

    const joined = store.ensureAvailable();
    expect(api.available).toHaveBeenCalledTimes(1);
    catalog.next(availableList);
    catalog.complete();
    await joined;

    expect(store.availablePhase()).toBe('ready');
    expect(store.available().map((item) => item.key)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('exposes a deferred catalog failure and retries with one new request', async () => {
    const { store, api } = setup([], true);
    api.manifestByKey.mockReturnValue(of(manifestOf([])));
    api.available.mockReturnValueOnce(throwError(() => new Error('catalog failed')));

    await store.load('my-work', 'desktop');
    await vi.waitFor(() => expect(store.availablePhase()).toBe('error'));

    api.available.mockReturnValueOnce(of(availableList));
    await store.ensureAvailable();

    expect(api.available).toHaveBeenCalledTimes(2);
    expect(store.availablePhase()).toBe('ready');
  });

  it('manifest flow publishes geometry before server data settles and reaches ready', async () => {
    const { store, api } = setup([], true);
    const data = new Subject<{
      instanceId: string;
      status: 'success';
      fetchedAt: string;
      payload: unknown;
    }>();
    api.manifestByKey.mockReturnValue(
      of(
        manifestOf([
          manifestWidget('i-server', 'server-card', 'server', 0, 0),
          manifestWidget('i-client', 'client-card', 'client', 6, 0),
          manifestWidget('i-old', 'retired-card', 'unsupported', 0, 2),
        ]),
      ),
    );
    api.widgetData.mockReturnValue(data);

    const pending = store.load('my-work');
    await vi.waitFor(() => expect(store.phase()).toBe('dataLoading'));
    expect(api.bootstrap).not.toHaveBeenCalled();
    expect(api.manifestByKey).toHaveBeenCalledWith('my-work', 'desktop');
    expect(store.widgets().map((w) => [w.instanceId, w.dataState.status])).toEqual([
      ['i-server', 'loading'],
      ['i-client', 'client'],
      ['i-old', 'error'],
    ]);

    data.next({
      instanceId: 'i-server',
      status: 'success',
      fetchedAt: '2026-11-28T09:00:00Z',
      payload: { value: 7 },
    });
    data.complete();
    await pending;

    expect(store.phase()).toBe('ready');
    expect(store.widgets()[0].data).toEqual({ value: 7 });
  });

  it('marks the authoritative manifest and server-data request boundaries', async () => {
    const mark = vi.fn();
    const measure = vi.fn();
    vi.stubGlobal('performance', { mark, measure });
    const { store, api } = setup([], true);
    const manifest = new Subject<DashboardManifest>();
    const data = new Subject<{
      instanceId: string;
      status: 'success';
      fetchedAt: string;
      payload: unknown;
    }>();
    api.manifestByKey.mockReturnValue(manifest);
    api.widgetData.mockReturnValue(data);

    const pending = store.load('my-work');
    await vi.waitFor(() => expect(api.manifestByKey).toHaveBeenCalled());
    expect(mark.mock.calls.map(([name]) => name)).toEqual([
      DashboardPerformanceMarks.manifestStart,
    ]);

    manifest.next(manifestOf([manifestWidget('i-server', 'server-card', 'server', 0, 0)]));
    manifest.complete();
    await vi.waitFor(() => expect(store.phase()).toBe('dataLoading'));
    expect(mark.mock.calls.map(([name]) => name)).toEqual([
      DashboardPerformanceMarks.manifestStart,
      DashboardPerformanceMarks.manifestEnd,
      DashboardPerformanceMarks.dataStart,
    ]);

    data.next({
      instanceId: 'i-server',
      status: 'success',
      fetchedAt: '2026-12-02T05:00:00Z',
      payload: { value: 1 },
    });
    data.complete();
    await pending;

    expect(mark.mock.calls.map(([name]) => name)).toEqual([
      DashboardPerformanceMarks.manifestStart,
      DashboardPerformanceMarks.manifestEnd,
      DashboardPerformanceMarks.dataStart,
      DashboardPerformanceMarks.dataSettled,
    ]);
    expect(measure).toHaveBeenCalledWith(
      'dashboard:manifest',
      DashboardPerformanceMarks.manifestStart,
      DashboardPerformanceMarks.manifestEnd,
    );
    expect(measure).toHaveBeenCalledWith(
      'dashboard:data',
      DashboardPerformanceMarks.dataStart,
      DashboardPerformanceMarks.dataSettled,
    );
  });

  it('active_edit_draft_uses_settled_provider_data_without_losing_its_layout', async () => {
    const { store, api } = setup([], true);
    const data = new Subject<{
      instanceId: string;
      status: 'success';
      fetchedAt: string;
      payload: unknown;
    }>();
    api.manifestByKey.mockReturnValue(
      of(manifestOf([manifestWidget('i-server', 'server-card', 'server', 0, 0)])),
    );
    api.widgetData.mockReturnValue(data);

    const pending = store.load('my-work');
    await vi.waitFor(() => expect(store.phase()).toBe('dataLoading'));
    store.startEditing();
    store.resize('i-server', 8, 2);
    expect(store.widgets()[0]).toMatchObject({
      layout: { x: 0, y: 0, w: 8, h: 2 },
      dataState: { status: 'loading' },
    });

    data.next({
      instanceId: 'i-server',
      status: 'success',
      fetchedAt: '2026-11-30T04:00:00Z',
      payload: { value: 9 },
    });
    data.complete();
    await pending;

    expect(store.editing()).toBe(true);
    expect(store.widgets()[0]).toMatchObject({
      layout: { x: 0, y: 0, w: 8, h: 2 },
      dataState: { status: 'success', fetchedAt: '2026-11-30T04:00:00Z' },
      data: { value: 9 },
    });
  });

  it('active_edit_draft_uses_provider_error_without_losing_its_layout', async () => {
    const { store, api } = setup([], true);
    const data = new Subject<never>();
    api.manifestByKey.mockReturnValue(
      of(manifestOf([manifestWidget('i-server', 'server-card', 'server', 0, 0)])),
    );
    api.widgetData.mockReturnValue(data);

    const pending = store.load('my-work');
    await vi.waitFor(() => expect(store.phase()).toBe('dataLoading'));
    store.startEditing();
    store.resize('i-server', 8, 2);
    data.error(new Error('provider failed'));
    await pending;

    expect(store.editing()).toBe(true);
    expect(store.widgets()[0]).toMatchObject({
      layout: { x: 0, y: 0, w: 8, h: 2 },
      dataState: { status: 'error', error: 'REFRESH_FAILED' },
    });
  });

  it('manifest flow reports manifestLoading while the layout request is pending', async () => {
    const { store, api } = setup([], true);
    const manifest = new Subject<DashboardManifest>();
    api.manifestByKey.mockReturnValue(manifest);

    const pending = store.load('my-work');
    await vi.waitFor(() => expect(api.manifestByKey).toHaveBeenCalled());
    expect(store.phase()).toBe('manifestLoading');

    manifest.next(manifestOf([]));
    manifest.complete();
    await pending;
    expect(store.phase()).toBe('ready');
  });

  it('manifest flow runs at most four server widget requests concurrently', async () => {
    const { store, api } = setup([], true);
    const gates = new Map<
      string,
      Subject<{ instanceId: string; status: 'success'; fetchedAt: string; payload: unknown }>
    >();
    const serverWidgets = Array.from({ length: 6 }, (_, index) =>
      manifestWidget(`i-${index}`, `server-${index}`, 'server', 0, index * 2),
    );
    api.manifestByKey.mockReturnValue(of(manifestOf(serverWidgets)));
    api.widgetData.mockImplementation((instanceId: string) => {
      const gate = new Subject<{
        instanceId: string;
        status: 'success';
        fetchedAt: string;
        payload: unknown;
      }>();
      gates.set(instanceId, gate);
      return gate;
    });

    const pending = store.load('my-work');
    await vi.waitFor(() => expect(api.widgetData).toHaveBeenCalledTimes(4));
    expect([...gates.keys()]).toEqual(['i-0', 'i-1', 'i-2', 'i-3']);

    gates.get('i-0')!.next({ instanceId: 'i-0', status: 'success', fetchedAt: 'now', payload: 0 });
    await vi.waitFor(() => expect(api.widgetData).toHaveBeenCalledTimes(5));
    gates.get('i-1')!.next({ instanceId: 'i-1', status: 'success', fetchedAt: 'now', payload: 1 });
    await vi.waitFor(() => expect(api.widgetData).toHaveBeenCalledTimes(6));
    for (const index of [2, 3, 4, 5]) {
      gates
        .get(`i-${index}`)!
        .next({ instanceId: `i-${index}`, status: 'success', fetchedAt: 'now', payload: index });
    }
    await pending;

    expect(store.phase()).toBe('ready');
    expect(store.widgets().map((w) => w.data)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('one server widget failure stays local while other cards finish', async () => {
    const { store, api } = setup([], true);
    api.manifestByKey.mockReturnValue(
      of(
        manifestOf([
          manifestWidget('i-ok', 'ok-card', 'server', 0, 0),
          manifestWidget('i-bad', 'bad-card', 'server', 6, 0),
        ]),
      ),
    );
    api.widgetData.mockImplementation((instanceId: string) =>
      instanceId === 'i-ok'
        ? of({ instanceId, status: 'success' as const, fetchedAt: 'now', payload: { ok: true } })
        : throwError(() => new HttpErrorResponse({ status: 500 })),
    );

    await store.load('my-work');

    expect(
      store.widgets().map((w) => [w.instanceId, w.dataState.status, w.dataState.error]),
    ).toEqual([
      ['i-ok', 'success', null],
      ['i-bad', 'error', 'REFRESH_FAILED'],
    ]);
    expect(store.phase()).toBe('ready');
  });

  it('keeps unchanged server data through breakpoint, save and reset refetches', async () => {
    const { store, api } = setup([], true);
    const card = manifestWidget('i-a', 'server-card', 'server', 0, 0);
    api.manifestByKey.mockReturnValue(of(manifestOf([card], 'manifest-desktop')));
    api.widgetData.mockReturnValue(
      of({
        instanceId: 'i-a',
        status: 'success' as const,
        fetchedAt: '2026-11-28T09:00:00Z',
        payload: { keep: true },
      }),
    );
    await store.load('my-work');
    api.widgetData.mockClear();

    api.manifestByKey.mockReturnValue(
      of(manifestOf([{ ...card, layout: { ...card.layout, w: 4 } }], 'manifest-tablet', 'tablet')),
    );
    await store.setBreakpoint('tablet');
    expect(api.widgetData).not.toHaveBeenCalled();
    expect(store.widgets()[0].data).toEqual({ keep: true });
    expect(store.widgets()[0].layout.w).toBe(4);

    api.saveLayout.mockReturnValue(of({ layoutVersion: 4 }));
    api.manifestByKey.mockReturnValue(
      of(
        manifestOf([{ ...card, layout: { ...card.layout, w: 3 } }], 'manifest-saved', 'tablet', 4),
      ),
    );
    store.startEditing();
    store.resize('i-a', 3, 2);
    await store.save();
    expect(api.widgetData).not.toHaveBeenCalled();
    expect(store.widgets()[0].data).toEqual({ keep: true });

    api.reset.mockReturnValue(of({ layoutVersion: 5 }));
    api.manifestByKey.mockReturnValue(
      of(
        manifestOf([{ ...card, layout: { ...card.layout, w: 6 } }], 'manifest-reset', 'tablet', 5),
      ),
    );
    await store.resetToDefault();
    expect(api.widgetData).not.toHaveBeenCalled();
    expect(store.widgets()[0].data).toEqual({ keep: true });
    expect(store.phase()).toBe('ready');
    // First load, breakpoint, save and reset all reload the layout by the stored key.
    expect(api.manifestByKey.mock.calls).toEqual([
      ['my-work', 'desktop'],
      ['my-work', 'tablet'],
      ['my-work', 'tablet'],
      ['my-work', 'tablet'],
    ]);
  });

  it('breakpoint change cancels the old widget queue and discards its late response', async () => {
    const { store, api } = setup([], true);
    const oldData = new Subject<{
      instanceId: string;
      status: 'success';
      fetchedAt: string;
      payload: unknown;
    }>();
    const card = manifestWidget('i-a', 'server-card', 'server', 0, 0);
    api.manifestByKey
      .mockReturnValueOnce(of(manifestOf([card], 'manifest-desktop')))
      .mockReturnValueOnce(
        of(
          manifestOf([{ ...card, layout: { ...card.layout, w: 4 } }], 'manifest-mobile', 'mobile'),
        ),
      );
    api.widgetData.mockReturnValueOnce(oldData).mockReturnValueOnce(
      of({
        instanceId: 'i-a',
        status: 'success' as const,
        fetchedAt: 'new',
        payload: 'mobile-data',
      }),
    );

    const initial = store.load('my-work');
    await vi.waitFor(() => expect(oldData.observed).toBe(true));
    await store.setBreakpoint('mobile');

    expect(oldData.observed).toBe(false);
    await initial;
    oldData.next({
      instanceId: 'i-a',
      status: 'success',
      fetchedAt: 'old',
      payload: 'desktop-data',
    });
    expect(store.bootstrap()?.grid.breakpoint).toBe('mobile');
    expect(store.widgets()[0].data).toBe('mobile-data');
  });

  it('a manifest-stale widget response refetches the manifest once', async () => {
    const { store, api } = setup([], true);
    const card = manifestWidget('i-a', 'server-card', 'server', 0, 0);
    api.manifestByKey
      .mockReturnValueOnce(of(manifestOf([card], 'manifest-1')))
      .mockReturnValueOnce(of(manifestOf([card], 'manifest-2')));
    api.widgetData
      .mockReturnValueOnce(throwError(() => manifestStale()))
      .mockReturnValueOnce(
        of({ instanceId: 'i-a', status: 'success' as const, fetchedAt: 'new', payload: 'fresh' }),
      );

    await store.load('my-work');

    expect(api.manifestByKey).toHaveBeenCalledTimes(2);
    expect(api.widgetData).toHaveBeenCalledTimes(2);
    expect(api.widgetData.mock.calls.map((call) => call[1])).toEqual(['manifest-1', 'manifest-2']);
    expect(api.manifestByKey.mock.calls.map((call) => call[0])).toEqual(['my-work', 'my-work']);
    expect(store.widgets()[0].data).toBe('fresh');
    expect(store.error()).toBeNull();
    expect(store.phase()).toBe('ready');
  });

  it('a second manifest-stale response stops retrying and exposes dashboard error', async () => {
    const { store, api } = setup([], true);
    const card = manifestWidget('i-a', 'server-card', 'server', 0, 0);
    api.manifestByKey
      .mockReturnValueOnce(of(manifestOf([card], 'manifest-1')))
      .mockReturnValueOnce(of(manifestOf([card], 'manifest-2')));
    api.widgetData.mockReturnValue(throwError(() => manifestStale()));

    await store.load('my-work');

    expect(api.manifestByKey).toHaveBeenCalledTimes(2);
    expect(api.widgetData).toHaveBeenCalledTimes(2);
    expect(store.error()).toBe('Could not load the dashboard.');
    expect(store.phase()).toBe('idle');
  });

  it('an ordinary refetch with a changed authorized widget set revalidates every server card', async () => {
    const { store, api } = setup([], true);
    const first = manifestWidget('i-a', 'server-a', 'server', 0, 0);
    const added = manifestWidget('i-b', 'server-b', 'server', 6, 0);
    api.manifestByKey.mockReturnValueOnce(of(manifestOf([first], 'manifest-1')));
    api.widgetData.mockReturnValueOnce(
      of({ instanceId: 'i-a', status: 'success' as const, fetchedAt: 'old', payload: 'old-a' }),
    );
    await store.load('my-work');

    api.manifestByKey.mockReturnValueOnce(of(manifestOf([first, added], 'manifest-2')));
    api.widgetData.mockClear();
    api.widgetData.mockImplementation((instanceId: string) =>
      of({
        instanceId,
        status: 'success' as const,
        fetchedAt: 'new',
        payload: `new-${instanceId}`,
      }),
    );
    await store.load('my-work');

    expect(api.widgetData.mock.calls.map((call) => call[0])).toEqual(['i-a', 'i-b']);
    expect(store.widgets().map((w) => w.data)).toEqual(['new-i-a', 'new-i-b']);
  });

  it('adding a server widget queues only the new instance after save', async () => {
    const { store, api } = setup([], true);
    const existing = manifestWidget('i-a', 'a', 'server', 0, 0);
    api.manifestByKey.mockReturnValueOnce(of(manifestOf([existing], 'manifest-1')));
    api.widgetData.mockReturnValueOnce(
      of({ instanceId: 'i-a', status: 'success' as const, fetchedAt: 'old', payload: 'keep-a' }),
    );
    await store.load('my-work');

    api.widgetData.mockClear();
    api.addWidget.mockReturnValue(of({ instanceId: 'i-c', layoutVersion: 4 }));
    api.saveLayout.mockReturnValue(of({ layoutVersion: 5 }));
    api.manifestByKey.mockReturnValueOnce(
      of(
        manifestOf(
          [existing, manifestWidget('i-c', 'c', 'server', 6, 0)],
          'manifest-saved',
          'desktop',
          5,
        ),
      ),
    );
    api.widgetData.mockReturnValue(
      of({ instanceId: 'i-c', status: 'success' as const, fetchedAt: 'new', payload: 'new-c' }),
    );
    store.startEditing();
    store.add('c');
    await store.save();

    expect(api.widgetData.mock.calls.map((call) => call[0])).toEqual(['i-c']);
    expect(store.widgets().map((w) => w.data)).toEqual(['keep-a', 'new-c']);
  });

  it('does not enter customization while the authoritative manifest is pending', async () => {
    const { store, api } = setup([], true);
    api.manifestByKey.mockReturnValueOnce(of(manifestOf([])));
    await store.load('my-work');
    const pendingManifest = new Subject<DashboardManifest>();
    api.manifestByKey.mockReturnValueOnce(pendingManifest);

    const refresh = store.load('my-work');
    await vi.waitFor(() => expect(store.phase()).toBe('manifestLoading'));
    store.startEditing();
    expect(store.editing()).toBe(false);

    pendingManifest.next(manifestOf([]));
    pendingManifest.complete();
    await refresh;
  });

  it('customizing_packs_like_a_home_screen_and_reorder_makes_the_others_shift_along', async () => {
    const { store } = await loaded([
      widget('i-a', 'a', 0, 0, 4, 2),
      widget('i-b', 'b', 8, 0, 4, 2),
      widget('i-c', 'c', 0, 5, 4, 2),
    ]);
    store.startEditing();
    const at = (id: string) => store.draft().find((w) => w.instanceId === id)!.layout;
    // Gaps close in reading order as soon as customizing starts.
    expect([at('i-a'), at('i-b'), at('i-c')]).toEqual([
      { x: 0, y: 0, w: 4, h: 2 },
      { x: 4, y: 0, w: 4, h: 2 },
      { x: 8, y: 0, w: 4, h: 2 },
    ]);
    store.reorder('i-c', 0);
    expect([at('i-c'), at('i-a'), at('i-b')]).toEqual([
      { x: 0, y: 0, w: 4, h: 2 },
      { x: 4, y: 0, w: 4, h: 2 },
      { x: 8, y: 0, w: 4, h: 2 },
    ]);
    store.resize('i-c', 6, 2);
    expect([at('i-c'), at('i-a'), at('i-b')]).toEqual([
      { x: 0, y: 0, w: 6, h: 2 },
      { x: 6, y: 0, w: 4, h: 2 },
      { x: 0, y: 2, w: 4, h: 2 },
    ]);
    store.remove('i-a');
    expect(at('i-b')).toEqual({ x: 6, y: 0, w: 4, h: 2 });
  });

  it('cancel_discards_all_draft_changes', async () => {
    const { store } = await loaded();
    store.startEditing();
    store.remove('i-a');
    store.add('c');
    store.reorder('i-b', 0);
    expect(
      store
        .widgets()
        .map((w) => w.widgetKey)
        .sort(),
    ).toEqual(['b', 'c']);
    store.cancel();
    expect(store.editing()).toBe(false);
    expect(store.draft()).toEqual([]);
    expect(store.widgets().map((w) => w.instanceId)).toEqual(['i-a', 'i-b']);
    expect(store.widgets()[1].layout).toEqual({ x: 6, y: 0, w: 6, h: 2 });
  });

  it('dispose_exits_editing_without_reloading', async () => {
    const { store, api } = await loaded();
    await store.setBreakpoint('tablet');
    store.startEditing();
    store.remove('i-a');
    api.bootstrap.mockClear();
    store.dispose();
    expect(store.editing()).toBe(false);
    expect(store.draft()).toEqual([]);
    expect(api.bootstrap).not.toHaveBeenCalled();
  });

  it('no_api_call_during_move_or_resize', async () => {
    const { store, api } = await loaded();
    const calls = () =>
      api.addWidget.mock.calls.length +
      api.removeWidget.mock.calls.length +
      api.saveLayout.mock.calls.length +
      api.reset.mock.calls.length;
    store.startEditing();
    store.reorder('i-b', 0);
    store.resize('i-a', 4, 3);
    store.add('c');
    store.remove('i-b');
    expect(calls()).toBe(0);
    expect(api.bootstrap).toHaveBeenCalledTimes(1);
  });

  it('draft add uses the available default size and a temp id, and compacts', async () => {
    const { store } = await loaded();
    store.startEditing();
    store.add('c');
    const added = store.draft().find((w) => w.widgetKey === 'c')!;
    expect(added.instanceId).toBe('new:c');
    expect(added.layout.w).toBe(4);
    expect(added.layout.h).toBe(3);
    expect(added.layout.y).toBe(2);
    store.remove('i-a');
    store.remove('i-b');
    expect(store.draft().find((w) => w.widgetKey === 'c')!.layout.y).toBe(0);
  });

  it('save_sends_deletes_then_adds_then_one_put', async () => {
    const { store, api } = await loaded();
    const order: string[] = [];
    api.removeWidget.mockImplementation((_id: string, inst: string, v: number) => {
      order.push(`del:${inst}@${v}`);
      return of({ layoutVersion: v + 1 });
    });
    api.addWidget.mockImplementation((_id: string, key: string, v: number, rect?: unknown) => {
      order.push(`add:${key}@${v}:${rect ? 'rect' : 'norect'}`);
      return of({ instanceId: `real-${key}`, layoutVersion: v + 1 });
    });
    api.saveLayout.mockImplementation((_id: string, bp: string, v: number) => {
      order.push(`put:${bp}@${v}`);
      return of({ layoutVersion: v + 1 });
    });
    api.bootstrap.mockReturnValue(
      of(bootstrapOf([widget('i-b', 'b', 0, 0), widget('real-c', 'c', 6, 0, 4, 3)], 7)),
    );

    store.startEditing();
    store.remove('i-a');
    store.add('c');
    await store.save();

    expect(order).toEqual(['del:i-a@3', 'add:c@4:rect', 'put:desktop@5']);
    expect(api.saveLayout).toHaveBeenCalledTimes(1);
    const items = api.saveLayout.mock.calls[0][3] as {
      instanceId: string;
      x: number;
      y: number;
      w: number;
      h: number;
    }[];
    expect(items.map((i) => i.instanceId).sort()).toEqual(['i-b', 'real-c']);
    expect(items.every((i) => !i.instanceId.startsWith('new:'))).toBe(true);
    const added = api.addWidget.mock.calls[0][3];
    expect(added).toEqual(expect.objectContaining({ w: 4, h: 3 }));
    expect(api.bootstrap).toHaveBeenCalledTimes(2);
    expect(store.editing()).toBe(false);
    expect(store.saving()).toBe(false);
    expect(store.widgets().map((w) => w.instanceId)).toEqual(['i-b', 'real-c']);
  });

  it('save_with_no_changes_exits_editing_without_calls', async () => {
    const { store, api } = await loaded();
    store.startEditing();
    await store.save();
    expect(store.editing()).toBe(false);
    expect(api.saveLayout).not.toHaveBeenCalled();
    expect(api.bootstrap).toHaveBeenCalledTimes(1);
  });

  it('non-desktop add sends no rect', async () => {
    const { store, api } = await loaded();
    api.bootstrap.mockReturnValue(of(bootstrapOf([widget('i-a', 'a', 0, 0, 4, 2)], 3, 'tablet')));
    await store.setBreakpoint('tablet');
    api.addWidget.mockReturnValue(of({ instanceId: 'real-c', layoutVersion: 4 }));
    api.saveLayout.mockReturnValue(of({ layoutVersion: 5 }));
    store.startEditing();
    store.add('c');
    await store.save();
    expect(api.addWidget.mock.calls[0][3]).toBeUndefined();
    expect(api.saveLayout.mock.calls[0][1]).toBe('tablet');
  });

  it('conflict_reloads_and_exits_editing', async () => {
    const { store, api, notifications } = await loaded();
    api.removeWidget.mockReturnValue(throwError(() => conflict()));
    store.startEditing();
    store.remove('i-a');
    await store.save();
    expect(notifications.warning).toHaveBeenCalledWith(
      'Your dashboard changed in another tab or device — reloaded.',
    );
    expect(api.bootstrap).toHaveBeenCalledTimes(2);
    expect(store.editing()).toBe(false);
    expect(store.draft()).toEqual([]);
    expect(store.saving()).toBe(false);
  });

  it('non-409 error stays in editing, sets error and toasts', async () => {
    const { store, api, notifications } = await loaded();
    api.saveLayout.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    store.startEditing();
    store.reorder('i-b', 0);
    await store.save();
    expect(store.editing()).toBe(true);
    expect(store.error()).not.toBeNull();
    expect(notifications.error).toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('available_excludes_placed_and_draft_added', async () => {
    const { store } = await loaded();
    expect(store.available().map((a) => a.key)).toEqual(['c', 'd']);
    store.startEditing();
    store.add('c');
    expect(store.available().map((a) => a.key)).toEqual(['d']);
    store.remove('i-a');
    expect(store.available().map((a) => a.key)).toEqual(['a', 'd']);
  });

  it('breakpoint change while not editing re-bootstraps; while editing keeps the draft', async () => {
    const { store, api } = await loaded();
    await store.setBreakpoint('tablet');
    expect(api.bootstrap).toHaveBeenLastCalledWith('dash-1', 'tablet');
    api.bootstrap.mockClear();
    store.startEditing();
    store.remove('i-a');
    await store.setBreakpoint('mobile');
    expect(api.bootstrap).not.toHaveBeenCalled();
    expect(store.editing()).toBe(true);
    expect(store.draft().map((w) => w.instanceId)).toEqual(['i-b']);
  });

  it('resetToDefault calls reset with the current version, re-bootstraps and exits editing', async () => {
    const { store, api } = await loaded();
    api.reset.mockReturnValue(of({ layoutVersion: 4 }));
    store.startEditing();
    await store.resetToDefault();
    expect(api.reset).toHaveBeenCalledWith('dash-1', 3);
    expect(api.bootstrap).toHaveBeenCalledTimes(2);
    expect(store.editing()).toBe(false);
  });

  it('keeps the latest refresh when overlapping ones resolve out of order', async () => {
    const { store, api } = await loaded();
    const slow = new Subject<DashboardBootstrap>();
    api.bootstrap
      .mockReturnValueOnce(slow)
      .mockReturnValueOnce(of(bootstrapOf([widget('m', 'a', 0, 0, 4, 2)], 5, 'mobile')));
    const first = store.setBreakpoint('tablet');
    const second = store.setBreakpoint('mobile');
    await second;
    slow.next(bootstrapOf([widget('t', 'a', 0, 0, 6, 2)], 4, 'tablet'));
    slow.complete();
    await first;
    expect(store.bootstrap()?.grid.breakpoint).toBe('mobile');
    expect(store.widgets()[0].instanceId).toBe('m');
  });

  it('double reset sends only one reset call', async () => {
    const { store, api } = await loaded();
    const gate = new Subject<{ layoutVersion: number }>();
    api.reset.mockReturnValue(gate);
    const a = store.resetToDefault();
    const b = store.resetToDefault();
    gate.next({ layoutVersion: 4 });
    gate.complete();
    await Promise.all([a, b]);
    expect(api.reset).toHaveBeenCalledTimes(1);
  });

  it('save succeeds but trailing reload fails: exits editing, no save-failure toast', async () => {
    const { store, api, notifications } = await loaded();
    api.saveLayout.mockReturnValue(of({ layoutVersion: 4 }));
    store.startEditing();
    store.reorder('i-b', 0);
    api.bootstrap.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    await store.save();
    expect(store.editing()).toBe(false);
    expect(notifications.error).toHaveBeenCalledWith('Saved, but could not reload the dashboard.');
    expect(notifications.error).not.toHaveBeenCalledWith('Could not save the dashboard.');
  });

  it('keeps the saved layout on screen while reloading and after a failed reload', async () => {
    const { store, api } = await loaded();
    api.saveLayout.mockReturnValue(of({ layoutVersion: 4 }));
    store.startEditing();
    store.reorder('i-b', 0);
    const savedLayout = store.draft().map((w) => ({ id: w.instanceId, layout: w.layout }));
    const gate = new Subject<DashboardBootstrap>();
    api.bootstrap.mockReturnValue(gate);
    const pending = store.save();
    await Promise.resolve();
    await Promise.resolve();
    const snapshot = () => store.widgets().map((w) => ({ id: w.instanceId, layout: w.layout }));
    expect(store.editing()).toBe(false);
    expect(snapshot()).toEqual(savedLayout);
    gate.error(new HttpErrorResponse({ status: 500 }));
    await pending;
    expect(snapshot()).toEqual(savedLayout);
    expect(store.bootstrap()?.layoutVersion).toBe(4);
  });

  it('a stale refresh failure does not set error after a newer refresh succeeded', async () => {
    const { store, api } = await loaded();
    const slow = new Subject<DashboardBootstrap>();
    api.bootstrap
      .mockReturnValueOnce(slow)
      .mockReturnValueOnce(of(bootstrapOf([widget('m', 'a', 0, 0, 4, 2)], 5, 'mobile')));
    const first = store.setBreakpoint('tablet');
    await store.setBreakpoint('mobile');
    slow.error(new HttpErrorResponse({ status: 500 }));
    await first;
    expect(store.error()).toBeNull();
    expect(store.bootstrap()?.grid.breakpoint).toBe('mobile');
  });

  it('a breakpoint refresh landing after editing started does not move the draft to the new breakpoint', async () => {
    const { store, api } = await loaded();
    const slow = new Subject<DashboardBootstrap>();
    api.bootstrap.mockReturnValueOnce(slow);
    const crossing = store.setBreakpoint('tablet');
    store.startEditing(); // user clicks Customize before the tablet bootstrap returns
    store.reorder('i-b', 0);
    slow.next(
      bootstrapOf([widget('i-a', 'a', 0, 0, 6, 2), widget('i-b', 'b', 0, 2, 6, 2)], 8, 'tablet'),
    );
    slow.complete();
    await crossing;

    expect(store.editing()).toBe(true);
    expect(store.bootstrap()?.grid.breakpoint).toBe('desktop');
    expect(store.bootstrap()?.layoutVersion).toBe(3);

    api.saveLayout.mockReturnValue(of({ layoutVersion: 4 }));
    api.bootstrap.mockReturnValue(of(bootstrapOf([widget('i-a', 'a', 0, 0, 6, 2)], 4, 'tablet')));
    await store.save();
    expect(api.saveLayout).toHaveBeenCalledTimes(1);
    expect(api.saveLayout.mock.calls[0][1]).toBe('desktop');
    expect(api.saveLayout.mock.calls[0][2]).toBe(3);
    // after the save the page re-bootstraps at the real (tablet) breakpoint
    expect(api.bootstrap).toHaveBeenLastCalledWith('dash-1', 'tablet');
    expect(store.bootstrap()?.grid.breakpoint).toBe('tablet');
  });

  it('a reload (My Team "Try again") while editing does not replace the bootstrap under the draft', async () => {
    const { store, api } = await loaded();
    store.startEditing();
    store.reorder('i-b', 0);
    api.listMine.mockClear();
    api.bootstrap.mockReturnValue(of(bootstrapOf([widget('i-a', 'a', 0, 0)], 9)));
    await store.load('my-work');
    expect(store.editing()).toBe(true);
    expect(store.bootstrap()?.layoutVersion).toBe(3);
    expect(store.draft().map((w) => w.instanceId)).toEqual(['i-a', 'i-b']);

    api.saveLayout.mockReturnValue(of({ layoutVersion: 4 }));
    await store.save();
    expect(api.saveLayout.mock.calls[0][1]).toBe('desktop');
    expect(api.saveLayout.mock.calls[0][2]).toBe(3);
  });

  it('a refresh skipped while editing is applied when editing is cancelled', async () => {
    const { store, api } = await loaded();
    const slow = new Subject<DashboardBootstrap>();
    api.bootstrap.mockReturnValueOnce(slow);
    const pending = store.load('my-work');
    store.startEditing();
    slow.next(bootstrapOf([widget('i-a', 'a', 0, 0)], 9));
    slow.complete();
    await pending;
    expect(store.bootstrap()?.layoutVersion).toBe(3);
    api.bootstrap.mockReturnValue(of(bootstrapOf([widget('i-a', 'a', 0, 0)], 9)));
    await store.cancel();
    expect(store.bootstrap()?.layoutVersion).toBe(9);
  });

  it('moving a widget down one row (keyboard ArrowDown) swaps it with the neighbour below', async () => {
    const { store } = await loaded([
      widget('i-a', 'a', 0, 0, 12, 2),
      widget('i-b', 'b', 0, 2, 12, 3),
    ]);
    store.startEditing();
    store.reorder('i-a', 1);
    expect(store.draft().map((w) => [w.instanceId, w.layout.y])).toEqual([
      ['i-a', 3],
      ['i-b', 0],
    ]);
  });

  it('validation errors are shown as plain messages, not raw codes', async () => {
    const { store, api, notifications } = await loaded();
    api.saveLayout.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              title: 'Unprocessable Entity',
              detail: 'OVERLAP,SIZE_NOT_ALLOWED',
              code: 'OVERLAP',
              codes: ['OVERLAP', 'SIZE_NOT_ALLOWED'],
            },
          }),
      ),
    );
    store.startEditing();
    store.reorder('i-b', 0);
    await store.save();
    const message = store.error()!;
    expect(message).not.toMatch(/OVERLAP|SIZE_NOT_ALLOWED|Unprocessable/);
    expect(message).toBe(
      "Could not save the dashboard: some widgets overlap, a widget has a size that isn't allowed.",
    );
    expect(notifications.error).toHaveBeenCalledWith(message);
  });

  it('an unknown code or a bare status title falls back to the plain message', async () => {
    const { store, api } = await loaded();
    api.saveLayout.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              title: 'Unprocessable Entity',
              detail: 'SOMETHING_NEW',
              code: 'SOMETHING_NEW',
              codes: ['SOMETHING_NEW'],
            },
          }),
      ),
    );
    store.startEditing();
    store.reorder('i-b', 0);
    await store.save();
    expect(store.error()).toBe('Could not save the dashboard.');
    api.saveLayout.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { title: 'Forbidden' } })),
    );
    await store.save();
    expect(store.error()).toBe('Could not save the dashboard.');
  });

  it('LAYOUT_SET_MISMATCH (widgets changed during the edit) reloads and exits editing like a conflict', async () => {
    const { store, api, notifications } = await loaded();
    api.saveLayout.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              detail: 'LAYOUT_SET_MISMATCH',
              code: 'LAYOUT_SET_MISMATCH',
              codes: ['LAYOUT_SET_MISMATCH'],
            },
          }),
      ),
    );
    store.startEditing();
    store.reorder('i-b', 0);
    await store.save();
    expect(notifications.warning).toHaveBeenCalledWith(
      'Your available widgets changed — reloaded.',
    );
    expect(notifications.error).not.toHaveBeenCalled();
    expect(store.editing()).toBe(false);
    expect(store.error()).toBeNull();
    expect(api.bootstrap).toHaveBeenCalledTimes(2);
  });

  it('draft edits are ignored while saving', async () => {
    const { store } = await loaded();
    store.startEditing();
    const before = store.draft();
    store.saving.set(true);
    store.add('c');
    store.remove('i-a');
    store.reorder('i-b', 0);
    store.resize('i-a', 4, 3);
    expect(store.draft()).toBe(before);
  });

  it('load failure sets error', async () => {
    const { store, api } = setup();
    api.listMine.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    await store.load('my-work');
    expect(store.error()).not.toBeNull();
    expect(store.bootstrap()).toBeNull();
  });

  it('hidden widgets are not shown or offered, but stay in the saved set', async () => {
    const { store, api } = await loaded([
      widget('i-a', 'a', 0, 0),
      widget('i-t', 'my-tasks', 0, 2),
      widget('i-w', 'work-pattern', 0, 4),
    ]);
    expect(store.visibleWidgets().map((w) => w.instanceId)).toEqual(['i-a']);

    store.serverAvailable.set([
      ...availableList,
      {
        key: 'wellbeing',
        title: 'Wellbeing',
        description: '',
        size,
        defaultW: 3,
        defaultH: 3,
        placed: false,
      },
    ]);
    expect(store.available().map((a) => a.key)).not.toContain('wellbeing');

    api.saveLayout.mockReturnValue(of({ layoutVersion: 4 }));
    store.startEditing();
    store.reorder('i-a', 1);
    await store.save();
    const items = api.saveLayout.mock.calls[0][3] as { instanceId: string }[];
    expect(items.map((i) => i.instanceId).sort()).toEqual(['i-a', 'i-t', 'i-w']);
  });
});
