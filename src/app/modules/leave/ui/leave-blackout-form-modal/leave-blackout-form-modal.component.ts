import { ChangeDetectionStrategy, Component, computed, input, OnInit, output, signal } from '@angular/core';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { LeaveBlackoutImpactResponse, LeaveBlackoutResponse, SaveLeaveBlackoutRequest } from '../../models/leave-blackout.model';

export interface BlackoutScopeOption {
  readonly id: string;
  readonly label: string;
}

export const BLACKOUT_NAME_MAX = 100;
export const BLACKOUT_REASON_MAX = 200;

/**
 * Create / edit a company blackout (MTG-12). Saving first asks the page for the impact (DEC-131); when requests
 * overlap, the page passes it back in `impact` and this modal shows it before the final save.
 */
@Component({
  selector: 'app-leave-blackout-form-modal',
  standalone: true,
  imports: [ButtonComponent, DatePickerComponent, ModalComponent],
  templateUrl: './leave-blackout-form-modal.component.html',
  styleUrl: './leave-blackout-form-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LeaveBlackoutFormModalComponent implements OnInit {
  readonly blackout = input<LeaveBlackoutResponse | null>(null);
  readonly companies = input<readonly BlackoutScopeOption[]>([]);
  readonly departments = input<readonly BlackoutScopeOption[]>([]);
  readonly leaveTypes = input<readonly BlackoutScopeOption[]>([]);
  readonly busy = input(false);
  readonly serverError = input<string | null>(null);
  /** Set by the page once overlapping requests were found; shown before the final save. */
  readonly impact = input<LeaveBlackoutImpactResponse | null>(null);

  /** First Save: the page checks the impact. */
  readonly saveRequested = output<SaveLeaveBlackoutRequest>();
  /** "Save blackout" after the impact was shown. */
  readonly confirmed = output<SaveLeaveBlackoutRequest>();
  /** "Back" from the impact panel to the form. */
  readonly impactDismissed = output<void>();
  readonly cancelled = output<void>();

  readonly nameMax = BLACKOUT_NAME_MAX;
  readonly reasonMax = BLACKOUT_REASON_MAX;

  readonly name = signal('');
  readonly startDate = signal('');
  readonly endDate = signal('');
  readonly reason = signal('');
  readonly legalEntityIds = signal<readonly string[]>([]);
  readonly departmentIds = signal<readonly string[]>([]);
  readonly leaveTypeIds = signal<readonly string[]>([]);
  readonly submitted = signal(false);

  readonly isEdit = computed(() => this.blackout() !== null);

  readonly nameError = computed(() => {
    if (!this.submitted()) return '';
    if (!this.name().trim()) return 'Name is required.';
    return this.name().trim().length > BLACKOUT_NAME_MAX ? `Name cannot exceed ${BLACKOUT_NAME_MAX} characters.` : '';
  });

  readonly dateError = computed(() => {
    if (!this.submitted()) return '';
    if (!this.startDate() || !this.endDate()) return 'Choose the first and last day.';
    return this.endDate() < this.startDate() ? 'The last day must be on or after the first day.' : '';
  });

  readonly reasonError = computed(() =>
    this.reason().length > BLACKOUT_REASON_MAX ? `Reason cannot exceed ${BLACKOUT_REASON_MAX} characters.` : ''
  );

  readonly impactMessage = computed(() => {
    const impact = this.impact();
    if (!impact) return '';
    const approved = `${impact.approvedCount} approved`;
    const pending = `${impact.pendingCount} pending`;
    const verb = impact.approvedCount + impact.pendingCount === 1 ? 'overlaps' : 'overlap';
    return `${approved} and ${pending} request${impact.approvedCount + impact.pendingCount === 1 ? '' : 's'} ${verb}. ` +
      'Approved leave stays approved; approvers will see a warning on pending ones.';
  });

  ngOnInit(): void {
    const b = this.blackout();
    if (!b) return;
    this.name.set(b.name);
    this.startDate.set(b.startDate);
    this.endDate.set(b.endDate);
    this.reason.set(b.reason ?? '');
    this.legalEntityIds.set(b.legalEntityIds);
    this.departmentIds.set(b.departmentIds);
    this.leaveTypeIds.set(b.leaveTypeIds);
  }

  onStartDateChange(value: string): void {
    this.startDate.set(value);
    // A one-day blackout is the common case: fill the last day until the user picks one.
    if (value && (!this.endDate() || this.endDate() < value)) this.endDate.set(value);
  }

  isChecked(list: readonly string[], id: string): boolean {
    return list.includes(id);
  }

  toggle(target: 'legalEntityIds' | 'departmentIds' | 'leaveTypeIds', id: string): void {
    this[target].update((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  onSave(): void {
    this.submitted.set(true);
    if (this.nameError() || this.dateError() || this.reasonError()) return;
    this.saveRequested.emit(this.value());
  }

  onConfirm(): void {
    this.confirmed.emit(this.value());
  }

  private value(): SaveLeaveBlackoutRequest {
    return {
      name: this.name().trim(),
      startDate: this.startDate(),
      endDate: this.endDate(),
      reason: this.reason().trim() || null,
      legalEntityIds: this.legalEntityIds(),
      departmentIds: this.departmentIds(),
      leaveTypeIds: this.leaveTypeIds()
    };
  }
}
