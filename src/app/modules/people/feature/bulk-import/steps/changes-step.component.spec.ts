import { ImportDifference } from '../../../models/bulk-import.model';
import {
  ImportTestServer,
  RUN_ID,
  aRecord,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { ChangesStepComponent } from './changes-step.component';

const difference = (over: Partial<ImportDifference> = {}): ImportDifference => ({
  fieldKey: 'phone',
  fieldLabel: 'Phone number',
  currentDisplay: '+1 1',
  proposedDisplay: '+1 2',
  source: 'file',
  canApply: true,
  reason: null,
  decision: 'undecided',
  ...over,
});

describe('ChangesStepComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(differences: ImportDifference[]) {
    await server.openRun(aRun({ revisionNumber: 2 }));
    const fixture = await server.mount(ChangesStepComponent);
    server.request('GET', 'differences').flush([{ record: aRecord(), differences }]);
    await settle(fixture);
    return fixture;
  }
  const press = (fixture: Awaited<ReturnType<typeof create>>, label: string): void => {
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    buttons.find((b) => b.textContent.trim() === label)!.click();
  };

  it('replaces nothing before every change was decided', async () => {
    const fixture = await create([
      difference(),
      difference({ fieldKey: 'lastName', fieldLabel: 'Last name', decision: 'changed' }),
    ]);
    expect(buttonOf(fixture, 'save-decisions').disabled).toBe(true);
    expect(textOf(fixture)).toContain('2 to decide');
  });

  it('sends the choices, leaving out values that cannot change here', async () => {
    const visited = server.recordNavigation();
    const fixture = await create([
      difference(),
      difference({ fieldKey: 'workEmail', canApply: false, decision: 'locked' }),
    ]);
    press(fixture, 'Use all file values');
    await settle(fixture);
    buttonOf(fixture, 'save-decisions').click();
    const request = server.request('POST', 'decisions');
    expect(request.request.body).toEqual({
      decisions: [{ recordId: 'record-1', fieldKey: 'phone', choice: 'apply_proposal' }],
      expectedVersion: 4,
    });
    request.flush({});
    await settle(fixture);
    server.request('GET').flush(aRun({ revisionNumber: 2 }));
    await settle(fixture);
    expect(visited).toEqual([`/settings/bulk-onboarding/${RUN_ID}/hierarchy`]);
  });

  it('can keep every current value at once', async () => {
    const fixture = await create([difference()]);
    press(fixture, 'Keep all system values');
    await settle(fixture);
    expect(textOf(fixture)).toContain('1 of 1 employee reviewed');
    expect(buttonOf(fixture, 'save-decisions').disabled).toBe(false);
  });

  it('asks again when the value changed after it was chosen', async () => {
    const fixture = await create([difference(), difference({ fieldKey: 'lastName' })]);
    press(fixture, 'Use all file values');
    await settle(fixture);
    buttonOf(fixture, 'save-decisions').click();
    server.refuse(server.request('POST', 'decisions'), 409, 'Changed.');
    await settle(fixture);
    server.request('GET').flush(aRun({ revisionNumber: 2, editVersion: 9 }));
    await settle(fixture);
    const differences = [
      difference({ proposedDisplay: '+1 3' }),
      difference({ fieldKey: 'lastName' }),
    ];
    server.request('GET', 'differences').flush([{ record: aRecord(), differences }]);
    await settle(fixture);
    expect(textOf(fixture)).toContain('1 to decide');
    expect(buttonOf(fixture, 'save-decisions').disabled).toBe(true);
  });
});
