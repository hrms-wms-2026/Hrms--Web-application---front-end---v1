import { inject } from '@angular/core';
import { CanActivateFn, RedirectFunction, Router, Routes, UrlTree } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

/** The old Time Tracking approval tabs (?type=) and their inbox kinds. */
const APPROVAL_KINDS: Record<string, string> = {
  corrections: 'correction',
  'work-area': 'work_mode_change',
  location: 'location_change',
  'device-change': 'device_change',
};

/** Attendance requests are reviewed in the Inbox: the filtered list, or the one request. */
function inboxFor(kind: string, requestId: string | null | undefined): UrlTree {
  const router = inject(Router);
  return requestId
    ? router.createUrlTree(['/inbox', 'attendance', kind, requestId])
    : router.createUrlTree(['/inbox'], { queryParams: { source: 'attendance', kind } });
}

/** Old ?view=team links: the team approvals (&type=…&requestId=…) open the Inbox, the rest open Team attendance. */
export const attendanceApprovalsDeepLinkGuard: CanActivateFn = (route) => {
  const kind = APPROVAL_KINDS[route.queryParamMap.get('type') ?? ''];
  if (route.queryParamMap.get('view') !== 'team') return true;
  if (kind) return inboxFor(kind, route.queryParamMap.get('requestId'));
  const queryParams = Object.fromEntries(
    route.queryParamMap.keys
      .filter((key) => key !== 'view')
      .map((key) => [key, route.queryParamMap.get(key)]),
  );
  return inject(Router).createUrlTree(['/attendance/team'], { queryParams });
};

const legacyApprovalsRedirect =
  (kind: string): RedirectFunction =>
  ({ queryParams }) =>
    inboxFor(kind, queryParams['requestId']);

const ATTENDANCE_PERMISSIONS = [
  'attendance:read-own',
  'attendance:write-own',
  'attendance:read',
  'attendance:approve',
];

// Attendance is one page (2026-11-04): the old Overview and Time Tracking screens were merged into it, and
// Monitoring moved to Settings > Monitoring. The old URLs redirect here; string redirects keep their query params.
export const ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [attendanceApprovalsDeepLinkGuard, permissionGuard],
    data: {
      title: 'Attendance',
      permissions: ATTENDANCE_PERMISSIONS,
      modules: ['time_attendance'],
    },
    loadComponent: () =>
      import('./feature/time-tracking/time-tracking.component').then(
        (module) => module.TimeTrackingComponent,
      ),
  },
  {
    path: 'team',
    pathMatch: 'full',
    canActivate: [permissionGuard],
    data: {
      title: 'Team attendance',
      view: 'team',
      permissions: ['attendance:read'],
      modules: ['time_attendance'],
    },
    loadComponent: () =>
      import('./feature/time-tracking/time-tracking.component').then(
        (module) => module.TimeTrackingComponent,
      ),
  },
  {
    path: 'shifts',
    pathMatch: 'full',
    canActivate: [permissionGuard],
    data: {
      title: 'Shifts',
      permissions: ['attendance:read', 'employees:write'],
      modules: ['time_attendance'],
    },
    loadComponent: () =>
      import('./feature/shifts/shifts-page/shifts-page.component').then(
        (module) => module.ShiftsPageComponent,
      ),
  },
  {
    path: 'shifts/manage',
    canActivate: [permissionGuard],
    data: {
      title: 'Manage shifts',
      permissions: ['employees:write'],
      modules: ['time_attendance'],
    },
    loadComponent: () =>
      import('./feature/shifts/manage-shifts/manage-shifts.component').then(
        (module) => module.ManageShiftsComponent,
      ),
  },
  { path: 'overview', pathMatch: 'full', redirectTo: '/attendance' },
  { path: 'time-tracking', pathMatch: 'full', redirectTo: '/attendance' },
  { path: 'time-tracking/requests', pathMatch: 'full', redirectTo: '/attendance' },
  { path: 'monitoring', pathMatch: 'full', redirectTo: '/settings/monitoring' },
  // Exception cases are reviewed in the Inbox now; the old Alerts page (and its ?alertId= links) land there.
  {
    path: 'alerts',
    redirectTo: ({ queryParams }) => {
      const router = inject(Router);
      const alertId = queryParams['alertId'];
      return alertId
        ? router.createUrlTree(['/inbox', 'monitoring', 'exception_case', alertId])
        : router.createUrlTree(['/inbox'], {
            queryParams: { source: 'monitoring', tab: 'alerts' },
          });
    },
  },
  { path: 'corrections/approvals', redirectTo: legacyApprovalsRedirect('correction') },
  {
    path: 'work-area-change-requests/approvals',
    redirectTo: legacyApprovalsRedirect('work_mode_change'),
  },
];
