import { PickerColumn, parseSavedColumnKeys } from './column-picker.model';

/*
 * A user's column choice for one table, kept on this browser. It holds column keys only, nothing personal, so it is a
 * device preference and is not cleared on sign-out. Storage that throws (private mode, full quota) is ignored: the
 * choice still applies for this visit.
 */

export function loadColumnChoice(
  storageKey: string,
  columns: readonly PickerColumn[],
  defaults: readonly string[],
): string[] {
  let raw: string | null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    raw = null;
  }
  return parseSavedColumnKeys(raw, columns, defaults);
}

export function saveColumnChoice(storageKey: string, keys: readonly string[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(keys));
  } catch {
    // Private mode or a full quota.
  }
}
