import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { PickerColumn, normalizeColumnKeys, toggleColumnKey } from './column-picker.model';

let nextId = 0;

/**
 * "Columns" button with a checkbox list: which columns a table shows (and, for reports, exports). Stateless about
 * the choice itself: the parent owns `selected` and saves it (see column-choice.storage.ts). Locked columns stay
 * ticked. Order always follows `columns`.
 *
 *   <app-column-picker [columns]="columns" [selected]="keys()" [defaults]="defaults"
 *                      (selectedChange)="onColumnsChange($event)" />
 */
@Component({
  selector: 'app-column-picker',
  standalone: true,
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
  readonly selectedChange = output<string[]>();

  protected readonly open = signal(false);
  protected readonly panelId = `column-picker-panel-${++nextId}`;

  private readonly shown = computed(
    () => new Set(normalizeColumnKeys(this.columns(), this.selected())),
  );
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

  /** Closes the panel, for a parent switching tables. */
  close(): void {
    this.open.set(false);
  }
}
