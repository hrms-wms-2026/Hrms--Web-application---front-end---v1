import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { EmployeeWorkScheduleRequest } from '../models/employee-work-schedule.model';
import { EmployeeWorkScheduleApiService } from './employee-work-schedule-api.service';

describe('EmployeeWorkScheduleApiService', () => {
  let service: EmployeeWorkScheduleApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiUrl}/employees/emp-1/work-schedule`;
  const body: EmployeeWorkScheduleRequest = {
    effectiveFrom: '2027-01-13',
    usesCompanyDefault: false,
    start: '10:00:00',
    end: '14:00:00',
    breakMinutes: 0,
    workingDays: [1, 2, 3],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EmployeeWorkScheduleApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('get reads /employees/:id/work-schedule', () => {
    service.get('emp-1').subscribe();
    const req = httpMock.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush({});
  });

  it('add posts the change to /employees/:id/work-schedule', () => {
    service.add('emp-1', body).subscribe();
    const req = httpMock.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({ id: 'v-1' });
  });

  it('update puts the change to /employees/:id/work-schedule/:versionId', () => {
    service.update('emp-1', 'v-1', body).subscribe();
    const req = httpMock.expectOne(`${base}/v-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(body);
    req.flush(null);
  });

  it('remove deletes /employees/:id/work-schedule/:versionId', () => {
    service.remove('emp-1', 'v-1').subscribe();
    const req = httpMock.expectOne(`${base}/v-1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
