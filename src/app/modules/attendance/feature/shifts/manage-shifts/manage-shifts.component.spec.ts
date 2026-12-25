import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { NotificationService } from '../../../../../core/services/notification.service';
import { LegalEntityStore } from '../../../../organization/state/legal-entity.store';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { early, evening, morning, settle, weekOf } from '../shifts.testing';
import { ManageShiftsComponent } from './manage-shifts.component';

describe('ManageShiftsComponent', () => {
  const api = { list: vi.fn(), week: vi.fn(), setActive: vi.fn() };
  let fixture: ComponentFixture<ManageShiftsComponent>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    api.list.mockReturnValue(of([morning, evening, early]));
    api.week.mockReturnValue(of(weekOf()));
    api.setActive.mockReturnValue(of(morning));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ShiftsApiService, useValue: api },
        {
          provide: NotificationService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
        { provide: LegalEntityStore, useValue: { selectedLegalEntity: signal({ id: 'c1' }) } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  async function open(): Promise<void> {
    fixture = TestBed.createComponent(ManageShiftsComponent);
    await settle(fixture);
  }
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (id: string): HTMLButtonElement[] => [
    ...host().querySelectorAll<HTMLButtonElement>(`[data-testid="${id}"]`),
  ];

  it('lists every shift with its hours, state and use', async () => {
    await open();
    const text = host().textContent ?? '';
    expect(all('shift-active').map((b) => b.getAttribute('aria-checked'))).toEqual([
      'true',
      'true',
      'false',
    ]);
    expect(text).toContain('30 min');
    expect(text).toContain('8 employees');
    expect(text).toContain('3 shifts');
  });

  it('shows a planned change of hours', async () => {
    const upcomingTimes = [{ from: '2027-02-01', start: '07:00', end: '15:00', breakMinutes: 30 }];
    api.list.mockReturnValue(of([{ ...morning, upcomingTimes }]));
    await open();
    expect(host().textContent).toContain('From 1 Feb: 07:00–15:00');
  });

  it('asks before deactivating, and activates at once', async () => {
    await open();
    all('shift-active')[0].click();
    await settle(fixture);
    expect(api.setActive).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Morning is currently assigned to 8 employees.');
    document.querySelector<HTMLButtonElement>('[data-testid="confirm-deactivate"] button')!.click();
    await settle(fixture);
    expect(api.setActive).toHaveBeenLastCalledWith('c1', 'morning', false);

    all('shift-active')[2].click();
    await settle(fixture);
    expect(api.setActive).toHaveBeenLastCalledWith('c1', 'early', true);
  });

  it('offers no changes to someone who may only look', async () => {
    api.week.mockReturnValue(of(weekOf({ canManage: false })));
    await open();
    expect(all('edit-shift')).toHaveLength(0);
    expect(all('create-shift')).toHaveLength(0);
    expect(all('shift-active').every((b) => b.disabled)).toBe(true);
  });

  it('filters by name', async () => {
    await open();
    const search = host().querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = ' EVE ';
    search.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(all('shift-active')).toHaveLength(1);
  });

  it('opens the new shift form from the sidebar + menu', async () => {
    await TestBed.inject(Router)
      .navigateByUrl('/?create=true')
      .catch(() => false);
    await open();
    expect(host().querySelector('app-shift-form-drawer')).not.toBeNull();
  });
});
