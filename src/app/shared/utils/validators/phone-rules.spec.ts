import {
  accountNumber,
  minAge,
  nationalDigits,
  parsePhone,
  personName,
  phoneNumber,
  toE164,
} from './validation-rules';
import { validationMessage } from './validation-messages';
import { defaultPhoneCountryIso, phoneCountryByIso } from '../../constants/phone-countries';

const LK = phoneCountryByIso('LK')!;
const IN = phoneCountryByIso('IN')!;

describe('phone rules', () => {
  it('drops the trunk 0 and anything that is not a digit', () => {
    expect(nationalDigits('077 123-4567', LK)).toBe('771234567');
    expect(nationalDigits('9876543210', IN)).toBe('9876543210');
  });

  it('reads a calling code, and a number without one as the fallback country', () => {
    expect(parsePhone('+94771234567', 'IN')).toEqual({ country: LK, national: '771234567' });
    expect(parsePhone('0091 98765 43210', 'LK')).toEqual({ country: IN, national: '9876543210' });
    expect(parsePhone('0771234567', 'LK')).toEqual({ country: LK, national: '771234567' });
    expect(parsePhone('', 'IN')).toEqual({ country: IN, national: '' });
  });

  it('keeps every digit of an older free-typed number, so it is not silently cut short', () => {
    expect(parsePhone('0750416836 000', 'LK').national).toBe('750416836000');
  });

  it('prefers the picked country when two share a calling code', () => {
    expect(parsePhone('+15062345678', 'LK', 'CA').country.iso).toBe('CA');
    expect(parsePhone('+15062345678', 'LK').country.iso).toBe('US');
  });

  it('builds E.164 and checks the length against the country', () => {
    expect(toE164(LK, '771234567')).toBe('+94771234567');
    expect(toE164(LK, '')).toBe('');
    expect(phoneNumber('')).toBeNull();
    expect(phoneNumber('+94771234567')).toBeNull();
    expect(phoneNumber('+919876543210')).toBeNull();
    expect(phoneNumber('+9477123456')).toEqual({
      phoneLength: { country: 'Sri Lanka', min: 9, max: 9 },
    });
    expect(phoneNumber('+94750416836000')).toEqual({
      phoneLength: { country: 'Sri Lanka', min: 9, max: 9 },
    });
    expect(phoneNumber('0771234567')).toEqual({ phone: true });
  });

  it('says how many digits the country needs', () => {
    expect(
      validationMessage({ phoneLength: { country: 'Sri Lanka', min: 9, max: 9 } }, 'Phone'),
    ).toBe('A Sri Lanka number has 9 digits after the country code.');
    expect(
      validationMessage({ phoneLength: { country: 'Malaysia', min: 9, max: 10 } }, 'Phone'),
    ).toBe('A Malaysia number has 9 to 10 digits after the country code.');
  });

  it('picks the default country from the country name, then the timezone, then Sri Lanka', () => {
    expect(defaultPhoneCountryIso('India', 'Asia/Colombo')).toBe('IN');
    expect(defaultPhoneCountryIso(null, 'Asia/Kolkata')).toBe('IN');
    expect(defaultPhoneCountryIso(null, null)).toBe('LK');
  });
});

describe('person name, age and account rules', () => {
  it('allows letters in any script, apostrophes, hyphens and dots, but not digits or symbols', () => {
    expect(personName("Mary-Jane O'Neil Jr.")).toBeNull();
    expect(personName('தமிழ்')).toBeNull();
    expect(personName('John3')).toEqual({ personName: true });
    expect(personName('@dmin')).toEqual({ personName: true });
    expect(personName('')).toBeNull();
  });

  it('needs the birthday at least the given years before today', () => {
    expect(minAge('2010-12-07', '2026-12-07', 16)).toBeNull();
    expect(minAge('2010-12-08', '2026-12-07', 16)).toEqual({ minAge: { years: 16 } });
    expect(minAge('', '2026-12-07', 16)).toBeNull();
  });

  it('allows only letters and digits in an account number', () => {
    expect(accountNumber('0012345678')).toBeNull();
    expect(accountNumber('GB33BUKB20201555555555')).toBeNull();
    expect(accountNumber('0012 3456')).toEqual({ accountNumber: true });
    expect(accountNumber('12')).toEqual({ accountNumber: true });
  });
});
