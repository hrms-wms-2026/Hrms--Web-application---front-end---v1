/** Company blackout days (MTG-12). Matches the backend LeaveBlackoutsController DTOs. Empty id lists mean "all". */
export interface LeaveBlackoutResponse {
  readonly id: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly reason: string | null;
  readonly legalEntityIds: readonly string[];
  readonly departmentIds: readonly string[];
  readonly leaveTypeIds: readonly string[];
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string | null;
}

export interface SaveLeaveBlackoutRequest {
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly reason: string | null;
  readonly legalEntityIds: readonly string[];
  readonly departmentIds: readonly string[];
  readonly leaveTypeIds: readonly string[];
}

export interface LeaveBlackoutImpactRequest {
  readonly employeeName: string;
  readonly requestId: string;
  readonly employeeId: string;
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly status: string;
}

/** Approved and pending requests a blackout would overlap. Approved leave stays approved (DEC-131). */
export interface LeaveBlackoutImpactResponse {
  readonly approvedCount: number;
  readonly pendingCount: number;
  readonly requests: readonly LeaveBlackoutImpactRequest[];
}

/** A blackout that applies to the signed-in employee, for the date picker. */
export interface LeaveBlackoutCalendarItem {
  readonly id: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly reason: string | null;
  readonly leaveTypeIds: readonly string[];
}

export type LeaveBlackoutStatusFilter = 'active' | 'inactive' | 'all';

/** Warning code the backend uses on preview/submit and on the approver's current warnings. */
export const COMPANY_BLACKOUT_WARNING = 'company_blackout';
