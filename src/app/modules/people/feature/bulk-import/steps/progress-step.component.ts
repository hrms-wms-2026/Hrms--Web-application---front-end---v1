import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { pollWhile } from '../../../../../core/clock/poll-while';
import { toApiError } from '../../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../../shared/ui/data-table/data-table.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { KpiTile, KpiTilesComponent } from '../../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { ListPagerComponent } from '../../../../../shared/ui/list-pager/list-pager.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { ProgressBarComponent } from '../../../../../shared/ui/progress-bar/progress-bar.component';
import { TabsComponent } from '../../../../../shared/ui/tabs/tabs.component';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import { ImportChip, ImportJob, ImportJobAction, plural } from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportPageComponent } from '../../../ui/bulk-import/import-page.component';
import {
  ImportChipComponent,
  ImportIdentityComponent,
  ImportNoticeComponent,
} from '../../../ui/bulk-import/import-parts.component';

const PAGE_SIZE = 10;
const POLL_MS = 2000;
type ActionTab = 'all' | 'done' | 'processing' | 'queued' | 'attention';

const ORG_CHANGES: Readonly<Record<string, string | undefined>> = {
  create_department: 'New department',
  create_position: 'New position',
  increase_capacity: 'More places',
};
const WAITING_CHIPS: Readonly<Record<string, ImportChip | undefined>> = {
  waiting_for_seat: { label: 'Waiting for a seat', tone: 'warning' },
  waiting_for_position_approval: { label: 'Waiting for approval', tone: 'warning' },
  waiting_for_dependency: { label: 'Waiting for manager', tone: 'warning' },
  needs_review: { label: 'Needs review', tone: 'warning' },
};

/** Step 5: the confirmed work, done in the background. Leaving this page does not stop it. */
@Component({
  selector: 'app-progress-step',
  standalone: true,
  imports: [
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DatePipe,
    ErrorStateComponent,
    IconComponent,
    ImportChipComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    ImportPageComponent,
    KpiTilesComponent,
    ListPagerComponent,
    LoaderComponent,
    ProgressBarComponent,
    TabsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="users"
      step="finalize"
      [heading]="finished() ? 'Onboarding finished' : 'Onboarding in progress'"
      [subtitle]="
        finished()
          ? 'Every confirmed action has been handled.'
          : 'You can safely leave this page. The import continues in the background.'
      "
      [run]="store.run()"
      [footer]="true"
    >
      @if (job(); as current) {
        <section class="card" aria-live="polite">
          <div class="toolbar">
            <strong class="percent">{{ percent() }}%</strong>
            <span class="hint">{{ progressText() }}</span>
          </div>
          <app-progress-bar [progress]="percent()" />
        </section>
        <app-kpi-tiles class="flush" ariaLabel="Progress" [tiles]="tiles()" />
        @if (finished() && attention() > 0) {
          <app-import-notice tone="warning">
            {{ plural(attention(), 'action') }} could not finish. Nothing is lost: open the import
            to see why and continue.
          </app-import-notice>
        }
        <app-tabs
          ariaLabel="Actions"
          [tabs]="tabs()"
          [value]="tab()"
          (valueChange)="setTab($event)"
        />
        <div>
          <app-data-table
            caption="Confirmed actions"
            minWidth="680px"
            emptyMessage="Nothing here"
            [columns]="columns"
            [rows]="rows()"
            [trackBy]="trackById"
          >
            <ng-template appDataTableCell="name" let-row>
              <app-import-identity
                [name]="row.name"
                [detail]="detailOf(row)"
                [icon]="row.type === 'publish_org_change' ? 'hierarchy' : null"
                [accent]="true"
              />
            </ng-template>
            <ng-template appDataTableCell="activity" let-row>{{
              row.message || activityOf(row)
            }}</ng-template>
            <ng-template appDataTableCell="status" let-row
              ><app-import-chip [chip]="chipOf(row)"
            /></ng-template>
            <ng-template appDataTableCell="time" let-row>{{
              row.completedAt ? (row.completedAt | date: 'd MMM, HH:mm') : '—'
            }}</ng-template>
          </app-data-table>
          <app-list-pager
            noun="actions"
            [page]="page()"
            [pageSize]="pageSize"
            [total]="filtered().length"
            (pageChanged)="page.set($event)"
          />
        </div>
      } @else if (error()) {
        <app-error-state [message]="error()" [retryable]="true" (retry)="load()" />
      } @else {
        <app-loader label="Loading progress" />
      }

      <ng-container importFooter>
        <button type="button" class="link-btn" (click)="go()">
          <app-icon name="chevron-left" [size]="15" />Back to imports
        </button>
        <span class="spacer"></span>
        <app-button data-testid="view-run" (pressed)="go(store.run()!.id)">
          <span class="with-icon">View import<app-icon name="arrow-right" [size]="15" /></span>
        </app-button>
      </ng-container>
    </app-import-page>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .percent {
      color: var(--color-text-primary);
      font-size: 1.5rem;
      font-variant-numeric: tabular-nums;
    }
    .card .toolbar {
      margin-bottom: 0.6rem;
    }
  `,
})
export class ProgressStepComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  protected readonly store = inject(BulkImportRunStore);

  protected readonly plural = plural;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly job = signal<ImportJob | null>(null);
  protected readonly error = signal('');
  protected readonly tab = signal<ActionTab>('all');
  protected readonly page = signal(1);
  private loading = false;

  protected readonly finished = computed(() => this.job()?.status === 'completed');
  protected readonly attention = computed(
    () => (this.job()?.failed ?? 0) + (this.job()?.waiting ?? 0),
  );
  protected readonly percent = computed(() => {
    const job = this.job();
    if (!job?.total) return this.finished() ? 100 : 0;
    return Math.floor((job.finished / job.total) * 100);
  });
  protected readonly progressText = computed(() => {
    const job = this.job()!;
    return [
      ...(job.createsTotal
        ? [`${job.created} of ${plural(job.createsTotal, 'new employee')} onboarded`]
        : []),
      ...(job.updatesTotal
        ? [`${job.updated} of ${plural(job.updatesTotal, 'employee')} updated`]
        : []),
      ...(job.orgChangesTotal
        ? [`${job.orgChangesDone} of ${plural(job.orgChangesTotal, 'organization change')} done`]
        : []),
    ].join(' · ');
  });
  protected readonly tiles = computed<readonly KpiTile[]>(() => {
    const job = this.job()!;
    return [
      { label: 'Onboarded', value: job.created, tone: 'success' },
      ...(job.updatesTotal
        ? [{ label: 'Updated', value: job.updated, tone: 'accent' as const }]
        : []),
      { label: 'Processing or queued', value: job.total - job.finished },
      { label: 'Kept unresolved', value: job.retained, tone: job.retained ? 'warning' : 'neutral' },
    ];
  });
  protected readonly tabs = computed(() => {
    const count = (tab: ActionTab): number =>
      this.job()!.actions.filter((a) => inTab(a, tab)).length;
    return [
      { value: 'all', label: `All ${count('all')}` },
      { value: 'done', label: `Done ${count('done')}` },
      { value: 'processing', label: `In progress ${count('processing')}` },
      { value: 'queued', label: `Queued ${count('queued')}` },
      { value: 'attention', label: `Needs attention ${count('attention')}` },
    ];
  });
  protected readonly filtered = computed(
    () => this.job()?.actions.filter((a) => inTab(a, this.tab())) ?? [],
  );
  protected readonly rows = computed(() => {
    // The page may be past the end once queued actions finish.
    const page = Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
    return this.filtered().slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  });
  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'name', label: 'Employee', width: '34%' },
    { key: 'activity', label: 'Current activity / result', width: '34%', wrap: true },
    { key: 'status', label: 'Status' },
    { key: 'time', label: 'Finished' },
  ];
  protected readonly trackById = (row: ImportJobAction): string => row.id;

  constructor() {
    void this.load();
    pollWhile(
      () => this.job() !== null && !this.finished(),
      POLL_MS,
      () => void this.load(),
    );
  }

  protected async load(): Promise<void> {
    const run = this.store.run();
    // A slow answer is not overtaken by the next question.
    if (!run || this.loading) return;
    this.loading = true;
    try {
      const job = await firstValueFrom(this.api.job(run.id));
      this.job.set(job);
      this.error.set('');
      if (job.status === 'completed' && this.store.run()?.status === 'processing')
        await this.store.refresh();
    } catch (error) {
      // While it is running, one missed answer is not worth an error: the next one follows.
      if (!this.job())
        this.error.set(toApiError(error, 'The progress could not be loaded.').message);
    } finally {
      this.loading = false;
    }
  }

  protected chipOf(action: ImportJobAction): ImportChip {
    if (action.status === 'queued') return { label: 'Queued', tone: 'neutral' };
    if (action.status === 'processing') return { label: 'Processing', tone: 'accent' };
    if (action.status === 'succeeded')
      return { label: action.type === 'create_employee' ? 'Onboarded' : 'Done', tone: 'success' };
    return WAITING_CHIPS[action.status] ?? { label: 'Failed', tone: 'danger' };
  }

  protected detailOf(action: ImportJobAction): string {
    const { detail } = action;
    return (detail && ORG_CHANGES[detail]) || detail || '';
  }

  protected activityOf(action: ImportJobAction): string {
    const done = action.status === 'succeeded';
    switch (action.type) {
      case 'create_employee':
        return done ? 'Employee created' : 'Create employee';
      case 'update_employee':
        return done ? 'Approved changes applied' : 'Apply approved changes';
      default:
        return done ? 'Organization updated' : 'Update organization';
    }
  }

  protected setTab(tab: string): void {
    this.tab.set(tab as ActionTab);
    this.page.set(1);
  }

  protected go(...path: string[]): void {
    void this.router.navigate(['/settings/bulk-onboarding', ...path]);
  }
}

function inTab(action: ImportJobAction, tab: ActionTab): boolean {
  switch (tab) {
    case 'all':
      return true;
    case 'done':
      return action.status === 'succeeded';
    case 'attention':
      return !['succeeded', 'queued', 'processing'].includes(action.status);
    default:
      return action.status === tab;
  }
}
