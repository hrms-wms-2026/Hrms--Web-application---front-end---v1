/** Settings → Reports. One entry per report the page can run; new reports are added here. */
export type ReportId = 'attendance-summary' | 'daily-register' | 'timesheet';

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
  /** Shows the Project filter. */
  projectFilter: boolean;
  /** Shows the Status chips and the "Show days off" box. */
  statusFilter: boolean;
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
  { key: 'leaveDays', label: 'Leave', format: 'number' },
  { key: 'pendingDays', label: 'Not yet recorded', format: 'number' },
  { key: 'attendanceRate', label: 'Attendance %', format: 'percent' },
];

/** Position and "not yet recorded" are opt-in. */
export const DEFAULT_ATTENDANCE_SUMMARY_COLUMNS: readonly string[] =
  ATTENDANCE_SUMMARY_COLUMNS.filter((c) => c.key !== 'position' && c.key !== 'pendingDays').map(
    (c) => c.key,
  );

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
export const DAILY_REGISTER_STATUSES: readonly { value: string; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
  { value: 'leave', label: 'Leave' },
  { value: 'pending', label: 'Not yet recorded' },
];

export const REPORTS: readonly ReportDefinition[] = [
  {
    id: 'attendance-summary',
    label: 'Attendance summary',
    description: 'Working, present, late, absent and leave days per employee for a date range.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
    columns: ATTENDANCE_SUMMARY_COLUMNS,
    defaultColumns: DEFAULT_ATTENDANCE_SUMMARY_COLUMNS,
    columnsStorageKey: 'crownus.reports.attendanceSummary.columns',
    searchPlaceholder: 'Name or employee no.',
    projectFilter: false,
    statusFilter: false,
    rowNoun: ['employee', 'employees'],
    footnote:
      'Present includes late days. Attendance is present ÷ (present + absent); leave is not counted against it.',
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
    statusFilter: true,
    rowNoun: ['day', 'days'],
    footnote:
      "Statuses match the attendance summary. Times are in each day's schedule timezone; left early is scheduled end minus clock out.",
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
    statusFilter: false,
    rowNoun: ['entry', 'entries'],
    footnote:
      "Days follow each person's own timezone. A session past midnight is split across both days; a session still running counts up to now.",
  },
];

/** The longest range the server accepts, in days (inclusive). */
export const REPORT_MAX_RANGE_DAYS = 92;

/** Rows the page shows for row-per-day reports; the download always has every row. */
export const REPORT_PREVIEW_LIMIT = 500;

export interface ReportFilters {
  from: string;
  to: string;
  departmentId: string | null;
  /** Timesheet only. */
  projectId: string | null;
  search: string;
  /** Daily register only: status keys to keep (none = all). */
  statuses: readonly string[];
  /** Daily register only: include weekends and holidays. */
  includeDaysOff: boolean;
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
}

export interface ReportFile {
  blob: Blob;
  fileName: string;
}
