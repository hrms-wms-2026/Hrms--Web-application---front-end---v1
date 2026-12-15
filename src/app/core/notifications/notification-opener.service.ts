import { Injectable, inject } from '@angular/core';
import { NotificationNavigationService } from '../services/notification-navigation.service';
import { NotificationsStore } from '../state/notifications.store';

export interface OpenedNotification {
  /** Null for an alert without a saved notification, such as a chat message. */
  readonly id: string | null;
  readonly eventKey: string;
  readonly title?: string;
  readonly body?: string;
  readonly relatedEntityType: string | null;
  readonly relatedEntityId: string | null;
  readonly createdAt?: string;
}

/** Opens what a popup is about and marks its notification as read. */
@Injectable({ providedIn: 'root' })
export class NotificationOpenerService {
  private readonly notifications = inject(NotificationsStore);
  private readonly navigation = inject(NotificationNavigationService);

  async open(opened: OpenedNotification): Promise<void> {
    const { id } = opened;
    if (id) {
      // The saved notification also says where an approver should land; the alert does not.
      await this.notifications.loadMine();
      await this.notifications.markRead(id);
    }
    const saved = id ? this.notifications.items().find((n) => n.id === id) : undefined;
    await this.navigation.navigate(
      saved ?? {
        id: id ?? '',
        templateCode: opened.eventKey,
        title: opened.title ?? '',
        body: opened.body ?? '',
        relatedEntityType: opened.relatedEntityType,
        relatedEntityId: opened.relatedEntityId,
        isRead: false,
        readAt: null,
        createdAt: opened.createdAt ? new Date(opened.createdAt) : new Date(),
      },
    );
  }
}
