import { describe, expect, it } from 'vitest';
import {
  classifyTeamAttendanceSize,
  planTeamAttendanceLayout,
  resolveTeamAttendanceView,
} from './team-attendance-layout.util';

/** Card host height for a number of grid rows (96px rows, 12px gaps). */
const rows = (n: number) => n * 96 + (n - 1) * 12;

describe('team attendance layout', () => {
  it.each([
    [350, 350, 'standard'],
    [760, 350, 'standard'],
    [760, 640, 'standard'],
    [1200, 800, 'standard'],
    [300, 640, 'xs'],
    [206, 420, 'xs'],
    [315, 312, 'xs'],
    [760, 240, 'mini'],
    [206, 204, 'mini'],
    [292, 204, 'mini'],
  ] as const)('%ix%i is %s', (w, h, view) => {
    expect(classifyTeamAttendanceSize(w, h)).toBe(view);
  });

  it('keeps the previous view within the hysteresis band', () => {
    expect(resolveTeamAttendanceView(340, 400, 'xs')).toBe('xs');
    expect(resolveTeamAttendanceView(400, 400, 'xs')).toBe('standard');
  });

  it('keeps the previous view (or standard) for a zero size', () => {
    expect(resolveTeamAttendanceView(0, 0, 'xs')).toBe('xs');
    expect(resolveTeamAttendanceView(0, 300, null)).toBe('standard');
  });

  it('mini adds nothing under the donut', () => {
    expect(planTeamAttendanceLayout('mini', 760, rows(2))).toEqual({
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
    });
  });

  it('standard: a taller card adds the tiles, then the trend, then the ranking (never the other way round)', () => {
    // Too narrow for the range in the header, so the ladder starts under the range row.
    const w = 560;
    expect(planTeamAttendanceLayout('standard', w, rows(3))).toMatchObject({
      tiles: false,
      trend: false,
      rankingRows: 0,
    });
    expect(planTeamAttendanceLayout('standard', w, rows(4))).toMatchObject({
      tiles: true,
      tileColumns: 4,
      trend: false,
      rankingRows: 0,
    });
    expect(planTeamAttendanceLayout('standard', w, rows(5))).toMatchObject({
      tiles: true,
      trend: true,
      rankingRows: 0,
    });
    // Room for two ranked people under the trend: the top of the ranking, not empty space.
    expect(planTeamAttendanceLayout('standard', w, rows(6))).toMatchObject({
      tiles: true,
      trend: true,
      rankingRows: 2,
    });
    expect(planTeamAttendanceLayout('standard', w, rows(7))).toMatchObject({
      tiles: true,
      trend: true,
      rankingRows: 4,
    });
    expect(planTeamAttendanceLayout('standard', w, rows(8)).rankingRows).toBeGreaterThan(4);
    expect(planTeamAttendanceLayout('standard', w, 5000).rankingRows).toBe(10);
  });

  it('standard on a wide card puts the trend beside the donut, so the ranking comes straight after the tiles', () => {
    expect(planTeamAttendanceLayout('standard', 1200, rows(3))).toMatchObject({
      heroTrend: true,
      trend: false,
    });
    expect(planTeamAttendanceLayout('standard', 1200, rows(5))).toMatchObject({
      heroTrend: true,
      tiles: true,
      trend: false,
    });
    expect(planTeamAttendanceLayout('standard', 1200, rows(5)).rankingRows).toBeGreaterThanOrEqual(
      3,
    );
    expect(planTeamAttendanceLayout('standard', 760, rows(3)).heroTrend).toBe(false);
    expect(planTeamAttendanceLayout('xs', 320, rows(8)).heroTrend).toBe(false);
  });

  it('standard on a narrower card puts the tiles two by two', () => {
    expect(planTeamAttendanceLayout('standard', 400, rows(4))).toMatchObject({
      tiles: true,
      tileColumns: 2,
    });
  });

  it('xs: the wrapped legend at 3 rows, a row per status from 4, the rate from 5, the trend from 6, the ranking after that', () => {
    expect(planTeamAttendanceLayout('xs', 315, rows(3))).toMatchObject({
      legend: true,
      legendWrap: true,
      figure: false,
      tiles: false,
      trend: false,
      rankingRows: 0,
    });
    // Too narrow for two statuses a line: the wrapped legend needs four lines, which 3 rows cannot fit.
    expect(planTeamAttendanceLayout('xs', 206, rows(3))).toMatchObject({
      legend: false,
      legendWrap: false,
    });
    expect(planTeamAttendanceLayout('xs', 315, rows(4))).toMatchObject({
      legend: true,
      legendWrap: false,
      figure: false,
      tiles: false,
      trend: false,
    });
    expect(planTeamAttendanceLayout('xs', 315, rows(5))).toMatchObject({
      legend: true,
      figure: true,
      tiles: false,
      trend: false,
    });
    expect(planTeamAttendanceLayout('xs', 315, rows(6))).toMatchObject({
      legend: true,
      tiles: false,
      trend: true,
      rankingRows: 0,
    });
    // 7 rows: the 138px under the trend holds two ranked people.
    expect(planTeamAttendanceLayout('xs', 315, rows(7))).toMatchObject({
      trend: true,
      rankingRows: 2,
    });
    expect(planTeamAttendanceLayout('xs', 206, rows(7)).rankingRows).toBe(2);
    expect(planTeamAttendanceLayout('xs', 315, rows(8)).rankingRows).toBeGreaterThanOrEqual(4);
  });

  it('budgets a taller summary-cards row in the tiles place when asked', () => {
    expect(planTeamAttendanceLayout('standard', 760, 528).trend).toBe(true);
    const withCards = planTeamAttendanceLayout('standard', 760, 528, 140);
    expect(withCards.tiles).toBe(true);
    expect(withCards.trend).toBe(false);
    expect(planTeamAttendanceLayout('standard', 560, 420, 140).tiles).toBe(false);
  });

  it('a wide card moves the range into the header, so 4 rows fit the summary-cards row under the hero', () => {
    // 912 x 420 (8 x 4 at 1440px): donut 168 + gap 12 + row 140 = 320 of a 352px body.
    expect(planTeamAttendanceLayout('standard', 912, rows(4), 140)).toMatchObject({
      heroTrend: true,
      tiles: true,
    });
    // ...and 3 rows now fit the status tiles under the donut.
    expect(planTeamAttendanceLayout('standard', 912, rows(3))).toMatchObject({
      heroTrend: true,
      tiles: true,
    });
    // A card too narrow for the range in its header keeps it above the donut and has no room for the row at 4 rows.
    expect(planTeamAttendanceLayout('standard', 560, rows(4), 140)).toMatchObject({
      headRange: false,
      tiles: false,
    });
  });

  it('a mid-width card moves the range into the header only when that lets the next section fit', () => {
    // 642 wide (6 columns at 1440px): 3 rows fit the tiles, 4 rows the summary-cards row, once the range is up.
    expect(planTeamAttendanceLayout('standard', 642, rows(3))).toMatchObject({
      heroTrend: false,
      headRange: true,
      tiles: true,
    });
    expect(planTeamAttendanceLayout('standard', 642, rows(4), 140)).toMatchObject({
      heroTrend: false,
      headRange: true,
      tiles: true,
    });
    // 6 rows fit the same sections either way, so the range stays above the donut.
    expect(planTeamAttendanceLayout('standard', 642, rows(6), 140)).toMatchObject({
      headRange: false,
      tiles: true,
      trend: true,
      rankingRows: 0,
    });
    // Below the header's width the range never moves.
    expect(planTeamAttendanceLayout('standard', 600, rows(3)).headRange).toBe(false);
  });

  it('a card wide enough but not wide puts a summary card in the hero row', () => {
    expect(planTeamAttendanceLayout('standard', 760, rows(3)).heroCard).toBe(true);
    expect(planTeamAttendanceLayout('standard', 760, rows(8)).heroCard).toBe(true);
    expect(planTeamAttendanceLayout('standard', 700, rows(4)).heroCard).toBe(false);
    // A wide card has the trend there instead.
    expect(planTeamAttendanceLayout('standard', 1200, rows(4)).heroCard).toBe(false);
    expect(planTeamAttendanceLayout('xs', 320, rows(8)).heroCard).toBe(false);
  });

  it('a wide 5-row card fills the band under its summary cards with two ranked people', () => {
    // 1296 x 528: hero 168 + row 152 leaves 140: two ranked rows (12 + 36 + 2 x 40 = 128), ahead of the 124px extra row.
    expect(planTeamAttendanceLayout('standard', 1296, rows(5), 140)).toMatchObject({
      heroTrend: true,
      tiles: true,
      rankingRows: 2,
      extraRow: false,
    });
    expect(planTeamAttendanceLayout('standard', 860, rows(5), 140)).toMatchObject({
      heroTrend: true,
      rankingRows: 2,
      extraRow: false,
    });
    // Taller, more rows; the tiles view has room for more under its shorter tiles.
    expect(planTeamAttendanceLayout('standard', 1296, rows(6), 140).rankingRows).toBe(5);
    expect(planTeamAttendanceLayout('standard', 1296, rows(5)).rankingRows).toBe(4);
    // 4 rows: nothing fits under the cards row.
    expect(planTeamAttendanceLayout('standard', 1296, rows(4), 140)).toMatchObject({
      rankingRows: 0,
      extraRow: false,
    });
  });

  it('short of the trend, a narrower summary-cards view adds a second, shorter cards row', () => {
    // 642 x 528: moving the range into the header is what makes room for it; the ranking needs the trend first.
    expect(planTeamAttendanceLayout('standard', 642, rows(5), 140)).toMatchObject({
      headRange: true,
      trend: false,
      rankingRows: 0,
      extraRow: true,
    });
    expect(planTeamAttendanceLayout('standard', 751, rows(5), 140)).toMatchObject({
      trend: false,
      rankingRows: 0,
      extraRow: true,
    });
    // The tiles view never takes it.
    expect(planTeamAttendanceLayout('standard', 642, rows(5)).extraRow).toBe(false);
    expect(planTeamAttendanceLayout('standard', 560, rows(5), 140).extraRow).toBe(false);
  });
});
