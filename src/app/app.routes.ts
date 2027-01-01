import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { redirectIfAuthenticatedGuard } from './core/guards/redirect-if-authenticated.guard';
import { MANAGES_PEOPLE } from './core/auth/state/permission.service';

const loadPlaceholder = () =>
  import('./shared/feature/placeholder-page/placeholder-page.component').then(
    (module) => module.PlaceholderPageComponent,
  );

/** One loader for /calendar and /planner, so both are the same lazy chunk. */
const loadCalendarRoutes = () =>
  import('./modules/calendar/calendar.routes').then((module) => module.CALENDAR_ROUTES);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./modules/public/feature/landing-page/landing-page.component').then(
        (module) => module.LandingPageComponent,
      ),
    canActivate: [redirectIfAuthenticatedGuard],
  },
  {
    path: 'book-a-demo',
    loadComponent: loadPlaceholder,
    data: { title: 'Book a demo' },
  },
  {
    path: 'legal/terms',
    loadComponent: loadPlaceholder,
    data: { title: 'Terms & Conditions' },
  },
  {
    path: 'legal/privacy',
    loadComponent: loadPlaceholder,
    data: { title: 'Privacy Notice' },
  },
  {
    path: '',
    loadComponent: () =>
      import('./layouts/main-layout/main-layout.component').then(
        (module) => module.MainLayoutComponent,
      ),
    canActivate: [authGuard],

    children: [
      {
        path: 'notifications/open',
        loadChildren: () =>
          import('./core/notifications/open-notification.routes').then(
            (module) => module.OPEN_NOTIFICATION_ROUTES,
          ),
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./modules/dashboard/feature/dashboard-home/dashboard-home.component').then(
            (module) => module.DashboardHomeComponent,
          ),
      },
      {
        path: 'dashboard/insights',
        loadComponent: () =>
          import('./modules/dashboard/feature/my-insights-page/my-insights-page.component').then(
            (module) => module.MyInsightsPageComponent,
          ),
      },
      {
        path: 'dashboard/my-team',
        loadComponent: () =>
          import('./modules/dashboard/feature/my-team-page/my-team-page.component').then(
            (module) => module.MyTeamPageComponent,
          ),
      },
      {
        path: 'dashboard/activity-timeline',
        loadComponent: () =>
          import('./modules/dashboard/feature/activity-timeline-page/activity-timeline-page.component').then(
            (module) => module.ActivityTimelinePageComponent,
          ),
      },
      {
        path: 'work',
        canActivate: [permissionGuard],
        data: {
          modules: [
            'worksync_foundation',
            'projects',
            'objectives_milestones',
            'tasks',
            'boards',
            'planning_sprints',
          ],
        },
        loadChildren: () =>
          import('./modules/work/work.routes').then((module) => module.WORK_ROUTES),
      },
      {
        path: 'inbox',
        canActivate: [permissionGuard],
        loadChildren: () =>
          import('./modules/inbox/inbox.routes').then((module) => module.INBOX_ROUTES),
      },
      {
        path: 'people',
        canActivate: [permissionGuard],
        data: {
          permissions: [
            MANAGES_PEOPLE,
            'employees:write',
            'employees:offboard',
            'checklists:manage',
          ],
          modules: ['core_hr'],
        },
        loadChildren: () =>
          import('./modules/people/people.routes').then((module) => module.PEOPLE_ROUTES),
      },
      {
        path: 'calendar',
        canActivate: [permissionGuard],
        data: { permissions: ['calendar:read'], modules: ['calendar'] },
        loadChildren: loadCalendarRoutes,
      },
      {
        // Planner = Calendar (2026-10-27 design): the calendar page is the planner; the nav calls it Planner when it is on.
        path: 'planner',
        canActivate: [permissionGuard],
        data: { permissions: ['calendar:read'], modules: ['calendar'] },
        loadChildren: loadCalendarRoutes,
      },
      {
        path: 'time-off',
        canActivate: [permissionGuard],
        data: {
          permissions: [
            'leave:read-own',
            'leave:read-team',
            'leave:read',
            'leave:manage',
            'leave:approve',
            'calendar:read',
          ],
          modules: ['leave'],
        },
        loadChildren: () =>
          import('./modules/leave/leave.routes').then((module) => module.LEAVE_ROUTES),
      },
      {
        path: 'attendance',
        canActivate: [permissionGuard],
        data: {
          permissions: [
            'attendance:read-own',
            'attendance:write-own',
            'attendance:read',
            'attendance:approve',
          ],
          modules: ['time_attendance'],
        },
        loadChildren: () =>
          import('./modules/attendance/attendance.routes').then(
            (module) => module.ATTENDANCE_ROUTES,
          ),
      },
      {
        path: 'time-attendance',
        pathMatch: 'full',
        redirectTo: 'attendance',
      },
      {
        path: 'organization',
        canActivate: [permissionGuard],
        data: { permissions: ['org:read'], modules: ['org_structure'] },
        loadChildren: () =>
          import('./modules/organization/organization.routes').then(
            (module) => module.ORGANIZATION_ROUTES,
          ),
      },
      {
        path: 'settings',
        loadChildren: () =>
          import('./modules/settings/settings.routes').then((module) => module.SETTINGS_ROUTES),
      },
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    ],
  },
  {
    path: 'auth',
    loadComponent: () =>
      import('./layouts/auth-layout/auth-layout.component').then(
        (module) => module.AuthLayoutComponent,
      ),
    children: [
      {
        path: 'login',
        loadComponent: () =>
          import('./core/auth/feature/login/login.component').then(
            (module) => module.LoginComponent,
          ),
        canActivate: [redirectIfAuthenticatedGuard],
      },
      {
        path: 'legal-consent',
        loadComponent: () =>
          import('./core/auth/feature/legal-consent/legal-consent.component').then(
            (module) => module.LegalConsentComponent,
          ),
      },
      {
        path: 'continue',
        loadComponent: () =>
          import('./core/auth/feature/session-exchange/session-exchange.component').then(
            (module) => module.SessionExchangeComponent,
          ),
      },
      {
        path: 'invitations/:token',
        loadComponent: () =>
          import('./core/auth/feature/accept-invitation/accept-invitation.component').then(
            (module) => module.AcceptInvitationComponent,
          ),
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./core/auth/feature/forgot-password/forgot-password.component').then(
            (module) => module.ForgotPasswordComponent,
          ),
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./core/auth/feature/reset-password/reset-password.component').then(
            (module) => module.ResetPasswordComponent,
          ),
      },
      { path: '', pathMatch: 'full', redirectTo: 'login' },
    ],
  },
  {
    path: 'device/activate',
    loadComponent: () =>
      import('./modules/device-activation/feature/device-activation/device-activation.component').then(
        (module) => module.DeviceActivationComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: '**',
    redirectTo: 'auth/login',
  },
];
