import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { NotificationOpenerService } from './notification-opener.service';

/** The address a popup of the closed app opens (push-sw.js): it forwards to the page the notification is about. */
const forward: CanActivateFn = async ({ queryParamMap: params }) => {
  const opener = inject(NotificationOpenerService);
  const router = inject(Router);
  await opener.open({
    id: params.get('notificationId'),
    eventKey: params.get('eventKey') ?? '',
    relatedEntityType: params.get('relatedEntityType'),
    relatedEntityId: params.get('relatedEntityId'),
  });
  // Only counts when the notification has no page of its own; otherwise that navigation has replaced this one.
  return router.createUrlTree(['/dashboard']);
};

export const OPEN_NOTIFICATION_ROUTES: Routes = [
  { path: '', canActivate: [forward], children: [] },
];
