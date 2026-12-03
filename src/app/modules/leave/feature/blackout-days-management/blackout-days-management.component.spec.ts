import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { patchState } from '@ngrx/signals';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { environment } from '../../../../../environments/environment';
import { LeaveBlackoutResponse, SaveLeaveBlackoutRequest } from '../../models/leave-blackout.model';
import { BlackoutDaysManagementComponent } from './blackout-days-management.component';

describe('BlackoutDaysManagementComponent', () => {
  let fixture: ComponentFixture<BlackoutDaysManagementComponent>;
  let httpMock: HttpTestingController;
  const api = environment.apiUrl;
  const listUrl = `${api}/leave/blackouts?status=active&upcoming=false`;
  const blackout: LeaveBlackoutResponse = {
    id: 'b1', name: 'Year-end closing', startDate: '2099-12-24', endDate: '2099-12-31', reason: 'Books close',
    legalEntityIds: [], departmentIds: ['d1'], leaveTypeIds: [], isActive: true, createdAt: '2026-11-30T00:00:00Z', updatedAt: null
  };
  const payload: SaveLeaveBlackoutRequest = {
    name: 'Audit week', startDate: '2099-03-02', endDate: '2099-03-06', reason: null, legalEntityIds: [], departmentIds: [], leaveTypeIds: []
  };

  async function setup(permissions: string[], rows: LeaveBlackoutResponse[]): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [BlackoutDaysManagementComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    patchState(TestBed.inject(AuthStore) as Parameters<typeof patchState>[0], { permissions });
    fixture = TestBed.createComponent(BlackoutDaysManagementComponent);
    fixture.detectChanges();
    httpMock.expectOne(listUrl).flush(rows);
    if (permissions.includes('leave:manage')) {
      httpMock.expectOne((r) => r.url === `${api}/leave/types`).flush([]);
      httpMock.expectOne((r) => r.url === `${api}/org/legal-entities`).flush([{ id: 'le1', name: 'Acme', companyCode: null, logoFileId: null, isActive: true, isPrimary: true }]);
      await fixture.whenStable();
      httpMock.expectOne((r) => r.url === `${api}/org/legal-entities/le1/departments`)
        .flush({ items: [{ id: 'd1', legalEntityId: 'le1', name: 'Finance' }], page: 1, pageSize: 100, totalCount: 1, totalPages: 1 });
    }
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => httpMock.verify());

  it('lists blackouts with dates, scope and status, plus KPI tiles', async () => {
    await setup(['leave:manage'], [blackout]);
    const text = fixture.nativeElement.textContent as string;

    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Blackout days');
    expect(text).toContain('Year-end closing');
    expect(text).toContain('2099-12-24 – 2099-12-31');
    expect(text).toContain('8 days');
    expect(text).toContain('Finance');
    expect(text).toContain('Active');
    expect(fixture.nativeElement.querySelector('[data-testid="blackout-upcoming-count"]')?.textContent).toContain('1');
  });

  it('shows the empty state with a create action', async () => {
    await setup(['leave:manage'], []);
    expect(fixture.nativeElement.textContent).toContain('No blackout days yet');
    expect(fixture.nativeElement.textContent).toContain('+ New blackout');
  });

  it('shows the error state when the list fails', async () => {
    await TestBed.configureTestingModule({
      imports: [BlackoutDaysManagementComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    patchState(TestBed.inject(AuthStore) as Parameters<typeof patchState>[0], { permissions: ['leave:read'] });
    fixture = TestBed.createComponent(BlackoutDaysManagementComponent);
    fixture.detectChanges();
    httpMock.expectOne(listUrl).flush('x', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
  });

  it('hides manage actions from read-only users', async () => {
    await setup(['leave:read'], [blackout]);
    expect(fixture.nativeElement.textContent).not.toContain('+ New blackout');
    expect(fixture.nativeElement.textContent).not.toContain('Deactivate');
  });

  it('saves straight away when no request overlaps', async () => {
    await setup(['leave:manage'], []);
    const page = fixture.componentInstance;
    page.openCreate();

    const saving = page.onSaveRequested(payload);
    httpMock.expectOne((r) => r.url === `${api}/leave/blackouts/impact`).flush({ approvedCount: 0, pendingCount: 0, requests: [] });
    await new Promise((resolve) => setTimeout(resolve));
    httpMock.expectOne(`${api}/leave/blackouts`).flush({ ...blackout, id: 'b2', name: 'Audit week' });
    await new Promise((resolve) => setTimeout(resolve));
    httpMock.expectOne(listUrl).flush([]);
    await saving;

    expect(page.formOpen()).toBe(false);
  });

  it('shows the overlap counts first and saves only after confirming', async () => {
    await setup(['leave:manage'], []);
    const page = fixture.componentInstance;
    page.openCreate();

    await (async () => {
      const checking = page.onSaveRequested(payload);
      httpMock.expectOne((r) => r.url === `${api}/leave/blackouts/impact`).flush({ approvedCount: 2, pendingCount: 1, requests: [] });
      await checking;
    })();
    fixture.detectChanges();

    expect(page.impact()?.approvedCount).toBe(2);
    expect(document.body.textContent).toContain('2 approved and 1 pending requests overlap.');
    httpMock.expectNone(`${api}/leave/blackouts`);
    page.closeForm();
  });

  it('deactivates after confirming', async () => {
    await setup(['leave:manage'], [blackout]);
    const page = fixture.componentInstance;
    page.pendingDeactivate.set(blackout);

    const done = page.onConfirmDeactivate();
    httpMock.expectOne(`${api}/leave/blackouts/b1/deactivate`).flush(null);
    await new Promise((resolve) => setTimeout(resolve));
    httpMock.expectOne(listUrl).flush([{ ...blackout, isActive: false }]);
    await done;

    expect(page.pendingDeactivate()).toBeNull();
  });
});
