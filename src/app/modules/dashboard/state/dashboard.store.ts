import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { Observable, Subject, firstValueFrom, takeUntil } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { NotificationService } from '../../../core/services/notification.service';
import { DashboardLayoutApiService } from '../data-access/dashboard-layout-api.service';
import { clampSize, pack, readingOrder } from '../grid/grid-math';
import {
  AvailableWidget,
  BootstrapWidget,
  Breakpoint,
  DashboardBootstrap,
  DashboardManifest,
  DashboardKey,
  GridRect,
  ManifestWidget,
  WidgetDataState,
  readLayoutProblem,
} from '../models/dashboard-layout.model';
import { OFF_GRID_WIDGET_KEYS } from '../widgets/widget-registry';
import { DashboardReturnCache } from './dashboard-return-cache';
import {
  DashboardPerformanceMarks,
  markDashboard,
  measureDashboard,
} from '../performance/dashboard-performance';

const CONFLICT_MESSAGE = 'Your dashboard changed in another tab or device — reloaded.';
const SET_MISMATCH_MESSAGE = 'Your available widgets changed — reloaded.';
const LAYOUT_SET_MISMATCH = 'LAYOUT_SET_MISMATCH';

/** Plain-language reasons for the backend's machine-readable layout error codes. */
const CODE_REASONS: Record<string, string | undefined> = {
  OVERLAP: 'some widgets overlap',
  SIZE_NOT_ALLOWED: "a widget has a size that isn't allowed",
  OUT_OF_BOUNDS: 'a widget is outside the grid',
  UNKNOWN_WIDGET: 'a widget is no longer available',
  DUPLICATE_WIDGET: 'a widget appears more than once',
  WIDGET_ALREADY_PLACED: 'that widget is already on your dashboard',
};
const NEW_PREFIX = 'new:';

export type DashboardLoadPhase =
  'idle' | 'manifestLoading' | 'manifestReady' | 'dataLoading' | 'ready';
type DataRetention = 'auto' | 'preserve' | 'invalidate';

export const DASHBOARD_MANIFEST_LOADING = new InjectionToken<boolean>(
  'DASHBOARD_MANIFEST_LOADING',
  {
    providedIn: 'root',
    factory: () => environment.dashboardManifestLoading,
  },
);

type WidgetContent = Pick<BootstrapWidget, 'dataState' | 'data'>;

/** A widget's content before its data request has answered. */
function initialContent(source: ManifestWidget['dataSource']): WidgetContent {
  const state: Pick<WidgetDataState, 'status' | 'error'> =
    source === 'server'
      ? { status: 'loading', error: null }
      : source === 'client'
        ? { status: 'client', error: null }
        : { status: 'error', error: 'UNSUPPORTED_WIDGET' };
  return { dataState: { ...state, fetchedAt: null }, data: null };
}

/** A widget whose request failed. A remembered copy stays, still marked, so its frame can say it is not current. */
function failedContent(item: BootstrapWidget): BootstrapWidget {
  return {
    ...item,
    dataState: item.dataState.cached
      ? { ...item.dataState, status: 'error', error: 'REFRESH_FAILED' }
      : { status: 'error', fetchedAt: null, error: 'REFRESH_FAILED' },
  };
}

function toBootstrap(
  manifest: DashboardManifest,
  contentOf: (widget: ManifestWidget) => WidgetContent,
): DashboardBootstrap {
  return {
    id: manifest.id,
    key: manifest.key,
    title: manifest.title,
    layoutVersion: manifest.layoutVersion,
    grid: manifest.grid,
    widgets: manifest.widgets.map((widget) => {
      const { dataState, data } = contentOf(widget);
      return {
        instanceId: widget.instanceId,
        widgetKey: widget.widgetKey,
        title: widget.title,
        layout: widget.layout,
        size: widget.size,
        dataState,
        data,
      };
    }),
    hasAllowedGatedWidgets: manifest.hasAllowedGatedWidgets,
    capabilitiesUnavailable: manifest.capabilitiesUnavailable,
  };
}

interface Item {
  id: string;
  rect: GridRect;
  widget: BootstrapWidget;
}

const toItems = (widgets: BootstrapWidget[]): Item[] =>
  widgets.map((w) => ({ id: w.instanceId, rect: w.layout, widget: w }));
const fromItems = (items: Item[]): BootstrapWidget[] =>
  items.map((i) => ({ ...i.widget, layout: i.rect }));
const sameRect = (a: GridRect, b: GridRect): boolean =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const isHidden = (i: Item): boolean => OFF_GRID_WIDGET_KEYS.has(i.widget.widgetKey);

/**
 * The draft's packing order: the widgets the grid shows in reading order, then the hidden ones, so an index the grid
 * reports among its visible widgets is the same index here.
 */
const packingOrder = (items: Item[]): Item[] => [
  ...readingOrder(items.filter((i) => !isHidden(i))),
  ...readingOrder(items.filter(isHidden)),
];

/** Packs in the given order (home-screen style) and returns the items in the draft's original order. */
function packKeepingOrder(
  draftOrder: Item[],
  order: Item[],
  cols: number,
  reserved: readonly GridRect[],
): Item[] {
  const byId = new Map(pack(order, cols, reserved).map((i) => [i.id, i]));
  return draftOrder.map((i) => byId.get(i.id) as Item);
}

/**
 * State for one dashboard page. Edits happen on a local draft (no API calls); Save replays the difference against the
 * server (deletes, adds, one layout PUT) and re-bootstraps. Provide it on the page component, not in root.
 */
@Injectable()
export class DashboardStore {
  private readonly api = inject(DashboardLayoutApiService);
  private readonly notifications = inject(NotificationService);
  private readonly manifestLoadingEnabled = inject(DASHBOARD_MANIFEST_LOADING);
  private readonly returnCache = inject(DashboardReturnCache);

  private dashboardId: string | null = null;
  private dashboardKey: DashboardKey | null = null;
  private currentBreakpoint: Breakpoint = 'desktop';
  private refreshSeq = 0;
  private readonly refreshCancelled = new Subject<void>();
  /** The bootstrap the current draft was started from (breakpoint, base version, saved set); null when not editing. */
  private editBase: DashboardBootstrap | null = null;
  /** A refresh was skipped (or its result discarded) while editing; re-bootstrap once editing ends. */
  private staleWhileEditing = false;
  /** The dashboard on screen is the remembered copy; the server has not confirmed its layout yet. */
  private showingRemembered = false;

  readonly bootstrap = signal<DashboardBootstrap | null>(null);
  readonly editing = signal(false);
  readonly draft = signal<BootstrapWidget[]>([]);
  readonly serverAvailable = signal<AvailableWidget[]>([]);
  readonly availablePhase = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private availablePromise: Promise<void> | null = null;
  private availableSeq = 0;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly phase = signal<DashboardLoadPhase>('idle');
  /** Increments only when a newly accepted bootstrap/manifest replaces the current dashboard generation. */
  readonly acceptedLoadRevision = signal(0);
  /** The grid cells the pinned Quick Actions card holds (top-right); every other widget packs around them. */
  readonly reserved = signal<GridRect | null>(null);
  private readonly reservedRects = computed<GridRect[]>(() => {
    const r = this.reserved();
    return r ? [r] : [];
  });

  /** Draft geometry/membership while editing, overlaid with the latest settled data for persisted widgets. */
  readonly widgets = computed<BootstrapWidget[]>(() => {
    const saved = this.bootstrap()?.widgets ?? [];
    if (!this.editing()) return saved;
    const latestById = new Map(saved.map((widget) => [widget.instanceId, widget]));
    return this.draft().map((widget) => {
      const latest = latestById.get(widget.instanceId);
      return latest ? { ...widget, dataState: latest.dataState, data: latest.data } : widget;
    });
  });

  /**
   * The widgets the grid renders: hidden and pinned widgets are left out. Outside editing the rest are packed the way
   * Customize packs them, around the pinned Quick Actions corner: a saved layout made for another corner size never
   * overlaps the card or leaves a hole where the old Quick Actions cell was.
   */
  readonly visibleWidgets = computed<BootstrapWidget[]>(() => {
    const visible = this.widgets().filter((w) => !OFF_GRID_WIDGET_KEYS.has(w.widgetKey));
    const boot = this.bootstrap();
    if (this.editing() || !boot) return visible;
    const items = toItems(visible);
    return fromItems(
      packKeepingOrder(items, readingOrder(items), boot.grid.columns, this.reservedRects()),
    );
  });

  /** Catalog entries not currently on the board (placed ones removed in the draft count as available again). */
  readonly available = computed<AvailableWidget[]>(() => {
    const onBoard = new Set(this.widgets().map((w) => w.widgetKey));
    return this.serverAvailable().filter(
      (a) => !onBoard.has(a.key) && !OFF_GRID_WIDGET_KEYS.has(a.key),
    );
  });

  async load(key: DashboardKey, provisionalBreakpoint?: Breakpoint): Promise<void> {
    if (this.editing()) {
      // Never replace the bootstrap a draft is based on; reload once editing ends.
      this.staleWhileEditing = true;
      return;
    }
    this.error.set(null);
    this.dashboardKey = key;
    if (provisionalBreakpoint) this.currentBreakpoint = provisionalBreakpoint;
    try {
      if (this.manifestLoadingEnabled) {
        this.dashboardId = null;
        await this.refresh(true, 'auto');
        return;
      }
      const summaries = await firstValueFrom(this.api.listMine());
      const found = summaries.find((s) => s.key === key);
      if (!found) {
        throw new Error(`Dashboard '${key}' not found.`);
      }
      this.dashboardId = found.id;
      await this.refresh();
    } catch (err) {
      this.phase.set('idle');
      this.fail(err, 'Could not load the dashboard.');
    }
  }

  /** Fed by the shell. Re-bootstraps when not editing; while editing the current draft is kept. */
  async setBreakpoint(bp: Breakpoint): Promise<void> {
    if (bp === this.currentBreakpoint) {
      return;
    }
    this.currentBreakpoint = bp;
    if (
      (this.dashboardId || (this.manifestLoadingEnabled && this.dashboardKey)) &&
      !this.editing()
    ) {
      try {
        await this.refresh(true, 'preserve');
      } catch (err) {
        this.fail(err, 'Could not load the dashboard.');
      }
    }
  }

  /** Sets the pinned corner (the grid measures it); a draft in progress re-packs around the new size. */
  setReserved(rect: GridRect | null): void {
    const current = this.reserved();
    if (current === rect || (current && rect && sameRect(current, rect))) return;
    this.reserved.set(rect);
    const boot = this.editBase;
    if (!this.editing() || !boot) return;
    const items = toItems(this.draft());
    this.draft.set(
      fromItems(
        packKeepingOrder(items, packingOrder(items), boot.grid.columns, this.reservedRects()),
      ),
    );
  }

  startEditing(): void {
    const boot = this.bootstrap();
    const phase = this.phase();
    const manifestReady = phase === 'manifestReady' || phase === 'dataLoading' || phase === 'ready';
    if (!boot || this.editing() || (this.manifestLoadingEnabled && !manifestReady)) return;
    this.editBase = boot;
    // Customizing works like a phone's home screen: the widgets settle into packed order straight away.
    const items = toItems(boot.widgets.map((w) => ({ ...w, layout: { ...w.layout } })));
    this.draft.set(
      fromItems(
        packKeepingOrder(items, packingOrder(items), boot.grid.columns, this.reservedRects()),
      ),
    );
    this.error.set(null);
    this.editing.set(true);
  }

  async cancel(): Promise<void> {
    this.exitEditing();
    await this.reloadIfBreakpointStale();
  }

  add(key: string): void {
    const def = this.serverAvailable().find((a) => a.key === key);
    const boot = this.editBase;
    if (
      !this.editing() ||
      this.saving() ||
      !def ||
      !boot ||
      this.draft().some((w) => w.widgetKey === key)
    )
      return;
    const cols = boot.grid.columns;
    const base = clampSize({ x: 0, y: 0, w: def.defaultW, h: def.defaultH }, def.size, cols);
    const added: BootstrapWidget = {
      instanceId: NEW_PREFIX + key,
      widgetKey: key,
      title: def.title,
      layout: base,
      size: def.size,
      dataState: { status: 'client', fetchedAt: null, error: null },
      data: null,
    };
    // A new widget joins the end of the order, after every widget already shown.
    const items = toItems(this.draft());
    const order = packingOrder(items);
    const firstHidden = order.findIndex(isHidden);
    const addedItem = toItems([added])[0];
    order.splice(firstHidden < 0 ? order.length : firstHidden, 0, addedItem);
    this.draft.set(
      fromItems(packKeepingOrder([...items, addedItem], order, cols, this.reservedRects())),
    );
  }

  remove(instanceId: string): void {
    if (!this.editing() || this.saving()) return;
    const boot = this.editBase;
    const items = toItems(this.draft().filter((w) => w.instanceId !== instanceId));
    // The rest close the gap, in order.
    this.draft.set(
      fromItems(
        boot
          ? packKeepingOrder(items, packingOrder(items), boot.grid.columns, this.reservedRects())
          : items,
      ),
    );
  }

  /** Moves a widget to position `index` among the shown widgets (reading order); the others make room. */
  reorder(instanceId: string, index: number): void {
    const boot = this.editBase;
    if (!this.editing() || this.saving() || !boot) return;
    const items = toItems(this.draft());
    const order = packingOrder(items);
    const from = order.findIndex((i) => i.id === instanceId);
    if (from < 0 || isHidden(order[from])) return;
    const shown = order.filter((i) => !isHidden(i)).length;
    const [moving] = order.splice(from, 1);
    order.splice(Math.min(Math.max(0, Math.round(index)), shown - 1), 0, moving);
    this.draft.set(
      fromItems(packKeepingOrder(items, order, boot.grid.columns, this.reservedRects())),
    );
  }

  /** Resizes a widget within its limits; the widgets after it re-pack around the new size. */
  resize(instanceId: string, w: number, h: number): void {
    const boot = this.editBase;
    const target = this.draft().find((d) => d.instanceId === instanceId);
    if (!this.editing() || this.saving() || !boot || !target) return;
    const rect = clampSize({ ...target.layout, w, h }, target.size, boot.grid.columns);
    const items = toItems(
      this.draft().map((d) => (d.instanceId === instanceId ? { ...d, layout: rect } : d)),
    );
    this.draft.set(
      fromItems(
        packKeepingOrder(items, packingOrder(items), boot.grid.columns, this.reservedRects()),
      ),
    );
  }

  async save(): Promise<void> {
    // Always the bootstrap the draft started from, so the PUT targets that breakpoint and version.
    const boot = this.editBase;
    if (!this.editing() || !boot || !this.dashboardId || this.saving()) return;
    const id = this.dashboardId;
    const saved = boot.widgets;
    const draft = this.draft();
    const removed = saved.filter((s) => !draft.some((d) => d.instanceId === s.instanceId));
    const added = draft.filter((d) => d.instanceId.startsWith(NEW_PREFIX));
    const moved = draft.some((d) => {
      const s = saved.find((x) => x.instanceId === d.instanceId);
      return s && !sameRect(s.layout, d.layout);
    });
    if (!removed.length && !added.length && !moved) {
      this.exitEditing();
      await this.reloadIfBreakpointStale();
      return;
    }

    const bp = boot.grid.breakpoint;
    this.saving.set(true);
    this.error.set(null);
    let mutated = false;
    try {
      let version = boot.layoutVersion;
      for (const r of removed) {
        version = (await firstValueFrom(this.api.removeWidget(id, r.instanceId, version)))
          .layoutVersion;
        mutated = true;
      }
      const realIds = new Map<string, string>();
      for (const a of added) {
        const res = await firstValueFrom(
          this.api.addWidget(id, a.widgetKey, version, bp === 'desktop' ? a.layout : undefined),
        );
        version = res.layoutVersion;
        realIds.set(a.instanceId, res.instanceId);
        mutated = true;
      }
      const items = draft.map((d) => ({
        instanceId: realIds.get(d.instanceId) ?? d.instanceId,
        ...d.layout,
      }));
      const put = await firstValueFrom(this.api.saveLayout(id, bp, version, items));
      // Show the saved layout right away; the reload below only refreshes data and server-side details.
      const committed = draft.map((d) => ({
        ...d,
        instanceId: realIds.get(d.instanceId) ?? d.instanceId,
      }));
      this.bootstrap.update((b) =>
        b ? { ...b, layoutVersion: put.layoutVersion, widgets: committed } : b,
      );
      this.exitEditing();
      await this.reloadAfterSuccess('Saved, but could not reload the dashboard.');
    } catch (err) {
      if (this.isConflict(err) || this.isSetMismatch(err)) {
        // A set mismatch means the allowed widgets changed during the edit (e.g. a capability flicker).
        this.notifications.warning(this.isConflict(err) ? CONFLICT_MESSAGE : SET_MISMATCH_MESSAGE);
        this.exitEditing();
        await this.safeRefresh();
      } else {
        const message = this.messageOf(err, 'Could not save the dashboard.');
        this.error.set(message);
        this.notifications.error(message);
        if (mutated) {
          // Some changes already reached the server, so the draft can no longer be replayed safely.
          this.exitEditing();
          await this.safeRefresh();
        }
      }
    } finally {
      this.saving.set(false);
    }
  }

  async resetToDefault(): Promise<void> {
    const boot = this.bootstrap();
    if (!boot || !this.dashboardId || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.reset(this.dashboardId, boot.layoutVersion));
      this.exitEditing();
      await this.reloadAfterSuccess('Reset, but could not reload the dashboard.');
    } catch (err) {
      if (this.isConflict(err)) {
        this.notifications.warning(CONFLICT_MESSAGE);
        this.exitEditing();
        await this.safeRefresh();
      } else {
        const message = this.messageOf(err, 'Could not reset the dashboard.');
        this.error.set(message);
        this.notifications.error(message);
      }
    } finally {
      this.saving.set(false);
    }
  }

  /** Leaves editing without reloading anything (for page teardown); in-flight refreshes are discarded. */
  dispose(): void {
    this.refreshCancelled.next();
    this.refreshSeq++;
    this.exitEditing();
  }

  private exitEditing(): void {
    this.editing.set(false);
    this.draft.set([]);
    this.editBase = null;
  }

  /** After leaving editing without saving: catch up on a breakpoint change or a refresh skipped while editing. */
  private async reloadIfBreakpointStale(): Promise<void> {
    const breakpointChanged = this.bootstrap()?.grid.breakpoint !== this.currentBreakpoint;
    const stale = this.staleWhileEditing || breakpointChanged;
    if (this.dashboardId && stale) {
      await this.safeRefresh(breakpointChanged ? 'preserve' : 'auto');
    }
  }

  private isConflict(err: unknown): boolean {
    return err instanceof HttpErrorResponse && readLayoutProblem(err).status === 409;
  }

  private isManifestStale(err: unknown): boolean {
    if (!(err instanceof HttpErrorResponse)) return false;
    const problem = readLayoutProblem(err);
    return (
      problem.status === 409 &&
      (problem.code === 'MANIFEST_STALE' || problem.codes.includes('MANIFEST_STALE'))
    );
  }

  private isSetMismatch(err: unknown): boolean {
    return (
      err instanceof HttpErrorResponse && readLayoutProblem(err).codes.includes(LAYOUT_SET_MISMATCH)
    );
  }

  /** The server change already succeeded; a reload failure is reported on its own, not as a save failure. */
  private async reloadAfterSuccess(message: string): Promise<void> {
    try {
      await this.refresh(true, 'preserve');
    } catch {
      this.error.set(message);
      this.notifications.error(message);
    }
  }

  /** Only the most recently started refresh may apply its result; older, slower ones are discarded. */
  private async refresh(
    allowManifestRetry = true,
    retention: DataRetention = 'auto',
  ): Promise<void> {
    this.refreshCancelled.next();
    const token = ++this.refreshSeq;
    const bp = this.currentBreakpoint;
    if (this.manifestLoadingEnabled) {
      // Every manifest load (first load, breakpoint change, save, reset, stale retry) goes by the
      // dashboard key the shell asked for; load() always sets it before the first refresh.
      const key = this.dashboardKey;
      if (!key) {
        throw new Error('Dashboard key is unavailable.');
      }
      const manifestRequest = () => this.api.manifestByKey(key, bp);
      await this.refreshManifest(token, bp, allowManifestRetry, retention, manifestRequest);
      return;
    }
    const id = this.dashboardId!;
    let boot: DashboardBootstrap;
    let available: AvailableWidget[];
    try {
      [boot, available] = await Promise.all([
        firstValueFrom(this.api.bootstrap(id, bp).pipe(takeUntil(this.refreshCancelled))),
        firstValueFrom(this.api.available(id, bp).pipe(takeUntil(this.refreshCancelled))),
      ]);
    } catch (err) {
      if (token !== this.refreshSeq) return; // a newer refresh superseded this one; its failure is irrelevant
      if (this.editing()) {
        this.staleWhileEditing = true; // retried when editing ends
        return;
      }
      throw err;
    }
    if (token !== this.refreshSeq) return;
    if (this.editing()) {
      // Landed after editing started: keep the bootstrap the draft is based on and re-bootstrap after exit.
      this.staleWhileEditing = true;
      return;
    }
    this.staleWhileEditing = false;
    this.bootstrap.set(boot);
    this.acceptedLoadRevision.update((revision) => revision + 1);
    this.serverAvailable.set(available);
    this.availablePhase.set('ready');
    this.phase.set('ready');
  }

  private async refreshManifest(
    token: number,
    bp: Breakpoint,
    allowManifestRetry: boolean,
    retention: DataRetention,
    manifestRequest: () => Observable<DashboardManifest>,
  ): Promise<void> {
    this.phase.set('manifestLoading');
    this.showRemembered(bp);
    markDashboard(DashboardPerformanceMarks.manifestStart);
    const stamp = this.returnCache.stamp();
    let manifest: DashboardManifest;
    try {
      manifest = await firstValueFrom(manifestRequest().pipe(takeUntil(this.refreshCancelled)));
    } catch (err) {
      if (token !== this.refreshSeq) return;
      if (this.editing()) {
        this.staleWhileEditing = true;
        return;
      }
      if (this.showingRemembered) {
        // The layout could not be confirmed (offline, or access was removed): don't pass the old one off as current.
        this.showingRemembered = false;
        this.returnCache.clear();
        this.bootstrap.set(null);
      }
      this.failWaitingWidgets();
      throw err;
    }
    if (token !== this.refreshSeq) return;
    if (this.editing()) {
      this.staleWhileEditing = true;
      return;
    }
    this.showingRemembered = false;
    this.returnCache.storeManifest(bp, manifest, stamp);

    markDashboard(DashboardPerformanceMarks.manifestEnd);
    measureDashboard(
      'dashboard:manifest',
      DashboardPerformanceMarks.manifestStart,
      DashboardPerformanceMarks.manifestEnd,
    );

    this.staleWhileEditing = false;
    this.dashboardId = manifest.id;
    const current = this.bootstrap();
    const currentSet = new Set(
      current?.widgets.map((widget) => `${widget.instanceId}\u0000${widget.widgetKey}`) ?? [],
    );
    const nextSet = new Set(
      manifest.widgets.map((widget) => `${widget.instanceId}\u0000${widget.widgetKey}`),
    );
    const sameWidgetSet =
      currentSet.size === nextSet.size && [...currentSet].every((key) => nextSet.has(key));
    const previous =
      retention === 'preserve' || (retention === 'auto' && sameWidgetSet) ? current : null;
    const boot = toBootstrap(manifest, (widget) => {
      const sameWidget = (item: BootstrapWidget): boolean =>
        item.instanceId === widget.instanceId && item.widgetKey === widget.widgetKey;
      if (widget.dataSource === 'server') {
        // A remembered copy stays on screen, marked as such, but is always fetched again below.
        const shown = current?.widgets.find(sameWidget);
        if (shown?.dataState.cached) {
          return shown.dataState.status === 'loading'
            ? shown
            : {
                dataState: { ...shown.dataState, status: 'loading', error: null },
                data: shown.data,
              };
        }
        const existing = previous?.widgets.find(sameWidget);
        if (
          existing &&
          (existing.dataState.status === 'success' ||
            (existing.dataState.status === 'error' &&
              existing.dataState.error !== 'UNSUPPORTED_WIDGET'))
        ) {
          return existing;
        }
      }
      return initialContent(widget.dataSource);
    });
    this.bootstrap.set(boot);
    this.acceptedLoadRevision.update((revision) => revision + 1);
    this.invalidateAvailable();
    this.phase.set('manifestReady');
    markDashboard(DashboardPerformanceMarks.dataStart);

    const loadingIds = new Set(
      boot.widgets
        .filter((widget) => widget.dataState.status === 'loading')
        .map((widget) => widget.instanceId),
    );
    const serverWidgets = manifest.widgets.filter(
      (widget) => widget.dataSource === 'server' && loadingIds.has(widget.instanceId),
    );
    if (!serverWidgets.length) {
      this.markDataSettled();
      this.markReadyAndPrefetchAvailable();
      return;
    }
    this.phase.set('dataLoading');
    let nextIndex = 0;
    const worker = async (): Promise<void> => {
      while (nextIndex < serverWidgets.length) {
        const widget = serverWidgets[nextIndex++];
        const dataStamp = this.returnCache.stamp();
        try {
          const response = await firstValueFrom(
            this.api
              .widgetData(widget.instanceId, manifest.manifestVersion)
              .pipe(takeUntil(this.refreshCancelled)),
          );
          if (token !== this.refreshSeq) return;
          if (response.status === 'success') {
            this.returnCache.storeWidgetData(
              response.instanceId,
              { data: response.payload, fetchedAt: response.fetchedAt },
              dataStamp,
            );
          }
          this.bootstrap.update((current) =>
            current
              ? {
                  ...current,
                  widgets: current.widgets.map((item) =>
                    item.instanceId === response.instanceId
                      ? response.status === 'error' && item.dataState.cached
                        ? failedContent(item)
                        : {
                            ...item,
                            dataState: {
                              status: response.status,
                              fetchedAt: response.fetchedAt,
                              error: null,
                            },
                            data: response.payload,
                          }
                      : item,
                  ),
                }
              : current,
          );
        } catch (error) {
          if (this.isManifestStale(error)) throw error;
          if (token !== this.refreshSeq) return;
          this.failWidgets((item) => item.instanceId === widget.instanceId);
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(4, serverWidgets.length) }, () => worker()));
    } catch (err) {
      if (token !== this.refreshSeq) return;
      if (this.isManifestStale(err) && allowManifestRetry) {
        await this.refresh(false, 'invalidate');
        return;
      }
      this.failWaitingWidgets();
      throw err;
    }
    if (token === this.refreshSeq) {
      this.markDataSettled();
      this.markReadyAndPrefetchAvailable();
    }
  }

  /** Coming back to the dashboard: put the remembered copy on screen while the server is asked again. */
  private showRemembered(bp: Breakpoint): void {
    if (this.bootstrap() || !this.dashboardKey) return;
    const manifest = this.returnCache.manifest(this.dashboardKey, bp);
    if (!manifest) return;
    this.showingRemembered = true;
    this.bootstrap.set(
      toBootstrap(manifest, (widget) => {
        const copy =
          widget.dataSource === 'server' ? this.returnCache.widgetData(widget.instanceId) : null;
        if (!copy) return initialContent(widget.dataSource);
        return {
          dataState: { status: 'loading', fetchedAt: copy.fetchedAt, error: null, cached: true },
          data: copy.data,
        };
      }),
    );
  }

  /** No request is coming for these any more: let their cards fetch for themselves instead of waiting for ever. */
  private failWaitingWidgets(): void {
    this.failWidgets((item) => item.dataState.status === 'loading');
  }

  private failWidgets(matches: (item: BootstrapWidget) => boolean): void {
    this.bootstrap.update((current) =>
      current
        ? {
            ...current,
            widgets: current.widgets.map((item) => (matches(item) ? failedContent(item) : item)),
          }
        : current,
    );
  }

  async ensureAvailable(): Promise<void> {
    if (this.availablePhase() === 'ready') return;
    if (this.availablePromise) return this.availablePromise;
    const id = this.dashboardId;
    if (!id) return;

    const bp = this.currentBreakpoint;
    const token = this.availableSeq;
    this.availablePhase.set('loading');
    const request = firstValueFrom(this.api.available(id, bp))
      .then((available) => {
        if (token !== this.availableSeq) return;
        this.serverAvailable.set(available);
        this.availablePhase.set('ready');
      })
      .catch(() => {
        if (token !== this.availableSeq) return;
        this.availablePhase.set('error');
      })
      .finally(() => {
        if (token === this.availableSeq) this.availablePromise = null;
      });
    this.availablePromise = request;
    return request;
  }

  private invalidateAvailable(): void {
    this.availableSeq += 1;
    this.availablePromise = null;
    this.serverAvailable.set([]);
    this.availablePhase.set('idle');
  }

  private markReadyAndPrefetchAvailable(): void {
    this.phase.set('ready');
    queueMicrotask(() => {
      if (this.phase() === 'ready' && this.availablePhase() === 'idle') {
        void this.ensureAvailable();
      }
    });
  }

  private markDataSettled(): void {
    markDashboard(DashboardPerformanceMarks.dataSettled);
    measureDashboard(
      'dashboard:data',
      DashboardPerformanceMarks.dataStart,
      DashboardPerformanceMarks.dataSettled,
    );
  }

  private async safeRefresh(retention: DataRetention = 'auto'): Promise<void> {
    try {
      await this.refresh(true, retention);
    } catch (err) {
      this.fail(err, 'Could not reload the dashboard.');
    }
  }

  private fail(err: unknown, fallback: string): void {
    this.error.set(this.messageOf(err, fallback));
  }

  /**
   * A message fit for a toast. Machine-readable codes are mapped to plain reasons (unknown codes fall back);
   * a plain-sentence detail is passed through; bare status titles ("Forbidden") are never shown.
   */
  private messageOf(err: unknown, fallback: string): string {
    if (!(err instanceof HttpErrorResponse)) return fallback;
    const problem = readLayoutProblem(err);
    const codes = problem.codes.length ? problem.codes : problem.code ? [problem.code] : [];
    if (codes.length) {
      const reasons = codes.map((c) => CODE_REASONS[c]);
      if (reasons.some((r) => r === undefined)) return fallback;
      return `${fallback.replace(/\.$/, '')}: ${reasons.join(', ')}.`;
    }
    const body = err.error as { detail?: unknown } | null;
    const detail = body && typeof body === 'object' ? body.detail : null;
    // Plain-language detail (e.g. "Dashboard not found."), never a code-shaped string.
    if (typeof detail === 'string' && detail.trim() && !/^[A-Z][A-Z_,]*$/.test(detail.trim()))
      return detail;
    return fallback;
  }
}
