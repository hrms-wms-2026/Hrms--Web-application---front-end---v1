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
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DateRangePickerComponent } from '../../../../shared/ui/date-range-picker/date-range-picker.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { dateOnly } from '../../../../shared/data-access/api-params';
import { NotificationService } from '../../../../core/services/notification.service';
import { ReportsApiService } from '../../data-access/reports-api.service';
import {
  ATTENDANCE_SUMMARY_COLUMNS,
  AttendanceSummaryColumnKey,
  AttendanceSummaryReport,
  AttendanceSummaryRow,
  DEFAULT_ATTENDANCE_SUMMARY_COLUMNS,
  REPORTS,
  REPORT_MAX_RANGE_DAYS,
  ReportExportFormat,
  ReportFilters,
  ReportId,
} from '../../models/report.model';

const SEARCH_DEBOUNCE_MS = 300;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Each user's chosen attendance summary columns, on this browser. */
export const ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY = 'crownus.reports.attendanceSummary.columns';

/** The saved column keys that still exist, locked ones always included; the defaults when nothing valid is saved. */
export function readSavedColumns(raw: string | null): AttendanceSummaryColumnKey[] {
  let saved: unknown;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const keys = new Set(Array.isArray(saved) ? saved.filter((k) => typeof k === 'string') : []);
  if (keys.size === 0) return [...DEFAULT_ATTENDANCE_SUMMARY_COLUMNS];
  return ATTENDANCE_SUMMARY_COLUMNS.filter((c) => c.locked || keys.has(c.key)).map((c) => c.key);
}

/** Inclusive day count between two yyyy-MM-dd dates. */
export function rangeDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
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
    DatePipe,
    DateRangePickerComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    InputComponent,
    SelectComponent,
  ],
  templateUrl: './reports.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsComponent implements OnInit {
  private readonly api = inject(ReportsApiService);
  private readonly notifications = inject(NotificationService);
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

  protected readonly reportOptions: readonly SelectOption[] = REPORTS.map((r) => ({
    value: r.id,
    label: r.label,
  }));
  protected readonly maxRangeDays = REPORT_MAX_RANGE_DAYS;

  readonly reportId = signal<ReportId>('attendance-summary');
  readonly from = signal('');
  readonly to = signal('');
  readonly departmentId = signal<string | null>(null);
  readonly search = signal('');

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly report = signal<AttendanceSummaryReport | null>(null);
  readonly exporting = signal<ReportExportFormat | null>(null);

  protected readonly allColumns = ATTENDANCE_SUMMARY_COLUMNS;
  readonly columnKeys = signal<AttendanceSummaryColumnKey[]>(
    readSavedColumns(readStorage(ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY)),
  );
  readonly columnsOpen = signal(false);
  /** The shown columns in table/file order: the preview and the download both use this. */
  readonly visibleColumns = computed(() => {
    const keys = new Set(this.columnKeys());
    return ATTENDANCE_SUMMARY_COLUMNS.filter((c) => c.locked || keys.has(c.key));
  });
  readonly hiddenCount = computed(
    () => ATTENDANCE_SUMMARY_COLUMNS.length - this.visibleColumns().length,
  );

  readonly definition = computed(() => REPORTS.find((r) => r.id === this.reportId()) ?? REPORTS[0]);
  readonly maxDate = computed(() => dateOnly(this.today));
  readonly rangeError = computed(() => {
    if (!this.from() || !this.to()) return 'Pick a date range.';
    return rangeDays(this.from(), this.to()) > REPORT_MAX_RANGE_DAYS
      ? `Pick a range of ${REPORT_MAX_RANGE_DAYS} days or fewer.`
      : '';
  });
  readonly departmentOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: 'All departments' },
    ...(this.report()?.departments ?? []).map((d) => ({ value: d.id, label: d.name })),
  ]);
  readonly canExport = computed(
    () => !this.rangeError() && !this.loading() && (this.report()?.rows.length ?? 0) > 0,
  );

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
    this.load();
  }

  onRangeChange(range: { from: string; to: string }): void {
    this.from.set(range.from);
    this.to.set(range.to);
    this.load();
  }

  onDepartmentChange(value: string): void {
    this.departmentId.set(value || null);
    this.load();
  }

  onSearchChange(value: string): void {
    this.search.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(), SEARCH_DEBOUNCE_MS);
  }

  load(): void {
    this.loadSub?.unsubscribe();
    if (this.rangeError()) {
      this.report.set(null);
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.loadSub = this.api
      .attendanceSummary(this.filters())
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

  export(format: ReportExportFormat): void {
    if (!this.canExport() || this.exporting()) return;
    this.exporting.set(format);
    this.api
      .exportAttendanceSummary(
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

  isColumnShown(key: AttendanceSummaryColumnKey): boolean {
    return this.visibleColumns().some((c) => c.key === key);
  }

  /** Locked columns (employee no, name) cannot be turned off. */
  toggleColumn(key: AttendanceSummaryColumnKey): void {
    if (ATTENDANCE_SUMMARY_COLUMNS.find((c) => c.key === key)?.locked) return;
    const next = new Set(this.columnKeys());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.saveColumns(
      ATTENDANCE_SUMMARY_COLUMNS.filter((c) => c.locked || next.has(c.key)).map((c) => c.key),
    );
  }

  resetColumns(): void {
    this.saveColumns([...DEFAULT_ATTENDANCE_SUMMARY_COLUMNS]);
  }

  /** One cell of the preview, as text. */
  cellText(row: AttendanceSummaryRow, key: AttendanceSummaryColumnKey): string {
    const value = row[key];
    if (value === null || value === '') return '—';
    if (key === 'attendanceRate' && typeof value === 'number') return `${formatRate(value)}%`;
    return String(value);
  }

  /** The totals-row cell for a column: blank for text columns. */
  totalText(report: AttendanceSummaryReport, key: AttendanceSummaryColumnKey): string {
    const totals = report.totals;
    switch (key) {
      case 'workingDays':
      case 'presentDays':
      case 'lateDays':
      case 'absentDays':
      case 'leaveDays':
        return String(totals[key]);
      case 'pendingDays':
        return String(report.rows.reduce((sum, row) => sum + row.pendingDays, 0));
      case 'attendanceRate':
        return totals.attendanceRate === null ? '—' : `${formatRate(totals.attendanceRate)}%`;
      default:
        return '';
    }
  }

  private saveColumns(keys: AttendanceSummaryColumnKey[]): void {
    this.columnKeys.set(keys);
    try {
      localStorage.setItem(ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY, JSON.stringify(keys));
    } catch {
      // Private mode or a full quota: the choice still applies for this visit.
    }
  }

  private filters(): ReportFilters {
    return {
      from: this.from(),
      to: this.to(),
      departmentId: this.departmentId(),
      search: this.search(),
    };
  }
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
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
