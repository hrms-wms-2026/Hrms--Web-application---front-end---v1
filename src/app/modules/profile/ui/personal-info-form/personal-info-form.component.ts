import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { PersonalInformation, UpdatePersonalInformationRequest } from '../../models/profile.model';
import { FileApiService } from '../../../../shared/data-access/file-api.service';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { AvatarComponent } from '../../../../shared/ui/avatar/avatar.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { TIMEZONE_OPTIONS } from '../../../organization/utils/general-settings-options';
import {
  ChangePhotoDialogComponent,
  PHOTO_ACCEPT,
} from '../../../../shared/ui/change-photo-dialog/change-photo-dialog.component';
import {
  AppValidators,
  applyServerFieldErrors,
  fieldError,
  parsePhone,
  toE164,
  validationMessage,
} from '../../../../shared/utils/validators';
import { PhoneInputComponent } from '../../../../shared/ui/phone-input/phone-input.component';
import {
  DEFAULT_PHONE_COUNTRY,
  defaultPhoneCountryIso,
} from '../../../../shared/constants/phone-countries';
import {
  DEFAULT_DISPLAY_TIMEZONE,
  MIN_EMPLOYEE_AGE,
  PERSONAL_INFO_LIMITS,
} from '../../utils/profile-limits';
import { ApiError } from '../../../../core/errors/api-error';

@Component({
  selector: 'app-personal-info-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    InputComponent,
    SelectComponent,
    ButtonComponent,
    AvatarComponent,
    DatePickerComponent,
    ChangePhotoDialogComponent,
    PhoneInputComponent,
  ],
  templateUrl: './personal-info-form.component.html',
  styleUrls: ['./personal-info-form.component.css', '../profile-panel.shared.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalInfoFormComponent implements OnChanges {
  readonly personalInformation = input.required<PersonalInformation>();
  readonly saving = input(false);
  readonly saveError = input<string | null>(null);
  /** This form's own failed save, from the profile tab (task 20). */
  readonly serverError = input<ApiError | null>(null);
  /** A message from that save with no field on this form. */
  protected readonly serverFormError = signal<string | null>(null);
  readonly save = output<UpdatePersonalInformationRequest>();
  readonly avatarSelected = output<File>();
  readonly avatarRemoved = output<void>();
  readonly cancelled = output<void>();

  private readonly fileApi = inject(FileApiService);

  /** True while a field differs from the saved profile: only then the Cancel / Save bar shows. */
  readonly hasChanges = signal(false);
  private savedSnapshot = '';
  private changesSub?: Subscription;

  readonly photoAccept = PHOTO_ACCEPT;
  readonly photoDialogOpen = signal(false);
  readonly pickedPhoto = signal<File | null>(null);

  readonly avatarUrl = computed(() => {
    const fileId = this.personalInformation().avatarFileId;
    return fileId ? this.fileApi.getFileUrl(fileId) : null;
  });

  readonly genderOptions: readonly SelectOption[] = [
    { value: '', label: 'Prefer not to say' },
    { value: 'male', label: 'Male' },
    { value: 'female', label: 'Female' },
    { value: 'other', label: 'Other' },
  ];

  readonly timezoneOptions = TIMEZONE_OPTIONS;

  private readonly fb = new FormBuilder().nonNullable;
  protected readonly fieldError = fieldError;
  protected readonly validationMessage = validationMessage;

  /** Country whose calling code an empty or code-less phone gets: the profile's country, its timezone's, else Sri Lanka. */
  readonly phoneCountry = signal(DEFAULT_PHONE_COUNTRY);

  form = this.buildForm(null);

  constructor() {
    this.trackChanges();
    inject(DestroyRef).onDestroy(() => this.changesSub?.unsubscribe());
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Rebuild only for new data: rebuilding on any input change (saving, saveError) would wipe server errors.
    // A fresh profile (first load or the reload after a save) starts unchanged, so the bar hides again.
    if (changes['personalInformation']) {
      this.form = this.buildForm(this.personalInformation());
      this.trackChanges();
    }
    if (changes['personalInformation'] || changes['serverError']) {
      const error = this.serverError();
      this.serverFormError.set(
        error ? applyServerFieldErrors(this.form, error, ['firstName', 'lastName', 'phone']) : null,
      );
    }
  }

  displayName(): string {
    const info = this.personalInformation();
    const name = [info.firstName, info.lastName].filter(Boolean).join(' ').trim();
    return name || info.email;
  }

  /** Cancel on the bar: put every field back to the saved profile. */
  discardChanges(): void {
    this.form = this.buildForm(this.personalInformation());
    this.trackChanges();
  }

  private trackChanges(): void {
    this.changesSub?.unsubscribe();
    this.savedSnapshot = JSON.stringify(this.form.getRawValue());
    this.hasChanges.set(false);
    this.changesSub = this.form.valueChanges.subscribe(() =>
      this.hasChanges.set(JSON.stringify(this.form.getRawValue()) !== this.savedSnapshot),
    );
  }

  private buildForm(info: PersonalInformation | null) {
    const timezone = this.effectiveDisplayTimezone(info);
    const country = defaultPhoneCountryIso(info?.countryName, timezone);
    this.phoneCountry.set(country);
    // The phone is read into E.164 here, before the change snapshot, so an older "077 123 4567" does not show the
    // Save bar on its own. Every digit is kept: a number that does not fit its country shows its error at once.
    const parsed = parsePhone(info?.phone ?? '', country);
    const form = this.fb.group({
      firstName: [
        info?.firstName ?? '',
        [AppValidators.name(PERSONAL_INFO_LIMITS.firstNameMax), AppValidators.personName()],
      ],
      lastName: [
        info?.lastName ?? '',
        [AppValidators.name(PERSONAL_INFO_LIMITS.lastNameMax), AppValidators.personName()],
      ],
      phone: [
        toE164(parsed.country, parsed.national),
        [AppValidators.phoneNumber(), AppValidators.maxLength(PERSONAL_INFO_LIMITS.phoneMax)],
      ],
      dateOfBirth: [
        info?.dateOfBirth ?? '',
        [AppValidators.pastDate(), AppValidators.minAge(MIN_EMPLOYEE_AGE)],
      ],
      gender: [info?.gender ?? ''],
      displayTimezone: [timezone, AppValidators.requiredText()],
    });
    if (form.controls.phone.invalid) form.controls.phone.markAsTouched();
    return form;
  }

  /** The saved zone, else the legal entity's, else Asia/Colombo, so the picker is never empty. */
  private effectiveDisplayTimezone(info: PersonalInformation | null): string {
    if (!info) return '';
    return info.displayTimezone ?? info.legalEntityTimezone ?? DEFAULT_DISPLAY_TIMEZONE;
  }

  private resolveSavedTimezone(selected: string): string | null {
    const trimmed = selected.trim();
    if (!trimmed) return null;

    const inherited = this.personalInformation().legalEntityTimezone;
    if (inherited && trimmed === inherited) {
      return null;
    }

    return trimmed;
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.save.emit({
      firstName: value.firstName,
      lastName: value.lastName,
      phone: value.phone || null,
      dateOfBirth: value.dateOfBirth || null,
      gender: value.gender || null,
      nationalityId: this.personalInformation().nationalityId,
      displayTimezone: this.resolveSavedTimezone(value.displayTimezone),
      addresses: this.personalInformation().addresses.map((a) => ({
        addressType: a.addressType,
        addressJson: a.addressJson,
        isPrimary: a.isPrimary,
      })),
      version: this.personalInformation().version,
    });
  }

  onAvatarClick(photoInput: HTMLInputElement): void {
    if (this.avatarUrl()) {
      this.pickedPhoto.set(null);
      this.photoDialogOpen.set(true);
    } else {
      photoInput.click();
    }
  }

  /** A freshly picked photo opens the Change photo popup so it can be framed before saving. */
  onAvatarFileSelected(event: Event): void {
    const fileInput = event.target as HTMLInputElement;
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) {
      this.pickedPhoto.set(file);
      this.photoDialogOpen.set(true);
    }
  }

  onPhotoSaved(file: File): void {
    this.avatarSelected.emit(file);
    this.closePhotoDialog();
  }

  onPhotoRemoved(): void {
    this.avatarRemoved.emit();
    this.closePhotoDialog();
  }

  closePhotoDialog(): void {
    this.photoDialogOpen.set(false);
    this.pickedPhoto.set(null);
  }
}
