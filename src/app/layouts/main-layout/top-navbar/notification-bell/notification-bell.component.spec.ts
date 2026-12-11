import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { InboxRealtimeService } from '../../../../core/realtime/inbox-realtime.service';
import { NotificationItem } from '../../../../core/services/notification-api.service';
import { NotificationNavigationService } from '../../../../core/services/notification-navigation.service';
import { InitialRouteReadyService } from '../../../../core/startup/initial-route-ready.service';
import { NotificationsStore } from '../../../../core/state/notifications.store';
import { TrayPresenceStore } from '../../../../core/tray-presence/state/tray-presence.store';
import { NotificationBellComponent } from './notification-bell.component';

describe('NotificationBellComponent', () => {
  let notificationsChanged$: Subject<Record<string, never>>;
  let reconnected$: Subject<void>;

  beforeEach(() => {
    notificationsChanged$ = new Subject<Record<string, never>>();
    reconnected$ = new Subject<void>();
  });

  function notification(id = 'n1'): NotificationItem {
    return {
      id,
      templateCode: 'work_task_assigned',
      title: 'Task assigned',
      body: 'You were assigned a task.',
      relatedEntityType: 'task',
      relatedEntityId: 't1',
      isRead: false,
      readAt: null,
      createdAt: new Date(),
    };
  }

  function setup(
    options: {
      items?: readonly NotificationItem[];
      unreadCount?: number;
      workspaceReady?: boolean;
    } = {},
  ) {
    const items = options.items ?? [];
    const store = {
      unreadCount: () => options.unreadCount ?? 0,
      items: () => items,
      refreshUnreadCount: vi.fn().mockResolvedValue(undefined),
      loadMine: vi.fn().mockResolvedValue(undefined),
      markRead: vi.fn().mockResolvedValue(undefined),
      markAllRead: vi.fn().mockResolvedValue(undefined),
    };
    const navigate = vi.fn().mockResolvedValue(true);
    const notificationNavigate = vi.fn().mockResolvedValue(undefined);
    const workspaceReady = options.workspaceReady ?? true;

    TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [
        { provide: NotificationsStore, useValue: store },
        {
          provide: InitialRouteReadyService,
          useValue: { runNonCritical: (task: () => void) => task() },
        },
        { provide: Router, useValue: { navigate } },
        { provide: NotificationNavigationService, useValue: { navigate: notificationNavigate } },
        { provide: AuthStore, useValue: { authenticated: () => true, activeModules: () => [] } },
        { provide: PermissionService, useValue: { hasModule: () => !workspaceReady } },
        {
          provide: TrayPresenceStore,
          useValue: { canRenderProtectedContent: () => workspaceReady },
        },
        {
          provide: InboxRealtimeService,
          useValue: { notificationsChanged$, reconnected$, connected: signal(true) },
        },
      ],
    });

    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
    return { fixture, store, navigate, notificationNavigate };
  }

  it('loads notifications on open without marking them all read', async () => {
    const { fixture, store } = setup({ unreadCount: 3 });
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('[data-testid="notification-badge"]')?.textContent.trim(),
    ).toBe('3');
    fixture.nativeElement.querySelector('[data-testid="notification-bell"]').click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(store.loadMine).toHaveBeenCalledOnce();
    expect(store.markAllRead).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('[data-testid="notification-dropdown"]'),
    ).toBeTruthy();
    const panel = fixture.nativeElement.querySelector('.app-popover__panel');
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(getComputedStyle(panel).padding).toBe('0px');
    expect(panel.querySelectorAll('[role="dialog"]')).toHaveLength(0);
  });

  it('marks all notifications read only from the explicit footer action', async () => {
    const { fixture, store } = setup({ items: [notification()], unreadCount: 1 });
    fixture.nativeElement.querySelector('[data-testid="notification-bell"]').click();
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.nativeElement.querySelector('[data-testid="notification-mark-all"]').click();
    await fixture.whenStable();

    expect(store.markAllRead).toHaveBeenCalledOnce();
  });

  it('closes the drawer from its close action', async () => {
    const { fixture } = setup();
    fixture.nativeElement.querySelector('[data-testid="notification-bell"]').click();
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.nativeElement.querySelector('[data-testid="notification-close"]').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="notification-dropdown"]')).toBeNull();
  });

  it('opens notification settings and the Inbox from drawer actions', async () => {
    const { fixture, navigate } = setup();
    fixture.nativeElement.querySelector('[data-testid="notification-bell"]').click();
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.nativeElement.querySelector('[data-testid="notification-settings"]').click();
    expect(navigate).toHaveBeenLastCalledWith(['/settings/notifications']);

    fixture.nativeElement.querySelector('[data-testid="notification-bell"]').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('[data-testid="notification-view-all"]').click();
    expect(navigate).toHaveBeenLastCalledWith(['/inbox']);
  });

  it('marks one notification read, closes, and delegates destination navigation', async () => {
    const item = notification();
    const { fixture, store, notificationNavigate } = setup({ items: [item], unreadCount: 1 });
    fixture.nativeElement.querySelector('[data-testid="notification-bell"]').click();
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.nativeElement.querySelector('[data-testid="notification-item"]').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(store.markRead).toHaveBeenCalledWith(item.id);
    expect(notificationNavigate).toHaveBeenCalledWith(item);
    expect(fixture.nativeElement.querySelector('[data-testid="notification-dropdown"]')).toBeNull();
  });

  it('refreshes unread count for realtime changes and reconnects', () => {
    const { store } = setup();
    const before = store.refreshUnreadCount.mock.calls.length;

    notificationsChanged$.next({});
    reconnected$.next();

    expect(store.refreshUnreadCount.mock.calls.length).toBe(before + 2);
  });

  it('does not poll while the tray activation gate blocks the workspace', async () => {
    const { store } = setup({ workspaceReady: false });
    await Promise.resolve();

    expect(store.refreshUnreadCount).not.toHaveBeenCalled();
  });

  it('pauses polling while hidden and refreshes when visible again', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const { store } = setup();
      const atStart = store.refreshUnreadCount.mock.calls.length;

      vi.advanceTimersByTime(60_000);
      expect(store.refreshUnreadCount.mock.calls.length).toBe(atStart + 1);

      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(5 * 60_000);
      expect(store.refreshUnreadCount.mock.calls.length).toBe(atStart + 1);

      Reflect.deleteProperty(document, 'visibilityState');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(store.refreshUnreadCount.mock.calls.length).toBe(atStart + 2);
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });
});
