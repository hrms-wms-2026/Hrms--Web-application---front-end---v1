import { describe, expect, it } from 'vitest';
import { planSummaryStrip, summaryStripStackedKeyPx } from './summary-strip-layout.util';

describe('planSummaryStrip', () => {
  it.each([
    [292, 4, { key: false, cards: 0 }],
    [424, 4, { key: true, cards: 0 }],
    [900, 4, { key: true, cards: 2 }],
    // A full-width 2-row card on a 1920px screen at 125% display scaling (1536 CSS px): still all four cards.
    [1374, 4, { key: true, cards: 4 }],
    [1812, 4, { key: true, cards: 4 }],
    [1812, 2, { key: true, cards: 2 }],
    [1812, 0, { key: true, cards: 0 }],
  ])('host %i with %i cards available', (width, available, expected) => {
    expect(planSummaryStrip(width, available)).toEqual(expected);
  });

  it('keeps the previous plan for a host that is not laid out', () => {
    expect(planSummaryStrip(0, 4, { key: true, cards: 2 })).toEqual({ key: true, cards: 2 });
    expect(planSummaryStrip(0, 4)).toEqual({ key: false, cards: 0 });
  });

  it('keeps a card within the hysteresis band and drops it beyond', () => {
    // One card needs a 620px host: 32 chrome + 140 donut + 14 + 200 key + 14 + 220 card.
    expect(planSummaryStrip(620, 4)).toEqual({ key: true, cards: 1 });
    expect(planSummaryStrip(610, 4)).toEqual({ key: true, cards: 0 });
    expect(planSummaryStrip(610, 4, { key: true, cards: 1 })).toEqual({ key: true, cards: 1 });
    expect(planSummaryStrip(590, 4, { key: true, cards: 1 })).toEqual({ key: true, cards: 0 });
  });

  it('a host too narrow for the one-line key stacks it when the strip is tall enough', () => {
    // The stacked key needs 32 chrome + 140 donut + 14 + 112 = 298px; the one-line key 386px.
    expect(planSummaryStrip(315, 4, null, true)).toEqual({ key: true, stacked: true, cards: 0 });
    expect(planSummaryStrip(298, 4, null, true)).toEqual({ key: true, stacked: true, cards: 0 });
    expect(planSummaryStrip(290, 4, null, true)).toEqual({ key: false, cards: 0 });
    expect(planSummaryStrip(315, 4, null, false)).toEqual({ key: false, cards: 0 });
    expect(planSummaryStrip(386, 4, null, true)).toEqual({ key: true, cards: 0 });
    // Within the hysteresis band the stacked key stays.
    expect(planSummaryStrip(395, 4, { key: true, stacked: true, cards: 0 }, true)).toEqual({
      key: true,
      stacked: true,
      cards: 0,
    });
  });

  it('budgets the stacked key at 28px a row with 4px between rows', () => {
    expect(summaryStripStackedKeyPx(4)).toBe(124);
    expect(summaryStripStackedKeyPx(0)).toBe(0);
  });

  it('never keeps more cards than are available', () => {
    expect(planSummaryStrip(1812, 1, { key: true, cards: 4 })).toEqual({ key: true, cards: 1 });
  });
});
