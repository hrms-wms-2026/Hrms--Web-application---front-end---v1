import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NotificationNavigationService } from '../services/notification-navigation.service';
import { NotificationsStore } from '../state/notifications.store';
import { NotificationOpenerService } from './notification-opener.service';

describe('NotificationOpenerService', () => {
  function setup(navigate = vi.fn().mockResolvedValue(undefined)) {
    const saved = {
      id: 'n-1',
      templateCode: 'x',
      destinationKey: 'attendance_correction_approval',
    };
    const markRead = vi.fn().mockResolvedValue(undefined);
    const loadMine = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'notifications/open',
            loadChildren: () =>
              import('./open-notification.routes').then((m) => m.OPEN_NOTIFICATION_ROUTES),
          },
          { path: 'dashboard', children: [] },
          { path: 'inbox', children: [] },
        ]),
        { provide: NotificationsStore, useValue: { loadMine, markRead, items: () => [saved] } },
        { provide: NotificationNavigationService, useValue: { navigate } },
      ],
    });
    return { navigate, markRead, loadMine, saved };
  }

  it('opens the saved notification, which knows its destination, and marks it read', async () => {
    const { navigate, markRead, saved } = setup();
    await TestBed.inject(NotificationOpenerService).open({
      id: 'n-1',
      eventKey: 'x',
      relatedEntityType: null,
      relatedEntityId: null,
    });
    expect(markRead).toHaveBeenCalledWith('n-1');
    expect(navigate).toHaveBeenCalledWith(saved);
  });

  it('opens a chat message popup of the closed app without a saved notification', async () => {
    const { navigate, loadMine } = setup();
    await TestBed.inject(Router).navigateByUrl(
      '/notifications/open?eventKey=conversation_message_received&relatedEntityType=inbox:direct:direct&relatedEntityId=e-1',
    );
    expect(loadMine).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        templateCode: 'conversation_message_received',
        relatedEntityType: 'inbox:direct:direct',
        relatedEntityId: 'e-1',
      }),
    );
    // Nothing navigated, so the address falls back to the dashboard.
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it('lands on the page of the notification', async () => {
    setup(vi.fn(() => TestBed.inject(Router).navigateByUrl('/inbox')));
    await TestBed.inject(Router).navigateByUrl('/notifications/open?notificationId=n-1');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/inbox'));
  });
});
