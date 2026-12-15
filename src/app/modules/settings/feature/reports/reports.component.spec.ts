import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportsComponent, rangeDays } from './reports.component';
import {
  ReportsApiService,
  attendanceAlertsView,
  attendanceCorrectionsView,
  attendanceSummaryView,
  dailyRegisterView,
  checklistProgressView,
  employeeDirectoryView,
  joinersLeaversView,
  leaveBalanceView,
  leaveTakenView,
  meetingAttendanceView,
  leaveApprovalsView,
  milestoneProgressView,
  overtimeView,
  productivityView,
  projectHoursView,
  taskDeliveryView,
  timesheetView,
} from '../../data-access/reports-api.service';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { NotificationService } from '../../../../core/services/notification.service';
import {
  AttendanceAlertsReport,
  AttendanceCorrectionsReport,
  AttendanceSummaryReport,
  AttendanceSummaryRow,
  DailyRegisterReport,
  ChecklistProgressReport,
  EmployeeDirectoryReport,
  JoinersLeaversReport,
  LeaveBalanceReport,
  DEFAULT_ATTENDANCE_SUMMARY_COLUMNS,
  LeaveTakenReport,
  MeetingAttendanceReport,
  LeaveApprovalsReport,
  MilestoneProgressReport,
  OvertimeReport,
  ProductivityReport,
  ProjectHoursReport,
  TaskDeliveryReport,
  REPORTS,
  TimesheetReport,
  TimesheetRow,
} from '../../models/report.model';

const ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY = REPORTS[0].columnsStorageKey;
const TIMESHEET_STORAGE_KEY = REPORTS.find((r) => r.id === 'timesheet')!.columnsStorageKey;

function productivityReport(): ProductivityReport {
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    countedTo: '2026-11-09',
    rows: [
      {
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Suntharalingam Sutharsan',
        department: 'Engineering',
        daysWithData: 6,
        workedHours: 48,
        activeHours: 35.5,
        idleHours: 8.5,
        meetingHours: 4,
        focusHours: 20,
        workAppHours: 30,
        personalAppHours: 2,
        unknownAppHours: 3.5,
        activePercent: 80.7,
        activityScore: 62.4,
        dataCoverage: 91,
      },
      {
        employeeId: 'e2',
        employeeNumber: 'UT010021',
        name: 'Nimal Perera',
        department: 'Engineering',
        daysWithData: 0,
        workedHours: null,
        activeHours: null,
        idleHours: null,
        meetingHours: null,
        focusHours: null,
        workAppHours: null,
        personalAppHours: null,
        unknownAppHours: null,
        activePercent: null,
        activityScore: null,
        dataCoverage: null,
      },
    ],
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: {
      employees: 2,
      daysWithData: 6,
      workedHours: 48,
      activeHours: 35.5,
      idleHours: 8.5,
      meetingHours: 4,
      focusHours: 20,
      workAppHours: 30,
      personalAppHours: 2,
      unknownAppHours: 3.5,
      activePercent: 80.7,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function leaveReport(): LeaveTakenReport {
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows: [
      {
        requestId: 'r1',
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Suntharalingam Sutharsan',
        department: 'Engineering',
        leaveType: 'Annual leave',
        paid: 'Paid',
        startDate: '2026-10-30',
        endDate: '2026-11-03',
        statusKey: 'approved',
        status: 'Approved',
        days: 3,
        paidHours: 24,
        unpaidHours: 0,
        daysInRange: 2,
        paidHoursInRange: 16,
        unpaidHoursInRange: 0,
        reason: 'Family trip',
        submittedOn: '2026-10-20',
        approvedBy: 'Bob Boss',
        approvedOn: '2026-10-21',
        onBehalf: 'No',
        noticeMissed: 'No',
        overBalanceHours: null,
      },
    ],
    totalRows: 1,
    departments: [{ id: 'd1', name: 'Engineering' }],
    leaveTypes: [{ id: 't1', name: 'Annual leave' }],
    totals: {
      requests: 1,
      employees: 1,
      daysInRange: 2,
      paidHoursInRange: 16,
      unpaidHoursInRange: 0,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function registerReport(): DailyRegisterReport {
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows: [
      {
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Suntharalingam Sutharsan',
        department: 'Engineering',
        date: '2026-11-03',
        dayType: 'Working day',
        statusKey: 'late',
        status: 'Late',
        scheduledIn: '09:00',
        scheduledOut: '17:00',
        clockIn: '09:30',
        clockOut: '16:15',
        workedHours: 6.75,
        breakMinutes: 30,
        lateMinutes: 30,
        leftEarlyMinutes: 45,
        workMode: 'Office',
        clockedInFrom: 'Web',
      },
    ],
    totalRows: 1,
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: { employees: 1, days: 1, workedHours: 6.75, lateMinutes: 30, leftEarlyMinutes: 45 },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function timesheetRow(overrides: Partial<TimesheetRow> = {}): TimesheetRow {
  return {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Suntharalingam Sutharsan',
    department: 'Engineering',
    date: '2026-11-03',
    project: 'Payroll revamp',
    taskId: 'PAY-12',
    task: 'Payslip PDF',
    minutes: 135,
    hours: 2.25,
    ...overrides,
  };
}

function timesheet(
  rows: TimesheetRow[] = [timesheetRow()],
  totalRows = rows.length,
): TimesheetReport {
  const minutes = rows.reduce((s, r) => s + r.minutes, 0);
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows,
    totalRows,
    departments: [{ id: 'd1', name: 'Engineering' }],
    projects: [{ id: 'p1', name: 'Payroll revamp' }],
    totals: { employees: 1, tasks: rows.length, minutes, hours: minutes / 60 },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function balanceReport(): LeaveBalanceReport {
  const base = {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Suntharalingam Sutharsan',
    department: 'Engineering',
    legalEntity: 'Crownus Ltd',
    carriedForwardHours: 0,
    pendingHours: 0,
    source: 'Auto',
  };
  return {
    year: 2026,
    rows: [
      {
        ...base,
        entitlementId: 'n1',
        leaveType: 'Annual leave',
        entitledHours: 112,
        usedHours: 40,
        remainingHours: 72,
      },
      {
        ...base,
        entitlementId: 'n2',
        leaveType: 'Sick leave',
        entitledHours: 56,
        usedHours: 64,
        remainingHours: -8,
      },
    ],
    totalRows: 2,
    departments: [{ id: 'd1', name: 'Engineering' }],
    leaveTypes: [{ id: 't1', name: 'Annual leave' }],
    totals: {
      rows: 2,
      employees: 1,
      entitledHours: 168,
      carriedForwardHours: 0,
      usedHours: 104,
      pendingHours: 0,
      remainingHours: 64,
      negativeRows: 1,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function projectHoursReport(): ProjectHoursReport {
  const base = {
    project: 'Payroll revamp',
    sprint: 'Sprint 4',
    status: 'In progress',
    dueDate: '2026-11-20',
    completedOn: null,
  };
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows: [
      {
        ...base,
        id: 't1',
        taskId: 'PAY-12',
        task: 'Payslip PDF',
        assignee: 'Ann',
        estimatedHours: 4,
        loggedHours: 2.5,
        totalLoggedHours: 5.5,
        remainingHours: 0,
        usedPercent: 137.5,
        budgetKey: 'over',
        budget: 'Over estimate',
      },
      {
        ...base,
        id: 't2',
        taskId: 'PAY-13',
        task: 'Tax table',
        assignee: null,
        estimatedHours: null,
        loggedHours: 1,
        totalLoggedHours: 1,
        remainingHours: null,
        usedPercent: null,
        budgetKey: 'none',
        budget: 'No estimate',
      },
    ],
    departments: [{ id: 'd1', name: 'Engineering' }],
    projects: [{ id: 'p1', name: 'Payroll revamp' }],
    totals: {
      tasks: 2,
      estimatedHours: 4,
      loggedHours: 3.5,
      totalLoggedHours: 6.5,
      overEstimate: 1,
      withinEstimate: 0,
      noEstimate: 1,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function checklistReport(): ChecklistProgressReport {
  const base = {
    department: 'Engineering',
    position: 'Developer',
    lastWorkingDay: null,
    skipped: 0,
  };
  return {
    asOf: '2026-12-14',
    offboardingIncluded: false,
    rows: [
      {
        ...base,
        id: 'e1:onboarding:',
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Ann Able',
        checklistKey: 'onboarding',
        checklist: 'Onboarding',
        startDate: '2026-12-01',
        tasks: 5,
        done: 2,
        open: 3,
        overdue: 2,
        percentComplete: 40,
        nextTask: 'Badge',
        nextDueDate: '2026-12-10',
        stateKey: 'in_progress',
        state: 'In progress',
      },
    ],
    departments: [],
    totals: {
      rows: 1,
      onboarding: 1,
      offboarding: 0,
      inProgress: 1,
      finished: 0,
      openTasks: 3,
      overdueTasks: 2,
    },
    generatedAt: '2026-12-14T10:00:00Z',
  };
}

function milestonesReport(): MilestoneProgressReport {
  const row = {
    projectId: 'p1',
    project: 'Apollo',
    statusKey: 'active',
    status: 'Active',
    runningLate: false,
    finishedOn: null,
    delivery: null,
    goal: null,
    createdBy: 'Maya Lead',
    tasksAddedAfterStart: 0,
  };
  return {
    from: '2026-12-01',
    to: '2026-12-14',
    timezone: 'Asia/Kolkata',
    rows: [
      {
        ...row,
        milestoneId: 'm1',
        milestone: 'Sprint 7',
        startDate: '2026-11-20',
        endDate: '2026-12-10',
        tasksDone: 6,
        tasksTotal: 10,
        percentDone: 60,
        overdueTasks: 2,
        daysLeft: -4,
        runningLate: true,
        hoursLogged: 42.5,
      },
      {
        ...row,
        milestoneId: 'm2',
        milestone: 'Sprint 8',
        startDate: '2026-12-11',
        endDate: '2026-12-24',
        tasksDone: 1,
        tasksTotal: 5,
        percentDone: 20,
        overdueTasks: 0,
        daysLeft: 10,
        hoursLogged: 6,
      },
    ],
    totalCount: 2,
    projects: [{ id: 'p1', name: 'Apollo' }],
    totals: {
      milestones: 2,
      draft: 0,
      active: 2,
      complete: 0,
      achieved: 0,
      runningLate: 1,
      tasksDone: 7,
      tasksTotal: 15,
      percentDone: 46.7,
      hoursLogged: 48.5,
    },
    generatedAt: '2026-12-14T10:00:00Z',
  };
}

function approvalsReport(): LeaveApprovalsReport {
  const row = {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Ann Able',
    department: 'Engineering',
    leaveType: 'Annual',
    startDate: '2026-12-20',
    endDate: '2026-12-21',
    hours: 16,
    approvalRule: 'In order',
    delegates: null,
    onBehalf: 'No',
    submittedBy: 'Ann Able',
    noticeMissed: 'No',
    comment: null,
  };
  return {
    from: '2026-12-01',
    to: '2026-12-14',
    timezone: 'Asia/Kolkata',
    rows: [
      {
        ...row,
        requestId: 'r1',
        submittedOn: '2026-12-05 11:30',
        statusKey: 'pending',
        status: 'Pending',
        approvers: 'Ravi Lead (approved) → Hana Head (pending)',
        decidedBy: null,
        decidedOn: null,
        hoursToDecide: null,
        daysWaiting: 6,
      },
      {
        ...row,
        requestId: 'r2',
        submittedOn: '2026-12-08 09:00',
        statusKey: 'pending',
        status: 'Pending',
        approvers: 'Ravi Lead (pending)',
        decidedBy: null,
        decidedOn: null,
        hoursToDecide: null,
        daysWaiting: 1,
      },
    ],
    totalCount: 2,
    departments: [],
    leaveTypes: [{ id: 'lt1', name: 'Annual' }],
    totals: {
      requests: 2,
      employees: 1,
      pending: 2,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      averageHoursToDecide: null,
      oldestWaitingDays: 6,
    },
    generatedAt: '2026-12-14T10:00:00Z',
  };
}

function meetingsReport(): MeetingAttendanceReport {
  const row = {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Ann Able',
    department: 'Engineering',
    date: '2026-12-10',
    time: '15:30–16:30',
    organizer: 'Maya Lead',
    scheduledMinutes: 60,
    source: 'Microsoft Teams',
  };
  return {
    from: '2026-12-01',
    to: '2026-12-14',
    timezone: 'Asia/Kolkata',
    rows: [
      {
        ...row,
        meetingId: 'm1',
        meeting: 'Sprint review',
        outcomeKey: 'joined',
        outcome: 'Joined',
        minutesAttended: 25,
        attendedPercent: 41.7,
        lateMinutes: 20,
        leftEarlyMinutes: 15,
        firstJoined: '15:50',
        lastLeft: '16:15',
      },
      {
        ...row,
        meetingId: 'm2',
        meeting: 'Private meeting',
        organizer: null,
        outcomeKey: 'no_join_recorded',
        outcome: 'No join recorded',
        minutesAttended: 0,
        attendedPercent: 0,
        lateMinutes: null,
        leftEarlyMinutes: null,
        firstJoined: null,
        lastLeft: null,
      },
    ],
    totalCount: 2,
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: {
      rows: 2,
      employees: 1,
      meetings: 2,
      joined: 1,
      noJoinRecorded: 1,
      unknown: 0,
      notTracked: 0,
      averageAttendedPercent: 20.9,
    },
    generatedAt: '2026-12-14T10:00:00Z',
  };
}

function alertsReport(): AttendanceAlertsReport {
  const row = {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Ann Able',
    department: 'Engineering',
    workDate: '2026-12-10',
    detail: null,
    note: null,
    detectedOn: '2026-12-11 01:30',
  };
  return {
    from: '2026-12-01',
    to: '2026-12-14',
    timezone: 'Asia/Kolkata',
    rows: [
      {
        ...row,
        id: 'a1',
        issueKey: 'missing_clock_outs',
        issue: 'Missing clock-out',
        stateKey: 'open',
        state: 'Open',
        resolvedBy: null,
        resolvedOn: null,
        deductedHours: null,
        deductionStatus: null,
        leaveType: null,
        daysOpen: 4,
      },
      {
        ...row,
        id: 'a2',
        issueKey: 'late_clock_ins',
        issue: 'Late clock-in',
        stateKey: 'confirmed',
        state: 'Confirmed',
        resolvedBy: 'Hana Hr',
        resolvedOn: '2026-12-11 11:30',
        deductedHours: 0.5,
        deductionStatus: 'Charged',
        leaveType: 'Annual leave',
        daysOpen: null,
      },
    ],
    totalCount: 2,
    departments: [],
    totals: {
      alerts: 2,
      employees: 1,
      open: 1,
      excused: 0,
      confirmed: 1,
      convertedToLeave: 0,
      deductedHours: 0.5,
    },
    generatedAt: '2026-12-14T10:00:00Z',
  };
}

function correctionsReport(): AttendanceCorrectionsReport {
  const row = {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Ann Able',
    department: 'Engineering',
    workDate: '2026-12-10',
    originalBreakMinutes: null,
    requestedBreakMinutes: null,
    approvedBreakMinutes: null,
    reason: 'Forgot to clock in',
    autoApproved: 'No',
    requestedBy: 'Ann Able',
    onBehalf: 'No',
    submittedOn: '2026-12-10 17:30',
    reviewComment: null,
  };
  return {
    from: '2026-12-01',
    to: '2026-12-14',
    timezone: 'Asia/Kolkata',
    rows: [
      {
        ...row,
        id: 'c1',
        typeKey: 'clock_in',
        type: 'Clock in',
        originalIn: '10:00',
        originalOut: '17:00',
        requestedIn: '09:00',
        requestedOut: null,
        approvedIn: null,
        approvedOut: null,
        paidMinutesChange: null,
        paidHoursChange: null,
        statusKey: 'pending',
        status: 'Pending',
        reviewedBy: null,
        reviewedOn: null,
        daysWaiting: 5,
      },
      {
        ...row,
        id: 'c2',
        typeKey: 'clock_out',
        type: 'Clock out',
        originalIn: '09:00',
        originalOut: '16:00',
        requestedIn: null,
        requestedOut: '18:00',
        approvedIn: null,
        approvedOut: '18:00',
        paidMinutesChange: 120,
        paidHoursChange: 2,
        statusKey: 'approved',
        status: 'Approved',
        reviewedBy: 'Hana Hr',
        reviewedOn: '2026-12-11 11:30',
        daysWaiting: null,
      },
    ],
    totalCount: 2,
    departments: [],
    totals: {
      requests: 2,
      employees: 1,
      pending: 1,
      approved: 1,
      rejected: 0,
      cancelled: 0,
      paidMinutesChange: 120,
      paidHoursChange: 2,
    },
    generatedAt: '2026-12-14T10:00:00Z',
  };
}

function directoryReport(): EmployeeDirectoryReport {
  const base = {
    position: 'Developer',
    reportingManager: 'Mia Manager',
    employmentType: 'Full-Time',
    legalEntity: 'Acme Ltd',
    workMode: 'Hybrid',
    status: 'Active',
  };
  return {
    asOf: '2026-12-11',
    rows: [
      {
        ...base,
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Ann Able',
        department: 'Engineering',
        email: 'ann@example.test',
        hireDate: '2024-12-11',
        tenureYears: 2,
      },
      {
        ...base,
        employeeId: 'e2',
        employeeNumber: 'UT010021',
        name: 'Ben Bold',
        department: null,
        email: 'ben@example.test',
        hireDate: '2026-11-20',
        tenureYears: 0.1,
      },
    ],
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: { employees: 2, departments: 1, recentJoiners: 1 },
    generatedAt: '2026-12-11T10:00:00Z',
  };
}

function taskDeliveryReport(): TaskDeliveryReport {
  const row = {
    department: 'Engineering',
    noDueDate: 0,
  };
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows: [
      {
        ...row,
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Ann Able',
        completed: 4,
        onTime: 2,
        late: 2,
        onTimePercent: 50,
        averageDaysLate: 1.5,
        openTasks: 3,
        overdueNow: 1,
        storyPoints: 8,
      },
      {
        ...row,
        employeeId: 'e2',
        employeeNumber: 'UT010021',
        name: 'Ben Bold',
        completed: 1,
        onTime: 1,
        late: 0,
        onTimePercent: 100,
        averageDaysLate: null,
        openTasks: 0,
        overdueNow: 0,
        storyPoints: 2,
      },
    ],
    departments: [],
    projects: [{ id: 'p1', name: 'Payroll revamp' }],
    totals: {
      employees: 2,
      completed: 5,
      onTime: 3,
      late: 2,
      noDueDate: 0,
      onTimePercent: 60,
      averageDaysLate: 1.5,
      openTasks: 3,
      overdueNow: 1,
      storyPoints: 10,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function joinersReport(): JoinersLeaversReport {
  const base = {
    department: 'Engineering',
    position: 'Developer',
    employmentType: 'Full time',
    rehireEligible: null,
  };
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    formerStaffIncluded: true,
    rows: [
      {
        ...base,
        employeeId: 'e2',
        employeeNumber: 'UT010021',
        name: 'Kavitha Raj',
        movementKey: 'left',
        movement: 'Left',
        date: '2026-11-03',
        status: 'Resigned',
        reason: 'Resignation',
        tenureYears: 4.6,
      },
      {
        ...base,
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Suntharalingam Sutharsan',
        movementKey: 'joined',
        movement: 'Joined',
        date: '2026-11-04',
        status: 'Active',
        reason: null,
        tenureYears: null,
      },
    ],
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: {
      rows: 2,
      joined: 1,
      left: 1,
      leaving: 0,
      netChange: 0,
      startHeadcount: 40,
      endHeadcount: 40,
      turnoverPercent: 2.5,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function overtimeReport(): OvertimeReport {
  const base = {
    department: 'Engineering',
    absentDays: 0,
    leaveDays: 0,
    missingClockOutDays: 0,
    daysOffWorkedHours: 0,
  };
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows: [
      {
        ...base,
        employeeId: 'e1',
        employeeNumber: 'UT010020',
        name: 'Suntharalingam Sutharsan',
        requiredHours: 48,
        workedHours: 51.5,
        overtimeHours: 4.5,
        shortHours: 1,
        netHours: 3.5,
        overtimeDays: 2,
        shortDays: 1,
      },
      {
        ...base,
        employeeId: 'e2',
        employeeNumber: 'UT010021',
        name: 'Kavitha Raj',
        requiredHours: 48,
        workedHours: 45,
        overtimeHours: 0,
        shortHours: 3,
        netHours: -3,
        overtimeDays: 0,
        shortDays: 2,
      },
    ],
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: {
      employees: 2,
      requiredHours: 96,
      workedHours: 96.5,
      overtimeHours: 4.5,
      shortHours: 4,
      netHours: 0.5,
      overtimeDays: 2,
      shortDays: 3,
      daysOffWorkedHours: 0,
      absentDays: 0,
      leaveDays: 0,
      missingClockOutDays: 0,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

function row(overrides: Partial<AttendanceSummaryRow> = {}): AttendanceSummaryRow {
  return {
    employeeId: 'e1',
    employeeNumber: 'UT010020',
    name: 'Suntharalingam Sutharsan',
    department: 'Engineering',
    position: 'Developer',
    workingDays: 21,
    presentDays: 11,
    lateDays: 2,
    absentDays: 10,
    leaveDays: 0,
    pendingDays: 0,
    attendanceRate: 52.4,
    ...overrides,
  };
}

function report(rows: AttendanceSummaryRow[] = [row()]): AttendanceSummaryReport {
  return {
    from: '2026-11-01',
    to: '2026-11-10',
    rows,
    departments: [{ id: 'd1', name: 'Engineering' }],
    totals: {
      employees: rows.length,
      workingDays: rows.reduce((s, r) => s + r.workingDays, 0),
      presentDays: rows.reduce((s, r) => s + r.presentDays, 0),
      lateDays: rows.reduce((s, r) => s + r.lateDays, 0),
      absentDays: rows.reduce((s, r) => s + r.absentDays, 0),
      leaveDays: rows.reduce((s, r) => s + r.leaveDays, 0),
      attendanceRate: 52.4,
    },
    generatedAt: '2026-11-10T10:00:00Z',
  };
}

describe('ReportsComponent', () => {
  let fixture: ComponentFixture<ReportsComponent>;
  let component: ReportsComponent;
  let api: {
    run: ReturnType<typeof vi.fn>;
    exportReport: ReturnType<typeof vi.fn>;
  };
  let notifications: { error: ReturnType<typeof vi.fn> };

  let modules: string[];

  beforeEach(() => {
    modules = ['time_attendance', 'work_management', 'leave', 'activity_monitoring'];
    localStorage.removeItem(ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY);
    localStorage.removeItem(TIMESHEET_STORAGE_KEY);
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem(ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY);
    localStorage.removeItem(TIMESHEET_STORAGE_KEY);
  });

  /** What the fields panel emits when a switch is flipped. */
  function toggle(key: string): void {
    const keys = new Set(component.columnKeys());
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    component.onColumnsChange(
      component
        .definition()
        .columns.filter((c) => c.locked || keys.has(c.key))
        .map((c) => c.key),
    );
  }

  /** The report's column headers (the trailing ⊕ fields column is left out). */
  function headers(): string[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('thead th'),
      (th) => th.textContent?.trim() ?? '',
    ).filter((text) => text !== '' && text !== 'Fields');
  }

  it('shows the default columns, hiding position and not-yet-recorded', async () => {
    await setup();
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Working days',
      'Present',
      'Late',
      'Absent',
      'Leave',
      'Attendance %',
    ]);
  });

  it('removes a column from the preview and the export, and remembers it', async () => {
    await setup();
    const blob = new Blob(['x']);
    api.exportReport.mockReturnValue(of({ blob, fileName: 'a.csv' }));
    component.saveFile = vi.fn();

    toggle('department');
    toggle('lateDays');
    fixture.detectChanges();

    expect(headers()).not.toContain('Department');
    expect(headers()).not.toContain('Late');
    component.export('csv');
    expect(api.exportReport).toHaveBeenLastCalledWith(
      'attendance-summary',
      expect.anything(),
      'csv',
      [
        'employeeNumber',
        'name',
        'workingDays',
        'presentDays',
        'absentDays',
        'leaveDays',
        'attendanceRate',
      ],
    );
    expect(
      JSON.parse(localStorage.getItem(ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY) ?? '[]'),
    ).not.toContain('department');
  });

  it('opens the employee list fields panel from the ⊕ header button, and resets to default', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[data-testid="columns-trigger"]')!.click();
    fixture.detectChanges();

    expect(element.querySelector('app-employee-column-picker')).not.toBeNull();
    expect(element.querySelector('.ecp__title')!.textContent).toContain('Report fields');
    const nameSwitch = element.querySelector<HTMLButtonElement>(
      '[data-testid="column-toggle-name"]',
    )!;
    expect(nameSwitch.disabled).toBe(true);
    expect(nameSwitch.getAttribute('aria-checked')).toBe('true');

    element.querySelector<HTMLButtonElement>('[data-testid="column-toggle-position"]')!.click();
    fixture.detectChanges();
    expect(headers()).toContain('Position');

    element.querySelector<HTMLButtonElement>('[data-testid="columns-reset"]')!.click();
    fixture.detectChanges();
    expect(headers()).not.toContain('Position');

    element.querySelector<HTMLButtonElement>('[data-testid="columns-close"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('app-employee-column-picker')).toBeNull();
  });

  it('shows the rows in the shared data table with a totals row last', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-data-table')).not.toBeNull();
    const rows = element.querySelectorAll('tbody tr');
    expect(rows[rows.length - 1].classList).toContain('report-total-row');
    expect(rows[rows.length - 1].textContent).toContain('1 employee');
  });

  it('restores a saved choice and ignores unknown keys', async () => {
    localStorage.setItem(
      ATTENDANCE_SUMMARY_COLUMNS_STORAGE_KEY,
      JSON.stringify(['absentDays', 'salary']),
    );
    await setup();
    expect(headers()).toEqual(['Employee no', 'Name', 'Absent']);
    expect(fixture.nativeElement.textContent).toContain('1 employee');
  });

  async function setup(
    data: AttendanceSummaryReport = report(),
    timesheetData: TimesheetReport = timesheet(),
  ) {
    api = {
      run: vi
        .fn()
        .mockImplementation((id: string) =>
          of(
            id === 'timesheet'
              ? timesheetView(timesheetData)
              : id === 'daily-register'
                ? dailyRegisterView(registerReport())
                : id === 'leave-taken'
                  ? leaveTakenView(leaveReport())
                  : id === 'leave-balance'
                    ? leaveBalanceView(balanceReport())
                    : id === 'productivity'
                      ? productivityView(productivityReport())
                      : id === 'overtime'
                        ? overtimeView(overtimeReport())
                        : id === 'joiners-leavers'
                          ? joinersLeaversView(joinersReport())
                          : id === 'employee-directory'
                            ? employeeDirectoryView(directoryReport())
                            : id === 'checklist-progress'
                              ? checklistProgressView(checklistReport())
                              : id === 'attendance-corrections'
                                ? attendanceCorrectionsView(correctionsReport())
                                : id === 'attendance-alerts'
                                  ? attendanceAlertsView(alertsReport())
                                  : id === 'meeting-attendance'
                                    ? meetingAttendanceView(meetingsReport())
                                    : id === 'leave-approvals'
                                      ? leaveApprovalsView(approvalsReport())
                                      : id === 'milestone-progress'
                                        ? milestoneProgressView(milestonesReport())
                                        : id === 'project-hours'
                                          ? projectHoursView(projectHoursReport())
                                          : id === 'task-delivery'
                                            ? taskDeliveryView(taskDeliveryReport())
                                            : attendanceSummaryView(data),
          ),
        ),
      exportReport: vi.fn(),
    };
    notifications = { error: vi.fn() };
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ReportsComponent],
      providers: [
        { provide: ReportsApiService, useValue: api },
        { provide: NotificationService, useValue: notifications },
        {
          provide: PermissionService,
          useValue: {
            hasModule: (m: string) => modules.includes(m),
            hasPermission: () => true,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportsComponent);
    component = fixture.componentInstance;
    component.today = new Date(2026, 10, 10);
    fixture.detectChanges();
  }

  it('opens on this month so far and shows the rows and totals', async () => {
    await setup();

    expect(api.run).toHaveBeenCalledWith('attendance-summary', {
      from: '2026-11-01',
      to: '2026-11-10',
      departmentId: null,
      projectId: null,
      leaveTypeId: null,
      search: '',
      statuses: [],
      includeDaysOff: false,
      year: 2026,
      negativeOnly: false,
    });
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('UT010020');
    expect(text).toContain('Suntharalingam Sutharsan');
    expect(text).toContain('52.4%');
    expect(text).toContain('1 employee');
  });

  it('reloads with the department filter', async () => {
    await setup();
    component.onDepartmentChange('d1');
    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-summary',
      expect.objectContaining({ departmentId: 'd1' }),
    );
    component.onDepartmentChange('');
    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-summary',
      expect.objectContaining({ departmentId: null }),
    );
  });

  it('debounces search', async () => {
    await setup();
    vi.useFakeTimers();
    component.onSearchChange('UT');
    component.onSearchChange('UT0100');
    expect(api.run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(300);
    expect(api.run).toHaveBeenCalledTimes(2);
    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-summary',
      expect.objectContaining({ search: 'UT0100' }),
    );
  });

  it('blocks ranges over the limit without calling the server', async () => {
    await setup();
    component.onRangeChange({ from: '2026-01-01', to: '2026-11-10' });
    fixture.detectChanges();
    expect(api.run).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Pick a range of 92 days or fewer.');
    expect(component.canExport()).toBe(false);
  });

  it('downloads the server file in the chosen format', async () => {
    await setup();
    const blob = new Blob(['x']);
    api.exportReport.mockReturnValue(of({ blob, fileName: 'attendance-summary.xlsx' }));
    const save = vi.fn();
    component.saveFile = save;

    component.export('xlsx');

    expect(api.exportReport).toHaveBeenCalledWith(
      'attendance-summary',
      expect.objectContaining({ from: '2026-11-01' }),
      'xlsx',
      [...DEFAULT_ATTENDANCE_SUMMARY_COLUMNS],
    );
    expect(save).toHaveBeenCalledWith(blob, 'attendance-summary.xlsx');
    expect(component.exporting()).toBeNull();
  });

  it('tells the user when the download fails', async () => {
    await setup();
    api.exportReport.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    component.export('csv');
    expect(notifications.error).toHaveBeenCalled();
  });

  it('does not export an empty report', async () => {
    await setup(report([]));
    expect(component.canExport()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Nobody to show for these filters.');
  });

  it('shows the server message when the report fails', async () => {
    await setup();
    api.run.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { detail: 'Pick a range of 92 days or fewer.' },
          }),
      ),
    );
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Pick a range of 92 days or fewer.');
  });

  it('counts range days inclusively', () => {
    expect(rangeDays('2026-11-01', '2026-11-01')).toBe(1);
    expect(rangeDays('2026-11-01', '2026-11-30')).toBe(30);
  });
  it('offers the timesheet only when the company has work management', async () => {
    modules = ['time_attendance'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toEqual([
      'attendance-summary',
      'daily-register',
      'overtime',
      'attendance-alerts',
      'attendance-corrections',
    ]);
  });

  it('switches to the timesheet with its own columns, project filter and totals', async () => {
    await setup();
    component.onDepartmentChange('d1');
    component.onReportChange('timesheet');
    fixture.detectChanges();

    expect(api.run).toHaveBeenLastCalledWith(
      'timesheet',
      expect.objectContaining({ departmentId: 'd1', projectId: null }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Date',
      'Project',
      'Task ID',
      'Task',
      'Hours',
    ]);
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('PAY-12');
    expect(text).toContain('2.25');
    expect(text).toContain('1 entry');
    expect(text).toContain('Project');

    component.onProjectChange('p1');
    expect(api.run).toHaveBeenLastCalledWith(
      'timesheet',
      expect.objectContaining({ projectId: 'p1' }),
    );
  });

  it("keeps each report's column choice apart", async () => {
    await setup();
    toggle('department');
    component.onReportChange('timesheet');
    expect(component.visibleColumns().map((c) => c.key)).toContain('department');
    toggle('taskId');
    expect(JSON.parse(localStorage.getItem(TIMESHEET_STORAGE_KEY) ?? '[]')).not.toContain('taskId');
    component.onReportChange('attendance-summary');
    expect(component.visibleColumns().map((c) => c.key)).not.toContain('department');
  });

  it('exports the timesheet with its visible columns', async () => {
    await setup();
    component.onReportChange('timesheet');
    api.exportReport.mockReturnValue(of({ blob: new Blob(['x']), fileName: 't.xlsx' }));
    component.saveFile = vi.fn();
    component.export('xlsx');
    expect(api.exportReport).toHaveBeenCalledWith('timesheet', expect.anything(), 'xlsx', [
      'employeeNumber',
      'name',
      'department',
      'date',
      'project',
      'taskId',
      'task',
      'hours',
    ]);
  });

  it('says when the timesheet preview is cut short', async () => {
    await setup(report(), timesheet([timesheetRow()], 812));
    component.onReportChange('timesheet');
    fixture.detectChanges();
    const note = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="report-preview-limit"]',
    );
    expect(note?.textContent).toContain('first 1 of 812 rows');
  });

  it('runs the daily register with status chips and the days-off box', async () => {
    await setup();
    component.onReportChange('daily-register');
    fixture.detectChanges();

    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Date',
      'Day type',
      'Status',
      'Scheduled in',
      'Scheduled out',
      'Clock in',
      'Clock out',
      'Worked hours',
      'Late (min)',
      'Left early (min)',
    ]);
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('09:30');
    expect(text).toContain('6.75');
    expect(text).toContain('1 day');

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="report-status-absent"]')!
      .click();
    component.toggleStatus('late');
    expect(api.run).toHaveBeenLastCalledWith(
      'daily-register',
      expect.objectContaining({ statuses: ['late', 'absent'], includeDaysOff: false }),
    );

    component.onIncludeDaysOffChange(true);
    expect(api.run).toHaveBeenLastCalledWith(
      'daily-register',
      expect.objectContaining({ includeDaysOff: true }),
    );
  });

  it('never sends register filters for other reports', async () => {
    await setup();
    component.toggleStatus('late');
    component.onIncludeDaysOffChange(true);
    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-summary',
      expect.objectContaining({ statuses: [], includeDaysOff: false }),
    );
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="report-status-late"]'),
    ).toBeNull();
  });

  it('runs leave taken with approved chips on, a leave type filter and its totals', async () => {
    await setup();
    component.onReportChange('leave-taken');
    fixture.detectChanges();

    expect(api.run).toHaveBeenLastCalledWith(
      'leave-taken',
      expect.objectContaining({
        statuses: ['approved', 'partly_cancelled'],
        leaveTypeId: null,
        includeDaysOff: false,
      }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Leave type',
      'Paid',
      'From',
      'To',
      'Status',
      'Days',
      'Days in range',
      'Paid hours in range',
      'Unpaid hours in range',
      'Approved by',
    ]);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Bob Boss');
    expect(element.textContent).toContain('16.00');
    expect(element.textContent).toContain('1 request');
    expect(element.querySelector('[data-testid="report-days-off"]')).toBeNull();
    expect(
      element.querySelector('[data-testid="report-status-approved"]')!.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(component.leaveTypeOptions().map((o) => o.label)).toEqual([
      'All leave types',
      'Annual leave',
    ]);

    component.toggleStatus('pending');
    expect(api.run).toHaveBeenLastCalledWith(
      'leave-taken',
      expect.objectContaining({ statuses: ['approved', 'partly_cancelled', 'pending'] }),
    );
    component.onLeaveTypeChange('t1');
    expect(api.run).toHaveBeenLastCalledWith(
      'leave-taken',
      expect.objectContaining({ leaveTypeId: 't1' }),
    );
  });

  it('resets status chips and the leave type when switching reports', async () => {
    await setup();
    component.onReportChange('leave-taken');
    component.onLeaveTypeChange('t1');
    component.onReportChange('daily-register');

    expect(api.run).toHaveBeenLastCalledWith(
      'daily-register',
      expect.objectContaining({ statuses: [], leaveTypeId: null }),
    );
  });

  it('offers leave taken only with the leave module', async () => {
    modules = ['time_attendance', 'work_management'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('leave-taken');
  });

  it('has one Export button whose menu offers Excel and CSV', async () => {
    await setup();
    api.exportReport.mockReturnValue(of({ blob: new Blob(['x']), fileName: 'a.csv' }));
    component.saveFile = vi.fn();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).not.toContain('Export CSV');
    element.querySelector<HTMLButtonElement>('[data-testid="report-export"] button')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[data-testid="menu-item-xlsx"]')!.textContent).toContain(
      'Export Excel',
    );
    element.querySelector<HTMLButtonElement>('[data-testid="menu-item-csv"]')!.click();

    expect(api.exportReport).toHaveBeenLastCalledWith(
      'attendance-summary',
      expect.anything(),
      'csv',
      expect.anything(),
    );
  });

  it('runs the productivity summary with its columns, blanks for no data and totals', async () => {
    await setup();
    component.onReportChange('productivity');
    fixture.detectChanges();

    expect(api.run).toHaveBeenLastCalledWith(
      'productivity',
      expect.objectContaining({ statuses: [], leaveTypeId: null, projectId: null }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Days with data',
      'Worked hours',
      'Active hours',
      'Meeting hours',
      'Focus hours',
      'Work app hours',
      'Active %',
      'Activity score',
    ]);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('35.50');
    expect(element.textContent).toContain('80.7%');
    expect(element.textContent).toContain('2 employees');
    expect(element.textContent).toContain('—');
    expect(element.querySelector('[data-testid="report-status-approved"]')).toBeNull();
  });

  it('offers the productivity summary only with activity monitoring', async () => {
    modules = ['time_attendance', 'leave'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('productivity');
  });

  it('runs leave balance for a year, with negative balances in red and a negative-only box', async () => {
    await setup();
    component.onReportChange('leave-balance');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'leave-balance',
      expect.objectContaining({ year: 2026, negativeOnly: false, statuses: [] }),
    );
    expect(element.querySelector('[data-testid="report-year"]')).not.toBeNull();
    expect(element.querySelector('#report-range')).toBeNull();
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Leave type',
      'Entitled (hours)',
      'Carried forward (hours)',
      'Used (hours)',
      'Pending (hours)',
      'Remaining (hours)',
    ]);
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['-8.00']);
    expect(element.textContent).toContain('2 balances');
    expect(element.textContent).toContain('Leave balance for 2026');

    element.querySelector<HTMLInputElement>('[data-testid="report-negative-only"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'leave-balance',
      expect.objectContaining({ negativeOnly: true }),
    );
    component.onYearChange('2025');
    expect(api.run).toHaveBeenLastCalledWith(
      'leave-balance',
      expect.objectContaining({ year: 2025 }),
    );
  });

  it('runs overtime & short hours with its columns, short hours in red and the show-only chips', async () => {
    await setup();
    component.onReportChange('overtime');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'overtime',
      expect.objectContaining({ statuses: [], leaveTypeId: null, projectId: null }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Required hours',
      'Worked hours',
      'Overtime hours',
      'Short hours',
      'Net hours',
      'Overtime days',
      'Short days',
    ]);
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    // Both people's short hours, the negative net, and the short hours total.
    expect(red).toEqual(['1.00', '3.00', '-3.00', '4.00']);
    expect(element.textContent).toContain('2 employees');
    expect(element.textContent).toContain('Show only');

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-short"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'overtime',
      expect.objectContaining({ statuses: ['short'] }),
    );
  });

  it('runs joiners & leavers with movement chips, its columns and the summary line', async () => {
    modules = ['time_attendance', 'core_hr'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('joiners-leavers');
    component.onReportChange('joiners-leavers');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'joiners-leavers',
      expect.objectContaining({ statuses: [], leaveTypeId: null, projectId: null }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Position',
      'Employment type',
      'Movement',
      'Date',
      'Status',
      'Reason',
      'Tenure (years)',
    ]);
    expect(element.textContent).toContain('2 movements');
    expect(element.textContent).toContain('Resignation');
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '1 joined · 1 left · 0 leaving · net 0 · headcount 40 → 40 · turnover 2.5%',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-left"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'joiners-leavers',
      expect.objectContaining({ statuses: ['left'] }),
    );
  });

  it('runs project hours with budget chips, project filter, red overruns and the summary line', async () => {
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('project-hours');
    component.onReportChange('project-hours');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'project-hours',
      expect.objectContaining({ statuses: [], projectId: null, leaveTypeId: null }),
    );
    expect(headers()).toEqual([
      'Project',
      'Task ID',
      'Task',
      'Assignee',
      'Status',
      'Due date',
      'Estimated hours',
      'Logged in range',
      'Total logged',
      'Hours left',
      '% of estimate',
      'Budget',
    ]);
    expect(element.textContent).toContain('2 tasks');
    expect(element.textContent).toContain('Budget');
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['137.5%']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '1 over estimate · 0 within estimate · 1 with no estimate',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-over"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'project-hours',
      expect.objectContaining({ statuses: ['over'] }),
    );
    component.onProjectChange('p1');
    expect(api.run).toHaveBeenLastCalledWith(
      'project-hours',
      expect.objectContaining({ projectId: 'p1' }),
    );
  });

  it('runs the employee directory with no date range, employment type chips and the summary line', async () => {
    modules = ['time_attendance', 'core_hr'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('employee-directory');
    component.onReportChange('employee-directory');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'employee-directory',
      expect.objectContaining({ statuses: [], projectId: null, leaveTypeId: null }),
    );
    expect(element.querySelector('#report-range')).toBeNull();
    expect(element.querySelector('[data-testid="report-year"]')).toBeNull();
    expect(component.rangeError()).toBe('');
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Position',
      'Reporting manager',
      'Employment type',
      'Work email',
      'Status',
      'Hire date',
      'Tenure (years)',
    ]);
    expect(element.textContent).toContain('2 employees');
    expect(element.textContent).toContain('Employee directory as of');
    expect(element.textContent).toContain('Employment type');
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '1 department · 1 joined in the last 90 days',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-contract"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'employee-directory',
      expect.objectContaining({ statuses: ['contract'] }),
    );
  });

  it('runs task delivery with show chips, project filter, red late and overdue counts and the summary line', async () => {
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('task-delivery');
    component.onReportChange('task-delivery');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'task-delivery',
      expect.objectContaining({ statuses: [], projectId: null, leaveTypeId: null }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Completed',
      'On time',
      'Late',
      'On time %',
      'Avg days late',
      'Open now',
      'Overdue now',
    ]);
    expect(element.textContent).toContain('2 employees');
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    // Ann's 2 late and 1 overdue, and the totals row's 2 late and 1 overdue; zeros stay plain.
    expect(red).toEqual(['2', '1', '2', '1']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '5 completed · 60% on time · 1 overdue now',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-overdue"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'task-delivery',
      expect.objectContaining({ statuses: ['overdue'] }),
    );
    component.onProjectChange('p1');
    expect(api.run).toHaveBeenLastCalledWith(
      'task-delivery',
      expect.objectContaining({ projectId: 'p1' }),
    );
  });

  it('offers task delivery only with time and attendance and work management', async () => {
    modules = ['time_attendance'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('task-delivery');
  });

  it('runs attendance alerts with Open ticked, red after 3 days open and the summary line', async () => {
    modules = ['time_attendance'];
    await setup();
    component.onReportChange('attendance-alerts');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-alerts',
      expect.objectContaining({ statuses: ['open'], projectId: null }),
    );
    expect(element.querySelector('#report-range')).not.toBeNull();
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Work date',
      'Issue',
      'State',
      'Resolved by',
      'Leave deducted (h)',
      'Deducted from',
      'Days open',
    ]);
    expect(element.textContent).toContain('2 alerts');
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['4']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '2 alerts · 1 open · 0.50 h leave deducted',
    );

    element
      .querySelector<HTMLButtonElement>('[data-testid="report-status-with_deduction"]')!
      .click();
    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-alerts',
      expect.objectContaining({ statuses: ['open', 'with_deduction'] }),
    );
  });

  it('runs meeting attendance with Joined and No join ticked, red low attendance and late joins, and the summary line', async () => {
    modules = ['work_management'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('meeting-attendance');
    component.onReportChange('meeting-attendance');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'meeting-attendance',
      expect.objectContaining({ statuses: ['joined', 'no_join_recorded'], projectId: null }),
    );
    expect(element.querySelector('#report-range')).not.toBeNull();
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Date',
      'Time',
      'Meeting',
      'Organizer',
      'Outcome',
      'Minutes attended',
      'Attended %',
      'Joined late (min)',
      'Left early (min)',
    ]);
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['41.7%', '20', '15', '0%']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '2 meetings · 1 missed · 20.9% average attended',
    );

    element
      .querySelector<HTMLButtonElement>('[data-testid="report-status-late_or_left_early"]')!
      .click();
    expect(api.run).toHaveBeenLastCalledWith(
      'meeting-attendance',
      expect.objectContaining({ statuses: ['joined', 'no_join_recorded', 'late_or_left_early'] }),
    );
  });

  it('runs milestone progress with Active ticked, a project filter, no department filter and red late milestones', async () => {
    modules = ['work_management'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('milestone-progress');
    component.onReportChange('milestone-progress');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'milestone-progress',
      expect.objectContaining({ statuses: ['active'] }),
    );
    const labels = Array.from(element.querySelectorAll('.app-select__label'), (l) =>
      l.textContent?.trim(),
    );
    expect(labels).toContain('Project');
    expect(labels).not.toContain('Department');
    expect(headers()).toEqual([
      'Project',
      'Milestone',
      'Start',
      'End',
      'Status',
      'Tasks done',
      'Tasks',
      '% done',
      'Overdue tasks',
      'Days left',
      'Hours logged',
      'Finished',
    ]);
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['2', '-4']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '2 milestones · 2 active · 1 running late · 47% of tasks done',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-running_late"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'milestone-progress',
      expect.objectContaining({ statuses: ['active', 'running_late'] }),
    );
  });

  it('still shows the department filter on reports about people', async () => {
    await setup();
    const labels = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.app-select__label'),
      (l) => l.textContent?.trim(),
    );
    expect(labels).toContain('Department');
  });

  it('runs leave approvals with Pending ticked, red long waits and the summary line', async () => {
    modules = ['leave'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('leave-approvals');
    component.onReportChange('leave-approvals');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'leave-approvals',
      expect.objectContaining({ statuses: ['pending'], projectId: null }),
    );
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Leave type',
      'From',
      'To',
      'Hours',
      'Submitted',
      'Status',
      'Approvers',
      'Decided by',
      'Decided',
      'Hours to decide',
      'Days waiting',
    ]);
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['6']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '2 requests · 2 pending · oldest waiting 6 days',
    );

    element
      .querySelector<HTMLButtonElement>('[data-testid="report-status-waiting_over_2_days"]')!
      .click();
    expect(api.run).toHaveBeenLastCalledWith(
      'leave-approvals',
      expect.objectContaining({ statuses: ['pending', 'waiting_over_2_days'] }),
    );
  });

  it('runs attendance corrections with Pending and Approved ticked, red waits over 3 days and the summary line', async () => {
    modules = ['time_attendance'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('attendance-corrections');
    component.onReportChange('attendance-corrections');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-corrections',
      expect.objectContaining({ statuses: ['pending', 'approved'], projectId: null }),
    );
    expect(element.querySelector('#report-range')).not.toBeNull();
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Work date',
      'Type',
      'Was in',
      'Was out',
      'Asked in',
      'Asked out',
      'Paid time change (h)',
      'Reason',
      'Status',
      'Requested by',
      'Submitted',
      'Reviewed by',
      'Days waiting',
    ]);
    expect(element.textContent).toContain('2 corrections');
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['5']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '2 corrections · 1 approved · 1 pending · +2.00 h paid time',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-on_behalf"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'attendance-corrections',
      expect.objectContaining({ statuses: ['pending', 'approved', 'on_behalf'] }),
    );
  });

  it('runs checklist progress as of today with In progress ticked, red overdue and the summary line', async () => {
    modules = ['time_attendance', 'core_hr'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).toContain('checklist-progress');
    component.onReportChange('checklist-progress');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.run).toHaveBeenLastCalledWith(
      'checklist-progress',
      expect.objectContaining({ statuses: ['in_progress'], projectId: null, leaveTypeId: null }),
    );
    expect(element.querySelector('#report-range')).toBeNull();
    expect(component.rangeError()).toBe('');
    expect(headers()).toEqual([
      'Employee no',
      'Name',
      'Department',
      'Checklist',
      'Started',
      'Last working day',
      'Tasks',
      'Done',
      'Open',
      'Overdue',
      '% complete',
      'Next task',
      'Next due',
    ]);
    expect(element.textContent).toContain('1 checklist');
    expect(element.textContent).toContain('Onboarding & offboarding progress as of');
    const red = Array.from(
      element.querySelectorAll('tbody span.text-\\[var\\(--color-danger-text\\)\\]'),
      (span) => span.textContent?.trim(),
    );
    expect(red).toEqual(['2']);
    expect(element.querySelector('[data-testid="report-summary"]')?.textContent?.trim()).toBe(
      '1 onboarding · 2 overdue tasks',
    );

    element.querySelector<HTMLButtonElement>('[data-testid="report-status-overdue"]')!.click();
    expect(api.run).toHaveBeenLastCalledWith(
      'checklist-progress',
      expect.objectContaining({ statuses: ['in_progress', 'overdue'] }),
    );
  });

  it('offers joiners & leavers only with the core HR module', async () => {
    modules = ['time_attendance', 'leave'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('joiners-leavers');
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('employee-directory');
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('checklist-progress');
  });

  it('offers leave balance only with the leave module', async () => {
    modules = ['time_attendance'];
    await setup();
    expect(component['reportOptions'].map((o) => o.value)).not.toContain('leave-balance');
  });
});
