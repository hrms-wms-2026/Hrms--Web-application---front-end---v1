import { readDateAs } from './bulk-import-dates';

describe('readDateAs', () => {
  it('reads the same text differently per format', () => {
    expect(readDateAs('03/01/2027', 'dmy')).toBe('3 Jan 2027');
    expect(readDateAs('03/01/2027', 'mdy')).toBe('1 Mar 2027');
  });

  it('takes a year written first as the year in every format', () => {
    for (const format of ['dmy', 'mdy', 'ymd'] as const)
      expect(readDateAs('2027-02-05', format)).toBe('5 Feb 2027');
  });

  it('refuses a date that does not exist or is no date', () => {
    expect(readDateAs('31/02/2027', 'dmy')).toBeNull();
    expect(readDateAs('15/01/2027', 'mdy')).toBeNull();
    expect(readDateAs('soon', 'dmy')).toBeNull();
  });
});
