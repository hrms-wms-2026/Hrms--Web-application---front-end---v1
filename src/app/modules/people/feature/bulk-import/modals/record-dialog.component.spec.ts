import {
  ImportFieldOptions,
  ImportFieldValue,
  ImportIssue,
  ImportRecordDetail,
} from '../../../models/bulk-import.model';
import {
  ImportTestServer,
  aRecord,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { RecordDialogComponent } from './record-dialog.component';

const OPTIONS: ImportFieldOptions = {
  departments: [],
  positions: [],
  workModes: [],
  employmentTypes: [],
  checklists: [],
  genders: [],
  canManageOrganization: true,
};
const field = (key: string, label: string, value: string | null): ImportFieldValue => ({
  key,
  label,
  category: 'Personal information',
  dataType: 'text',
  required: true,
  value,
  display: value,
  source: 'file',
  original: null,
  editable: true,
  lockedReason: null,
  currentDisplay: null,
  mapped: true,
});
const issue = (fieldKey: string, message: string): ImportIssue => ({
  code: 'FIELD_REQUIRED',
  group: 'missing_details',
  fieldKey,
  fieldLabel: null,
  message,
  blocking: true,
  relatedId: null,
});
const detail = (issues: ImportIssue[]): ImportRecordDetail => ({
  record: aRecord({ status: issues.length ? 'unresolved' : 'ready', issues }),
  fields: [field('firstName', 'First name', 'Ada'), field('lastName', 'Last name', null)],
  differences: [],
  linkCandidates: [],
  editVersion: 4,
});

describe('RecordDialogComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(value: ImportRecordDetail) {
    await server.openRun();
    const fixture = await server.mount(RecordDialogComponent, { recordId: 'record-1' });
    await answer(value);
    await settle(fixture);
    return fixture;
  }
  const answer = async (value: ImportRecordDetail): Promise<void> => {
    server.request('GET', 'records/record-1').flush(value);
    server.request('GET', 'options').flush(OPTIONS);
    await settle();
  };

  it('asks only for what is wrong and sends only what was changed', async () => {
    const fixture = await create(detail([issue('lastName', 'Last name is missing.')]));
    const host = fixture.nativeElement as HTMLElement;
    expect(textOf(fixture)).toContain('1 validation issue in this employee record.');
    expect(textOf(fixture)).not.toContain('First name');
    expect(buttonOf(fixture, 'record-save').disabled).toBe(true);

    const input = host.querySelector<HTMLInputElement>('app-input input')!;
    input.value = 'Lane';
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
    buttonOf(fixture, 'record-save').click();
    const request = server.request('PATCH', 'records');
    expect(request.request.body).toEqual({
      recordIds: ['record-1'],
      changes: { lastName: 'Lane' },
      expectedVersion: 4,
    });
  });

  it('closes once nothing is wrong any more', async () => {
    const fixture = await create(detail([issue('lastName', 'Last name is missing.')]));
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      'app-input input',
    )!;
    input.value = 'Lane';
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
    buttonOf(fixture, 'record-save').click();
    server.request('PATCH', 'records').flush({});
    await settle(fixture);
    server.request('GET').flush(aRun({ editVersion: 5 }));
    await settle(fixture);
    for (const request of server.http.match((r) => r.url.endsWith('/records/record-1')))
      if (!request.cancelled) request.flush(detail([]));
    await settle(fixture);
    expect(closed).toHaveBeenCalledOnce();
  });

  it('lists an issue that belongs to no field on screen', async () => {
    const fixture = await create(detail([issue('draft', 'Somebody is already onboarding Ada.')]));
    expect(textOf(fixture)).toContain('Somebody is already onboarding Ada.');
  });
});
