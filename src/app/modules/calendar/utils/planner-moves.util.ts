import { dateOnlyInTimezone } from '../../../shared/utils/timezone.util';
import {
  PlannerRangeBlockView,
  PlannerRangeResponse,
} from '../../work/planner/models/planner.models';

/** A block's new time, shown before the server has saved it. */
export interface PendingMove {
  readonly startAt: string;
  readonly endAt: string;
}

/** The range with each moved block at its new time, on its new day. A block moved to a day outside the range is not shown. */
export function withMoves(
  range: PlannerRangeResponse | null,
  moves: Readonly<Record<string, PendingMove>>,
): PlannerRangeResponse | null {
  if (!range || Object.keys(moves).length === 0) return range;
  const moved: { date: string; block: PlannerRangeBlockView }[] = [];
  const stayed = range.days.map((day) =>
    day.blocks.filter((block) => {
      if (!Object.hasOwn(moves, block.id)) return true;
      const { startAt, endAt } = moves[block.id];
      moved.push({
        date: dateOnlyInTimezone(startAt, range.timezone),
        block: {
          ...block,
          startAt,
          endAt,
          plannedMinutes: Math.round((Date.parse(endAt) - Date.parse(startAt)) / 60_000),
        },
      });
      return false;
    }),
  );
  if (moved.length === 0) return range;
  return {
    ...range,
    days: range.days.map((day, i) => {
      const arrived = moved.filter((m) => m.date === day.date).map((m) => m.block);
      if (arrived.length === 0 && stayed[i].length === day.blocks.length) return day;
      const blocks = [...stayed[i], ...arrived].sort(
        (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt),
      );
      return { ...day, blocks, blockMinutes: blocks.reduce((sum, b) => sum + b.plannedMinutes, 0) };
    }),
  };
}
