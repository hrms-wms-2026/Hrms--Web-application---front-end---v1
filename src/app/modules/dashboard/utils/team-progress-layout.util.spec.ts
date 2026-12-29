import { describe, expect, it } from 'vitest';
import {
  TEAM_PROGRESS_BREAKPOINTS,
  TEAM_PROGRESS_CARD_CHROME,
  TEAM_PROGRESS_HYSTERESIS,
  TEAM_PROGRESS_LIST_BAND_MIN_PX,
  TEAM_PROGRESS_NOTES_PX,
  TEAM_PROGRESS_TIME_MIN_WIDTH_PX,
  TEAM_PROGRESS_TIME_PX,
  TEAM_PROGRESS_WEEKLY_PANEL_PX,
  TeamProgressMode,
  classifyTeamProgressSize,
  planTeamProgressLayout,
  resolveTeamProgressMode,
} from './team-progress-layout.util';

/** Grid height for a row count: 96px rows, 12px gap. */
const rows = (n: number): number => n * 96 + (n - 1) * 12;
/** Grid width for a column count at a 1440px viewport (about 97px columns, 12px gap). */
const cols = (n: number): number => n * 97 + (n - 1) * 12;
/** The same at a 1920px viewport (about 140px columns). */
const wideCols = (n: number): number => n * 140 + (n - 1) * 12;

describe('team-progress-layout.util', () => {
  describe('every grid size maps to a sensible view', () => {
    const cases: [string, number, number, TeamProgressMode][] = [
      // 1440px screen: 2-row cards are mini; 2-column cards with more height keep the donut (xs)
      ['2x2', cols(2), rows(2), 'mini'],
      ['2x3', cols(2), rows(3), 'xs'],
      ['2x4', cols(2), rows(4), 'xs'],
      ['2x5', cols(2), rows(5), 'xs'],
      ['3x2', cols(3), rows(2), 'mini'],
      ['4x2', cols(4), rows(2), 'mini'],
      ['8x2', cols(8), rows(2), 'mini'],
      ['12x2', cols(12), rows(2), 'mini'],
      ['3x3', cols(3), rows(3), 'xs'],
      ['4x3', cols(4), rows(3), 'small'],
      ['5x3', cols(5), rows(3), 'small'],
      ['6x3', cols(6), rows(3), 'wide'],
      ['8x3', cols(8), rows(3), 'wide'],
      ['12x3', cols(12), rows(3), 'wide'],
      ['3x4', cols(3), rows(4), 'xs'],
      ['4x4', cols(4), rows(4), 'small'],
      ['5x4', cols(5), rows(4), 'small'],
      ['6x4', cols(6), rows(4), 'medium'],
      ['7x4', cols(7), rows(4), 'medium'],
      ['8x4', cols(8), rows(4), 'wide'],
      ['12x4', cols(12), rows(4), 'wide'],
      ['3x5', cols(3), rows(5), 'xs'],
      ['4x5', cols(4), rows(5), 'small'],
      ['6x5', cols(6), rows(5), 'medium'],
      ['8x5', cols(8), rows(5), 'wide'],
      ['3x6', cols(3), rows(6), 'tall'],
      ['4x6', cols(4), rows(6), 'tall'],
      ['6x6', cols(6), rows(6), 'tall'],
      ['8x6', cols(8), rows(6), 'large'],
      ['10x6', cols(10), rows(6), 'large'],
      ['12x6', cols(12), rows(6), 'large'],
      ['4x8', cols(4), rows(8), 'tall'],
      ['6x8', cols(6), rows(8), 'tall'],
      ['8x8', cols(8), rows(8), 'large'],
      ['12x7', cols(12), rows(7), 'large'],
      ['12x8', cols(12), rows(8), 'maximum'],
      // 1920px screen: wider columns
      ['1920 2x2', wideCols(2), rows(2), 'mini'],
      ['1920 2x3', wideCols(2), rows(3), 'xs'],
      ['1920 3x3', wideCols(3), rows(3), 'small'],
      ['1920 4x3', wideCols(4), rows(3), 'wide'],
      ['1920 3x4', wideCols(3), rows(4), 'small'],
      ['1920 4x4', wideCols(4), rows(4), 'medium'],
      ['1920 6x4', wideCols(6), rows(4), 'wide'],
      ['1920 4x6', wideCols(4), rows(6), 'tall'],
      ['1920 6x6', wideCols(6), rows(6), 'large'],
      ['1920 8x6', wideCols(8), rows(6), 'large'],
      ['1920 8x8', wideCols(8), rows(8), 'maximum'],
      ['1920 12x8', wideCols(12), rows(8), 'maximum'],
      // phones: one full-width column
      ['mobile 320 3 rows', 288, rows(3), 'xs'],
      ['mobile 320 4 rows', 288, rows(4), 'xs'],
      ['mobile 320 6 rows', 288, rows(6), 'tall'],
      ['mobile 375 3 rows', 343, rows(3), 'xs'],
      ['mobile 375 4 rows', 343, rows(4), 'xs'],
      ['mobile 375 6 rows', 343, rows(6), 'tall'],
      ['mobile 375 8 rows', 343, rows(8), 'tall'],
    ];

    for (const [name, width, height, mode] of cases) {
      it(`${name} (${width}x${height}) -> ${mode}`, () => {
        expect(classifyTeamProgressSize(width, height)).toBe(mode);
        expect(resolveTeamProgressMode(width, height)).toBe(mode);
      });
    }

    it('keeps every grid row count well clear of the height thresholds', () => {
      const h = TEAM_PROGRESS_HYSTERESIS;
      const b = TEAM_PROGRESS_BREAKPOINTS;
      for (let n = 2; n <= 8; n++) {
        for (const threshold of [b.miniHeight, b.mediumHeight, b.tallHeight, b.maximumHeight]) {
          expect(Math.abs(rows(n) - threshold)).toBeGreaterThan(h);
        }
      }
    });

    it('keeps the 1440px column counts well clear of the width thresholds', () => {
      const h = TEAM_PROGRESS_HYSTERESIS;
      const b = TEAM_PROGRESS_BREAKPOINTS;
      for (let n = 2; n <= 12; n++) {
        for (const threshold of [b.smallWidth, b.mediumWidth, b.wideWidth, b.maximumWidth]) {
          expect(Math.abs(cols(n) - threshold)).toBeGreaterThan(h);
        }
      }
    });
  });

  describe('hysteresis', () => {
    const {
      smallWidth,
      mediumWidth,
      wideWidth,
      maximumWidth,
      mediumHeight,
      tallHeight,
      maximumHeight,
    } = TEAM_PROGRESS_BREAKPOINTS;
    const h = TEAM_PROGRESS_HYSTERESIS;

    it('growing wider: stays xs just past the threshold, switches once clearly past it', () => {
      expect(resolveTeamProgressMode(smallWidth + 5, rows(3), 'xs')).toBe('xs');
      expect(resolveTeamProgressMode(smallWidth + h - 1, rows(3), 'xs')).toBe('xs');
      expect(resolveTeamProgressMode(smallWidth + h, rows(3), 'xs')).toBe('small');
    });

    it('shrinking narrower: stays small just under the threshold, switches once clearly under it', () => {
      expect(resolveTeamProgressMode(smallWidth - 5, rows(3), 'small')).toBe('small');
      expect(resolveTeamProgressMode(smallWidth - h, rows(3), 'small')).toBe('small');
      expect(resolveTeamProgressMode(smallWidth - h - 1, rows(3), 'small')).toBe('xs');
    });

    it('applies to the medium, wide and maximum width thresholds in both directions', () => {
      expect(resolveTeamProgressMode(mediumWidth + 10, rows(4), 'small')).toBe('small');
      expect(resolveTeamProgressMode(mediumWidth + 30, rows(4), 'small')).toBe('medium');
      expect(resolveTeamProgressMode(mediumWidth - 10, rows(4), 'medium')).toBe('medium');
      expect(resolveTeamProgressMode(wideWidth + 10, rows(4), 'medium')).toBe('medium');
      expect(resolveTeamProgressMode(wideWidth - 10, rows(4), 'wide')).toBe('wide');
      expect(resolveTeamProgressMode(wideWidth - 30, rows(4), 'wide')).toBe('medium');
      expect(resolveTeamProgressMode(wideWidth - 10, rows(6), 'large')).toBe('large');
      expect(resolveTeamProgressMode(wideWidth - 30, rows(6), 'large')).toBe('tall');
      expect(resolveTeamProgressMode(maximumWidth - 10, rows(8), 'maximum')).toBe('maximum');
      expect(resolveTeamProgressMode(maximumWidth - 30, rows(8), 'maximum')).toBe('large');
      expect(resolveTeamProgressMode(maximumWidth + 10, rows(8), 'large')).toBe('large');
      expect(resolveTeamProgressMode(maximumWidth + 30, rows(8), 'large')).toBe('maximum');
    });

    it('applies to the height thresholds in both directions', () => {
      expect(resolveTeamProgressMode(cols(6), mediumHeight + 10, 'wide')).toBe('wide');
      expect(resolveTeamProgressMode(cols(6), mediumHeight + 30, 'wide')).toBe('medium');
      expect(resolveTeamProgressMode(cols(6), mediumHeight - 10, 'medium')).toBe('medium');
      expect(resolveTeamProgressMode(430, tallHeight + 10, 'small')).toBe('small');
      expect(resolveTeamProgressMode(430, tallHeight + 30, 'small')).toBe('tall');
      expect(resolveTeamProgressMode(430, tallHeight - 10, 'tall')).toBe('tall');
      expect(resolveTeamProgressMode(430, tallHeight - 30, 'tall')).toBe('small');
      expect(resolveTeamProgressMode(1300, maximumHeight - 10, 'maximum')).toBe('maximum');
      expect(resolveTeamProgressMode(1300, maximumHeight - 30, 'maximum')).toBe('large');
      expect(resolveTeamProgressMode(1300, maximumHeight + 10, 'large')).toBe('large');
    });

    it('never holds on to a previous mode across a whole grid step', () => {
      expect(resolveTeamProgressMode(cols(12), rows(7), 'maximum')).toBe('large');
      expect(resolveTeamProgressMode(cols(12), rows(8), 'large')).toBe('maximum');
      expect(resolveTeamProgressMode(cols(4), rows(5), 'tall')).toBe('small');
      expect(resolveTeamProgressMode(cols(4), rows(6), 'small')).toBe('tall');
      expect(resolveTeamProgressMode(cols(3), rows(3), 'small')).toBe('xs');
      expect(resolveTeamProgressMode(cols(4), rows(3), 'xs')).toBe('small');
      expect(resolveTeamProgressMode(cols(6), rows(4), 'small')).toBe('medium');
      expect(resolveTeamProgressMode(cols(4), rows(4), 'medium')).toBe('small');
      expect(resolveTeamProgressMode(cols(8), rows(4), 'medium')).toBe('wide');
      expect(resolveTeamProgressMode(cols(6), rows(4), 'wide')).toBe('medium');
      expect(resolveTeamProgressMode(cols(6), rows(3), 'medium')).toBe('wide');
    });

    it('jumps straight to the new mode on a big size change', () => {
      expect(resolveTeamProgressMode(1300, rows(8), 'xs')).toBe('maximum');
      expect(resolveTeamProgressMode(300, rows(3), 'maximum')).toBe('xs');
    });
  });

  it('keeps the previous mode (or small) for a zero or invalid size', () => {
    expect(resolveTeamProgressMode(0, 0)).toBe('small');
    expect(resolveTeamProgressMode(0, 500, 'wide')).toBe('wide');
    expect(resolveTeamProgressMode(900, Number.NaN, 'large')).toBe('large');
  });

  describe('planTeamProgressLayout', () => {
    const plan = (c: number, r: number) => {
      const width = cols(c);
      const height = rows(r);
      return planTeamProgressLayout(classifyTeamProgressSize(width, height), width, height);
    };

    it('shows nothing optional for a zero size', () => {
      expect(planTeamProgressLayout('tall', 0, 0)).toEqual({
        miniLegend: 'none',
        miniFigure: false,
        legend: false,
        legendWrap: false,
        tallWeekly: false,
        tileRows: 0,
        viewDetails: false,
        listRows: 0,
        weeklyFallbackRows: 0,
        timeBand: false,
        timeChart: false,
        timeCallout: false,
        workloadRows: 0,
      });
    });

    it('mini: the small donut at 2x2 and 3x2; from 4 columns the bar and legend replace it', () => {
      expect(planTeamProgressLayout('mini', cols(2), rows(2)).miniLegend).toBe('none');
      expect(planTeamProgressLayout('mini', cols(3), rows(2)).miniLegend).toBe('none');
      expect(planTeamProgressLayout('mini', cols(4), rows(2)).miniLegend).toBe('inline');
      expect(planTeamProgressLayout('mini', cols(5), rows(2)).miniLegend).toBe('inline');
      expect(planTeamProgressLayout('mini', cols(12), rows(2)).miniLegend).toBe('inline');
      expect(planTeamProgressLayout('xs', cols(3), rows(3)).miniLegend).toBe('none');
    });

    it('xs: the wrapped key at 3x3 (the total at 2x3); taller cards add the legend, then tiles', () => {
      expect(plan(3, 3)).toMatchObject({
        legend: true,
        legendWrap: true,
        miniFigure: false,
        tileRows: 0,
        viewDetails: false,
        listRows: 0,
      });
      expect(plan(2, 3)).toMatchObject({
        legend: false,
        legendWrap: false,
        miniFigure: true,
        tileRows: 0,
      });
      expect(plan(3, 4)).toMatchObject({
        legend: true,
        legendWrap: false,
        tileRows: 0,
        viewDetails: false,
      });
      expect(plan(3, 5)).toMatchObject({ legend: true, tileRows: 1, viewDetails: false });
    });

    it('small: KPI card rows from 4 rows, then View details', () => {
      expect(plan(4, 3)).toMatchObject({ tileRows: 0, viewDetails: false, listRows: 0 });
      expect(plan(4, 4)).toMatchObject({ tileRows: 2, viewDetails: false });
      expect(plan(4, 5)).toMatchObject({ tileRows: 2, viewDetails: true });
    });

    it('medium: a tile row, then the planned-vs-worked band, then list rows as the card grows', () => {
      expect(plan(6, 4)).toMatchObject({
        tileRows: 1,
        listRows: 0,
        timeBand: true,
        viewDetails: false,
      });
      expect(plan(6, 5).listRows).toBeGreaterThanOrEqual(2);
      expect(plan(6, 5).viewDetails).toBe(false);
    });

    it('wide: lists only when there is room under the donut band', () => {
      expect(plan(6, 3).listRows).toBe(0);
      expect(plan(8, 3).listRows).toBe(0);
      expect(plan(8, 4).listRows).toBe(3);
      expect(plan(8, 5).listRows).toBeGreaterThanOrEqual(plan(8, 4).listRows);
      expect(plan(8, 4).weeklyFallbackRows).toBe(0);
    });

    it('tall, large and maximum: more list rows with height, and more again without the weekly chart', () => {
      expect(plan(4, 6)).toMatchObject({ tallWeekly: true, viewDetails: true, listRows: 0 });
      expect(plan(4, 6).weeklyFallbackRows).toBeGreaterThanOrEqual(3);
      expect(plan(4, 8).listRows).toBeGreaterThan(plan(4, 6).listRows);
      // 6 rows: the band under the weekly chart is shorter than the project chart needs, so no lists.
      expect(plan(8, 6).listRows).toBe(0);
      expect(plan(8, 8).listRows).toBeGreaterThan(plan(8, 6).listRows);
      // The planned-vs-worked bucket chart takes about two rows of a 12x8 card (2026-11-02 design match).
      expect(plan(12, 8)).toMatchObject({ timeChart: true, timeBand: false });
      expect(plan(12, 8).listRows).toBeGreaterThanOrEqual(3);
      for (const [c, r] of [
        [4, 6],
        [8, 6],
        [12, 8],
      ]) {
        expect(plan(c, r).weeklyFallbackRows).toBeGreaterThanOrEqual(3);
      }
    });

    it('caps the list rows', () => {
      expect(planTeamProgressLayout('maximum', 1300, 10_000).listRows).toBe(20);
    });
  });
});

describe('team progress layout: planned-vs-worked sections (coverage audit)', () => {
  const rows = (n: number) => n * 96 + (n - 1) * 12;

  it('medium adds the top-3 workload only when the lists keep two rows', () => {
    expect(planTeamProgressLayout('medium', 700, rows(4)).workloadRows).toBe(0);
    const tall = planTeamProgressLayout('medium', 700, rows(8));
    expect(tall.workloadRows).toBe(3);
    expect(tall.listRows).toBeGreaterThanOrEqual(2);
  });

  it('wide adds the unscheduled panel, never the band, chart or workload', () => {
    expect(planTeamProgressLayout('wide', 900, rows(4)).timeCallout).toBe(false);
    // The tallest wide card (5 rows) has room for it.
    const plan = planTeamProgressLayout('wide', 900, rows(5));
    expect(plan).toMatchObject({
      timeCallout: true,
      timeBand: false,
      timeChart: false,
      workloadRows: 0,
    });
  });

  it('large and maximum add the band, then the chart in its place, then the top-5 workload as they grow', () => {
    // 6 rows: too short for the project chart, so the band takes the space; 7 rows: the chart, which the band would push out.
    expect(planTeamProgressLayout('large', 900, rows(6))).toMatchObject({
      timeBand: true,
      timeChart: false,
      workloadRows: 0,
      listRows: 0,
    });
    expect(planTeamProgressLayout('large', 900, rows(7))).toMatchObject({
      timeBand: false,
      timeChart: false,
    });
    expect(planTeamProgressLayout('large', 900, rows(7)).listRows).toBeGreaterThan(0);
    expect(planTeamProgressLayout('large', 900, rows(8))).toMatchObject({
      timeBand: true,
      timeChart: false,
    });
    expect(planTeamProgressLayout('large', 900, rows(9))).toMatchObject({
      timeBand: false,
      timeChart: true,
      workloadRows: 0,
    });
    expect(planTeamProgressLayout('maximum', 1300, rows(11))).toMatchObject({
      timeChart: true,
      workloadRows: 5,
    });
  });

  it('tall view shows bucket chart instead of band', () => {
    expect(planTeamProgressLayout('tall', 500, rows(10))).toMatchObject({
      timeChart: true,
      timeBand: false,
    });
  });

  it('a view too short for the chart keeps the band', () => {
    expect(planTeamProgressLayout('tall', 500, rows(9))).toMatchObject({
      timeChart: false,
      timeBand: true,
    });
  });

  it('a time section never takes the lists below two rows, or below what they had', () => {
    for (const mode of ['medium', 'wide', 'tall', 'large', 'maximum'] as const) {
      for (let r = 3; r <= 12; r++) {
        const plan = planTeamProgressLayout(mode, 1300, rows(r));
        const usesTime =
          plan.timeBand || plan.timeChart || plan.timeCallout || plan.workloadRows > 0;
        if (usesTime && plan.listRows > 0)
          expect(plan.listRows, `${mode} ${r} rows`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('budgets the card chrome as measured: 66px of padding and title over the body', () => {
    expect(TEAM_PROGRESS_CARD_CHROME.height).toBe(66);
  });

  it('never plans the project chart band shorter than the chart needs (it would be cut off at the bottom)', () => {
    // Each view's fixed height and every optional section it planned, as the card lays them out (measured px, 12px gaps).
    const base: Record<'medium' | 'wide' | 'tall' | 'large' | 'maximum', number> = {
      medium: 176,
      wide: 168,
      tall: 190,
      large: 448,
      maximum: 380,
    };
    for (const mode of Object.keys(base) as (keyof typeof base)[]) {
      for (const width of [700, 900, 1300]) {
        for (let height = 380; height <= 900; height += 5) {
          for (const notesPx of [0, TEAM_PROGRESS_NOTES_PX]) {
            for (const rowPx of mode === 'medium' ? [undefined, 140] : [undefined]) {
              const p = planTeamProgressLayout(mode, width, height, rowPx, notesPx);
              if (p.listRows === 0) continue;
              let used = TEAM_PROGRESS_CARD_CHROME.height + base[mode] + notesPx;
              if (mode === 'medium' && p.tileRows > 0) used += 12 + (rowPx ?? 60);
              if (mode === 'tall')
                used +=
                  (p.tallWeekly ? 12 + TEAM_PROGRESS_WEEKLY_PANEL_PX : 0) +
                  (p.viewDetails ? 48 : 0);
              if (p.timeBand) used += 12 + TEAM_PROGRESS_TIME_PX.band;
              if (p.timeChart) used += 12 + TEAM_PROGRESS_TIME_PX.chart;
              if (p.timeCallout) used += 12 + TEAM_PROGRESS_TIME_PX.callout;
              if (p.workloadRows > 0)
                used += 12 + 44 + p.workloadRows * TEAM_PROGRESS_TIME_PX.workloadRow;
              expect(
                height - used - 12,
                `${mode} ${width}x${height} notes ${notesPx} row ${rowPx}`,
              ).toBeGreaterThanOrEqual(TEAM_PROGRESS_LIST_BAND_MIN_PX);
            }
          }
        }
      }
    }
  });

  it('the medium card the user resized to 715 x 560-599 shows the project chart only once it fits', () => {
    // 715 x 560: the band would be 128px, shorter than the chart: the planned-vs-worked band instead.
    expect(planTeamProgressLayout('medium', 715, 560, 140)).toMatchObject({
      listRows: 0,
      timeBand: true,
    });
    expect(planTeamProgressLayout('medium', 715, 595, 140).listRows).toBeGreaterThanOrEqual(2);
    // The over-tasked note takes 28px more: the chart waits for a taller card.
    expect(planTeamProgressLayout('medium', 715, 575, 140, TEAM_PROGRESS_NOTES_PX).listRows).toBe(
      0,
    );
    expect(
      planTeamProgressLayout('medium', 715, 599, 140, TEAM_PROGRESS_NOTES_PX).listRows,
    ).toBeGreaterThanOrEqual(2);
  });

  it('a narrow tall card just over the tall height leaves out what does not fit instead of cutting it off', () => {
    expect(planTeamProgressLayout('tall', 315, 595)).toMatchObject({
      tallWeekly: true,
      viewDetails: false,
    });
    expect(
      planTeamProgressLayout('tall', 315, 595, undefined, TEAM_PROGRESS_NOTES_PX),
    ).toMatchObject({ tallWeekly: false, viewDetails: true });
    expect(planTeamProgressLayout('tall', 424, 636)).toMatchObject({
      tallWeekly: true,
      viewDetails: true,
    });
  });

  it('mini and xs never show time sections; small only the band, under its cards, when wide enough for it', () => {
    for (const mode of ['mini', 'xs', 'small'] as const) {
      expect(planTeamProgressLayout(mode, 400, rows(8))).toMatchObject({
        timeBand: false,
        timeChart: false,
        timeCallout: false,
        workloadRows: 0,
      });
    }
    expect(planTeamProgressLayout('small', 424, rows(8), 140)).toMatchObject({
      tileRows: 1,
      timeBand: true,
      timeChart: false,
      workloadRows: 0,
    });
  });

  it('a 4-column small card 5-6 rows tall adds the planned-vs-worked band under its summary cards instead of a gap', () => {
    // 424 x 528: the band takes the place of View details (the header's expand button opens the same popup).
    expect(planTeamProgressLayout('small', 424, 528, 140)).toMatchObject({
      tileRows: 1,
      timeBand: true,
      viewDetails: false,
    });
    // 424 x 595: both fit.
    expect(planTeamProgressLayout('small', 424, 595, 140)).toMatchObject({
      tileRows: 1,
      timeBand: true,
      viewDetails: true,
    });
    // 424 x 470: no room for the band; View details as before.
    expect(planTeamProgressLayout('small', 424, 470, 140)).toMatchObject({
      tileRows: 1,
      timeBand: false,
      viewDetails: true,
    });
  });

  it('leaves the planned-vs-worked band and chart out of cards too narrow for them (their text would run past the box)', () => {
    const narrow = TEAM_PROGRESS_TIME_MIN_WIDTH_PX - 1 + TEAM_PROGRESS_CARD_CHROME.width;
    for (const height of [636, 744, 852, 1000]) {
      expect(planTeamProgressLayout('tall', 206, height)).toMatchObject({
        timeBand: false,
        timeChart: false,
      });
      expect(planTeamProgressLayout('tall', narrow, height)).toMatchObject({
        timeBand: false,
        timeChart: false,
      });
      expect(planTeamProgressLayout('small', narrow, height, 140).timeBand).toBe(false);
    }
    expect(
      planTeamProgressLayout('tall', 424, 800).timeBand ||
        planTeamProgressLayout('tall', 424, 800).timeChart,
    ).toBe(true);
  });

  it('budgets one taller summary-cards row in place of the small and medium views tiles when asked', () => {
    // small 424 x 420: two rows of KPI cards, or one 140px row of summary cards.
    expect(planTeamProgressLayout('small', 424, 420).tileRows).toBe(2);
    expect(planTeamProgressLayout('small', 424, 420, 140).tileRows).toBe(1);
    expect(planTeamProgressLayout('small', 424, 400, 140).tileRows).toBe(0);
    // medium 642 x 420: the cards row fits where the extra tiles were.
    expect(planTeamProgressLayout('medium', 642, 420, 140).tileRows).toBe(1);
    expect(planTeamProgressLayout('medium', 642, 380, 140).tileRows).toBe(0);
    // Other views keep their own tiles: the cards row never replaces them.
    expect(planTeamProgressLayout('xs', 315, 528, 140).tileRows).toBe(0);
  });
});
