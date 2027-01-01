import { ImportJob, ImportJobAction } from '../../../models/bulk-import.model';
import { ImportTestServer, aRun, settle, textOf } from '../../../testing/bulk-import.testing';
import { ProgressStepComponent } from './progress-step.component';

const action = (id: string, over: Partial<ImportJobAction> = {}): ImportJobAction => ({
  id,
  type: 'create_employee',
  status: 'succeeded',
  recordId: id,
  employeeId: null,
  name: `Person ${id}`,
  detail: null,
  message: null,
  completedAt: null,
  ...over,
});
const job = (over: Partial<ImportJob>): ImportJob => ({
  id: 'job-1',
  status: 'processing',
  revisionNumber: 1,
  total: 3,
  finished: 1,
  createsTotal: 2,
  created: 1,
  updatesTotal: 0,
  updated: 0,
  orgChangesTotal: 1,
  orgChangesDone: 0,
  failed: 0,
  waiting: 0,
  retained: 8,
  createdAt: '2026-01-10T08:00:00Z',
  startedAt: null,
  completedAt: null,
  actions: [action('a')],
  ...over,
});

describe('ProgressStepComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(value: ImportJob) {
    await server.openRun(aRun({ status: 'processing' }));
    const fixture = await server.mount(ProgressStepComponent);
    server.request('GET', 'job').flush(value);
    await settle(fixture);
    return fixture;
  }

  it('shows how far the work is, rounded down', async () => {
    const text = textOf(await create(job({})));
    expect(text).toContain('33%');
    expect(text).toContain('1 of 2 new employees onboarded · 0 of 1 organization change done');
  });

  it('names an organization change in words', async () => {
    const change = action('c', { type: 'publish_org_change', detail: 'increase_capacity' });
    const text = textOf(await create(job({ actions: [change] })));
    expect(text).toContain('More places');
    expect(text).not.toContain('increase_capacity');
  });

  it('explains who could not finish and updates the import when the work ends', async () => {
    const fixture = await create(
      job({
        status: 'completed',
        finished: 3,
        waiting: 1,
        actions: [action('w', { status: 'waiting_for_seat', message: 'No seat is available.' })],
      }),
    );
    server.request('GET').flush(aRun({ status: 'partially_completed' }));
    await settle(fixture);
    const text = textOf(fixture);
    expect(text).toContain('Onboarding finished');
    expect(text).toContain('Waiting for a seat');
    expect(text).toContain('No seat is available.');
  });
});
