import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ApiError } from '../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import {
  AppValidators,
  applyServerFieldErrors,
  fieldError,
  validationMessage,
} from '../../../../shared/utils/validators';
import {
  LeaveBlackoutImpactResponse,
  LeaveBlackoutResponse,
  SaveLeaveBlackoutRequest,
} from '../../models/leave-blackout.model';
import { LEAVE_BLACKOUT_LIMITS } from '../../utils/leave-limits';

/**
 * Create / edit a company blackout (MTG-12). Saving first asks the page for the impact (DEC-131); when requests
 * overlap, the page passes it back in `impact` and this modal shows it before the final save.
 *
 * Every blackout applies to everyone for now: the form has no company, department or leave type pickers. An
 * edited blackout keeps whatever scope it already had, so editing never widens or narrows it silently.
 */
@Component({
  selector: 'app-leave-blackout-form-modal',
  standalone: true,
  imports: [
    ButtonComponent,
    DatePickerComponent,
    InputComponent,
    ModalComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './leave-blackout-form-modal.component.html',
  styleUrls: ['../time-off-chrome.css', './leave-blackout-form-modal.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveBlackoutFormModalComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  readonly blackout = input<LeaveBlackoutResponse | null>(null);
  readonly busy = input(false);
  /** The store's ApiError for the last failed save: field messages go next to their fields (task 20). */
  readonly serverError = input<ApiError | null>(null);
  /** Set by the page once overlapping requests were found; shown before the final save. */
  readonly impact = input<LeaveBlackoutImpactResponse | null>(null);

  /** First Save: the page checks the impact. */
  readonly saveRequested = output<SaveLeaveBlackoutRequest>();
  /** "Save blackout" after the impact was shown. */
  readonly confirmed = output<SaveLeaveBlackoutRequest>();
  /** "Back" from the impact panel to the form. */
  readonly impactDismissed = output<void>();
  readonly cancelled = output<void>();

  readonly limits = LEAVE_BLACKOUT_LIMITS;
  protected readonly fieldError = fieldError;

  readonly form = this.fb.nonNullable.group(
    {
      name: ['', AppValidators.name(LEAVE_BLACKOUT_LIMITS.nameMax)],
      startDate: ['', AppValidators.requiredText()],
      endDate: ['', AppValidators.requiredText()],
      reason: ['', AppValidators.maxLength(LEAVE_BLACKOUT_LIMITS.reasonMax)],
    },
    {
      validators: AppValidators.dateRange(
        'startDate',
        'endDate',
        LEAVE_BLACKOUT_LIMITS.maxSpanDays,
      ),
    },
  );

  /** A message from a refused save that matches no field, shown above the footer. */
  protected readonly serverFormError = signal<string | null>(null);

  readonly isEdit = computed(() => this.blackout() !== null);

  readonly impactMessage = computed(() => {
    const impact = this.impact();
    if (!impact) return '';
    const total = impact.approvedCount + impact.pendingCount;
    return (
      `${impact.approvedCount} approved and ${impact.pendingCount} pending request${total === 1 ? '' : 's'} ` +
      `${total === 1 ? 'overlaps' : 'overlap'}. Approved time off stays approved; approvers will see a warning on pending ones.`
    );
  });

  constructor() {
    effect(() => {
      const error = this.serverError();
      this.serverFormError.set(
        error
          ? applyServerFieldErrors(this.form, error, ['name', 'startDate', 'endDate', 'reason'])
          : null,
      );
    });
  }

  ngOnInit(): void {
    const b = this.blackout();
    if (!b) return;
    this.form.setValue({
      name: b.name,
      startDate: b.startDate,
      endDate: b.endDate,
      reason: b.reason ?? '',
    });
  }

  /** The last day's message: missing first, then the range rules on the group. */
  endDateError(): string {
    const end = this.form.controls.endDate;
    if (!end.touched) return '';
    return fieldError(end, 'Last day') || validationMessage(this.form.errors, 'Last day');
  }

  onStartDateChange(value: string): void {
    this.form.controls.startDate.setValue(value);
    this.form.controls.startDate.markAsTouched();
    // A one-day blackout is the common case: fill the last day until the user picks one.
    const end = this.form.controls.endDate;
    if (value && (!end.value || end.value < value)) end.setValue(value);
  }

  onEndDateChange(value: string): void {
    this.form.controls.endDate.setValue(value);
    this.form.controls.endDate.markAsTouched();
  }

  onSave(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saveRequested.emit(this.value());
  }

  onConfirm(): void {
    this.confirmed.emit(this.value());
  }

  private value(): SaveLeaveBlackoutRequest {
    const { name, startDate, endDate, reason } = this.form.getRawValue();
    const b = this.blackout();
    return {
      name: name.trim(),
      startDate,
      endDate,
      reason: reason.trim() || null,
      legalEntityIds: b?.legalEntityIds ?? [],
      departmentIds: b?.departmentIds ?? [],
      leaveTypeIds: b?.leaveTypeIds ?? [],
    };
  }
}
