import { aRecord } from '../testing/bulk-import.testing';
import { fileSizeLabel, plural, recordChip, recordReason, runLabel } from './bulk-import.model';

describe('bulk import labels', () => {
  it('calls somebody this import onboarded "Onboarded", and "Unchanged" only in a comparison', () => {
    const person = aRecord({ status: 'onboarded', updateStatus: 'identical' });
    expect(recordChip(person).label).toBe('Onboarded');
    expect(recordChip(person, true).label).toBe('Unchanged');
    expect(recordChip(aRecord({ status: 'existing', updateStatus: 'identical' })).label).toBe(
      'Unchanged',
    );
  });

  it('shows what happens to an employee above that they exist', () => {
    expect(recordChip(aRecord({ status: 'onboarded', updateStatus: 'approved' })).label).toBe(
      'Approved update',
    );
    expect(recordChip(aRecord({ status: 'unresolved', updateStatus: 'needs_review' })).label).toBe(
      'Unresolved',
    );
  });

  it('gives the result of an attempt before the validation issues', () => {
    const issue = {
      code: 'X',
      group: 'missing_details' as const,
      fieldKey: null,
      fieldLabel: null,
      message: 'Start date is missing.',
      blocking: true,
      relatedId: null,
    };
    const hint = { ...issue, message: 'Only a hint.', blocking: false };
    expect(recordReason(aRecord({ issues: [issue, hint] }))).toBe('Start date is missing.');
    expect(recordReason(aRecord({ issues: [issue], errorMessage: 'No seat.' }))).toBe('No seat.');
  });

  it('writes numbers and sizes the way the screens do', () => {
    expect(runLabel({ runNumber: 42 })).toBe('BI-0042');
    expect(runLabel({ runNumber: null })).toBe('Import');
    expect(plural(1, 'row')).toBe('1 row');
    expect(plural(0, 'row')).toBe('0 rows');
    expect(fileSizeLabel(10)).toBe('1 KB');
    expect(fileSizeLabel(1572864)).toBe('1.5 MB');
  });
});
