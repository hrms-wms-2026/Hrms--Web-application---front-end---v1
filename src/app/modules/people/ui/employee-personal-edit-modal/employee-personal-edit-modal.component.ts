import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { TIMEZONE_OPTIONS } from '../../../organization/utils/general-settings-options';
import {
  BANK_DETAILS_LIMITS,
  EMERGENCY_CONTACT_LIMITS,
  PERSONAL_INFO_LIMITS,
} from '../../../profile/utils/profile-limits';
import { UpdatePersonalInformationRequest } from '../../../profile/models/profile.model';
import { PeopleApiService } from '../../data-access/people-api.service';
import {
  EmployeeDetailEmergencyContact,
  EmployeeDetailPayroll,
  EmployeeDetailPersonalInformation,
} from '../../models/employee.model';

/** What the popup edits. `contact: null` adds a new emergency contact. */
export type PersonalEditTarget =
  | { readonly kind: 'personal'; readonly info: EmployeeDetailPersonalInformation }
  | { readonly kind: 'addresses'; readonly info: EmployeeDetailPersonalInformation }
  | {
      readonly kind: 'contact';
      readonly contact: EmployeeDetailEmergencyContact | null;
      readonly makePrimary: boolean;
    }
  | { readonly kind: 'bank'; readonly payroll: EmployeeDetailPayroll };

type AddressType = 'permanent' | 'current';
const ADDRESS_FIELDS = ['line1', 'line2', 'city', 'state', 'postalCode', 'country'] as const;
type AddressField = (typeof ADDRESS_FIELDS)[number];
type AddressDraft = Record<AddressField, string>;

const EMPTY_ADDRESS: AddressDraft = {
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
};
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Reads a stored address into the form's fields; text that is not our JSON shape lands in line 1. */
export function parseAddressDraft(addressJson: string): AddressDraft {
  try {
    const parsed: unknown = JSON.parse(addressJson);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const p = parsed as Record<string, unknown>;
      const text = (...keys: string[]) => {
        for (const key of keys) {
          const value = p[key];
          if (typeof value === 'string' || typeof value === 'number') return String(value);
        }
        return '';
      };
      return {
        line1: text('line1', 'street', 'addressLine1'),
        line2: text('line2', 'addressLine2'),
        city: text('city', 'town'),
        state: text('state', 'province', 'region'),
        postalCode: text('postalCode', 'zip', 'zipCode'),
        country: text('country', 'countryCode'),
      };
    }
  } catch {
    // Not JSON - keep the raw text so nothing is lost.
  }
  return { ...EMPTY_ADDRESS, line1: addressJson };
}

function isFilled(address: AddressDraft): boolean {
  return ADDRESS_FIELDS.some((field) => address[field].trim() !== '');
}

function toAddressJson(address: AddressDraft): string {
  const trimmed: Partial<AddressDraft> = {};
  for (const field of ADDRESS_FIELDS) {
    const value = address[field].trim();
    if (value) trimmed[field] = value;
  }
  return JSON.stringify(trimmed);
}

/**
 * HR's edit popup for the employee profile's Personal tab: personal information, addresses, one
 * emergency contact, or bank details. Saves straight to the /employees/{id}/... endpoints and
 * emits `saved` so the page reloads the employee.
 */
@Component({
  selector: 'app-employee-personal-edit-modal',
  standalone: true,
  imports: [ModalComponent, ButtonComponent, InputComponent, SelectComponent, DatePickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal [open]="!!target()" [title]="title()" size="md" (closed)="close()">
      <form
        class="flex flex-col gap-4"
        (submit)="$event.preventDefault(); submit()"
        data-testid="personal-edit-form"
      >
        @switch (target()?.kind) {
          @case ('personal') {
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                label="First name"
                [required]="true"
                [maxlength]="limits.firstNameMax"
                [value]="firstName()"
                (valueChange)="firstName.set($event)"
                [error]="fieldError('firstName')"
              />
              <app-input
                label="Last name"
                [required]="true"
                [maxlength]="limits.lastNameMax"
                [value]="lastName()"
                (valueChange)="lastName.set($event)"
                [error]="fieldError('lastName')"
              />
              <app-input
                label="Phone"
                type="tel"
                [maxlength]="limits.phoneMax"
                [value]="phone()"
                (valueChange)="phone.set($event)"
                [error]="fieldError('phone')"
              />
              <app-date-picker
                label="Date of birth"
                mode="birthdate"
                panelLabel="Choose date of birth"
                [value]="dateOfBirth()"
                (valueChange)="dateOfBirth.set($event)"
              />
              <app-select
                label="Gender"
                [searchable]="false"
                [options]="genderOptions"
                [value]="gender()"
                (valueChange)="gender.set($event)"
              />
              <app-select
                label="Display timezone"
                placeholder="Company default"
                [options]="timezoneOptions"
                [value]="displayTimezone()"
                (valueChange)="displayTimezone.set($event)"
              />
            </div>
          }
          @case ('addresses') {
            @for (type of addressTypes; track type) {
              <fieldset class="flex flex-col gap-3" [attr.data-testid]="'address-' + type">
                <legend
                  class="mb-1 text-[13px] font-semibold capitalize text-[var(--color-text-primary)]"
                >
                  {{ type }} address
                </legend>
                <app-input
                  label="Address line 1"
                  [value]="addresses()[type].line1"
                  (valueChange)="setAddress(type, 'line1', $event)"
                />
                <app-input
                  label="Address line 2"
                  [value]="addresses()[type].line2"
                  (valueChange)="setAddress(type, 'line2', $event)"
                />
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <app-input
                    label="City"
                    [value]="addresses()[type].city"
                    (valueChange)="setAddress(type, 'city', $event)"
                  />
                  <app-input
                    label="State / province"
                    [value]="addresses()[type].state"
                    (valueChange)="setAddress(type, 'state', $event)"
                  />
                  <app-input
                    label="Postal code"
                    [value]="addresses()[type].postalCode"
                    (valueChange)="setAddress(type, 'postalCode', $event)"
                  />
                  <app-input
                    label="Country"
                    [value]="addresses()[type].country"
                    (valueChange)="setAddress(type, 'country', $event)"
                  />
                </div>
              </fieldset>
            }
            <p class="text-[11px] text-[var(--color-text-secondary)]">
              Leave an address empty to remove it.
            </p>
          }
          @case ('contact') {
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                label="Name"
                [required]="true"
                [maxlength]="contactLimits.nameMax"
                [value]="contactName()"
                (valueChange)="contactName.set($event)"
                [error]="fieldError('contactName')"
              />
              <app-input
                label="Relationship"
                [required]="true"
                [maxlength]="contactLimits.relationshipMax"
                [value]="relationship()"
                (valueChange)="relationship.set($event)"
                [error]="fieldError('relationship')"
              />
              <app-input
                label="Phone"
                type="tel"
                [required]="true"
                [maxlength]="contactLimits.phoneMax"
                [value]="contactPhone()"
                (valueChange)="contactPhone.set($event)"
                [error]="fieldError('contactPhone')"
              />
              <app-input
                label="Email"
                type="email"
                [maxlength]="contactLimits.emailMax"
                [value]="contactEmail()"
                (valueChange)="contactEmail.set($event)"
                [error]="fieldError('contactEmail')"
              />
            </div>
          }
          @case ('bank') {
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <app-input
                label="Bank name"
                [required]="true"
                [maxlength]="bankLimits.bankNameMax"
                [value]="bankName()"
                (valueChange)="bankName.set($event)"
                [error]="fieldError('bankName')"
              />
              <app-input
                label="Branch"
                [required]="true"
                [maxlength]="bankLimits.branchNameMax"
                [value]="branchName()"
                (valueChange)="branchName.set($event)"
                [error]="fieldError('branchName')"
              />
              <app-input
                label="Account holder name"
                [required]="true"
                [maxlength]="bankLimits.accountHolderNameMax"
                [value]="accountHolderName()"
                (valueChange)="accountHolderName.set($event)"
                [error]="fieldError('accountHolderName')"
              />
              <app-input
                label="Account number"
                [required]="true"
                [maxlength]="bankLimits.accountNumberMax"
                [value]="accountNumber()"
                (valueChange)="accountNumber.set($event)"
                [error]="fieldError('accountNumber')"
                hint="Enter the full account number."
              />
              <app-input
                label="Account type"
                [required]="true"
                [maxlength]="bankLimits.accountTypeMax"
                placeholder="e.g. Savings"
                [value]="accountType()"
                (valueChange)="accountType.set($event)"
                [error]="fieldError('accountType')"
              />
              <app-input
                label="Routing number"
                [maxlength]="bankLimits.routingNumberMax"
                [value]="routingNumber()"
                (valueChange)="routingNumber.set($event)"
              />
            </div>
          }
        }

        @if (error(); as message) {
          <p
            class="text-xs text-[var(--color-danger-text)]"
            role="alert"
            data-testid="personal-edit-error"
          >
            {{ message }}
          </p>
        }

        <div class="flex items-center gap-2">
          @if (canRemoveContact()) {
            <app-button
              data-testid="remove-contact"
              variant="danger"
              [disabled]="submitting()"
              (pressed)="removeContact()"
              >Remove contact</app-button
            >
          }
          <div class="ml-auto flex gap-2">
            <app-button variant="secondary" [disabled]="submitting()" (pressed)="close()"
              >Cancel</app-button
            >
            <app-button
              data-testid="personal-edit-save"
              type="submit"
              [loading]="submitting()"
              [disabled]="submitting()"
            >
              {{ submitting() ? 'Saving…' : 'Save' }}
            </app-button>
          </div>
        </div>
      </form>
    </app-modal>
  `,
})
export class EmployeePersonalEditModalComponent {
  private readonly api = inject(PeopleApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly employeeId = input.required<string>();
  readonly target = input<PersonalEditTarget | null>(null);
  readonly closed = output<void>();
  /** A save went through; carries the success message for the page's toast. */
  readonly saved = output<string>();

  readonly limits = PERSONAL_INFO_LIMITS;
  readonly contactLimits = EMERGENCY_CONTACT_LIMITS;
  readonly bankLimits = BANK_DETAILS_LIMITS;
  readonly addressTypes: readonly AddressType[] = ['permanent', 'current'];
  readonly timezoneOptions = TIMEZONE_OPTIONS;
  readonly genderOptions: readonly SelectOption[] = [
    { value: '', label: 'Prefer not to say' },
    { value: 'male', label: 'Male' },
    { value: 'female', label: 'Female' },
    { value: 'other', label: 'Other' },
  ];

  readonly submitting = signal(false);
  readonly submitAttempted = signal(false);
  readonly error = signal<string | null>(null);

  readonly firstName = signal('');
  readonly lastName = signal('');
  readonly phone = signal('');
  readonly dateOfBirth = signal('');
  readonly gender = signal('');
  readonly displayTimezone = signal('');
  readonly addresses = signal<Record<AddressType, AddressDraft>>({
    permanent: { ...EMPTY_ADDRESS },
    current: { ...EMPTY_ADDRESS },
  });

  readonly contactName = signal('');
  readonly relationship = signal('');
  readonly contactPhone = signal('');
  readonly contactEmail = signal('');

  readonly bankName = signal('');
  readonly branchName = signal('');
  readonly accountHolderName = signal('');
  readonly accountNumber = signal('');
  readonly accountType = signal('');
  readonly routingNumber = signal('');

  readonly title = computed(() => {
    const target = this.target();
    switch (target?.kind) {
      case 'personal':
        return 'Edit personal information';
      case 'addresses':
        return 'Edit addresses';
      case 'contact':
        return target.contact ? 'Edit emergency contact' : 'Add emergency contact';
      case 'bank':
        return 'Edit bank details';
      default:
        return '';
    }
  });

  readonly canRemoveContact = computed(() => {
    const target = this.target();
    return target?.kind === 'contact' && !!target.contact;
  });

  private readonly errors = computed<Record<string, string>>(() => {
    const target = this.target();
    const result: Record<string, string> = {};
    const required = (key: string, value: string, label: string) => {
      if (!value.trim()) result[key] = `${label} is required.`;
    };
    switch (target?.kind) {
      case 'personal':
        required('firstName', this.firstName(), 'First name');
        required('lastName', this.lastName(), 'Last name');
        break;
      case 'contact':
        required('contactName', this.contactName(), 'Name');
        required('relationship', this.relationship(), 'Relationship');
        required('contactPhone', this.contactPhone(), 'Phone');
        if (this.contactEmail().trim() && !EMAIL_PATTERN.test(this.contactEmail().trim())) {
          result['contactEmail'] = 'Enter a valid email address.';
        }
        break;
      case 'bank':
        required('bankName', this.bankName(), 'Bank name');
        required('branchName', this.branchName(), 'Branch');
        required('accountHolderName', this.accountHolderName(), 'Account holder name');
        required('accountNumber', this.accountNumber(), 'Account number');
        required('accountType', this.accountType(), 'Account type');
        break;
    }
    return result;
  });

  constructor() {
    // Each newly opened target starts from its saved values.
    effect(() => {
      const target = this.target();
      untracked(() => this.reset(target));
    });
  }

  fieldError(key: string): string {
    return this.submitAttempted() ? (this.errors()[key] ?? '') : '';
  }

  setAddress(type: AddressType, field: AddressField, value: string): void {
    this.addresses.update((current) => ({
      ...current,
      [type]: { ...current[type], [field]: value },
    }));
  }

  close(): void {
    if (this.submitting()) return;
    this.closed.emit();
  }

  submit(): void {
    const target = this.target();
    if (!target || this.submitting()) return;
    this.submitAttempted.set(true);
    if (Object.keys(this.errors()).length > 0) return;

    const id = this.employeeId();
    let request: Observable<unknown>;
    let message: string;
    switch (target.kind) {
      case 'personal':
        request = this.api.updatePersonalInformation(id, this.personalPayload(target.info, true));
        message = 'Personal information updated.';
        break;
      case 'addresses':
        request = this.api.updatePersonalInformation(id, this.personalPayload(target.info, false));
        message = 'Addresses updated.';
        break;
      case 'contact': {
        const payload = {
          name: this.contactName().trim(),
          relationship: this.relationship().trim(),
          phone: this.contactPhone().trim(),
          email: this.contactEmail().trim() || null,
          isPrimary: target.contact ? target.contact.isPrimary : target.makePrimary,
        };
        request = target.contact
          ? this.api.updateEmergencyContact(id, target.contact.id, payload)
          : this.api.addEmergencyContact(id, payload);
        message = target.contact ? 'Emergency contact updated.' : 'Emergency contact added.';
        break;
      }
      case 'bank':
        request = this.api.updatePayroll(id, {
          bankName: this.bankName().trim(),
          branchName: this.branchName().trim(),
          accountHolderName: this.accountHolderName().trim(),
          accountNumber: this.accountNumber().trim(),
          accountType: this.accountType().trim(),
          routingNumber: this.routingNumber().trim() || null,
        });
        message = 'Bank details updated.';
        break;
    }
    this.run(request, message);
  }

  removeContact(): void {
    const target = this.target();
    if (target?.kind !== 'contact' || !target.contact || this.submitting()) return;
    this.run(
      this.api.deleteEmergencyContact(this.employeeId(), target.contact.id),
      'Emergency contact removed.',
    );
  }

  private run(request: Observable<unknown>, message: string): void {
    this.submitting.set(true);
    this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitting.set(false);
        this.saved.emit(message);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.error.set(toSafeErrorMessage(err, 'Could not save the changes.'));
      },
    });
  }

  /** One endpoint saves both cards, so each popup sends the other card's saved values unchanged. */
  private personalPayload(
    info: EmployeeDetailPersonalInformation,
    editingPersonal: boolean,
  ): UpdatePersonalInformationRequest {
    return {
      firstName: editingPersonal ? this.firstName().trim() : info.firstName,
      lastName: editingPersonal ? this.lastName().trim() : info.lastName,
      phone: editingPersonal ? this.phone().trim() || null : info.phone,
      dateOfBirth: editingPersonal ? this.dateOfBirth() || null : info.dateOfBirth,
      gender: editingPersonal ? this.gender() || null : info.gender,
      nationalityId: info.nationalityId,
      displayTimezone: editingPersonal
        ? this.displayTimezone() || null
        : (info.displayTimezone ?? null),
      addresses: editingPersonal ? this.savedAddresses(info) : this.draftAddresses(info),
      version: info.version ?? '',
    };
  }

  private savedAddresses(
    info: EmployeeDetailPersonalInformation,
  ): UpdatePersonalInformationRequest['addresses'] {
    return info.addresses
      .filter(
        (a): a is typeof a & { addressType: AddressType } =>
          a.addressType === 'permanent' || a.addressType === 'current',
      )
      .map((a) => ({
        addressType: a.addressType,
        addressJson: a.addressJson,
        isPrimary: a.isPrimary,
      }));
  }

  private draftAddresses(
    info: EmployeeDetailPersonalInformation,
  ): UpdatePersonalInformationRequest['addresses'] {
    const drafts = this.addresses();
    const filled = this.addressTypes.filter((type) => isFilled(drafts[type]));
    const previousPrimary = info.addresses.find((a) => a.isPrimary)?.addressType;
    const primary = filled.find((type) => type === previousPrimary) ?? filled[0];
    return filled.map((type) => ({
      addressType: type,
      addressJson: toAddressJson(drafts[type]),
      isPrimary: type === primary,
    }));
  }

  private reset(target: PersonalEditTarget | null): void {
    this.submitting.set(false);
    this.submitAttempted.set(false);
    this.error.set(null);
    if (!target) return;

    switch (target.kind) {
      case 'personal': {
        const info = target.info;
        this.firstName.set(info.firstName);
        this.lastName.set(info.lastName);
        this.phone.set(info.phone ?? '');
        this.dateOfBirth.set(info.dateOfBirth?.slice(0, 10) ?? '');
        this.gender.set(info.gender ?? '');
        this.displayTimezone.set(info.displayTimezone ?? '');
        break;
      }
      case 'addresses': {
        const draftFor = (type: AddressType): AddressDraft => {
          const saved = target.info.addresses.find((a) => a.addressType === type);
          return saved ? parseAddressDraft(saved.addressJson) : { ...EMPTY_ADDRESS };
        };
        this.addresses.set({ permanent: draftFor('permanent'), current: draftFor('current') });
        break;
      }
      case 'contact':
        this.contactName.set(target.contact?.name ?? '');
        this.relationship.set(target.contact?.relationship ?? '');
        this.contactPhone.set(target.contact?.phone ?? '');
        this.contactEmail.set(target.contact?.email ?? '');
        break;
      case 'bank':
        // The account number is never prefilled: the detail only carries the masked one.
        this.bankName.set(target.payroll.bankName ?? '');
        this.branchName.set('');
        this.accountHolderName.set('');
        this.accountNumber.set('');
        this.accountType.set(target.payroll.accountType ?? '');
        this.routingNumber.set('');
        break;
    }
  }
}
