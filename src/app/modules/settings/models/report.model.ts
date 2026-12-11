/** Settings → Reports. One entry per report the page can run; new reports are added here. */
export type ReportId = 'attendance-summary' | 'timesheet';

export type ReportExportFormat = 'xlsx' | 'csv';

/** How a preview cell is written. The file gets the raw value. */
export type ReportColumnFormat = 'text' | 'code' | 'number' | 'percent' | 'hours' | 'date';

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
    rowNoun: ['employee', 'employees'],
    footnote:
      'Present includes late days. Attendance is present ÷ (present + absent); leave is not counted against it.',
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
    rowNoun: ['entry', 'entries'],
    footnote:
      "Days follow each person's own timezone. A session past midnight is split across both days; a session still running counts up to now.",
  },
];

/** The longest range the server accepts, in days (inclusive). */
export const REPORT_MAX_RANGE_DAYS = 92;

/** Rows the page shows for the timesheet; the download always has every row. */
export const TIMESHEET_PREVIEW_LIMIT = 500;

export interface ReportFilters {
  from: string;
  to: string;
  departmentId: string | null;
  /** Timesheet only. */
  projectId: string | null;
  search: string;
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
