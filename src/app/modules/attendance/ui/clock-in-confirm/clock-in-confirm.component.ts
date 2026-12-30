import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { TimeTrackingStore } from '../../state/time-tracking.store';
import { AttendanceTodayTimeOff } from '../../models/time-tracking.model';
import { formatDateTime } from '../../utils/attendance-formatters';

/**
 * The Clock In button's action, shared by every screen that has one. Call `start()` from the button: it clocks in
 * straight away, except during approved time off, where it first asks whether the person is really working.
 */
@Component({
  selector: 'app-clock-in-confirm',
  standalone: true,
  imports: [ModalComponent, ButtonComponent],
  templateUrl: './clock-in-confirm.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClockInConfirmComponent {
  protected readonly store = inject(TimeTrackingStore);

  protected readonly timeOff = signal<AttendanceTodayTimeOff | null>(null);
  protected readonly errorMessage = signal('');
  /** The clock-in request is in flight (also blocks a second click). */
  protected readonly submitting = signal(false);

  protected readonly endsAt = computed(() => {
    const timeOff = this.timeOff();
    return timeOff ? formatDateTime(timeOff.endAt, this.store.today()?.timezone ?? 'UTC') : '';
  });

  start(): void {
    if (this.submitting() || this.store.actionLoading()) return;
    this.errorMessage.set('');
    const timeOff = this.currentTimeOff();
    if (timeOff) this.timeOff.set(timeOff);
    else void this.store.clockIn();
  }

  protected cancel(): void {
    if (this.submitting()) return;
    this.timeOff.set(null);
  }

  protected async confirm(): Promise<void> {
    if (this.submitting() || this.store.actionLoading()) return;
    this.submitting.set(true);
    this.errorMessage.set('');
    try {
      if (await this.store.clockIn()) this.timeOff.set(null);
      else this.errorMessage.set(this.store.todayError() ?? 'Could not clock in. Try again.');
    } finally {
      this.submitting.set(false);
    }
  }

  /** Time off running now, or later today when it covers the start of the day (arriving early for a day off).
   *  A normal morning before an afternoon off does not ask. */
  private currentTimeOff(): AttendanceTodayTimeOff | null {
    const now = Date.now();
    return (
      (this.store.today()?.timeOff ?? []).find(
        (t) => now < Date.parse(t.endAt) && (t.coversDayStart || now >= Date.parse(t.startAt)),
      ) ?? null
    );
  }
}
