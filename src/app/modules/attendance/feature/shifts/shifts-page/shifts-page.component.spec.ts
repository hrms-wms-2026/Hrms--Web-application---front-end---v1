import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { NotificationService } from '../../../../../core/services/notification.service';
import { LegalEntityStore } from '../../../../organization/state/legal-entity.store';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { ShiftWeek } from '../../../models/shift.model';
import {
  MONDAY,
  cellOf,
  daysOf,
  early,
  evening,
  morning,
  settle,
  summaryOf,
  weekOf,
  weekRow,
} from '../shifts.testing';
import { DateRangePickerComponent } from '../../../../../shared/ui/date-range-picker/date-range-picker.component';
import { FilterBarComponent } from '../../../../../shared/ui/filter-bar/filter-bar.component';
import { ShiftsPageComponent } from './shifts-page.component';

describe('ShiftsPageComponent', () => {
  const api = {
    week: vi.fn(),
    list: vi.fn(),
    setDay: vi.fn(),
    clearDay: vi.fn(),
    people: vi.fn(),
    history: vi.fn(),
  };
  const notifications = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const company = signal<{ id: string } | null>({ id: 'c1' });
  let fixture: ComponentFixture<ShiftsPageComponent>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    company.set({ id: 'c1' });
    api.week.mockReturnValue(of(weekOf()));
    api.list.mockReturnValue(of([morning, evening, early]));
    api.setDay.mockReturnValue(of(null));
    api.clearDay.mockReturnValue(of(null));
    api.people.mockReturnValue(of({ today: '2027-01-05', departments: [], people: [] }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ShiftsApiService, useValue: api },
        { provide: NotificationService, useValue: notifications },
        { provide: LegalEntityStore, useValue: { selectedLegalEntity: company } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  async function open(week: ShiftWeek = weekOf()): Promise<void> {
    api.week.mockReturnValue(of(week));
    fixture = TestBed.createComponent(ShiftsPageComponent);
    await settle(fixture);
  }
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const cells = (): HTMLElement[] => [
    ...host().querySelectorAll<HTMLElement>('[data-testid="day-cell"]'),
  ];
  const button = (label: string): HTMLButtonElement =>
    [...host().querySelectorAll('button')].find(
      (b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label,
    )!;
  const options = (): HTMLButtonElement[] => [
    ...document.querySelectorAll<HTMLButtonElement>('[data-testid="day-option"]'),
  ];

  const pick = (from: string, to: string): void =>
    fixture.debugElement
      .query(By.directive(DateRangePickerComponent))
      .componentInstance.rangeChange.emit({ from, to });

  it('shows the week with each person, their regular shift and seven days', async () => {
    await open();

    expect(host().textContent).toContain('Mon 4 Jan');
    expect(host().textContent).toContain('Sun 10 Jan');
    expect(host().textContent).toContain('1 employee');
    expect(host().textContent).toContain('Nimal Perera');
    expect(host().textContent).toContain('Ongoing · Mon–Fri');
    expect(cells()).toHaveLength(7);
    expect(cells()[1].textContent).toContain('06:00–14:00');
    expect(cells()[6].textContent?.trim()).toBe('Off');
  });

  it('lets HR change today and later days only, never a leave day', async () => {
    const days = daysOf(morning).map((c, i) =>
      i === 3 ? cellOf(c.date, morning, { state: 'leave' }) : c,
    );
    await open(weekOf({ rows: [weekRow({ days })] }));

    // Monday is past, Thursday is leave.
    expect(cells().map((c) => c.tagName === 'BUTTON')).toEqual([
      false,
      true,
      true,
      false,
      true,
      true,
      true,
    ]);
  });

  it('is read-only for a manager', async () => {
    await open(weekOf({ canManage: false }));

    expect(cells().some((c) => c.tagName === 'BUTTON')).toBe(false);
    expect(host().querySelector('[data-testid="assign-shift"]')).toBeNull();
    expect(host().querySelector('[data-testid="manage-shifts"]')).toBeNull();
  });

  it('says when a whole week is in the past', async () => {
    await open(weekOf({ today: '2027-01-20' }));
    expect(host().querySelector('[data-testid="past-week"]')).not.toBeNull();
  });

  it('tells a temporary shift that runs from one that is planned', async () => {
    const temporary = summaryOf(evening, {
      kind: 'temporary',
      startsOn: MONDAY,
      endsOn: '2027-01-30',
    });
    await open(weekOf({ rows: [weekRow({ temporary })] }));
    expect(host().textContent).toContain('Temp: Evening until 30 Jan');

    const planned = { ...temporary, startsOn: '2027-01-18', endsOn: '2027-01-22' };
    await open(weekOf({ rows: [weekRow({ temporary: planned })] }));
    expect(host().textContent).toContain('Planned: Evening 18–22 Jan');
  });

  it('changes one day and reloads the week', async () => {
    await open();
    cells()[2].click();
    await settle(fixture);

    // The inactive shift can't be picked.
    expect(options().map((o) => o.querySelector('strong')?.textContent)).toEqual([
      'Morning',
      'Evening',
      'Off',
    ]);
    options()[1].click();
    await settle(fixture);

    expect(api.setDay).toHaveBeenCalledWith('c1', 'nimal', '2027-01-06', 'evening');
    expect(api.week).toHaveBeenCalledTimes(2);
    expect(options()).toHaveLength(0);
  });

  it('changes nothing when the shift the day already has is picked', async () => {
    await open();
    cells()[2].click();
    await settle(fixture);
    options()[0].click();
    await settle(fixture);

    expect(api.setDay).not.toHaveBeenCalled();
    expect(options()).toHaveLength(0);
  });

  it('removes a one-day change', async () => {
    const days = daysOf(morning).map((c, i) =>
      i === 2 ? cellOf(c.date, evening, { isOneDayChange: true }) : c,
    );
    await open(weekOf({ rows: [weekRow({ days })] }));
    cells()[2].click();
    await settle(fixture);
    document.querySelector<HTMLButtonElement>('[data-testid="day-reset"]')!.click();
    await settle(fixture);

    expect(api.clearDay).toHaveBeenCalledWith('c1', 'nimal', '2027-01-06');
  });

  it('keeps the day open and says why when the change is refused', async () => {
    api.setDay.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { detail: 'This shift is inactive.' } }),
      ),
    );
    await open();
    cells()[2].click();
    await settle(fixture);
    options()[1].click();
    await settle(fixture);

    expect(notifications.error).toHaveBeenCalled();
    expect(options()).toHaveLength(3);
  });

  it('goes back to page 1 when the search changes, after a pause in typing', async () => {
    await open(weekOf({ total: 60 }));
    button('Next').click();
    await settle(fixture);
    expect(api.week).toHaveBeenLastCalledWith('c1', expect.objectContaining({ page: 2 }));

    button('Search employees').click();
    await settle(fixture);
    const search = host().querySelector<HTMLInputElement>('input[aria-label="Search employees"]')!;
    search.value = 'sara';
    search.dispatchEvent(new Event('input'));
    await settle(fixture, 299);
    expect(api.week).toHaveBeenCalledTimes(2);
    await settle(fixture, 1);
    await settle(fixture);
    expect(api.week).toHaveBeenLastCalledWith(
      'c1',
      expect.objectContaining({ search: 'sara', page: 1 }),
    );
  });

  it('ignores the answer for dates that were already changed again', async () => {
    await open();
    const slow = new Subject<ShiftWeek>();
    api.week.mockReturnValueOnce(slow);
    pick('2027-01-11', '2027-01-17');
    await settle(fixture);
    api.week.mockReturnValue(
      of(weekOf({ from: '2027-01-18', to: '2027-01-24', rows: [weekRow({ name: 'Right' })] })),
    );
    pick('2027-01-18', '2027-01-24');
    await settle(fixture);
    slow.next(weekOf({ rows: [weekRow({ name: 'Too late' })] }));
    slow.complete();
    await settle(fixture);

    expect(api.week.mock.calls.map(([, filter]) => filter.from)).toEqual([
      null,
      '2027-01-11',
      '2027-01-18',
    ]);
    expect(host().textContent).toContain('Right');
    expect(host().textContent).not.toContain('Too late');
  });

  it('shows one column for every day that is picked', async () => {
    await open();
    const days = [...daysOf(morning), ...daysOf(morning)].map((c, i) => ({
      ...c,
      date: `2027-01-${String(11 + i).padStart(2, '0')}`,
    }));
    api.week.mockReturnValue(
      of(weekOf({ from: '2027-01-11', to: '2027-01-24', rows: [weekRow({ days })] })),
    );
    pick('2027-01-11', '2027-01-24');
    await settle(fixture);

    expect(api.week).toHaveBeenLastCalledWith(
      'c1',
      expect.objectContaining({ from: '2027-01-11', to: '2027-01-24' }),
    );
    expect(cells()).toHaveLength(14);
    expect(host().textContent).toContain('Sun 24 Jan');
  });

  it('refuses more than 31 days', async () => {
    await open();
    pick('2027-01-01', '2027-02-01');
    await settle(fixture);

    expect(notifications.error).toHaveBeenCalledWith('Choose up to 31 days.');
    expect(api.week).toHaveBeenCalledTimes(1);
  });

  it('filters by department', async () => {
    await open();
    const bar = fixture.debugElement.query(By.directive(FilterBarComponent))
      .componentInstance as FilterBarComponent;
    bar.fieldChanged.emit({ key: 'department', values: ['eng'] });
    await settle(fixture);
    expect(api.week).toHaveBeenLastCalledWith(
      'c1',
      expect.objectContaining({ departmentId: 'eng' }),
    );
  });

  it('filters by shift or company hours, from page 1', async () => {
    await open(weekOf({ total: 60 }));
    button('Next').click();
    await settle(fixture);
    const bar = fixture.debugElement.query(By.directive(FilterBarComponent))
      .componentInstance as FilterBarComponent;
    expect(
      bar
        .fields()
        .find((f) => f.key === 'shift')
        ?.options.map((o) => o.label),
    ).toEqual(['Morning', 'Evening', 'Early (inactive)', 'Company hours']);

    bar.fieldChanged.emit({ key: 'shift', values: ['evening'] });
    await settle(fixture);
    expect(api.week.mock.calls.at(-1)?.[1]).toMatchObject({ shiftId: 'evening', page: 1 });

    bar.fieldChanged.emit({ key: 'shift', values: ['company'] });
    await settle(fixture);
    const last = api.week.mock.calls.at(-1)?.[1];
    expect(last).toMatchObject({ companyHours: true });
    expect(last).not.toHaveProperty('shiftId');
  });

  it('points HR to creating a shift while there are none', async () => {
    api.list.mockReturnValue(of([]));
    await open();
    expect(host().querySelector('[data-testid="no-shifts"]')).not.toBeNull();
  });

  it('starts over when another company is chosen', async () => {
    await open();
    pick('2027-01-11', '2027-01-17');
    await settle(fixture);
    company.set({ id: 'c2' });
    await settle(fixture);
    await settle(fixture);

    expect(api.week.mock.calls.at(-1)?.[0]).toBe('c2');
    expect(api.list).toHaveBeenLastCalledWith('c2');
    expect(host().textContent).toContain('Nimal Perera');
  });

  describe('opened from the sidebar + menu', () => {
    const drawer = (): Element | null => host().querySelector('app-assign-shift-drawer');
    beforeEach(() =>
      TestBed.inject(Router)
        .navigateByUrl('/?create=true')
        .catch(() => false),
    );

    it('opens the assign panel', async () => {
      await open();
      expect(drawer()).not.toBeNull();
    });

    it('leaves the panel closed when there are no shifts yet', async () => {
      api.list.mockReturnValue(of([]));
      await open();
      expect(drawer()).toBeNull();
      expect(host().querySelector('[data-testid="no-shifts"]')).not.toBeNull();
    });

    it('tells someone who may only look why it did not open', async () => {
      await open(weekOf({ canManage: false }));
      expect(drawer()).toBeNull();
      expect(notifications.info).toHaveBeenCalledTimes(1);
    });
  });
});
