import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LeaveApprovalDetailResponse } from '../../models/leave-approval.model';
import { LeaveApprovalDetailSheetComponent } from './leave-approval-detail-sheet.component';

describe('LeaveApprovalDetailSheetComponent', () => {
  let fixture: ComponentFixture<LeaveApprovalDetailSheetComponent>;

  const detail: LeaveApprovalDetailResponse = {
    requestId: 'req-1',
    employeeId: 'emp-1',
    employeeName: 'Anu Raman',
    leaveTypeId: 'type-1',
    leaveTypeName: 'Annual Leave',
    leaveTypeCode: 'ANNUAL',
    startAt: '2026-09-10',
    endAt: '2026-09-12',
    totalHours: 3,
    paidHours: 3,
    unpaidHours: 0,
    status: 'pending',
    reason: 'Family trip',
    approvers: [
      {
        approverEmployeeId: 'mgr-1',
        approverName: 'Priya Nair',
        sequenceOrder: 1,
        status: 'pending',
        comment: null,
        delegatedFromApproverId: null,
        decidedAt: null,
      },
    ],
    submissionConflictSnapshotJson: JSON.stringify({
      warnings: [],
      calendarConflicts: [],
      teamAbsencePercent: null,
    }),
    currentWarnings: [
      { code: 'blackout_period', message: 'Overlaps a configured blackout period.' },
    ],
    remainingHours: 17,
    canDecide: true,
    canChangeDecision: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LeaveApprovalDetailSheetComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(LeaveApprovalDetailSheetComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('detail', detail);
    fixture.componentRef.setInput('canApprove', true);
  });

  it('renders the employee, type, and total days in the header', () => {
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Anu Raman');
    expect(text).toContain('Annual Leave');
    expect(text).toContain('3');
  });

  it('renders current warnings', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Overlaps a configured blackout period.');
  });

  it('shows the task cover, with a clash as a warning, and nothing without it', () => {
    fixture.detectChanges();
    const section = () =>
      fixture.nativeElement.querySelector('[data-testid="task-cover-facts"]') as HTMLElement | null;
    expect(section()).toBeNull();
    fixture.componentRef.setInput('detail', {
      ...detail,
      taskCover: [
        { label: 'Task cover', value: 'Nimal, 1 task: accepted' },
        { label: 'Is covering', value: 'Arjun, 2 tasks on 7 Jan. No replacement' },
      ],
    });
    fixture.detectChanges();
    expect(section()!.textContent).toContain('Nimal, 1 task: accepted');
    expect(
      [...section()!.querySelectorAll('.lad-warning')].map((e) => e.textContent!.trim()),
    ).toEqual(['Is covering: Arjun, 2 tasks on 7 Jan. No replacement']);
  });

  it('marks a current warning as NEW when it was not in the submission snapshot', () => {
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="warning-new"]')?.textContent?.trim(),
    ).toBe('NEW');
  });

  it('shows team coverage when the submission snapshot includes a percent', () => {
    fixture.componentRef.setInput('detail', {
      ...detail,
      submissionConflictSnapshotJson: JSON.stringify({
        warnings: [],
        calendarConflicts: [],
        teamAbsencePercent: 40,
      }),
    });
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="team-coverage"]')?.textContent,
    ).toContain('40%');
  });

  it('opens the reject form and requires a reason before emitting', () => {
    fixture.detectChanges();
    fixture.componentInstance.openAction('reject');
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.decisionRequested.subscribe((e: unknown) => emitted.push(e));
    fixture.componentInstance.onSubmitReject();
    expect(fixture.componentInstance.decisionRequested.observed).toBe(true);
    expect(emitted).toEqual([]);
  });

  it('emits decisionRequested with an approve action and comment', () => {
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.decisionRequested.subscribe((e: unknown) => emitted.push(e));
    fixture.componentInstance.openAction('approve');
    fixture.componentInstance.approveComment.set('Enjoy the trip');
    fixture.componentInstance.onSubmitApprove();
    expect(emitted).toEqual([{ kind: 'approve', comment: 'Enjoy the trip' }]);
  });

  it('emits decisionRequested with a reject action once a reason is entered', () => {
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.decisionRequested.subscribe((e: unknown) => emitted.push(e));
    fixture.componentInstance.openAction('reject');
    fixture.componentInstance.rejectReason.set('No cover available');
    fixture.componentInstance.onSubmitReject();
    expect(emitted).toEqual([{ kind: 'reject', reason: 'No cover available' }]);
  });

  it('does not emit reject without a reason', () => {
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.decisionRequested.subscribe((e: unknown) => emitted.push(e));
    fixture.componentInstance.openAction('reject');
    fixture.componentInstance.onSubmitReject();
    expect(emitted).toEqual([]);
  });

  it('hides action buttons when canApprove is false', () => {
    fixture.componentRef.setInput('canApprove', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="action-approve"]')).toBeNull();
  });

  it('lets the deciding approver change an approval to a rejection with a reason', () => {
    fixture.componentRef.setInput('canApprove', false);
    fixture.componentRef.setInput('detail', {
      ...detail,
      status: 'approved',
      canChangeDecision: true,
    });
    fixture.detectChanges();
    const change = fixture.nativeElement.querySelector(
      '[data-testid="action-change"]',
    ) as HTMLButtonElement;
    expect(change.textContent).toContain('Change to Rejected');
    change.click();
    fixture.detectChanges();
    const confirm = fixture.nativeElement.querySelector(
      '[data-testid="confirm-change"]',
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fixture.componentInstance.changeComment.set('Team is short that week');
    fixture.detectChanges();
    const emitted: unknown[] = [];
    fixture.componentInstance.decisionRequested.subscribe((e: unknown) => emitted.push(e));
    confirm.click();
    expect(emitted).toEqual([{ kind: 'change-to-reject', reason: 'Team is short that week' }]);
  });

  it('offers Change to Approved on a rejected request and hides the section when it can no longer change', () => {
    fixture.componentRef.setInput('canApprove', false);
    fixture.componentRef.setInput('detail', {
      ...detail,
      status: 'rejected',
      canChangeDecision: true,
    });
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('[data-testid="action-change"]') as HTMLElement)
        .textContent,
    ).toContain('Change to Approved');

    fixture.componentRef.setInput('detail', {
      ...detail,
      status: 'rejected',
      canChangeDecision: false,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="change-decision"]')).toBeNull();
  });

  it('names the waiting approver even when the detail arrives after the sheet first renders', () => {
    fixture.componentRef.setInput('detail', null);
    fixture.detectChanges();
    fixture.componentRef.setInput('detail', detail);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('[data-testid="approver-state"]') as HTMLElement)
        .textContent,
    ).toContain('Waiting for Priya Nair');
  });

  it('tags the company blackout warning (MTG-12)', () => {
    fixture.componentRef.setInput('detail', {
      ...detail,
      currentWarnings: [
        {
          code: 'company_blackout',
          message:
            'These dates fall in a company blackout period: Year-end closing (2026-12-24 to 2026-12-31). Review before approving.',
        },
      ],
    });
    fixture.detectChanges();
    const tag = document.body.querySelector('[data-testid="warning-blackout"]');
    expect(tag?.textContent).toContain('Blackout');
    expect(document.body.textContent).toContain('Year-end closing');
  });
});
