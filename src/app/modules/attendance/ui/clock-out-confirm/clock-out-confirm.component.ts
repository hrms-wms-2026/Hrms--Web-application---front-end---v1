import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { TimeTrackingStore } from '../../state/time-tracking.store';
import { AttendanceCorrectionModalComponent } from '../attendance-correction-modal/attendance-correction-modal.component';
import { AttendanceCorrectionType } from '../../models/attendance-correction.model';
import { formatDate } from '../../utils/attendance-formatters';

/** Which confirmation is open: today's clock-out, or an earlier work day left open. */
export type ClockOutConfirmMode = 'today' | 'previous';

/**
 * The Clock Out button's confirmation, shared by every screen that has one. Call `start()` from the button.
 *
 * - Today's session is open: "Clock Out Confirmation" - once clocked out, no second clock-in today.
 * - Only an earlier work day is open (forgot to clock out): "Previous workday still active". That session
 *   is never closed with "now" (that would count the whole gap as worked time); Resolve opens the existing
 *   attendance correction form as a clock-out correction for that day, under the usual approval policy.
 */
@Component({
  selector: 'app-clock-out-confirm',
  standalone: true,
  imports: [ModalComponent, ButtonComponent, AttendanceCorrectionModalComponent],
  templateUrl: './clock-out-confirm.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClockOutConfirmComponent {
  protected readonly store = inject(TimeTrackingStore);

  protected readonly mode = signal<ClockOutConfirmMode | null>(null);
  protected readonly errorMessage = signal('');
  /** The clock-out request is in flight (also blocks a second click). */
  protected readonly submitting = signal(false);

  protected readonly correctionOpen = signal(false);
  protected readonly correctionWorkDate = signal('');
  protected readonly correctionType = signal<AttendanceCorrectionType>('clock_out');

  /** The earlier work day still open, unless a clock-out correction for it is already waiting. */
  protected readonly previousSession = computed(() => {
    const previous = this.store.today()?.previousOpenSession;
    return previous && !previous.correctionPending ? previous : null;
  });

  protected readonly previousSessionDate = computed(() => {
    const previous = this.previousSession();
    return previous ? formatDate(previous.workDate) : '';
  });

  /** Opens "Previous workday still active" for an earlier day left open (no-op when there is none). */
  openPrevious(): void {
    if (!this.previousSession()) return;
    this.errorMessage.set('');
    this.mode.set('previous');
  }

  /** Opens the right confirmation for the employee's current state. */
  start(): void {
    if (this.submitting() || this.store.actionLoading()) return;
    this.errorMessage.set('');
    const today = this.store.today();
    if (today?.canClockOut) {
      this.mode.set('today');
    } else if (this.previousSession()) {
      this.mode.set('previous');
    } else {
      // Nothing this screen knows to be open: let the backend say why (and refresh the card).
      void this.store.clockOut();
    }
  }

  protected cancel(): void {
    if (this.submitting()) return;
    this.mode.set(null);
    this.errorMessage.set('');
  }

  protected async confirmClockOut(): Promise<void> {
    if (this.submitting() || this.store.actionLoading()) return;
    this.submitting.set(true);
    this.errorMessage.set('');
    try {
      const ok = await this.store.clockOut();
      if (ok) {
        this.mode.set(null);
        return;
      }
      const failure = this.store.todayError() ?? 'Could not clock out. Try again.';
      // The card may have been open since an earlier day: re-read what is actually open.
      await this.store.loadToday();
      if (!this.store.today()?.canClockOut && this.previousSession()) {
        this.mode.set('previous');
      } else {
        this.errorMessage.set(failure);
      }
    } finally {
      this.submitting.set(false);
    }
  }

  protected resolvePrevious(): void {
    const previous = this.previousSession();
    if (!previous) return;
    this.mode.set(null);
    this.correctionType.set('clock_out');
    this.correctionWorkDate.set(previous.workDate);
    this.correctionOpen.set(true);
  }

  protected closeCorrection(): void {
    this.correctionOpen.set(false);
  }

  protected onCorrectionSubmitted(): void {
    this.correctionOpen.set(false);
    // The previous session is now pending approval (or closed, when no approval is needed): Clock In returns.
    void this.store.loadToday();
  }
}
