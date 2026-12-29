/** GET work/my-weekly-progress (Weekly Work Progress widget). Minutes are whole minutes; percentages have one decimal. */
export type WeeklyProgressStatus = 'ahead' | 'on_track' | 'behind' | 'no_target';

export interface WeekDayProgress {
  /** yyyy-MM-dd in the employee's zone. */
  date: string;
  isExpected: boolean;
  isHoliday: boolean;
  leaveMinutes: number;
  expectedMinutes: number;
  scheduledMinutes: number;
  workedMinutes: number;
  attendanceMinutes: number;
}

export interface WeekProgress {
  expectedMinutes: number;
  expectedToDateMinutes: number;
  scheduledTaskMinutes: number;
  scheduledMeetingMinutes: number;
  scheduledMinutes: number;
  loggedTaskMinutes: number;
  creditedMeetingMinutes: number;
  /** Logged task minutes + credited meeting minutes (attendance is not part of it). */
  workedMinutes: number;
  attendanceMinutes: number;
  remainingMinutes: number;
  progressPercent: number;
  planningCoveragePercent: number;
  /** Null when nothing was scheduled on the days so far. */
  scheduleAdherencePercent: number | null;
  status: WeeklyProgressStatus;
  /** Monday to Sunday. */
  days: WeekDayProgress[];
}

/** Estimated hours of the week's tasks by status category: a separate metric from worked hours. */
export interface WeekTaskWeights {
  completedHours: number;
  inProgressHours: number;
  notStartedHours: number;
  unestimatedCount: number;
}

/**
 * The caller's legal entity working schedule (Settings > Legal entity > General). The card draws its day columns and
 * hour axis from it, never from fixed values.
 */
export interface WeeklyWorkSchedule {
  /** False when the legal entity has no work start/end times (or the break fills the window): no daily target. */
  configured: boolean;
  /** Work end - work start - break, in minutes; 0 when not configured. */
  dailyMinutes: number;
  breakMinutes: number;
  /** 1 = Monday .. 7 = Sunday. */
  firstDayOfWeek: number;
  /** The standard working days (1 = Monday .. 7 = Sunday) in week order from firstDayOfWeek. */
  workingDays: number[];
}

export interface WeeklyWorkProgressResponse {
  weekStart: string;
  weekEnd: string;
  today: string;
  timezone: string;
  /** When false the planner is switched off: scheduled figures are hidden, not shown as 0. */
  plannerEnabled: boolean;
  thisWeek: WeekProgress;
  lastWeek: WeekProgress;
  tasks: WeekTaskWeights;
  /** Missing only from a response cached before the field existed: the card then leaves its day chart out. */
  schedule?: WeeklyWorkSchedule;
}
