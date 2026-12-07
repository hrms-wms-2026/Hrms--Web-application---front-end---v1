/**
 * Form limits for the leave module (Improvements task 24). Each mirrors a backend validator. The frontend may be
 * stricter, never looser: a looser limit lets the user submit a form the server rejects. Description limits stay in
 * `shared/constants/text-limits.ts` (`TEXT_LIMITS`).
 */
export const LEAVE_TYPE_LIMITS = {
  /** `LeaveTypeInputValidator`: name required, max 100. */
  nameMax: 100,
  /** `CreateLeaveTypeCommandValidator`: code required, max 20. */
  codeMax: 20,
  /** `LeaveTypeInputValidator`: a `#RRGGBB` colour. */
  colorPattern: /^#[0-9a-fA-F]{6}$/,
  /** `LeaveTypeInputValidator`: the document threshold must be more than 0 hours. The form asks for at least 0.5. */
  documentAfterHoursMin: 0.5,
} as const;

export const LEAVE_BLACKOUT_LIMITS = {
  /** `LeaveBlackoutInputValidator`: name required, max `LeaveBlackoutPeriod.NameMaxLength` (100). */
  nameMax: 100,
  /** `LeaveBlackoutInputValidator`: reason max `LeaveBlackoutPeriod.ReasonMaxLength` (200). */
  reasonMax: 200,
  /** `LeaveBlackoutInputValidator`: the last day is under `LeaveBlackoutLimits.MaxRangeDays` (366) days after the first. */
  maxSpanDays: 365,
} as const;

export const LEAVE_REQUEST_LIMITS = {
  /** `SubmitLeaveRequestCommandValidator` allows 2000. The form keeps 500 (stricter, a product decision). */
  reasonMax: 500,
} as const;
