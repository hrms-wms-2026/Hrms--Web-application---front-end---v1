import {
  ImportTestServer,
  RUN_ID,
  aCounts,
  aRecord,
  aRecordList,
  aRevision,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { ImportRun } from '../../../models/bulk-import.model';
import { ValidateStepComponent } from './validate-step.component';

describe('ValidateStepComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(run: ImportRun, records = [aRecord()]) {
    await server.openRun(run);
    const fixture = await server.mount(ValidateStepComponent);
    server.request('GET', 'records').flush(aRecordList(records));
    await settle(fixture);
    return fixture;
  }

  it('lets the ready people go on without the unresolved ones', async () => {
    const fixture = await create(
      aRun({ counts: aCounts({ total: 50, ready: 42, unresolved: 8 }) }),
    );
    expect(buttonOf(fixture, 'review-ready').textContent).toContain('Review 42 ready employees');
    expect(textOf(fixture)).toContain('8 unresolved records kept in this import');
  });

  it('lets people who waited for a seat be tried again', async () => {
    const fixture = await create(aRun({ counts: aCounts({ unresolved: 3, waiting: 3 }) }));
    expect(buttonOf(fixture, 'review-ready').disabled).toBe(false);
  });

  it('stops when nobody can go on', async () => {
    const fixture = await create(aRun({ counts: aCounts({ unresolved: 3 }) }));
    expect(buttonOf(fixture, 'review-ready').disabled).toBe(true);
  });

  it('sends a corrected file past the changes to existing employees first', async () => {
    const visited = server.recordNavigation();
    const fixture = await create(
      aRun({ revisionNumber: 2, counts: aCounts({ ready: 6, needsReview: 3 }) }),
      [aRecord({ status: 'onboarded', updateStatus: 'identical' })],
    );
    expect(textOf(fixture)).toContain('Unchanged');
    expect(textOf(fixture)).toContain('No employee data changed yet');
    buttonOf(fixture, 'review-changes').click();
    expect(visited).toEqual([`/settings/bulk-onboarding/${RUN_ID}/changes`]);
  });

  it('no longer says nothing changed once the file was confirmed', async () => {
    const fixture = await create(
      aRun({
        revisionNumber: 2,
        revisions: [aRevision({ revisionNumber: 2, status: 'frozen' })],
        counts: aCounts({ unresolved: 1 }),
      }),
    );
    expect(textOf(fixture)).toContain('1 unresolved record kept in this import');
  });
});
