import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { LeaveApprovalApiService } from '../../data-access/leave-approval-api.service';
import { LeaveRequestApiService } from '../../data-access/leave-request-api.service';
import { TaskCoverOptionsResponse } from '../../models/leave-request.model';
import { TaskCoverPickerComponent, TaskCoverSelection } from './task-cover-picker.component';

const task = (id: string) => ({
  taskId: id,
  shortId: id.toUpperCase(),
  title: `Task ${id}`,
  dueDate: '2027-01-06',
  projectName: 'Site',
});
const covering = (accepted: boolean) => ({
  coverId: 'c1',
  employeeId: 'arjun',
  employeeName: 'Arjun Rao',
  fromDate: '2027-01-05',
  toDate: '2027-01-07',
  taskCount: 3,
  accepted,
  away: [{ employeeId: 'nimal', name: 'Nimal Perera' }],
});

describe('TaskCoverPickerComponent', () => {
  let fixture: ComponentFixture<TaskCoverPickerComponent>;
  let last: TaskCoverSelection | null;
  let coverOptions: ReturnType<typeof vi.fn>;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function setup(
    options: Partial<TaskCoverOptionsResponse> | 'error',
    requestId: string | null = null,
  ): Promise<void> {
    coverOptions = vi.fn(() =>
      options === 'error'
        ? throwError(() => new Error('down'))
        : of({ tasks: [], covering: [], away: [], hiddenEmployeeIds: ['me'], ...options }),
    );
    TestBed.configureTestingModule({
      imports: [TaskCoverPickerComponent],
      providers: [
        { provide: LeaveRequestApiService, useValue: { coverOptions } },
        {
          provide: LeaveApprovalApiService,
          useValue: {
            searchPeople: () =>
              of([
                { employeeId: 'me', name: 'Me' },
                { employeeId: 'nimal', name: 'Nimal Perera' },
                { employeeId: 'sara', name: 'Sara Khan' },
              ]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(TaskCoverPickerComponent);
    last = null;
    fixture.componentInstance.changed.subscribe((s) => (last = s));
    if (requestId) fixture.componentRef.setInput('requestId', requestId);
    else {
      fixture.componentRef.setInput('startAt', '2027-01-05T09:00:00Z');
      fixture.componentRef.setInput('endAt', '2027-01-07T17:00:00Z');
    }
    await settle();
  }

  async function pick(button: HTMLElement, person: string): Promise<void> {
    button.click();
    await settle();
    document.querySelector<HTMLElement>(`[data-testid="person-picker-row-${person}"]`)!.click();
    await settle();
  }

  it('asks nothing when no task is due', async () => {
    await setup({});
    expect(q('task-cover')).toBeNull();
    expect(last).toEqual({ choice: null, ready: true });
  });

  it('needs one person for every task', async () => {
    await setup({ tasks: [task('t1'), task('t2')] });
    expect(last?.ready).toBe(false);
    await pick(q('cover-pick-all')!, 'nimal');
    expect(q('cover-pick-all')!.textContent).toContain('Nimal Perera');
    expect(last).toEqual({
      choice: {
        picks: [{ coverEmployeeId: 'nimal', taskIds: ['t1', 't2'] }],
        replacements: [],
        withoutCoverReason: null,
      },
      ready: true,
    });
  });

  it('takes a different person for each task', async () => {
    await setup({ tasks: [task('t1'), task('t2')] });
    q('cover-per-task')!.click();
    await settle();
    const rows = () => [...el().querySelectorAll<HTMLElement>('[data-testid="cover-pick-task"]')];
    await pick(rows()[0], 'nimal');
    expect(last?.ready).toBe(false);
    await pick(rows()[1], 'sara');
    expect(last?.ready).toBe(true);
    expect(last?.choice?.picks).toEqual([
      { coverEmployeeId: 'nimal', taskIds: ['t1'] },
      { coverEmployeeId: 'sara', taskIds: ['t2'] },
    ]);
  });

  it('shows people who are away but does not let them be picked, and never lists the caller', async () => {
    await setup({ tasks: [task('t1')], away: [{ employeeId: 'nimal', name: 'Nimal Perera' }] });
    q('cover-pick-all')!.click();
    await settle();
    const row = document.querySelector<HTMLButtonElement>(
      '[data-testid="person-picker-row-nimal"]',
    )!;
    expect(row.disabled).toBe(true);
    expect(row.textContent).toContain('Away on these days');
    expect(document.querySelector('[data-testid="person-picker-row-me"]')).toBeNull();
  });

  it('can be sent without cover, with a reason', async () => {
    await setup({ tasks: [task('t1')] });
    q('cover-without')!.click();
    await settle();
    expect(last?.ready).toBe(false);
    const field = el().querySelector<HTMLInputElement>(
      '[data-testid="cover-without-reason"] input',
    )!;
    field.value = ' I am sick ';
    field.dispatchEvent(new Event('input'));
    await settle();
    expect(last).toEqual({
      choice: { picks: [], replacements: [], withoutCoverReason: 'I am sick' },
      ready: true,
    });
  });

  it('asks for someone to take over a cover already accepted', async () => {
    await setup({ covering: [covering(true)] });
    expect(q('cover-clash')!.textContent).toContain("You're covering 3 tasks for Arjun Rao");
    expect(last?.ready).toBe(false);
    q('cover-pick-replacement')!.click();
    await settle();
    expect(document.body.textContent).toContain('Away on these days');
    document.querySelector<HTMLElement>('[data-testid="person-picker-row-sara"]')!.click();
    await settle();
    expect(last?.choice?.replacements).toEqual([{ coverId: 'c1', employeeId: 'sara' }]);
    expect(last?.ready).toBe(true);
  });

  it('only warns about an ask not answered yet', async () => {
    await setup({ covering: [covering(false)] });
    expect(q('cover-unanswered')!.textContent).toContain('answers with no');
    expect(last).toEqual({ choice: null, ready: true });
  });

  it('on a request already sent, offers what is open and has no way out', async () => {
    await setup({ tasks: [task('t1')] }, 'r1');
    expect(coverOptions).toHaveBeenCalledWith({ requestId: 'r1' });
    expect(q('cover-without')).toBeNull();
    expect(last?.ready).toBe(false);
  });

  it('never blocks the request when the check fails, and can try again', async () => {
    await setup('error');
    expect(q('cover-failed')).not.toBeNull();
    expect(last).toEqual({ choice: null, ready: true });
    q('cover-failed')!.querySelector('button')!.click();
    expect(coverOptions).toHaveBeenCalledTimes(2);
  });

  it('drops someone who is away on the new dates', async () => {
    await setup({ tasks: [task('t1')] });
    await pick(q('cover-pick-all')!, 'nimal');
    coverOptions.mockReturnValue(
      of({
        tasks: [task('t1')],
        covering: [],
        away: [{ employeeId: 'nimal', name: 'Nimal Perera' }],
        hiddenEmployeeIds: [],
      }),
    );
    fixture.componentRef.setInput('endAt', '2027-01-08T17:00:00Z');
    await settle();
    expect(last?.ready).toBe(false);
  });
});
