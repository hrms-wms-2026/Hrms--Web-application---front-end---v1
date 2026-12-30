import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { NotificationService } from '../../../../core/services/notification.service';
import { LeaveApprovalApiService } from '../../data-access/leave-approval-api.service';
import { TimeOffInformOptionsResponse } from '../../models/leave-approval.model';
import { InformOthersDialogComponent } from './inform-others-dialog.component';

const person = (id: string, name: string) => ({ employeeId: id, name });

const OPTIONS: TimeOffInformOptionsResponse = {
  employeeId: 'arjun',
  employeeName: 'Arjun Nair',
  message: 'Arjun Nair will be away 5–7 Jan.',
  manager: person('maya', 'Maya Silva'),
  team: [person('priya', 'Priya Rao'), person('sam', 'Sam Lee')],
  department: [person('priya', 'Priya Rao')],
  alreadyTold: [{ ...person('dev', 'Dev Kumar'), informedAt: '2026-12-29T06:00:00Z' }],
};

describe('InformOthersDialogComponent', () => {
  async function setup(over: Partial<Record<keyof LeaveApprovalApiService, unknown>> = {}) {
    const api = {
      getInformOptions: vi.fn(() => of(OPTIONS)),
      informOthers: vi.fn(() => of({ toldCount: 2 })),
      searchPeople: vi.fn(() =>
        of([person('kim', 'Kim Park'), person('dev', 'Dev Kumar'), person('arjun', 'Arjun Nair')]),
      ),
      ...over,
    };
    const notifications = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [InformOthersDialogComponent],
      providers: [
        { provide: LeaveApprovalApiService, useValue: api },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    const fixture = TestBed.createComponent(InformOthersDialogComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentRef.setInput('requestId', 'req-1');
    fixture.componentRef.setInput('afterApproval', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const q = <T extends HTMLElement>(id: string) => el.querySelector<T>(`[data-testid="${id}"]`);
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
    const click = (target: HTMLElement) => {
      target.click();
      fixture.detectChanges();
    };
    return { fixture, api, notifications, closed, el, q, button, click };
  }

  it('previews exactly what people will read, and nobody is picked beforehand', async () => {
    const { q, button } = await setup();

    expect(q('inform-preview')!.textContent).toContain('Arjun Nair will be away 5–7 Jan.');
    expect(q('inform-already-told')!.textContent).toContain('Dev Kumar');
    expect(button('Inform others').disabled).toBe(true);
  });

  it('sends each picked person once, with the note', async () => {
    const { fixture, api, notifications, closed, q, button, click, el } = await setup();
    click(q('inform-group-team')!);
    click(q('inform-group-department')!);
    click(el.querySelector<HTMLElement>('[data-testid="people-picker-row"]')!);
    const note = q<HTMLTextAreaElement>('inform-note')!;
    note.value = '  Ask Priya  ';
    note.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(q('inform-preview')!.textContent).toContain('Note from you: Ask Priya');

    click(button('Inform 3 people'));
    await fixture.whenStable();

    expect(api.informOthers).toHaveBeenCalledWith('req-1', {
      employeeIds: ['priya', 'sam', 'kim'],
      note: 'Ask Priya',
    });
    expect(notifications.success).toHaveBeenCalledWith('2 people informed.');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('does not offer the person who is away or someone already told', async () => {
    const { el } = await setup();
    const rows = [...el.querySelectorAll('[data-testid="people-picker-row"]')].map((r) =>
      r.textContent?.trim(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Kim Park');
  });

  it('Skip tells nobody', async () => {
    const { api, closed, button, click } = await setup();
    click(button('Skip'));
    expect(closed).toHaveBeenCalledOnce();
    expect(api.informOthers).not.toHaveBeenCalled();
  });

  it('stays open with the picked people when sending fails', async () => {
    const { fixture, q, closed, button, click, el } = await setup({
      informOthers: vi.fn(() => throwError(() => new Error('offline'))),
    });
    click(q('inform-group-manager')!);
    click(button('Inform 1 person'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();
    expect(button('Inform 1 person')).toBeTruthy();
  });
});
