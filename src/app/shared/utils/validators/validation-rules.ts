import { ValidationErrors } from '@angular/forms';
import { PHONE_COUNTRIES, PhoneCountry, phoneCountryByIso } from '../../constants/phone-countries';

/**
 * Pure form rules (Improvements task 24). They mirror the backend's shared FluentValidation rules
 * (backend `Application/Common/Validation/ValidationRuleExtensions.cs`): the frontend helps the user, the backend protects
 * the data, so both keep their rules. Every rule except `requiredText` passes an empty value; combine it with
 * `requiredText` when the field is required. Error keys use Angular's names where Angular has one.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+()\-\s]{7,20}$/;
const DAY_MS = 86_400_000;

type Text = string | null | undefined;

/** These are text rules: a value that is not a string (a number bound by mistake) counts as empty, never throws. */
function present(value: Text): value is string {
  return typeof value === 'string' && value !== '';
}

/** Something other than whitespace, like the backend's `ValidName(required: true)`. */
export function requiredText(value: Text): ValidationErrors | null {
  return typeof value !== 'string' || value.trim() === '' ? { required: true } : null;
}

export function maxLength(value: Text, max: number): ValidationErrors | null {
  if (!present(value) || value.length <= max) return null;
  return { maxlength: { requiredLength: max, actualLength: value.length } };
}

export function email(value: Text): ValidationErrors | null {
  return !present(value) || EMAIL.test(value.trim()) ? null : { email: true };
}

export function phone(value: Text): ValidationErrors | null {
  return !present(value) || PHONE.test(value.trim()) ? null : { phone: true };
}

/** A format rule on the trimmed value, reported under `key` so the message map can name it. Blank is left to `requiredText`. */
export function pattern(value: Text, regex: RegExp, key: string): ValidationErrors | null {
  if (!present(value) || value.trim() === '') return null;
  return regex.test(value.trim()) ? null : { [key]: true };
}

export function positiveNumber(value: number | null | undefined): ValidationErrors | null {
  return value === null || value === undefined || value > 0 ? null : { positive: true };
}

/** Counts the stored HTML, like the backend's `ValidRichText`, so formatting cannot carry text past the limit. */
export function richTextLength(html: Text, max: number): ValidationErrors | null {
  if (!present(html) || html.length <= max) return null;
  return { richTextLength: { requiredLength: max, actualLength: html.length } };
}

/**
 * Two `yyyy-MM-dd` dates: the end not before the start, and at most `maxDays` apart when given. The span counts the
 * days between the dates (01-01 to 01-31 is 30), like the backend's `to.DayNumber - from.DayNumber > maxDays`. A date
 * that does not parse is left to that field's own rule, so the range check skips it.
 */
export function dateRange(start: Text, end: Text, maxDays?: number): ValidationErrors | null {
  if (!present(start) || !present(end)) return null;
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  if (to < from) return { dateOrder: true };
  if (maxDays !== undefined && (to - from) / DAY_MS > maxDays) return { dateSpan: { maxDays } };
  return null;
}

/** True when `yyyy-MM-dd` names a real calendar day (rejects 2026-02-31). */
export function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/**
 * A typed `yyyy-MM-dd` day that has already happened (a birthday): a real date, not after `today` and not before
 * `earliest`. Blank passes; combine with `requiredText` when the field is required.
 */
export function pastDate(
  value: Text,
  today: string,
  earliest = '1900-01-01',
): ValidationErrors | null {
  if (!present(value) || value.trim() === '') return null;
  const text = value.trim();
  if (!isRealIsoDate(text)) return { dateFormat: true };
  if (text > today) return { futureDate: true };
  if (text < earliest) return { dateTooEarly: { earliest } };
  return null;
}

/** Letters (any script), spaces, apostrophes, hyphens and dots: a person's name ("Mary-Jane O'Neil Jr."). */
const PERSON_NAME = /^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]*$/u;

export function personName(value: Text): ValidationErrors | null {
  if (!present(value) || value.trim() === '') return null;
  return PERSON_NAME.test(value.trim()) ? null : { personName: true };
}

/** A typed `yyyy-MM-dd` birthday at least `minYears` before `today`. Other date problems are left to `pastDate`. */
export function minAge(value: Text, today: string, minYears: number): ValidationErrors | null {
  if (!present(value) || !isRealIsoDate(value.trim()) || !isRealIsoDate(today)) return null;
  const [y, m, d] = today.split('-').map(Number);
  const latest = `${String(y - minYears).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return value.trim() > latest ? { minAge: { years: minYears } } : null;
}

/* ---------- Phone numbers (stored as E.164: "+94771234567") ---------- */

export interface ParsedPhone {
  /** The country the number belongs to. */
  readonly country: PhoneCountry;
  /** The national number: digits only, without the calling code or trunk prefix. */
  readonly national: string;
}

/** The country whose calling code starts these digits, longest code first; `preferIso` breaks ties (+1 US / CA). */
export function phoneCountryForDigits(
  digits: string,
  preferIso?: string | null,
): PhoneCountry | undefined {
  const matches = PHONE_COUNTRIES.filter((c) => digits.startsWith(c.dial));
  if (matches.length === 0) return undefined;
  const longest = Math.max(...matches.map((c) => c.dial.length));
  const best = matches.filter((c) => c.dial.length === longest);
  return best.find((c) => c.iso === preferIso) ?? best[0];
}

/** Digits only, with a leading trunk prefix ("0" in "0771234567") removed for countries that use one. */
export function nationalDigits(typed: string, country: PhoneCountry): string {
  const digits = typed.replace(/\D/g, '');
  return country.trunk && digits.startsWith(country.trunk)
    ? digits.slice(country.trunk.length)
    : digits;
}

/**
 * Splits a stored or typed phone into country + national number. "+94771234567" and "0094771234567" read their
 * calling code; a number without one ("077 123 4567", an older free-typed value) is read as `fallbackIso`'s.
 * Nothing is cut off: a number that is too long keeps every digit, so the rule can say so.
 */
export function parsePhone(
  value: Text,
  fallbackIso: string,
  preferIso?: string | null,
): ParsedPhone {
  const fallback =
    phoneCountryByIso(preferIso) ?? phoneCountryByIso(fallbackIso) ?? PHONE_COUNTRIES[0];
  const text = (value ?? '').trim();
  if (!text) return { country: fallback, national: '' };
  const international = text.startsWith('+')
    ? text.slice(1)
    : text.startsWith('00')
      ? text.slice(2)
      : null;
  if (international !== null) {
    const digits = international.replace(/\D/g, '');
    const country = phoneCountryForDigits(digits, preferIso);
    if (country)
      return { country, national: nationalDigits(digits.slice(country.dial.length), country) };
  }
  return { country: fallback, national: nationalDigits(text, fallback) };
}

/** "+" + calling code + national number, or '' when there is no number. */
export function toE164(country: PhoneCountry, national: string): string {
  return national ? `+${country.dial}${national}` : '';
}

/**
 * A stored E.164 phone whose national number has the length its country allows (see `phone-countries.ts`).
 * A calling code that is not in the table falls back to E.164's own bounds: 8 to 15 digits in all.
 */
export function phoneNumber(value: Text): ValidationErrors | null {
  if (!present(value) || value.trim() === '') return null;
  const text = value.trim();
  if (!/^\+[1-9]\d+$/.test(text)) return { phone: true };
  const digits = text.slice(1);
  const country = phoneCountryForDigits(digits);
  if (!country) return digits.length >= 8 && digits.length <= 15 ? null : { phone: true };
  const national = digits.slice(country.dial.length);
  if (national.length >= country.min && national.length <= country.max) return null;
  return { phoneLength: { country: country.name, min: country.min, max: country.max } };
}

/** Bank account number: letters and digits only (an IBAN, or a local number typed without spaces). */
export function accountNumber(value: Text): ValidationErrors | null {
  return pattern(value, /^[A-Za-z0-9]{4,34}$/, 'accountNumber');
}
