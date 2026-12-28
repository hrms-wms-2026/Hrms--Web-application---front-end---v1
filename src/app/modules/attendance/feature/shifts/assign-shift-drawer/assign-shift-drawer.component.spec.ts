import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { NotificationService } from '../../../../../core/services/notification.service';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { ShiftPreviewRow } from '../../../models/shift.model';
import {
  MONDAY,
  TODAY,
  early,
  evening,
  morning,
  people,
  previewRow,
  settle,
  summaryOf,
} from '../shifts.testing';
import { AssignShiftDrawerComponent, COMPANY_HOURS } from './assign-shift-drawer.component';

describe('AssignShiftDrawerComponent', () => {
  const api = { people: vi.fn(), preview: vi.fn(), assign: vi.fn() };
  const notifications = { success: vi.fn(), error: vi.fn() };
  const assigned = vi.fn();
  let fixture: ComponentFixture<AssignShiftDrawerComponent>;

  const sara = previewRow({
    employeeId: 'sara',
    name: 'Sara Fernando',
    version: 'v2',
    suggestedAction: 'already',
    now: summaryOf(evening),
  });
  const kamal = previewRow({
    employeeId: 'kamal',
    name: 'Kamal Silva',
    version: 'v3',
    suggestedAction: 'change',
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    api.people.mockReturnValue(of(people));
    api.preview.mockReturnValue(of({ today: TODAY, rows: [previewRow(), sara, kamal] }));
    api.assign.mockReturnValue(
      of({ saved: true, changed: 1, unchanged: 1, skipped: 1, staleEmployeeIds: [] }),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ShiftsApiService, useValue: api },
        { provide: NotificationService, useValue: notifications },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  async function open(employeeIds: string[] = ['nimal', 'sara', 'kamal']): Promise<void> {
    fixture = TestBed.createComponent(AssignShiftDrawerComponent);
    fixture.componentRef.setInput('companyId', 'c1');
    fixture.componentRef.setInput('shifts', [morning, evening, early]);
    fixture.componentRef.setInput('employeeIds', employeeIds);
    fixture.componentRef.setInput('weekStart', MONDAY);
    fixture.componentInstance.assigned.subscribe(assigned);
    await settle(fixture);
  }
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const byTestId = (id: string): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
  ];
  const text = (id: string): string => byTestId(id)[0]?.textContent?.trim() ?? '';
  const saveButton = (): HTMLButtonElement =>
    byTestId('save-assignment')[0].querySelector('button')!;

  /** Opens a select by its trigger and picks an option by its text. */
  async function pick(select: Element, label: string): Promise<void> {
    select.querySelector<HTMLButtonElement>('[data-testid="select-trigger"]')!.click();
    await settle(fixture);
    byTestId('select-option')
      .find((option) => option.textContent?.trim().startsWith(label))!
      .click();
    await settle(fixture, 250);
    await settle(fixture);
  }
  const chooseShift = (label: string): Promise<void> => pick(byTestId('shift-select')[0], label);
  const choose = (row: number, label: string): Promise<void> =>
    pick(host().querySelectorAll('app-select.action')[row], label);

  it('offers active shifts and company hours, and starts today because Monday is past', async () => {
    await open();
    byTestId('shift-select')[0]
      .querySelector<HTMLButtonElement>('[data-testid="select-trigger"]')!
      .click();
    await settle(fixture);

    expect(byTestId('select-option').map((o) => o.textContent?.trim())).toEqual([
      'Morning · 06:00 – 14:00',
      'Evening · 14:00 – 22:00',
      'Company hours (no shift)',
    ]);
    expect(api.preview).not.toHaveBeenCalled();
  });

  it('shows what everyone has now and will have, and waits for every choice', async () => {
    await open();
    await chooseShift('Evening');

    expect(api.preview).toHaveBeenCalledExactlyOnceWith(
      'c1',
      { shiftId: 'evening', workingDays: [1, 2, 3, 4, 5], startsOn: TODAY, endsOn: null },
      ['nimal', 'sara', 'kamal'],
    );
    expect(host().textContent).toContain('Already on this shift');
    expect(byTestId('will-have').map((el) => el.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'EveningMon–Fri · from 5 Jan · ongoing',
      'No change',
      'EveningMon–Fri · from 5 Jan · ongoing',
    ]);
    expect(text('summary')).toBe('1 will change · 1 stays the same · 1 choice needed');
    expect(saveButton().disabled).toBe(true);
  });

  it('saves changes and kept people together, with the versions that were reviewed', async () => {
    await open();
    await chooseShift('Evening');
    await choose(0, 'Keep current');

    expect(text('summary')).toBe('1 will change · 1 stays the same · 1 skipped');
    expect(text('banner')).toContain(
      '1 person will work Evening, Mon–Fri, from 5 Jan 2027 until you change it.',
    );
    saveButton().click();
    await settle(fixture);

    expect(api.assign).toHaveBeenCalledWith('c1', {
      shiftId: 'evening',
      workingDays: [1, 2, 3, 4, 5],
      startsOn: TODAY,
      endsOn: null,
      employees: [
        { employeeId: 'nimal', version: 'v1', change: false, days: [] },
        { employeeId: 'sara', version: 'v2', change: false, days: [] },
        { employeeId: 'kamal', version: 'v3', change: true, days: [] },
      ],
    });
    expect(notifications.success).toHaveBeenCalledWith(
      'Shifts assigned — 1 changed · 1 unchanged · 1 skipped',
    );
    expect(assigned).toHaveBeenCalledOnce();
  });

  it('adjusts one proposed day, and forgets it when the day goes back to the assignment', async () => {
    await open(['kamal']);
    api.preview.mockReturnValue(of({ today: TODAY, rows: [kamal] }));
    await chooseShift('Evening');
    byTestId('expand')[0].click();
    await settle(fixture);

    // Monday the 4th is before the start date, so 13 of the 14 days can be adjusted.
    expect(byTestId('proposed-day')).toHaveLength(13);
    byTestId('proposed-day')[0].click();
    await settle(fixture);
    byTestId('day-option')[0].click();
    await settle(fixture);
    expect(byTestId('proposed-day')[0].textContent).toContain('Morning');

    byTestId('proposed-day')[1].click();
    await settle(fixture);
    byTestId('day-option').at(-1)!.click();
    await settle(fixture);
    byTestId('proposed-day')[0].click();
    await settle(fixture);
    byTestId('day-reset')[0].click();
    await settle(fixture);

    saveButton().click();
    await settle(fixture);
    expect(api.assign.mock.calls[0][1].employees[0].days).toEqual([
      { date: '2027-01-06', shiftId: null },
    ]);
  });

  it('saves nothing and asks again for the people whose schedule changed meanwhile', async () => {
    await open();
    await chooseShift('Evening');
    await choose(0, 'Change');
    api.assign.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              saved: false,
              changed: 0,
              unchanged: 0,
              skipped: 0,
              staleEmployeeIds: ['nimal'],
            },
          }),
      ),
    );
    const refreshed: ShiftPreviewRow = previewRow({
      version: 'v9',
      now: summaryOf(morning, { workingDays: [1, 2, 3, 4, 5, 6] }),
    });
    api.preview.mockReturnValue(of({ today: TODAY, rows: [refreshed, sara, kamal] }));
    saveButton().click();
    await settle(fixture);
    await settle(fixture);

    expect(text('conflict')).toContain('Nothing was saved');
    expect(byTestId('stale')).toHaveLength(1);
    expect(host().textContent).toContain('Mon–Sat · ongoing');
    expect(saveButton().disabled).toBe(true);
    expect(assigned).not.toHaveBeenCalled();

    api.assign.mockReturnValue(
      of({ saved: true, changed: 2, unchanged: 1, skipped: 0, staleEmployeeIds: [] }),
    );
    await choose(0, 'Change');
    saveButton().click();
    await settle(fixture);
    expect(api.assign.mock.calls[1][1].employees[0]).toEqual(
      expect.objectContaining({ version: 'v9', change: true }),
    );
  });

  it('asks again when another shift is chosen, but not when only the people change', async () => {
    await open();
    await chooseShift('Evening');
    await choose(0, 'Keep current');
    host().querySelector<HTMLButtonElement>('[aria-label="Remove Sara Fernando"]')!.click();
    api.preview.mockReturnValue(of({ today: TODAY, rows: [previewRow(), kamal] }));
    await settle(fixture, 250);
    await settle(fixture);
    expect(text('summary')).toContain('1 skipped');

    await chooseShift('Morning');
    expect(text('summary')).toContain('1 choice needed');
  });

  it('can put people back on company hours, which have no end date or own days', async () => {
    await open(['kamal']);
    api.preview.mockReturnValue(of({ today: TODAY, rows: [kamal] }));
    await chooseShift('Company hours');

    expect(COMPANY_HOURS).toBe('company');
    expect(api.preview).toHaveBeenCalledWith(
      'c1',
      { shiftId: null, workingDays: [], startsOn: TODAY, endsOn: null },
      ['kamal'],
    );
    expect(byTestId('has-end')[0].hasAttribute('disabled')).toBe(true);
    expect(text('banner')).toContain('1 person will follow company hours from 5 Jan 2027');
  });

  it('needs an end date before it reviews a temporary shift', async () => {
    await open(['kamal']);
    byTestId('has-end')[0].click();
    await settle(fixture);
    await chooseShift('Evening');
    expect(api.preview).not.toHaveBeenCalled();
    expect(saveButton().disabled).toBe(true);
  });

  it('ticks a whole department at once', async () => {
    await open([]);
    byTestId('pick-department')[0].click();
    await settle(fixture);

    expect(byTestId('pick-person').map((el) => (el as HTMLInputElement).checked)).toEqual([
      true,
      true,
      false,
    ]);
    expect(host().querySelector('[aria-label="Remove Nimal Perera"]')).not.toBeNull();
  });
});
