import {
  DASHBOARD_DONUT_LEGEND_ROW_PX,
  DASHBOARD_DONUT_PX,
} from '../../../shared/ui/charts/utils/dashboard-donut.util';

/** How the Team attendance card lays itself out at its rendered size. The detail dialog is the popup. */
export type TeamAttendanceView = 'mini' | 'xs' | 'standard';

/**
 * Size thresholds in CSS pixels, measured on the card host. The grid uses 96px rows with a 12px gap
 * (2 rows = 204px, 3 = 312, 4 = 420, 5 = 528, 6 = 636), and a column is about 97px wide at 1440px and 140px at 1920px.
 */
export const TEAM_ATTENDANCE_BREAKPOINTS = {
  /** Below this height (between 2 and 3 rows) only the mini view fits: the shared summary strip. */
  minHeight: 260,
  /** Below this width there is no room for the donut beside today's rate, so a card with height
   * shows the xs view: the donut over the rate, like Team Progress at the same size. */
  xsWidth: 330,
} as const;

/** How far past a threshold the size must move before the view changes back. */
export const TEAM_ATTENDANCE_HYSTERESIS = 20;

export function classifyTeamAttendanceSize(width: number, height: number): TeamAttendanceView {
  const b = TEAM_ATTENDANCE_BREAKPOINTS;
  if (height < b.minHeight) return 'mini';
  return width < b.xsWidth ? 'xs' : 'standard';
}

/** The view for a rendered size, keeping the previous one while the size is within the hysteresis band of it.
 * A zero size (not laid out yet, or hidden) keeps the previous view, or 'standard'. */
export function resolveTeamAttendanceView(
  width: number,
  height: number,
  previous: TeamAttendanceView | null = null,
): TeamAttendanceView {
  if (!(width > 0) || !(height > 0)) return previous ?? 'standard';
  const next = classifyTeamAttendanceSize(width, height);
  if (!previous || next === previous) return next;
  const h = TEAM_ATTENDANCE_HYSTERESIS;
  for (const dw of [-h, 0, h]) {
    for (const dh of [-h, 0, h]) {
      if (classifyTeamAttendanceSize(width + dw, height + dh) === previous) return previous;
    }
  }
  return next;
}

/** Card padding plus its title header: the host size minus this is the body. */
export const TEAM_ATTENDANCE_CARD_CHROME = { width: 32, height: 68 } as const;

/** Fixed heights the plan budgets with (they match the card's CSS). */
export const TEAM_ATTENDANCE_SECTION_PX = {
  gap: 12,
  /** The ‹ range › row of the standard view. */
  range: 24,
  /** The rate, caption and change under the legend (xs). */
  xsFigure: 72,
  /** The xs legend under the donut: four shared legend rows. */
  xsLegend: 4 * DASHBOARD_DONUT_LEGEND_ROW_PX,
  /** The xs legend in its wrapping form (statuses side by side): two 18px lines with 4px between (measured)... */
  xsWrapLegend: 40,
  /** ...or four lines, one status each, in a body narrower than XS_WRAP_TWO_LINES_WIDTH_PX. */
  xsWrapLegendNarrow: 84,
  /** The second, shorter row of summary cards (period details) under a short-enough card's ranking-less view. */
  extraRow: 124,
  /** One row of status tiles. */
  tileRow: 52,
  /** The trend panel: title and chart. */
  trend: 150,
  /** The ranking panel above its rows: top line and padding (11), heading (17) and the gap to the list (8), measured.
   * Budgeting less clipped the last row. */
  rankingHead: 36,
  /** One ranked employee. */
  rankingRow: 40,
} as const;

/** Body width from which the wrapped xs legend puts two statuses on a line (Present and Absent side by side). */
const XS_WRAP_TWO_LINES_WIDTH_PX = 240;
/** Body width from which the status tiles sit on one row (else two by two). */
const TILES_ONE_ROW_WIDTH_PX = 400;
/** Body width from which the standard view lists today's statuses beside the donut and rate. */
export const TEAM_ATTENDANCE_HERO_LEGEND_WIDTH_PX = 520;
/** Body width from which the trend chart sits in the same row, between the rate and the legend. */
const HERO_TREND_WIDTH_PX = 820;
/** Body width from which the header has room for the ‹ range › beside the title, the period select and the actions
 * (measured: title 159 + range 245 + select 72 + actions and gaps about 90). */
const HEAD_RANGE_WIDTH_PX = 580;
/** Body width from which one summary card fits in the hero row between the rate and the legend: donut 168 + rate 120
 * + legend 168 + card 180 + three 20px gaps. */
export const TEAM_ATTENDANCE_HERO_CARD_WIDTH_PX = 700;
/** The fewest ranked employees worth a panel. Two, so a band too short for three (a wide 5-row card under its
 * summary cards, a narrow card under its trend) still shows the top of the ranking instead of empty space. */
const MIN_RANKING_ROWS = 2;
/** The most ranked employees the card shows (the popup has the full list). */
export const TEAM_ATTENDANCE_MAX_RANKING_ROWS = 10;

/** The sections a view adds below the donut at a size. Each needs the one before it, so a taller card
 * shows the status tiles first, then the trend chart, then the employee ranking; the donut never moves. */
export interface TeamAttendancePlan {
  /** standard on a wide card: the trend chart sits beside the donut, rate and legend instead of below, and the
   * ‹ range › moves up into the card header. */
  heroTrend: boolean;
  /** standard: the ‹ range › sits in the card header instead of above the donut. Always on a wide card (heroTrend);
   * on a narrower one only when its header has room and the 36px it frees lets the next section fit. */
  headRange: boolean;
  /** standard, not wide: one summary card fills the hero row's gap between the rate and the legend. */
  heroCard: boolean;
  /** xs: the status legend right under the donut (where every widget puts its legend). */
  legend: boolean;
  /** xs: the legend wraps its statuses side by side (no room for one row each). */
  legendWrap: boolean;
  /** xs: today's rate, caption and change under the legend (or under the donut when the legend doesn't fit). */
  figure: boolean;
  tiles: boolean;
  tileColumns: 2 | 4;
  trend: boolean;
  rankingRows: number;
  /** A second row of summary cards (the period's details) where the next section (the trend, or two ranked rows)
   * does not fit but the row does. */
  extraRow: boolean;
}

export const EMPTY_TEAM_ATTENDANCE_PLAN: TeamAttendancePlan = {
  heroTrend: false,
  headRange: false,
  heroCard: false,
  legend: false,
  legendWrap: false,
  figure: false,
  tiles: false,
  tileColumns: 4,
  trend: false,
  rankingRows: 0,
  extraRow: false,
};

/** The sections a plan adds under the hero, to compare two plans of one size. */
function sectionCount(plan: TeamAttendancePlan): number {
  return (
    (plan.legend ? 1 : 0) +
    (plan.figure ? 1 : 0) +
    (plan.tiles ? 1 : 0) +
    (plan.trend ? 1 : 0) +
    (plan.rankingRows > 0 ? 1 : 0) +
    (plan.extraRow ? 1 : 0)
  );
}

/** `rowPx` replaces the status tile row's height (one row, any width): a taller view's summary-cards row. */
export function planTeamAttendanceLayout(
  view: TeamAttendanceView,
  width: number,
  height: number,
  rowPx?: number,
): TeamAttendancePlan {
  if (view === 'mini' || !(width > 0) || !(height > 0)) return EMPTY_TEAM_ATTENDANCE_PLAN;
  const bodyWidth = width - TEAM_ATTENDANCE_CARD_CHROME.width;
  const heroTrend = view === 'standard' && bodyWidth >= HERO_TREND_WIDTH_PX;
  // A wide standard card (heroTrend) always shows the ‹ range › in its header. A narrower one keeps it above the
  // donut unless moving it up (where the header has room) is what lets the next section fit: the status tiles at
  // 3 rows, the summary-cards row at 4. Otherwise the 36px would only become empty space at the bottom.
  if (view !== 'standard' || heroTrend)
    return planSections(view, bodyWidth, height, heroTrend, heroTrend, rowPx);
  const inBody = planSections(view, bodyWidth, height, false, false, rowPx);
  if (bodyWidth < HEAD_RANGE_WIDTH_PX) return inBody;
  const inHead = planSections(view, bodyWidth, height, false, true, rowPx);
  return sectionCount(inHead) > sectionCount(inBody) ? inHead : inBody;
}

function planSections(
  view: TeamAttendanceView,
  bodyWidth: number,
  height: number,
  heroTrend: boolean,
  headRange: boolean,
  rowPx?: number,
): TeamAttendancePlan {
  const s = TEAM_ATTENDANCE_SECTION_PX;
  // xs: the donut, then its legend (it stands in for the status tiles) like every widget at this size. With the
  // ‹ range › in the header the body starts with the donut.
  const base =
    view === 'xs' || headRange ? DASHBOARD_DONUT_PX : s.range + s.gap + DASHBOARD_DONUT_PX;
  let rest = height - TEAM_ATTENDANCE_CARD_CHROME.height - base;

  const tileColumns: 2 | 4 = bodyWidth >= TILES_ONE_ROW_WIDTH_PX ? 4 : 2;
  const tilesPx = s.gap + (rowPx ?? (tileColumns === 4 ? s.tileRow : s.tileRow * 2 + 8));
  // The hero row is as tall as the donut, so a summary card beside it costs no height.
  const heroCard =
    view === 'standard' && !heroTrend && bodyWidth >= TEAM_ATTENDANCE_HERO_CARD_WIDTH_PX;
  const plan: TeamAttendancePlan = {
    heroTrend,
    headRange,
    heroCard,
    legend: false,
    legendWrap: false,
    figure: false,
    tiles: false,
    tileColumns,
    trend: false,
    rankingRows: 0,
    extraRow: false,
  };
  if (view === 'xs') {
    if (rest >= s.gap + s.xsLegend) {
      plan.legend = true;
      rest -= s.gap + s.xsLegend;
    } else {
      // Too short for a row per status: the same key, its statuses side by side.
      const wrapPx =
        bodyWidth >= XS_WRAP_TWO_LINES_WIDTH_PX ? s.xsWrapLegend : s.xsWrapLegendNarrow;
      if (rest >= s.gap + wrapPx) {
        plan.legend = true;
        plan.legendWrap = true;
        rest -= s.gap + wrapPx;
      }
    }
    if (rest < s.gap + s.xsFigure) return plan;
    plan.figure = true;
    rest -= s.gap + s.xsFigure;
  } else {
    if (rest < tilesPx) return plan;
    plan.tiles = true;
    rest -= tilesPx;
  }

  // Beside the donut the trend costs no height; otherwise it comes before the ranking.
  // Short of the next section, a summary-cards view (rowPx) fills what is left with a second, shorter cards row.
  const extraRowFits = (): boolean =>
    view === 'standard' && rowPx !== undefined && rest >= s.gap + s.extraRow;
  if (!heroTrend) {
    if (rest < s.gap + s.trend) {
      plan.extraRow = extraRowFits();
      return plan;
    }
    plan.trend = true;
    rest -= s.gap + s.trend;
  }

  // The ranking comes before the extra row: two ranked rows (128px) fit wherever the row (136px) would, so a wide
  // 5-row card shows the top of the ranking under its summary cards. The extra row stays for the band under a
  // narrower card's summary cards that is too short for the trend (which the ranking needs first).
  const rows = Math.floor((rest - s.gap - s.rankingHead) / s.rankingRow);
  if (rows >= MIN_RANKING_ROWS) plan.rankingRows = Math.min(rows, TEAM_ATTENDANCE_MAX_RANKING_ROWS);
  else plan.extraRow = extraRowFits();
  return plan;
}
