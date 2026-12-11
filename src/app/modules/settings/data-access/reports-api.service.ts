import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toHttpParams } from '../../../shared/data-access/api-params';
import {
  AttendanceSummaryColumnKey,
  AttendanceSummaryReport,
  ReportExportFormat,
  ReportFile,
  ReportFilters,
} from '../models/report.model';

/**
 * Backend: ReportsController - api/v1/reports. Each report has a JSON preview and an `/export` download that take
 * the same filters, so the file always matches what the page shows.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/reports`;

  attendanceSummary(filters: ReportFilters): Observable<AttendanceSummaryReport> {
    return this.http.get<AttendanceSummaryReport>(`${this.baseUrl}/attendance-summary`, {
      params: this.params(filters),
    });
  }

  /** `columns` are the column keys to write (repeated `columns=` params); the server always adds no + name. */
  exportAttendanceSummary(
    filters: ReportFilters,
    format: ReportExportFormat,
    columns: readonly AttendanceSummaryColumnKey[],
  ): Observable<ReportFile> {
    return this.http
      .get(`${this.baseUrl}/attendance-summary/export`, {
        params: toHttpParams({ ...this.paramValues(filters), format, columns }),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => ({
          blob: response.body ?? new Blob(),
          fileName:
            fileNameFrom(response.headers.get('Content-Disposition')) ??
            `attendance-summary-${filters.from}-to-${filters.to}.${format}`,
        })),
      );
  }

  private params(filters: ReportFilters) {
    return toHttpParams(this.paramValues(filters));
  }

  private paramValues(filters: ReportFilters) {
    return {
      from: filters.from,
      to: filters.to,
      departmentId: filters.departmentId ?? '',
      search: filters.search.trim(),
    };
  }
}

/** The server's file name from `attachment; filename=...; filename*=UTF-8''...`, preferring the plain form. */
export function fileNameFrom(header: string | null): string | null {
  if (!header) return null;
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}
