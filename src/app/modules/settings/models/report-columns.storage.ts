import { ReportColumn } from './report.model';

/*
 * A user's column choice for one report, kept on this browser (same idea as the employee list's
 * employee_list_columns). It holds column keys only, nothing personal, so it is a device preference and is not
 * cleared on sign-out. Storage that throws (private mode, full quota) is ignored: the choice still applies for
 * this visit.
 */

/** The saved keys in the report's column order, always with the locked columns; the defaults when nothing usable is saved. */
export function loadReportColumns(
  storageKey: string,
  columns: readonly ReportColumn[],
  defaults: readonly string[],
): string[] {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const saved = Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === 'string')
      : [];
    const keys = columns.filter((c) => c.locked || saved.includes(c.key)).map((c) => c.key);
    if (keys.some((k) => !columns.find((c) => c.key === k)?.locked)) return keys;
  } catch {
    // Unreadable storage or a broken value: fall back to the defaults.
  }
  return columns.filter((c) => c.locked || defaults.includes(c.key)).map((c) => c.key);
}

export function saveReportColumns(storageKey: string, keys: readonly string[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(keys));
  } catch {
    // Private mode or a full quota.
  }
}
