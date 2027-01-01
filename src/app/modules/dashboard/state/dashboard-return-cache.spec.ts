import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthStore } from '../../../core/auth/state/auth.store';
import { ServerChangesService } from '../../../core/state/server-changes.service';
import { DashboardManifest } from '../models/dashboard-layout.model';
import { DashboardReturnCache, RETURN_CACHE_MAX_AGE_MS } from './dashboard-return-cache';

function manifest(key: 'my-work' | 'my-team' = 'my-work'): DashboardManifest {
  const widget = (instanceId: string, widgetKey: string) => ({
    instanceId,
    widgetKey,
    title: widgetKey,
    layout: { x: 0, y: 0, w: 4, h: 2 },
    size: { minW: 1, minH: 1, maxW: 12, maxH: 6 },
    dataSource: 'server' as const,
  });
  return {
    id: 'd1',
    key,
    title: 'x',
    layoutVersion: 1,
    manifestVersion: 'm1',
    grid: { breakpoint: 'desktop', columns: 12, rowHeight: 96, gap: 12 },
    widgets: [
      widget('week', 'today-total-time'),
      widget('projects', 'active-projects'),
      widget('glance', 'today-at-a-glance'),
      widget('actions', 'action-center'),
      widget('inbox', 'notifications'),
    ],
    hasAllowedGatedWidgets: true,
    capabilitiesUnavailable: false,
  };
}

const payload = { data: { hours: 3 }, fetchedAt: '2026-12-24T08:00:00Z' };

describe('DashboardReturnCache', () => {
  let cache: DashboardReturnCache;
  let changes: ServerChangesService;
  let auth: {
    authenticated: ReturnType<typeof signal<boolean>>;
    email: ReturnType<typeof signal<string | null>>;
    workspaceSlug: ReturnType<typeof signal<string | null>>;
    employeeId: ReturnType<typeof signal<string | null>>;
    managesPeople: ReturnType<typeof signal<boolean>>;
    permissions: ReturnType<typeof signal<string[]>>;
    activeModules: ReturnType<typeof signal<string[]>>;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    auth = {
      authenticated: signal(true),
      email: signal<string | null>('a@example.test'),
      workspaceSlug: signal<string | null>('acme'),
      employeeId: signal<string | null>('emp-1'),
      managesPeople: signal(false),
      permissions: signal(['tasks:read']),
      activeModules: signal(['work']),
    };
    TestBed.configureTestingModule({ providers: [{ provide: AuthStore, useValue: auth }] });
    cache = TestBed.inject(DashboardReturnCache);
    changes = TestBed.inject(ServerChangesService);
  });

  afterEach(() => vi.useRealTimers());

  function fill(): void {
    cache.storeManifest('desktop', manifest(), cache.stamp());
    cache.storeWidgetData('week', payload, cache.stamp());
    cache.storeWidgetData('projects', payload, cache.stamp());
  }

  it('gives back the layout and the two allowed cards', () => {
    fill();
    expect(cache.manifest('my-work', 'desktop')?.id).toBe('d1');
    expect(cache.widgetData('week')).toEqual(payload);
    expect(cache.widgetData('projects')).toEqual(payload);
  });

  it.each(['glance', 'actions', 'inbox'])(
    'never keeps the clock, approvals or notifications (%s)',
    (id) => {
      fill();
      cache.storeWidgetData(id, payload, cache.stamp());
      expect(cache.widgetData(id)).toBeNull();
    },
  );

  it('never keeps My Team', () => {
    cache.storeManifest('desktop', manifest('my-team'), cache.stamp());
    expect(cache.manifest('my-team', 'desktop')).toBeNull();
  });

  it('does not give a layout saved for another screen size', () => {
    fill();
    expect(cache.manifest('my-work', 'mobile')).toBeNull();
  });

  it('gives nothing once five minutes have passed', () => {
    fill();
    vi.advanceTimersByTime(RETURN_CACHE_MAX_AGE_MS - 1);
    expect(cache.widgetData('week')).toEqual(payload);
    vi.advanceTimersByTime(1);
    expect(cache.widgetData('week')).toBeNull();
    expect(cache.manifest('my-work', 'desktop')).toBeNull();
  });

  it('does not make old card data young again when only the layout was refreshed', () => {
    fill();
    vi.advanceTimersByTime(RETURN_CACHE_MAX_AGE_MS - 1);
    cache.storeManifest('desktop', manifest(), cache.stamp());
    vi.advanceTimersByTime(1);
    expect(cache.manifest('my-work', 'desktop')).not.toBeNull();
    expect(cache.widgetData('week')).toBeNull();
  });

  it('drops card data but keeps the layout when the user changes a task or project', () => {
    fill();
    changes.markData();
    expect(cache.widgetData('week')).toBeNull();
    expect(cache.widgetData('projects')).toBeNull();
    expect(cache.manifest('my-work', 'desktop')).not.toBeNull();
  });

  it('refuses an answer that was asked for before a change', () => {
    fill();
    const before = cache.stamp();
    changes.markData();
    cache.storeWidgetData('week', payload, before);
    expect(cache.widgetData('week')).toBeNull();
  });

  it('drops everything when the company or the saved layout changes', () => {
    fill();
    changes.markContext();
    expect(cache.manifest('my-work', 'desktop')).toBeNull();
    expect(cache.widgetData('week')).toBeNull();
  });

  it('refuses a layout that was asked for before the company changed', () => {
    const before = cache.stamp();
    changes.markContext();
    cache.storeManifest('desktop', manifest(), before);
    expect(cache.manifest('my-work', 'desktop')).toBeNull();
  });

  it.each([
    ['another user', () => auth.email.set('b@example.test')],
    ['another workspace', () => auth.workspaceSlug.set('other')],
    ['changed permissions', () => auth.permissions.set([])],
  ])('gives nothing to %s', (_name, change) => {
    fill();
    change();
    expect(cache.manifest('my-work', 'desktop')).toBeNull();
    expect(cache.widgetData('week')).toBeNull();
  });

  it('frees the memory at sign-out, so signing in again as the same user starts empty', () => {
    fill();
    TestBed.tick();
    auth.authenticated.set(false);
    auth.email.set(null);
    TestBed.tick();
    auth.authenticated.set(true);
    auth.email.set('a@example.test');
    expect(cache.manifest('my-work', 'desktop')).toBeNull();
  });
});
