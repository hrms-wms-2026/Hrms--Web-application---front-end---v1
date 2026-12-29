import { WEEKDAY_OPTIONS } from '../../../organization/utils/general-settings-options';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '13 Jan 2027' from 'yyyy-MM-dd' (read as a calendar date, no time zone shift). */
export function formatScheduleDate(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** 'HH:mm' from the API's 'HH:mm:ss' (or '' when missing). */
export function toPickerTime(value: string | null): string {
  return value ? value.slice(0, 5) : '';
}

/** The API's 'HH:mm:ss' from the picker's 'HH:mm'. */
export function toApiTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}

/** '09:00 – 17:00', or 'Hours not set' when either end is missing. */
export function formatHours(start: string | null, end: string | null): string {
  return start && end ? `${toPickerTime(start)} – ${toPickerTime(end)}` : 'Hours not set';
}

/** 'Mon, Tue, Wed' in weekday order, or 'No working days'. */
export function formatWorkingDays(days: readonly number[]): string {
  const labels = WEEKDAY_OPTIONS.filter((d) => days.includes(d.value)).map((d) => d.shortLabel);
  return labels.length ? labels.join(', ') : 'No working days';
}

/** '60 min break' or 'No break'. */
export function formatBreak(minutes: number | null): string {
  return minutes ? `${minutes} min break` : 'No break';
}
