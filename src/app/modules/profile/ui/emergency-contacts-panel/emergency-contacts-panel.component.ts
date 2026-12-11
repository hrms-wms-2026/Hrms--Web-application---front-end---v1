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
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { EmergencyContact, UpsertEmergencyContactRequest } from '../../models/profile.model';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import {
  AppValidators,
  applyServerFieldErrors,
  failedSaveToast,
  fieldError,
  validationMessage,
} from '../../../../shared/utils/validators';
import { EMERGENCY_CONTACT_LIMITS } from '../../utils/profile-limits';
import { ApiError } from '../../../../core/errors/api-error';
import { FieldErrorComponent } from '../../../../shared/ui/field-error/field-error.component';
import { PhoneInputComponent } from '../../../../shared/ui/phone-input/phone-input.component';
import { DEFAULT_PHONE_COUNTRY } from '../../../../shared/constants/phone-countries';

@Component({
  selector: 'app-emergency-contacts-panel',
  standalone: true,
  imports: [
    FieldErrorComponent,
    PhoneInputComponent,
    ReactiveFormsModule,
    InputComponent,
    ButtonComponent,
  ],
  templateUrl: './emergency-contacts-panel.component.html',
  styleUrls: ['../profile-panel.shared.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmergencyContactsPanelComponent {
  readonly contacts = input.required<EmergencyContact[]>();
  readonly saving = input(false);
  /** ISO code the phone field starts with (the employee's country). */
  readonly phoneCountry = input(DEFAULT_PHONE_COUNTRY);
  readonly add = output<UpsertEmergencyContactRequest>();
  readonly remove = output<string>();

  private readonly fb = new FormBuilder().nonNullable;
  protected readonly fieldError = fieldError;
  protected readonly validationMessage = validationMessage;
  readonly addForm = this.fb.group({
    name: ['', [AppValidators.name(EMERGENCY_CONTACT_LIMITS.nameMax), AppValidators.personName()]],
    relationship: [
      '',
      [AppValidators.name(EMERGENCY_CONTACT_LIMITS.relationshipMax), AppValidators.personName()],
    ],
    phone: [
      '',
      [
        AppValidators.requiredText(),
        AppValidators.phoneNumber(),
        AppValidators.maxLength(EMERGENCY_CONTACT_LIMITS.phoneMax),
      ],
    ],
    email: [
      '',
      [AppValidators.email(), AppValidators.maxLength(EMERGENCY_CONTACT_LIMITS.emailMax)],
    ],
  });

  private readonly addFormValue = toSignal(this.addForm.valueChanges, {
    initialValue: this.addForm.getRawValue(),
  });
  /** Something is typed into the add form: the profile tab shows its Cancel / Save bar only then. */
  readonly hasDraft = computed(() => {
    const value = this.addFormValue() as Record<string, string | null | undefined>;
    return ['name', 'relationship', 'phone', 'email'].some(
      (key) => (value[key] ?? '').trim() !== '',
    );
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
            ? (applyServerFieldErrors(this.addForm, error, [
                'name',
                'relationship',
                'phone',
                'email',
              ]) ?? failedSaveToast(error, error.message))
            : null,
        ),
      );
    });
  }

  /** Called by the page once the add was saved; a refused add keeps what the user typed. */
  resetAddForm(): void {
    this.addForm.reset();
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
      phone: value.phone,
      email: value.email || null,
      isPrimary: this.contacts().length === 0,
    });
  }

  /** Footer "Save changes": adds a half-typed contact. Returns false when the form is filled but invalid. */
  submitIfFilled(): 'empty' | 'submitted' | 'invalid' {
    const { name, relationship, phone, email } = this.addForm.getRawValue();
    if (![name, relationship, phone, email].some((v) => v.trim())) return 'empty';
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
