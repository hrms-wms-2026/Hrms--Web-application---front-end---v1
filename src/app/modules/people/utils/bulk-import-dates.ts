import type { SelectOption } from '../../../shared/ui/select/select.component';
import type { ImportDateFormat } from '../models/bulk-import.model';

export const DATE_FORMAT_OPTIONS: readonly (SelectOption & { readonly value: ImportDateFormat })[] =
  [
    { value: 'dmy', label: 'DD/MM/YYYY' },
    { value: 'mdy', label: 'MM/DD/YYYY' },
    { value: 'ymd', label: 'YYYY-MM-DD' },
  ];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "15 Jan 2027" for a date as written in the file read in the given format; null when it does not fit. */
export function readDateAs(text: string, format: ImportDateFormat): string | null {
  const parts = text
    .trim()
    .split(/[^0-9]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map(Number);
  if (parts.length < 3) return null;
  // A year written first is a year first, whatever the format says about the other two.
  const yearFirst = parts[0] > 31;
  const [year, month, day] =
    yearFirst || format === 'ymd'
      ? parts
      : format === 'dmy'
        ? [parts[2], parts[1], parts[0]]
        : [parts[2], parts[0], parts[1]];
  const date = new Date(year, month - 1, day);
  return year >= 1000 && date.getMonth() === month - 1 && date.getDate() === day
    ? `${day} ${MONTHS[month - 1]} ${year}`
    : null;
}
