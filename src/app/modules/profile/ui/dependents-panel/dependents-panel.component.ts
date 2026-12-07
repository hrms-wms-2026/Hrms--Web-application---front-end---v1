import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  effect,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Dependent, UpsertDependentRequest } from '../../models/profile.model';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import {
  AppValidators,
  applyServerFieldErrors,
  failedSaveToast,
  fieldError,
  validationMessage,
} from '../../../../shared/utils/validators';
import { DEPENDENT_LIMITS } from '../../utils/profile-limits';
import { ApiError } from '../../../../core/errors/api-error';
import { FieldErrorComponent } from '../../../../shared/ui/field-error/field-error.component';
import { PhoneInputComponent } from '../../../../shared/ui/phone-input/phone-input.component';
import { DEFAULT_PHONE_COUNTRY } from '../../../../shared/constants/phone-countries';

@Component({
  selector: 'app-dependents-panel',
  standalone: true,
  imports: [
    FieldErrorComponent,
    PhoneInputComponent,
    ReactiveFormsModule,
    InputComponent,
    SelectComponent,
    ButtonComponent,
    DatePickerComponent,
  ],
  templateUrl: './dependents-panel.component.html',
  styleUrls: ['../profile-panel.shared.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DependentsPanelComponent {
  readonly dependents = input.required<Dependent[]>();
  readonly saving = input(false);
  /** ISO code the phone field starts with (the employee's country). */
  readonly phoneCountry = input(DEFAULT_PHONE_COUNTRY);
  readonly add = output<UpsertDependentRequest>();
  readonly remove = output<string>();

  readonly relationshipOptions: readonly SelectOption[] = [
    { value: 'spouse', label: 'Spouse' },
    { value: 'child', label: 'Child' },
    { value: 'parent', label: 'Parent' },
    { value: 'other', label: 'Other' },
  ];

  private readonly fb = new FormBuilder().nonNullable;
  protected readonly fieldError = fieldError;
  protected readonly validationMessage = validationMessage;
  readonly addForm = this.fb.group({
    name: ['', [AppValidators.name(DEPENDENT_LIMITS.nameMax), AppValidators.personName()]],
    relationship: ['child' as Dependent['relationship'], Validators.required],
    dateOfBirth: ['', [Validators.required, AppValidators.pastDate()]],
    phone: ['', [AppValidators.phoneNumber(), AppValidators.maxLength(DEPENDENT_LIMITS.phoneMax)]],
  });

  private readonly addFormValue = toSignal(this.addForm.valueChanges, {
    initialValue: this.addForm.getRawValue(),
  });
  /** Something is typed into the add form: the profile tab shows its Cancel / Save bar only then. */
  readonly hasDraft = computed(() => {
    const value = this.addFormValue() as Record<string, string | null | undefined>;
    return ['name', 'dateOfBirth', 'phone'].some((key) => (value[key] ?? '').trim() !== '');
  });

  /** The profile tab passes this panel's own failed save (task 20). */
  readonly serverError = input<ApiError | null>(null);
  /** A message from that save that has no field here, or a refusal without field errors. */
  protected readonly serverFormError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const error = this.serverError();
      untracked(() =>
        this.serverFormError.set(
          error
            ? (applyServerFieldErrors(this.addForm, error, ['name', 'dateOfBirth', 'phone']) ??
                failedSaveToast(error, error.message))
            : null,
        ),
      );
    });
  }

  /** Called by the page once the add was saved; a refused add keeps what the user typed. */
  resetAddForm(): void {
    this.addForm.reset({ relationship: 'child' });
  }

  onSubmitAdd(): void {
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }

    const value = this.addForm.getRawValue();
    this.add.emit({
      name: value.name,
      relationship: value.relationship,
      dateOfBirth: value.dateOfBirth,
      isEmergencyContact: false,
      phone: value.phone || null,
    });
  }

  /** Footer "Save changes": adds a half-typed dependent (relationship alone has a default, so it doesn't count). */
  submitIfFilled(): 'empty' | 'submitted' | 'invalid' {
    const { name, dateOfBirth, phone } = this.addForm.getRawValue();
    if (![name, dateOfBirth, phone].some((v) => (v ?? '').trim())) return 'empty';
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return 'invalid';
    }
    this.onSubmitAdd();
    return 'submitted';
  }

  onRemove(id: string): void {
    this.remove.emit(id);
  }
}
