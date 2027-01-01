import { of } from 'rxjs';
import { ImportTestServer, aRevision, aRun, settle } from '../testing/bulk-import.testing';

describe('BulkImportRunStore', () => {
  let server: ImportTestServer;

  beforeEach(() => (server = new ImportTestServer()));
  afterEach(() => server.http.verify());

  it('knows the current file and whether it corrects an earlier one', async () => {
    const store = await server.openRun(
      aRun({
        revisionNumber: 2,
        revisions: [aRevision(), aRevision({ revisionNumber: 2, fileName: 'fixed.xlsx' })],
      }),
    );
    expect(store.revision()?.fileName).toBe('fixed.xlsx');
    expect(store.corrected()).toBe(true);
  });

  it('sends a change with the version on screen and then loads the import again', async () => {
    const store = await server.openRun();
    const send = vi.fn(() => of('saved'));
    const outcome = store.attempt(send);
    expect(store.busy()).toBe(true);
    await settle();
    server.request('GET').flush(aRun({ editVersion: 5 }));
    expect(await outcome).toEqual({ ok: true, value: 'saved' });
    expect(send).toHaveBeenCalledWith('run-1', 4);
    expect(store.run()?.editVersion).toBe(5);
    expect(store.changes()).toBe(1);
    expect(store.busy()).toBe(false);
  });

  it('shows the newest version when somebody else changed the import first', async () => {
    const store = await server.openRun();
    const outcome = store.attempt((id, version) => store['api'].decide(id, [], version));
    server.refuse(server.request('POST', 'decisions'), 409, 'Someone changed this import.');
    await settle();
    server.request('GET').flush(aRun({ editVersion: 8 }));
    expect(await outcome).toEqual({
      ok: false,
      error: 'Someone changed this import.',
      conflict: true,
    });
    expect(store.run()?.editVersion).toBe(8);
  });

  it('keeps the import on screen when a refresh fails', async () => {
    const store = await server.openRun();
    const refreshed = store.refresh();
    server.refuse(server.request('GET'), 500, 'Down');
    await refreshed;
    expect(store.run()).not.toBeNull();
    expect(store.loadError()).toBeNull();
  });

  it('reports a failed change that has no form of its own', async () => {
    const store = await server.openRun();
    const result = store.change((id) => store['api'].restore(id));
    server.refuse(server.request('POST', 'restore'), 400, 'Not archived.');
    expect(await result).toBeNull();
    expect(server.errors).toEqual(['Not archived.']);
  });
});
