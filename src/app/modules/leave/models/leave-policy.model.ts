/** One policy = one leave type. Rules live on dated versions; assignments say who it applies to. */
export type LeaveAmountPeriod = 'month' | 'year';
export type LeaveEligibility = 'immediately' | 'after_probation' | 'after_months';
export type LeavePolicyApprovalMode = 'any_one' | 'all_must_approve' | 'in_order' | 'none';
export type LeavePolicyTargetKind = 'legal_entity' | 'department' | 'position' | 'employee';

export interface LeavePolicyBlackout {
  readonly startDate: string;
  readonly endDate: string;
  readonly reason: string | null;
}

/** Who approves one step: the employee's usual approver (manager, department head or HR), or a named person. */
export type LeavePolicyApproverKind = 'usual' | 'person';

export interface LeavePolicyApprover {
  readonly kind: LeavePolicyApproverKind;
  readonly employeeId: string | null;
}

/** One step as the server describes it; `canApprove` is false when a named person may no longer approve. */
export interface LeavePolicyVersionApprover extends LeavePolicyApprover {
  readonly name: string | null;
  readonly canApprove: boolean;
}

/** Someone who may be named as an approver: they have permission to approve time off. */
export interface LeaveApproverOption {
  readonly employeeId: string;
  readonly name: string;
  readonly positionName: string | null;
  readonly avatarFileId: string | null;
}

/** A policy can name at most this many approvers (same limit as the server). */
export const MAX_POLICY_APPROVERS = 5;

/** Every rule of one version. Amounts are hours; notice is days. */
export interface LeavePolicyRules {
  readonly amountHours: number;
  readonly amountPeriod: LeaveAmountPeriod;
  readonly carryForwardCapHours: number | null;
  readonly carryForwardExpiryMonths: number | null;
  readonly eligibleFrom: LeaveEligibility;
  readonly eligibleAfterMonths: number | null;
  readonly minimumNoticeDays: number;
  readonly minRequestHours: number;
  readonly maxRequestHours: number | null;
  readonly maxTeamAbsencePercent: number | null;
  readonly approvalMode: LeavePolicyApprovalMode;
  /** In order; empty means the employee's usual approver. */
  readonly approvers: readonly LeavePolicyApprover[];
  readonly blackouts: readonly LeavePolicyBlackout[];
}

export interface LeavePolicyAssignmentTarget {
  readonly targetKind: LeavePolicyTargetKind;
  readonly targetId: string;
}

export interface LeavePolicyListItem {
  readonly id: string;
  readonly name: string;
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly leaveTypeColor: string;
  readonly amountHours: number;
  readonly amountPeriod: LeaveAmountPeriod;
  readonly currentVersionNumber: number;
  readonly nextVersionEffectiveFrom: string | null;
  readonly assignmentCount: number;
  readonly assignedToSummary: readonly string[];
  readonly isActive: boolean;
}

export interface LeavePolicyVersion extends LeavePolicyRules {
  readonly approvers: readonly LeavePolicyVersionApprover[];
  readonly id: string;
  readonly versionNumber: number;
  readonly effectiveFrom: string;
  readonly isCurrent: boolean;
  readonly isFuture: boolean;
  readonly createdAt: string;
  readonly createdByName: string | null;
}

export interface LeavePolicyAssignment extends LeavePolicyAssignmentTarget {
  readonly id: string;
  readonly targetName: string;
  readonly effectiveFrom: string;
}

export interface LeavePolicyDetail {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly leaveTypeColor: string;
  readonly isActive: boolean;
  readonly current: LeavePolicyVersion;
  readonly versions: readonly LeavePolicyVersion[];
  readonly assignments: readonly LeavePolicyAssignment[];
}

export interface CreateLeavePolicyRequest {
  readonly leaveTypeId: string;
  readonly name: string;
  readonly description: string | null;
  readonly rules: LeavePolicyRules;
  readonly assignments: readonly LeavePolicyAssignmentTarget[];
  readonly replaceConflicts: boolean;
}

export interface AddLeavePolicyVersionRequest {
  readonly applyFrom: string;
  readonly rules: LeavePolicyRules;
}

export interface UpdateLeavePolicyDetailsRequest {
  readonly name: string;
  readonly description: string | null;
}

export interface LeavePolicyAssignmentConflict extends LeavePolicyAssignmentTarget {
  readonly targetName: string;
  readonly existingPolicyId: string;
  readonly existingPolicyName: string;
}

/** Thrown by the API service when the server answers 409 with targets that already have another
 * policy for the same leave type. Resend with replaceConflicts = true after the user confirms. */
export class LeavePolicyConflictError extends Error {
  constructor(readonly conflicts: readonly LeavePolicyAssignmentConflict[]) {
    super('Some targets already have a policy for this time off type.');
  }
}

/** One row per active leave type on the employee screen. */
export interface EmployeeLeavePolicyRow {
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly leaveTypeColor: string;
  readonly policyId: string | null;
  readonly policyName: string | null;
  readonly sourceKind: LeavePolicyTargetKind | null;
  readonly sourceName: string | null;
  readonly amountHours: number | null;
  readonly amountPeriod: LeaveAmountPeriod | null;
  readonly isOverride: boolean;
}

/** How several approvers decide together. */
export const LEAVE_POLICY_SEVERAL_APPROVERS_OPTIONS = [
  { value: 'any_one', label: 'Any one of them can approve' },
  { value: 'all_must_approve', label: 'All of them must approve' },
  { value: 'in_order', label: 'They approve one after another' },
] as const;

export const LEAVE_AMOUNT_PERIOD_OPTIONS = [
  { value: 'month', label: 'month' },
  { value: 'year', label: 'year' },
] as const;

export const LEAVE_ELIGIBILITY_OPTIONS = [
  { value: 'immediately', label: 'Right away' },
  { value: 'after_probation', label: 'After probation' },
  { value: 'after_months', label: 'After a number of months' },
] as const;

export const LEAVE_POLICY_SOURCE_LABELS: Readonly<Record<LeavePolicyTargetKind, string>> = {
  employee: 'Employee',
  position: 'Position',
  department: 'Department',
  legal_entity: 'Company',
};
