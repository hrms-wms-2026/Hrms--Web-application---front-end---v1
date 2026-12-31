import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toHttpParams } from '../../../shared/data-access/api-params';
import {
  AttendanceAlertsReport,
  AttendanceCorrectionsReport,
  AttendanceSummaryReport,
  ChecklistProgressReport,
  DailyRegisterReport,
  EmployeeDirectoryReport,
  JoinersLeaversReport,
  LeaveApprovalsReport,
  MilestoneProgressReport,
  LeaveBalanceReport,
  LeaveTakenReport,
  MeetingAttendanceReport,
  OvertimeReport,
  ProductivityReport,
  ProjectHoursReport,
  ReportExportFormat,
  ReportFile,
  ReportFilters,
  ReportId,
  ReportView,
  REPORT_PREVIEW_LIMIT,
  TaskDeliveryReport,
  TimesheetReport,
} from '../models/report.model';

/**
 * Backend: ReportsController - api/v1/reports. Each report has a JSON preview and an `/export` download that take
 * the same filters, so the file always matches what the page shows.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/reports`;

  /** Any report as table rows. */
  run(reportId: ReportId, filters: ReportFilters): Observable<ReportView> {
    switch (reportId) {
      case 'attendance-alerts':
        return this.attendanceAlerts(filters).pipe(map(attendanceAlertsView));
      case 'attendance-corrections':
        return this.attendanceCorrections(filters).pipe(map(attendanceCorrectionsView));
      case 'meeting-attendance':
        return this.meetingAttendance(filters).pipe(map(meetingAttendanceView));
      case 'timesheet':
        return this.timesheet(filters).pipe(map(timesheetView));
      case 'daily-register':
        return this.dailyRegister(filters).pipe(map(dailyRegisterView));
      case 'leave-taken':
        return this.leaveTaken(filters).pipe(map(leaveTakenView));
      case 'leave-approvals':
        return this.leaveApprovals(filters).pipe(map(leaveApprovalsView));
      case 'milestone-progress':
        return this.milestoneProgress(filters).pipe(map(milestoneProgressView));
      case 'leave-balance':
        return this.leaveBalance(filters).pipe(map(leaveBalanceView));
      case 'productivity':
        return this.productivity(filters).pipe(map(productivityView));
      case 'overtime':
        return this.overtime(filters).pipe(map(overtimeView));
      case 'joiners-leavers':
        return this.joinersLeavers(filters).pipe(map(joinersLeaversView));
      case 'checklist-progress':
        return this.checklistProgress(filters).pipe(map(checklistProgressView));
      case 'employee-directory':
        return this.employeeDirectory(filters).pipe(map(employeeDirectoryView));
      case 'project-hours':
        return this.projectHours(filters).pipe(map(projectHoursView));
      case 'task-delivery':
        return this.taskDelivery(filters).pipe(map(taskDeliveryView));
      default:
        return this.attendanceSummary(filters).pipe(map(attendanceSummaryView));
    }
  }

  attendanceSummary(filters: ReportFilters): Observable<AttendanceSummaryReport> {
    return this.http.get<AttendanceSummaryReport>(`${this.baseUrl}/attendance-summary`, {
      params: toHttpParams(paramValues(filters)),
    });
  }

  /** The first REPORT_PREVIEW_LIMIT rows; totals cover every row. */
  /** Attendance alerts by work date; chip keys repeat as `states=`. */
  attendanceAlerts(filters: ReportFilters): Observable<AttendanceAlertsReport> {
    return this.http.get<AttendanceAlertsReport>(`${this.baseUrl}/attendance-alerts`, {
      params: toHttpParams({
        ...paramValues(filters),
        states: [...filters.statuses],
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  /** Meeting rows for the caller's reporting line by local start date; chip keys repeat as `outcomes=`. */
  meetingAttendance(filters: ReportFilters): Observable<MeetingAttendanceReport> {
    return this.http.get<MeetingAttendanceReport>(`${this.baseUrl}/meeting-attendance`, {
      params: toHttpParams({
        ...paramValues(filters),
        outcomes: [...filters.statuses],
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  /** Correction requests by work date; chip keys repeat as `statuses=`. */
  attendanceCorrections(filters: ReportFilters): Observable<AttendanceCorrectionsReport> {
    return this.http.get<AttendanceCorrectionsReport>(`${this.baseUrl}/attendance-corrections`, {
      params: toHttpParams({
        ...paramValues(filters),
        statuses: [...filters.statuses],
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  timesheet(filters: ReportFilters): Observable<TimesheetReport> {
    return this.http.get<TimesheetReport>(`${this.baseUrl}/timesheet`, {
      params: toHttpParams({
        ...paramValues(filters),
        projectId: filters.projectId ?? '',
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  /** The first REPORT_PREVIEW_LIMIT days; totals cover every row. */
  dailyRegister(filters: ReportFilters): Observable<DailyRegisterReport> {
    return this.http.get<DailyRegisterReport>(`${this.baseUrl}/daily-register`, {
      params: toHttpParams({
        ...paramValues(filters),
        ...registerParams(filters),
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  /** The first REPORT_PREVIEW_LIMIT requests; totals cover every row. */
  /** Milestones of the caller's projects; project filter and chips (`statuses=`), no department. */
  milestoneProgress(filters: ReportFilters): Observable<MilestoneProgressReport> {
    return this.http.get<MilestoneProgressReport>(`${this.baseUrl}/milestone-progress`, {
      params: toHttpParams({
        ...milestoneProgressParams(filters),
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  /** Requests by submitted day; leave type filter and chips (`statuses=`) as in Leave taken. */
  leaveApprovals(filters: ReportFilters): Observable<LeaveApprovalsReport> {
    return this.http.get<LeaveApprovalsReport>(`${this.baseUrl}/leave-approvals`, {
      params: toHttpParams({
        ...paramValues(filters),
        ...leaveTakenParams(filters),
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  leaveTaken(filters: ReportFilters): Observable<LeaveTakenReport> {
    return this.http.get<LeaveTakenReport>(`${this.baseUrl}/leave-taken`, {
      params: toHttpParams({
        ...paramValues(filters),
        ...leaveTakenParams(filters),
        previewLimit: REPORT_PREVIEW_LIMIT,
      }),
    });
  }

  /** The first REPORT_PREVIEW_LIMIT balances of the year; totals cover every row. */
  leaveBalance(filters: ReportFilters): Observable<LeaveBalanceReport> {
    return this.http.get<LeaveBalanceReport>(`${this.baseUrl}/leave-balance`, {
      params: toHttpParams({ ...leaveBalanceParams(filters), previewLimit: REPORT_PREVIEW_LIMIT }),
    });
  }

  productivity(filters: ReportFilters): Observable<ProductivityReport> {
    return this.http.get<ProductivityReport>(`${this.baseUrl}/productivity`, {
      params: toHttpParams(paramValues(filters)),
    });
  }

  /** One row per employee, so no preview cap. */
  overtime(filters: ReportFilters): Observable<OvertimeReport> {
    return this.http.get<OvertimeReport>(`${this.baseUrl}/overtime`, {
      params: toHttpParams({ ...paramValues(filters), ...overtimeParams(filters) }),
    });
  }

  /** One row per movement; a range holds few enough to need no preview cap. */
  projectHours(filters: ReportFilters): Observable<ProjectHoursReport> {
    return this.http.get<ProjectHoursReport>(`${this.baseUrl}/project-hours`, {
      params: toHttpParams({ ...paramValues(filters), ...projectHoursParams(filters) }),
    });
  }

  /** One row per employee, so no preview cap. */
  taskDelivery(filters: ReportFilters): Observable<TaskDeliveryReport> {
    return this.http.get<TaskDeliveryReport>(`${this.baseUrl}/task-delivery`, {
      params: toHttpParams({ ...paramValues(filters), ...taskDeliveryParams(filters) }),
    });
  }

  joinersLeavers(filters: ReportFilters): Observable<JoinersLeaversReport> {
    return this.http.get<JoinersLeaversReport>(`${this.baseUrl}/joiners-leavers`, {
      params: toHttpParams({ ...paramValues(filters), ...joinersLeaversParams(filters) }),
    });
  }

  /** Onboarding and offboarding checklists as of today; no date range. */
  checklistProgress(filters: ReportFilters): Observable<ChecklistProgressReport> {
    return this.http.get<ChecklistProgressReport>(`${this.baseUrl}/checklist-progress`, {
      params: toHttpParams(checklistProgressParams(filters)),
    });
  }

  /** Everyone in the caller's Employees list scope as of today; no date range. */
  employeeDirectory(filters: ReportFilters): Observable<EmployeeDirectoryReport> {
    return this.http.get<EmployeeDirectoryReport>(`${this.baseUrl}/employee-directory`, {
      params: toHttpParams(employeeDirectoryParams(filters)),
    });
  }

  /** `columns` are the column keys to write (repeated `columns=` params); the server always adds no + name. */
  exportReport(
    reportId: ReportId,
    filters: ReportFilters,
    format: ReportExportFormat,
    columns: readonly string[],
  ): Observable<ReportFile> {
    const projectId =
      reportId === 'timesheet' || reportId === 'project-hours' || reportId === 'task-delivery'
        ? (filters.projectId ?? '')
        : '';
    const extra =
      reportId === 'daily-register'
        ? registerParams(filters)
        : reportId === 'leave-taken' || reportId === 'leave-approvals'
          ? leaveTakenParams(filters)
          : reportId === 'attendance-corrections'
            ? { statuses: [...filters.statuses] }
            : reportId === 'attendance-alerts'
              ? { states: [...filters.statuses] }
              : reportId === 'meeting-attendance'
                ? { outcomes: [...filters.statuses] }
                : reportId === 'overtime'
                  ? overtimeParams(filters)
                  : reportId === 'joiners-leavers'
                    ? joinersLeaversParams(filters)
                    : reportId === 'project-hours'
                      ? { budget: [...filters.statuses] }
                      : reportId === 'task-delivery'
                        ? { show: [...filters.statuses] }
                        : {};
    const params =
      reportId === 'leave-balance'
        ? { ...leaveBalanceParams(filters), format, columns }
        : reportId === 'employee-directory'
          ? { ...employeeDirectoryParams(filters), format, columns }
          : reportId === 'checklist-progress'
            ? { ...checklistProgressParams(filters), format, columns }
            : reportId === 'milestone-progress'
              ? { ...milestoneProgressParams(filters), format, columns }
              : { ...paramValues(filters), ...extra, projectId, format, columns };
    return this.http
      .get(`${this.baseUrl}/${reportId}/export`, {
        params: toHttpParams(params),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response: HttpResponse<Blob>) => ({
          blob: response.body ?? new Blob(),
          fileName:
            fileNameFrom(response.headers.get('Content-Disposition')) ??
            (reportId === 'leave-balance'
              ? `time-off-balance-${filters.year}.${format}`
              : reportId === 'employee-directory' || reportId === 'checklist-progress'
                ? `${reportId}.${format}`
                : `${reportId.replace(/^leave-/, 'time-off-')}-${filters.from}-to-${filters.to}.${format}`),
        })),
      );
  }
}

function paramValues(filters: ReportFilters) {
  return {
    from: filters.from,
    to: filters.to,
    departmentId: filters.departmentId ?? '',
    search: filters.search.trim(),
  };
}

/** No department (rows are milestones, not people); chips repeat as `statuses=`. */
function milestoneProgressParams(filters: ReportFilters) {
  return {
    from: filters.from,
    to: filters.to,
    projectId: filters.projectId ?? '',
    search: filters.search.trim(),
    statuses: [...filters.statuses],
  };
}

/** Status keys repeat as `statuses=`; `includeDaysOff` is only sent when on. */
function registerParams(filters: ReportFilters) {
  return {
    statuses: [...filters.statuses],
    includeDaysOff: filters.includeDaysOff ? 'true' : '',
  };
}

/** Status keys repeat as `statuses=`. */
function leaveTakenParams(filters: ReportFilters) {
  return {
    leaveTypeId: filters.leaveTypeId ?? '',
    statuses: [...filters.statuses],
  };
}

/** The chip keys (overtime, short) repeat as `hours=`. */
function overtimeParams(filters: ReportFilters) {
  return { hours: [...filters.statuses] };
}

/** The chip keys (joined, left, leaving) repeat as `movements=`. */
function joinersLeaversParams(filters: ReportFilters) {
  return { movements: [...filters.statuses] };
}

/** The project filter, and the chip keys (over, within, none) repeated as `budget=`. */
function projectHoursParams(filters: ReportFilters) {
  return { projectId: filters.projectId ?? '', budget: [...filters.statuses] };
}

/** No date range; the chip keys (full_time, part_time, contract, intern) repeat as `employmentTypes=`. */
function employeeDirectoryParams(filters: ReportFilters) {
  return {
    departmentId: filters.departmentId ?? '',
    search: filters.search.trim(),
    employmentTypes: [...filters.statuses],
  };
}

/** The project filter, and the chip keys (overdue, late) repeated as `show=`. */
function taskDeliveryParams(filters: ReportFilters) {
  return { projectId: filters.projectId ?? '', show: [...filters.statuses] };
}

/** No date range; the chip keys (in_progress, overdue, finished) repeat as `states=`. */
function checklistProgressParams(filters: ReportFilters) {
  return {
    departmentId: filters.departmentId ?? '',
    search: filters.search.trim(),
    states: [...filters.statuses],
  };
}

/** The year replaces the date range; `negativeOnly` is only sent when on. */
function leaveBalanceParams(filters: ReportFilters) {
  return {
    year: filters.year,
    departmentId: filters.departmentId ?? '',
    leaveTypeId: filters.leaveTypeId ?? '',
    search: filters.search.trim(),
    negativeOnly: filters.negativeOnly ? 'true' : '',
  };
}

export function leaveBalanceView(report: LeaveBalanceReport): ReportView {
  const t = report.totals;
  return {
    from: `${report.year}-01-01`,
    to: `${report.year}-12-31`,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.totalRows,
    totalCount: report.totalRows,
    totals: {
      entitledHours: t.entitledHours,
      carriedForwardHours: t.carriedForwardHours,
      usedHours: t.usedHours,
      pendingHours: t.pendingHours,
      remainingHours: t.remainingHours,
    },
    departments: report.departments,
    projects: [],
    leaveTypes: report.leaveTypes,
  };
}

export function projectHoursView(report: ProjectHoursReport): ReportView {
  const t = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: t.tasks,
    totals: {
      estimatedHours: t.estimatedHours,
      loggedHours: t.loggedHours,
      totalLoggedHours: t.totalLoggedHours,
    },
    departments: report.departments,
    projects: report.projects,
    leaveTypes: [],
    summary: `${t.overEstimate} over estimate · ${t.withinEstimate} within estimate · ${t.noEstimate} with no estimate`,
  };
}

export function checklistProgressView(report: ChecklistProgressReport): ReportView {
  const t = report.totals;
  const checklists = report.offboardingIncluded
    ? `${t.onboarding} onboarding · ${t.offboarding} offboarding`
    : `${t.onboarding} onboarding`;
  return {
    from: report.asOf,
    to: report.asOf,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: t.rows,
    totals: {},
    departments: report.departments,
    projects: [],
    leaveTypes: [],
    summary: `${checklists} · ${t.overdueTasks} overdue ${t.overdueTasks === 1 ? 'task' : 'tasks'}`,
  };
}

export function employeeDirectoryView(report: EmployeeDirectoryReport): ReportView {
  const t = report.totals;
  const departments = t.departments === 1 ? '1 department' : `${t.departments} departments`;
  return {
    from: report.asOf,
    to: report.asOf,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: t.employees,
    totals: {},
    departments: report.departments,
    projects: [],
    leaveTypes: [],
    summary: `${departments} · ${t.recentJoiners} joined in the last 90 days`,
  };
}

export function taskDeliveryView(report: TaskDeliveryReport): ReportView {
  const { employees, ...totals } = report.totals;
  const onTime = totals.onTimePercent === null ? '' : ` · ${totals.onTimePercent}% on time`;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: employees,
    totals,
    departments: report.departments,
    projects: report.projects,
    leaveTypes: [],
    summary: `${totals.completed} completed${onTime} · ${totals.overdueNow} overdue now`,
  };
}

export function joinersLeaversView(report: JoinersLeaversReport): ReportView {
  const t = report.totals;
  const net = t.netChange > 0 ? `+${t.netChange}` : `${t.netChange}`;
  const summary = report.formerStaffIncluded
    ? `${t.joined} joined · ${t.left} left · ${t.leaving} leaving · net ${net}` +
      (t.startHeadcount !== null && t.endHeadcount !== null
        ? ` · headcount ${t.startHeadcount} → ${t.endHeadcount}`
        : '') +
      (t.turnoverPercent !== null ? ` · turnover ${t.turnoverPercent}%` : '')
    : `${t.joined} joined. People who left or are leaving are shown only to those who see the whole company or can offboard employees.`;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: t.rows,
    totals: {},
    departments: report.departments,
    projects: [],
    leaveTypes: [],
    summary,
  };
}

export function overtimeView(report: OvertimeReport): ReportView {
  const { employees, ...totals } = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: employees,
    totals,
    departments: report.departments,
    projects: [],
    leaveTypes: [],
  };
}

export function productivityView(report: ProductivityReport): ReportView {
  const { employees, ...totals } = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: employees,
    totals,
    departments: report.departments,
    projects: [],
    leaveTypes: [],
  };
}

export function leaveTakenView(report: LeaveTakenReport): ReportView {
  const t = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.totalRows,
    totalCount: report.totalRows,
    totals: {
      daysInRange: t.daysInRange,
      paidHoursInRange: t.paidHoursInRange,
      unpaidHoursInRange: t.unpaidHoursInRange,
    },
    departments: report.departments,
    projects: [],
    leaveTypes: report.leaveTypes,
  };
}

export function milestoneProgressView(report: MilestoneProgressReport): ReportView {
  const t = report.totals;
  const parts = [
    `${t.milestones} ${t.milestones === 1 ? 'milestone' : 'milestones'}`,
    `${t.active} active`,
    `${t.runningLate} running late`,
  ];
  if (t.percentDone !== null) parts.push(`${Math.round(t.percentDone)}% of tasks done`);
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row, runningLate: row.runningLate ? 'yes' : 'no' })),
    totalRows: report.rows.length,
    totalCount: report.totalCount,
    totals: {},
    departments: [],
    projects: report.projects,
    leaveTypes: [],
    summary: parts.join(' · '),
  };
}

export function leaveApprovalsView(report: LeaveApprovalsReport): ReportView {
  const t = report.totals;
  const parts = [
    `${t.requests} ${t.requests === 1 ? 'request' : 'requests'}`,
    `${t.pending} pending`,
  ];
  if (t.averageHoursToDecide !== null)
    parts.push(`${t.averageHoursToDecide.toFixed(1)} h average to decide`);
  if (t.oldestWaitingDays !== null)
    parts.push(
      `oldest waiting ${t.oldestWaitingDays} ${t.oldestWaitingDays === 1 ? 'day' : 'days'}`,
    );
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: report.totalCount,
    totals: {},
    departments: report.departments,
    projects: [],
    leaveTypes: report.leaveTypes,
    summary: parts.join(' · '),
  };
}

export function dailyRegisterView(report: DailyRegisterReport): ReportView {
  const t = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.totalRows,
    totalCount: report.totalRows,
    totals: {
      workedHours: t.workedHours,
      lateMinutes: t.lateMinutes,
      leftEarlyMinutes: t.leftEarlyMinutes,
    },
    departments: report.departments,
    projects: [],
    leaveTypes: [],
  };
}

export function attendanceSummaryView(report: AttendanceSummaryReport): ReportView {
  const t = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: t.employees,
    totals: {
      workingDays: t.workingDays,
      presentDays: t.presentDays,
      lateDays: t.lateDays,
      absentDays: t.absentDays,
      leaveDays: t.leaveDays,
      pendingDays: report.rows.reduce((sum, row) => sum + row.pendingDays, 0),
      notRequiredDays: report.rows.reduce((sum, row) => sum + (row.notRequiredDays ?? 0), 0),
      attendanceRate: t.attendanceRate,
    },
    departments: report.departments,
    projects: [],
    leaveTypes: [],
  };
}

export function attendanceAlertsView(report: AttendanceAlertsReport): ReportView {
  const t = report.totals;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: report.totalCount,
    totals: { deductedHours: t.deductedHours },
    departments: report.departments,
    projects: [],
    leaveTypes: [],
    summary: `${t.alerts} ${t.alerts === 1 ? 'alert' : 'alerts'} · ${t.open} open · ${t.deductedHours.toFixed(2)} h time off deducted`,
  };
}

export function meetingAttendanceView(report: MeetingAttendanceReport): ReportView {
  const t = report.totals;
  const average =
    t.averageAttendedPercent === null
      ? ''
      : ` · ${t.averageAttendedPercent.toFixed(1)}% average attended`;
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: report.totalCount,
    totals: {},
    departments: report.departments,
    projects: [],
    leaveTypes: [],
    summary: `${t.meetings} ${t.meetings === 1 ? 'meeting' : 'meetings'} · ${t.noJoinRecorded} missed${average}`,
  };
}

export function attendanceCorrectionsView(report: AttendanceCorrectionsReport): ReportView {
  const t = report.totals;
  const sign = t.paidHoursChange > 0 ? '+' : '';
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.rows.length,
    totalCount: report.totalCount,
    totals: { paidHoursChange: t.paidHoursChange, paidMinutesChange: t.paidMinutesChange },
    departments: report.departments,
    projects: [],
    leaveTypes: [],
    summary: `${t.requests} ${t.requests === 1 ? 'correction' : 'corrections'} · ${t.approved} approved · ${t.pending} pending · ${sign}${t.paidHoursChange.toFixed(2)} h paid time`,
  };
}

export function timesheetView(report: TimesheetReport): ReportView {
  return {
    from: report.from,
    to: report.to,
    rows: report.rows.map((row) => ({ ...row })),
    totalRows: report.totalRows,
    totalCount: report.totalRows,
    totals: { hours: report.totals.hours, minutes: report.totals.minutes },
    departments: report.departments,
    projects: report.projects,
    leaveTypes: [],
  };
}

/** The server's file name from `attachment; filename=...; filename*=UTF-8''...`, preferring the plain form. */
export function fileNameFrom(header: string | null): string | null {
  if (!header) return null;
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}
