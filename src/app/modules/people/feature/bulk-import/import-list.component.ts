import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { pollWhile } from '../../../../core/clock/poll-while';
import { toApiError } from '../../../../core/errors/api-error';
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
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterFieldConfig,
} from '../../../../shared/ui/filter-bar/filter-bar.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ListPagerComponent } from '../../../../shared/ui/list-pager/list-pager.component';
import { TabsComponent } from '../../../../shared/ui/tabs/tabs.component';
import { dateOnly } from '../../../../shared/data-access/api-params';
import { saveBlob } from '../../../../shared/utils/save-blob.util';
import { loadResource } from '../../../../shared/utils/load-resource';
import { LegalEntityStore } from '../../../organization/state/legal-entity.store';
import { BulkImportApiService } from '../../data-access/bulk-import-api.service';
import {
  ImportRunList,
  ImportRunListItem,
  ImportTab,
  RUN_STATUS_CHIPS,
  importLink,
  runLabel,
} from '../../models/bulk-import.model';
import { ImportPageComponent } from '../../ui/bulk-import/import-page.component';
import {
  ImportChipComponent,
  ImportFileComponent,
  ImportNoticeComponent,
  ImportSearchComponent,
} from '../../ui/bulk-import/import-parts.component';
import { ArchiveImportModalComponent } from './modals/archive-import-modal.component';

const PAGE_SIZE = 20;
const TABS: readonly {
  readonly value: ImportTab;
  readonly label: string;
  readonly noun: string;
}[] = [
  { value: 'all', label: 'All imports', noun: 'active imports' },
  { value: 'in_progress', label: 'In progress', noun: 'imports in progress' },
  { value: 'needs_attention', label: 'Needs attention', noun: 'imports that need attention' },
  { value: 'completed', label: 'Completed', noun: 'completed imports' },
  { value: 'archived', label: 'Archived', noun: 'archived imports' },
];

const VIEW: MenuItem = {
  id: 'view',
  label: 'View import',
  iconPath:
    'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
};
const DOWNLOAD: MenuItem = {
  id: 'download',
  label: 'Download records',
  iconPath: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
};
const ARCHIVE: MenuItem = {
  id: 'archive',
  label: 'Archive import',
  iconPath: 'M3 4h18v5H3zM5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4',
  dividerBefore: true,
};

/** Settings › Bulk Onboarding: every import of the company, with what is left to do in each. */
@Component({
  selector: 'app-import-list',
  standalone: true,
  imports: [
    ArchiveImportModalComponent,
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DatePipe,
    DropdownMenuComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    FilterBarComponent,
    IconComponent,
    ImportChipComponent,
    ImportFileComponent,
    ImportNoticeComponent,
    ImportPageComponent,
    ImportSearchComponent,
    ListPagerComponent,
    TabsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="users"
      heading="Bulk Onboarding"
      subtitle="Manage employee imports, corrections and progress."
    >
      <ng-container importActions>
        <app-import-search label="Search imports" (searched)="setSearch($event)" />
        <app-filter-bar
          [fields]="filterFields"
          [values]="filters()"
          (fieldChanged)="setFilter($event)"
        />
        <app-button data-testid="new-import" [disabled]="!legalEntityId()" (pressed)="newImport()">
          <span class="with-icon"><app-icon name="plus" [size]="15" />New import</span>
        </app-button>
      </ng-container>

      @if (!legalEntityId()) {
        <app-empty-state
          title="No company selected"
          description="Select a company from the top navigation to see its imports."
        />
      } @else {
        <app-tabs
          ariaLabel="Imports"
          [tabs]="tabs()"
          [value]="tab()"
          (valueChange)="setTab($event)"
        />
        @if (archivedTab()) {
          <app-import-notice>
            Archived imports are read-only. Restore an import to continue onboarding or edit its
            unresolved records.
          </app-import-notice>
        }
        @if (list.error() && !page()) {
          <app-error-state [message]="errorMessage()" [retryable]="true" (retry)="list.reload()" />
        } @else {
          <div>
            <app-data-table
              caption="Imports"
              minWidth="820px"
              [columns]="columns()"
              [rows]="page()?.items ?? []"
              [trackBy]="trackById"
              [loading]="!page()"
              [emptyMessage]="
                narrowed()
                  ? 'No imports match'
                  : archivedTab()
                    ? 'No archived imports'
                    : 'No imports yet'
              "
              [emptyDescription]="
                narrowed()
                  ? 'Change the search or the filter.'
                  : archivedTab()
                    ? ''
                    : 'Upload an employee file to onboard many people at once.'
              "
              [rowClickable]="true"
              (rowClicked)="open($any($event))"
            >
              <ng-template appDataTableCell="file" let-row
                ><app-import-file [run]="row"
              /></ng-template>
              <ng-template appDataTableCell="createdBy" let-row>{{
                row.createdByName
              }}</ng-template>
              <ng-template appDataTableCell="total" let-row>{{ row.totalRecords }}</ng-template>
              <ng-template appDataTableCell="onboarded" let-row>{{
                row.onboardedCount
              }}</ng-template>
              <ng-template appDataTableCell="unresolved" let-row>{{
                row.status === 'draft' || row.status === 'processing' ? '—' : row.unresolvedCount
              }}</ng-template>
              <ng-template appDataTableCell="status" let-row
                ><app-import-chip [chip]="chipOf(row)"
              /></ng-template>
              <ng-template appDataTableCell="activity" let-row>{{
                row.lastActivityAt | date: 'd MMM, HH:mm'
              }}</ng-template>
              <ng-template appDataTableCell="archivedAt" let-row>{{
                row.archivedAt | date: 'd MMM y'
              }}</ng-template>
              <ng-template appDataTableCell="archivedBy" let-row>{{
                row.archivedByName
              }}</ng-template>
              <ng-template appDataTableCell="actions" let-row>
                <div class="row-actions">
                  @if (row.archivedAt) {
                    <app-button
                      variant="secondary"
                      size="sm"
                      [disabled]="restoring() !== null"
                      [loading]="restoring() === row.id"
                      (pressed)="restore(row)"
                    >
                      <span class="with-icon"><app-icon name="restore" [size]="14" />Restore</span>
                    </app-button>
                  }
                  <app-dropdown-menu
                    [floating]="true"
                    [items]="menuFor(row)"
                    [ariaLabel]="'Actions for ' + row.fileName"
                    (selected)="runAction($event, row)"
                  >
                    <span
                      menu-trigger
                      class="kebab"
                      [attr.aria-label]="'Actions for ' + row.fileName"
                      >⋮</span
                    >
                  </app-dropdown-menu>
                </div>
              </ng-template>
            </app-data-table>
            <app-list-pager
              [page]="pageNumber()"
              [pageSize]="pageSize"
              [total]="page()?.total ?? 0"
              [noun]="noun()"
              (pageChanged)="pageNumber.set($event)"
            />
          </div>
        }
      }
    </app-import-page>

    @if (archiving(); as run) {
      <app-archive-import-modal
        [run]="run"
        (closed)="archiving.set(null)"
        (archived)="onArchived()"
      />
    }
  `,
  styleUrl: '../../ui/bulk-import/bulk-import.css',
})
export class ImportListComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationService);
  protected readonly legalEntityId = inject(LegalEntityStore).selectedLegalEntityId;

  protected readonly pageSize = PAGE_SIZE;
  protected readonly tab = signal<ImportTab>(tabFrom(this.route.snapshot.queryParamMap.get('tab')));
  protected readonly search = signal('');
  protected readonly filters = signal<Record<string, readonly string[]>>({});
  protected readonly pageNumber = signal(1);
  protected readonly archiving = signal<ImportRunListItem | null>(null);
  protected readonly restoring = signal<string | null>(null);

  protected readonly list = loadResource({
    params: () => {
      const legalEntityId = this.legalEntityId();
      if (!legalEntityId) return undefined;
      return {
        legalEntityId,
        tab: this.tab(),
        search: this.search(),
        status: this.filters()['status']?.[0] ?? '',
        createdFrom: daysAgo(this.filters()['created']?.[0]),
        page: this.pageNumber(),
        pageSize: PAGE_SIZE,
      };
    },
    stream: ({ params }) => this.api.list(params),
  });
  /** The last answer stays on screen, tab counts included, while the next one loads. */
  protected readonly page = signal<ImportRunList | null>(null);

  protected readonly archivedTab = computed(() => this.tab() === 'archived');
  protected readonly narrowed = computed(
    () => !!this.search() || Object.values(this.filters()).some((v) => v.length > 0),
  );
  protected readonly noun = computed(() => TABS.find((t) => t.value === this.tab())!.noun);
  protected readonly errorMessage = computed(
    () => toApiError(this.list.error(), 'The imports could not be loaded.').message,
  );
  protected readonly tabs = computed(() => {
    const counts = this.page()?.counts;
    const byTab: Record<ImportTab, number | undefined> = {
      all: counts?.all,
      in_progress: counts?.inProgress,
      needs_attention: counts?.needsAttention,
      completed: counts?.completed,
      archived: counts?.archived,
    };
    return TABS.map((t) => ({
      value: t.value,
      label: `${t.label} ${byTab[t.value] ?? ''}`.trim(),
    }));
  });

  protected readonly columns = computed<readonly DataTableColumn[]>(() => {
    const counts: DataTableColumn[] = [
      { key: 'total', label: 'Total', width: '68px' },
      { key: 'onboarded', label: 'Onboarded', width: '96px' },
      { key: 'unresolved', label: 'Unresolved', width: '96px' },
    ];
    const actions: DataTableColumn = {
      key: 'actions',
      label: 'Actions',
      interactive: true,
      hideLabel: true,
      width: this.archivedTab() ? '150px' : '64px',
    };
    return this.archivedTab()
      ? [
          { key: 'file', label: 'Import file', width: '220px' },
          ...counts,
          { key: 'status', label: 'Status when archived', width: '172px' },
          { key: 'archivedAt', label: 'Archived date', width: '128px' },
          { key: 'archivedBy', label: 'Archived by', width: '140px' },
          actions,
        ]
      : [
          { key: 'file', label: 'Import file', width: '220px' },
          { key: 'createdBy', label: 'Created by', width: '160px' },
          ...counts,
          { key: 'status', label: 'Status', width: '172px' },
          { key: 'activity', label: 'Last activity', width: '128px' },
          actions,
        ];
  });

  protected readonly filterFields: readonly FilterFieldConfig[] = [
    {
      key: 'status',
      label: 'Status',
      icon: 'status',
      kind: 'single',
      options: Object.entries(RUN_STATUS_CHIPS).map(([value, chip]) => ({
        value,
        label: chip.label,
      })),
    },
    {
      key: 'created',
      label: 'Created',
      icon: 'calendar',
      kind: 'single',
      options: [
        { value: '7', label: 'Last 7 days' },
        { value: '30', label: 'Last 30 days' },
        { value: '90', label: 'Last 90 days' },
      ],
    },
  ];

  constructor() {
    let company = untracked(this.legalEntityId);
    effect(() => {
      const next = this.legalEntityId();
      if (next === company) return;
      company = next;
      this.page.set(null);
      this.pageNumber.set(1);
    });
    effect(() => {
      if (this.list.hasValue()) this.page.set(this.list.value());
    });
    pollWhile(
      () => !!this.page()?.items.some((run) => run.status === 'processing'),
      5000,
      () => this.list.reload(),
    );
  }

  protected readonly trackById = (row: ImportRunListItem): string => row.id;

  protected chipOf(run: ImportRunListItem) {
    return RUN_STATUS_CHIPS[run.status];
  }

  protected menuFor(run: ImportRunListItem): MenuItem[] {
    if (run.archivedAt) return [VIEW, DOWNLOAD];
    return [VIEW, DOWNLOAD, { ...ARCHIVE, disabled: run.status === 'processing' }];
  }

  protected setTab(tab: string): void {
    this.tab.set(tabFrom(tab));
    this.pageNumber.set(1);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'all' ? null : tab },
      replaceUrl: true,
    });
  }

  protected setSearch(text: string): void {
    this.search.set(text);
    this.pageNumber.set(1);
  }

  protected setFilter(change: { readonly key: string; readonly values: string[] }): void {
    this.filters.update((filters) => ({ ...filters, [change.key]: change.values }));
    this.pageNumber.set(1);
  }

  protected newImport(): void {
    void this.router.navigate(['/settings/bulk-onboarding/new']);
  }

  protected open(run: ImportRunListItem): void {
    void this.router.navigate(importLink(run));
  }

  protected runAction(action: string, run: ImportRunListItem): void {
    if (action === 'view') this.open(run);
    if (action === 'archive') this.archiving.set(run);
    if (action === 'download') void this.download(run);
  }

  protected onArchived(): void {
    this.archiving.set(null);
    this.notifications.success('Import archived. You can restore it from the Archived tab.');
    this.list.reload();
  }

  protected async restore(run: ImportRunListItem): Promise<void> {
    this.restoring.set(run.id);
    try {
      await firstValueFrom(this.api.restore(run.id));
      this.notifications.success(`${runLabel(run)} is active again.`);
      this.list.reload();
    } catch (error) {
      this.notifications.error(toApiError(error, 'The import could not be restored.').message);
    } finally {
      this.restoring.set(null);
    }
  }

  private async download(run: ImportRunListItem): Promise<void> {
    try {
      saveBlob(
        await firstValueFrom(this.api.download(run.id, 'full', { format: 'xlsx' })),
        `${runLabel(run)}-employees.xlsx`,
      );
    } catch {
      // The global handler has already said what went wrong.
    }
  }
}

function tabFrom(value: string | null): ImportTab {
  return TABS.find((t) => t.value === value)?.value ?? 'all';
}

function daysAgo(days: string | undefined): string {
  if (!days) return '';
  const date = new Date();
  date.setDate(date.getDate() - Number(days));
  return dateOnly(date);
}
