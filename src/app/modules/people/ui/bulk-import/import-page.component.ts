import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { IconComponent, IconName } from '../../../../shared/ui/icon/icon.component';
import { StepperComponent, StepperStep } from '../../../../shared/ui/stepper/stepper.component';
import { ImportRun, ImportStep, runLabel } from '../../models/bulk-import.model';

const STEPS: readonly (StepperStep & { readonly id: ImportStep })[] = [
  { id: 'upload', label: 'Upload file' },
  { id: 'map', label: 'Map fields' },
  { id: 'validate', label: 'Validate' },
  { id: 'hierarchy', label: 'Review hierarchy' },
  { id: 'finalize', label: 'Finalize' },
];

/**
 * The frame every bulk import screen shares: breadcrumb with its actions, title, the five steps when the
 * screen is one of them, and a footer that stays in view.
 * Slots: [importActions] in the header, [importStatus] beside the title, [importFooter] in the footer.
 */
@Component({
  selector: 'app-import-page',
  standalone: true,
  imports: [BreadcrumbHeaderComponent, IconComponent, StepperComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="app-page-header">
      <div class="bar">
        <app-breadcrumb-header
          icon="settings"
          [parentLabel]="crumb() ? 'Bulk Onboarding' : 'Settings'"
          [parentUrl]="crumb() ? '/settings/bulk-onboarding' : undefined"
          [currentLabel]="crumb() || 'Bulk Onboarding'"
        />
        <div class="bar__actions"><ng-content select="[importActions]" /></div>
      </div>
    </header>

    <div class="title">
      <span class="title__icon"><app-icon [name]="icon()" [size]="20" /></span>
      <div class="title__text">
        <h1>{{ heading() }}</h1>
        <p>{{ subtitle() }}</p>
      </div>
      <div class="title__status"><ng-content select="[importStatus]" /></div>
    </div>

    @if (step(); as current) {
      <div class="steps">
        <app-stepper
          ariaLabel="Import progress"
          [steps]="steps()"
          [activeIndex]="indexOf(current)"
          [reachableIndex]="reachable()"
          (stepSelected)="goTo($event.id)"
        />
      </div>
    }

    <div class="body"><ng-content /></div>

    @if (footer()) {
      <footer class="foot"><ng-content select="[importFooter]" /></footer>
    }
  `,
  styles: `
    :host {
      display: flex;
      min-height: 100%;
      flex-direction: column;
    }
    .bar {
      display: flex;
      min-height: 36px;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 0.75rem;
    }
    .bar app-breadcrumb-header ::ng-deep .bh-header-bar {
      margin-bottom: 0 !important;
      padding-bottom: 0 !important;
      border-bottom: none !important;
    }
    .bar__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .title {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      margin: 0.25rem 0 1.1rem;
    }
    .title__icon {
      display: inline-flex;
      width: 2.5rem;
      height: 2.5rem;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      border-radius: 10px;
      background: var(--color-accent-subtle);
      color: var(--color-accent);
    }
    .title__text {
      min-width: 0;
      flex: 1;
    }
    .title h1 {
      margin: 0;
      overflow: hidden;
      color: var(--color-text-primary);
      font-size: 1.25rem;
      font-weight: 700;
      letter-spacing: -0.01em;
      line-height: 1.3;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .title p {
      margin: 0.1rem 0 0;
      color: var(--color-text-secondary);
      font-size: 0.8125rem;
    }
    .title__status {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.4rem;
    }
    .steps {
      margin-bottom: 1.1rem;
      padding: 0.85rem 1rem 0.7rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-content);
      background: var(--color-content-bg);
    }
    .body {
      display: flex;
      min-width: 0;
      flex: 1;
      flex-direction: column;
      gap: 1rem;
      padding-bottom: 1.25rem;
    }
    /* Bleeds to the edges of the page like the header does. */
    .foot {
      position: sticky;
      bottom: -1.75rem;
      z-index: 40;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;
      margin: auto -2rem -1.75rem;
      padding: 0.7rem 2rem;
      border-top: 1px solid var(--color-border);
      background: var(--color-content-bg);
    }
    @media (max-width: 768px) {
      .foot {
        bottom: 0;
        margin: auto -1rem 0;
        padding: 0.7rem 1rem;
      }
    }
  `,
})
export class ImportPageComponent {
  private readonly router = inject(Router);

  readonly icon = input.required<IconName>();
  readonly heading = input.required<string>();
  readonly subtitle = input('');
  /** The import this screen belongs to; null before there is one. */
  readonly run = input<ImportRun | null>(null);
  /** Last part of the breadcrumb when there is no import yet. */
  readonly currentLabel = input('');
  readonly step = input<ImportStep | null>(null);
  readonly footer = input(false);

  protected readonly crumb = computed(() => {
    const run = this.run();
    if (!run) return this.currentLabel();
    return this.step() && run.revisionNumber > 1
      ? `${runLabel(run)} · Revision ${run.revisionNumber}`
      : runLabel(run);
  });

  /** The steps already behind this import. The last one belongs to the server once confirmed. */
  protected readonly reachable = computed(() => {
    const run = this.run();
    return run ? Math.min(this.indexOf(run.currentStep), 3) : null;
  });

  protected readonly steps = computed(() => {
    const processing = this.run()?.status === 'processing' || this.step() === 'finalize';
    return STEPS.map((step) => ({ ...step, locked: processing || !this.run() }));
  });

  protected indexOf(step: ImportStep): number {
    return STEPS.findIndex((s) => s.id === step);
  }

  protected goTo(step: string): void {
    const run = this.run();
    if (run) void this.router.navigate(['/settings/bulk-onboarding', run.id, step]);
  }
}
