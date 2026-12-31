import { WEEKDAY_OPTIONS } from '../../organization/utils/general-settings-options';
import {
  Shift,
  ShiftCell,
  ShiftCellState,
  ShiftColour,
  ShiftHours,
  ShiftScheduleSummary,
} from '../models/shift.model';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

export const SHIFT_COLOURS: readonly { readonly value: ShiftColour; readonly label: string }[] = [
  { value: 'blue', label: 'Blue' },
  { value: 'purple', label: 'Purple' },
  { value: 'green', label: 'Green' },
  { value: 'amber', label: 'Amber' },
  { value: 'red', label: 'Red' },
  { value: 'slate', label: 'Slate' },
];

export type ShiftTone = ShiftColour | 'off';

/** CSS variables of a tone, ready for [style]; constant objects, so a binding never sees a new one. */
export const SHIFT_TONE_STYLES: Readonly<Record<ShiftTone, Readonly<Record<string, string>>>> = {
  blue: toneStyle('blue'),
  purple: toneStyle('purple'),
  green: toneStyle('green'),
  amber: toneStyle('amber'),
  red: toneStyle('red'),
  slate: toneStyle('slate'),
  off: toneStyle('off'),
};

function toneStyle(tone: ShiftTone): Readonly<Record<string, string>> {
  return {
    '--tone-bg': `var(--color-shift-${tone}-bg)`,
    '--tone-text': `var(--color-shift-${tone}-text)`,
    '--tone-solid': `var(--color-shift-${tone}-solid)`,
  };
}

const STATE_TONES: Readonly<Record<ShiftCellState, ShiftTone>> = {
  shift: 'slate',
  hours: 'slate',
  off: 'off',
  holiday: 'green',
  leave: 'amber',
  none: 'off',
};

export function cellTone(cell: ShiftCell): ShiftTone {
  return cell.state === 'shift' && cell.colour ? cell.colour : STATE_TONES[cell.state];
}

/** The first line of a day: the shift, "Company hours", "Holiday", "Leave" or "Off". */
export function cellTitle(cell: ShiftCell): string {
  switch (cell.state) {
    case 'holiday':
      return 'Holiday';
    case 'leave':
      return 'Time off';
    case 'off':
      return 'Off';
    case 'none':
      return '–';
    default:
      return cell.name ?? '';
  }
}

/** The second line of a day: its hours, the holiday's name, "Approved", or nothing. */
export function cellDetail(cell: ShiftCell): string {
  switch (cell.state) {
    case 'holiday':
      return cell.name ?? 'Company holiday';
    case 'leave':
      return 'Approved';
    case 'shift':
    case 'hours':
      return hoursText(cell.start, cell.end);
    default:
      return '';
  }
}

/** "06:00–14:00" */
export function hoursText(start: string | null, end: string | null): string {
  return start && end ? `${start}–${end}` : '';
}

/** The hours a shift has on a date, with changes that start by then. */
export function shiftHoursOn(shift: Shift, date: string): ShiftHours {
  return shift.upcomingTimes.reduce<ShiftHours>(
    (hours, change) => (change.from <= date ? change : hours),
    shift,
  );
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 1 = Monday ... 7 = Sunday */
export function isoWeekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
}

export function weekdayShort(iso: string): string {
  return WEEKDAY_OPTIONS[isoWeekday(iso) - 1].shortLabel;
}

/** "4 Jan" */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

/** "4 Jan 2027" */
export function longDate(iso: string): string {
  return `${shortDate(iso)} ${iso.slice(0, 4)}`;
}

/** "Wed, 6 Jan 2027" */
export function longDayDate(iso: string): string {
  return `${weekdayShort(iso)}, ${longDate(iso)}`;
}

/** "4–15 Jan", "30 Jan – 3 Feb"; one day is just "6 Jan". */
export function dateRange(from: string, to: string): string {
  if (from === to) return shortDate(from);
  return from.slice(0, 7) === to.slice(0, 7)
    ? `${Number(from.slice(8))}–${shortDate(to)}`
    : `${shortDate(from)} – ${shortDate(to)}`;
}

/** "4–15 Jan 2027", "28 Dec 2026 – 3 Jan 2027" */
export function dateRangeWithYear(from: string, to: string): string {
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${dateRange(from, to)} ${to.slice(0, 4)}`
    : `${longDate(from)} – ${longDate(to)}`;
}

/** "Mon–Fri", "Mon, Wed, Fri", "Every day" */
export function daysText(days: readonly number[]): string {
  const sorted = WEEKDAY_OPTIONS.filter((day) => days.includes(day.value));
  if (sorted.length === 0) return 'No working days';
  if (sorted.length === 7) return 'Every day';
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return sorted.length > 2 && last.value - first.value === sorted.length - 1
    ? `${first.shortLabel}–${last.shortLabel}`
    : sorted.map((day) => day.shortLabel).join(', ');
}

/** The line under a person's shift: "Mon–Fri · ongoing", "Mon–Fri · until 30 Jan", "09:00–18:00 · Mon–Fri". */
export function summaryLine(summary: ShiftScheduleSummary): string {
  const days = daysText(summary.workingDays);
  if (summary.kind === 'company') {
    const hours = hoursText(summary.start, summary.end);
    return hours ? `${hours} · ${days}` : days;
  }
  return `${days} · ${summary.endsOn ? `until ${shortDate(summary.endsOn)}` : 'ongoing'}`;
}

/** "7h 30m" */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** "1 employee", "8 employees" */
export function countText(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
