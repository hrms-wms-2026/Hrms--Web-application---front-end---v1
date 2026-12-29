import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ChangePositionModalComponent } from './change-position-modal.component';
import { PeopleApiService } from '../../data-access/people-api.service';
import { PositionApiService } from '../../../organization/data-access/position-api.service';
import { NotificationService } from '../../../../core/services/notification.service';

describe('ChangePositionModalComponent', () => {
  let fixture: ComponentFixture<ChangePositionModalComponent>;
  let component: ChangePositionModalComponent;
  let peopleApi: { changePosition: ReturnType<typeof vi.fn>; getActiveHolders: ReturnType<typeof vi.fn>; bulkChangePosition: ReturnType<typeof vi.fn> };
  let positionApi: { listFlat: ReturnType<typeof vi.fn> };
  let notificationsStub: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    peopleApi = {
      changePosition: vi.fn(),
      getActiveHolders: vi.fn().mockReturnValue(of([])),
      bulkChangePosition: vi.fn(() => of({ items: [], succeeded: 2, pendingApproval: 0, failed: 0 }))
    };
    positionApi = {
      listFlat: vi.fn().mockReturnValue(
        of({
          items: [
            {
              id: 'pos-2',
              name: 'Manager',
              legalEntityId: 'le-1',
              departmentId: 'dept-1',
              code: null,
              positionType: 'unique',
              maxOccupancy: 1,
              reportsToPositionId: null,
              isActive: true,
              createdAt: '',
              updatedAt: null
            }
          ],
          totalCount: 1,
          page: 1,
          pageSize: 25
        } as never)
      )
    };
    notificationsStub = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ChangePositionModalComponent],
      providers: [
        { provide: PeopleApiService, useValue: peopleApi },
        { provide: PositionApiService, useValue: positionApi },
        { provide: NotificationService, useValue: notificationsStub }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ChangePositionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('employeeId', 'emp-1');
    fixture.componentRef.setInput('legalEntityId', 'le-1');
    fixture.componentRef.setInput('currentPositionId', 'pos-1');
    fixture.componentRef.setInput('changeReason', 'Promotion');
    fixture.detectChanges();
  });

  it('bulk mode posts all employee ids once and emits bulkCompleted instead of changed', () => {
    fixture.componentRef.setInput('employeeIds', ['a', 'b']);
    fixture.componentRef.setInput('employeeId', '');
    fixture.detectChanges();
    const completed = vi.fn(); const changed = vi.fn();
    component.bulkCompleted.subscribe(completed);
    component.changed.subscribe(changed);

    component.selectedPositionId.set('pos-2');
    component.submit();

    expect(peopleApi.bulkChangePosition).toHaveBeenCalledWith(expect.objectContaining({ employeeIds: ['a', 'b'], changeReason: 'Promotion' }));
    expect(peopleApi.changePosition).not.toHaveBeenCalled();
    expect(completed).toHaveBeenCalledWith({ items: [], succeeded: 2, pendingApproval: 0, failed: 0 });
    expect(changed).not.toHaveBeenCalled();
  });

  it('bulk mode title names the employee count', () => {
    fixture.componentRef.setInput('employeeIds', ['a', 'b', 'c']);
    fixture.detectChanges();
    expect(component.modalTitle()).toBe('Promotion · 3 employees');
  });

  it('emits changed and calls changePosition on submit', () => {
    peopleApi.changePosition.mockReturnValue(of({ pendingApproval: false }));
    const changedSpy = vi.fn();
    component.changed.subscribe(changedSpy);

    component.selectedPositionId.set('pos-2');
    component.submit();

    expect(peopleApi.changePosition).toHaveBeenCalledWith('emp-1', expect.objectContaining({ positionId: 'pos-2' }));
    expect(changedSpy).toHaveBeenCalled();
  });

  it('shows the backend conflict message on a 409 and does not emit changed', () => {
    peopleApi.changePosition.mockReturnValue(
      throwError(() => ({ status: 409, error: { detail: 'This position has reached its capacity.' } }))
    );
    const changedSpy = vi.fn();
    component.changed.subscribe(changedSpy);

    component.selectedPositionId.set('pos-2');
    component.submit();

    expect(changedSpy).not.toHaveBeenCalled();
    expect(notificationsStub.error).toHaveBeenCalledWith('This position has reached its capacity.');
    expect(component.submitting()).toBe(false);
  });

  it('calls listFlat with an explicit pageSize and includeInactive:false', () => {
    expect(positionApi.listFlat).toHaveBeenCalledWith('le-1', { pageSize: 100, includeInactive: false });
  });

  it('does not submit and disables Save when the effective date is cleared', () => {
    component.selectedPositionId.set('pos-2');
    component.effectiveFrom.set('');
    fixture.detectChanges();

    component.submit();

    expect(peopleApi.changePosition).not.toHaveBeenCalled();

    // Find the Save button specifically among rendered buttons.
    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    const save = buttons.find((b) => b.textContent?.includes('Save'));
    expect(save?.disabled).toBe(true);
  });

  it('shows an error message and does not throw when listFlat fails', () => {
    positionApi.listFlat.mockReturnValue(throwError(() => ({ status: 403, error: { detail: 'Forbidden' } })));

    // Re-trigger loadPositions by re-opening (effect reacts to open() transitions).
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(component.loadError()).toBe('Forbidden');
    expect(fixture.nativeElement.textContent).toContain('Forbidden');
  });

  it('shows the sensitivity reminder and changes the Save label when the selected position requires approval', () => {
    positionApi.listFlat.mockReturnValue(of({
      items: [{ id: 'pos-2', name: 'Head of Security', requiresApproval: true }],
      totalCount: 1,
      page: 1,
      pageSize: 100
    } as never));
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    component.selectedPositionId.set('pos-2');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('requires approval');
    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    const submit = buttons.find((b) => b.textContent?.includes('Send for approval') || b.textContent?.includes('Save'));
    expect(submit?.textContent).toContain('Send for approval');
  });

  it('emits pendingApproval instead of changed when the backend returns pendingApproval: true', () => {
    peopleApi.changePosition.mockReturnValue(of({ pendingApproval: true }));
    const pendingSpy = vi.fn();
    const changedSpy = vi.fn();
    component.pendingApproval.subscribe(pendingSpy);
    component.changed.subscribe(changedSpy);
    component.onPositionSelected('pos-2');
    fixture.detectChanges();

    // pos-2 reports to no position, so there is no manager to look up.
    expect(peopleApi.getActiveHolders).not.toHaveBeenCalled();

    component.submit();

    expect(pendingSpy).toHaveBeenCalled();
    expect(changedSpy).not.toHaveBeenCalled();
  });

  it('disables the submit action until a manager is picked when the position target is pooled', () => {
    peopleApi.getActiveHolders.mockReturnValue(
      of([
        { employeeId: 'a', firstName: 'A', lastName: 'One', workEmail: 'a@acme.test', avatarFileId: null },
        { employeeId: 'b', firstName: 'B', lastName: 'Two', workEmail: 'b@acme.test', avatarFileId: null }
      ])
    );
    positionApi.listFlat.mockReturnValue(
      of({
        items: [
          {
            id: 'position-with-pooled-target',
            name: 'Engineer',
            legalEntityId: 'le-1',
            departmentId: 'dept-1',
            code: null,
            positionType: 'unique',
            maxOccupancy: 1,
            reportsToPositionId: 'pooled-target-pos',
            isActive: true,
            createdAt: '',
            updatedAt: null
          }
        ],
        totalCount: 1,
        page: 1,
        pageSize: 100
      } as never)
    );
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    component.onPositionSelected('position-with-pooled-target');
    fixture.detectChanges();

    // Holders of the position it reports to, not peers in the selected position.
    expect(peopleApi.getActiveHolders).toHaveBeenCalledWith('le-1', 'pooled-target-pos');
    expect(peopleApi.getActiveHolders).not.toHaveBeenCalledWith(expect.anything(), 'position-with-pooled-target');

    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    const submitButton = buttons.find((b) => b.textContent?.includes('Save'));
    expect(submitButton?.disabled).toBe(true);
  });
});
