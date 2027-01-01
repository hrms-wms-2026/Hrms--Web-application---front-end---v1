import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../shared/ui/data-table/data-table.component';
import { ImportChoice, ImportDifference } from '../../models/bulk-import.model';

/** The choices made on screen, by field key. */
export type DifferenceChoices = Readonly<Record<string, ImportChoice | undefined>>;

/** What Crownus holds beside what the import proposes, with one choice per field. */
@Component({
  selector: 'app-difference-table',
  standalone: true,
  imports: [DataTableCellDirective, DataTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-data-table
      caption="Proposed changes"
      minWidth="620px"
      [columns]="columns"
      [rows]="differences()"
      [trackBy]="trackByField"
      emptyMessage="No differences"
    >
      <ng-template appDataTableCell="field" let-row>{{ row.fieldLabel }}</ng-template>
      <ng-template appDataTableCell="current" let-row>{{ row.currentDisplay || '—' }}</ng-template>
      <ng-template appDataTableCell="proposed" let-row>
        <span class="proposed">{{ row.proposedDisplay || '—' }}</span>
        <span class="source">{{
          row.canApply ? (row.source === 'edit' ? 'Edited here' : 'From file') : row.reason
        }}</span>
      </ng-template>
      <ng-template appDataTableCell="keep" let-row>
        <input
          type="radio"
          [name]="group() + row.fieldKey"
          [attr.aria-label]="'Keep current ' + row.fieldLabel"
          [disabled]="disabled() || !row.canApply"
          [checked]="!row.canApply || choices()[row.fieldKey] === 'keep_current'"
          (change)="chosen.emit({ fieldKey: row.fieldKey, choice: 'keep_current' })"
        />
      </ng-template>
      <ng-template appDataTableCell="apply" let-row>
        <input
          type="radio"
          [name]="group() + row.fieldKey"
          [attr.aria-label]="'Use new ' + row.fieldLabel"
          [disabled]="disabled() || !row.canApply"
          [checked]="row.canApply && choices()[row.fieldKey] === 'apply_proposal'"
          (change)="chosen.emit({ fieldKey: row.fieldKey, choice: 'apply_proposal' })"
        />
      </ng-template>
    </app-data-table>
  `,
  styles: `
    input {
      width: 16px;
      height: 16px;
      accent-color: var(--color-accent);
    }
    .proposed {
      display: block;
      color: var(--color-text-primary);
      font-weight: 600;
    }
    .source {
      color: var(--color-text-secondary);
      font-size: 0.75rem;
    }
  `,
})
export class DifferenceTableComponent {
  readonly differences = input.required<readonly ImportDifference[]>();
  readonly choices = input.required<DifferenceChoices>();
  /** Keeps the radio buttons of two people apart. */
  readonly group = input.required<string>();
  readonly disabled = input(false);
  readonly chosen = output<{ readonly fieldKey: string; readonly choice: ImportChoice }>();

  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'field', label: 'Field', width: '20%' },
    { key: 'current', label: 'Current system', width: '23%', wrap: true },
    { key: 'proposed', label: 'Proposed value', wrap: true },
    { key: 'keep', label: 'Keep current', width: '122px' },
    { key: 'apply', label: 'Use new value', width: '132px' },
  ];
  protected readonly trackByField = (row: ImportDifference): string => row.fieldKey;
}

/** Decisions that still stand; a field nobody decided, or whose values changed since, has none. */
export function savedChoices(differences: readonly ImportDifference[]): DifferenceChoices {
  return Object.fromEntries(
    differences
      .filter(
        (d) => d.canApply && (d.decision === 'keep_current' || d.decision === 'apply_proposal'),
      )
      .map((d) => [d.fieldKey, d.decision as ImportChoice]),
  );
}

/**
 * The choices after the differences were loaded again: what the server has, and what was chosen here
 * for values that are still the same. Anybody else's change has to be decided anew.
 */
export function carriedChoices(
  before: readonly ImportDifference[],
  now: readonly ImportDifference[],
  chosen: DifferenceChoices,
): DifferenceChoices {
  const seen = new Map(before.map((d) => [d.fieldKey, d]));
  const unchanged = now.filter((d) => {
    const old = seen.get(d.fieldKey);
    return (
      d.canApply &&
      old?.currentDisplay === d.currentDisplay &&
      old.proposedDisplay === d.proposedDisplay
    );
  });
  return {
    ...savedChoices(now),
    ...Object.fromEntries(
      unchanged.flatMap((d) => {
        const choice = chosen[d.fieldKey];
        return choice ? [[d.fieldKey, choice] as const] : [];
      }),
    ),
  };
}

export function choiceSummary(
  differences: readonly ImportDifference[],
  choices: DifferenceChoices,
): string {
  const open = differences.filter((d) => d.canApply);
  const count = (choice: ImportChoice): number =>
    open.filter((d) => choices[d.fieldKey] === choice).length;
  const apply = count('apply_proposal');
  const keep = count('keep_current');
  const left = open.length - apply - keep;
  return [
    `${apply} ${apply === 1 ? 'update' : 'updates'} selected`,
    `${keep} kept as is`,
    ...(left ? [`${left} to decide`] : []),
  ].join(' · ');
}
