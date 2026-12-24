/**
 * Shifts, hand-written to match the backend contract (LegalEntityShiftsController, ShiftDtos.cs).
 * Times are "HH:mm", dates "yyyy-MM-dd", working days ISO weekdays (1 = Monday ... 7 = Sunday).
 */
export type ShiftColour = 'blue' | 'purple' | 'green' | 'amber' | 'red' | 'slate';

export interface ShiftHours {
  readonly start: string;
  readonly end: string;
  readonly breakMinutes: number;
}

/** A shift with today's hours. employeeCount is null for viewers who can't manage shifts. */
export interface Shift extends ShiftHours {
  readonly id: string;
  readonly name: string;
  readonly colour: ShiftColour;
  readonly isActive: boolean;
  /** Changes of hours that have not started yet, earliest first. */
  readonly upcomingTimes: readonly (ShiftHours & { readonly from: string })[];
  readonly employeeCount: number | null;
}

export interface CreateShiftRequest extends ShiftHours {
  readonly name: string;
  readonly colour: ShiftColour;
  readonly isActive: boolean;
}

export interface UpdateShiftRequest {
  readonly name: string;
  readonly colour: ShiftColour;
  readonly isActive: boolean;
  /** Only sent when the hours change; they apply from this date on. */
  readonly hours: (ShiftHours & { readonly from: string }) | null;
}

/** 'hours' is company or own hours without a shift; 'none' means not employed that day. */
export type ShiftCellState = 'shift' | 'hours' | 'off' | 'holiday' | 'leave' | 'none';

export interface ShiftCell {
  readonly date: string;
  readonly state: ShiftCellState;
  readonly name: string | null;
  readonly colour: ShiftColour | null;
  readonly start: string | null;
  readonly end: string | null;
  readonly shiftId: string | null;
  readonly isOneDayChange: boolean;
  readonly isPartLeave: boolean;
}

/** A schedule in one line; endsOn is null while it is ongoing. */
export interface ShiftScheduleSummary {
  readonly kind: 'company' | 'regular' | 'temporary';
  readonly name: string;
  readonly colour: ShiftColour | null;
  readonly shiftId: string | null;
  readonly start: string | null;
  readonly end: string | null;
  readonly workingDays: readonly number[];
  readonly startsOn: string | null;
  readonly endsOn: string | null;
}

export interface ShiftDepartment {
  readonly id: string;
  readonly name: string;
  readonly employeeCount: number;
}

export interface ShiftWeekRow {
  readonly employeeId: string;
  readonly name: string;
  readonly employeeNumber: string;
  readonly department: string | null;
  readonly avatarFileId: string | null;
  readonly regular: ShiftScheduleSummary;
  readonly temporary: ShiftScheduleSummary | null;
  readonly days: readonly ShiftCell[];
}

export interface ShiftWeek {
  /** First and last day shown. */
  readonly from: string;
  readonly to: string;
  /** Today in the company's time zone; earlier dates are read-only. */
  readonly today: string;
  readonly canManage: boolean;
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly departments: readonly ShiftDepartment[];
  readonly rows: readonly ShiftWeekRow[];
}

export interface ShiftWeekFilter {
  /** Both null for this week. */
  readonly from: string | null;
  readonly to: string | null;
  readonly search: string;
  readonly departmentId: string;
  /** Only people with this shift on one of the days, or with company hours. */
  readonly shiftId?: string;
  readonly companyHours?: true;
  readonly page: number;
  readonly pageSize: number;
}

export interface ShiftPerson {
  readonly id: string;
  readonly name: string;
  readonly employeeNumber: string;
  readonly departmentId: string | null;
  readonly department: string | null;
  readonly avatarFileId: string | null;
}

export interface ShiftPeople {
  readonly today: string;
  readonly departments: readonly ShiftDepartment[];
  readonly people: readonly ShiftPerson[];
}

/** What is being assigned. shiftId null puts people back on company hours. */
export interface ShiftAssignmentTarget {
  readonly shiftId: string | null;
  readonly workingDays: readonly number[];
  readonly startsOn: string;
  readonly endsOn: string | null;
}

export interface ShiftPreviewRow {
  readonly employeeId: string;
  readonly name: string;
  readonly department: string | null;
  readonly avatarFileId: string | null;
  /** Sent back with the save, so nobody overwrites a schedule they haven't seen. */
  readonly version: string;
  readonly suggestedAction: 'change' | 'choose' | 'already';
  readonly now: ShiftScheduleSummary;
  readonly oneDayChanges: number;
  readonly hasPlannedShift: boolean;
  readonly leave: readonly { readonly from: string; readonly to: string }[];
  /** "18–22 Jan · planned temporary Evening shift — Removed" */
  readonly replaced: readonly string[];
  readonly returnsTo: string | null;
  readonly kept: readonly string[];
  /** Two weeks from the Monday of the start date's week. */
  readonly nowDays: readonly ShiftCell[];
  readonly willDays: readonly ShiftCell[];
}

export interface ShiftPreview {
  readonly today: string;
  readonly rows: readonly ShiftPreviewRow[];
}

/** One day of an assignment that differs from it; shiftId null is a day off. */
export interface ShiftDayEdit {
  readonly date: string;
  readonly shiftId: string | null;
}

export interface AssignShiftRequest extends ShiftAssignmentTarget {
  readonly employees: readonly {
    readonly employeeId: string;
    readonly version: string;
    readonly change: boolean;
    readonly days: readonly ShiftDayEdit[];
  }[];
}

/** saved is false (HTTP 409) when schedules changed since the preview; nothing was written then. */
export interface ShiftAssignmentResult {
  readonly saved: boolean;
  readonly changed: number;
  readonly unchanged: number;
  readonly skipped: number;
  readonly staleEmployeeIds: readonly string[];
}

export interface ShiftHistoryEntry {
  readonly id: string;
  readonly kind: 'regular' | 'temporary' | 'day' | 'times';
  readonly before: string;
  readonly after: string;
  readonly startsOn: string;
  readonly endsOn: string | null;
  readonly details: string | null;
  readonly changedBy: string;
  readonly changedAt: string;
}

export interface ShiftHistory {
  readonly name: string;
  readonly department: string | null;
  readonly avatarFileId: string | null;
  readonly entries: readonly ShiftHistoryEntry[];
}
