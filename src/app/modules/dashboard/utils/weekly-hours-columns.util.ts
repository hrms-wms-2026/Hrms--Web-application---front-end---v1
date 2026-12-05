import { WeekProgress, WeeklyWorkSchedule } from '../models/weekly-work-progress.model';

/** One day column of the "Weekly worked hours" chart. */
export interface WeeklyHoursColumn {
  /** yyyy-MM-dd. */
  readonly date: string;
  readonly workedMinutes: number;
  /** The legal entity's standard working day; false only for an off day that still has worked hours. */
  readonly workingDay: boolean;
  readonly isToday: boolean;
}

/** What the chart draws: the axis top (a working day's full minutes) and the day columns in week order. */
export interface WeeklyHoursPlan {
  readonly dailyMinutes: number;
  readonly columns: readonly WeeklyHoursColumn[];
}

/** 1 = Monday .. 7 = Sunday from a yyyy-MM-dd date, read in UTC so no time zone can shift it. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * The chart's columns from the legal entity's schedule, never from fixed days or hours: one column per standard
 * working day, ordered from the first day of the week, plus any off day that has worked hours (so the columns add up
 * to the week's worked total). Today (the response's `today`, not the client clock) is flagged. Null when there is no
 * schedule or no daily target (work times not set): the card then leaves the chart out.
 */
export function weeklyHoursPlan(
  week: WeekProgress,
  schedule: WeeklyWorkSchedule | undefined,
  today: string,
): WeeklyHoursPlan | null {
  if (!schedule?.configured || !(schedule.dailyMinutes > 0)) return null;
  const firstDay =
    schedule.firstDayOfWeek >= 1 && schedule.firstDayOfWeek <= 7 ? schedule.firstDayOfWeek : 1;
  const working = new Set(schedule.workingDays);
  const order = (date: string): number => (isoWeekday(date) - firstDay + 7) % 7;
  const columns = week.days
    .map((day) => ({
      date: day.date,
      workedMinutes: day.workedMinutes,
      workingDay: working.has(isoWeekday(day.date)),
      isToday: day.date === today,
    }))
    .filter((column) => column.workingDay || column.workedMinutes > 0)
    .sort((a, b) => order(a.date) - order(b.date));
  return { dailyMinutes: schedule.dailyMinutes, columns };
}
