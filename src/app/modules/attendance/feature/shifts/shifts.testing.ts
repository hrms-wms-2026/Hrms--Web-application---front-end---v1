import { vi } from 'vitest';
import {
  Shift,
  ShiftCell,
  ShiftPeople,
  ShiftPreviewRow,
  ShiftScheduleSummary,
  ShiftWeek,
  ShiftWeekRow,
} from '../../models/shift.model';
import { addDays } from '../../utils/shift.util';

/** Sample data for the Shifts specs: the week of 4 January 2027, seen on Tuesday the 5th. */
export const MONDAY = '2027-01-04';
export const TODAY = '2027-01-05';

export const morning: Shift = {
  id: 'morning',
  name: 'Morning',
  colour: 'blue',
  isActive: true,
  start: '06:00',
  end: '14:00',
  breakMinutes: 30,
  upcomingTimes: [],
  employeeCount: 8,
};
export const evening: Shift = {
  ...morning,
  id: 'evening',
  name: 'Evening',
  colour: 'purple',
  start: '14:00',
  end: '22:00',
};
export const early: Shift = {
  ...morning,
  id: 'early',
  name: 'Early',
  colour: 'slate',
  isActive: false,
};

export function cellOf(
  date: string,
  shift: Shift | null,
  changes: Partial<ShiftCell> = {},
): ShiftCell {
  return {
    date,
    state: shift ? 'shift' : 'off',
    name: shift?.name ?? null,
    colour: shift?.colour ?? null,
    start: shift?.start ?? null,
    end: shift?.end ?? null,
    shiftId: shift?.id ?? null,
    isOneDayChange: false,
    isPartLeave: false,
    ...changes,
  };
}

/** Monday to Friday on the shift, weekends off. */
export function daysOf(shift: Shift, count = 7): ShiftCell[] {
  return Array.from({ length: count }, (_, i) =>
    cellOf(addDays(MONDAY, i), i % 7 < 5 ? shift : null),
  );
}

export function summaryOf(
  shift: Shift,
  changes: Partial<ShiftScheduleSummary> = {},
): ShiftScheduleSummary {
  return {
    kind: 'regular',
    name: shift.name,
    colour: shift.colour,
    shiftId: shift.id,
    start: shift.start,
    end: shift.end,
    workingDays: [1, 2, 3, 4, 5],
    startsOn: '2026-12-14',
    endsOn: null,
    ...changes,
  };
}

export function weekRow(changes: Partial<ShiftWeekRow> = {}): ShiftWeekRow {
  return {
    employeeId: 'nimal',
    name: 'Nimal Perera',
    employeeNumber: 'E1',
    department: 'Engineering',
    avatarFileId: null,
    regular: summaryOf(morning),
    temporary: null,
    days: daysOf(morning),
    ...changes,
  };
}

export function weekOf(changes: Partial<ShiftWeek> = {}): ShiftWeek {
  return {
    from: MONDAY,
    to: '2027-01-10',
    today: TODAY,
    canManage: true,
    total: 1,
    page: 1,
    pageSize: 25,
    departments: [{ id: 'eng', name: 'Engineering', employeeCount: 2 }],
    rows: [weekRow()],
    ...changes,
  };
}

export const people: ShiftPeople = {
  today: TODAY,
  departments: [
    { id: 'eng', name: 'Engineering', employeeCount: 2 },
    { id: 'mkt', name: 'Marketing', employeeCount: 1 },
  ],
  people: [
    ['nimal', 'Nimal Perera', 'eng'],
    ['sara', 'Sara Fernando', 'eng'],
    ['kamal', 'Kamal Silva', 'mkt'],
  ].map(([id, name, departmentId], i) => ({
    id,
    name,
    employeeNumber: `E${i + 1}`,
    departmentId,
    department: departmentId,
    avatarFileId: null,
  })),
};

export function previewRow(changes: Partial<ShiftPreviewRow> = {}): ShiftPreviewRow {
  return {
    employeeId: 'nimal',
    name: 'Nimal Perera',
    department: 'Engineering',
    avatarFileId: null,
    version: 'v1',
    suggestedAction: 'choose',
    now: summaryOf(morning),
    oneDayChanges: 0,
    hasPlannedShift: false,
    leave: [],
    replaced: [],
    returnsTo: null,
    kept: [],
    nowDays: daysOf(morning, 14),
    willDays: daysOf(evening, 14),
    ...changes,
  };
}

/** Runs pending timers and promises, then renders. Use with vi.useFakeTimers(). */
export async function settle(fixture: { detectChanges(): void }, ms = 0): Promise<void> {
  fixture.detectChanges();
  await vi.advanceTimersByTimeAsync(ms);
  fixture.detectChanges();
}
