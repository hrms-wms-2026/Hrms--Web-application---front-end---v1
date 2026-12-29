import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceTodayResponse, AttendanceTodayTimeOff } from '../../models/time-tracking.model';
import { TimeTrackingStore } from '../../state/time-tracking.store';
import { ClockInConfirmComponent } from './clock-in-confirm.component';

const fullDay: AttendanceTodayTimeOff = {
  startAt: '2026-12-29T09:00:00Z',
  endAt: '2026-12-29T18:00:00Z',
  coversDayStart: true,
};
const afternoon: AttendanceTodayTimeOff = {
  startAt: '2026-12-29T13:00:00Z',
  endAt: '2026-12-29T18:00:00Z',
  coversDayStart: false,
};

describe('ClockInConfirmComponent', () => {
  beforeEach(() => vi.spyOn(Date, 'now'));
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  function setup(timeOff: AttendanceTodayTimeOff[] | null, at: string, ok = true) {
    vi.mocked(Date.now).mockReturnValue(Date.parse(at));
    const store = {
      today: signal({ timezone: 'UTC', timeOff } as unknown as AttendanceTodayResponse),
      todayError: signal<string | null>(ok ? null : 'Clock-in is closed.'),
      actionLoading: signal(false),
      clockIn: vi.fn(() => Promise.resolve(ok)),
    };
    TestBed.configureTestingModule({
      imports: [ClockInConfirmComponent],
      providers: [{ provide: TimeTrackingStore, useValue: store }],
    });
    const fixture = TestBed.createComponent(ClockInConfirmComponent);
    fixture.detectChanges();
    fixture.componentInstance.start();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const popup = () => el.querySelector('[data-testid="clock-in-confirm"]');
    const click = async (id: string) => {
      el.querySelector<HTMLElement>(`[data-testid="${id}"] button`)!.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { store, el, popup, click };
  }

  it('clocks in straight away without time off', () => {
    for (const none of [null, []]) {
      const { store, popup } = setup(none, '2026-12-29T09:00:00Z');
      expect(store.clockIn).toHaveBeenCalledTimes(1);
      expect(popup()).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('asks first on a day off, also when arriving before it starts', async () => {
    for (const at of ['2026-12-29T08:50:00Z', '2026-12-29T10:00:00Z']) {
      const { store, popup, click } = setup([fullDay], at);
      expect(popup()?.textContent).toContain('Are you working?');
      expect(store.clockIn).not.toHaveBeenCalled();
      await click('clock-in-confirm-submit');
      expect(store.clockIn).toHaveBeenCalledTimes(1);
      expect(popup()).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('does not clock in when cancelled', async () => {
    const { store, popup, click } = setup([fullDay], '2026-12-29T10:00:00Z');
    await click('clock-in-confirm-cancel');
    expect(store.clockIn).not.toHaveBeenCalled();
    expect(popup()).toBeNull();
  });

  it('asks on a half day only during the time off', () => {
    expect(setup([afternoon], '2026-12-29T09:00:00Z').store.clockIn).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();
    expect(setup([afternoon], '2026-12-29T14:00:00Z').popup()).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup([afternoon], '2026-12-29T18:00:00Z').store.clockIn).toHaveBeenCalledTimes(1);
  });

  it('stays open with the reason when the clock-in fails', async () => {
    const { el, popup, click } = setup([fullDay], '2026-12-29T10:00:00Z', false);
    await click('clock-in-confirm-submit');
    expect(popup()).not.toBeNull();
    expect(el.querySelector('[data-testid="clock-in-confirm-error"]')?.textContent).toContain(
      'Clock-in is closed.',
    );
  });
});
