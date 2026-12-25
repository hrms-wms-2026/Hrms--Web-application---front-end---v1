import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { NotificationService } from '../../../../core/services/notification.service';
import { EmployeeWorkScheduleApiService } from '../../data-access/employee-work-schedule-api.service';
import {
  EmployeeWorkScheduleDay,
  EmployeeWorkScheduleResponse,
  EmployeeWorkScheduleVersion,
} from '../../models/employee-work-schedule.model';
import { EmployeeWorkScheduleComponent } from './employee-work-schedule.component';

const companyDay: EmployeeWorkScheduleDay = {
  start: '09:00:00',
  end: '17:00:00',
  breakMinutes: 60,
  workingDays: [1, 2, 3, 4, 5],
  source: 'legal_entity',
  effectiveFrom: null,
};

const upcoming: EmployeeWorkScheduleVersion = {
  id: 'v-2',
  effectiveFrom: '2027-02-01',
  usesCompanyDefault: false,
  start: '08:00:00',
  end: '12:00:00',
  breakMinutes: 0,
  workingDays: [1, 2],
  isEditable: true,
};

const started: EmployeeWorkScheduleVersion = {
  id: 'v-1',
  effectiveFrom: '2027-01-13',
  usesCompanyDefault: false,
  start: '10:00:00',
  end: '14:00:00',
  breakMinutes: 0,
  workingDays: [1, 2, 3],
  isEditable: false,
};

function response(
  overrides: Partial<EmployeeWorkScheduleResponse> = {},
): EmployeeWorkScheduleResponse {
  return {
    current: companyDay,
    versions: [],
    companyDefault: companyDay,
    today: '2027-01-20',
    canEdit: true,
    ...overrides,
  };
}

describe('EmployeeWorkScheduleComponent', () => {
  let api: {
    get: ReturnType<typeof vi.fn>;
    add: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };

  async function render(
    data: EmployeeWorkScheduleResponse,
  ): Promise<ComponentFixture<EmployeeWorkScheduleComponent>> {
    api = {
      get: vi.fn(() => of(data)),
      add: vi.fn(() => of({ id: 'new' })),
      update: vi.fn(() => of(undefined)),
      remove: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: EmployeeWorkScheduleApiService, useValue: api },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(EmployeeWorkScheduleComponent);
    fixture.componentRef.setInput('employeeId', 'e1');
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<EmployeeWorkScheduleComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';
  const byTestId = (fixture: ComponentFixture<EmployeeWorkScheduleComponent>, id: string) =>
    (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`);

  it('names the shift the hours come from, with its dates', async () => {
    const shift = {
      ...companyDay,
      source: 'employee' as const,
      effectiveFrom: '2026-12-14',
      shiftName: 'Morning',
      shiftColour: 'blue' as const,
    };
    const ongoing = await render(response({ current: { ...shift, endsOn: null } }));
    expect(byTestId(ongoing, 'current-shift')[0].textContent).toContain('Morning');
    expect(text(ongoing)).toContain('From 14 Dec 2026 · Ongoing');

    TestBed.resetTestingModule();
    const temporary = await render(response({ current: { ...shift, endsOn: '2027-01-30' } }));
    expect(text(temporary)).toContain('From 14 Dec 2026 · Until 30 Jan 2027');
  });

  it('dates a regular change from the day the temporary shift covering it ends', async () => {
    const fixture = await render(
      response({
        current: { ...companyDay, shiftName: 'Evening', endsOn: '2027-02-05' },
        versions: [upcoming, { ...upcoming, id: 'v-3', effectiveFrom: '2027-03-01' }],
      }),
    );
    expect(text(fixture)).toContain('6 Feb 2027');
    expect(text(fixture)).not.toContain('1 Feb 2027');
    expect(text(fixture)).toContain('1 Mar 2027');

    fixture.componentInstance.askDelete(upcoming);
    fixture.detectChanges();
    expect(document.body.textContent).toContain('The change starting 6 Feb 2027 will not happen.');
  });

  it('says Company default when the legal entity hours apply', async () => {
    const fixture = await render(response());
    expect(text(fixture)).toContain('Company default');
    expect(text(fixture)).toContain('09:00 – 17:00');
  });

  it('says Custom from the change date when the employee has their own hours', async () => {
    const fixture = await render(
      response({
        current: {
          ...companyDay,
          start: '10:00:00',
          end: '14:00:00',
          source: 'employee',
          effectiveFrom: '2027-01-13',
        },
        versions: [started],
      }),
    );
    expect(text(fixture)).toContain('Custom from 13 Jan 2027');
    expect(text(fixture)).toContain('10:00 – 14:00');
  });

  it('hides every action when the viewer may not edit', async () => {
    const fixture = await render(response({ canEdit: false, versions: [upcoming] }));
    expect(byTestId(fixture, 'add-work-schedule').length).toBe(0);
    expect(byTestId(fixture, 'edit-work-schedule').length).toBe(0);
    expect(byTestId(fixture, 'delete-work-schedule').length).toBe(0);
  });

  it('offers a new change when the viewer may edit', async () => {
    const fixture = await render(response());
    expect(byTestId(fixture, 'add-work-schedule').length).toBe(1);
  });

  it('lists upcoming changes with edit and delete, but not changes that already started', async () => {
    const fixture = await render(response({ versions: [started, upcoming] }));
    expect(text(fixture)).toContain('1 Feb 2027');
    expect(byTestId(fixture, 'edit-work-schedule').length).toBe(1);
    expect(byTestId(fixture, 'delete-work-schedule').length).toBe(1);
  });

  it('deletes an upcoming change and reloads', async () => {
    const fixture = await render(response({ versions: [upcoming] }));
    const c = fixture.componentInstance;
    c.askDelete(upcoming);
    await c.confirmDelete();
    expect(api.remove).toHaveBeenCalledWith('e1', 'v-2');
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('loads once per employee, not on every change detection', async () => {
    const fixture = await render(response());
    fixture.detectChanges();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('employeeId', 'e2');
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(api.get).toHaveBeenLastCalledWith('e2');
  });
});
