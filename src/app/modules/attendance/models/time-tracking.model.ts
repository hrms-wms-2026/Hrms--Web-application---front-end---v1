import { ShiftColour } from './shift.model';

export interface AllowedClockInMethods {
  web: boolean;
  desktopTray: boolean;
  biometric: boolean;
  photoRequired: boolean;
  locationRequired: boolean;
  allowedRadiusMeters: number | null;
}

export interface BreakInterval {
  startedAt: string;
  endedAt: string | null;
}

export interface AttendanceTodayResponse {
  employeeId: string;
  legalEntityId: string;
  workDate: string;
  timezone: string;
  scheduleStatus: string;
  policyStatus: string;
  isWorkingDay: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  scheduledStartTime: string | null;
  scheduledEndTime: string | null;
  /** The shift worked today; null on company or own hours. */
  shiftName?: string | null;
  shiftColour?: ShiftColour | null;
  requiredWorkMinutes: number | null;
  /** ISO weekdays (1 = Monday) of the employee's schedule today: their own hours, else the company's. */
  workingDays?: number[] | null;
  breakAllowanceMinutes: number | null;
  breakUsedMinutes: number;
  breakRemainingMinutes: number | null;
  breakState: string;
  breaks: BreakInterval[];
  expectedWorkMode: string | null;
  attendanceStatus: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  totalWorkedMinutes: number;
  attendanceSource: string | null;
  canClockIn: boolean;
  canClockOut: boolean;
  canStartBreak: boolean;
  canEndBreak: boolean;
  shouldHaveClockedIn: boolean;
  canViewCoveredEmployees: boolean;
  allowedClockInMethods: AllowedClockInMethods;
  messages: string[];
  attendanceStatusLabel?: string | null;
  attentionType?: string | null;
  attentionLabel?: string | null;
  attentionSeverity?: string | null;
  breakOverageMinutes?: number;
  isOverBreakAllowance?: boolean;
  attentionWorkDate?: string | null;
  /** An earlier work day's session that was never clocked out; resolved by a clock-out correction. */
  previousOpenSession?: AttendancePreviousOpenSession | null;
  /** False when the employee's work mode needs no clock-in. Missing means required. */
  clockInRequired?: boolean;
  /** Approved time off on the work date: clocking in during it asks first. */
  timeOff?: AttendanceTodayTimeOff[] | null;
}

export interface AttendanceTodayTimeOff {
  startAt: string;
  endAt: string;
  /** Covers the scheduled start, so clocking in early that day is also working on the time off. */
  coversDayStart: boolean;
}

export interface AttendancePreviousOpenSession {
  workDate: string;
  clockInAt: string;
  /** A clock-out correction for it has been submitted and waits for approval. */
  correctionPending: boolean;
}

export interface AttendanceHistoryEmployee {
  employeeId: string;
  displayName: string;
  employeeNumber: string;
  position: string | null;
  department: string | null;
  avatarFileId: string | null;
}

export interface AttendanceHistoryRow {
  attendanceRecordId: string;
  workDate: string;
  employee: AttendanceHistoryEmployee | null;
  clockInAt: string | null;
  clockOutAt: string | null;
  isActive: boolean;
  breakMinutes: number;
  totalWorkedMinutes: number;
  expectedWorkMode: string | null;
  attendanceSource: string | null;
  status: string;
  canViewDetails: boolean;
  canRequestCorrection: boolean;
  canRequestWorkAreaChange: boolean;
  canCorrect: boolean;
  statusLabel?: string | null;
  attentionType?: string | null;
  attentionLabel?: string | null;
  attentionSeverity?: string | null;
  breakOverageMinutes?: number;
  isOverBreakAllowance?: boolean;
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  requiredWorkMinutes?: number | null;
}

export interface AttendanceMonthlySummaryResponse {
  workingDays: number;
  daysPresent: number;
  lateArrivals: number;
  earlyDepartures: number;
  missingClockOuts: number;
}

export interface TimelineEvent {
  eventType: 'ClockIn' | 'ClockOut' | 'BreakStart' | 'BreakEnd';
  timestamp: string;
  source: string;
}

export interface ActivityAppUsage {
  appName: string;
  totalSeconds: number;
  category: string;
}

export interface ActivityDailySummary {
  totalActiveMinutes: number;
  totalIdleMinutes: number;
  totalMeetingMinutes: number;
  activePercentage: number;
  activityScore: number;
  dataCoveragePercentage: number;
  topApps: ActivityAppUsage[];
}

export interface CheckInLocation {
  id: string;
  checkedInAt: string;
  latitude: number | null;
  longitude: number | null;
  locationAccuracy: number | null;
  locationAddress: string | null;
}

/** One captured frame from GET /api/v1/monitoring/daily-report. */
export interface DayScreenshot {
  id: string;
  capturedAt: string;
  evidenceType: string;
  triggerType: string;
  url: string | null;
}

export interface EmployeeDailyReport {
  employeeId: string;
  date: string;
  screenshots: DayScreenshot[];
}

export interface ActivityCheck {
  id: string;
  promptedAt: string;
  outcome: string;
  url: string | null;
}

export interface AttendanceDayDetail {
  summary: AttendanceHistoryRow;
  timelineEvents: TimelineEvent[];
  dailyActivity: ActivityDailySummary | null;
  checkIns: CheckInLocation[];
  screenshots?: DayScreenshot[];
  activityChecks?: ActivityCheck[];
}

export interface ClockInRequest {
  source: 'web';
}

export interface TimeTrackingRange {
  from: string;
  to: string;
}

export interface PagedResultDto<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
}
