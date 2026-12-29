import { SummaryCardModel, SummaryChip, SummaryRankRow } from '../models/summary-card.model';
import {
  TeamAttendanceEmployeeRow,
  TeamAttendanceSummaryResponse,
} from '../models/team-attendance.model';
import { summaryDelta } from './summary-card-format.util';
import { departmentsWorstFirst } from './team-attendance-format.util';
import { WIDGET } from '../../../shared/utils/widget-palette';

/** The most rows a card lists (the popup has the rest). */
export const SUMMARY_CARD_ROWS = 3;

const TONE = {
  rate: WIDGET.shade1,
  departments: WIDGET.shade2,
  attention: WIDGET.shade3,
  leave: WIDGET.shade2b,
} as const;
const CHIP = { late: WIDGET.shade3, absent: WIDGET.maroon, leave: WIDGET.shade2 } as const;
/** Every colour these cards use, for the colour guard spec. */
export const TEAM_ATTENDANCE_CARD_COLORS = { ...TONE, ...CHIP } as const;
/** A department under this rate gets the shade-3 (old amber) tone. */
const DEPARTMENT_WARN_RATE = 90;

const pct = (rate: number | null): string => (rate === null ? '—' : `${rate}%`);

/** The attention ranking as fetched with sort 'attention' (null while loading). */
export interface AttentionRows {
  readonly rows: readonly TeamAttendanceEmployeeRow[] | null;
  readonly error: boolean;
}

function attentionRow(row: TeamAttendanceEmployeeRow): SummaryRankRow | null {
  const n = { late: 0, absent: 0, leave: 0 };
  for (const day of row.days) {
    if (day.bucket === 'late' || day.bucket === 'absent' || day.bucket === 'leave')
      n[day.bucket] += 1;
  }
  const chips: SummaryChip[] = (['late', 'absent', 'leave'] as const)
    .filter((k) => n[k] > 0)
    .map((k) => ({ text: `${n[k]} ${k === 'leave' ? 'time off' : k}`, tone: CHIP[k] }));
  return chips.length
    ? { id: row.employeeId, name: row.name, avatarFileId: row.avatarFileId, chips }
    : null;
}

/**
 * Team attendance's summary cards (design 2026-11-07), each from the popup section it summarises: the period
 * rate (Daily attendance), departments (By department), who needs attention (Employee ranking, fetched with
 * sort 'attention') and who is on leave today (the KPI row).
 */
export function teamAttendanceSummaryCards(
  data: TeamAttendanceSummaryResponse,
  attention: AttentionRows,
): SummaryCardModel[] {
  const ranked = (attention.rows ?? [])
    .map(attentionRow)
    .filter((r): r is SummaryRankRow => r !== null);
  const leave = data.todayPreview.filter((p) => p.bucket === 'leave').slice(0, SUMMARY_CARD_ROWS);
  return [
    {
      id: 'att-rate',
      title: 'Attendance rate',
      icon: 'calendar-check',
      tone: TONE.rate,
      section: 'trend',
      state: 'ready',
      body: {
        kind: 'spark',
        figure: pct(data.periodRate),
        delta: summaryDelta(
          data.deltaPp,
          'pp',
          true,
          data.mode === 'week' ? 'vs last week' : 'vs last month',
        ),
        points: data.trend.map((p) => p.rate),
      },
    },
    {
      id: 'att-departments',
      title: 'By department',
      icon: 'building',
      tone: TONE.departments,
      section: 'departments',
      state: 'ready',
      body: {
        kind: 'hbars',
        headline: `Overall ${pct(data.periodRate)}`,
        rows: departmentsWorstFirst(data.departmentRates)
          .slice(0, SUMMARY_CARD_ROWS)
          .map((d) => ({
            label: d.name,
            percent: d.rate,
            tone: d.rate !== null && d.rate < DEPARTMENT_WARN_RATE ? CHIP.late : TONE.departments,
          })),
      },
    },
    {
      id: 'att-attention',
      title: 'Needs attention',
      icon: 'alert-circle',
      tone: TONE.attention,
      section: 'ranking',
      state: attention.rows !== null ? 'ready' : attention.error ? 'error' : 'loading',
      body:
        attention.rows !== null
          ? {
              kind: 'rank',
              count: null,
              countLabel: '',
              rows: ranked.slice(0, SUMMARY_CARD_ROWS),
              empty: 'No one needs attention',
            }
          : null,
    },
    {
      id: 'att-leave',
      title: 'On time off today',
      icon: 'plane',
      tone: TONE.leave,
      section: 'summary',
      state: 'ready',
      body: {
        kind: 'people',
        count: String(data.todayCounts.onLeave),
        countLabel: data.todayCounts.onLeave === 1 ? 'person' : 'people',
        rows: leave.map((p) => ({
          id: p.employeeId,
          name: p.name,
          avatarFileId: p.avatarFileId,
          chip: p.department ?? 'On time off',
        })),
        empty: 'No one on time off',
      },
    },
  ];
}

/** "2 Dec" for a yyyy-MM-dd date. */
function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** One decimal, without a trailing ".0". */
const oneDecimal = (n: number): string => String(Number(n.toFixed(1)));

/**
 * The period's details as a second, shorter row of cards, for a tall card that has room for them but not for the
 * ranking. All from the summary response's trend (each a view of the popup's Daily attendance section): late
 * arrivals a working day, absent days, and the best and worst day. The bars cover the days anyone was expected.
 */
export function teamAttendanceExtraCards(data: TeamAttendanceSummaryResponse): SummaryCardModel[] {
  const worked = data.trend.filter((p) => p.present + p.late + p.absent > 0);
  const lateTotal = worked.reduce((sum, p) => sum + p.late, 0);
  const absentTotal = worked.reduce((sum, p) => sum + p.absent, 0);
  const rated = data.trend.filter((p): p is typeof p & { rate: number } => p.rate !== null);
  const best = rated.reduce<(typeof rated)[number] | null>(
    (b, p) => (b === null || p.rate > b.rate ? p : b),
    null,
  );
  const worst = rated.reduce<(typeof rated)[number] | null>(
    (w, p) => (w === null || p.rate < w.rate ? p : w),
    null,
  );
  const dayRow = (label: string, p: (typeof rated)[number]) => ({
    label: `${label} · ${dayLabel(p.date)}`,
    percent: p.rate,
    tone: p.rate < DEPARTMENT_WARN_RATE ? CHIP.late : TONE.rate,
  });
  return [
    {
      id: 'att-late',
      title: 'Late arrivals',
      icon: 'clock',
      tone: TONE.attention,
      section: 'trend',
      state: 'ready',
      body: {
        kind: 'bars',
        figure: `${worked.length > 0 ? oneDecimal(lateTotal / worked.length) : '0'} a day`,
        delta: null,
        values: worked.map((p) => p.late),
      },
    },
    {
      id: 'att-absent',
      title: 'Absent days',
      icon: 'user-x',
      tone: TONE.departments,
      section: 'trend',
      state: 'ready',
      body: {
        kind: 'bars',
        figure: String(absentTotal),
        delta: null,
        values: worked.map((p) => p.absent),
      },
    },
    {
      id: 'att-days',
      title: 'Best and worst day',
      icon: 'calendar',
      tone: TONE.rate,
      section: 'trend',
      state: 'ready',
      body: {
        kind: 'hbars',
        headline: `Average ${pct(data.periodRate)}`,
        rows:
          best && worst && best !== worst
            ? [dayRow('Best', best), dayRow('Worst', worst)]
            : best
              ? [dayRow('Best', best)]
              : [],
      },
    },
  ];
}
