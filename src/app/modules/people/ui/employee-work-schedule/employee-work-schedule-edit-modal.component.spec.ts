import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { NotificationService } from '../../../../core/services/notification.service';
import { EmployeeWorkScheduleApiService } from '../../data-access/employee-work-schedule-api.service';
import { EmployeeWorkScheduleVersion } from '../../models/employee-work-schedule.model';
import { EmployeeWorkScheduleEditModalComponent } from './employee-work-schedule-edit-modal.component';

const version: EmployeeWorkScheduleVersion = {
  id: 'v-2',
  effectiveFrom: '2027-02-01',
  usesCompanyDefault: false,
  start: '08:00:00',
  end: '12:00:00',
  breakMinutes: 15,
  workingDays: [1, 2],
  isEditable: true,
};

describe('EmployeeWorkScheduleEditModalComponent', () => {
  let api: { add: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let notifications: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function render(
    existing: EmployeeWorkScheduleVersion | null,
  ): ComponentFixture<EmployeeWorkScheduleEditModalComponent> {
    api = { add: vi.fn(() => of({ id: 'new' })), update: vi.fn(() => of(undefined)) };
    notifications = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: EmployeeWorkScheduleApiService, useValue: api },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    const fixture = TestBed.createComponent(EmployeeWorkScheduleEditModalComponent);
    fixture.componentRef.setInput('employeeId', 'e1');
    fixture.componentRef.setInput('minDate', '2027-01-20');
    fixture.componentRef.setInput('target', { version: existing });
    fixture.detectChanges();
    return fixture;
  }

  function fillValid(c: EmployeeWorkScheduleEditModalComponent): void {
    c.effectiveFrom.set('2027-01-25');
    c.start.set('10:00');
    c.end.set('14:00');
    c.breakMinutes.set('0');
    c.workingDays.set([1, 2, 3]);
  }

  it('can save a valid change', () => {
    const c = render(null).componentInstance;
    fillValid(c);
    expect(c.canSubmit()).toBe(true);
  });

  it('blocks saving when the start is not before the end', () => {
    const c = render(null).componentInstance;
    fillValid(c);
    c.end.set('10:00');
    expect(c.canSubmit()).toBe(false);
  });

  it('blocks saving without working days', () => {
    const c = render(null).componentInstance;
    fillValid(c);
    c.workingDays.set([]);
    expect(c.canSubmit()).toBe(false);
  });

  it('blocks saving a date before today', () => {
    const c = render(null).componentInstance;
    fillValid(c);
    c.effectiveFrom.set('2027-01-19');
    expect(c.canSubmit()).toBe(false);
  });

  it('starts from the change being edited', () => {
    const c = render(version).componentInstance;
    expect(c.effectiveFrom()).toBe('2027-02-01');
    expect(c.start()).toBe('08:00');
    expect(c.end()).toBe('12:00');
    expect(c.breakMinutes()).toBe('15');
    expect(c.workingDays()).toEqual([1, 2]);
  });

  it('sends only the date when using the company default', async () => {
    const c = render(null).componentInstance;
    fillValid(c);
    c.usesCompanyDefault.set(true);
    expect(c.canSubmit()).toBe(true);
    await c.submit();
    expect(api.add).toHaveBeenCalledWith('e1', {
      effectiveFrom: '2027-01-25',
      usesCompanyDefault: true,
      start: null,
      end: null,
      breakMinutes: null,
      workingDays: null,
    });
  });

  it('adds a new change with seconds on the times and says it saved', async () => {
    const fixture = render(null);
    const c = fixture.componentInstance;
    const saved = vi.fn();
    c.saved.subscribe(saved);
    fillValid(c);
    await c.submit();
    expect(api.add).toHaveBeenCalledWith('e1', {
      effectiveFrom: '2027-01-25',
      usesCompanyDefault: false,
      start: '10:00:00',
      end: '14:00:00',
      breakMinutes: 0,
      workingDays: [1, 2, 3],
    });
    expect(notifications.success).toHaveBeenCalledWith('Work schedule saved.');
    expect(saved).toHaveBeenCalled();
  });

  it('updates the change being edited', async () => {
    const c = render(version).componentInstance;
    await c.submit();
    expect(api.update).toHaveBeenCalledWith(
      'e1',
      'v-2',
      expect.objectContaining({ effectiveFrom: '2027-02-01' }),
    );
  });

  it('shows the API error message', async () => {
    const c = render(null).componentInstance;
    fillValid(c);
    api.add.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { detail: 'There is already a change on this date.' },
          }),
      ),
    );
    await c.submit();
    expect(notifications.error).toHaveBeenCalledWith(
      expect.stringContaining('There is already a change on this date.'),
    );
  });
});
