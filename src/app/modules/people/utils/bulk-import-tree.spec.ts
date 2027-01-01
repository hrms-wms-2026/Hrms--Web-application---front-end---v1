import { aNode } from '../testing/bulk-import.testing';
import { IMPORT_TREE_ROOT, importTree } from './bulk-import-tree';

const team = (count: number) =>
  Array.from({ length: count }, (_, i) => aNode(`p${i}`, { parentId: 'boss' }));

describe('importTree', () => {
  it('puts people whose manager is not shown under the company', () => {
    const tree = importTree([aNode('a', { parentId: 'gone' }), aNode('b')], new Set());
    expect(tree.get(IMPORT_TREE_ROOT)?.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('folds a large team, keeping managers and changed people in sight', () => {
    const people = [
      aNode('boss'),
      ...team(8),
      aNode('changed', { parentId: 'boss', kind: 'updated' }),
      aNode('report', { parentId: 'p7' }),
    ];
    const cards = importTree(people, new Set()).get('boss')!;
    expect(cards.slice(0, 2).map((c) => c.id)).toEqual(['p7', 'changed']);
    expect(cards).toHaveLength(7);
    expect(cards.at(-1)).toMatchObject({ foldedUnder: 'boss', foldedCount: 3 });
    expect(importTree(people, new Set(['boss'])).get('boss')).toHaveLength(9);
    expect(importTree(people, 'all').get('boss')).toHaveLength(9);
  });

  it('does not fold a single person away', () => {
    expect(importTree([aNode('boss'), ...team(7)], new Set()).get('boss')).toHaveLength(7);
  });
});
