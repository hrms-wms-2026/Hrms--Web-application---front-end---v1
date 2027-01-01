import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ReportsApiService,
  fileNameFrom,
  joinersLeaversView,
  leaveApprovalsView,
  meetingAttendanceView,
  milestoneProgressView,
  taskDeliveryView,
} from './reports-api.service';
import { ReportFile, ReportView } from '../models/report.model';

describe('ReportsApiService', () => {
  let service: ReportsApiService;
  let http: HttpTestingController;
  const filters = {
    from: '2026-11-01',
    to: '2026-11-30',
    departmentId: null,
    projectId: null,
    leaveTypeId: null,
    search: '  ann ',
    statuses: [] as string[],
    includeDaysOff: false,
    year: 2026,
    negativeOnly: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReportsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the range and trimmed search, leaving out an empty department', () => {
    service.attendanceSummary(filters).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-summary'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('search')).toBe('ann');
    expect(req.request.params.has('departmentId')).toBe(false);
    req.flush({});
  });

  it('downloads the export as a blob with the server file name', () => {
    let file: ReportFile | undefined;
    service
      .exportReport(
        'attendance-summary',
        { ...filters, departmentId: 'd1', projectId: 'p1' },
        'csv',
        ['employeeNumber', 'name', 'absentDays'],
      )
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-summary/export'));
    expect(req.request.params.get('format')).toBe('csv');
    expect(req.request.params.getAll('columns')).toEqual(['employeeNumber', 'name', 'absentDays']);
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.params.has('projectId')).toBe(false);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['a,b']), {
      headers: {
        'Content-Disposition':
          "attachment; filename=attendance-summary-x.csv; filename*=UTF-8''x.csv",
      },
    });
    expect(file?.fileName).toBe('attendance-summary-x.csv');
  });

  it('asks for a capped timesheet preview with the project filter', () => {
    service.timesheet({ ...filters, projectId: 'p1' }).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/timesheet'));
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.get('previewLimit')).toBe('500');
    req.flush({});
  });

  it('asks for attendance alerts with the range, chips as states= and a preview cap', () => {
    let view: ReportView | undefined;
    service
      .run('attendance-alerts', {
        ...filters,
        departmentId: 'd1',
        statuses: ['open', 'with_deduction'],
        projectId: 'p1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-alerts'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.params.getAll('states')).toEqual(['open', 'with_deduction']);
    expect(req.request.params.get('previewLimit')).toBe('500');
    for (const name of ['statuses', 'projectId']) {
      expect(req.request.params.has(name)).toBe(false);
    }
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      timezone: 'Asia/Kolkata',
      rows: [],
      totalCount: 120,
      departments: [],
      totals: {
        alerts: 120,
        employees: 30,
        open: 35,
        excused: 40,
        confirmed: 40,
        convertedToLeave: 5,
        deductedHours: 18.5,
      },
      generatedAt: '2026-11-30T10:00:00Z',
    });
    expect(view?.totalCount).toBe(120);
    expect(view?.totals).toEqual({ deductedHours: 18.5 });
    expect(view?.summary).toBe('120 alerts · 35 open · 18.50 h time off deducted');
  });

  it('exports attendance alerts with the range and its chips', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport('attendance-alerts', { ...filters, statuses: ['excused'] }, 'xlsx', ['issue'])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-alerts/export'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.getAll('states')).toEqual(['excused']);
    expect(req.request.params.getAll('columns')).toEqual(['issue']);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('attendance-alerts-2026-11-01-to-2026-11-30.xlsx');
  });

  it('asks for meeting attendance with the range, chips as outcomes= and a preview cap', () => {
    let view: ReportView | undefined;
    service
      .run('meeting-attendance', {
        ...filters,
        departmentId: 'd1',
        statuses: ['joined', 'late_or_left_early'],
        projectId: 'p1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/meeting-attendance'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.params.getAll('outcomes')).toEqual(['joined', 'late_or_left_early']);
    expect(req.request.params.get('previewLimit')).toBe('500');
    for (const name of ['statuses', 'projectId']) {
      expect(req.request.params.has(name)).toBe(false);
    }
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      timezone: 'Asia/Kolkata',
      rows: [],
      totalCount: 140,
      departments: [],
      totals: {
        rows: 140,
        employees: 12,
        meetings: 84,
        joined: 120,
        noJoinRecorded: 9,
        unknown: 6,
        notTracked: 5,
        averageAttendedPercent: 71.25,
      },
      generatedAt: '2026-11-30T10:00:00Z',
    });
    expect(view?.totalCount).toBe(140);
    expect(view?.totals).toEqual({});
    expect(view?.summary).toBe('84 meetings · 9 missed · 71.3% average attended');
  });

  it('leaves the average out of the meeting attendance summary when no attendance is known', () => {
    let view: ReportView | undefined;
    service.run('meeting-attendance', filters).subscribe((v) => (view = v));
    http
      .expectOne((r) => r.url.endsWith('/reports/meeting-attendance'))
      .flush({
        from: '2026-11-01',
        to: '2026-11-30',
        timezone: 'UTC',
        rows: [],
        totalCount: 1,
        departments: [],
        totals: {
          rows: 1,
          employees: 1,
          meetings: 1,
          joined: 0,
          noJoinRecorded: 0,
          unknown: 0,
          notTracked: 1,
          averageAttendedPercent: null,
        },
        generatedAt: '2026-11-30T10:00:00Z',
      });
    expect(view?.summary).toBe('1 meeting · 0 missed');
  });

  it('exports meeting attendance with the range and its chips', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport('meeting-attendance', { ...filters, statuses: ['no_join_recorded'] }, 'csv', [
        'meeting',
      ])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/meeting-attendance/export'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.getAll('outcomes')).toEqual(['no_join_recorded']);
    expect(req.request.params.getAll('columns')).toEqual(['meeting']);
    expect(req.request.params.get('format')).toBe('csv');
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('meeting-attendance-2026-11-01-to-2026-11-30.csv');
  });

  it('asks for milestone progress with the range, project, chips as statuses= and no department', () => {
    let view: ReportView | undefined;
    service
      .run('milestone-progress', {
        ...filters,
        departmentId: 'd1',
        projectId: 'p1',
        statuses: ['active', 'running_late'],
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/milestone-progress'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.getAll('statuses')).toEqual(['active', 'running_late']);
    expect(req.request.params.get('previewLimit')).toBe('500');
    expect(req.request.params.has('departmentId')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      timezone: 'Asia/Kolkata',
      rows: [],
      totalCount: 18,
      projects: [{ id: 'p1', name: 'Apollo' }],
      totals: {
        milestones: 18,
        draft: 2,
        active: 5,
        complete: 6,
        achieved: 5,
        runningLate: 3,
        tasksDone: 144,
        tasksTotal: 200,
        percentDone: 72,
        hoursLogged: 310.5,
      },
      generatedAt: '2026-11-30T10:00:00Z',
    });
    expect(view?.totalCount).toBe(18);
    expect(view?.projects).toEqual([{ id: 'p1', name: 'Apollo' }]);
    expect(view?.departments).toEqual([]);
    expect(view?.summary).toBe('18 milestones · 5 active · 3 running late · 72% of tasks done');
  });

  it('leaves the task share out of the milestone summary when there are no tasks', () => {
    let view: ReportView | undefined;
    service.run('milestone-progress', filters).subscribe((v) => (view = v));
    http
      .expectOne((r) => r.url.endsWith('/reports/milestone-progress'))
      .flush({
        from: '2026-11-01',
        to: '2026-11-30',
        timezone: 'UTC',
        rows: [],
        totalCount: 1,
        projects: [],
        totals: {
          milestones: 1,
          draft: 1,
          active: 0,
          complete: 0,
          achieved: 0,
          runningLate: 0,
          tasksDone: 0,
          tasksTotal: 0,
          percentDone: null,
          hoursLogged: 0,
        },
        generatedAt: '2026-11-30T10:00:00Z',
      });
    expect(view?.summary).toBe('1 milestone · 0 active · 0 running late');
  });

  it('exports milestone progress with the range, project and its chips', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport(
        'milestone-progress',
        { ...filters, departmentId: 'd1', projectId: 'p1', statuses: ['complete'] },
        'csv',
        ['delivery'],
      )
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/milestone-progress/export'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.getAll('statuses')).toEqual(['complete']);
    expect(req.request.params.getAll('columns')).toEqual(['delivery']);
    expect(req.request.params.get('format')).toBe('csv');
    expect(req.request.params.has('departmentId')).toBe(false);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('milestone-progress-2026-11-01-to-2026-11-30.csv');
  });

  it('asks for time off approvals with the range, time off type, chips as statuses= and a preview cap', () => {
    let view: ReportView | undefined;
    service
      .run('leave-approvals', {
        ...filters,
        leaveTypeId: 'lt1',
        statuses: ['pending', 'waiting_over_2_days'],
        projectId: 'p1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/leave-approvals'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('leaveTypeId')).toBe('lt1');
    expect(req.request.params.getAll('statuses')).toEqual(['pending', 'waiting_over_2_days']);
    expect(req.request.params.get('previewLimit')).toBe('500');
    expect(req.request.params.has('projectId')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      timezone: 'Asia/Kolkata',
      rows: [],
      totalCount: 64,
      departments: [],
      leaveTypes: [{ id: 'lt1', name: 'Annual' }],
      totals: {
        requests: 64,
        employees: 30,
        pending: 7,
        approved: 50,
        rejected: 4,
        cancelled: 3,
        averageHoursToDecide: 18.5,
        oldestWaitingDays: 6,
      },
      generatedAt: '2026-11-30T10:00:00Z',
    });
    expect(view?.totalCount).toBe(64);
    expect(view?.leaveTypes).toEqual([{ id: 'lt1', name: 'Annual' }]);
    expect(view?.summary).toBe(
      '64 requests · 7 pending · 18.5 h average to decide · oldest waiting 6 days',
    );
  });

  it('leaves the average and oldest wait out of the time off approvals summary when there are none', () => {
    let view: ReportView | undefined;
    service.run('leave-approvals', filters).subscribe((v) => (view = v));
    http
      .expectOne((r) => r.url.endsWith('/reports/leave-approvals'))
      .flush({
        from: '2026-11-01',
        to: '2026-11-30',
        timezone: 'UTC',
        rows: [],
        totalCount: 1,
        departments: [],
        leaveTypes: [],
        totals: {
          requests: 1,
          employees: 1,
          pending: 0,
          approved: 1,
          rejected: 0,
          cancelled: 0,
          averageHoursToDecide: null,
          oldestWaitingDays: null,
        },
        generatedAt: '2026-11-30T10:00:00Z',
      });
    expect(view?.summary).toBe('1 request · 0 pending');
  });

  it('exports time off approvals with the range, time off type and its chips', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport(
        'leave-approvals',
        { ...filters, leaveTypeId: 'lt1', statuses: ['rejected'] },
        'xlsx',
        ['approvers'],
      )
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/leave-approvals/export'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('leaveTypeId')).toBe('lt1');
    expect(req.request.params.getAll('statuses')).toEqual(['rejected']);
    expect(req.request.params.getAll('columns')).toEqual(['approvers']);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('time-off-approvals-2026-11-01-to-2026-11-30.xlsx');
  });

  it('asks for attendance corrections with the range, chips as statuses= and a preview cap', () => {
    let view: ReportView | undefined;
    service
      .run('attendance-corrections', {
        ...filters,
        departmentId: 'd1',
        statuses: ['pending', 'on_behalf'],
        projectId: 'p1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-corrections'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.params.get('search')).toBe('ann');
    expect(req.request.params.getAll('statuses')).toEqual(['pending', 'on_behalf']);
    expect(req.request.params.get('previewLimit')).toBe('500');
    expect(req.request.params.has('projectId')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      timezone: 'Asia/Kolkata',
      rows: [],
      totalCount: 42,
      departments: [],
      totals: {
        requests: 42,
        employees: 9,
        pending: 8,
        approved: 30,
        rejected: 3,
        cancelled: 1,
        paidMinutesChange: 390,
        paidHoursChange: 6.5,
      },
      generatedAt: '2026-11-30T10:00:00Z',
    });
    expect(view?.totalCount).toBe(42);
    expect(view?.totals).toEqual({ paidHoursChange: 6.5, paidMinutesChange: 390 });
    expect(view?.summary).toBe('42 corrections · 30 approved · 8 pending · +6.50 h paid time');
  });

  it('exports attendance corrections with the range and its chips', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport('attendance-corrections', { ...filters, statuses: ['approved'] }, 'csv', [
        'reason',
      ])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/attendance-corrections/export'));
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.getAll('statuses')).toEqual(['approved']);
    expect(req.request.params.getAll('columns')).toEqual(['reason']);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('attendance-corrections-2026-11-01-to-2026-11-30.csv');
  });

  it('exports the timesheet from its own endpoint', () => {
    service.exportReport('timesheet', { ...filters, projectId: 'p1' }, 'xlsx', []).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/timesheet/export'));
    expect(req.request.params.get('projectId')).toBe('p1');
    req.flush(new Blob(['x']));
  });

  it('sends register statuses and days off only for the daily register', () => {
    service
      .dailyRegister({ ...filters, statuses: ['late', 'absent'], includeDaysOff: true })
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/daily-register'));
    expect(req.request.params.getAll('statuses')).toEqual(['late', 'absent']);
    expect(req.request.params.get('includeDaysOff')).toBe('true');
    expect(req.request.params.get('previewLimit')).toBe('500');
    req.flush({});

    service.dailyRegister(filters).subscribe();
    const plain = http.expectOne((r) => r.url.endsWith('/reports/daily-register'));
    expect(plain.request.params.has('statuses')).toBe(false);
    expect(plain.request.params.has('includeDaysOff')).toBe(false);
    plain.flush({});

    service
      .exportReport('attendance-summary', { ...filters, statuses: ['late'] }, 'csv', [])
      .subscribe();
    const other = http.expectOne((r) => r.url.endsWith('/reports/attendance-summary/export'));
    expect(other.request.params.has('statuses')).toBe(false);
    other.flush(new Blob(['x']));
  });

  it('exports the daily register with its filters', () => {
    service
      .exportReport('daily-register', { ...filters, statuses: ['absent'] }, 'xlsx', ['date'])
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/daily-register/export'));
    expect(req.request.params.getAll('statuses')).toEqual(['absent']);
    expect(req.request.params.getAll('columns')).toEqual(['date']);
    req.flush(new Blob(['x']));
  });

  it('asks for a capped time off taken preview with time off type and statuses', () => {
    let view: ReportView | undefined;
    service
      .run('leave-taken', { ...filters, leaveTypeId: 't1', statuses: ['approved', 'pending'] })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/leave-taken'));
    expect(req.request.params.get('leaveTypeId')).toBe('t1');
    expect(req.request.params.getAll('statuses')).toEqual(['approved', 'pending']);
    expect(req.request.params.get('previewLimit')).toBe('500');
    expect(req.request.params.has('includeDaysOff')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      rows: [],
      totalRows: 7,
      departments: [],
      leaveTypes: [{ id: 't1', name: 'Annual leave' }],
      totals: {
        requests: 7,
        employees: 3,
        daysInRange: 9,
        paidHoursInRange: 64,
        unpaidHoursInRange: 8,
      },
      generatedAt: '2026-12-01T00:00:00Z',
    });
    expect(view?.totalCount).toBe(7);
    expect(view?.totals).toEqual({ daysInRange: 9, paidHoursInRange: 64, unpaidHoursInRange: 8 });
    expect(view?.leaveTypes).toEqual([{ id: 't1', name: 'Annual leave' }]);
  });

  it('exports time off taken with its filters only', () => {
    service
      .exportReport(
        'leave-taken',
        { ...filters, leaveTypeId: 't1', statuses: ['approved'] },
        'csv',
        ['leaveType'],
      )
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/leave-taken/export'));
    expect(req.request.params.get('leaveTypeId')).toBe('t1');
    expect(req.request.params.getAll('statuses')).toEqual(['approved']);
    expect(req.request.params.getAll('columns')).toEqual(['leaveType']);
    req.flush(new Blob(['x']));

    service
      .exportReport('attendance-summary', { ...filters, leaveTypeId: 't1' }, 'csv', [])
      .subscribe();
    const other = http.expectOne((r) => r.url.endsWith('/reports/attendance-summary/export'));
    expect(other.request.params.has('leaveTypeId')).toBe(false);
    other.flush(new Blob(['x']));
  });

  it("asks for the productivity summary without other reports' filters", () => {
    let view: ReportView | undefined;
    service
      .run('productivity', { ...filters, statuses: ['approved'], leaveTypeId: 't1' })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/productivity'));
    expect(req.request.params.get('search')).toBe('ann');
    expect(req.request.params.has('statuses')).toBe(false);
    expect(req.request.params.has('leaveTypeId')).toBe(false);
    expect(req.request.params.has('previewLimit')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      countedTo: '2026-11-09',
      rows: [],
      departments: [],
      totals: {
        employees: 4,
        daysWithData: 20,
        workedHours: 160,
        activeHours: 120,
        idleHours: 30,
        meetingHours: 10,
        focusHours: 60,
        workAppHours: 100,
        personalAppHours: 5,
        unknownAppHours: 15,
        activePercent: 80,
      },
      generatedAt: '2026-11-10T00:00:00Z',
    });
    expect(view?.totalCount).toBe(4);
    expect(view?.totals['activePercent']).toBe(80);
    expect(view?.totals['employees']).toBeUndefined();
  });

  it('exports the productivity summary from its own endpoint', () => {
    service.exportReport('productivity', filters, 'xlsx', ['activeHours']).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/productivity/export'));
    expect(req.request.params.getAll('columns')).toEqual(['activeHours']);
    expect(req.request.params.get('format')).toBe('xlsx');
    req.flush(new Blob(['x']));
  });

  it('asks for overtime with the chips as hours=, and no other filters', () => {
    let view: ReportView | undefined;
    service
      .run('overtime', { ...filters, statuses: ['overtime', 'short'], leaveTypeId: 't1' })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/overtime'));
    expect(req.request.params.getAll('hours')).toEqual(['overtime', 'short']);
    expect(req.request.params.has('statuses')).toBe(false);
    expect(req.request.params.has('leaveTypeId')).toBe(false);
    expect(req.request.params.has('previewLimit')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      rows: [],
      departments: [],
      totals: {
        employees: 3,
        requiredHours: 24,
        workedHours: 26,
        overtimeHours: 3,
        shortHours: 1,
        netHours: 2,
        overtimeDays: 2,
        shortDays: 1,
        daysOffWorkedHours: 0,
        absentDays: 0,
        leaveDays: 1,
        missingClockOutDays: 0,
      },
      generatedAt: '2026-11-10T00:00:00Z',
    });
    expect(view?.totalCount).toBe(3);
    expect(view?.totals['overtimeHours']).toBe(3);
    expect(view?.totals['employees']).toBeUndefined();
  });

  it('exports overtime with its chips', () => {
    service
      .exportReport('overtime', { ...filters, statuses: ['short'] }, 'csv', ['shortHours'])
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/overtime/export'));
    expect(req.request.params.getAll('hours')).toEqual(['short']);
    expect(req.request.params.getAll('columns')).toEqual(['shortHours']);
    expect(req.request.params.has('statuses')).toBe(false);
    req.flush(new Blob(['x']));
  });

  it('asks for joiners & leavers with the chips as movements=', () => {
    let view: ReportView | undefined;
    service
      .run('joiners-leavers', { ...filters, statuses: ['left'], leaveTypeId: 't1' })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/joiners-leavers'));
    expect(req.request.params.getAll('movements')).toEqual(['left']);
    expect(req.request.params.has('statuses')).toBe(false);
    expect(req.request.params.has('leaveTypeId')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      formerStaffIncluded: false,
      rows: [],
      departments: [],
      totals: {
        rows: 3,
        joined: 3,
        left: 0,
        leaving: 0,
        netChange: 3,
        startHeadcount: null,
        endHeadcount: null,
        turnoverPercent: null,
      },
      generatedAt: '2026-11-10T00:00:00Z',
    });
    expect(view?.totalCount).toBe(3);
    expect(view?.summary).toContain('3 joined.');
    expect(view?.summary).toContain('shown only to those who see the whole company');
  });

  it('asks for project hours with the project filter and the chips as budget=', () => {
    let view: ReportView | undefined;
    service
      .run('project-hours', {
        ...filters,
        projectId: 'p1',
        statuses: ['over', 'none'],
        leaveTypeId: 't1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/project-hours'));
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.getAll('budget')).toEqual(['over', 'none']);
    expect(req.request.params.has('statuses')).toBe(false);
    expect(req.request.params.has('leaveTypeId')).toBe(false);
    req.flush({
      from: '2026-11-01',
      to: '2026-11-30',
      rows: [],
      departments: [],
      projects: [{ id: 'p1', name: 'Payroll revamp' }],
      totals: {
        tasks: 3,
        estimatedHours: 10,
        loggedHours: 4,
        totalLoggedHours: 12,
        overEstimate: 1,
        withinEstimate: 1,
        noEstimate: 1,
      },
      generatedAt: '2026-11-10T00:00:00Z',
    });
    expect(view?.totalCount).toBe(3);
    expect(view?.projects).toEqual([{ id: 'p1', name: 'Payroll revamp' }]);
    expect(view?.totals).toEqual({ estimatedHours: 10, loggedHours: 4, totalLoggedHours: 12 });
    expect(view?.summary).toBe('1 over estimate · 1 within estimate · 1 with no estimate');
  });

  it('exports project hours with its project and chips', () => {
    service
      .exportReport('project-hours', { ...filters, projectId: 'p1', statuses: ['over'] }, 'csv', [])
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/project-hours/export'));
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.getAll('budget')).toEqual(['over']);
    expect(req.request.params.get('format')).toBe('csv');
    req.flush(new Blob(['x']));
  });

  it('asks for the employee directory without a date range, chips as employmentTypes=', () => {
    let view: ReportView | undefined;
    service
      .run('employee-directory', {
        ...filters,
        departmentId: 'd1',
        search: ' ann ',
        statuses: ['contract', 'intern'],
        projectId: 'p1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/employee-directory'));
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.params.get('search')).toBe('ann');
    expect(req.request.params.getAll('employmentTypes')).toEqual(['contract', 'intern']);
    for (const name of ['from', 'to', 'statuses', 'projectId']) {
      expect(req.request.params.has(name)).toBe(false);
    }
    req.flush({
      asOf: '2026-12-11',
      rows: [],
      departments: [{ id: 'd1', name: 'Engineering' }],
      totals: { employees: 12, departments: 1, recentJoiners: 2 },
      generatedAt: '2026-12-11T10:00:00Z',
    });
    expect(view?.from).toBe('2026-12-11');
    expect(view?.to).toBe('2026-12-11');
    expect(view?.totalCount).toBe(12);
    expect(view?.departments).toEqual([{ id: 'd1', name: 'Engineering' }]);
    expect(view?.summary).toBe('1 department · 2 joined in the last 90 days');
  });

  it('exports the employee directory with its chips and no date range', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport('employee-directory', { ...filters, statuses: ['full_time'] }, 'csv', [
        'hireDate',
      ])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/employee-directory/export'));
    expect(req.request.params.getAll('employmentTypes')).toEqual(['full_time']);
    expect(req.request.params.getAll('columns')).toEqual(['hireDate']);
    expect(req.request.params.get('format')).toBe('csv');
    expect(req.request.params.has('from')).toBe(false);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('employee-directory.csv');
  });

  it('asks for task delivery with the project filter and the chips as show=', () => {
    let view: ReportView | undefined;
    service
      .run('task-delivery', {
        ...filters,
        projectId: 'p1',
        statuses: ['overdue'],
        leaveTypeId: 't1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/task-delivery'));
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.getAll('show')).toEqual(['overdue']);
    expect(req.request.params.has('statuses')).toBe(false);
    expect(req.request.params.has('leaveTypeId')).toBe(false);
    req.flush({
      from: '2026-12-01',
      to: '2026-12-10',
      rows: [],
      departments: [],
      projects: [{ id: 'p1', name: 'Payroll revamp' }],
      totals: {
        employees: 4,
        completed: 12,
        onTime: 9,
        late: 3,
        noDueDate: 0,
        onTimePercent: 75,
        averageDaysLate: 2,
        openTasks: 7,
        overdueNow: 2,
        storyPoints: 20,
      },
      generatedAt: '2026-12-12T10:00:00Z',
    });
    expect(view?.totalCount).toBe(4);
    expect(view?.projects).toEqual([{ id: 'p1', name: 'Payroll revamp' }]);
    expect(view?.totals['completed']).toBe(12);
    expect(view?.summary).toBe('12 completed · 75% on time · 2 overdue now');
  });

  it('exports task delivery with its project and chips', () => {
    service
      .exportReport('task-delivery', { ...filters, projectId: 'p1', statuses: ['late'] }, 'xlsx', [
        'late',
      ])
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/task-delivery/export'));
    expect(req.request.params.get('projectId')).toBe('p1');
    expect(req.request.params.getAll('show')).toEqual(['late']);
    expect(req.request.params.getAll('columns')).toEqual(['late']);
    req.flush(new Blob(['x']));
  });

  it('asks for checklist progress without a date range, chips as states=', () => {
    let view: ReportView | undefined;
    service
      .run('checklist-progress', {
        ...filters,
        departmentId: 'd1',
        statuses: ['in_progress', 'overdue'],
        projectId: 'p1',
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/checklist-progress'));
    expect(req.request.params.get('departmentId')).toBe('d1');
    expect(req.request.params.getAll('states')).toEqual(['in_progress', 'overdue']);
    for (const name of ['from', 'to', 'statuses', 'projectId']) {
      expect(req.request.params.has(name)).toBe(false);
    }
    req.flush({
      asOf: '2026-12-14',
      offboardingIncluded: true,
      rows: [],
      departments: [],
      totals: {
        rows: 5,
        onboarding: 4,
        offboarding: 1,
        inProgress: 3,
        finished: 2,
        openTasks: 9,
        overdueTasks: 1,
      },
      generatedAt: '2026-12-14T10:00:00Z',
    });
    expect(view?.from).toBe('2026-12-14');
    expect(view?.totalCount).toBe(5);
    expect(view?.summary).toBe('4 onboarding · 1 offboarding · 1 overdue task');
  });

  it('leaves offboarding out of the checklist summary when it is not shown', () => {
    let view: ReportView | undefined;
    service.run('checklist-progress', filters).subscribe((v) => (view = v));
    http
      .expectOne((r) => r.url.endsWith('/reports/checklist-progress'))
      .flush({
        asOf: '2026-12-14',
        offboardingIncluded: false,
        rows: [],
        departments: [],
        totals: {
          rows: 2,
          onboarding: 2,
          offboarding: 0,
          inProgress: 2,
          finished: 0,
          openTasks: 4,
          overdueTasks: 3,
        },
        generatedAt: '2026-12-14T10:00:00Z',
      });
    expect(view?.summary).toBe('2 onboarding · 3 overdue tasks');
  });

  it('exports checklist progress with its chips and no date range', () => {
    let file: { fileName: string } | undefined;
    service
      .exportReport('checklist-progress', { ...filters, statuses: ['finished'] }, 'xlsx', [
        'overdue',
      ])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/checklist-progress/export'));
    expect(req.request.params.getAll('states')).toEqual(['finished']);
    expect(req.request.params.getAll('columns')).toEqual(['overdue']);
    expect(req.request.params.has('from')).toBe(false);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('checklist-progress.xlsx');
  });

  it('exports joiners & leavers with its chips', () => {
    service
      .exportReport('joiners-leavers', { ...filters, statuses: ['joined'] }, 'xlsx', ['reason'])
      .subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/reports/joiners-leavers/export'));
    expect(req.request.params.getAll('movements')).toEqual(['joined']);
    expect(req.request.params.getAll('columns')).toEqual(['reason']);
    req.flush(new Blob(['x']));
  });

  it('falls back to a built file name when the header is hidden', () => {
    expect(fileNameFrom(null)).toBeNull();
    expect(fileNameFrom('attachment; filename="a b.xlsx"')).toBe('a b.xlsx');
  });

  it('asks for a capped time off balance preview by year, without the date range', () => {
    let view: ReportView | undefined;
    service
      .run('leave-balance', {
        ...filters,
        leaveTypeId: 't1',
        negativeOnly: true,
        statuses: ['approved'],
      })
      .subscribe((v) => (view = v));
    const req = http.expectOne((r) => r.url.endsWith('/reports/leave-balance'));
    expect(req.request.params.get('year')).toBe('2026');
    expect(req.request.params.get('leaveTypeId')).toBe('t1');
    expect(req.request.params.get('negativeOnly')).toBe('true');
    expect(req.request.params.get('search')).toBe('ann');
    expect(req.request.params.get('previewLimit')).toBe('500');
    expect(req.request.params.has('from')).toBe(false);
    expect(req.request.params.has('statuses')).toBe(false);
    req.flush({
      year: 2026,
      rows: [],
      totalRows: 3,
      departments: [],
      leaveTypes: [{ id: 't1', name: 'Annual leave' }],
      totals: {
        rows: 3,
        employees: 2,
        entitledHours: 280,
        carriedForwardHours: 16,
        usedHours: 104,
        pendingHours: 8,
        remainingHours: 184,
        negativeRows: 1,
      },
      generatedAt: '2026-12-01T00:00:00Z',
    });
    expect(view?.from).toBe('2026-01-01');
    expect(view?.to).toBe('2026-12-31');
    expect(view?.totalCount).toBe(3);
    expect(view?.totals).toEqual({
      entitledHours: 280,
      carriedForwardHours: 16,
      usedHours: 104,
      pendingHours: 8,
      remainingHours: 184,
    });
  });

  it('exports time off balance by year with its own file name fallback', () => {
    let file: ReportFile | undefined;
    service
      .exportReport('leave-balance', filters, 'xlsx', ['remainingHours'])
      .subscribe((f) => (file = f));
    const req = http.expectOne((r) => r.url.endsWith('/reports/leave-balance/export'));
    expect(req.request.params.get('year')).toBe('2026');
    expect(req.request.params.has('negativeOnly')).toBe(false);
    expect(req.request.params.has('from')).toBe(false);
    expect(req.request.params.getAll('columns')).toEqual(['remainingHours']);
    req.flush(new Blob(['x']));
    expect(file?.fileName).toBe('time-off-balance-2026.xlsx');
  });
});

// Improvements task 10 (DEC-070): the API leaves null properties out, so a
// summary must read a missing totals field the same as null.
describe('report summaries with missing totals fields', () => {
  const base = { from: '2026-12-01', to: '2026-12-10', rows: [], departments: [], projects: [] };

  it('task delivery leaves out the on-time share', () => {
    const view = taskDeliveryView({
      ...base,
      totals: { employees: 1, completed: 2, overdueNow: 1 },
    } as never);
    expect(view.summary).toBe('2 completed · 1 overdue now');
  });

  it('joiners & leavers leaves out headcount and turnover', () => {
    const view = joinersLeaversView({
      ...base,
      formerStaffIncluded: true,
      totals: { rows: 1, joined: 1, left: 0, leaving: 0, netChange: 1 },
    } as never);
    expect(view.summary).toBe('1 joined · 0 left · 0 leaving · net +1');
  });

  it('milestone progress leaves out the tasks-done share', () => {
    const view = milestoneProgressView({
      ...base,
      totalCount: 1,
      totals: { milestones: 1, active: 1, runningLate: 0 },
    } as never);
    expect(view.summary).toBe('1 milestone · 1 active · 0 running late');
  });

  it('leave approvals leaves out decide time and oldest waiting', () => {
    const view = leaveApprovalsView({
      ...base,
      totalCount: 1,
      totals: { requests: 1, employees: 1, pending: 0 },
    } as never);
    expect(view.summary).toBe('1 request · 0 pending');
  });

  it('meeting attendance leaves out the average attended', () => {
    const view = meetingAttendanceView({
      ...base,
      totalCount: 1,
      totals: { meetings: 1, noJoinRecorded: 0 },
    } as never);
    expect(view.summary).toBe('1 meeting · 0 missed');
  });
});
