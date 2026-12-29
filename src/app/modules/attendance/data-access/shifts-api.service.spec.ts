import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ShiftsApiService } from './shifts-api.service';

describe('ShiftsApiService', () => {
  let api: ShiftsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ShiftsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const expectCall = (method: string, end: string) =>
    http.expectOne(
      (r) => r.method === method && r.url.endsWith(`/attendance/legal-entities/c1/shifts${end}`),
    );

  it('leaves empty week filters out of the query', () => {
    api
      .week('c1', { from: null, to: null, search: '', departmentId: '', page: 1, pageSize: 25 })
      .subscribe();
    const plain = expectCall('GET', '/week').request.params;
    expect(plain.keys().sort()).toEqual(['page', 'pageSize']);

    api
      .week('c1', {
        from: '2027-01-04',
        to: '2027-01-17',
        search: 'a & b',
        departmentId: 'd1',
        page: 2,
        pageSize: 25,
      })
      .subscribe();
    const full = expectCall('GET', '/week').request.params;
    expect([
      full.get('from'),
      full.get('to'),
      full.get('search'),
      full.get('departmentId'),
      full.get('page'),
    ]).toEqual(['2027-01-04', '2027-01-17', 'a & b', 'd1', '2']);
  });

  it('sends a day off as a null shift, and removes a day change with DELETE', () => {
    api.setDay('c1', 'e1', '2027-01-06', null).subscribe();
    expect(expectCall('PUT', '/employees/e1/days/2027-01-06').request.body).toEqual({
      shiftId: null,
    });
    api.clearDay('c1', 'e1', '2027-01-06').subscribe();
    expectCall('DELETE', '/employees/e1/days/2027-01-06');
  });

  it('activates and deactivates with their own actions', () => {
    api.setActive('c1', 's1', true).subscribe();
    expectCall('POST', '/s1/activate');
    api.setActive('c1', 's1', false).subscribe();
    expectCall('POST', '/s1/deactivate');
  });
});
