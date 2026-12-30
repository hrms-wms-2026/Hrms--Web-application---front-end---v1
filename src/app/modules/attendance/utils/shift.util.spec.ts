import { Shift, ShiftCell } from '../models/shift.model';
import {
  addDays,
  cellDetail,
  cellTitle,
  cellTone,
  dateRange,
  dateRangeWithYear,
  daysText,
  durationText,
  longDayDate,
  shiftHoursOn,
  summaryLine,
} from './shift.util';

const cell = (changes: Partial<ShiftCell>): ShiftCell => ({
  date: '2027-01-06',
  state: 'shift',
  name: 'Evening',
  colour: 'purple',
  start: '14:00',
  end: '22:00',
  shiftId: 's1',
  isOneDayChange: false,
  isPartLeave: false,
  ...changes,
});

describe('shift.util', () => {
  it('adds days across a year end', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2027-01-04', -7)).toBe('2026-12-28');
  });

  it('writes date ranges without repeating the month or year', () => {
    expect(dateRange('2027-01-04', '2027-01-15')).toBe('4–15 Jan');
    expect(dateRange('2027-01-30', '2027-02-03')).toBe('30 Jan – 3 Feb');
    expect(dateRange('2027-01-06', '2027-01-06')).toBe('6 Jan');
    expect(dateRangeWithYear('2027-01-04', '2027-01-10')).toBe('4–10 Jan 2027');
    expect(dateRangeWithYear('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(longDayDate('2027-01-06')).toBe('Wed, 6 Jan 2027');
  });

  it('shortens working days only when they are three or more in a row', () => {
    expect(daysText([1, 2, 3, 4, 5])).toBe('Mon–Fri');
    expect(daysText([5, 1, 3])).toBe('Mon, Wed, Fri');
    expect(daysText([6, 7])).toBe('Sat, Sun');
    expect(daysText([1, 2, 3, 4, 5, 6, 7])).toBe('Every day');
    expect(daysText([])).toBe('No working days');
  });

  it('names and colours every kind of day', () => {
    expect([cellTitle(cell({})), cellDetail(cell({})), cellTone(cell({}))]).toEqual([
      'Evening',
      '14:00–22:00',
      'purple',
    ]);
    const holiday = cell({ state: 'holiday', name: 'Pongal' });
    expect([cellTitle(holiday), cellDetail(holiday), cellTone(holiday)]).toEqual([
      'Holiday',
      'Pongal',
      'green',
    ]);
    const leave = cell({ state: 'leave' });
    expect([cellTitle(leave), cellDetail(leave), cellTone(leave)]).toEqual([
      'Time off',
      'Approved',
      'amber',
    ]);
    const off = cell({ state: 'off' });
    expect([cellTitle(off), cellDetail(off), cellTone(off)]).toEqual(['Off', '', 'off']);
  });

  it('uses the hours that apply on the date', () => {
    const shift: Shift = {
      id: 's1',
      name: 'Morning',
      colour: 'blue',
      isActive: true,
      start: '06:00',
      end: '14:00',
      breakMinutes: 30,
      upcomingTimes: [
        { from: '2027-01-04', start: '07:00', end: '15:00', breakMinutes: 30 },
        { from: '2027-02-01', start: '08:00', end: '16:00', breakMinutes: 30 },
      ],
      employeeCount: 1,
    };
    expect(shiftHoursOn(shift, '2027-01-03').start).toBe('06:00');
    expect(shiftHoursOn(shift, '2027-01-04').start).toBe('07:00');
    expect(shiftHoursOn(shift, '2027-02-10').start).toBe('08:00');
  });

  it('describes a schedule in one line', () => {
    const base = {
      name: 'Morning',
      colour: null,
      shiftId: null,
      start: '09:00',
      end: '18:00',
      workingDays: [1, 2, 3, 4, 5],
      startsOn: null,
      endsOn: null,
    };
    expect(summaryLine({ ...base, kind: 'company' })).toBe('09:00–18:00 · Mon–Fri');
    expect(summaryLine({ ...base, kind: 'regular' })).toBe('Mon–Fri · ongoing');
    expect(summaryLine({ ...base, kind: 'temporary', endsOn: '2027-01-30' })).toBe(
      'Mon–Fri · until 30 Jan',
    );
    expect(durationText(450)).toBe('7h 30m');
    expect(durationText(480)).toBe('8h');
  });
});
