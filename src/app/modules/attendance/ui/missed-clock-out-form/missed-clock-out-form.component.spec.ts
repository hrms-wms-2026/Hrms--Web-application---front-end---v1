import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from '../../../../core/services/notification.service';
import { AttendanceHistoryRow } from '../../models/time-tracking.model';
import { TimeTrackingStore } from '../../state/time-tracking.store';
import { MissedClockOutFormComponent } from './missed-clock-out-form.component';

const row = {
  workDate: '2026-12-23',
  clockInAt: '2026-12-23T03:30:00Z',
  clockOutAt: null,
  scheduledEndTime: '18:00',
} as AttendanceHistoryRow;

describe('MissedClockOutFormComponent', () => {
  const store = {
    correctionActionLoading: signal(false),
    correctionError: signal<string | null>(null),
    enterMissedClockOut: vi.fn(),
  };
  let fixture: ComponentFixture<MissedClockOutFormComponent>;
  const saved = vi.fn();
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    vi.clearAllMocks();
    store.correctionError.set(null);
    TestBed.configureTestingModule({
      imports: [MissedClockOutFormComponent],
      providers: [
        { provide: TimeTrackingStore, useValue: store },
        { provide: NotificationService, useValue: { success: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(MissedClockOutFormComponent);
    fixture.componentRef.setInput('employeeId', 'emp-2');
    fixture.componentRef.setInput('employeeName', 'Jordan Lee');
    fixture.componentRef.setInput('row', row);
    fixture.componentRef.setInput('timezone', 'Asia/Colombo');
    fixture.componentInstance.saved.subscribe(saved);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  async function fill(name: string, value: string): Promise<void> {
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      `[name="${name}"]`,
    )!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }
  async function submit(): Promise<void> {
    (fixture.nativeElement as HTMLElement)
      .querySelector('form')!
      .dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('starts at the end of the work hours and sends the time in company time', async () => {
    store.enterMissedClockOut.mockResolvedValue({ status: 'approved' });
    await fill('reason', ' Left early ');
    await submit();
    expect(store.enterMissedClockOut).toHaveBeenCalledWith({
      employeeId: 'emp-2',
      workDate: '2026-12-23',
      clockOutAt: expect.stringMatching(/^2026-12-23T12:30:00/),
      reason: 'Left early',
    });
    expect(saved).toHaveBeenCalledOnce();
  });

  it('needs a reason and a time after the clock-in', async () => {
    await fill('clockOut', '08:00');
    await submit();
    expect(text()).toContain('The clock-out must be after the clock-in at 9:00 AM.');
    expect(text()).toContain('Enter a reason.');
    expect(store.enterMissedClockOut).not.toHaveBeenCalled();
  });

  it('shows why the server refused and stays open', async () => {
    store.enterMissedClockOut.mockResolvedValue(null);
    store.correctionError.set('Review that request instead.');
    await fill('reason', 'x');
    await submit();
    expect(text()).toContain('Review that request instead.');
    expect(saved).not.toHaveBeenCalled();
  });
});
