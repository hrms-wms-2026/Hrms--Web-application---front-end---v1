import { ImportPreflight } from '../../../models/bulk-import.model';
import {
  ImportTestServer,
  aRun,
  buttonOf,
  settle,
  textOf,
} from '../../../testing/bulk-import.testing';
import { ConfirmImportModalComponent } from './confirm-import-modal.component';

const plan = (over: Partial<ImportPreflight> = {}): ImportPreflight => ({
  planId: 'plan-1',
  expiresAt: null,
  createCount: 42,
  updateEmployeeCount: 0,
  updateFieldCount: 0,
  unchangedCount: 0,
  keptCount: 0,
  unresolvedCount: 8,
  needsReviewCount: 0,
  needsApprovalCount: 0,
  seats: { status: 'allowed', available: 50, needed: 42 },
  orgChanges: [],
  warnings: [],
  blockedReason: null,
  ...over,
});

describe('ConfirmImportModalComponent', () => {
  let server: ImportTestServer;
  beforeEach(() => (server = new ImportTestServer()));

  async function create(value: ImportPreflight) {
    await server.openRun();
    const fixture = await server.mount(ConfirmImportModalComponent);
    server.request('POST', 'preflight').flush(value);
    await settle(fixture);
    return fixture;
  }
  const tick = async (fixture: Awaited<ReturnType<typeof create>>, id: string): Promise<void> => {
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!
      .click();
    await settle(fixture);
  };

  it('onboards only after the box is ticked, and once however often it is pressed', async () => {
    const fixture = await create(plan());
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    const button = buttonOf(fixture, 'confirm-import');
    expect(button.textContent).toContain('Onboard 42 employees');
    expect(button.disabled).toBe(true);
    await tick(fixture, 'acknowledge-creates');
    button.click();
    button.click();
    const request = server.request('POST', 'finalize');
    expect(request.request.body).toEqual({
      planId: 'plan-1',
      acknowledgeCreates: true,
      acknowledgeUpdates: false,
    });
    request.flush({ jobId: 'job-1' });
    await settle(fixture);
    expect(confirmed).toHaveBeenCalledOnce();
  });

  it('asks separately about changes to existing employees', async () => {
    const fixture = await create(plan({ updateEmployeeCount: 2, updateFieldCount: 3 }));
    await tick(fixture, 'acknowledge-updates');
    buttonOf(fixture, 'confirm-import').click();
    expect(server.request('POST', 'finalize').request.body).toMatchObject({
      acknowledgeCreates: false,
      acknowledgeUpdates: true,
    });
  });

  it('shows why an import cannot be confirmed', async () => {
    const fixture = await create(plan({ planId: null, blockedReason: 'Seats are not set up.' }));
    expect(textOf(fixture)).toContain('Seats are not set up.');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Pre-check passed');
  });

  it('wants a new check after somebody else changed the import', async () => {
    const fixture = await create(plan());
    await tick(fixture, 'acknowledge-creates');
    buttonOf(fixture, 'confirm-import').click();
    server.refuse(server.request('POST', 'finalize'), 409, 'Review the changes again.');
    await settle(fixture);
    server.request('GET').flush(aRun({ editVersion: 9 }));
    await settle(fixture);
    expect(textOf(fixture)).toContain('Review the changes again.');
    expect(textOf(fixture)).not.toContain('Pre-check passed');
  });
});
