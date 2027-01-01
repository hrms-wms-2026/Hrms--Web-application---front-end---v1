import { TestBed } from '@angular/core/testing';
import { ImportTestServer, RUN_ID } from '../testing/bulk-import.testing';
import { BulkImportApiService } from './bulk-import-api.service';

describe('BulkImportApiService', () => {
  let server: ImportTestServer;
  let api: BulkImportApiService;

  beforeEach(() => {
    server = new ImportTestServer();
    api = TestBed.inject(BulkImportApiService);
  });
  afterEach(() => server.http.verify());

  it('leaves out filters that are not set', () => {
    api
      .records(RUN_ID, { status: 'unresolved', search: '', issueGroup: '', page: 2, pageSize: 10 })
      .subscribe();
    const { params } = server.request('GET', 'records').request;
    expect(params.get('status')).toBe('unresolved');
    expect(params.get('page')).toBe('2');
    expect(params.has('search')).toBe(false);
    expect(params.has('issueGroup')).toBe(false);
  });

  it('sends a file once, whatever is retried, with the options beside it', () => {
    const file = new File(['a,b'], 'fixed.csv');
    api
      .uploadRevision(
        RUN_ID,
        file,
        { reuseMapping: true, dateFormat: '', detectDifferences: false },
        9,
      )
      .subscribe();
    const { request } = server.request('POST', 'revisions');
    const form = request.body as FormData;
    expect((form.get('file') as File).name).toBe('fixed.csv');
    expect(form.get('reuseMapping')).toBe('true');
    expect(form.get('detectDifferences')).toBe('false');
    expect(form.get('expectedVersion')).toBe('9');
    expect(form.has('dateFormat')).toBe(false);
    expect(request.headers.get('Idempotency-Key')).toBeTruthy();
  });

  it('says which version a change was made from', () => {
    api.editRecords(RUN_ID, ['r1'], { phone: null }, 4).subscribe();
    expect(server.request('PATCH', 'records').request.body).toEqual({
      recordIds: ['r1'],
      changes: { phone: null },
      expectedVersion: 4,
    });
    api.removeOrgChange(RUN_ID, 'p1', 5).subscribe();
    expect(server.request('DELETE', 'org-changes/p1').request.params.get('expectedVersion')).toBe(
      '5',
    );
  });

  it('downloads a chosen revision as a file', () => {
    api.download(RUN_ID, 'original', { revision: 2 }).subscribe();
    const { request } = server.request('GET', 'downloads/original');
    expect(request.responseType).toBe('blob');
    expect(request.params.get('revision')).toBe('2');
  });
});
