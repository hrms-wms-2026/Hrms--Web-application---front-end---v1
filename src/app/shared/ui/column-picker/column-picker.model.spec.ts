import { afterEach, describe, expect, it } from 'vitest';
import {
  PickerColumn,
  normalizeColumnKeys,
  parseSavedColumnKeys,
  toggleColumnKey,
} from './column-picker.model';
import { loadColumnChoice, saveColumnChoice } from './column-choice.storage';

const COLUMNS: readonly PickerColumn[] = [
  { key: 'no', label: 'No', locked: true },
  { key: 'name', label: 'Name', locked: true },
  { key: 'dept', label: 'Department' },
  { key: 'hours', label: 'Hours' },
];
const DEFAULTS = ['no', 'name', 'dept'];

describe('column picker helpers', () => {
  it('keeps column order, drops unknown keys and always adds locked columns', () => {
    expect(normalizeColumnKeys(COLUMNS, ['hours', 'salary', 'dept'])).toEqual([
      'no',
      'name',
      'dept',
      'hours',
    ]);
  });

  it('toggles a column but never a locked one', () => {
    expect(toggleColumnKey(COLUMNS, DEFAULTS, 'hours')).toEqual(['no', 'name', 'dept', 'hours']);
    expect(toggleColumnKey(COLUMNS, DEFAULTS, 'dept')).toEqual(['no', 'name']);
    expect(toggleColumnKey(COLUMNS, DEFAULTS, 'name')).toEqual(DEFAULTS);
  });

  it('reads a saved choice, falling back to the defaults when it is empty or unreadable', () => {
    expect(parseSavedColumnKeys('["hours"]', COLUMNS, DEFAULTS)).toEqual(['no', 'name', 'hours']);
    expect(parseSavedColumnKeys('not json', COLUMNS, DEFAULTS)).toEqual(DEFAULTS);
    expect(parseSavedColumnKeys('{"a":1}', COLUMNS, DEFAULTS)).toEqual(DEFAULTS);
    expect(parseSavedColumnKeys(null, COLUMNS, DEFAULTS)).toEqual(DEFAULTS);
  });
});

describe('column choice storage', () => {
  const KEY = 'test.columnPicker.columns';
  afterEach(() => localStorage.removeItem(KEY));

  it('saves and loads a choice on this browser', () => {
    expect(loadColumnChoice(KEY, COLUMNS, DEFAULTS)).toEqual(DEFAULTS);
    saveColumnChoice(KEY, ['no', 'name', 'hours']);
    expect(loadColumnChoice(KEY, COLUMNS, DEFAULTS)).toEqual(['no', 'name', 'hours']);
  });
});
