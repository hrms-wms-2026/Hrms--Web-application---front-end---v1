import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { NotificationService } from '../../../../core/services/notification.service';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { TimePickerComponent } from '../../../../shared/ui/time-picker/time-picker.component';
import { WEEKDAY_OPTIONS } from '../../../organization/utils/general-settings-options';
import { EmployeeWorkScheduleApiService } from '../../data-access/employee-work-schedule-api.service';
import {
  EmployeeWorkScheduleDay,
  EmployeeWorkScheduleRequest,
  EmployeeWorkScheduleVersion,
} from '../../models/employee-work-schedule.model';
import { toApiTime, toPickerTime } from './employee-work-schedule.utils';

/** What the popup edits: `version: null` adds a new change. */
export interface WorkScheduleEditTarget {
  readonly version: EmployeeWorkScheduleVersion | null;
}

/** Add or edit one work schedule change: from a date (today or later), either the company default or own hours. */
@Component({
  selector: 'app-employee-work-schedule-edit-modal',
  standalone: true,
  imports: [
    ButtonComponent,
    DatePickerComponent,
    InputComponent,
    ModalComponent,
    TimePickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal [open]="!!target()" [title]="title()" size="md" (closed)="close()">
      <form
        class="flex flex-col gap-4"
        (submit)="$event.preventDefault(); submit()"
        data-testid="work-schedule-form"
      >
        <app-date-picker
          label="Starts on"
          panelLabel="Choose the start date"
          [required]="true"
          [minDate]="minDate()"
          [value]="effectiveFrom()"
          (valueChange)="effectiveFrom.set($event)"
          [error]="dateError()"
        />

        <label class="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
          <input
            type="checkbox"
            data-testid="use-company-default"
            [checked]="usesCompanyDefault()"
            (change)="usesCompanyDefault.set($any($event.target).checked)"
          />
          Use company default hours
        </label>

        @if (usesCompanyDefault()) {
          <p class="text-xs text-[var(--color-text-secondary)]">
            From this date the employee follows their legal entity's hours again, including later
            changes to them.
          </p>
        } @else {
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <app-time-picker
              label="Start"
              format="24h"
              [required]="true"
              [value]="start()"
              (valueChange)="start.set($event)"
            />
            <app-time-picker
              label="End"
              format="24h"
              [required]="true"
              [value]="end()"
              (valueChange)="end.set($event)"
              [error]="hoursError()"
            />
          </div>
          <app-input
            label="Break (minutes)"
            type="number"
            [value]="breakMinutes()"
            (valueChange)="breakMinutes.set($event)"
            [error]="breakError()"
          />
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-[var(--color-text-primary)]">
              Working days
            </legend>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Working days">
              @for (day of weekdays; track day.value) {
                <button
                  type="button"
                  class="rounded-full border px-3 py-1 text-xs font-semibold"
                  [class.border-[var(--color-accent)]]="isDaySelected(day.value)"
                  [class.bg-[var(--color-accent-subtle)]]="isDaySelected(day.value)"
                  [class.text-[var(--color-accent)]]="isDaySelected(day.value)"
                  [class.border-[var(--color-border)]]="!isDaySelected(day.value)"
                  [class.text-[var(--color-text-secondary)]]="!isDaySelected(day.value)"
                  [attr.aria-pressed]="isDaySelected(day.value)"
                  (click)="toggleDay(day.value)"
                >
                  {{ day.shortLabel }}
                </button>
              }
            </div>
            @if (!workingDays().length) {
              <p class="mt-1 text-xs text-[var(--color-danger-text)]">
                Choose at least one working day.
              </p>
            }
          </fieldset>
        }

        <div class="mt-2 flex justify-end gap-2">
          <app-button variant="secondary" (click)="close()">Cancel</app-button>
          <app-button type="submit" [loading]="saving()" [disabled]="!canSubmit() || saving()"
            >Save</app-button
          >
        </div>
      </form>
    </app-modal>
  `,
})
export class EmployeeWorkScheduleEditModalComponent {
  private readonly api = inject(EmployeeWorkScheduleApiService);
  private readonly notifications = inject(NotificationService);

  readonly employeeId = input.required<string>();
  readonly target = input<WorkScheduleEditTarget | null>(null);
  /** Earliest start date: today in the employee's legal entity (yyyy-MM-dd). */
  readonly minDate = input.required<string>();
  /** Prefills a new change with the legal entity's hours. */
  readonly companyDefault = input<EmployeeWorkScheduleDay | null>(null);

  readonly saved = output<void>();
  readonly closed = output<void>();

  readonly weekdays = WEEKDAY_OPTIONS;
  readonly effectiveFrom = signal('');
  readonly usesCompanyDefault = signal(false);
  readonly start = signal('');
  readonly end = signal('');
  readonly breakMinutes = signal('');
  readonly workingDays = signal<readonly number[]>([]);
  readonly saving = signal(false);

  readonly title = computed(() =>
    this.target()?.version ? 'Edit work schedule change' : 'New work schedule change',
  );

  readonly dateError = computed(() => {
    const date = this.effectiveFrom();
    return date && date < this.minDate() ? 'Choose today or a later date.' : '';
  });

  readonly hoursError = computed(() =>
    this.start() && this.end() && this.start() >= this.end()
      ? 'End must be after start (same day).'
      : '',
  );

  /** The break in whole minutes, or null when it isn't a valid number below the shift length. */
  private readonly breakValue = computed<number | null>(() => {
    const raw = this.breakMinutes().trim();
    if (raw === '') return 0;
    const minutes = Number(raw);
    if (!Number.isInteger(minutes) || minutes < 0) return null;
    if (this.start() && this.end() && !this.hoursError() && minutes >= this.shiftMinutes())
      return null;
    return minutes;
  });

  readonly breakError = computed(() =>
    this.breakValue() === null ? 'Use whole minutes, shorter than the working hours.' : '',
  );

  readonly canSubmit = computed(() => {
    if (!this.effectiveFrom() || this.dateError()) return false;
    if (this.usesCompanyDefault()) return true;
    return (
      !!this.start() &&
      !!this.end() &&
      !this.hoursError() &&
      this.breakValue() !== null &&
      this.workingDays().length > 0
    );
  });

  constructor() {
    effect(() => {
      const target = this.target();
      if (target) untracked(() => this.reset(target));
    });
  }

  isDaySelected(day: number): boolean {
    return this.workingDays().includes(day);
  }

  toggleDay(day: number): void {
    const days = this.workingDays();
    this.workingDays.set(
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b),
    );
  }

  close(): void {
    this.closed.emit();
  }

  async submit(): Promise<void> {
    const target = this.target();
    if (!target || !this.canSubmit() || this.saving()) return;
    const body = this.request();
    this.saving.set(true);
    try {
      if (target.version) {
        await firstValueFrom(this.api.update(this.employeeId(), target.version.id, body));
      } else {
        await firstValueFrom(this.api.add(this.employeeId(), body));
      }
      this.notifications.success('Work schedule saved.');
      this.saved.emit();
    } catch (err) {
      this.notifications.error(toSafeErrorMessage(err, 'Could not save the work schedule.'));
    } finally {
      this.saving.set(false);
    }
  }

  private shiftMinutes(): number {
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    return minutes(this.end()) - minutes(this.start());
  }

  private request(): EmployeeWorkScheduleRequest {
    if (this.usesCompanyDefault()) {
      return {
        effectiveFrom: this.effectiveFrom(),
        usesCompanyDefault: true,
        start: null,
        end: null,
        breakMinutes: null,
        workingDays: null,
      };
    }
    return {
      effectiveFrom: this.effectiveFrom(),
      usesCompanyDefault: false,
      start: toApiTime(this.start()),
      end: toApiTime(this.end()),
      breakMinutes: this.breakValue(),
      workingDays: [...this.workingDays()],
    };
  }

  private reset(target: WorkScheduleEditTarget): void {
    const source = target.version ?? this.companyDefault();
    this.effectiveFrom.set(target.version?.effectiveFrom ?? '');
    this.usesCompanyDefault.set(target.version?.usesCompanyDefault ?? false);
    this.start.set(toPickerTime(source?.start ?? null));
    this.end.set(toPickerTime(source?.end ?? null));
    this.breakMinutes.set(source?.breakMinutes != null ? String(source.breakMinutes) : '');
    this.workingDays.set([...(source?.workingDays ?? [])]);
  }
}
