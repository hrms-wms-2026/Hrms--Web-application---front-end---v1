import { ImportRun } from '../../models/bulk-import.model';
import {
  ImportTestServer,
  aCounts,
  aRecord,
  aRecordList,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../testing/bulk-import.testing';
import { ImportDetailComponent } from './import-detail.component';

describe('ImportDetailComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(run: ImportRun) {
    await server.openRun(run);
    const fixture = await server.mount(ImportDetailComponent);
    server.request('GET', 'records').flush(aRecordList([aRecord()]));
    await settle(fixture);
    return fixture;
  }

  it('counts waiting and failed people once', async () => {
    const counts = aCounts({ total: 50, onboarded: 23, unresolved: 27, waiting: 19, failed: 1 });
    const fixture = await create(aRun({ status: 'partially_completed', counts }));
    expect(textOf(fixture)).toContain('Unresolved 27');
    expect(textOf(fixture)).toContain(
      '23 employees onboarded. The other 27 records stay in this import.',
    );
    expect(buttonOf(fixture, 'continue-import')).toBeTruthy();
  });

  it('offers only a restore for an archived import', async () => {
    const fixture = await create(
      aRun({
        status: 'partially_completed',
        archivedAt: '2026-01-11T08:00:00Z',
        archivedByName: 'Hana Reed',
        counts: aCounts({ total: 2, onboarded: 1, unresolved: 1 }),
      }),
    );
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="upload-corrected"]')).toBeNull();
    buttonOf(fixture, 'restore-import').click();
    server.request('POST', 'restore').flush({});
    await settle(fixture);
    server.request('GET').flush(aRun({ counts: aCounts({ total: 2 }) }));
    await settle(fixture);
    expect(host.querySelector('[data-testid="restore-import"]')).toBeNull();
  });
});
