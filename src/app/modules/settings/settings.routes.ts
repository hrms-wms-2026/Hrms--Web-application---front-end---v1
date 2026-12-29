import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { PermissionService } from '../../core/auth/state/permission.service';
import { canAccessNavItem } from '../../layouts/main-layout/nav/nav-access';

/**
 * Every /settings page. Loaded on demand from app.routes.ts so the Settings route table stays out of the initial
 * bundle; guards, titles and redirects are exactly what they were inline.
 */
export const SETTINGS_ROUTES: Routes = [
  {
    path: 'general',
    loadComponent: () =>
      import('../organization/feature/general-settings/general-settings.component').then(
        (module) => module.GeneralSettingsComponent,
      ),
    canActivate: [permissionGuard],
    data: {
      title: 'General Settings',
      permissions: ['legal_entity:read', 'legal_entity:update'],
    },
  },
  {
    path: 'roles',
    loadComponent: () =>
      import('../organization/feature/roles-management/roles-management.component').then(
        (m) => m.RolesManagementComponent,
      ),
    canActivate: [permissionGuard],
    data: { title: 'Roles & Permissions', permissions: ['roles:read'] },
  },
  {
    path: 'users',
    loadComponent: () =>
      import('../settings/feature/users/users.component').then((m) => m.UsersComponent),
    canActivate: [permissionGuard],
    data: { title: 'Users', permissions: ['users:read', 'users:manage'] },
  },
  {
    path: 'notifications',
    loadComponent: () =>
      import('../settings/feature/notification-settings/notification-settings.component').then(
        (m) => m.NotificationSettingsComponent,
      ),
    canActivate: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { title: 'Notification Settings', permissions: ['notifications:manage'] },
  },
  {
    // The leave admin screens (types, policies, entitlements, holidays, all requests) - not part of the Time Off hub.
    path: 'time-off',
    canActivate: [permissionGuard],
    data: { permissions: ['leave:read', 'leave:manage'], modules: ['leave'] },
    loadChildren: () =>
      import('../leave/time-off-settings.routes').then((module) => module.TIME_OFF_SETTINGS_ROUTES),
  },
  {
    path: 'bulk-onboarding',
    loadComponent: () =>
      import('../people/feature/bulk-onboarding/bulk-onboarding.component').then(
        (m) => m.BulkOnboardingComponent,
      ),
    canActivate: [permissionGuard],
    data: { title: 'Bulk Onboarding', permissions: ['employees:write'] },
  },
  {
    path: 'clock-in-policy',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('../settings/feature/clock-in-policy-form/clock-in-policy-form.component').then(
            (m) => m.ClockInPolicyFormComponent,
          ),
        canActivate: [permissionGuard],
        data: {
          title: 'Clock-in Policy',
          permissions: ['attendance:read'],
          modules: ['time_attendance'],
        },
      },
      // Legacy create/edit URLs → company-wide settings screen
      { path: 'new', pathMatch: 'full', redirectTo: '' },
      { path: ':id/edit', redirectTo: '' },
    ],
  },
  {
    // Moved here from the Attendance sub-sidebar (2026-11-04): Attendance is a single page now.
    path: 'monitoring',
    loadComponent: () =>
      import('../attendance/feature/monitoring/monitoring.component').then(
        (m) => m.MonitoringComponent,
      ),
    canActivate: [permissionGuard],
    data: {
      title: 'Monitoring',
      permissions: ['monitoring:read'],
      modules: ['time_attendance'],
    },
  },
  {
    path: 'calendar-connections',
    loadComponent: () =>
      import('../settings/feature/calendar-connections/calendar-connections.component').then(
        (m) => m.CalendarConnectionsComponent,
      ),
    canActivate: [permissionGuard],
    data: { title: 'Calendar Sync', permissions: ['calendar:read'], modules: ['calendar'] },
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('../settings/feature/reports/reports.component').then((m) => m.ReportsComponent),
    canActivate: [permissionGuard],
    data: {
      title: 'Reports',
      permissions: ['attendance:read'],
      modules: ['time_attendance'],
    },
  },
  {
    path: 'support',
    canActivate: [permissionGuard],
    data: { title: 'Support', permissions: ['support:manage'] },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('../settings/feature/support-tickets/support-tickets.component').then(
            (m) => m.SupportTicketsComponent,
          ),
      },
      {
        path: ':id',
        loadComponent: () =>
          import('../settings/feature/support-ticket-detail/support-ticket-detail.component').then(
            (m) => m.SupportTicketDetailComponent,
          ),
        data: { title: 'Support ticket' },
      },
    ],
  },
  {
    // /settings has no permission of its own - it's reachable if ANY child page is
    // (nav-access.ts "Part 2A" design), so a static redirectTo: 'general' sent every
    // such user to General Settings first regardless of which child actually let them
    // in - a user who only qualifies via, say, Calendar Sync would land here, fail its
    // legal_entity:update guard, and bounce straight to /dashboard even though the
    // sidebar correctly showed them a Settings page they could open. Land on the first
    // child NAV_ITEMS says this user can actually reach, in the same order the sidebar
    // uses, instead of hardcoding one page.
    // NAV_ITEMS is imported on demand: a static import puts the whole sidebar menu in the
    // initial bundle (500 kB budget) just for this redirect.
    path: '',
    pathMatch: 'full',
    redirectTo: async () => {
      const permissionService = inject(PermissionService); // before the await: inject() needs the injection context
      const { NAV_ITEMS } = await import('../../layouts/main-layout/nav/nav-items.config');
      const settings = NAV_ITEMS.find((item) => item.id === 'settings');
      const firstReachable = settings?.children?.find((child) =>
        canAccessNavItem(child, permissionService),
      );
      return firstReachable?.path ?? '/dashboard';
    },
  },
];
