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
import { FormsModule } from '@angular/forms';
import { NotificationService } from '../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { AttendanceHistoryRow } from '../../models/time-tracking.model';
import { TimeTrackingStore } from '../../state/time-tracking.store';
import {
  DISPLAY_TIMEZONE_FALLBACK,
  formatClockTime,
  localDateTimeToIso,
  validDisplayTimezone,
} from '../../utils/attendance-formatters';

/** An approver enters the clock-out a covered employee missed; no request from the employee is needed. */
@Component({
  selector: 'app-missed-clock-out-form',
  standalone: true,
  imports: [ButtonComponent, FormsModule],
  templateUrl: './missed-clock-out-form.component.html',
  styleUrl: './missed-clock-out-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissedClockOutFormComponent {
  protected readonly store = inject(TimeTrackingStore);
  private readonly notifications = inject(NotificationService);

  readonly employeeId = input.required<string>();
  readonly employeeName = input.required<string>();
  readonly row = input.required<AttendanceHistoryRow>();
  readonly timezone = input<string>(DISPLAY_TIMEZONE_FALLBACK);
  readonly saved = output<void>();
  readonly cancelled = output<void>();

  /** Starts at the end of that day's work hours. */
  protected readonly time = linkedSignal(() => this.row().scheduledEndTime ?? '');
  protected readonly reason = signal('');
  protected readonly submitted = signal(false);
  protected readonly serverError = signal('');

  protected readonly clockIn = computed(() =>
    formatClockTime(this.row().clockInAt, this.timezone()),
  );
  private readonly clockOutAt = computed(() =>
    /^\d{2}:\d{2}$/.test(this.time())
      ? localDateTimeToIso(
          this.row().workDate,
          this.time(),
          validDisplayTimezone(this.timezone()) ?? DISPLAY_TIMEZONE_FALLBACK,
        )
      : null,
  );
  protected readonly timeError = computed(() => {
    const at = this.clockOutAt();
    if (!at) return 'Enter the clock-out time.';
    const clockInAt = this.row().clockInAt;
    return clockInAt && new Date(at) <= new Date(clockInAt)
      ? `The clock-out must be after the clock-in at ${this.clockIn()}.`
      : '';
  });
  protected readonly reasonError = computed(() => (this.reason().trim() ? '' : 'Enter a reason.'));

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.serverError.set('');
    const clockOutAt = this.clockOutAt();
    if (this.timeError() || this.reasonError() || !clockOutAt) return;
    const result = await this.store.enterMissedClockOut({
      employeeId: this.employeeId(),
      workDate: this.row().workDate,
      clockOutAt,
      reason: this.reason().trim(),
    });
    if (!result) {
      this.serverError.set(
        this.store.correctionError() || 'Could not save the clock-out. Try again.',
      );
      return;
    }
    this.notifications.success(`Clock-out saved for ${this.employeeName()}.`);
    this.saved.emit();
  }
}
