import { Routes } from '@angular/router';

/** Settings › Bulk Onboarding. Every step of an import has its own address, so a refresh stays where it was. */
export const BULK_IMPORT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./import-list.component').then((m) => m.ImportListComponent),
  },
  {
    path: 'new',
    loadComponent: () => import('./steps/upload-step.component').then((m) => m.UploadStepComponent),
  },
  {
    path: ':runId',
    loadComponent: () =>
      import('./import-run-shell.component').then((m) => m.ImportRunShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./import-detail.component').then((m) => m.ImportDetailComponent),
      },
      {
        path: 'upload',
        loadComponent: () =>
          import('./steps/upload-step.component').then((m) => m.UploadStepComponent),
      },
      {
        path: 'map',
        loadComponent: () => import('./steps/map-step.component').then((m) => m.MapStepComponent),
      },
      {
        path: 'validate',
        loadComponent: () =>
          import('./steps/validate-step.component').then((m) => m.ValidateStepComponent),
      },
      {
        path: 'changes',
        loadComponent: () =>
          import('./steps/changes-step.component').then((m) => m.ChangesStepComponent),
      },
      {
        path: 'hierarchy',
        loadComponent: () =>
          import('./steps/hierarchy-step.component').then((m) => m.HierarchyStepComponent),
      },
      {
        path: 'progress',
        loadComponent: () =>
          import('./steps/progress-step.component').then((m) => m.ProgressStepComponent),
      },
    ],
  },
];
