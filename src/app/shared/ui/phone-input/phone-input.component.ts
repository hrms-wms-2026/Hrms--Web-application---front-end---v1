import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRIES,
  PhoneCountry,
  phoneCountryByIso,
} from '../../constants/phone-countries';
import { nationalDigits, parsePhone, toE164 } from '../../utils/validators/validation-rules';
import { nextUniqueId } from '../../utils/unique-id';

/**
 * Phone field with a country code picker, in the standard `.ui-field` style. The country's calling code ("+94")
 * sits in front of the number, so the user types only the national number; a leading trunk "0" is dropped and
 * only digits are kept, up to the country's length (no `maxlength`, so a pasted "+91 …" is not cut short) (see `shared/constants/phone-countries.ts`).
 *
 * `value` / `valueChange` carry E.164 ("+94771234567", or '' when empty). A stored number without a calling code
 * is read as `defaultCountry`'s. Pair the form control with `AppValidators.phoneNumber()`.
 */
@Component({
  selector: 'app-phone-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div class="flex flex-col gap-1.5">
      @if (label()) {
        <label [for]="inputId" class="ui-field-label"
          >{{ label() }}
          @if (required()) {
            <span class="ui-field-required" aria-hidden="true">*</span>
          }
        </label>
      }
      <div
        class="ui-field"
        [class.ui-field--error]="!!error()"
        [class.ui-field--disabled]="disabled()"
      >
        <span class="ui-field__addon phone-cc">
          <span class="phone-cc__text" aria-hidden="true"
            >+{{ country().dial }}</span
          >
          <svg
            class="phone-cc__chevron"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
          <select
            class="phone-cc__select"
            [attr.aria-label]="(label() || 'Phone') + ' country code'"
            [disabled]="disabled()"
            (change)="onCountryChange($event)"
            (blur)="blurred.emit()"
          >
            @for (c of countries; track c.iso) {
              <option [value]="c.iso" [selected]="c.iso === country().iso">
                {{ c.name }} (+{{ c.dial }})
              </option>
            }
          </select>
        </span>
        <input
          [id]="inputId"
          class="ui-field__control"
          type="tel"
          inputmode="numeric"
          autocomplete="tel-national"
          [placeholder]="placeholderText()"
          [disabled]="disabled()"
          [value]="national()"
          [attr.aria-invalid]="error() ? true : null"
          [attr.aria-describedby]="error() ? errorId : null"
          (input)="onInput($event)"
          (blur)="blurred.emit()"
        />
        @if (error()) {
          <span class="ui-field__trailing ui-field__trailing--error" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.5h.01" />
            </svg>
          </span>
        }
      </div>
      @if (error()) {
        <span [id]="errorId" class="ui-field-error">{{ error() }}</span>
      }
    </div>
  `,
  styles: [
    `
      .phone-cc {
        position: relative;
        gap: 0.125rem;
        min-width: 0;
        padding: 0 0.5rem 0 0.75rem;
      }
      .phone-cc__chevron {
        width: 14px;
        height: 14px;
      }
      .phone-cc__select {
        position: absolute;
        inset: 0;
        width: 100%;
        opacity: 0;
        cursor: pointer;
      }
      .phone-cc:focus-within {
        outline: 2px solid var(--color-accent);
        outline-offset: -2px;
      }
    `,
  ],
})
export class PhoneInputComponent {
  label = input<string>('');
  required = input(false);
  disabled = input(false);
  /** E.164, or a legacy number without a calling code. */
  value = input<string | null>('');
  error = input<string>('');
  /** ISO alpha-2 code used when the value has no calling code, and for an empty field. */
  defaultCountry = input<string>(DEFAULT_PHONE_COUNTRY);

  valueChange = output<string>();
  blurred = output<void>();

  readonly countries = PHONE_COUNTRIES;
  readonly inputId = nextUniqueId('app-phone-input');
  readonly errorId = `${this.inputId}-error`;

  /** The parsed value. Clearing the number keeps the picked country instead of jumping back to the default. */
  private readonly parsed = linkedSignal<
    { value: string | null; fallback: string },
    { country: PhoneCountry; national: string }
  >({
    source: () => ({ value: this.value(), fallback: this.defaultCountry() }),
    computation: (source, previous) => {
      const prefer = previous?.value.country.iso;
      if (!source.value && previous) return { country: previous.value.country, national: '' };
      return parsePhone(source.value, source.fallback, prefer);
    },
  });

  readonly country = computed(() => this.parsed().country);
  readonly national = computed(() => this.parsed().national);
  readonly placeholderText = computed(
    () => this.country().example ?? `${this.country().max} digits`,
  );

  onCountryChange(event: Event): void {
    const country = phoneCountryByIso((event.target as HTMLSelectElement).value);
    if (!country) return;
    const national = this.national();
    this.parsed.set({ country, national });
    this.valueChange.emit(toE164(country, national));
  }

  onInput(event: Event): void {
    const field = event.target as HTMLInputElement;
    const typed = field.value.trim();
    // A pasted "+91 98765 43210" brings its own country.
    const pasted =
      typed.startsWith('+') || typed.startsWith('00')
        ? parsePhone(typed, this.country().iso)
        : null;
    const country = pasted?.country ?? this.country();
    const national = (pasted?.national ?? nationalDigits(typed, country)).slice(0, country.max);
    if (field.value !== national) field.value = national;
    this.parsed.set({ country, national });
    this.valueChange.emit(toE164(country, national));
  }
}
