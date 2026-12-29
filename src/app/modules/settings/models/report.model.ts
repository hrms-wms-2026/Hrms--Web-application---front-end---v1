/** Settings → Reports. One entry per report the page can run; new reports are added here. */
export type ReportId =
  | 'attendance-summary'
  | 'attendance-corrections'
  | 'attendance-alerts'
  | 'checklist-progress'
  | 'daily-register'
  | 'employee-directory'
  | 'joiners-leavers'
  | 'leave-approvals'
  | 'milestone-progress'
  | 'leave-balance'
  | 'leave-taken'
  | 'meeting-attendance'
  | 'overtime'
  | 'productivity'
  | 'project-hours'
  | 'task-delivery'
  | 'timesheet';

export type ReportExportFormat = 'xlsx' | 'csv';

/** How a preview cell is written. The file gets the raw value. */
export type ReportColumnFormat = 'text' | 'code' | 'number' | 'percent' | 'hours' | 'date' | 'time';

export interface ReportColumn {
  /** The row property it shows; the server takes the same keys as `columns=`. */
  key: string;
  label: string;
  /** Always shown and exported, so every row says who it is. */
  locked?: boolean;
  format?: ReportColumnFormat;
  /** A value below zero is shown in the danger colour (a negative leave balance). */
  negativeIsDanger?: boolean;
  /** A value above zero is shown in the danger colour (short hours). */
  positiveIsDanger?: boolean;
  /** A value above this is shown in the danger colour (more than 100% of an estimate used). */
  dangerAbove?: number;
  /** A value below this is shown in the danger colour (under half of a meeting attended). */
  dangerBelow?: number;
}

export interface ReportStatusOption {
  value: string;
  label: string;
}

export interface ReportDefinition {
  id: ReportId;
  label: string;
  description: string;
  /** Every permission listed is required to run the report. */
  permissions: readonly string[];
  /** Module keys; the report shows only when the tenant has all of them. */
  modules: readonly string[];
  /** Every column, in table and file order. Matches the server's column list for the report. */
  columns: readonly ReportColumn[];
  /** Shown until the user picks their own. */
  defaultColumns: readonly string[];
  /** Where this browser keeps the user's column choice. */
  columnsStorageKey: string;
  searchPlaceholder: string;
  /** Hides the Department filter when false (reports whose rows are not people). Shown by default. */
  departmentFilter?: boolean;
  /** Shows the Project filter. */
  projectFilter: boolean;
  /** Shows the Leave type filter. */
  leaveTypeFilter: boolean;
  /** The Status chips, in order; none hides them. */
  statusOptions: readonly ReportStatusOption[];
  /** The chips' heading when they are not statuses (default "Status"). */
  statusHeading?: string;
  /** Chips ticked when the report is opened; none ticked means every status. */
  defaultStatuses: readonly string[];
  /** Shows the "Show weekends and holidays" box. */
  daysOffFilter: boolean;
  /** A Year picker instead of the date range (reports that cover a whole year). */
  yearFilter: boolean;
  /** No date range: the report shows things as they are today (the employee directory). */
  asOfToday?: boolean;
  /** Shows the "Only negative balances" box. */
  negativeFilter: boolean;
  /** Rows per row noun in the totals row ("12 employees", "40 entries"). */
  rowNoun: [singular: string, plural: string];
  footnote: string;
}

/** Every attendance summary column. Matches AttendanceSummaryReportFileBuilder.Columns. */
export const ATTENDANCE_SUMMARY_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'position', label: 'Position' },
  { key: 'workingDays', label: 'Working days', format: 'number' },
  { key: 'presentDays', label: 'Present', format: 'number' },
  { key: 'lateDays', label: 'Late', format: 'number' },
  { key: 'absentDays', label: 'Absent', format: 'number' },
  { key: 'leaveDays', label: 'Time off', format: 'number' },
  { key: 'pendingDays', label: 'Not yet recorded', format: 'number' },
  { key: 'notRequiredDays', label: 'Clock-in not required', format: 'number' },
  { key: 'attendanceRate', label: 'Attendance %', format: 'percent' },
];

/** Position, "not yet recorded" and "clock-in not required" are opt-in. */
export const DEFAULT_ATTENDANCE_SUMMARY_COLUMNS: readonly string[] =
  ATTENDANCE_SUMMARY_COLUMNS.filter(
    (c) => !['position', 'pendingDays', 'notRequiredDays'].includes(c.key),
  ).map((c) => c.key);

/** Every timesheet column. Matches TimesheetReportColumns.All. */
export const TIMESHEET_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'date', label: 'Date', format: 'date' },
  { key: 'project', label: 'Project' },
  { key: 'taskId', label: 'Task ID', format: 'code' },
  { key: 'task', label: 'Task' },
  { key: 'hours', label: 'Hours', format: 'hours' },
  { key: 'minutes', label: 'Minutes', format: 'number' },
];

/** Minutes are opt-in: hours already say the same. */
export const DEFAULT_TIMESHEET_COLUMNS: readonly string[] = TIMESHEET_COLUMNS.filter(
  (c) => c.key !== 'minutes',
).map((c) => c.key);

/** Every daily register column. Matches DailyRegisterReportColumns.All. */
export const DAILY_REGISTER_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'date', label: 'Date', format: 'date' },
  { key: 'dayType', label: 'Day type' },
  { key: 'status', label: 'Status' },
  { key: 'scheduledIn', label: 'Scheduled in', format: 'time' },
  { key: 'scheduledOut', label: 'Scheduled out', format: 'time' },
  { key: 'clockIn', label: 'Clock in', format: 'time' },
  { key: 'clockOut', label: 'Clock out', format: 'time' },
  { key: 'workedHours', label: 'Worked hours', format: 'hours' },
  { key: 'breakMinutes', label: 'Break (min)', format: 'number' },
  { key: 'lateMinutes', label: 'Late (min)', format: 'number' },
  { key: 'leftEarlyMinutes', label: 'Left early (min)', format: 'number' },
  { key: 'workMode', label: 'Work mode' },
  { key: 'clockedInFrom', label: 'Clocked in from' },
];

/** Break, work mode and "clocked in from" are opt-in. */
export const DEFAULT_DAILY_REGISTER_COLUMNS: readonly string[] = DAILY_REGISTER_COLUMNS.filter(
  (c) => !['breakMinutes', 'workMode', 'clockedInFrom'].includes(c.key),
).map((c) => c.key);

/** The status chips; "off" days come from the "Show days off" box instead. */
export const DAILY_REGISTER_STATUSES: readonly ReportStatusOption[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
  { value: 'leave', label: 'Time off' },
  { value: 'pending', label: 'Not yet recorded' },
  { value: 'not_required', label: 'Not required' },
];

/** Every leave taken column. Matches LeaveTakenReportColumns.All. */
export const LEAVE_TAKEN_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'leaveType', label: 'Time off type' },
  { key: 'paid', label: 'Paid' },
  { key: 'startDate', label: 'From', format: 'date' },
  { key: 'endDate', label: 'To', format: 'date' },
  { key: 'status', label: 'Status' },
  { key: 'days', label: 'Days', format: 'number' },
  { key: 'paidHours', label: 'Paid hours', format: 'hours' },
  { key: 'unpaidHours', label: 'Unpaid hours', format: 'hours' },
  { key: 'daysInRange', label: 'Days in range', format: 'number' },
  { key: 'paidHoursInRange', label: 'Paid hours in range', format: 'hours' },
  { key: 'unpaidHoursInRange', label: 'Unpaid hours in range', format: 'hours' },
  { key: 'reason', label: 'Reason' },
  { key: 'submittedOn', label: 'Submitted on', format: 'date' },
  { key: 'approvedBy', label: 'Approved by' },
  { key: 'approvedOn', label: 'Approved on', format: 'date' },
  { key: 'onBehalf', label: 'Submitted for them' },
  { key: 'noticeMissed', label: 'Notice missed' },
  { key: 'overBalanceHours', label: 'Over balance (hours)', format: 'hours' },
];

/** Whole-request hours, the reason, dates of submission/approval and the flags are opt-in. */
export const DEFAULT_LEAVE_TAKEN_COLUMNS: readonly string[] = LEAVE_TAKEN_COLUMNS.filter(
  (c) =>
    ![
      'paidHours',
      'unpaidHours',
      'reason',
      'submittedOn',
      'approvedOn',
      'onBehalf',
      'noticeMissed',
      'overBalanceHours',
    ].includes(c.key),
).map((c) => c.key);

export const LEAVE_TAKEN_STATUSES: readonly ReportStatusOption[] = [
  { value: 'approved', label: 'Approved' },
  { value: 'partly_cancelled', label: 'Partly cancelled' },
  { value: 'pending', label: 'Pending' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
];

/** Every productivity summary column. Matches ProductivityReportColumns.All. */
export const PRODUCTIVITY_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'daysWithData', label: 'Days with data', format: 'number' },
  { key: 'workedHours', label: 'Worked hours', format: 'hours' },
  { key: 'activeHours', label: 'Active hours', format: 'hours' },
  { key: 'idleHours', label: 'Idle hours', format: 'hours' },
  { key: 'meetingHours', label: 'Meeting hours', format: 'hours' },
  { key: 'focusHours', label: 'Focus hours', format: 'hours' },
  { key: 'workAppHours', label: 'Work app hours', format: 'hours' },
  { key: 'personalAppHours', label: 'Personal app hours', format: 'hours' },
  { key: 'unknownAppHours', label: 'Unknown app hours', format: 'hours' },
  { key: 'activePercent', label: 'Active %', format: 'percent' },
  { key: 'activityScore', label: 'Activity score', format: 'number' },
  { key: 'dataCoverage', label: 'Data coverage %', format: 'percent' },
];

/** Idle hours, the personal/unknown app split and data coverage are opt-in. */
export const DEFAULT_PRODUCTIVITY_COLUMNS: readonly string[] = PRODUCTIVITY_COLUMNS.filter(
  (c) => !['idleHours', 'personalAppHours', 'unknownAppHours', 'dataCoverage'].includes(c.key),
).map((c) => c.key);

/** Every leave balance column. Matches LeaveBalanceReportColumns.All. */
export const LEAVE_BALANCE_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'legalEntity', label: 'Legal entity' },
  { key: 'leaveType', label: 'Time off type' },
  { key: 'entitledHours', label: 'Entitled (hours)', format: 'hours' },
  { key: 'carriedForwardHours', label: 'Carried forward (hours)', format: 'hours' },
  { key: 'usedHours', label: 'Used (hours)', format: 'hours' },
  { key: 'pendingHours', label: 'Pending (hours)', format: 'hours' },
  { key: 'remainingHours', label: 'Remaining (hours)', format: 'hours', negativeIsDanger: true },
  { key: 'source', label: 'Source' },
];

/** Legal entity and source are opt-in. */
export const DEFAULT_LEAVE_BALANCE_COLUMNS: readonly string[] = LEAVE_BALANCE_COLUMNS.filter(
  (c) => c.key !== 'legalEntity' && c.key !== 'source',
).map((c) => c.key);

/** Every overtime & short hours column. Matches OvertimeReportColumns.All. */
export const OVERTIME_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'requiredHours', label: 'Required hours', format: 'hours' },
  { key: 'workedHours', label: 'Worked hours', format: 'hours' },
  { key: 'overtimeHours', label: 'Overtime hours', format: 'hours' },
  { key: 'shortHours', label: 'Short hours', format: 'hours', positiveIsDanger: true },
  { key: 'netHours', label: 'Net hours', format: 'hours', negativeIsDanger: true },
  { key: 'overtimeDays', label: 'Overtime days', format: 'number' },
  { key: 'shortDays', label: 'Short days', format: 'number' },
  { key: 'daysOffWorkedHours', label: 'Weekend/holiday hours', format: 'hours' },
  { key: 'absentDays', label: 'Absent days', format: 'number' },
  { key: 'leaveDays', label: 'Time off days', format: 'number' },
  { key: 'missingClockOutDays', label: 'Days missing clock-out', format: 'number' },
];

/** Day counts beyond overtime/short, weekend hours and missing clock-outs are opt-in. */
export const DEFAULT_OVERTIME_COLUMNS: readonly string[] = OVERTIME_COLUMNS.filter(
  (c) => !['daysOffWorkedHours', 'absentDays', 'leaveDays', 'missingClockOutDays'].includes(c.key),
).map((c) => c.key);

/** The chips: keep people with overtime and/or short hours (none ticked = everyone). */
export const OVERTIME_HOURS: readonly ReportStatusOption[] = [
  { value: 'overtime', label: 'With overtime' },
  { value: 'short', label: 'With short hours' },
];

/** Every joiners & leavers column. Matches JoinersLeaversReportColumns.All. */
export const JOINERS_LEAVERS_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'position', label: 'Position' },
  { key: 'employmentType', label: 'Employment type' },
  { key: 'movement', label: 'Movement' },
  { key: 'date', label: 'Date', format: 'date' },
  { key: 'status', label: 'Status' },
  { key: 'reason', label: 'Reason' },
  { key: 'rehireEligible', label: 'Rehire eligible' },
  { key: 'tenureYears', label: 'Tenure (years)', format: 'number' },
];

/** Rehire eligibility is opt-in. */
export const DEFAULT_JOINERS_LEAVERS_COLUMNS: readonly string[] = JOINERS_LEAVERS_COLUMNS.filter(
  (c) => c.key !== 'rehireEligible',
).map((c) => c.key);

/** The movement chips (none ticked = all). */
export const JOINERS_LEAVERS_MOVEMENTS: readonly ReportStatusOption[] = [
  { value: 'joined', label: 'Joined' },
  { value: 'left', label: 'Left' },
  { value: 'leaving', label: 'Leaving' },
];

/** Every employee directory column. Matches EmployeeDirectoryReportColumns.All. */
export const EMPLOYEE_DIRECTORY_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'position', label: 'Position' },
  { key: 'reportingManager', label: 'Reporting manager' },
  { key: 'employmentType', label: 'Employment type' },
  { key: 'legalEntity', label: 'Company' },
  { key: 'workMode', label: 'Work mode' },
  { key: 'email', label: 'Work email' },
  { key: 'status', label: 'Status' },
  { key: 'hireDate', label: 'Hire date', format: 'date' },
  { key: 'tenureYears', label: 'Tenure (years)', format: 'number' },
];

/** Company and work mode are opt-in. */
export const DEFAULT_EMPLOYEE_DIRECTORY_COLUMNS: readonly string[] =
  EMPLOYEE_DIRECTORY_COLUMNS.filter((c) => c.key !== 'legalEntity' && c.key !== 'workMode').map(
    (c) => c.key,
  );

/** The employment type chips (none ticked = everyone). Keys are the server's employment type codes. */
export const EMPLOYEE_DIRECTORY_EMPLOYMENT_TYPES: readonly ReportStatusOption[] = [
  { value: 'full_time', label: 'Full-time' },
  { value: 'part_time', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
  { value: 'intern', label: 'Intern' },
];

/** Every project hours column. Matches ProjectHoursReportColumns.All. */
export const PROJECT_HOURS_COLUMNS: readonly ReportColumn[] = [
  { key: 'project', label: 'Project' },
  { key: 'taskId', label: 'Task ID', locked: true, format: 'code' },
  { key: 'task', label: 'Task', locked: true },
  { key: 'sprint', label: 'Sprint' },
  { key: 'assignee', label: 'Assignee' },
  { key: 'status', label: 'Status' },
  { key: 'dueDate', label: 'Due date', format: 'date' },
  { key: 'completedOn', label: 'Completed on', format: 'date' },
  { key: 'estimatedHours', label: 'Estimated hours', format: 'hours' },
  { key: 'loggedHours', label: 'Logged in range', format: 'hours' },
  { key: 'totalLoggedHours', label: 'Total logged', format: 'hours' },
  { key: 'remainingHours', label: 'Hours left', format: 'hours' },
  { key: 'usedPercent', label: '% of estimate', format: 'percent', dangerAbove: 100 },
  { key: 'budget', label: 'Budget' },
];

/** Sprint and completed date are opt-in. */
export const DEFAULT_PROJECT_HOURS_COLUMNS: readonly string[] = PROJECT_HOURS_COLUMNS.filter(
  (c) => c.key !== 'sprint' && c.key !== 'completedOn',
).map((c) => c.key);

/** The budget chips (none ticked = every task). */
export const PROJECT_HOURS_BUDGETS: readonly ReportStatusOption[] = [
  { value: 'over', label: 'Over estimate' },
  { value: 'within', label: 'Within estimate' },
  { value: 'none', label: 'No estimate' },
];

/** Every task delivery column. Matches TaskDeliveryReportColumns.All. */
export const TASK_DELIVERY_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'completed', label: 'Completed', format: 'number' },
  { key: 'onTime', label: 'On time', format: 'number' },
  { key: 'late', label: 'Late', format: 'number', positiveIsDanger: true },
  { key: 'noDueDate', label: 'No due date', format: 'number' },
  { key: 'onTimePercent', label: 'On time %', format: 'percent' },
  { key: 'averageDaysLate', label: 'Avg days late', format: 'number' },
  { key: 'openTasks', label: 'Open now', format: 'number' },
  { key: 'overdueNow', label: 'Overdue now', format: 'number', positiveIsDanger: true },
  { key: 'storyPoints', label: 'Story points done', format: 'number' },
];

/** "No due date" and story points are opt-in. */
export const DEFAULT_TASK_DELIVERY_COLUMNS: readonly string[] = TASK_DELIVERY_COLUMNS.filter(
  (c) => c.key !== 'noDueDate' && c.key !== 'storyPoints',
).map((c) => c.key);

/** The chips: keep people with overdue tasks and/or late completions (none ticked = everyone). */
export const TASK_DELIVERY_SHOW: readonly ReportStatusOption[] = [
  { value: 'overdue', label: 'With overdue tasks' },
  { value: 'late', label: 'With late completions' },
];

/** Every onboarding & offboarding progress column. Matches ChecklistProgressReportColumns.All. */
export const CHECKLIST_PROGRESS_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'position', label: 'Position' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'startDate', label: 'Started', format: 'date' },
  { key: 'lastWorkingDay', label: 'Last working day', format: 'date' },
  { key: 'tasks', label: 'Tasks', format: 'number' },
  { key: 'done', label: 'Done', format: 'number' },
  { key: 'skipped', label: 'Skipped', format: 'number' },
  { key: 'open', label: 'Open', format: 'number' },
  { key: 'overdue', label: 'Overdue', format: 'number', positiveIsDanger: true },
  { key: 'percentComplete', label: '% complete', format: 'percent' },
  { key: 'nextTask', label: 'Next task' },
  { key: 'nextDueDate', label: 'Next due', format: 'date' },
  { key: 'state', label: 'State' },
];

/** Position, skipped and the state column are opt-in. */
export const DEFAULT_CHECKLIST_PROGRESS_COLUMNS: readonly string[] =
  CHECKLIST_PROGRESS_COLUMNS.filter((c) => !['position', 'skipped', 'state'].includes(c.key)).map(
    (c) => c.key,
  );

/** The state chips (none ticked = every checklist). */
export const CHECKLIST_PROGRESS_STATES: readonly ReportStatusOption[] = [
  { value: 'in_progress', label: 'In progress' },
  { value: 'overdue', label: 'With overdue tasks' },
  { value: 'finished', label: 'Finished' },
];

/** Every attendance corrections column. Matches AttendanceCorrectionsReportColumns.All. */
export const ATTENDANCE_CORRECTIONS_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'workDate', label: 'Work date', format: 'date' },
  { key: 'type', label: 'Type' },
  { key: 'originalIn', label: 'Was in', format: 'time' },
  { key: 'originalOut', label: 'Was out', format: 'time' },
  { key: 'originalBreakMinutes', label: 'Was break (min)', format: 'number' },
  { key: 'requestedIn', label: 'Asked in', format: 'time' },
  { key: 'requestedOut', label: 'Asked out', format: 'time' },
  { key: 'requestedBreakMinutes', label: 'Asked break (min)', format: 'number' },
  { key: 'approvedIn', label: 'Approved in', format: 'time' },
  { key: 'approvedOut', label: 'Approved out', format: 'time' },
  { key: 'approvedBreakMinutes', label: 'Approved break (min)', format: 'number' },
  { key: 'paidHoursChange', label: 'Paid time change (h)', format: 'hours' },
  { key: 'paidMinutesChange', label: 'Paid time change (min)', format: 'number' },
  { key: 'reason', label: 'Reason' },
  { key: 'status', label: 'Status' },
  { key: 'autoApproved', label: 'Auto-approved' },
  { key: 'requestedBy', label: 'Requested by' },
  { key: 'onBehalf', label: 'Asked by someone else' },
  { key: 'submittedOn', label: 'Submitted' },
  { key: 'reviewedBy', label: 'Reviewed by' },
  { key: 'reviewedOn', label: 'Reviewed' },
  { key: 'reviewComment', label: 'Review comment' },
  { key: 'daysWaiting', label: 'Days waiting', format: 'number', dangerAbove: 3 },
];

/** Break minutes, approved times, minutes, auto-approved, on-behalf, review times and comment are opt-in. */
export const DEFAULT_ATTENDANCE_CORRECTIONS_COLUMNS: readonly string[] = [
  'employeeNumber',
  'name',
  'department',
  'workDate',
  'type',
  'originalIn',
  'originalOut',
  'requestedIn',
  'requestedOut',
  'paidHoursChange',
  'reason',
  'status',
  'requestedBy',
  'submittedOn',
  'reviewedBy',
  'daysWaiting',
];

/** Status chips match any; "Asked by someone else" narrows them (none ticked = every request). */
export const ATTENDANCE_CORRECTIONS_STATUSES: readonly ReportStatusOption[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'on_behalf', label: 'Asked by someone else' },
];

/** Every attendance alerts column. Matches AttendanceAlertsReportColumns.All. */
export const ATTENDANCE_ALERTS_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'workDate', label: 'Work date', format: 'date' },
  { key: 'issue', label: 'Issue' },
  { key: 'detail', label: 'Detail' },
  { key: 'state', label: 'State' },
  { key: 'resolvedBy', label: 'Resolved by' },
  { key: 'resolvedOn', label: 'Resolved' },
  { key: 'note', label: 'Note' },
  { key: 'deductedHours', label: 'Time off deducted (h)', format: 'hours' },
  { key: 'deductionStatus', label: 'Deduction' },
  { key: 'leaveType', label: 'Deducted from' },
  { key: 'detectedOn', label: 'Raised' },
  { key: 'daysOpen', label: 'Days open', format: 'number', dangerAbove: 3 },
];

/** Detail, resolved time, note, deduction status and raised time are opt-in. */
export const DEFAULT_ATTENDANCE_ALERTS_COLUMNS: readonly string[] = [
  'employeeNumber',
  'name',
  'department',
  'workDate',
  'issue',
  'state',
  'resolvedBy',
  'deductedHours',
  'leaveType',
  'daysOpen',
];

/** State chips match any; "With a deduction" narrows them (none ticked = every alert). */
export const ATTENDANCE_ALERTS_STATES: readonly ReportStatusOption[] = [
  { value: 'open', label: 'Open' },
  { value: 'excused', label: 'Excused' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'converted_to_leave', label: 'Converted to time off' },
  { value: 'time_off_returned', label: 'Time off given back' },
  { value: 'time_off_kept', label: 'Kept as time off' },
  { value: 'with_deduction', label: 'With a deduction' },
];

/** Every meeting attendance column. Matches MeetingAttendanceReportColumns.All. */
export const MEETING_ATTENDANCE_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'date', label: 'Date', format: 'date' },
  { key: 'time', label: 'Time' },
  { key: 'meeting', label: 'Meeting' },
  { key: 'organizer', label: 'Organizer' },
  { key: 'outcome', label: 'Outcome' },
  { key: 'minutesAttended', label: 'Minutes attended', format: 'number' },
  { key: 'attendedPercent', label: 'Attended %', format: 'percent', dangerBelow: 50 },
  { key: 'lateMinutes', label: 'Joined late (min)', format: 'number', dangerAbove: 10 },
  { key: 'leftEarlyMinutes', label: 'Left early (min)', format: 'number', dangerAbove: 10 },
  { key: 'firstJoined', label: 'First joined' },
  { key: 'lastLeft', label: 'Last left' },
  { key: 'scheduledMinutes', label: 'Scheduled (min)', format: 'number' },
  { key: 'source', label: 'Attendance source' },
];

/** First joined, last left, scheduled minutes and source are opt-in. */
export const DEFAULT_MEETING_ATTENDANCE_COLUMNS: readonly string[] = [
  'employeeNumber',
  'name',
  'department',
  'date',
  'time',
  'meeting',
  'organizer',
  'outcome',
  'minutesAttended',
  'attendedPercent',
  'lateMinutes',
  'leftEarlyMinutes',
];

/** Outcome chips match any; "Late or left early" narrows them (none ticked = every row). */
export const MEETING_ATTENDANCE_OUTCOMES: readonly ReportStatusOption[] = [
  { value: 'joined', label: 'Joined' },
  { value: 'no_join_recorded', label: 'No join recorded' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'not_tracked', label: 'Not tracked' },
  { value: 'late_or_left_early', label: 'Late or left early' },
];

/** Every leave approvals column. Matches LeaveApprovalsReportColumns.All. */
export const LEAVE_APPROVALS_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true, format: 'code' },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'leaveType', label: 'Time off type' },
  { key: 'startDate', label: 'From', format: 'date' },
  { key: 'endDate', label: 'To', format: 'date' },
  { key: 'hours', label: 'Hours', format: 'hours' },
  { key: 'submittedOn', label: 'Submitted' },
  { key: 'status', label: 'Status' },
  { key: 'approvers', label: 'Approvers' },
  { key: 'decidedBy', label: 'Decided by' },
  { key: 'decidedOn', label: 'Decided' },
  { key: 'hoursToDecide', label: 'Hours to decide', format: 'number', dangerAbove: 48 },
  { key: 'daysWaiting', label: 'Days waiting', format: 'number', dangerAbove: 2 },
  { key: 'approvalRule', label: 'Approval rule' },
  { key: 'delegates', label: 'Delegates' },
  { key: 'onBehalf', label: 'Submitted for them' },
  { key: 'submittedBy', label: 'Submitted by' },
  { key: 'noticeMissed', label: 'Notice missed' },
  { key: 'comment', label: 'Comment' },
];

/** Approval rule, delegates, who submitted, notice missed and the comment are opt-in. */
export const DEFAULT_LEAVE_APPROVALS_COLUMNS: readonly string[] = [
  'employeeNumber',
  'name',
  'department',
  'leaveType',
  'startDate',
  'endDate',
  'hours',
  'submittedOn',
  'status',
  'approvers',
  'decidedBy',
  'decidedOn',
  'hoursToDecide',
  'daysWaiting',
];

/** Status chips match any; "Waiting over 2 days" narrows them (none ticked = every request). */
export const LEAVE_APPROVALS_STATUSES: readonly ReportStatusOption[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'waiting_over_2_days', label: 'Waiting over 2 days' },
];

/** Every milestone progress column. Matches MilestoneProgressReportColumns.All. */
export const MILESTONE_PROGRESS_COLUMNS: readonly ReportColumn[] = [
  { key: 'project', label: 'Project', locked: true },
  { key: 'milestone', label: 'Milestone', locked: true },
  { key: 'startDate', label: 'Start', format: 'date' },
  { key: 'endDate', label: 'End', format: 'date' },
  { key: 'status', label: 'Status' },
  { key: 'tasksDone', label: 'Tasks done', format: 'number' },
  { key: 'tasksTotal', label: 'Tasks', format: 'number' },
  { key: 'percentDone', label: '% done', format: 'percent' },
  { key: 'overdueTasks', label: 'Overdue tasks', format: 'number', positiveIsDanger: true },
  { key: 'daysLeft', label: 'Days left', format: 'number', negativeIsDanger: true },
  { key: 'hoursLogged', label: 'Hours logged', format: 'hours' },
  { key: 'finishedOn', label: 'Finished', format: 'date' },
  { key: 'delivery', label: 'On time' },
  { key: 'goal', label: 'Goal' },
  { key: 'createdBy', label: 'Created by' },
  { key: 'tasksAddedAfterStart', label: 'Added after start', format: 'number' },
];

/** Goal, who created it, on time and tasks added after the start are opt-in. */
export const DEFAULT_MILESTONE_PROGRESS_COLUMNS: readonly string[] = [
  'project',
  'milestone',
  'startDate',
  'endDate',
  'status',
  'tasksDone',
  'tasksTotal',
  'percentDone',
  'overdueTasks',
  'daysLeft',
  'hoursLogged',
  'finishedOn',
];

/** Status chips match any; "Running late" narrows them (none ticked = every milestone). */
export const MILESTONE_PROGRESS_STATUSES: readonly ReportStatusOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'complete', label: 'Complete' },
  { value: 'achieved', label: 'Achieved' },
  { value: 'running_late', label: 'Running late' },
];

export const REPORTS: readonly ReportDefinition[] = [
  {
    id: 'attendance-summary',
    label: 'Attendance summary',
    description: 'Working, present, late, absent and time off days per employee for a date range.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
    columns: ATTENDANCE_SUMMARY_COLUMNS,
    defaultColumns: DEFAULT_ATTENDANCE_SUMMARY_COLUMNS,
    columnsStorageKey: 'crownus.reports.attendanceSummary.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: [],
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['employee', 'employees'],
    footnote:
      'Present includes late days. Attendance is present ÷ (present + absent); time off and days without required clock-in are not counted against it.',
  },
  {
    id: 'checklist-progress',
    label: 'Onboarding & offboarding progress',
    description:
      'Each onboarding and offboarding checklist as of today: tasks done, open and overdue, and what is due next.',
    // No permission, like the Employees list: what each viewer sees is decided by the server.
    permissions: [],
    modules: ['core_hr'],
    columns: CHECKLIST_PROGRESS_COLUMNS,
    defaultColumns: DEFAULT_CHECKLIST_PROGRESS_COLUMNS,
    columnsStorageKey: 'crownus.reports.checklistProgress.columns',
    searchPlaceholder: 'Name, employee no. or task',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: CHECKLIST_PROGRESS_STATES,
    statusHeading: 'State',
    defaultStatuses: ['in_progress'],
    daysOffFilter: false,
    yearFilter: false,
    asOfToday: true,
    negativeFilter: false,
    rowNoun: ['checklist', 'checklists'],
    footnote:
      '% complete counts done and skipped (approved bypass) tasks; overdue is open tasks due before today. Offboarding is shown only to those who see the whole company or can offboard employees; everyone else sees onboarding for the people in their Employees list.',
  },
  {
    id: 'daily-register',
    label: 'Daily attendance register',
    description:
      'Each employee, each day: status, scheduled and actual times, hours, late and left-early minutes.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
    columns: DAILY_REGISTER_COLUMNS,
    defaultColumns: DEFAULT_DAILY_REGISTER_COLUMNS,
    columnsStorageKey: 'crownus.reports.dailyRegister.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: DAILY_REGISTER_STATUSES,
    defaultStatuses: [],
    daysOffFilter: true,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['day', 'days'],
    footnote:
      "Statuses match the attendance summary. Times are in each day's schedule timezone; left early is scheduled end minus clock out.",
  },
  {
    id: 'employee-directory',
    label: 'Employee directory',
    description:
      'Everyone you can see in Employees, as of today: department, position, manager, employment type, hire date and tenure.',
    // No permission, like the Employees list: what each viewer sees is decided by the server.
    permissions: [],
    modules: ['core_hr'],
    columns: EMPLOYEE_DIRECTORY_COLUMNS,
    defaultColumns: DEFAULT_EMPLOYEE_DIRECTORY_COLUMNS,
    columnsStorageKey: 'crownus.reports.employeeDirectory.columns',
    searchPlaceholder: 'Name, employee no. or email',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: EMPLOYEE_DIRECTORY_EMPLOYMENT_TYPES,
    statusHeading: 'Employment type',
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    asOfToday: true,
    negativeFilter: false,
    rowNoun: ['employee', 'employees'],
    footnote:
      'The same people and details as the Employees list. People who left are in Joiners & leavers. Tenure is years since the hire date.',
  },
  {
    id: 'joiners-leavers',
    label: 'Joiners & leavers',
    description:
      'Who joined, left or is leaving in the date range, with the reason and tenure, plus headcount and turnover.',
    // No permission, like the Employees list: what each viewer sees is decided by the server.
    permissions: [],
    modules: ['core_hr'],
    columns: JOINERS_LEAVERS_COLUMNS,
    defaultColumns: DEFAULT_JOINERS_LEAVERS_COLUMNS,
    columnsStorageKey: 'crownus.reports.joinersLeavers.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: JOINERS_LEAVERS_MOVEMENTS,
    statusHeading: 'Movement',
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['movement', 'movements'],
    footnote:
      'Joined is the hire date; left and leaving use the last working day. People who left or are leaving are shown only to those who see the whole company or can offboard employees. Turnover is people who left ÷ the average of the start and end headcount.',
  },
  {
    id: 'leave-balance',
    label: 'Time off balance',
    description:
      'Each employee and time off type for a year: entitled, carried forward, used, pending and remaining hours.',
    permissions: ['leave:read'],
    modules: ['leave'],
    columns: LEAVE_BALANCE_COLUMNS,
    defaultColumns: DEFAULT_LEAVE_BALANCE_COLUMNS,
    columnsStorageKey: 'crownus.reports.leaveBalance.columns',
    searchPlaceholder: 'Name, employee no. or time off type',
    projectFilter: false,
    leaveTypeFilter: true,
    statusOptions: [],
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: true,
    negativeFilter: true,
    rowNoun: ['balance', 'balances'],
    footnote:
      'Hours as on Settings → Time Off → Entitlements. Remaining is entitled + carried forward − used − pending; below zero is shown in red. A time off type someone has no entitlement for is not listed.',
  },
  {
    id: 'leave-taken',
    label: 'Time off taken',
    description:
      'Each time off request in the date range: type, dates, days and paid/unpaid hours, status and approver.',
    permissions: ['leave:read'],
    modules: ['leave'],
    columns: LEAVE_TAKEN_COLUMNS,
    defaultColumns: DEFAULT_LEAVE_TAKEN_COLUMNS,
    columnsStorageKey: 'crownus.reports.leaveTaken.columns',
    searchPlaceholder: 'Name, employee no. or time off type',
    projectFilter: false,
    leaveTypeFilter: true,
    statusOptions: LEAVE_TAKEN_STATUSES,
    defaultStatuses: ['approved', 'partly_cancelled'],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['request', 'requests'],
    footnote:
      'Days and hours are what is booked now, after partial cancels or date changes. "In range" counts only the days between the chosen dates, so time off that crosses the start or end still shows its full dates.',
  },
  {
    id: 'leave-approvals',
    label: 'Time off approvals',
    description:
      'Each time off request submitted in the date range: who approves it, who decided, how long it took and what is still waiting.',
    permissions: ['leave:read'],
    modules: ['leave'],
    columns: LEAVE_APPROVALS_COLUMNS,
    defaultColumns: DEFAULT_LEAVE_APPROVALS_COLUMNS,
    columnsStorageKey: 'crownus.reports.leaveApprovals.columns',
    searchPlaceholder: 'Name, employee no., time off type or approver',
    projectFilter: false,
    leaveTypeFilter: true,
    statusOptions: LEAVE_APPROVALS_STATUSES,
    defaultStatuses: ['pending'],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['request', 'requests'],
    footnote:
      "Rows follow the day the request was submitted. Times are in the company's timezone. Hours to decide runs from submission to the final decision; auto-approved requests are left out of the average. Partly cancelled requests count as approved.",
  },
  {
    id: 'overtime',
    label: 'Overtime & short hours',
    description:
      'Required against worked hours per employee for a date range: overtime, short hours and net, day by day.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
    columns: OVERTIME_COLUMNS,
    defaultColumns: DEFAULT_OVERTIME_COLUMNS,
    columnsStorageKey: 'crownus.reports.overtime.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: OVERTIME_HOURS,
    statusHeading: 'Show only',
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['employee', 'employees'],
    footnote:
      'Each day is measured on its own, so an overtime day does not cancel a short one. Required hours leave out the break; all time worked on a weekend or holiday is overtime. Absent and time off days are counted, not measured, and days missing a clock-out are left out of the hours.',
  },
  {
    id: 'productivity',
    label: 'Productivity summary',
    description:
      'Active, focus, meeting and app hours per employee from the desktop agent, beside hours worked.',
    permissions: ['monitoring:read'],
    modules: ['activity_monitoring'],
    columns: PRODUCTIVITY_COLUMNS,
    defaultColumns: DEFAULT_PRODUCTIVITY_COLUMNS,
    columnsStorageKey: 'crownus.reports.productivity.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: [],
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['employee', 'employees'],
    footnote:
      'Counts up to yesterday: the daily figures are written overnight. Active % is active ÷ (active + idle) over the whole range; activity score and data coverage are averaged over days with data. A dash means no monitoring data.',
  },
  {
    id: 'attendance-alerts',
    label: 'Attendance alerts',
    description:
      'Every attendance alert raised (late, absent, missing clock-out and more), what the reviewer decided and any time off deducted.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
    columns: ATTENDANCE_ALERTS_COLUMNS,
    defaultColumns: DEFAULT_ATTENDANCE_ALERTS_COLUMNS,
    columnsStorageKey: 'crownus.reports.attendanceAlerts.columns',
    searchPlaceholder: 'Name, employee no. or issue',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: ATTENDANCE_ALERTS_STATES,
    statusHeading: 'State',
    defaultStatuses: ['open'],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['alert', 'alerts'],
    footnote:
      'Rows follow the work date. Times are in the company\'s timezone. Time off deducted counts charged and pending deductions; refunded ones are listed but not counted. "With a deduction" keeps only alerts that take time off.',
  },
  {
    id: 'milestone-progress',
    label: 'Milestone progress',
    description:
      'Each milestone of your projects in the date range: tasks done, overdue tasks, days left, hours logged and whether it finished on time.',
    permissions: [],
    modules: ['work_management'],
    columns: MILESTONE_PROGRESS_COLUMNS,
    defaultColumns: DEFAULT_MILESTONE_PROGRESS_COLUMNS,
    columnsStorageKey: 'crownus.reports.milestoneProgress.columns',
    searchPlaceholder: 'Project or milestone',
    departmentFilter: false,
    projectFilter: true,
    leaveTypeFilter: false,
    statusOptions: MILESTONE_PROGRESS_STATUSES,
    defaultStatuses: ['active'],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['milestone', 'milestones'],
    footnote:
      "Lists the milestones of the projects you are a member of whose dates overlap the range. Drafts have no dates yet, so they show whatever the range. Today is the company's. Hours logged are all clocked time on the milestone's tasks, by anyone.",
  },
  {
    id: 'meeting-attendance',
    label: 'Meeting attendance',
    description:
      'Who joined each meeting, for how long, and who was late or left early, from Teams and Zoom attendance.',
    permissions: [],
    modules: ['work_management'],
    columns: MEETING_ATTENDANCE_COLUMNS,
    defaultColumns: DEFAULT_MEETING_ATTENDANCE_COLUMNS,
    columnsStorageKey: 'crownus.reports.meetingAttendance.columns',
    searchPlaceholder: 'Name, employee no., meeting or organizer',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: MEETING_ATTENDANCE_OUTCOMES,
    statusHeading: 'Outcome',
    defaultStatuses: ['joined', 'no_join_recorded'],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['row', 'rows'],
    footnote:
      'Lists you and the people below you in your reporting line, for meetings that have ended. Times are in the company\'s timezone. Private meetings show only on your own rows. "Late or left early" means more than 10 minutes. Not tracked means the meeting has no Teams or Zoom link; Unknown means attendance has not synced yet.',
  },
  {
    id: 'attendance-corrections',
    label: 'Attendance corrections',
    description:
      'Every request to fix a clock-in, clock-out, break or day: what it was, what was asked and approved, and by whom.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
    columns: ATTENDANCE_CORRECTIONS_COLUMNS,
    defaultColumns: DEFAULT_ATTENDANCE_CORRECTIONS_COLUMNS,
    columnsStorageKey: 'crownus.reports.attendanceCorrections.columns',
    searchPlaceholder: 'Name, employee no. or reason',
    projectFilter: false,
    leaveTypeFilter: false,
    statusOptions: ATTENDANCE_CORRECTIONS_STATUSES,
    statusHeading: 'Status',
    defaultStatuses: ['pending', 'approved'],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['correction', 'corrections'],
    footnote:
      'Rows follow the work date. Times are in the company\'s timezone. Paid time change is worked time after an approved correction minus before it. "Asked by someone else" keeps only requests a manager or HR made for the person.',
  },
  {
    id: 'timesheet',
    label: 'Timesheet',
    description: 'Hours clocked on tasks, per employee, day and task.',
    permissions: ['attendance:read'],
    modules: ['time_attendance', 'work_management'],
    columns: TIMESHEET_COLUMNS,
    defaultColumns: DEFAULT_TIMESHEET_COLUMNS,
    columnsStorageKey: 'crownus.reports.timesheet.columns',
    searchPlaceholder: 'Name, employee no., project or task',
    projectFilter: true,
    leaveTypeFilter: false,
    statusOptions: [],
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['entry', 'entries'],
    footnote:
      "Days follow each person's own timezone. A session past midnight is split across both days; a session still running counts up to now.",
  },
  {
    id: 'task-delivery',
    label: 'Task delivery',
    description:
      'Tasks each person completed in the date range, on time or late, with what is open and overdue now.',
    permissions: ['attendance:read'],
    modules: ['time_attendance', 'work_management'],
    columns: TASK_DELIVERY_COLUMNS,
    defaultColumns: DEFAULT_TASK_DELIVERY_COLUMNS,
    columnsStorageKey: 'crownus.reports.taskDelivery.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: true,
    leaveTypeFilter: false,
    statusOptions: TASK_DELIVERY_SHOW,
    statusHeading: 'Show only',
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['employee', 'employees'],
    footnote:
      "On time means finished on or before the due date, in the person's own day; tasks with no due date are not in on time %. Open and overdue are as of now, whatever the range. A task counts for whoever it is assigned to now; meetings and onboarding checklist items are left out.",
  },
  {
    id: 'project-hours',
    label: 'Project hours',
    description:
      'Each task your people worked on in the date range: estimate, hours logged and how much of the estimate is used.',
    permissions: ['attendance:read'],
    modules: ['time_attendance', 'work_management'],
    columns: PROJECT_HOURS_COLUMNS,
    defaultColumns: DEFAULT_PROJECT_HOURS_COLUMNS,
    columnsStorageKey: 'crownus.reports.projectHours.columns',
    searchPlaceholder: 'Project, task, task ID or assignee',
    projectFilter: true,
    leaveTypeFilter: false,
    statusOptions: PROJECT_HOURS_BUDGETS,
    statusHeading: 'Budget',
    defaultStatuses: [],
    daysOffFilter: false,
    yearFilter: false,
    negativeFilter: false,
    rowNoun: ['task', 'tasks'],
    footnote:
      "A task is listed when someone you can see clocked time on it in the range. Logged in range is their time on it, in each person's own days; total logged is everyone's time on the task ever, and is what the estimate is compared with. A session still running counts up to now.",
  },
];

/** The longest range the server accepts, in days (inclusive). */
export const REPORT_MAX_RANGE_DAYS = 92;

/** Rows the page shows for row-per-day and row-per-request reports; the download always has every row. */
export const REPORT_PREVIEW_LIMIT = 500;

export interface ReportFilters {
  from: string;
  to: string;
  departmentId: string | null;
  /** Timesheet only. */
  projectId: string | null;
  search: string;
  /** Leave taken only. */
  leaveTypeId: string | null;
  /** Reports with status chips: status keys to keep (none = all). */
  statuses: readonly string[];
  /** Daily register only: include weekends and holidays. */
  includeDaysOff: boolean;
  /** Year reports only (leave balance). */
  year: number;
  /** Leave balance only: keep only balances below zero. */
  negativeOnly: boolean;
}

export interface ReportOption {
  id: string;
  name: string;
}

/** Kept for the attendance summary response. */
export type ReportDepartment = ReportOption;

export interface AttendanceSummaryRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  position: string | null;
  workingDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  pendingDays: number;
  notRequiredDays?: number;
  attendanceRate: number | null;
}

export interface AttendanceSummaryTotals {
  employees: number;
  workingDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  attendanceRate: number | null;
}

export interface AttendanceSummaryReport {
  from: string;
  to: string;
  rows: readonly AttendanceSummaryRow[];
  departments: readonly ReportOption[];
  totals: AttendanceSummaryTotals;
  generatedAt: string;
}

export interface TimesheetRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  /** yyyy-MM-dd, the employee's own local day. */
  date: string;
  project: string | null;
  taskId: string | null;
  task: string;
  minutes: number;
  hours: number;
}

export interface TimesheetReport {
  from: string;
  to: string;
  /** Capped at the preview limit. */
  rows: readonly TimesheetRow[];
  /** Every row the filters match; the download has all of them. */
  totalRows: number;
  departments: readonly ReportOption[];
  projects: readonly ReportOption[];
  totals: { employees: number; tasks: number; minutes: number; hours: number };
  generatedAt: string;
}

export interface DailyRegisterRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  /** yyyy-MM-dd. */
  date: string;
  dayType: string;
  statusKey: string;
  status: string;
  /** "HH:mm" in the day's schedule timezone. */
  scheduledIn: string | null;
  scheduledOut: string | null;
  clockIn: string | null;
  clockOut: string | null;
  workedHours: number | null;
  breakMinutes: number | null;
  lateMinutes: number | null;
  leftEarlyMinutes: number | null;
  workMode: string | null;
  clockedInFrom: string | null;
}

export interface DailyRegisterReport {
  from: string;
  to: string;
  /** Capped at the preview limit. */
  rows: readonly DailyRegisterRow[];
  /** Every row the filters match; the download has all of them. */
  totalRows: number;
  departments: readonly ReportOption[];
  totals: {
    employees: number;
    days: number;
    workedHours: number;
    lateMinutes: number;
    leftEarlyMinutes: number;
  };
  generatedAt: string;
}

export interface LeaveTakenRow {
  requestId: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  leaveType: string;
  paid: string;
  /** yyyy-MM-dd. */
  startDate: string;
  endDate: string;
  statusKey: string;
  status: string;
  days: number | null;
  paidHours: number;
  unpaidHours: number;
  daysInRange: number | null;
  paidHoursInRange: number | null;
  unpaidHoursInRange: number | null;
  reason: string | null;
  submittedOn: string;
  approvedBy: string | null;
  approvedOn: string | null;
  onBehalf: string;
  noticeMissed: string;
  overBalanceHours: number | null;
}

export interface LeaveTakenReport {
  from: string;
  to: string;
  /** Capped at the preview limit. */
  rows: readonly LeaveTakenRow[];
  /** Every row the filters match; the download has all of them. */
  totalRows: number;
  departments: readonly ReportOption[];
  leaveTypes: readonly ReportOption[];
  totals: {
    requests: number;
    employees: number;
    daysInRange: number;
    paidHoursInRange: number;
    unpaidHoursInRange: number;
  };
  generatedAt: string;
}

export interface ProductivityRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  daysWithData: number;
  workedHours: number | null;
  activeHours: number | null;
  idleHours: number | null;
  meetingHours: number | null;
  focusHours: number | null;
  workAppHours: number | null;
  personalAppHours: number | null;
  unknownAppHours: number | null;
  activePercent: number | null;
  activityScore: number | null;
  dataCoverage: number | null;
}

export interface ProductivityReport {
  from: string;
  to: string;
  /** The last day counted (yesterday at most); null when the range starts today or later. */
  countedTo: string | null;
  rows: readonly ProductivityRow[];
  departments: readonly ReportOption[];
  totals: {
    employees: number;
    daysWithData: number;
    workedHours: number;
    activeHours: number;
    idleHours: number;
    meetingHours: number;
    focusHours: number;
    workAppHours: number;
    personalAppHours: number;
    unknownAppHours: number;
    activePercent: number | null;
  };
  generatedAt: string;
}

export interface OvertimeRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  requiredHours: number;
  workedHours: number;
  overtimeHours: number;
  shortHours: number;
  netHours: number;
  overtimeDays: number;
  shortDays: number;
  daysOffWorkedHours: number;
  absentDays: number;
  leaveDays: number;
  missingClockOutDays: number;
}

export interface OvertimeReport {
  from: string;
  to: string;
  rows: readonly OvertimeRow[];
  departments: readonly ReportOption[];
  totals: {
    employees: number;
    requiredHours: number;
    workedHours: number;
    overtimeHours: number;
    shortHours: number;
    netHours: number;
    overtimeDays: number;
    shortDays: number;
    daysOffWorkedHours: number;
    absentDays: number;
    leaveDays: number;
    missingClockOutDays: number;
  };
  generatedAt: string;
}

export interface JoinersLeaversRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  position: string | null;
  employmentType: string | null;
  movementKey: string;
  movement: string;
  /** yyyy-MM-dd: hire date, or last working day for leavers. */
  date: string;
  status: string;
  reason: string | null;
  rehireEligible: string | null;
  tenureYears: number | null;
}

export interface JoinersLeaversReport {
  from: string;
  to: string;
  /** Whether people who left or are leaving are included (company-wide viewers and offboarders). */
  formerStaffIncluded: boolean;
  rows: readonly JoinersLeaversRow[];
  departments: readonly ReportOption[];
  totals: {
    rows: number;
    joined: number;
    left: number;
    leaving: number;
    netChange: number;
    startHeadcount: number | null;
    endHeadcount: number | null;
    turnoverPercent: number | null;
  };
  generatedAt: string;
}

export interface ChecklistProgressRow {
  id: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  position: string | null;
  checklistKey: string;
  checklist: string;
  /** yyyy-MM-dd: hire date, or the day offboarding started. */
  startDate: string;
  lastWorkingDay: string | null;
  tasks: number;
  done: number;
  skipped: number;
  open: number;
  overdue: number;
  percentComplete: number;
  nextTask: string | null;
  nextDueDate: string | null;
  stateKey: string;
  state: string;
}

export interface ChecklistProgressReport {
  /** yyyy-MM-dd (UTC), the day the report describes. */
  asOf: string;
  /** Whether offboarding checklists are included (company-wide viewers and offboarders). */
  offboardingIncluded: boolean;
  rows: readonly ChecklistProgressRow[];
  departments: readonly ReportOption[];
  totals: {
    rows: number;
    onboarding: number;
    offboarding: number;
    inProgress: number;
    finished: number;
    openTasks: number;
    overdueTasks: number;
  };
  generatedAt: string;
}

export interface MilestoneProgressRow {
  milestoneId: string;
  projectId: string;
  project: string;
  milestone: string;
  startDate: string | null;
  endDate: string | null;
  statusKey: string;
  status: string;
  tasksDone: number;
  tasksTotal: number;
  percentDone: number | null;
  overdueTasks: number;
  /** Active milestones with an end date only; negative once the end has passed. */
  daysLeft: number | null;
  runningLate: boolean;
  hoursLogged: number;
  finishedOn: string | null;
  /** "On time" or "Late" once finished. */
  delivery: string | null;
  goal: string | null;
  createdBy: string | null;
  tasksAddedAfterStart: number | null;
}

export interface MilestoneProgressReport {
  from: string;
  to: string;
  /** The legal entity's timezone "today" is taken in. */
  timezone: string;
  rows: readonly MilestoneProgressRow[];
  totalCount: number;
  projects: readonly ReportOption[];
  totals: {
    milestones: number;
    draft: number;
    active: number;
    complete: number;
    achieved: number;
    runningLate: number;
    tasksDone: number;
    tasksTotal: number;
    /** Null when the listed milestones have no tasks. */
    percentDone: number | null;
    hoursLogged: number;
  };
  generatedAt: string;
}

export interface LeaveApprovalsRow {
  requestId: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  leaveType: string;
  startDate: string;
  endDate: string;
  hours: number;
  /** Local "yyyy-MM-dd HH:mm" in the company's timezone. */
  submittedOn: string;
  statusKey: string;
  status: string;
  approvers: string | null;
  decidedBy: string | null;
  decidedOn: string | null;
  hoursToDecide: number | null;
  daysWaiting: number | null;
  approvalRule: string | null;
  delegates: string | null;
  onBehalf: string;
  submittedBy: string;
  noticeMissed: string;
  comment: string | null;
}

export interface LeaveApprovalsReport {
  from: string;
  to: string;
  /** The legal entity's timezone the times are shown in. */
  timezone: string;
  rows: readonly LeaveApprovalsRow[];
  totalCount: number;
  departments: readonly ReportOption[];
  leaveTypes: readonly ReportOption[];
  totals: {
    requests: number;
    employees: number;
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
    /** Over decided requests, auto-approved left out; null when none. */
    averageHoursToDecide: number | null;
    /** Null when nothing is pending. */
    oldestWaitingDays: number | null;
  };
  generatedAt: string;
}

export interface MeetingAttendanceRow {
  meetingId: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  date: string;
  /** Local "HH:mm–HH:mm" in the company's timezone, or "All day". */
  time: string;
  /** "Private meeting" on someone else's private meeting. */
  meeting: string;
  organizer: string | null;
  outcomeKey: string;
  outcome: string;
  minutesAttended: number | null;
  attendedPercent: number | null;
  lateMinutes: number | null;
  leftEarlyMinutes: number | null;
  firstJoined: string | null;
  lastLeft: string | null;
  scheduledMinutes: number;
  source: string;
}

export interface MeetingAttendanceReport {
  from: string;
  to: string;
  /** The legal entity's timezone the times are shown in. */
  timezone: string;
  rows: readonly MeetingAttendanceRow[];
  totalCount: number;
  departments: readonly ReportOption[];
  totals: {
    rows: number;
    employees: number;
    meetings: number;
    joined: number;
    noJoinRecorded: number;
    unknown: number;
    notTracked: number;
    /** Over rows whose attendance is known; null when there are none. */
    averageAttendedPercent: number | null;
  };
  generatedAt: string;
}

export interface AttendanceAlertsRow {
  id: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  workDate: string;
  issueKey: string;
  issue: string;
  detail: string | null;
  stateKey: string;
  state: string;
  resolvedBy: string | null;
  /** Local "yyyy-MM-dd HH:mm" in the company's timezone. */
  resolvedOn: string | null;
  note: string | null;
  deductedHours: number | null;
  deductionStatus: string | null;
  leaveType: string | null;
  detectedOn: string;
  daysOpen: number | null;
}

export interface AttendanceAlertsReport {
  from: string;
  to: string;
  /** The legal entity's timezone the times are shown in. */
  timezone: string;
  rows: readonly AttendanceAlertsRow[];
  totalCount: number;
  departments: readonly ReportOption[];
  totals: {
    alerts: number;
    employees: number;
    open: number;
    excused: number;
    confirmed: number;
    convertedToLeave: number;
    timeOffReturned?: number;
    timeOffKept?: number;
    deductedHours: number;
  };
  generatedAt: string;
}

export interface AttendanceCorrectionsRow {
  id: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  workDate: string;
  typeKey: string;
  type: string;
  originalIn: string | null;
  originalOut: string | null;
  originalBreakMinutes: number | null;
  requestedIn: string | null;
  requestedOut: string | null;
  requestedBreakMinutes: number | null;
  approvedIn: string | null;
  approvedOut: string | null;
  approvedBreakMinutes: number | null;
  paidMinutesChange: number | null;
  paidHoursChange: number | null;
  reason: string;
  statusKey: string;
  status: string;
  autoApproved: string;
  requestedBy: string;
  onBehalf: string;
  /** Local "yyyy-MM-dd HH:mm" in the company's timezone. */
  submittedOn: string;
  reviewedBy: string | null;
  reviewedOn: string | null;
  reviewComment: string | null;
  daysWaiting: number | null;
}

export interface AttendanceCorrectionsReport {
  from: string;
  to: string;
  /** The legal entity's timezone the times are shown in. */
  timezone: string;
  rows: readonly AttendanceCorrectionsRow[];
  totalCount: number;
  departments: readonly ReportOption[];
  totals: {
    requests: number;
    employees: number;
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
    paidMinutesChange: number;
    paidHoursChange: number;
  };
  generatedAt: string;
}

export interface EmployeeDirectoryRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  position: string | null;
  reportingManager: string | null;
  employmentType: string | null;
  legalEntity: string | null;
  workMode: string | null;
  email: string;
  status: string;
  /** yyyy-MM-dd. */
  hireDate: string | null;
  tenureYears: number | null;
}

export interface EmployeeDirectoryReport {
  /** yyyy-MM-dd, the day the report describes. */
  asOf: string;
  rows: readonly EmployeeDirectoryRow[];
  departments: readonly ReportOption[];
  totals: { employees: number; departments: number; recentJoiners: number };
  generatedAt: string;
}

export interface ProjectHoursRow {
  id: string;
  project: string;
  taskId: string;
  task: string;
  sprint: string | null;
  /** The assignee's name, "Not in your view", or null when unassigned. */
  assignee: string | null;
  status: string | null;
  /** yyyy-MM-dd. */
  dueDate: string | null;
  /** yyyy-MM-dd (UTC). */
  completedOn: string | null;
  estimatedHours: number | null;
  loggedHours: number;
  totalLoggedHours: number;
  remainingHours: number | null;
  usedPercent: number | null;
  budgetKey: string;
  budget: string;
}

export interface ProjectHoursReport {
  from: string;
  to: string;
  rows: readonly ProjectHoursRow[];
  departments: readonly ReportOption[];
  projects: readonly ReportOption[];
  totals: {
    tasks: number;
    estimatedHours: number;
    loggedHours: number;
    totalLoggedHours: number;
    overEstimate: number;
    withinEstimate: number;
    noEstimate: number;
  };
  generatedAt: string;
}

export interface TaskDeliveryRow {
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  completed: number;
  onTime: number;
  late: number;
  noDueDate: number;
  onTimePercent: number | null;
  averageDaysLate: number | null;
  openTasks: number;
  overdueNow: number;
  storyPoints: number;
}

export interface TaskDeliveryReport {
  from: string;
  to: string;
  rows: readonly TaskDeliveryRow[];
  departments: readonly ReportOption[];
  projects: readonly ReportOption[];
  totals: {
    employees: number;
    completed: number;
    onTime: number;
    late: number;
    noDueDate: number;
    onTimePercent: number | null;
    averageDaysLate: number | null;
    openTasks: number;
    overdueNow: number;
    storyPoints: number;
  };
  generatedAt: string;
}

export interface LeaveBalanceRow {
  entitlementId: string;
  employeeId: string;
  employeeNumber: string;
  name: string;
  department: string | null;
  legalEntity: string | null;
  leaveType: string;
  entitledHours: number;
  carriedForwardHours: number;
  usedHours: number;
  pendingHours: number;
  remainingHours: number;
  source: string;
}

export interface LeaveBalanceReport {
  year: number;
  /** Capped at the preview limit. */
  rows: readonly LeaveBalanceRow[];
  /** Every row the filters match; the download has all of them. */
  totalRows: number;
  departments: readonly ReportOption[];
  leaveTypes: readonly ReportOption[];
  totals: {
    rows: number;
    employees: number;
    entitledHours: number;
    carriedForwardHours: number;
    usedHours: number;
    pendingHours: number;
    remainingHours: number;
    negativeRows: number;
  };
  generatedAt: string;
}

/** Any report, ready for the table: cells by column key, totals by column key. */
export interface ReportView {
  from: string;
  to: string;
  rows: readonly Readonly<Record<string, string | number | null>>[];
  /** Every matching row, including ones the preview leaves out. */
  totalRows: number;
  /** The count the totals row starts with (employees, entries). */
  totalCount: number;
  totals: Readonly<Record<string, string | number | null>>;
  departments: readonly ReportOption[];
  projects: readonly ReportOption[];
  leaveTypes: readonly ReportOption[];
  /** A one-line summary under the table, for reports whose totals are not per column. */
  summary?: string;
}

export interface ReportFile {
  blob: Blob;
  fileName: string;
}
