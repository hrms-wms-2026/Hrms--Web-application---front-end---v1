import type { LeavePolicyApprovalMode } from './leave-policy.model';

/** Matches GET /leave/policies/approver-map: who approves whom for one time off type, as of today. */
export interface LeaveApproverMap {
  readonly leaveTypeId: string;
  readonly people: readonly LeaveApproverMapPerson[];
  readonly routes: readonly LeaveApproverMapRoute[];
}

export interface LeaveApproverMapPerson {
  readonly employeeId: string;
  readonly name: string;
  readonly positionName: string | null;
  readonly avatarFileId: string | null;
  /** They have permission to approve time off, whether or not anyone's requests go to them. */
  readonly canApprove: boolean;
}

export type LeaveApproverMapOutcome =
  'approvers' | 'automatic' | 'no_policy' | 'not_offered' | 'nobody';

export type LeaveApproverReason =
  'manager' | 'position_owner' | 'department_owner' | 'named' | 'hr_no_approver' | 'hr_for_named';

export interface LeaveApproverMapStep {
  readonly employeeId: string;
  readonly reason: LeaveApproverReason;
  readonly coversForEmployeeId: string | null;
}

export interface LeaveApproverMapRoute {
  readonly employeeId: string;
  readonly outcome: LeaveApproverMapOutcome;
  readonly policyId: string | null;
  readonly policyName: string | null;
  readonly approvalMode: LeavePolicyApprovalMode | null;
  /** In order. */
  readonly approvers: readonly LeaveApproverMapStep[];
  /** People the policy names who left or lost the permission; HR stands in for them. */
  readonly canNoLongerApprove: readonly string[];
}
