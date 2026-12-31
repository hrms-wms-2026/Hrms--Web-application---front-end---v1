import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { NotificationService } from '../../../../core/services/notification.service';
import { LeaveApprovalApiService } from '../../data-access/leave-approval-api.service';
import { LeaveRequestApiService } from '../../data-access/leave-request-api.service';
import { ChooseCoverDialogComponent } from './choose-cover-dialog.component';

describe('ChooseCoverDialogComponent', () => {
  it('asks the person picked for the open tasks', async () => {
    const chooseCover = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      imports: [ChooseCoverDialogComponent],
      providers: [
        {
          provide: LeaveRequestApiService,
          useValue: {
            chooseCover,
            coverOptions: () =>
              of({
                tasks: [
                  {
                    taskId: 't1',
                    shortId: 'T1',
                    title: 'Report',
                    dueDate: '2027-01-06',
                    projectName: 'Site',
                  },
                ],
                covering: [],
                away: [],
                hiddenEmployeeIds: [],
              }),
          },
        },
        {
          provide: LeaveApprovalApiService,
          useValue: { searchPeople: () => of([{ employeeId: 'sara', name: 'Sara' }]) },
        },
        { provide: NotificationService, useValue: { success: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ChooseCoverDialogComponent);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentRef.setInput('requestId', 'r1');
    await settle();
    const button = () =>
      document.querySelector<HTMLButtonElement>('[data-testid="choose-cover-send"] button')!;
    expect(button().disabled).toBe(true);

    document.querySelector<HTMLElement>('[data-testid="cover-pick-all"]')!.click();
    await settle();
    document.querySelector<HTMLElement>('[data-testid="person-picker-row-sara"]')!.click();
    await settle();
    button().click();
    await settle();

    expect(chooseCover).toHaveBeenCalledWith('r1', {
      picks: [{ coverEmployeeId: 'sara', taskIds: ['t1'] }],
      replacements: [],
    });
    expect(closed).toHaveBeenCalled();
  });
});
