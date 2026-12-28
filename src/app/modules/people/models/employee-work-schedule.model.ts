/**
 * An employee's own working hours, effective from a date. Hand-written to match the backend contract
 * (`EmployeeWorkScheduleRequest` and `EmployeeWorkScheduleResponse`); the backend Swagger has no response schemas.
 * Times are "HH:mm:ss"; dates are "yyyy-MM-dd"; working days are ISO weekdays (1 = Monday ... 7 = Sunday).
 */

import { ShiftColour } from '../../attendance/models/shift.model';

/** Where the hours that apply come from: the employee's own change, or the legal entity's hours. */
export type EmployeeWorkScheduleSource = 'employee' | 'legal_entity';

/** Hours for one day. effectiveFrom is the date of the change that applies (null when none does). */
export interface EmployeeWorkScheduleDay {
  readonly start: string | null;
  readonly end: string | null;
  readonly breakMinutes: number | null;
  readonly workingDays: readonly number[];
  readonly source: EmployeeWorkScheduleSource;
  readonly effectiveFrom: string | null;
  /** The shift these hours come from; null on company or own hours. */
  readonly shiftName?: string | null;
  readonly shiftColour?: ShiftColour | null;
  /** Last day of a temporary shift; null while it is ongoing. */
  readonly endsOn?: string | null;
}

/** One stored change. isEditable is false once it has started (history). */
export interface EmployeeWorkScheduleVersion {
  readonly id: string;
  readonly effectiveFrom: string;
  readonly usesCompanyDefault: boolean;
  readonly start: string | null;
  readonly end: string | null;
  readonly breakMinutes: number | null;
  readonly workingDays: readonly number[];
  readonly shiftName?: string | null;
  readonly shiftColour?: ShiftColour | null;
  readonly isEditable: boolean;
}

export interface EmployeeWorkScheduleResponse {
  readonly current: EmployeeWorkScheduleDay;
  readonly versions: readonly EmployeeWorkScheduleVersion[];
  readonly companyDefault: EmployeeWorkScheduleDay;
  /** Today in the employee's legal entity timezone: the earliest date a change may start. */
  readonly today: string;
  readonly canEdit: boolean;
}

/** A new or edited change. With usesCompanyDefault the times, break and days are null. */
export interface EmployeeWorkScheduleRequest {
  readonly effectiveFrom: string;
  readonly usesCompanyDefault: boolean;
  readonly start: string | null;
  readonly end: string | null;
  readonly breakMinutes: number | null;
  readonly workingDays: readonly number[] | null;
}
