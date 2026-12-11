import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReportsApiService, fileNameFrom } from './reports-api.service';
import { ReportFile } from '../models/report.model';

describe('ReportsApiService', () => {
  let service: ReportsApiService;
  let http: HttpTestingController;
  const filters = { from: '2026-11-01', to: '2026-11-30', departmentId: null, search: '  ann ' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the range and trimmed search, leaving out an empty department', () => {
    service.attendanceSummary(filters).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-summary'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('search')).toBe('ann');
    expect(req.request.params.has('departmentId')).toBe(false);
    req.flush({});
  });

  it('downloads the export as a blob with the server file name', () => {
    let file: ReportFile | undefined;
    service
      .exportAttendanceSummary({ ...filters, departmentId: 'd1' }, 'csv', [
        'employeeNumber',
        'name',
        'absentDays',
      ])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-summary/export'));
    expect(req.request.params.get('format')).toBe('csv');
    expect(req.request.params.getAll('columns')).toEqual(['employeeNumber', 'name', 'absentDays']);
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['a,b']), {
      headers: {
        'Content-Disposition':
          "attachment; filename=attendance-summary-x.csv; filename*=UTF-8''x.csv",
      },
    });
    expect(file?.fileName).toBe('attendance-summary-x.csv');
  });

  it('falls back to a built file name when the header is hidden', () => {
    expect(fileNameFrom(null)).toBeNull();
    expect(fileNameFrom('attachment; filename="a b.xlsx"')).toBe('a b.xlsx');
  });
});
