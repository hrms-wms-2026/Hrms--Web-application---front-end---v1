import { Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { AuthStore } from '../../../core/auth/state/auth.store';
import { ServerChangesService } from '../../../core/state/server-changes.service';
import { Breakpoint, DashboardKey, DashboardManifest } from '../models/dashboard-layout.model';

/** Older copies are never shown. */
export const RETURN_CACHE_MAX_AGE_MS = 5 * 60_000;

/** Only My Work comes back from memory; My Team always loads fresh. */
const CACHED_DASHBOARD: DashboardKey = 'my-work';

/**
 * The only cards whose data is kept. Never add one where an old value misleads: clock and break status, approvals
 * (Action Center), inbox or notification counts.
 */
const CACHED_WIDGET_KEYS: ReadonlySet<string> = new Set(['today-total-time', 'active-projects']);

/** The change counters at the moment a request was sent; proves the answer is still valid when it is stored. */
export interface ReturnCacheStamp {
  readonly data: number;
  readonly context: number;
}

export interface CachedWidgetData {
  readonly data: unknown;
  readonly fetchedAt: string | null;
}

interface StoredWidget extends CachedWidgetData {
  readonly storedAt: number;
  readonly stamp: ReturnCacheStamp;
}

interface StoredDashboard {
  readonly breakpoint: Breakpoint;
  readonly manifest: DashboardManifest;
  readonly storedAt: number;
  readonly context: number;
  readonly owner: string;
  readonly widgets: Map<string, StoredWidget>;
}

/**
 * Remembers the last My Work dashboard so coming back to it shows something at once while it is refreshed.
 * It lives in this tab's memory only: a page reload empties it, and nothing is written to browser storage.
 * It is dropped when the user, their permissions or the company change, and a card's data when the user changes data.
 */
@Injectable({ providedIn: 'root' })
export class DashboardReturnCache {
  private readonly injector = inject(Injector);
  private readonly changes = inject(ServerChangesService);
  private entry: StoredDashboard | null = null;
  private watchingOwner = false;

  /** Take one before sending a request and hand it back with the answer. */
  stamp(): ReturnCacheStamp {
    return { data: this.changes.data, context: this.changes.context };
  }

  manifest(key: DashboardKey, breakpoint: Breakpoint): DashboardManifest | null {
    const entry = this.validEntry();
    return entry?.manifest.key === key && entry.breakpoint === breakpoint ? entry.manifest : null;
  }

  widgetData(instanceId: string): CachedWidgetData | null {
    const stored = this.validEntry()?.widgets.get(instanceId);
    if (!stored || this.expired(stored.storedAt) || stored.stamp.data !== this.changes.data) {
      return null;
    }
    return { data: stored.data, fetchedAt: stored.fetchedAt };
  }

  storeManifest(
    breakpoint: Breakpoint,
    manifest: DashboardManifest,
    stamp: ReturnCacheStamp,
  ): void {
    if (manifest.key !== CACHED_DASHBOARD) return;
    const previous = this.validEntry();
    this.entry = null;
    if (stamp.context !== this.changes.context) return;
    const cacheable = new Set(
      manifest.widgets.filter((w) => CACHED_WIDGET_KEYS.has(w.widgetKey)).map((w) => w.instanceId),
    );
    this.entry = {
      breakpoint,
      manifest,
      storedAt: Date.now(),
      context: stamp.context,
      owner: this.owner(),
      widgets: new Map([...(previous?.widgets ?? [])].filter(([id]) => cacheable.has(id))),
    };
    this.watchOwner();
  }

  /** Does nothing for cards that are not on the short list above. */
  storeWidgetData(instanceId: string, value: CachedWidgetData, stamp: ReturnCacheStamp): void {
    const entry = this.validEntry();
    const widget = entry?.manifest.widgets.find((w) => w.instanceId === instanceId);
    if (!entry || !widget || !CACHED_WIDGET_KEYS.has(widget.widgetKey)) return;
    if (value.data == null || stamp.data !== this.changes.data) {
      entry.widgets.delete(instanceId);
      return;
    }
    entry.widgets.set(instanceId, { ...value, stamp, storedAt: Date.now() });
  }

  clear(): void {
    this.entry = null;
  }

  private validEntry(): StoredDashboard | null {
    const entry = this.entry;
    if (!entry) return null;
    if (
      this.expired(entry.storedAt) ||
      entry.context !== this.changes.context ||
      entry.owner !== this.owner()
    ) {
      this.entry = null;
    }
    return this.entry;
  }

  private expired(storedAt: number): boolean {
    const age = Date.now() - storedAt;
    // A negative age means the computer's clock was moved back: the real age is unknown.
    return age < 0 || age >= RETURN_CACHE_MAX_AGE_MS;
  }

  /** Who the copy belongs to. Permissions and modules are part of it because they decide which cards exist. */
  private owner(): string {
    const auth = this.injector.get(AuthStore);
    return untracked(() => this.describeOwner(auth));
  }

  private describeOwner(auth: InstanceType<typeof AuthStore>): string {
    return JSON.stringify([
      auth.authenticated(),
      auth.email(),
      auth.workspaceSlug(),
      auth.employeeId(),
      auth.managesPeople(),
      auth.permissions(),
      auth.activeModules(),
    ]);
  }

  /** Frees the copy as soon as the user signs out, instead of keeping it in memory until the next read. */
  private watchOwner(): void {
    if (this.watchingOwner) return;
    this.watchingOwner = true;
    const auth = this.injector.get(AuthStore);
    effect(
      () => {
        const owner = this.describeOwner(auth);
        if (this.entry && this.entry.owner !== owner) this.entry = null;
      },
      { injector: this.injector },
    );
  }
}
