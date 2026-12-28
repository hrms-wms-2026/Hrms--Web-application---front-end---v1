import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../../core/services/error-handler.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { DatePickerComponent } from '../../../../../shared/ui/date-picker/date-picker.component';
import { InputComponent } from '../../../../../shared/ui/input/input.component';
import { SelectComponent, SelectOption } from '../../../../../shared/ui/select/select.component';
import { TimePickerComponent } from '../../../../../shared/ui/time-picker/time-picker.component';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { Shift, ShiftColour, ShiftHours } from '../../../models/shift.model';
import { ShiftDrawerComponent } from '../../../ui/shift-drawer/shift-drawer.component';
import {
  SHIFT_COLOURS,
  SHIFT_TONE_STYLES,
  addDays,
  durationText,
  hoursText,
  longDate,
  minutesOfDay,
  shiftHoursOn,
  shortDate,
} from '../../../utils/shift.util';

export const SHIFT_NAME_MAX = 60;
const BREAK_CHOICES = [0, 15, 30, 45, 60, 75, 90, 120];

/** Creates a shift, or edits one. New hours start on a chosen date; earlier days keep the old ones. */
@Component({
  selector: 'app-shift-form-drawer',
  standalone: true,
  imports: [
    ButtonComponent,
    DatePickerComponent,
    InputComponent,
    SelectComponent,
    ShiftDrawerComponent,
    TimePickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shift-form-drawer.component.html',
  styleUrl: './shift-form-drawer.component.css',
})
export class ShiftFormDrawerComponent {
  private readonly api = inject(ShiftsApiService);
  private readonly notifications = inject(NotificationService);

  readonly companyId = input.required<string>();
  /** null creates a new shift. */
  readonly shift = input<Shift | null>(null);
  /** Today for the company (yyyy-MM-dd): the earliest day new hours can start. */
  readonly today = input.required<string>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly nameMax = SHIFT_NAME_MAX;
  protected readonly name = linkedSignal(() => this.shift()?.name ?? '');
  protected readonly start = linkedSignal(() => this.shift()?.start ?? '');
  protected readonly end = linkedSignal(() => this.shift()?.end ?? '');
  protected readonly breakMinutes = linkedSignal(() => this.shift()?.breakMinutes ?? 30);
  protected readonly colour = linkedSignal<ShiftColour>(() => this.shift()?.colour ?? 'blue');
  protected readonly isActive = linkedSignal(() => this.shift()?.isActive ?? true);
  protected readonly applyFrom = linkedSignal(() => this.today());
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly colours = SHIFT_COLOURS;
  protected readonly tones = SHIFT_TONE_STYLES;
  protected readonly shortDate = shortDate;
  protected readonly longDate = longDate;
  protected readonly hours = hoursText;

  protected readonly breakOptions = computed<readonly SelectOption[]>(() =>
    [...new Set([...BREAK_CHOICES, this.breakMinutes()])]
      .sort((a, b) => a - b)
      .map((m) => ({ value: String(m), label: m ? `${m} min` : 'No break' })),
  );

  private readonly length = computed(() =>
    this.start() && this.end() ? minutesOfDay(this.end()) - minutesOfDay(this.start()) : null,
  );
  protected readonly endError = computed(() => {
    const length = this.length();
    return length !== null && length <= 0 ? 'End time must be after the start time.' : '';
  });
  protected readonly breakError = computed(() => {
    const length = this.length();
    return length !== null && length > 0 && this.breakMinutes() >= length
      ? 'The break must be shorter than the shift.'
      : '';
  });
  protected readonly duration = computed(() => {
    const length = this.length();
    return length === null || this.endError() || this.breakError()
      ? '–'
      : durationText(length - this.breakMinutes());
  });

  protected readonly hoursChanged = computed(() => {
    const shift = this.shift();
    return (
      !!shift &&
      (shift.start !== this.start() ||
        shift.end !== this.end() ||
        shift.breakMinutes !== this.breakMinutes())
    );
  });
  /** The hours that apply until the chosen date, for the before/after box. */
  protected readonly before = computed<ShiftHours | null>(() => {
    const shift = this.shift();
    return shift && this.applyFrom() ? shiftHoursOn(shift, addDays(this.applyFrom(), -1)) : null;
  });
  protected readonly dateError = computed(() =>
    this.hoursChanged() && this.applyFrom() < this.today() ? 'Choose today or a later date.' : '',
  );

  protected readonly canSave = computed(
    () =>
      !!this.name().trim() &&
      this.name().trim().length <= SHIFT_NAME_MAX &&
      !!this.start() &&
      !!this.end() &&
      !this.endError() &&
      !this.breakError() &&
      !this.dateError() &&
      !this.saving(),
  );

  protected async save(): Promise<void> {
    if (!this.canSave()) return;
    const shift = this.shift();
    const details = {
      name: this.name().trim(),
      colour: this.colour(),
      isActive: this.isActive(),
    };
    const hours: ShiftHours = {
      start: this.start(),
      end: this.end(),
      breakMinutes: this.breakMinutes(),
    };
    this.saving.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        shift
          ? this.api.update(this.companyId(), shift.id, {
              ...details,
              hours: this.hoursChanged() ? { ...hours, from: this.applyFrom() } : null,
            })
          : this.api.create(this.companyId(), { ...details, ...hours }),
      );
      this.notifications.success(shift ? 'Shift saved.' : `${details.name} created.`);
      this.saved.emit();
    } catch (error) {
      this.error.set(toSafeErrorMessage(error, 'Could not save the shift.'));
    } finally {
      this.saving.set(false);
    }
  }
}
