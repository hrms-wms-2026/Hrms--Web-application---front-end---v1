import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { LeaveBlackoutResponse, SaveLeaveBlackoutRequest } from '../models/leave-blackout.model';
import { LeaveBlackoutStore, blackoutDays } from './leave-blackout.store';

describe('LeaveBlackoutStore', () => {
  let store: InstanceType<typeof LeaveBlackoutStore>;
  let httpMock: HttpTestingController;
  const base = `${environment.apiUrl}/leave/blackouts`;
  const row = (patch: Partial<LeaveBlackoutResponse> = {}): LeaveBlackoutResponse => ({
    id: 'b1', name: 'Audit week', startDate: '2099-03-02', endDate: '2099-03-06', reason: null,
    legalEntityIds: [], departmentIds: [], leaveTypeIds: [], isActive: true, createdAt: '2026-11-30T00:00:00Z', updatedAt: null,
    ...patch
  });
  const payload: SaveLeaveBlackoutRequest = {
    name: 'Audit week', startDate: '2099-03-02', endDate: '2099-03-06', reason: null, legalEntityIds: [], departmentIds: [], leaveTypeIds: []
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(LeaveBlackoutStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads blackouts and counts active and upcoming ones', async () => {
    const loading = store.load('all');
    httpMock.expectOne(`${base}?status=all&upcoming=false`).flush([
      row(),
      row({ id: 'b2', startDate: '2000-01-01', endDate: '2000-01-02' }),
      row({ id: 'b3', isActive: false })
    ]);
    await loading;

    expect(store.items().length).toBe(3);
    expect(store.activeCount()).toBe(2);
    expect(store.upcomingCount()).toBe(1);
    expect(store.status()).toBe('all');
  });

  it('keeps a load error for the error state', async () => {
    const loading = store.load();
    httpMock.expectOne(`${base}?status=active&upcoming=false`).flush('x', { status: 500, statusText: 'Server Error' });
    await loading;
    expect(store.loadError()).toBeTruthy();
  });

  it('returns the impact, or null with an error when the check fails', async () => {
    let checking = store.checkImpact(payload);
    httpMock.expectOne((r) => r.url === `${base}/impact`).flush({ approvedCount: 2, pendingCount: 1, requests: [] });
    expect(await checking).toEqual({ approvedCount: 2, pendingCount: 1, requests: [] });

    checking = store.checkImpact(payload);
    httpMock.expectOne((r) => r.url === `${base}/impact`).flush({ title: 'Bad', detail: 'End date must be on or after the start date.' }, { status: 400, statusText: 'Bad Request' });
    expect(await checking).toBeNull();
    expect(store.actionError()).toBeTruthy();
  });

  it('creates, then reloads the list', async () => {
    const saving = store.save(null, payload);
    httpMock.expectOne(base).flush(row());
    await Promise.resolve();
    httpMock.expectOne(`${base}?status=active&upcoming=false`).flush([row()]);
    expect(await saving).toBe(true);
    expect(store.items().length).toBe(1);
  });

  it('updates an existing blackout with PUT', async () => {
    const saving = store.save('b1', payload);
    httpMock.expectOne(`${base}/b1`).flush(row());
    await Promise.resolve();
    httpMock.expectOne(`${base}?status=active&upcoming=false`).flush([row()]);
    expect(await saving).toBe(true);
  });

  it('leaves no calendar marks when the calendar call fails', async () => {
    const loading = store.loadCalendar();
    httpMock.expectOne((r) => r.url === `${base}/calendar`).flush('x', { status: 500, statusText: 'Server Error' });
    await loading;
    expect(store.calendar()).toEqual([]);
  });

  it('expands a blackout into its days, month boundaries included', () => {
    expect(blackoutDays('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(blackoutDays('2026-12-24', '2026-12-24')).toEqual(['2026-12-24']);
  });
});
