/**
 * The 2-row layout every dashboard widget shares: the mini donut, then its colour key once there is room,
 * then as many summary cards as fit (each summarises one section of the widget's popup). Measured on the
 * strip's own host width, in CSS pixels.
 */
export const SUMMARY_STRIP_PX = {
  donut: 140,
  gap: 14,
  keyMin: 200,
  /** The narrowest stacked key (each row's name over its share and value): from about a 300px host. */
  keyStackedMin: 112,
  /** One stacked key row (two 14px lines) and the gap between rows. */
  keyStackedRow: 28,
  keyStackedGap: 4,
  cardMin: 220,
  /** Card padding left and right: the host width minus this is the body. */
  chrome: 32,
  maxCards: 4,
} as const;

/** How far past a threshold the width must move before the plan changes back. */
export const SUMMARY_STRIP_HYSTERESIS = 20;

export interface SummaryStripPlan {
  readonly key: boolean;
  /** The key is too narrow for one-line rows: each row puts its name over its share and value. */
  readonly stacked?: boolean;
  readonly cards: number;
}

const NOTHING: SummaryStripPlan = { key: false, cards: 0 };
const STACKED: SummaryStripPlan = { key: true, stacked: true, cards: 0 };

/** The strip height a stacked key of `rows` slices needs. */
export function summaryStripStackedKeyPx(rows: number): number {
  const p = SUMMARY_STRIP_PX;
  return rows <= 0 ? 0 : rows * p.keyStackedRow + (rows - 1) * p.keyStackedGap;
}

function classify(hostWidth: number, available: number, stackedFits: boolean): SummaryStripPlan {
  const p = SUMMARY_STRIP_PX;
  const body = hostWidth - p.chrome;
  const keyNeeds = p.donut + p.gap + p.keyMin;
  if (body < keyNeeds)
    return stackedFits && body >= p.donut + p.gap + p.keyStackedMin ? STACKED : NOTHING;
  const fit = Math.floor((body - keyNeeds) / (p.gap + p.cardMin));
  return { key: true, cards: Math.max(0, Math.min(fit, p.maxCards, available)) };
}

const same = (a: SummaryStripPlan, b: SummaryStripPlan): boolean =>
  a.key === b.key && !!a.stacked === !!b.stacked && a.cards === b.cards;

/** The plan for a host width. `available` is how many cards the widget has; `stackedFits` says the strip is tall
 * enough for a stacked key (summaryStripStackedKeyPx), which a host too narrow for the one-line key then shows. A host
 * that is not laid out keeps the previous plan; within the hysteresis band of the previous plan's threshold that plan
 * is kept. */
export function planSummaryStrip(
  hostWidth: number,
  available: number,
  previous: SummaryStripPlan | null = null,
  stackedFits = false,
): SummaryStripPlan {
  if (!(hostWidth > 0)) return previous ?? NOTHING;
  const next = classify(hostWidth, available, stackedFits);
  if (!previous || same(next, previous)) return next;
  const h = SUMMARY_STRIP_HYSTERESIS;
  const kept = [hostWidth - h, hostWidth + h].some((w) =>
    same(classify(w, available, stackedFits), previous),
  );
  return kept ? previous : next;
}
