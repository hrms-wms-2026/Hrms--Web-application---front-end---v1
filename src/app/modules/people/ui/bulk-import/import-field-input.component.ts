import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { PhoneInputComponent } from '../../../../shared/ui/phone-input/phone-input.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { ImportFieldOptions, ImportFieldValue, ImportOption } from '../../models/bulk-import.model';

const CHOICES = new Set(['option', 'department', 'position', 'work_mode', 'manager', 'checklist']);

/** One employee field of a staged person, with the control that suits its type. */
@Component({
  selector: 'app-import-field-input',
  standalone: true,
  imports: [DatePickerComponent, InputComponent, PhoneInputComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!field().editable) {
      <app-input
        [label]="label()"
        [disabled]="true"
        [value]="field().display ?? '—'"
        [hint]="field().lockedReason ?? ''"
      />
    } @else if (isChoice()) {
      <app-select
        placeholder="Select"
        [label]="label()"
        [ariaLabel]="field().label"
        [required]="field().required"
        [searchable]="true"
        [options]="options()"
        [value]="known()"
        [error]="error()"
        (valueChange)="valueChange.emit($event || null)"
        (searchChange)="searched($event)"
      />
    } @else if (field().dataType === 'date' && dateFits()) {
      <app-date-picker
        [label]="label()"
        [required]="field().required"
        [value]="value() ?? ''"
        [error]="error()"
        (valueChange)="valueChange.emit($event || null)"
      />
    } @else if (field().dataType === 'phone') {
      <app-phone-input
        [label]="label()"
        [required]="field().required"
        [value]="value()"
        [error]="error()"
        (valueChange)="valueChange.emit($event || null)"
      />
    } @else {
      <app-input
        [label]="label()"
        [required]="field().required"
        [type]="field().dataType === 'email' ? 'email' : 'text'"
        [maxlength]="250"
        [value]="value() ?? ''"
        [error]="error()"
        [hint]="maskedHint()"
        (valueChange)="valueChange.emit($event || null)"
      />
    }
  `,
})
export class ImportFieldInputComponent {
  readonly field = input.required<ImportFieldValue>();
  readonly value = input.required<string | null>();
  readonly choices = input<ImportFieldOptions | null>(null);
  /** Found by the last manager search. */
  readonly managers = input<readonly ImportOption[]>([]);
  /** The department chosen beside this position. */
  readonly department = input<string | null>(null);
  readonly error = input('');
  readonly hideLabel = input(false);
  readonly valueChange = output<string | null>();
  readonly managerSearch = output<string>();

  protected readonly label = computed(() => (this.hideLabel() ? '' : this.field().label));
  protected readonly isChoice = computed(() => CHOICES.has(this.field().dataType));
  /** Text from the file that is not a date is corrected as text first. */
  protected readonly dateFits = computed(() => {
    const value = this.value();
    return !value || /^\d{4}-\d{2}-\d{2}$/.test(value) || value !== this.field().value;
  });
  /** Bank account numbers never come back from the server. */
  protected readonly maskedHint = computed(() =>
    this.field().value === null && this.field().display && this.value() === null
      ? `Stored as ${this.field().display}. Type a new value to replace it.`
      : '',
  );

  protected readonly options = computed<readonly SelectOption[]>(() => {
    const found = this.source().map((option) => ({
      value: option.value,
      label: option.label,
      detail: option.staged ? 'New' : (option.detail ?? undefined),
    }));
    const value = this.value();
    if (!value || found.some((option) => option.value === value)) {
      return this.field().required ? found : [{ value: '', label: 'None' }, ...found];
    }
    const { display } = this.field();
    // The current manager is not always among the ones just searched for.
    const current = value === this.field().value && display ? display : value;
    return [
      { value, label: current, detail: this.isKnownRef(value) ? undefined : 'Not found' },
      ...found,
    ];
  });

  protected readonly known = computed(() => this.value() ?? '');

  protected searched(text: string): void {
    if (this.field().dataType === 'manager') this.managerSearch.emit(text);
  }

  private isKnownRef(value: string): boolean {
    return /^(record:|proposal:)?[0-9a-f-]{36}$/i.test(value);
  }

  private source(): readonly ImportOption[] {
    const choices = this.choices();
    switch (this.field().dataType) {
      case 'manager':
        return this.managers();
      case 'department':
        return choices?.departments ?? [];
      case 'position': {
        const department = this.department();
        const positions = choices?.positions ?? [];
        return department ? positions.filter((p) => p.parentValue === department) : positions;
      }
      case 'work_mode':
        return choices?.workModes ?? [];
      case 'checklist':
        return choices?.checklists ?? [];
      default:
        return (this.field().key === 'gender' ? choices?.genders : choices?.employmentTypes) ?? [];
    }
  }
}
