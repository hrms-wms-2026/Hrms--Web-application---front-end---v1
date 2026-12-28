import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { NotificationService } from '../../../../../core/services/notification.service';
import { TimePickerComponent } from '../../../../../shared/ui/time-picker/time-picker.component';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { Shift } from '../../../models/shift.model';
import { TODAY, morning, settle } from '../shifts.testing';
import { ShiftFormDrawerComponent } from './shift-form-drawer.component';
import { By } from '@angular/platform-browser';

describe('ShiftFormDrawerComponent', () => {
  const api = { create: vi.fn(), update: vi.fn() };
  const saved = vi.fn();
  let fixture: ComponentFixture<ShiftFormDrawerComponent>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    api.create.mockReturnValue(of(morning));
    api.update.mockReturnValue(of(morning));
    TestBed.configureTestingModule({
      providers: [
        { provide: ShiftsApiService, useValue: api },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  async function open(shift: Shift | null): Promise<void> {
    fixture = TestBed.createComponent(ShiftFormDrawerComponent);
    fixture.componentRef.setInput('companyId', 'c1');
    fixture.componentRef.setInput('shift', shift);
    fixture.componentRef.setInput('today', TODAY);
    fixture.componentInstance.saved.subscribe(saved);
    await settle(fixture);
  }
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const saveButton = (): HTMLButtonElement =>
    host().querySelector<HTMLButtonElement>('[data-testid="save-shift"] button')!;
  async function setName(name: string): Promise<void> {
    const input = host().querySelector<HTMLInputElement>('app-input input')!;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
  }
  async function setTimes(start: string, end: string): Promise<void> {
    const pickers = fixture.debugElement.queryAll(By.directive(TimePickerComponent));
    (pickers[0].componentInstance as TimePickerComponent).valueChange.emit(start);
    (pickers[1].componentInstance as TimePickerComponent).valueChange.emit(end);
    await settle(fixture);
  }

  it('creates a shift with a name, hours and the default break', async () => {
    await open(null);
    expect(saveButton().disabled).toBe(true);
    await setName('  Morning ');
    await setTimes('06:00', '14:00');
    expect(host().querySelector('[data-testid="working-duration"]')?.textContent).toBe('7h 30m');
    saveButton().click();
    await settle(fixture);

    expect(api.create).toHaveBeenCalledWith('c1', {
      name: 'Morning',
      colour: 'blue',
      isActive: true,
      start: '06:00',
      end: '14:00',
      breakMinutes: 30,
    });
    expect(saved).toHaveBeenCalledOnce();
  });

  it('refuses hours that end before they start', async () => {
    await open(null);
    await setName('Night');
    await setTimes('22:00', '06:00');
    expect(host().textContent).toContain('End time must be after the start time.');
    expect(saveButton().disabled).toBe(true);
  });

  it('sends no hours when only the name changes', async () => {
    await open(morning);
    await setName('Early bird');
    saveButton().click();
    await settle(fixture);
    expect(api.update).toHaveBeenCalledWith('c1', 'morning', {
      name: 'Early bird',
      colour: 'blue',
      isActive: true,
      hours: null,
    });
  });

  it('asks from when new hours apply and shows the old ones next to them', async () => {
    await open(morning);
    expect(host().querySelector('[data-testid="times-change"]')).toBeNull();
    await setTimes('07:00', '15:00');
    const box = host().querySelector('[data-testid="times-change"]')?.textContent;
    expect(box).toContain('06:00–14:00');
    expect(box).toContain('07:00–15:00');
    saveButton().click();
    await settle(fixture);
    expect(api.update.mock.calls[0][2].hours).toEqual({
      from: TODAY,
      start: '07:00',
      end: '15:00',
      breakMinutes: 30,
    });
  });

  it('keeps the form open with the reason when the name is taken', async () => {
    api.create.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { title: 'A shift with this name already exists.' },
          }),
      ),
    );
    await open(null);
    await setName('Morning');
    await setTimes('06:00', '14:00');
    saveButton().click();
    await settle(fixture);
    expect(host().querySelector('[role="alert"]')?.textContent).toContain('already exists');
    expect(saved).not.toHaveBeenCalled();
  });
});
