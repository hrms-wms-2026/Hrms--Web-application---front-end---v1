import { signal } from '@angular/core';
import { LegalEntityStore } from '../../../organization/state/legal-entity.store';
import { ImportRunList, ImportRunListItem } from '../../models/bulk-import.model';
import { ImportTestServer, buttonOf, settle, textOf } from '../../testing/bulk-import.testing';
import { ImportListComponent } from './import-list.component';

const item = (over: Partial<ImportRunListItem> = {}): ImportRunListItem => ({
  id: 'run-1',
  runNumber: 7,
  fileName: 'team.xlsx',
  createdByName: 'Hana Reed',
  createdAt: '2026-01-10T08:00:00Z',
  totalRecords: 50,
  onboardedCount: 42,
  unresolvedCount: 8,
  status: 'partially_completed',
  currentStep: 'hierarchy',
  lastActivityAt: '2026-01-10T08:00:00Z',
  archivedAt: null,
  archivedByName: null,
  ...over,
});
const answer = (items: readonly ImportRunListItem[], total = items.length): ImportRunList => ({
  items,
  total,
  page: 1,
  pageSize: 12,
  counts: { all: total, inProgress: 0, needsAttention: 1, completed: 0, archived: 3 },
});

describe('ImportListComponent', () => {
  let server: ImportTestServer;
  const company = signal<string | null>('company-1');
  beforeEach(() => {
    company.set('company-1');
    server = new ImportTestServer([
      { provide: LegalEntityStore, useValue: { selectedLegalEntityId: company } },
    ]);
  });
  const listRequest = () =>
    server.http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/bulk-batches'));

  it('shows each import with what is left to do', async () => {
    const fixture = await server.mount(ImportListComponent);
    const request = listRequest();
    expect(request.request.params.get('legalEntityId')).toBe('company-1');
    request.flush(answer([item()]));
    await settle(fixture);
    const text = textOf(fixture);
    expect(text).toContain('team.xlsx');
    expect(text).toContain('BI-0007');
    expect(text).toContain('Partially completed');
    expect(text).toContain('Archived 3');
  });

  it('asks the server for the chosen tab', async () => {
    const fixture = await server.mount(ImportListComponent);
    listRequest().flush(answer([item()]));
    await settle(fixture);
    const tabs = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]'),
    ];
    tabs.find((t) => t.textContent.includes('Archived'))!.click();
    await settle(fixture);
    const request = listRequest();
    expect(request.request.params.get('tab')).toBe('archived');
    request.flush(answer([item({ archivedAt: '2026-01-11T08:00:00Z', archivedByName: 'Hana' })]));
    await settle(fixture);
    expect(textOf(fixture)).toContain('Archived imports are read-only');
    expect(textOf(fixture)).toContain('Restore');
  });

  it('needs a company before anything can be imported', async () => {
    company.set(null);
    const fixture = await server.mount(ImportListComponent);
    expect(textOf(fixture)).toContain('No company selected');
    expect(buttonOf(fixture, 'new-import').disabled).toBe(true);
  });
});
