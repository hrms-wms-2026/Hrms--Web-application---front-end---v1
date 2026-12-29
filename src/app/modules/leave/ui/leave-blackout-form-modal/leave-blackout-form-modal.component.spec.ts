import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LeaveBlackoutResponse, SaveLeaveBlackoutRequest } from '../../models/leave-blackout.model';
import { LeaveBlackoutFormModalComponent } from './leave-blackout-form-modal.component';

describe('LeaveBlackoutFormModalComponent', () => {
  let fixture: ComponentFixture<LeaveBlackoutFormModalComponent>;
  let component: LeaveBlackoutFormModalComponent;

  function create(blackout: LeaveBlackoutResponse | null = null): void {
    TestBed.configureTestingModule({ imports: [LeaveBlackoutFormModalComponent] });
    fixture = TestBed.createComponent(LeaveBlackoutFormModalComponent);
    fixture.componentRef.setInput('blackout', blackout);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const text = () => document.body.textContent ?? '';

  afterEach(() => fixture.destroy());

  it('has no company, department or time off type pickers', () => {
    create();
    expect(text()).not.toContain('Applies to');
    expect(document.body.querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('does not save without a name and dates, and shows the shared messages', () => {
    create();
    const emitted: SaveLeaveBlackoutRequest[] = [];
    component.saveRequested.subscribe((v) => emitted.push(v));

    (
      document.body.querySelector('[data-testid="blackout-save"] button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(text()).toContain('Name is required.');
    expect(text()).toContain('First day is required.');
    expect(text()).toContain('Last day is required.');
  });

  it('rejects a last day before the first day', () => {
    create();
    component.form.setValue({
      name: 'Audit',
      startDate: '2026-12-10',
      endDate: '2026-12-05',
      reason: '',
    });
    component.onSave();
    expect(component.endDateError()).toBe('The end date must be on or after the start date.');
  });

  it('rejects a blackout longer than the backend allows', () => {
    create();
    component.form.setValue({
      name: 'Audit',
      startDate: '2026-01-01',
      endDate: '2027-01-02',
      reason: '',
    });
    component.onSave();
    expect(component.endDateError()).toBe('The range must not be longer than 365 days.');
  });

  it('fills the last day from the first day and emits trimmed values for everyone', () => {
    create();
    const emitted: SaveLeaveBlackoutRequest[] = [];
    component.saveRequested.subscribe((v) => emitted.push(v));

    component.form.controls.name.setValue('  Year-end closing ');
    component.onStartDateChange('2026-12-24');
    component.onSave();

    expect(emitted).toEqual([
      {
        name: 'Year-end closing',
        startDate: '2026-12-24',
        endDate: '2026-12-24',
        reason: null,
        legalEntityIds: [],
        departmentIds: [],
        leaveTypeIds: [],
      },
    ]);
  });

  it('starts from the blackout being edited and keeps its existing scope', () => {
    create({
      id: 'b1',
      name: 'Audit week',
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      reason: 'External audit',
      legalEntityIds: [],
      departmentIds: ['d1'],
      leaveTypeIds: [],
      isActive: true,
      createdAt: '',
      updatedAt: null,
    });
    const emitted: SaveLeaveBlackoutRequest[] = [];
    component.saveRequested.subscribe((v) => emitted.push(v));

    expect(component.form.controls.name.value).toBe('Audit week');
    expect(text()).toContain('Edit blackout');
    component.onSave();
    expect(emitted[0].departmentIds).toEqual(['d1']);
  });

  it('shows the impact message before the final save (DEC-131)', () => {
    create();
    component.form.setValue({
      name: 'Audit',
      startDate: '2026-12-07',
      endDate: '2026-12-11',
      reason: '',
    });
    fixture.componentRef.setInput('impact', {
      approvedCount: 2,
      pendingCount: 1,
      requests: [
        {
          requestId: 'r1',
          employeeId: 'e1',
          employeeName: 'Priya Nair',
          leaveTypeId: 't1',
          leaveTypeName: 'Annual',
          startAt: '2026-12-08T09:00:00Z',
          endAt: '2026-12-08T18:00:00Z',
          status: 'approved',
        },
      ],
    });
    fixture.detectChanges();
    const confirmed: SaveLeaveBlackoutRequest[] = [];
    component.confirmed.subscribe((v) => confirmed.push(v));

    expect(text()).toContain(
      '2 approved and 1 pending requests overlap. Approved time off stays approved; approvers will see a warning on pending ones.',
    );
    expect(text()).toContain('Priya Nair');
    component.onConfirm();
    expect(confirmed.length).toBe(1);
  });
});
