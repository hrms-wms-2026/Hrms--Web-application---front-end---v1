import { ImportColumn, ImportField, ImportMapping } from '../../../models/bulk-import.model';
import {
  ImportTestServer,
  RUN_ID,
  aRevision,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { MapStepComponent } from './map-step.component';

const field = (key: string, label: string, required = true): ImportField => ({
  key,
  label,
  category: 'Personal',
  dataType: 'text',
  required,
  sensitive: false,
});
const column = (index: number, header: string, suggested: string | null): ImportColumn => ({
  index,
  header,
  samples: ['x'],
  fieldKey: null,
  suggestedFieldKey: suggested,
  isMetadata: false,
  detectedDateFormat: 'none',
  dateExample: null,
});
const NO_OPTIONS = {
  dateFormats: {},
  defaultEmploymentType: null,
  defaultWorkModeId: null,
  defaultChecklistTemplateId: null,
};
const mapping = (over: Partial<ImportMapping> = {}): ImportMapping => ({
  revisionNumber: 1,
  editVersion: 4,
  fileName: 'team.xlsx',
  fileSizeBytes: 10,
  sheetNames: [],
  sheetName: null,
  headerRow: 1,
  rowCount: 3,
  columns: [column(0, 'First', 'firstName'), column(1, 'Colour', null)],
  previewRows: [],
  options: NO_OPTIONS,
  fields: [field('firstName', 'First name'), field('workMode', 'Work mode')],
  saved: false,
  frozen: false,
  detectDifferences: true,
  ...over,
});

describe('MapStepComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(file: ImportMapping, run = aRun()) {
    await server.openRun(run);
    const fixture = await server.mount(MapStepComponent);
    server.request('GET', 'mapping').flush(file);
    server.http.expectOne((r) => r.url.endsWith('/mapping-templates')).flush([]);
    await settle(fixture);
    return fixture;
  }

  it('saves the suggested columns and names what is still needed', async () => {
    const fixture = await create(mapping());
    const save = server.request('PUT', 'mapping');
    expect(save.request.body).toMatchObject({
      mapping: [
        { index: 0, fieldKey: 'firstName' },
        { index: 1, fieldKey: null },
      ],
      validate: false,
      expectedVersion: 4,
    });
    expect(textOf(fixture)).toContain('Still needed: Work mode (a column or a default)');
    expect(buttonOf(fixture, 'validate-records').disabled).toBe(true);
  });

  it('accepts a default in place of a column and validates', async () => {
    const visited = server.recordNavigation();
    const fixture = await create(
      mapping({
        saved: true,
        columns: [{ ...column(0, 'First', null), fieldKey: 'firstName' }],
        options: { ...NO_OPTIONS, defaultWorkModeId: 'remote' },
      }),
    );
    buttonOf(fixture, 'validate-records').click();
    await settle(fixture);
    const save = server.request('PUT', 'mapping');
    expect(save.request.body).toMatchObject({ validate: true });
    save.flush({});
    await settle(fixture);
    server.request('GET').flush(aRun());
    await settle(fixture);
    expect(visited).toEqual([`/settings/bulk-onboarding/${RUN_ID}/validate`]);
  });

  it('asks a corrected file for one column only', async () => {
    const run = aRun({ revisionNumber: 2, revisions: [aRevision({ revisionNumber: 2 })] });
    const fixture = await create(
      mapping({ saved: true, columns: [column(0, 'Other', null)] }),
      run,
    );
    expect(textOf(fixture)).toContain('Still needed: at least one field');
  });

  it('shows the mapping somebody else saved instead of saving over it', async () => {
    const fixture = await create(mapping());
    server.refuse(server.request('PUT', 'mapping'), 409, 'Changed.');
    await settle(fixture);
    server.request('GET').flush(aRun({ editVersion: 9 }));
    await settle(fixture);
    const theirs = { ...column(0, 'First', null), fieldKey: 'workMode' };
    server.request('GET', 'mapping').flush(mapping({ saved: true, columns: [theirs] }));
    await settle(fixture);
    expect(server.waiting('PUT', 'mapping')).toBe(0);
    expect(textOf(fixture)).toContain('Still needed: First name');
    expect(textOf(fixture)).toContain('Someone else changed this mapping.');
  });
});
