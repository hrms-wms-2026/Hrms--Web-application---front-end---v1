import { describe, expect, it } from 'vitest';
import {
  WeekDayProgress,
  WeekProgress,
  WeeklyWorkSchedule,
} from '../models/weekly-work-progress.model';
import { isoWeekday, weeklyHoursPlan } from './weekly-hours-columns.util';

/** Monday 2026-10-26 .. Sunday 2026-11-01. */
const DATES = [
  '2026-10-26',
  '2026-10-27',
  '2026-10-28',
  '2026-10-29',
  '2026-10-30',
  '2026-10-31',
  '2026-11-01',
];

function week(worked: number[]): WeekProgress {
  const days: WeekDayProgress[] = DATES.map((date, i) => ({
    date,
    isExpected: false,
    isHoliday: false,
    leaveMinutes: 0,
    expectedMinutes: 0,
    scheduledMinutes: 0,
    workedMinutes: worked[i] ?? 0,
    attendanceMinutes: 0,
  }));
  return {
    expectedMinutes: 0,
    expectedToDateMinutes: 0,
    scheduledTaskMinutes: 0,
    scheduledMeetingMinutes: 0,
    scheduledMinutes: 0,
    loggedTaskMinutes: 0,
    creditedMeetingMinutes: 0,
    workedMinutes: 0,
    attendanceMinutes: 0,
    remainingMinutes: 0,
    progressPercent: 0,
    planningCoveragePercent: 0,
    scheduleAdherencePercent: null,
    status: 'on_track',
    days,
  };
}

const schedule = (patch: Partial<WeeklyWorkSchedule> = {}): WeeklyWorkSchedule => ({
  configured: true,
  dailyMinutes: 480,
  breakMinutes: 60,
  firstDayOfWeek: 1,
  workingDays: [1, 2, 3, 4, 5],
  ...patch,
});

describe('weeklyHoursPlan', () => {
  it('reads weekdays as 1 = Monday .. 7 = Sunday', () => {
    expect(DATES.map(isoWeekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('one column per working day, the axis top at the daily minutes, today flagged', () => {
    const plan = weeklyHoursPlan(week([60]), schedule(), DATES[2])!;

    expect(plan.dailyMinutes).toBe(480);
    expect(plan.columns.map((c) => c.date)).toEqual(DATES.slice(0, 5));
    expect(plan.columns.map((c) => c.isToday)).toEqual([false, false, true, false, false]);
    expect(plan.columns[0].workedMinutes).toBe(60);
  });

  it('orders the columns from the first day of the week', () => {
    const plan = weeklyHoursPlan(
      week([]),
      schedule({ firstDayOfWeek: 7, workingDays: [7, 1, 2, 3, 4] }),
      DATES[0],
    )!;

    expect(plan.columns.map((c) => isoWeekday(c.date))).toEqual([7, 1, 2, 3, 4]);
  });

  it('a six-day week has six columns', () => {
    const plan = weeklyHoursPlan(
      week([]),
      schedule({ workingDays: [1, 2, 3, 4, 5, 6] }),
      DATES[0],
    )!;

    expect(plan.columns).toHaveLength(6);
  });

  it('adds an off day only when it has worked hours, so the columns add up to the week', () => {
    const plan = weeklyHoursPlan(week([0, 0, 0, 0, 0, 90]), schedule(), DATES[0])!;

    expect(plan.columns.map((c) => isoWeekday(c.date))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(plan.columns[5]).toMatchObject({ workingDay: false, workedMinutes: 90 });
  });

  it('no plan without daily hours or without a schedule', () => {
    expect(
      weeklyHoursPlan(week([]), schedule({ configured: false, dailyMinutes: 0 }), DATES[0]),
    ).toBeNull();
    expect(weeklyHoursPlan(week([]), undefined, DATES[0])).toBeNull();
  });

  it('no column is today in a past week', () => {
    const plan = weeklyHoursPlan(week([]), schedule(), '2026-11-04')!;

    expect(plan.columns.some((c) => c.isToday)).toBe(false);
  });
});
