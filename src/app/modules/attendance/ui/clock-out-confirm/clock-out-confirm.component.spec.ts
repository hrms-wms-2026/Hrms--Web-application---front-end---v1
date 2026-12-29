import { Component, input, model, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AttendanceTodayResponse } from '../../models/time-tracking.model';
import { AttendanceCorrectionType } from '../../models/attendance-correction.model';
import { TimeTrackingStore } from '../../state/time-tracking.store';
import { AttendanceCorrectionModalComponent } from '../attendance-correction-modal/attendance-correction-modal.component';
import { ClockOutConfirmComponent } from './clock-out-confirm.component';

@Component({
  selector: 'app-attendance-correction-modal',
  standalone: true,
  template: `<div
    data-testid="correction-stub"
    [attr.data-work-date]="workDate()"
    [attr.data-type]="type()"
  ></div>`,
})
class CorrectionModalStubComponent {
  open = input(false);
  workDate = input('');
  type = model<AttendanceCorrectionType>('clock_in');
  closed = output<void>();
  submitted = output<{ status: string }>();
}

const today = {
  workDate: '2026-08-26',
  canClockIn: false,
  canClockOut: true,
  previousOpenSession: null,
} as unknown as AttendanceTodayResponse;

const previousOpen = {
  ...today,
  canClockIn: true,
  canClockOut: false,
  previousOpenSession: {
    workDate: '2026-08-25',
    clockInAt: '2026-08-25T03:30:00Z',
    correctionPending: false,
  },
} as AttendanceTodayResponse;

describe('ClockOutConfirmComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function setup(
    state: AttendanceTodayResponse,
    clockOut = vi.fn(() => Promise.resolve(true)),
  ) {
    const store = {
      today: signal<AttendanceTodayResponse | null>(state),
      todayError: signal<string | null>(null),
      actionLoading: signal(false),
      clockOut,
      loadToday: vi.fn(() => Promise.resolve()),
    };
    TestBed.configureTestingModule({
      imports: [ClockOutConfirmComponent],
      providers: [{ provide: TimeTrackingStore, useValue: store }],
    });
    TestBed.overrideComponent(ClockOutConfirmComponent, {
      remove: { imports: [AttendanceCorrectionModalComponent] },
      add: { imports: [CorrectionModalStubComponent] },
    });
    const fixture: ComponentFixture<ClockOutConfirmComponent> =
      TestBed.createComponent(ClockOutConfirmComponent);
    fixture.detectChanges();
    return { fixture, store, el: fixture.nativeElement as HTMLElement };
  }

  function clickSubmit(el: HTMLElement): void {
    el.querySelector<HTMLElement>('[data-testid="clock-out-confirm-submit"] button')!.click();
  }

  it('asks before clocking out today and keeps the session when cancelled', async () => {
    const { fixture, store, el } = await setup(today);
    fixture.componentInstance.start();
    fixture.detectChanges();
    expect(el.textContent).toContain('Clock Out Confirmation');
    expect(el.textContent).toContain('You can clock in again tomorrow.');

    const cancel = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    )!;
    cancel.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="clock-out-confirm-today"]')).toBeNull();
    expect(store.clockOut).not.toHaveBeenCalled();
  });

  it('clocks out once, however many times Clock Out is clicked, and closes on success', async () => {
    let resolve!: (value: boolean) => void;
    const clockOut = vi.fn(() => new Promise<boolean>((r) => (resolve = r)));
    const { fixture, el } = await setup(today, clockOut);
    fixture.componentInstance.start();
    fixture.detectChanges();

    clickSubmit(el);
    clickSubmit(el);
    expect(clockOut).toHaveBeenCalledTimes(1);

    resolve(true);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="clock-out-confirm-today"]')).toBeNull();
  });

  it('stays open with the error when clocking out fails', async () => {
    const { fixture, store, el } = await setup(
      today,
      vi.fn(() => Promise.resolve(false)),
    );
    store.todayError.set('Task "Docs" is still running. Push it before clocking out for the day.');
    fixture.componentInstance.start();
    fixture.detectChanges();

    clickSubmit(el);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(store.loadToday).toHaveBeenCalled();
    expect(el.querySelector('[data-testid="clock-out-confirm-error"]')?.textContent).toContain(
      'still running',
    );
    expect(el.querySelector('[data-testid="clock-out-confirm-today"]')).not.toBeNull();
  });

  it('switches to the previous-workday popup when the card was stale and only an earlier day is open', async () => {
    const { fixture, store, el } = await setup(
      today,
      vi.fn(() => Promise.resolve(false)),
    );
    store.loadToday.mockImplementation(() => {
      store.today.set(previousOpen);
      return Promise.resolve();
    });
    fixture.componentInstance.start();
    fixture.detectChanges();

    clickSubmit(el);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="clock-out-confirm-previous"]')).not.toBeNull();
  });

  it('shows the earlier session date and opens a clock-out correction for it on Resolve', async () => {
    const { fixture, store, el } = await setup(previousOpen);
    fixture.componentInstance.start();
    fixture.detectChanges();

    expect(el.textContent).toContain('Previous workday still active');
    expect(el.querySelector('[data-testid="previous-session-date"]')?.textContent).toContain(
      'Aug 25, 2026',
    );
    expect(el.textContent).toContain('Requires correction');

    el.querySelector<HTMLButtonElement>('[data-testid="resolve-previous-session"] button')!.click();
    fixture.detectChanges();

    const correction = el.querySelector('[data-testid="correction-stub"]')!;
    expect(correction.getAttribute('data-work-date')).toBe('2026-08-25');
    expect(correction.getAttribute('data-type')).toBe('clock_out');
    expect(el.querySelector('[data-testid="clock-out-confirm-previous"]')).toBeNull();
    expect(store.clockOut).not.toHaveBeenCalled();
  });

  it('does not offer to resolve an earlier day whose correction is already pending', async () => {
    const { fixture, store, el } = await setup({
      ...previousOpen,
      previousOpenSession: { ...previousOpen.previousOpenSession!, correctionPending: true },
    });
    fixture.componentInstance.start();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="clock-out-confirm-previous"]')).toBeNull();
    expect(store.clockOut).toHaveBeenCalledTimes(1);
  });
});
