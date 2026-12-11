import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FieldIconComponent } from '../field-icon/field-icon.component';
import { PickerColumn, normalizeColumnKeys, toggleColumnKey } from './column-picker.model';

let nextId = 0;

/**
 * "Columns" button with a checkbox list: which columns a table shows (and, for reports, exports). Stateless about
 * the choice itself: the parent owns `selected` and saves it (see column-choice.storage.ts). Locked columns stay
 * ticked. Order always follows `columns`. Optional: `searchable` adds a "Search fields" box for long lists, and a
 * column's `icon` shows beside its label.
 *
 *   <app-column-picker [columns]="columns" [selected]="keys()" [defaults]="defaults"
 *                      (selectedChange)="onColumnsChange($event)" />
 */
@Component({
  selector: 'app-column-picker',
  standalone: true,
  imports: [FieldIconComponent],
  templateUrl: './column-picker.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColumnPickerComponent {
  readonly columns = input.required<readonly PickerColumn[]>();
  readonly selected = input.required<readonly string[]>();
  /** "Reset to default" restores these; no reset link when empty. */
  readonly defaults = input<readonly string[]>([]);
  /** The panel's hint and accessible name. */
  readonly hint = input('Ticked columns are shown.');
  /** Adds a box that filters the list by label. */
  readonly searchable = input(false);
  readonly selectedChange = output<string[]>();

  protected readonly open = signal(false);
  protected readonly search = signal('');
  protected readonly panelId = `column-picker-panel-${++nextId}`;

  private readonly shown = computed(
    () => new Set(normalizeColumnKeys(this.columns(), this.selected())),
  );
  /** The columns listed in the panel: all of them, or those whose label matches the search. */
  protected readonly listed = computed(() => {
    const term = this.searchable() ? this.search().trim().toLowerCase() : '';
    return term
      ? this.columns().filter((c) => c.label.toLowerCase().includes(term))
      : this.columns();
  });
  protected readonly hiddenCount = computed(() => this.columns().length - this.shown().size);

  protected isShown(key: string): boolean {
    return this.shown().has(key);
  }

  protected toggle(key: string): void {
    this.selectedChange.emit(toggleColumnKey(this.columns(), this.selected(), key));
  }

  protected reset(): void {
    this.selectedChange.emit(normalizeColumnKeys(this.columns(), this.defaults()));
  }

  protected setOpen(open: boolean): void {
    this.open.set(open);
    if (!open) this.search.set('');
  }

  /** Closes the panel, for a parent switching tables. */
  close(): void {
    this.setOpen(false);
  }
}
