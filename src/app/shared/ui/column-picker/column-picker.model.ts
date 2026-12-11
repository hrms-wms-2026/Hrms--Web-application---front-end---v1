import type { FieldIcon } from '../field-icon/field-icon.component';

/** A column the user can show or hide. `key` is whatever the table and the server use for it. */
export interface PickerColumn {
  key: string;
  label: string;
  /** Always shown: the user cannot untick it (for example the name that says who a row is). */
  locked?: boolean;
  /** Optional icon beside the label in the picker. */
  icon?: FieldIcon;
}

/** The given keys in column order, unknown keys dropped and locked columns always included. */
export function normalizeColumnKeys(
  columns: readonly PickerColumn[],
  keys: Iterable<string>,
): string[] {
  const wanted = new Set(keys);
  return columns.filter((c) => c.locked || wanted.has(c.key)).map((c) => c.key);
}

/** Ticks or unticks one column; a locked column never changes. */
export function toggleColumnKey(
  columns: readonly PickerColumn[],
  selected: readonly string[],
  key: string,
): string[] {
  if (columns.find((c) => c.key === key)?.locked) return normalizeColumnKeys(columns, selected);
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return normalizeColumnKeys(columns, next);
}

/**
 * A saved choice (a JSON array of keys) read back against today's columns. Falls back to the defaults when nothing
 * valid is saved, so a corrupt or stale value never leaves the table empty.
 */
export function parseSavedColumnKeys(
  raw: string | null,
  columns: readonly PickerColumn[],
  defaults: readonly string[],
): string[] {
  let saved: unknown;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const keys = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : [];
  return keys.length === 0
    ? normalizeColumnKeys(columns, defaults)
    : normalizeColumnKeys(columns, keys);
}
