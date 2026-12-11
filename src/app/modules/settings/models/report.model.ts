/** Settings → Reports. One entry per report the page can run; new reports are added here. */
export type ReportId = 'attendance-summary';

export type ReportExportFormat = 'xlsx' | 'csv';

export interface ReportDefinition {
  id: ReportId;
  label: string;
  description: string;
  /** Every permission listed is required to run the report. */
  permissions: readonly string[];
  /** Module keys; the report shows only when the tenant has all of them. */
  modules: readonly string[];
}

export const REPORTS: readonly ReportDefinition[] = [
  {
    id: 'attendance-summary',
    label: 'Attendance summary',
    description: 'Working, present, late, absent and leave days per employee for a date range.',
    permissions: ['attendance:read'],
    modules: ['time_attendance'],
  },
];

/** A column key is the row property it shows; the server takes the same keys as `columns=`. */
export type AttendanceSummaryColumnKey = Exclude<keyof AttendanceSummaryRow, 'employeeId'>;

export interface ReportColumn {
  key: AttendanceSummaryColumnKey;
  label: string;
  /** Always shown and exported, so every row says who it is. */
  locked?: boolean;
  /** Right-aligned number column. */
  numeric?: boolean;
}

/** Every attendance summary column, in table and file order. Matches AttendanceSummaryReportFileBuilder.Columns. */
export const ATTENDANCE_SUMMARY_COLUMNS: readonly ReportColumn[] = [
  { key: 'employeeNumber', label: 'Employee no', locked: true },
  { key: 'name', label: 'Name', locked: true },
  { key: 'department', label: 'Department' },
  { key: 'position', label: 'Position' },
  { key: 'workingDays', label: 'Working days', numeric: true },
  { key: 'presentDays', label: 'Present', numeric: true },
  { key: 'lateDays', label: 'Late', numeric: true },
  { key: 'absentDays', label: 'Absent', numeric: true },
  { key: 'leaveDays', label: 'Leave', numeric: true },
  { key: 'pendingDays', label: 'Not yet recorded', numeric: true },
  { key: 'attendanceRate', label: 'Attendance %', numeric: true },
];

/** Shown until the user picks their own: position and "not yet recorded" are opt-in. */
export const DEFAULT_ATTENDANCE_SUMMARY_COLUMNS: readonly AttendanceSummaryColumnKey[] =
  ATTENDANCE_SUMMARY_COLUMNS.filter((c) => c.key !== 'position' && c.key !== 'pendingDays').map(
    (c) => c.key,
  );

/** The longest range the server accepts, in days (inclusive). */
export const REPORT_MAX_RANGE_DAYS = 92;

export interface ReportFilters {
  from: string;
  to: string;
  departmentId: string | null;
  search: string;
}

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

export interface ReportDepartment {
  id: string;
  name: string;
}

export interface AttendanceSummaryReport {
  from: string;
  to: string;
  rows: readonly AttendanceSummaryRow[];
  departments: readonly ReportDepartment[];
  totals: AttendanceSummaryTotals;
  generatedAt: string;
}

export interface ReportFile {
  blob: Blob;
  fileName: string;
}
