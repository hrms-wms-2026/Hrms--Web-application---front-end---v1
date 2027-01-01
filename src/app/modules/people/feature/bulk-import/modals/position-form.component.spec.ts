import {
  ImportFieldOptions,
  ImportFieldValue,
  ImportOption,
  ImportRecord,
  ImportRecordDetail,
} from '../../../models/bulk-import.model';
import {
  ImportTestServer,
  aRecord,
  aRecordList,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { PositionFormComponent } from './position-form.component';

const option = (value: string, over: Partial<ImportOption> = {}): ImportOption => ({
  value,
  label: value,
  detail: null,
  parentValue: null,
  staged: false,
  available: null,
  capacity: null,
  ...over,
});
const options = (developer: Partial<ImportOption>): ImportFieldOptions => ({
  departments: [option('tech')],
  positions: [option('dev', { parentValue: 'tech', capacity: 3, available: 0, ...developer })],
  workModes: [],
  employmentTypes: [],
  checklists: [],
  genders: [],
  canManageOrganization: true,
});
const value = (key: string, text: string): ImportFieldValue => ({
  key,
  label: key,
  category: 'Employment and organization',
  dataType: 'text',
  required: false,
  value: text,
  display: text,
  source: 'file',
  original: null,
  editable: true,
  lockedReason: null,
  currentDisplay: null,
  mapped: true,
});
const detail = (record: ImportRecord, position: string): ImportRecordDetail => ({
  record,
  fields: [value('department', 'tech'), value('position', position)],
  differences: [],
  linkCandidates: [],
  editVersion: 4,
});
const withoutPlace = (id: string): ImportRecord =>
  aRecord({
    id,
    status: 'unresolved',
    issues: [
      {
        code: 'POSITION_CAPACITY',
        group: 'organization_setup',
        fieldKey: 'position',
        fieldLabel: 'Position',
        message: 'No place.',
        blocking: true,
        relatedId: 'dev',
      },
    ],
  });

describe('PositionFormComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(
    record: ImportRecord,
    position: string,
    developer: Partial<ImportOption> = {},
  ) {
    await server.openRun();
    const fixture = await server.mount(PositionFormComponent, {
      detail: detail(record, position),
      options: options(developer),
    });
    server.request('GET', 'records').flush(aRecordList([withoutPlace('a'), withoutPlace('b')]));
    await settle(fixture);
    return fixture;
  }

  it('proposes places for everybody who has none, and only stages them', async () => {
    const fixture = await create(withoutPlace('a'), 'dev');
    const saved = vi.fn();
    fixture.componentInstance.saved.subscribe(saved);
    expect(textOf(fixture)).toContain('would have 5 places in total');
    buttonOf(fixture, 'position-save').click();
    const request = server.request('POST', 'org-changes');
    expect(request.request.body).toEqual({
      type: 'increase_capacity',
      positionId: 'dev',
      capacity: 5,
      expectedVersion: 4,
    });
    request.flush({});
    await settle(fixture);
    server.request('GET').flush(aRun());
    await settle(fixture);
    expect(saved).toHaveBeenCalledOnce();
  });

  it('counts people beyond the capacity when a position is already overfull', async () => {
    const fixture = await create(withoutPlace('a'), 'dev', { available: -2 });
    expect(textOf(fixture)).toContain('would have 7 places in total');
  });

  it('creates a position with the unknown name of the file', async () => {
    const fixture = await create(aRecord({ status: 'unresolved' }), 'Growth Strategist');
    const host = fixture.nativeElement as HTMLElement;
    expect(buttonOf(fixture, 'position-save').disabled).toBe(true);
    host.querySelector<HTMLInputElement>('[data-testid="way-create"]')!.click();
    await settle(fixture);
    const inputs = [...host.querySelectorAll<HTMLInputElement>('app-input input')];
    expect(inputs.map((i) => i.value)).toContain('Growth Strategist');
    const code = [...host.querySelectorAll('app-input')]
      .find((i) => i.textContent.includes('Code'))!
      .querySelector('input')!;
    code.value = 'GST';
    code.dispatchEvent(new Event('input'));
    await settle(fixture);
    buttonOf(fixture, 'position-save').click();
    expect(server.request('POST', 'org-changes').request.body).toMatchObject({
      type: 'create_position',
      name: 'Growth Strategist',
      code: 'GST',
      departmentRef: 'tech',
      capacity: 1,
      applyToRecordIds: ['record-1'],
    });
  });
});
