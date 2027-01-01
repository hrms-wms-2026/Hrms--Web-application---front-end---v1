import type { ImportHierarchyNode } from '../models/bulk-import.model';

/** A card of the projected hierarchy: a person, the company above them all, or the ones folded away. */
export interface ImportTreeCard {
  readonly id: string;
  readonly person: ImportHierarchyNode | null;
  /** For a "+ N more" card: whose reports are folded, and how many. */
  readonly foldedUnder: string | null;
  readonly foldedCount: number;
}

export const IMPORT_TREE_ROOT = 'company';
/** More reports than this are folded, so one large team does not push the others off the screen. */
const SHOWN_REPORTS = 6;

export function importTree(
  people: readonly ImportHierarchyNode[],
  expanded: ReadonlySet<string> | 'all',
): ReadonlyMap<string, readonly ImportTreeCard[]> {
  const known = new Set(people.map((p) => p.id));
  const reports = new Map<string, ImportHierarchyNode[]>();
  for (const person of people) {
    const parent =
      person.parentId && known.has(person.parentId) ? person.parentId : IMPORT_TREE_ROOT;
    reports.set(parent, [...(reports.get(parent) ?? []), person]);
  }
  const cards = new Map<string, readonly ImportTreeCard[]>();
  for (const [parent, team] of reports) {
    const open = expanded === 'all' || expanded.has(parent) || team.length <= SHOWN_REPORTS + 1;
    // Managers and changed people first: they are what a reviewer looks for.
    const rank = (p: ImportHierarchyNode): number =>
      reports.has(p.id) ? 0 : p.kind === 'updated' ? 1 : 2;
    const shown = open ? team : [...team].sort((a, b) => rank(a) - rank(b)).slice(0, SHOWN_REPORTS);
    cards.set(parent, [
      ...shown.map((person) => ({ id: person.id, person, foldedUnder: null, foldedCount: 0 })),
      ...(open
        ? []
        : [
            {
              id: `more:${parent}`,
              person: null,
              foldedUnder: parent,
              foldedCount: team.length - shown.length,
            },
          ]),
    ]);
  }
  return cards;
}
