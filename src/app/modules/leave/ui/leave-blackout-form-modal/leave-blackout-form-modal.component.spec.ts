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
    fixture.componentRef.setInput('departments', [{ id: 'd1', label: 'Finance' }, { id: 'd2', label: 'Sales' }]);
    fixture.componentRef.setInput('leaveTypes', [{ id: 't1', label: 'Annual' }]);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const text = () => (document.body.textContent ?? '');

  afterEach(() => fixture.destroy());

  it('does not save without a name and dates, and shows why', () => {
    create();
    const emitted: SaveLeaveBlackoutRequest[] = [];
    component.saveRequested.subscribe((v) => emitted.push(v));

    component.onSave();
    fixture.detectChanges();

    expect(emitted).toEqual([]);
    expect(text()).toContain('Name is required.');
    expect(text()).toContain('Choose the first and last day.');
  });

  it('rejects a last day before the first day', () => {
    create();
    component.name.set('Audit');
    component.startDate.set('2026-12-10');
    component.endDate.set('2026-12-05');
    component.onSave();
    expect(component.dateError()).toBe('The last day must be on or after the first day.');
  });

  it('fills the last day from the first day and emits trimmed values with the chosen scope', () => {
    create();
    const emitted: SaveLeaveBlackoutRequest[] = [];
    component.saveRequested.subscribe((v) => emitted.push(v));

    component.name.set('  Year-end closing ');
    component.onStartDateChange('2026-12-24');
    component.toggle('departmentIds', 'd2');
    component.toggle('leaveTypeIds', 't1');
    component.toggle('leaveTypeIds', 't1');
    component.onSave();

    expect(emitted).toEqual([{
      name: 'Year-end closing', startDate: '2026-12-24', endDate: '2026-12-24', reason: null,
      legalEntityIds: [], departmentIds: ['d2'], leaveTypeIds: []
    }]);
  });

  it('starts from the blackout being edited', () => {
    create({
      id: 'b1', name: 'Audit week', startDate: '2026-12-07', endDate: '2026-12-11', reason: 'External audit',
      legalEntityIds: [], departmentIds: ['d1'], leaveTypeIds: [], isActive: true, createdAt: '', updatedAt: null
    });
    expect(component.name()).toBe('Audit week');
    expect(component.departmentIds()).toEqual(['d1']);
    expect(text()).toContain('Edit blackout');
  });

  it('shows the impact message before the final save (DEC-131)', () => {
    create();
    component.name.set('Audit');
    component.startDate.set('2026-12-07');
    component.endDate.set('2026-12-11');
    fixture.componentRef.setInput('impact', {
      approvedCount: 2, pendingCount: 1,
      requests: [{ requestId: 'r1', employeeId: 'e1', employeeName: 'Priya Nair', leaveTypeId: 't1', leaveTypeName: 'Annual', startAt: '2026-12-08T09:00:00Z', endAt: '2026-12-08T18:00:00Z', status: 'approved' }]
    });
    fixture.detectChanges();
    const confirmed: SaveLeaveBlackoutRequest[] = [];
    component.confirmed.subscribe((v) => confirmed.push(v));

    expect(text()).toContain('2 approved and 1 pending requests overlap. Approved leave stays approved; approvers will see a warning on pending ones.');
    expect(text()).toContain('Priya Nair');
    component.onConfirm();
    expect(confirmed.length).toBe(1);
  });
});
