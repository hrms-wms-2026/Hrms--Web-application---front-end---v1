import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SaveLeaveBlackoutRequest } from '../models/leave-blackout.model';
import { LeaveBlackoutApiService } from './leave-blackout-api.service';

describe('LeaveBlackoutApiService', () => {
  let service: LeaveBlackoutApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiUrl}/leave/blackouts`;
  const payload: SaveLeaveBlackoutRequest = {
    name: 'Year-end closing', startDate: '2026-12-24', endDate: '2026-12-31', reason: null,
    legalEntityIds: [], departmentIds: ['d1', 'd2'], leaveTypeIds: []
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(LeaveBlackoutApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists with the status filter', () => {
    service.list('inactive').subscribe();
    const req = httpMock.expectOne(`${base}?status=inactive&upcoming=false`);
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('creates, updates and deactivates', () => {
    service.create(payload).subscribe();
    const create = httpMock.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush({});

    service.update('b1', payload).subscribe();
    expect(httpMock.expectOne(`${base}/b1`).request.method).toBe('PUT');

    service.deactivate('b1').subscribe();
    expect(httpMock.expectOne(`${base}/b1/deactivate`).request.method).toBe('POST');
  });

  it('asks for the impact with repeated id params and skips empty lists', () => {
    service.impact(payload).subscribe();
    httpMock.expectOne(`${base}/impact?start=2026-12-24&end=2026-12-31&departmentIds=d1&departmentIds=d2`)
      .flush({ approvedCount: 0, pendingCount: 0, requests: [] });
  });

  it('loads the employee calendar for a range', () => {
    service.calendar('2026-12-01', '2027-11-30').subscribe();
    httpMock.expectOne(`${base}/calendar?from=2026-12-01&to=2027-11-30`).flush([]);
  });
});
