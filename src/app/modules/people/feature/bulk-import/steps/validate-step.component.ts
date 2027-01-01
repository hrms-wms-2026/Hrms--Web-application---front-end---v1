import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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
import { TabsComponent } from '../../../../../shared/ui/tabs/tabs.component';
import { saveBlob } from '../../../../../shared/utils/save-blob.util';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportIssueGroup,
  ImportRecord,
  ImportRecordFilter,
  plural,
  recordChip,
  recordReason,
  recordSubtitle,
  runLabel,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { importRecordList } from '../../../state/import-record-list';
import { ImportPageComponent } from '../../../ui/bulk-import/import-page.component';
import {
  ImportChipComponent,
  ImportIdentityComponent,
  ImportNoticeComponent,
  ImportSearchComponent,
} from '../../../ui/bulk-import/import-parts.component';
import { RecordDialogComponent, RecordDialogMode } from '../modals/record-dialog.component';

const ISSUE_GROUPS: readonly { readonly id: ImportIssueGroup; readonly label: string }[] = [
  { id: 'missing_details', label: 'Missing employee details' },
  { id: 'unknown_manager', label: 'Unknown reporting manager' },
  { id: 'organization_setup', label: 'Organization configuration' },
  { id: 'invalid_data', label: 'Invalid data format' },
];

const FIRST_FILE_TABS: readonly { readonly value: ImportRecordFilter; readonly label: string }[] = [
  { value: 'all', label: 'All records' },
  { value: 'ready', label: 'Ready' },
  { value: 'unresolved', label: 'Unresolved' },
];
const CORRECTED_FILE_TABS: readonly {
  readonly value: ImportRecordFilter;
  readonly label: string;
}[] = [
  { value: 'all', label: 'All' },
  { value: 'ready', label: 'New' },
  { value: 'differences', label: 'Changes' },
  { value: 'unresolved', label: 'Unresolved' },
  { value: 'identical', label: 'Unchanged' },
];

/** Step 3: who can be onboarded now and what keeps the others back. A corrected file is compared with who is already here. */
@Component({
  selector: 'app-validate-step',
  standalone: true,
  imports: [
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    ErrorStateComponent,
    IconComponent,
    ImportChipComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    ImportPageComponent,
    ImportSearchComponent,
    KpiTilesComponent,
    ListPagerComponent,
    RecordDialogComponent,
    TabsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="check"
      step="validate"
      [heading]="corrected() ? 'Validate corrected roster' : 'Validate employee records'"
      [subtitle]="subtitle()"
      [run]="store.run()"
      [footer]="true"
    >
      <ng-container importActions>
        <app-import-search (searched)="list.search.set($event)" />
        <app-button
          variant="secondary"
          [disabled]="unresolved() === 0"
          [loading]="downloading()"
          (pressed)="download()"
        >
          <span class="with-icon"><app-icon name="download" [size]="15" />Download issues</span>
        </app-button>
      </ng-container>

      <app-kpi-tiles
        class="flush"
        ariaLabel="Validation result"
        [tiles]="tiles()"
        [maxColumns]="5"
      />

      @if (corrected() && counts().needsReview > 0) {
        <app-import-notice>
          Existing employees with differences are never overwritten automatically. Review the
          proposed values first.
        </app-import-notice>
      }

      <div class="split" [class.split--single]="!groups().length">
        @if (groups().length) {
          <section class="card groups" aria-label="Issue groups">
            <h2>Issue groups</h2>
            @for (item of groups(); track item.id) {
              <button
                type="button"
                [class.on]="group() === item.id"
                [attr.aria-pressed]="group() === item.id"
                (click)="toggleGroup(item.id)"
              >
                <span>{{ item.label }}</span>
                <span class="tag tag--warning">{{ plural(item.count, 'employee') }}</span>
              </button>
            }
          </section>
        }
        <div class="records">
          <app-tabs
            ariaLabel="Records"
            [tabs]="tabs()"
            [value]="tab()"
            (valueChange)="setTab($event)"
          />
          @if (list.error(); as message) {
            <app-error-state [message]="message" [retryable]="true" (retry)="list.reload()" />
          } @else {
            <div>
              <app-data-table
                caption="Employees in this file"
                minWidth="680px"
                emptyMessage="No employees here"
                [columns]="columns()"
                [rows]="list.rows()"
                [trackBy]="trackById"
                [loading]="list.loading()"
              >
                <ng-template appDataTableCell="employee" let-row>
                  <app-import-identity
                    [name]="row.name || row.workEmail || 'Unnamed employee'"
                    [detail]="subtitleOf(row)"
                  />
                </ng-template>
                <ng-template appDataTableCell="issues" let-row
                  ><span class="long">{{ reasonOf(row) || detailOf(row) }}</span></ng-template
                >
                <ng-template appDataTableCell="matched" let-row>{{
                  row.status === 'existing' || row.status === 'onboarded'
                    ? 'Existing employee'
                    : 'New employee'
                }}</ng-template>
                <ng-template appDataTableCell="status" let-row
                  ><app-import-chip [chip]="chipOf(row)"
                /></ng-template>
                <ng-template appDataTableCell="action" let-row>
                  <button
                    type="button"
                    class="link-btn"
                    [attr.aria-label]="actionOf(row) + ' ' + (row.name || 'row ' + row.rowNumber)"
                    (click)="act(row)"
                  >
                    {{ actionOf(row) }}
                  </button>
                </ng-template>
              </app-data-table>
              <app-list-pager
                noun="employees"
                [page]="list.page()"
                [pageSize]="list.pageSize"
                [total]="list.total()"
                (pageChanged)="list.page.set($event)"
              />
            </div>
          }
        </div>
      </div>

      <ng-container importFooter>
        <button type="button" class="link-btn" (click)="go('map')">
          <app-icon name="chevron-left" [size]="15" />Back
        </button>
        <span class="hint">
          {{
            comparing()
              ? 'No employee data changed yet'
              : unresolved()
                ? plural(unresolved(), 'unresolved record') + ' kept in this import'
                : 'Every record is ready'
          }}
        </span>
        <span class="spacer"></span>
        @if (corrected() && counts().needsReview > 0) {
          <app-button data-testid="review-changes" (pressed)="go('changes')">
            <span class="with-icon"
              >Review existing changes<app-icon name="arrow-right" [size]="15"
            /></span>
          </app-button>
        } @else {
          <app-button
            data-testid="review-ready"
            [disabled]="!canContinue()"
            (pressed)="go('hierarchy')"
          >
            <span class="with-icon"
              >{{ continueLabel() }}<app-icon name="arrow-right" [size]="15"
            /></span>
          </app-button>
        }
      </ng-container>
    </app-import-page>

    @if (opened(); as target) {
      <app-record-dialog [recordId]="target.id" [mode]="target.mode" (closed)="opened.set(null)" />
    }
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .split {
      display: grid;
      grid-template-columns: 15rem minmax(0, 1fr);
      align-items: start;
      gap: 1rem;
    }
    .split--single {
      grid-template-columns: minmax(0, 1fr);
    }
    .records {
      display: flex;
      min-width: 0;
      flex-direction: column;
      gap: 0.75rem;
    }
    .groups {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }
    .groups h2 {
      margin-bottom: 0.35rem;
    }
    .groups button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.55rem 0.6rem;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--color-text-primary);
      font: inherit;
      font-size: 0.8125rem;
      text-align: left;
      cursor: pointer;
    }
    .groups button:hover {
      background: var(--color-surface-secondary);
    }
    .groups button:focus-visible {
      outline: 2px solid var(--color-focus-ring);
    }
    .groups button.on {
      border-color: var(--color-accent);
      background: var(--color-accent-subtle);
    }
    @media (max-width: 1100px) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ValidateStepComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  protected readonly store = inject(BulkImportRunStore);

  protected readonly plural = plural;
  protected readonly tab = signal<ImportRecordFilter>('all');
  protected readonly group = signal<ImportIssueGroup | ''>('');
  protected readonly opened = signal<{
    readonly id: string;
    readonly mode: RecordDialogMode;
  } | null>(null);
  protected readonly downloading = signal(false);
  protected readonly corrected = this.store.corrected;
  protected readonly list = importRecordList({
    filter: this.tab,
    issueGroup: this.group,
    currentRevisionOnly: this.store.corrected(),
  });

  protected readonly counts = computed(() => this.store.run()!.counts);
  protected readonly unresolved = computed(() => this.counts().unresolved);
  protected readonly subtitle = computed(() => {
    const run = this.store.run()!;
    return this.corrected()
      ? `Revision ${run.revisionNumber} · ${plural(this.store.revision()?.fileRowCount ?? 0, 'record')} matched against ${runLabel(run)} and Crownus.`
      : 'Review all issues. Ready employees can proceed without waiting for unresolved rows.';
  });
  protected readonly tiles = computed<readonly KpiTile[]>(() => {
    const counts = this.counts();
    const revision = this.store.revision();
    if (!this.corrected() || !revision) {
      return [
        { label: 'Total records', value: counts.total },
        { label: 'Ready to onboard', value: counts.ready, tone: 'success' },
        {
          label: 'Unresolved',
          value: counts.unresolved,
          tone: counts.unresolved ? 'warning' : 'neutral',
        },
      ];
    }
    return [
      { label: 'File rows', value: revision.fileRowCount },
      { label: 'Ready new employees', value: counts.ready, tone: 'success' },
      { label: 'Identical existing', value: revision.identicalCount },
      {
        label: 'Existing differences',
        value: revision.differenceCount,
        tone: revision.differenceCount ? 'accent' : 'neutral',
      },
      {
        label: 'Unresolved',
        value: counts.unresolved,
        tone: counts.unresolved ? 'warning' : 'neutral',
      },
    ];
  });
  protected readonly tabs = computed(() => {
    if (this.corrected()) return CORRECTED_FILE_TABS;
    const { total, ready, unresolved } = this.counts();
    const count: Partial<Record<ImportRecordFilter, number>> = { all: total, ready, unresolved };
    return FIRST_FILE_TABS.map((t) => ({ value: t.value, label: `${t.label} ${count[t.value]}` }));
  });
  protected readonly groups = computed(() => {
    const counts = this.store.run()!.issueGroups;
    return ISSUE_GROUPS.map((g) => ({ ...g, count: counts[g.id] ?? 0 })).filter((g) => g.count > 0);
  });
  protected readonly comparing = computed(
    () => this.corrected() && this.store.revision()?.status !== 'frozen',
  );
  /** People who failed or waited, for example for a seat, can be confirmed again. */
  protected readonly canContinue = computed(() => {
    const { ready, approved, waiting, failed } = this.counts();
    return ready + approved + waiting + failed > 0;
  });
  protected readonly continueLabel = computed(() =>
    this.counts().ready > 0
      ? `Review ${plural(this.counts().ready, 'ready employee')}`
      : 'Review hierarchy',
  );
  protected readonly columns = computed<readonly DataTableColumn[]>(() => [
    { key: 'employee', label: 'Employee', width: this.corrected() ? '200px' : '220px' },
    ...(this.corrected()
      ? [{ key: 'matched', label: 'Matched as', width: '100px', wrap: true }]
      : []),
    {
      key: 'issues',
      label: this.corrected() ? 'Details' : 'Validation issues',
      wrap: true,
    },
    { key: 'status', label: this.corrected() ? 'Classification' : 'Status', width: '160px' },
    { key: 'action', label: 'Action', interactive: true, hideLabel: true, width: '84px' },
  ]);
  protected readonly trackById = (row: ImportRecord): string => row.id;

  protected chipOf(record: ImportRecord) {
    return recordChip(record, this.corrected());
  }

  protected reasonOf(record: ImportRecord): string {
    return recordReason(record);
  }

  protected detailOf(record: ImportRecord): string {
    if (record.differenceCount > 0)
      return `${plural(record.differenceCount, 'field')} different from Crownus`;
    if (record.status === 'ready') return 'No issues';
    return record.updateStatus === 'identical' ? 'Same as in Crownus' : '—';
  }

  protected subtitleOf(record: ImportRecord): string {
    return recordSubtitle(record);
  }

  protected actionOf(record: ImportRecord): string {
    if (needsWork(record)) return 'Resolve';
    if (record.status === 'ready') return 'Edit';
    return record.differenceCount > 0 ? 'Review' : 'View';
  }

  protected act(record: ImportRecord): void {
    const mode: RecordDialogMode = needsWork(record)
      ? 'resolve'
      : record.status === 'ready' || record.differenceCount > 0
        ? 'edit'
        : 'view';
    this.opened.set({ id: record.id, mode });
  }

  protected setTab(tab: string): void {
    this.tab.set(tab as ImportRecordFilter);
    if (tab !== 'unresolved') this.group.set('');
  }

  protected toggleGroup(group: ImportIssueGroup): void {
    this.group.set(this.group() === group ? '' : group);
    this.tab.set(this.group() ? 'unresolved' : 'all');
  }

  protected go(step: string): void {
    void this.router.navigate(['/settings/bulk-onboarding', this.store.run()!.id, step]);
  }

  protected async download(): Promise<void> {
    const run = this.store.run()!;
    this.downloading.set(true);
    try {
      saveBlob(
        await firstValueFrom(this.api.download(run.id, 'unresolved', { format: 'xlsx' })),
        `${runLabel(run)}-unresolved.xlsx`,
      );
    } catch {
      // The global handler has already said what went wrong.
    } finally {
      this.downloading.set(false);
    }
  }
}

function needsWork(record: ImportRecord): boolean {
  return record.status !== 'ready' && record.issues.some((issue) => issue.blocking);
}
