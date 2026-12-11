import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toHttpParams } from '../../../shared/data-access/api-params';
import {
  AttendanceSummaryReport,
  ReportExportFormat,
  ReportFile,
  ReportFilters,
  ReportId,
  ReportView,
  TIMESHEET_PREVIEW_LIMIT,
  TimesheetReport,
} from '../models/report.model';

/**
 * Backend: ReportsController - api/v1/reports. Each report has a JSON preview and an `/export` download that take
 * the same filters, so the file always matches what the page shows.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/reports`;

  /** Any report as table rows. */
  run(reportId: ReportId, filters: ReportFilters): Observable<ReportView> {
    return reportId === 'timesheet'
      ? this.timesheet(filters).pipe(map(timesheetView))
      : this.attendanceSummary(filters).pipe(map(attendanceSummaryView));
  }

  attendanceSummary(filters: ReportFilters): Observable<AttendanceSummaryReport> {
    return this.http.get<AttendanceSummaryReport>(`${this.baseUrl}/attendance-summary`, {
      params: toHttpParams(paramValues(filters)),
    });
  }

  /** The first TIMESHEET_PREVIEW_LIMIT rows; totals cover every row. */
  timesheet(filters: ReportFilters): Observable<TimesheetReport> {
    return this.http.get<TimesheetReport>(`${this.baseUrl}/timesheet`, {
      params: toHttpParams({
        ...paramValues(filters),
        projectId: filters.projectId ?? '',
        previewLimit: TIMESHEET_PREVIEW_LIMIT,
      }),
    });
  }

  /** `columns` are the column keys to write (repeated `columns=` params); the server always adds no + name. */
  exportReport(
    reportId: ReportId,
    filters: ReportFilters,
    format: ReportExportFormat,
    columns: readonly string[],
  ): Observable<ReportFile> {
    const projectId = reportId === 'timesheet' ? (filters.projectId ?? '') : '';
    return this.http
      .get(`${this.baseUrl}/${reportId}/export`, {
        params: toHttpParams({ ...paramValues(filters), projectId, format, columns }),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => ({
          blob: response.body ?? new Blob(),
          fileName:
            fileNameFrom(response.headers.get('Content-Disposition')) ??
            `${reportId}-${filters.from}-to-${filters.to}.${format}`,
        })),
      );
  }
}

function paramValues(filters: ReportFilters) {
  return {
    from: filters.from,
    to: filters.to,
    departmentId: filters.departmentId ?? '',
    search: filters.search.trim(),
  };
}

export function attendanceSummaryView(report: AttendanceSummaryReport): ReportView {
  const t = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: t.employees,
    totals: {
      workingDays: t.workingDays,
      presentDays: t.presentDays,
      lateDays: t.lateDays,
      absentDays: t.absentDays,
      leaveDays: t.leaveDays,
      pendingDays: report.rows.reduce((sum, row) => sum + row.pendingDays, 0),
      attendanceRate: t.attendanceRate,
    },
    departments: report.departments,
    projects: [],
  };
}

export function timesheetView(report: TimesheetReport): ReportView {
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.totalRows,
    totalCount: report.totalRows,
    totals: { hours: report.totals.hours, minutes: report.totals.minutes },
    departments: report.departments,
    projects: report.projects,
  };
}

/** The server's file name from `attachment; filename=...; filename*=UTF-8''...`, preferring the plain form. */
export function fileNameFrom(header: string | null): string | null {
  if (!header) return null;
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}
