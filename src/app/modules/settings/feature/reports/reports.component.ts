import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableHeaderDirective,
} from '../../../../shared/ui/data-table/data-table.component';
import { EmployeeColumnPickerComponent } from '../../../people/ui/employee-column-picker/employee-column-picker.component';
import { loadReportColumns, saveReportColumns } from '../../models/report-columns.storage';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { DateRangePickerComponent } from '../../../../shared/ui/date-range-picker/date-range-picker.component';
import {
  FieldIcon,
  FieldIconComponent,
} from '../../../../shared/ui/field-icon/field-icon.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { dateOnly } from '../../../../shared/data-access/api-params';
import { yearOptions } from '../../../leave/utils/leave-year-options';
import { NotificationService } from '../../../../core/services/notification.service';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { ReportsApiService } from '../../data-access/reports-api.service';
import {
  REPORTS,
  REPORT_MAX_RANGE_DAYS,
  ReportColumn,
  ReportDefinition,
  ReportExportFormat,
  ReportFilters,
  ReportId,
  ReportView,
} from '../../models/report.model';

const SEARCH_DEBOUNCE_MS = 300;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Inclusive day count between two yyyy-MM-dd dates. */
export function rangeDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** One preview cell as text; the file gets the raw value. */
export function formatCell(
  column: ReportColumn,
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') {
    if (column.format === 'percent') return `${formatRate(value)}%`;
    if (column.format === 'hours') return value.toFixed(2);
  }
  return String(value);
}

/**
 * Settings → Reports. Pick a report, set the filters, check the preview, then download it as Excel or CSV. The
 * download is built by the server from the same filters, so it always matches the preview. The rows are limited to
 * the people the viewer may see.
 */
@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent,
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DataTableHeaderDirective,
    DatePipe,
    DateRangePickerComponent,
    DropdownMenuComponent,
    EmptyStateComponent,
    EmployeeColumnPickerComponent,
    ErrorStateComponent,
    FieldIconComponent,
    InputComponent,
    SelectComponent,
  ],
  templateUrl: './reports.component.html',
  styles: [
    `
      /* Same ⊕ button as the employee list's fields trigger. */
      .report-fields-trigger {
        display: inline-grid;
        place-items: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--color-text-secondary);
        cursor: pointer;
        transition:
          background-color 120ms ease,
          color 120ms ease;
      }
      .report-fields-trigger:hover,
      .report-fields-trigger[aria-expanded='true'] {
        background: color-mix(in srgb, var(--color-text-primary) 6%, transparent);
        color: var(--color-text-primary);
      }
      .report-fields-trigger:focus-visible {
        outline: 2px solid var(--color-accent);
        outline-offset: 1px;
      }
      .report-fields-trigger svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
      }
      .report-title-row {
        display: flex;
        align-items: center;
        gap: 14px;
        margin: 4px 0 20px;
      }
      .report-title-icon {
        display: inline-grid;
        place-items: center;
        flex: none;
        width: 48px;
        height: 48px;
        border-radius: 12px;
        background: var(--color-accent-subtle);
        color: var(--color-accent);
      }
      :host ::ng-deep .report-title-icon svg {
        width: 22px;
        height: 22px;
      }
      .report-title-trigger {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        cursor: pointer;
        border-radius: 8px;
        padding: 2px 6px;
        margin-left: -6px;
      }
      .report-title-trigger:hover {
        background: color-mix(in srgb, var(--color-text-primary) 5%, transparent);
      }
      .report-title {
        margin: 0;
        font-size: 1.75rem;
        line-height: 1.2;
        font-weight: 700;
        color: var(--color-text-primary);
      }
      .report-title-trigger svg {
        width: 20px;
        height: 20px;
        fill: none;
        stroke: var(--color-text-primary);
        stroke-width: 2.25;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .report-filters {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 12px;
        padding-bottom: 16px;
        margin-bottom: 8px;
        border-bottom: 1px solid var(--color-border);
      }
      .report-filter {
        width: 15rem;
      }
      .report-search {
        width: min(100%, 30rem);
        margin-left: auto;
      }
      /* The totals row is the shared table's last row (it has no footer slot). */
      :host ::ng-deep .report-total-row td {
        font-weight: 600;
        background: var(--color-surface-muted);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(ReportsApiService);
  private readonly notifications = inject(NotificationService);
  private readonly permissions = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);

  /** Today's local date; a field so a test can fix it. */
  today: Date = new Date();
  /** The browser download; a field so a test can stand in for it. */
  saveFile = (blob: Blob, fileName: string): void => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  /** The reports this tenant has the modules for and this user has the permissions for. */
  protected readonly reports: readonly ReportDefinition[] = REPORTS.filter(
    (r) =>
      r.modules.every((m) => this.permissions.hasModule(m)) &&
      r.permissions.every((p) => this.permissions.hasPermission(p)),
  );
  protected readonly reportOptions: readonly SelectOption[] = this.reports.map((r) => ({
    value: r.id,
    label: r.label,
  }));
  /** The title's menu: every report this user can open. */
  protected readonly reportMenuItems: MenuItem[] = this.reportOptions.map((o) => ({
    id: o.value,
    label: o.label,
  }));
  protected readonly maxRangeDays = REPORT_MAX_RANGE_DAYS;

  readonly reportId = signal<ReportId>(this.reports[0]?.id ?? 'attendance-summary');
  readonly from = signal('');
  readonly to = signal('');
  readonly departmentId = signal<string | null>(null);
  readonly projectId = signal<string | null>(null);
  readonly search = signal('');
  readonly leaveTypeId = signal<string | null>(null);
  /** The ticked status chips of the open report (none = all). */
  readonly statuses = signal<readonly string[]>(this.reports[0]?.defaultStatuses ?? []);
  readonly includeDaysOff = signal(false);
  /** Year reports (leave balance): the year shown, this year until changed. */
  readonly year = signal(new Date().getFullYear());
  readonly negativeOnly = signal(false);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly report = signal<ReportView | null>(null);
  readonly exporting = signal<ReportExportFormat | null>(null);

  readonly definition = computed(() => REPORTS.find((r) => r.id === this.reportId()) ?? REPORTS[0]);

  /** Each report's chosen column keys, read from this browser the first time the report is opened. */
  private readonly columnChoices = signal<Partial<Record<ReportId, string[]>>>({});
  readonly columnKeys = computed(() => {
    const definition = this.definition();
    return (
      this.columnChoices()[definition.id] ??
      loadReportColumns(definition.columnsStorageKey, definition.columns, definition.defaultColumns)
    );
  });
  /** The shown columns in table/file order: the preview and the download both use this. */
  readonly visibleColumns = computed(() => {
    const keys = new Set(this.columnKeys());
    return this.definition().columns.filter((c) => c.locked || keys.has(c.key));
  });

  /** The Export button's menu. */
  protected readonly exportItems: MenuItem[] = [
    { id: 'xlsx', label: 'Export Excel' },
    { id: 'csv', label: 'Export CSV' },
  ];

  /** The employee list's fields panel, reused for the report's columns. */
  readonly fieldsPanelOpen = signal(false);
  /** The shared table's columns: the shown report columns plus the ⊕ fields button column. */
  readonly tableColumns = computed<readonly DataTableColumn[]>(() => [
    ...this.visibleColumns().map((c) => ({
      key: c.key,
      label: c.label,
      align: this.isNumeric(c) ? ('end' as const) : undefined,
    })),
    { key: 'fields', label: 'Fields', hideLabel: true, shrink: true },
  ]);
  /** Preview rows as text, then the totals row. */
  readonly tableRows = computed<readonly ReportTableRow[]>(() => {
    const report = this.report();
    if (!report) return [];
    const columns = this.visibleColumns();
    const rows: ReportTableRow[] = report.rows.map((row, index) => ({
      id: `row-${index}`,
      total: false,
      cells: Object.fromEntries(columns.map((c) => [c.key, this.cellText(row, c)])),
      danger: columns.filter((c) => this.isDanger(c, row[c.key])).map((c) => c.key),
    }));
    rows.push({
      id: 'total',
      total: true,
      cells: Object.fromEntries(
        columns.map((c, index) => [
          c.key,
          index === 0 ? this.totalLabel() : this.totalText(report, c),
        ]),
      ),
      danger: columns.filter((c) => this.isDanger(c, report.totals[c.key])).map((c) => c.key),
    });
    return rows;
  });
  protected readonly trackRow = (row: ReportTableRow): string => row.id;
  protected readonly rowClass = (row: ReportTableRow): string =>
    row.total ? 'report-total-row' : '';

  readonly maxDate = computed(() => dateOnly(this.today));
  /** Last year, this year and next year, as on Leave → Entitlements. */
  protected yearOptions: readonly SelectOption[] = yearOptions();
  readonly rangeError = computed(() => {
    if (this.definition().yearFilter || this.definition().asOfToday) return '';
    if (!this.from() || !this.to()) return 'Pick a date range.';
    return rangeDays(this.from(), this.to()) > REPORT_MAX_RANGE_DAYS
      ? `Pick a range of ${REPORT_MAX_RANGE_DAYS} days or fewer.`
      : '';
  });
  readonly departmentOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: 'All departments' },
    ...(this.report()?.departments ?? []).map((d) => ({ value: d.id, label: d.name })),
  ]);
  readonly projectOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: 'All projects' },
    ...(this.report()?.projects ?? []).map((p) => ({ value: p.id, label: p.name })),
  ]);
  readonly leaveTypeOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: 'All leave types' },
    ...(this.report()?.leaveTypes ?? []).map((t) => ({ value: t.id, label: t.name })),
  ]);
  /** The tile beside the title: what the report is about. */
  readonly reportIcon = computed<FieldIcon>(() => REPORT_ICONS[this.reportId()] ?? 'calendar');
  readonly canExport = computed(
    () => !this.rangeError() && !this.loading() && (this.report()?.rows.length ?? 0) > 0,
  );
  /** The words after the count in the totals row. */
  readonly totalLabel = computed(() => {
    const count = this.report()?.totalCount ?? 0;
    const [one, many] = this.definition().rowNoun;
    return `${count} ${count === 1 ? one : many}`;
  });

  private loadSub: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
    });
  }

  ngOnInit(): void {
    // This month so far: the most common "send me the attendance" ask.
    const start = new Date(this.today.getFullYear(), this.today.getMonth(), 1);
    this.from.set(dateOnly(start));
    this.to.set(dateOnly(this.today));
    this.year.set(this.today.getFullYear());
    this.yearOptions = yearOptions(this.today);
    this.load();
  }

  onReportChange(value: string): void {
    const next = this.reports.find((r) => r.id === value);
    if (!next || next.id === this.reportId()) return;
    this.reportId.set(next.id);
    this.projectId.set(null);
    this.leaveTypeId.set(null);
    this.statuses.set(next.defaultStatuses);
    this.report.set(null);
    this.load();
  }

  onRangeChange(range: { from: string; to: string }): void {
    this.from.set(range.from);
    this.to.set(range.to);
    this.load();
  }

  onYearChange(value: string): void {
    const year = Number(value);
    if (!Number.isInteger(year) || year === this.year()) return;
    this.year.set(year);
    this.load();
  }

  onNegativeOnlyChange(value: boolean): void {
    this.negativeOnly.set(value);
    this.load();
  }

  onDepartmentChange(value: string): void {
    this.departmentId.set(value || null);
    this.load();
  }

  /** Ticks or unticks one status chip. */
  toggleStatus(status: string): void {
    const next = new Set(this.statuses());
    if (next.has(status)) next.delete(status);
    else next.add(status);
    this.statuses.set(
      this.definition()
        .statusOptions.map((s) => s.value)
        .filter((v) => next.has(v)),
    );
    this.load();
  }

  isStatusOn(status: string): boolean {
    return this.statuses().includes(status);
  }

  onIncludeDaysOffChange(value: boolean): void {
    this.includeDaysOff.set(value);
    this.load();
  }

  onLeaveTypeChange(value: string): void {
    this.leaveTypeId.set(value || null);
    this.load();
  }

  onProjectChange(value: string): void {
    this.projectId.set(value || null);
    this.load();
  }

  onSearchChange(value: string): void {
    this.search.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(), SEARCH_DEBOUNCE_MS);
  }

  load(): void {
    this.loadSub?.unsubscribe();
    if (this.reports.length === 0 || this.rangeError()) {
      this.report.set(null);
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.loadSub = this.api
      .run(this.reportId(), this.filters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (report) => {
          this.report.set(report);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.error.set(problemDetail(error) ?? 'The report could not be loaded.');
          this.loading.set(false);
        },
      });
  }

  onExportChosen(id: string): void {
    if (id === 'xlsx' || id === 'csv') this.export(id);
  }

  export(format: ReportExportFormat): void {
    if (!this.canExport() || this.exporting()) return;
    this.exporting.set(format);
    this.api
      .exportReport(
        this.reportId(),
        this.filters(),
        format,
        this.visibleColumns().map((c) => c.key),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (file) => {
          this.saveFile(file.blob, file.fileName);
          this.exporting.set(null);
        },
        error: () => {
          this.notifications.error('The file could not be downloaded. Try again.');
          this.exporting.set(null);
        },
      });
  }

  /** From the shared column picker: applies to the preview and the download, and is kept on this browser. */
  onColumnsChange(keys: readonly string[]): void {
    const definition = this.definition();
    this.columnChoices.update((choices) => ({ ...choices, [definition.id]: [...keys] }));
    saveReportColumns(definition.columnsStorageKey, keys);
  }

  cellText(row: Readonly<Record<string, string | number | null>>, column: ReportColumn): string {
    return formatCell(column, row[column.key]);
  }

  /** The totals-row cell for a column: blank for columns without a total. */
  totalText(report: ReportView, column: ReportColumn): string {
    return column.key in report.totals ? formatCell(column, report.totals[column.key]) : '';
  }

  /** A value on the bad side of a column that marks it: remaining leave below zero, short hours above zero, more
   * than 100% of an estimate used, under half of a meeting attended. */
  isDanger(column: ReportColumn, value: string | number | null | undefined): boolean {
    if (typeof value !== 'number') return false;
    return (
      (column.negativeIsDanger === true && value < 0) ||
      (column.positiveIsDanger === true && value > 0) ||
      (column.dangerAbove !== undefined && value > column.dangerAbove) ||
      (column.dangerBelow !== undefined && value < column.dangerBelow)
    );
  }

  isNumeric(column: ReportColumn): boolean {
    return column.format === 'number' || column.format === 'percent' || column.format === 'hours';
  }

  private filters(): ReportFilters {
    return {
      from: this.from(),
      to: this.to(),
      departmentId: this.departmentId(),
      projectId: this.definition().projectFilter ? this.projectId() : null,
      leaveTypeId: this.definition().leaveTypeFilter ? this.leaveTypeId() : null,
      search: this.search(),
      statuses: this.definition().statusOptions.length > 0 ? this.statuses() : [],
      includeDaysOff: this.definition().daysOffFilter && this.includeDaysOff(),
      year: this.year(),
      negativeOnly: this.definition().negativeFilter && this.negativeOnly(),
    };
  }
}

/** Tile icon per report; unlisted reports are about attendance days, so they get the calendar. */
const REPORT_ICONS: Partial<Record<ReportId, FieldIcon>> = {
  timesheet: 'clock',
  overtime: 'clock',
  productivity: 'layers',
  'leave-balance': 'tag',
  'leave-taken': 'tag',
  'leave-approvals': 'tag',
  'employee-directory': 'users',
  'joiners-leavers': 'users',
  'checklist-progress': 'status',
  'task-delivery': 'flag',
  'project-hours': 'folder',
  'milestone-progress': 'flag',
  'meeting-attendance': 'video',
  'attendance-alerts': 'filter',
};

/** One row of the shared table: cell text by column key. */
interface ReportTableRow {
  id: string;
  total: boolean;
  cells: Readonly<Record<string, string>>;
  /** Column keys whose value is shown in the danger colour. */
  danger: readonly string[];
}

/** Up to one decimal place, no trailing ".0" (52.4, 100). */
function formatRate(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function problemDetail(error: HttpErrorResponse): string | null {
  const body: unknown = error.error;
  if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string')
    return body.detail;
  return null;
}
