import { ImportHierarchy } from '../../../models/bulk-import.model';
import {
  ImportTestServer,
  aCounts,
  aNode,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { HierarchyStepComponent } from './hierarchy-step.component';

const hierarchy = (over: Partial<ImportHierarchy> = {}): ImportHierarchy => ({
  nodes: [aNode('a')],
  newCount: 1,
  updateCount: 0,
  unresolvedCount: 0,
  needsReviewCount: 0,
  editVersion: 4,
  ...over,
});

describe('HierarchyStepComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(value: ImportHierarchy, run = aRun()) {
    await server.openRun(run);
    const fixture = await server.mount(HierarchyStepComponent);
    server.request('GET', 'hierarchy').flush(value);
    await settle(fixture);
    return fixture;
  }

  it('counts people who are tried again as ready, not as staying behind', async () => {
    const fixture = await create(
      hierarchy({ newCount: 19, unresolvedCount: 8 }),
      aRun({ counts: aCounts({ unresolved: 27, waiting: 19 }) }),
    );
    expect(textOf(fixture)).toContain('19 ready · 8 kept in this import');
    expect(buttonOf(fixture, 'open-confirm').disabled).toBe(false);
  });

  it('cannot be confirmed while a change is undecided', async () => {
    const undecided = await create(hierarchy({ needsReviewCount: 1 }));
    expect(buttonOf(undecided, 'open-confirm').disabled).toBe(true);
    expect(textOf(undecided)).toContain('1 employee requires a decision first');
  });

  it('cannot be confirmed for nobody', async () => {
    const fixture = await create(hierarchy({ newCount: 0 }));
    expect(buttonOf(fixture, 'open-confirm').disabled).toBe(true);
  });
});
