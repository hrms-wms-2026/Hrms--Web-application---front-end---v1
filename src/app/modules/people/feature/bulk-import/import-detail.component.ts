import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { pollWhile } from '../../../../core/clock/poll-while';
import { NotificationService } from '../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../shared/ui/data-table/data-table.component';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { KpiTile, KpiTilesComponent } from '../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { ListPagerComponent } from '../../../../shared/ui/list-pager/list-pager.component';
import { TabsComponent } from '../../../../shared/ui/tabs/tabs.component';
import { saveBlob } from '../../../../shared/utils/save-blob.util';
import { loadResource } from '../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../data-access/bulk-import-api.service';
import {
  ImportChip,
  ImportDownload,
  ImportEvent,
  ImportRecord,
  ImportRecordFilter,
  ImportRevision,
  ImportRunRef,
  RUN_STATUS_CHIPS,
  importLink,
  plural,
  recordChip,
  recordReason,
  recordSubtitle,
  runLabel,
} from '../../models/bulk-import.model';
import { BulkImportRunStore } from '../../state/bulk-import-run.store';
import { importRecordList } from '../../state/import-record-list';
import { ImportPageComponent } from '../../ui/bulk-import/import-page.component';
import {
  ImportChipComponent,
  ImportIdentityComponent,
  ImportNoticeComponent,
  ImportSearchComponent,
} from '../../ui/bulk-import/import-parts.component';
import { ArchiveImportModalComponent } from './modals/archive-import-modal.component';
import { CorrectedFileModalComponent } from './modals/corrected-file-modal.component';
import { RecordDialogComponent, RecordDialogMode } from './modals/record-dialog.component';

const RECORD_TABS: readonly ImportRecordFilter[] = ['all', 'onboarded', 'unresolved', 'updated'];
const UPLOAD_MODES: Record<ImportRevision['uploadMode'], string> = {
  initial: 'First file',
  full_roster: 'Full roster',
  unresolved_only: 'Unresolved only',
  other: 'Corrected file',
};
const REVISION_CHIPS: Record<ImportRevision['status'], ImportChip> = {
  uploaded: { label: 'Uploaded', tone: 'neutral' },
  mapped: { label: 'Mapped', tone: 'neutral' },
  validated: { label: 'In review', tone: 'accent' },
  frozen: { label: 'Confirmed', tone: 'success' },
};

/** One import over all of its files: who was onboarded, who is still open, and what happened when. */
@Component({
  selector: 'app-import-detail',
  standalone: true,
  imports: [
    ArchiveImportModalComponent,
    ButtonComponent,
    CorrectedFileModalComponent,
    DataTableCellDirective,
    DataTableComponent,
    DatePipe,
    DropdownMenuComponent,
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
      icon="file-sheet"
      [heading]="run().fileName"
      [subtitle]="subtitle()"
      [run]="run()"
    >
      <ng-container importActions>
        @if (isRecordTab()) {
          <app-import-search (searched)="list.search.set($event)" />
        }
        <app-dropdown-menu ariaLabel="Download" [items]="downloads()" (selected)="download($event)">
          <span menu-trigger class="link-btn"
            ><app-icon name="download" [size]="15" />Download</span
          >
        </app-dropdown-menu>
        @if (run().archivedAt) {
          <app-button data-testid="restore-import" [loading]="store.busy()" (pressed)="restore()">
            <span class="with-icon"><app-icon name="restore" [size]="15" />Restore import</span>
          </app-button>
        } @else if (run().status === 'processing') {
          <app-button (pressed)="go('progress')">View progress</app-button>
        } @else {
          <app-button variant="secondary" (pressed)="archiving.set(true)">
            <span class="with-icon"><app-icon name="archive" [size]="15" />Archive</span>
          </app-button>
          @if (canContinue()) {
            <app-button
              data-testid="continue-import"
              [variant]="canCorrect() ? 'secondary' : 'primary'"
              (pressed)="resume()"
              >Continue import</app-button
            >
          }
          @if (canCorrect()) {
            <app-button data-testid="upload-corrected" (pressed)="correcting.set(true)">
              <span class="with-icon"
                ><app-icon name="upload" [size]="15" />Upload corrected file</span
              >
            </app-button>
          }
        }
      </ng-container>
      <ng-container importStatus>
        @if (run().archivedAt) {
          <app-import-chip [chip]="{ label: 'Archived', tone: 'neutral' }" />
        }
        <app-import-chip [chip]="status()" />
      </ng-container>

      <app-kpi-tiles class="flush" ariaLabel="Import totals" [tiles]="tiles()" />

      @if (run().archivedAt) {
        <app-import-notice>
          Archived on {{ run().archivedAt | date: 'd MMM y' }} by {{ run().archivedByName }}.
          Restore this import to continue working on it.
        </app-import-notice>
      } @else if (run().status === 'processing') {
        <app-import-notice>This import is being processed in the background.</app-import-notice>
      } @else if (open() > 0 && run().counts.onboarded > 0) {
        <app-import-notice tone="warning">
          {{ plural(run().counts.onboarded, 'employee') }} onboarded. The
          {{ open() === 1 ? 'remaining record stays' : 'other ' + open() + ' records stay' }} in
          this import. Resolve {{ open() === 1 ? 'it' : 'them' }} here, or upload a corrected file
          when the missing information is available.
        </app-import-notice>
      }

      <app-tabs
        ariaLabel="Import records"
        [tabs]="tabs()"
        [value]="tab()"
        (valueChange)="tab.set($event)"
      />

      @if (tab() === 'revisions') {
        <app-data-table
          caption="Revisions"
          minWidth="820px"
          [columns]="revisionColumns"
          [rows]="revisions()"
          [trackBy]="trackRevision"
        >
          <ng-template appDataTableCell="file" let-row>
            <app-import-identity
              icon="file-sheet"
              [name]="row.fileName"
              [detail]="
                'Revision ' +
                row.revisionNumber +
                ' · ' +
                modeOf(row) +
                ' · ' +
                plural(row.fileRowCount, 'row')
              "
            />
          </ng-template>
          <ng-template appDataTableCell="uploaded" let-row>{{
            row.uploadedAt | date: 'd MMM y, HH:mm'
          }}</ng-template>
          <ng-template appDataTableCell="by" let-row>{{ row.uploadedByName }}</ng-template>
          <ng-template appDataTableCell="outcome" let-row>{{ outcomeOf(row) }}</ng-template>
          <ng-template appDataTableCell="status" let-row
            ><app-import-chip [chip]="revisionChip(row)"
          /></ng-template>
          <ng-template appDataTableCell="action" let-row>
            <button
              type="button"
              class="link-btn"
              [attr.aria-label]="'Download ' + row.fileName"
              [disabled]="!row.originalAvailable"
              (click)="download('original', row.revisionNumber)"
            >
              <app-icon name="download" [size]="15" />
            </button>
          </ng-template>
        </app-data-table>
      } @else if (tab() === 'history') {
        <app-data-table
          caption="History"
          emptyMessage="Nothing has happened yet"
          [columns]="historyColumns"
          [rows]="history.value() ?? []"
          [trackBy]="trackEvent"
          [loading]="history.isLoading()"
        >
          <ng-template appDataTableCell="summary" let-row>{{ row.summary }}</ng-template>
          <ng-template appDataTableCell="actor" let-row>{{
            row.actorName || 'Crownus'
          }}</ng-template>
          <ng-template appDataTableCell="time" let-row>{{
            row.createdAt | date: 'd MMM y, HH:mm'
          }}</ng-template>
        </app-data-table>
      } @else if (list.error(); as message) {
        <app-error-state [message]="message" [retryable]="true" (retry)="list.reload()" />
      } @else {
        <div>
          <app-data-table
            caption="Employees"
            minWidth="720px"
            emptyMessage="No employees here"
            [columns]="recordColumns"
            [rows]="list.rows()"
            [trackBy]="trackRecord"
            [loading]="list.loading()"
          >
            <ng-template appDataTableCell="employee" let-row>
              <app-import-identity
                [name]="row.name || row.workEmail || 'Unnamed employee'"
                [detail]="subtitleOf(row)"
              />
            </ng-template>
            <ng-template appDataTableCell="reason" let-row
              ><span class="long">{{ reasonOf(row) || '—' }}</span></ng-template
            >
            <ng-template appDataTableCell="status" let-row
              ><app-import-chip [chip]="chipOf(row)"
            /></ng-template>
            <ng-template appDataTableCell="latest" let-row>
              Revision {{ row.revisionNumber }}
              @if (row.lastActivityAt) {
                <span class="muted">· {{ row.lastActivityAt | date: 'd MMM' }}</span>
              }
            </ng-template>
            <ng-template appDataTableCell="action" let-row>
              <button
                type="button"
                class="link-btn"
                [attr.aria-label]="
                  (canResolve(row) ? 'Resolve ' : 'View ') + (row.name || 'row ' + row.rowNumber)
                "
                (click)="openRecord(row)"
              >
                {{ canResolve(row) ? 'Resolve' : 'View' }}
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
    </app-import-page>

    @if (opened(); as target) {
      <app-record-dialog [recordId]="target.id" [mode]="target.mode" (closed)="opened.set(null)" />
    }
    @if (correcting()) {
      <app-corrected-file-modal (closed)="correcting.set(false)" (uploaded)="onCorrected($event)" />
    }
    @if (archiving()) {
      <app-archive-import-modal
        [run]="archiveInfo()"
        (closed)="archiving.set(false)"
        (archived)="onArchived()"
      />
    }
  `,
  styleUrl: '../../ui/bulk-import/bulk-import.css',
})
export class ImportDetailComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly date = new DatePipe('en-US');
  protected readonly store = inject(BulkImportRunStore);

  protected readonly plural = plural;
  protected readonly run = computed(() => this.store.run()!);
  protected readonly tab = signal('all');
  protected readonly opened = signal<{
    readonly id: string;
    readonly mode: RecordDialogMode;
  } | null>(null);
  protected readonly correcting = signal(false);
  protected readonly archiving = signal(false);
  protected readonly isRecordTab = computed(() => RECORD_TABS.some((t) => t === this.tab()));
  private readonly filter = computed(() => RECORD_TABS.find((t) => t === this.tab()) ?? 'all');
  protected readonly list = importRecordList({ filter: this.filter });
  protected readonly history = loadResource({
    params: () =>
      this.tab() === 'history' ? { id: this.run().id, change: this.store.changes() } : undefined,
    stream: ({ params }) => this.api.history(params.id),
  });

  protected readonly status = computed(() => RUN_STATUS_CHIPS[this.run().status]);
  protected readonly subtitle = computed(() => {
    const run = this.run();
    return `${runLabel(run)} · Created ${this.date.transform(run.createdAt, 'd MMM y')} by ${run.createdByName}`;
  });
  /** People of this import who are neither onboarded nor already employees. */
  protected readonly open = computed(() => {
    // Waiting and failed people are part of "unresolved".
    const { unresolved, ready } = this.run().counts;
    return unresolved + ready;
  });
  protected readonly tiles = computed<readonly KpiTile[]>(() => {
    const { total, onboarded, updated } = this.run().counts;
    return [
      { label: 'Unique records', value: total },
      { label: 'Onboarded', value: onboarded, tone: 'success' },
      { label: 'Unresolved', value: this.open(), tone: this.open() ? 'warning' : 'neutral' },
      { label: 'Existing data updated', value: updated, tone: updated ? 'accent' : 'neutral' },
    ];
  });
  protected readonly tabs = computed(() => [
    { value: 'all', label: `All records ${this.run().counts.total}` },
    { value: 'onboarded', label: `Onboarded ${this.run().counts.onboarded}` },
    { value: 'unresolved', label: `Unresolved ${this.open()}` },
    { value: 'updated', label: 'Existing updates' },
    { value: 'revisions', label: `Revisions ${this.run().revisions.length}` },
    { value: 'history', label: 'History' },
  ]);
  protected readonly revisions = computed(() =>
    [...this.run().revisions].sort((a, b) => b.revisionNumber - a.revisionNumber),
  );
  /** There is something to confirm, or a file that was not taken to the end. */
  protected readonly canContinue = computed(() => {
    const { status, counts } = this.run();
    return (
      status === 'draft' ||
      status === 'in_review' ||
      counts.ready + counts.approved + counts.needsReview + counts.waiting + counts.failed > 0
    );
  });
  protected readonly canCorrect = computed(() => this.store.revision()?.status !== 'uploaded');
  protected readonly downloads = computed<MenuItem[]>(() => [
    {
      id: 'unresolved',
      label: 'Unresolved records',
      description: plural(this.open(), 'row'),
      disabled: this.open() === 0,
    },
    { id: 'full', label: 'Full roster', description: plural(this.run().counts.total, 'row') },
    {
      id: 'original',
      label: 'Original file',
      description: this.store.revision()?.fileName,
      disabled: !this.store.revision()?.originalAvailable,
    },
  ]);
  protected readonly archiveInfo = computed(() => ({
    ...this.run(),
    totalRecords: this.run().counts.total,
    onboardedCount: this.run().counts.onboarded,
    unresolvedCount: this.open(),
  }));

  protected readonly recordColumns: readonly DataTableColumn[] = [
    { key: 'employee', label: 'Employee', width: '280px' },
    { key: 'reason', label: 'Reason', wrap: true },
    { key: 'status', label: 'Status', width: '170px' },
    { key: 'latest', label: 'Latest attempt', width: '170px' },
    { key: 'action', label: 'Action', interactive: true, hideLabel: true, width: '104px' },
  ];
  protected readonly revisionColumns: readonly DataTableColumn[] = [
    { key: 'file', label: 'Revision / file', width: '300px' },
    { key: 'uploaded', label: 'Uploaded' },
    { key: 'by', label: 'Uploaded by' },
    { key: 'outcome', label: 'Outcome', wrap: true },
    { key: 'status', label: 'Status', width: '170px' },
    { key: 'action', label: 'Download', interactive: true, hideLabel: true, width: '64px' },
  ];
  protected readonly historyColumns: readonly DataTableColumn[] = [
    { key: 'summary', label: 'What happened', width: '55%', wrap: true },
    { key: 'actor', label: 'By' },
    { key: 'time', label: 'When' },
  ];
  protected readonly trackRecord = (row: ImportRecord): string => row.id;
  protected readonly trackRevision = (row: ImportRevision): string => String(row.revisionNumber);
  protected readonly trackEvent = (row: ImportEvent): string => row.id;

  constructor() {
    pollWhile(
      () => this.store.run()?.status === 'processing',
      5000,
      () => void this.store.reload(),
    );
  }

  protected chipOf(record: ImportRecord): ImportChip {
    return recordChip(record);
  }

  protected reasonOf(record: ImportRecord): string {
    return recordReason(record);
  }

  protected subtitleOf(record: ImportRecord): string {
    return recordSubtitle(record);
  }

  protected modeOf(revision: ImportRevision): string {
    return UPLOAD_MODES[revision.uploadMode];
  }

  protected revisionChip(revision: ImportRevision): ImportChip {
    return REVISION_CHIPS[revision.status];
  }

  protected outcomeOf(revision: ImportRevision): string {
    if (revision.status === 'frozen') {
      const updated = revision.updatedEmployeeCount
        ? `, ${revision.updatedEmployeeCount} updated`
        : '';
      return `${revision.createdEmployeeCount} onboarded${updated}, ${revision.unresolvedCount} unresolved`;
    }
    if (revision.status === 'validated')
      return `${revision.readyNewCount} ready, ${revision.unresolvedCount} unresolved`;
    return 'Not validated yet';
  }

  protected canResolve(record: ImportRecord): boolean {
    if (this.run().archivedAt || this.run().status === 'processing') return false;
    return (
      record.status === 'unresolved' ||
      record.status === 'failed' ||
      record.status === 'waiting_for_dependency'
    );
  }

  protected openRecord(record: ImportRecord): void {
    // A failed person without a known issue can still be corrected field by field.
    const mode = !this.canResolve(record)
      ? 'view'
      : record.issues.some((i) => i.blocking)
        ? 'resolve'
        : 'edit';
    this.opened.set({ id: record.id, mode });
  }

  protected resume(): void {
    const run = this.run();
    const link = importLink(run);
    void this.router.navigate(
      link.length > 2 ? link : [...link, run.counts.needsReview ? 'changes' : 'hierarchy'],
    );
  }

  protected go(step: string): void {
    void this.router.navigate(['/settings/bulk-onboarding', this.run().id, step]);
  }

  protected onCorrected(run: ImportRunRef): void {
    this.correcting.set(false);
    // Reusing the mapping skips the mapping step.
    this.go(run.currentStep === 'validate' ? 'validate' : 'map');
  }

  protected async onArchived(): Promise<void> {
    this.archiving.set(false);
    await this.store.reload();
    this.notifications.success('Import archived.');
  }

  protected async restore(): Promise<void> {
    if (await this.store.change((id) => this.api.restore(id)))
      this.notifications.success('Import restored.');
  }

  protected async download(kind: string, revision?: number): Promise<void> {
    const run = this.run();
    const original = run.revisions.find(
      (r) => r.revisionNumber === (revision ?? run.revisionNumber),
    );
    const name =
      kind === 'original' && original ? original.fileName : `${runLabel(run)}-${kind}.xlsx`;
    const options =
      kind === 'original' ? { revision: original?.revisionNumber } : { format: 'xlsx' as const };
    try {
      saveBlob(
        await firstValueFrom(this.api.download(run.id, kind as ImportDownload, options)),
        name,
      );
    } catch {
      // The global handler has already said what went wrong.
    }
  }
}
