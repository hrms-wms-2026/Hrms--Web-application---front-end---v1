import type { ApiSchema } from '../../../shared/api-types/api-schema';
import type { LeavePolicyApprovalMode } from './leave-policy.model';
/** Matches ONEVO.Application.Features.Leave.Request.DTOs.Responses.* verbatim. */
export interface LeaveRequestBalanceImpactResponse {
  currentRemainingHours: number;
  pendingAfterSubmitHours: number;
  remainingAfterSubmitHours: number;
}

export interface LeaveRequestApproverResponse {
  approverEmployeeId: string;
  approverName: string;
  sequenceOrder: number;
  status: 'pending' | 'approved' | 'rejected' | 'skipped';
  delegatedFromApproverId: string | null;
}

export interface LeaveRequestWarningResponse {
  code: string;
  message: string;
}

export interface LeaveRequestCalendarConflictResponse {
  source: string;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
}

export interface LeaveRequestConflictSnapshotResponse {
  warnings: LeaveRequestWarningResponse[];
  calendarConflicts: LeaveRequestCalendarConflictResponse[];
  teamAbsencePercent: number | null;
}

export interface LeaveRequestResponse {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveTypeCode: string;
  startAt: string;
  endAt: string;
  totalHours: number;
  paidHours: number;
  unpaidHours: number;
  exceedsBalanceByHours?: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  noticePeriodMissed: boolean;
  submittedOnBehalfOfBy: string | null;
  balanceImpact: LeaveRequestBalanceImpactResponse;
  approvers: LeaveRequestApproverResponse[];
  conflictSnapshot: LeaveRequestConflictSnapshotResponse;
  createdAt: string;
  /** How several approvers decide; only the preview sends it. */
  approvalMode?: LeavePolicyApprovalMode | null;
}

export interface LeaveRequestListItemResponse {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveTypeCode: string;
  startAt: string;
  endAt: string;
  totalHours: number;
  paidHours: number;
  unpaidHours: number;
  exceedsBalanceByHours?: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  noticePeriodMissed: boolean;
  approvedByName: string | null;
  createdAt: string;
  updatedAt: string | null;
  /** Multi-step approval progress ("1 of 2 approved"); skipped and cancelled approvers are not counted. */
  approvedApproverCount?: number;
  approverCount?: number;
}

/** Matches ONEVO.Application.Features.Storage.File.DTOs.Responses.FileRecordDto (camelCase). */
export interface LeaveUploadedDocument {
  id: string;
  originalFileName: string;
}

/** Generated from the backend contract (`npm run api:types`). Shared by preview and submit. */
export type SubmitLeaveRequestRequest =
  ApiSchema<'ONEVO.Api.Contracts.Leave.Requests.SubmitLeaveRequestRequest'>;

/** Generated from the backend contract (`npm run api:types`). */
export type SubmitLeaveRequestOnBehalfRequest =
  ApiSchema<'ONEVO.Api.Contracts.Leave.Requests.SubmitLeaveRequestOnBehalfRequest'>;

/** Generated from the backend contract (`npm run api:types`). Who covers the tasks due during the time off. */
export type TaskCoverChoice =
  ApiSchema<'ONEVO.Application.Features.Leave.Covering.TaskCoverChoice'>;

/** Generated from the backend contract (`npm run api:types`). */
export type ChooseTaskCoverRequest =
  ApiSchema<'ONEVO.Api.Contracts.Leave.Requests.ChooseTaskCoverRequest'>;

export interface CoverableTaskResponse {
  taskId: string;
  shortId: string;
  title: string;
  dueDate: string;
  projectName: string;
}

/** A cover you were asked for on days you now want off. */
export interface CoveringForResponse {
  coverId: string;
  employeeId: string;
  employeeName: string;
  /** The days still to hand over. */
  fromDate: string;
  toDate: string;
  taskCount: number;
  accepted: boolean;
  /** Away on those days, so they can't take over. */
  away: { employeeId: string; name: string }[];
}

/** Matches ONEVO.Application.Features.Leave.Covering.TaskCoverOptionsResponse. */
export interface TaskCoverOptionsResponse {
  tasks: CoverableTaskResponse[];
  covering: CoveringForResponse[];
  /** Listed as away, can't be picked. */
  away: { employeeId: string; name: string }[];
  /** Never listed: you, and anyone whose tasks you cover on these days. */
  hiddenEmployeeIds: string[];
}

export interface LeaveRequestListFilter {
  status?: string;
  fromDate?: string;
  toDate?: string;
  leaveTypeId?: string;
}

/** Generated from the backend contract (`npm run api:types`). */
export type CancelLeaveRequestRequest =
  ApiSchema<'ONEVO.Api.Contracts.Leave.Requests.CancelLeaveRequestRequest'>;

/** Matches ONEVO.Application.Features.Leave.Cancellation.DTOs.Responses.CancelLeaveRequestResponse verbatim. */
export interface CancelLeaveRequestResponse {
  requestId: string;
  status: string;
  isPartialCancellation: boolean;
  effectiveDate: string | null;
  releasedPendingHours: number;
  restoredUsedHours: number;
  remainingHours: number;
  reason: string | null;
  cancelledAt: string;
}
