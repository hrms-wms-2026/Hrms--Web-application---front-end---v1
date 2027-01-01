import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ImportRecordFilter } from '../models/bulk-import.model';
import { ImportTestServer, aRecord, aRecordList, settle } from '../testing/bulk-import.testing';
import { importRecordList } from './import-record-list';

describe('importRecordList', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create() {
    await server.openRun();
    const filter = signal<ImportRecordFilter>('all');
    const list = TestBed.runInInjectionContext(() => importRecordList({ filter, pageSize: 2 }));
    await settle();
    return { filter, list };
  }

  it('starts another filter at its first page and keeps the old rows meanwhile', async () => {
    const { filter, list } = await create();
    server.request('GET', 'records').flush(aRecordList([aRecord()], 5));
    await settle();
    list.page.set(3);
    await settle();
    expect(server.request('GET', 'records').request.params.get('page')).toBe('3');
    filter.set('unresolved');
    await settle();
    const { params } = server.request('GET', 'records').request;
    expect([params.get('status'), params.get('page')]).toEqual(['unresolved', '1']);
    expect(list.rows()).toHaveLength(1);
    expect(list.loading()).toBe(false);
  });

  it('goes back to the first page when the last one became empty', async () => {
    const { list } = await create();
    server.request('GET', 'records').flush(aRecordList([aRecord()], 3));
    list.page.set(2);
    await settle();
    server.request('GET', 'records').flush(aRecordList([], 2));
    await settle();
    expect(list.page()).toBe(1);
  });

  it('explains why there is nothing to show', async () => {
    const { list } = await create();
    server.refuse(server.request('GET', 'records'), 403, 'No access.');
    await settle();
    expect(list.error()).toBeTruthy();
    expect(list.loading()).toBe(false);
  });
});
