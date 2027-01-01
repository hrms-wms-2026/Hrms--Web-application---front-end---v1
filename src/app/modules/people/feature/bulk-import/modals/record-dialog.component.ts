import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { toApiError } from '../../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../../shared/ui/data-table/data-table.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { SelectComponent } from '../../../../../shared/ui/select/select.component';
import { TabsComponent } from '../../../../../shared/ui/tabs/tabs.component';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportChoice,
  ImportDecision,
  ImportFieldOptions,
  ImportFieldValue,
  ImportOption,
  ImportRecordDetail,
  plural,
  recordChip,
  recordSubtitle,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import {
  DifferenceChoices,
  DifferenceTableComponent,
  choiceSummary,
  carriedChoices,
  savedChoices,
} from '../../../ui/bulk-import/difference-table.component';
import { ImportFieldInputComponent } from '../../../ui/bulk-import/import-field-input.component';
import {
  ImportChipComponent,
  ImportIdentityComponent,
  ImportNoticeComponent,
} from '../../../ui/bulk-import/import-parts.component';
import { PositionFormComponent } from './position-form.component';

/** resolve: only what is wrong. edit: every field. view: read-only. */
export type RecordDialogMode = 'resolve' | 'edit' | 'view';
interface Loaded {
  readonly detail: ImportRecordDetail;
  readonly options: ImportFieldOptions;
}
type Screen = 'fields' | 'position' | 'review';

const POSITION_ISSUES = new Set([
  'POSITION_CAPACITY',
  'POSITION_NOT_FOUND',
  'DEPARTMENT_NOT_FOUND',
  'POSITION_DEPARTMENT_MISMATCH',
]);

/** One staged person: fix what is wrong, edit any field, or decide what replaces an employee's current details. */
@Component({
  selector: 'app-record-dialog',
  standalone: true,
  imports: [
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DifferenceTableComponent,
    ErrorStateComponent,
    ImportChipComponent,
    ImportFieldInputComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    LoaderComponent,
    ModalComponent,
    PositionFormComponent,
    SelectComponent,
    TabsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="true"
      [title]="title()"
      [icon]="screen() === 'position' ? 'briefcase' : mode() === 'view' ? 'user' : 'edit'"
      [size]="wide() ? 'xl' : 'lg'"
      [closeOnBackdropClick]="!dirty()"
      (closed)="closed.emit()"
    >
      @if (data(); as loaded) {
        <div class="dialog">
          <div class="toolbar">
            <app-import-identity
              [name]="loaded.detail.record.name || 'Unnamed employee'"
              [detail]="subtitle()"
            />
            <span class="spacer"></span>
            <app-import-chip [chip]="chip()" />
          </div>

          @switch (screen()) {
            @case ('position') {
              <app-position-form
                [detail]="loaded.detail"
                [options]="loaded.options"
                (closed)="closed.emit()"
                (saved)="afterSave()"
                (showFields)="screen.set('fields')"
              />
            }
            @case ('review') {
              <app-difference-table
                [group]="recordId()"
                [differences]="loaded.detail.differences"
                [choices]="choices()"
                (chosen)="choose($event.fieldKey, $event.choice)"
              />
              @if (error()) {
                <app-import-notice tone="danger">{{ error() }}</app-import-notice>
              }
              <div class="dialog__foot">
                <button type="button" class="link-btn" (click)="screen.set('fields')">
                  Back to edit
                </button>
                <span class="spacer"></span>
                <span class="hint">{{ summary() }}</span>
                <app-button
                  data-testid="save-decisions"
                  [disabled]="!allDecided()"
                  [loading]="store.busy()"
                  (pressed)="saveDecisions()"
                >
                  Save decisions
                </app-button>
              </div>
            }
            @default {
              @if (blocking().length && mode() !== 'view') {
                <app-import-notice tone="warning">
                  {{ plural(blocking().length, 'validation issue') }} in this employee record.
                  @if (elsewhere().length) {
                    <ul class="issues">
                      @for (issue of elsewhere(); track $index) {
                        <li>{{ issue.message }}</li>
                      }
                    </ul>
                  }
                  @if (positionIssue()) {
                    <button
                      noticeAction
                      type="button"
                      class="link-btn"
                      (click)="screen.set('position')"
                    >
                      Resolve position
                    </button>
                  }
                </app-import-notice>
              } @else if (mode() === 'edit') {
                <app-import-notice>
                  Changes are saved to this import only. Nothing is applied to the organization
                  until you confirm.
                </app-import-notice>
              }

              @if (mode() !== 'view' && loaded.detail.linkCandidates.length) {
                <div class="card link">
                  <app-select
                    label="Is this somebody already in the import?"
                    [options]="linkOptions()"
                    [value]="linkTo()"
                    (valueChange)="linkTo.set($event)"
                  />
                  <app-button
                    variant="secondary"
                    [disabled]="!linkTo()"
                    [loading]="store.busy()"
                    (pressed)="link()"
                    >Apply</app-button
                  >
                </div>
              }

              @if (mode() !== 'resolve') {
                <app-tabs
                  ariaLabel="Employee fields"
                  [tabs]="tabs()"
                  [value]="tab()"
                  (valueChange)="tab.set($event)"
                />
              }

              @if (compares()) {
                <app-data-table
                  caption="Employee fields"
                  minWidth="560px"
                  [columns]="compareColumns"
                  [rows]="shown()"
                  [trackBy]="trackByKey"
                >
                  <ng-template appDataTableCell="field" let-row>{{ row.label }}</ng-template>
                  <ng-template appDataTableCell="current" let-row>{{
                    row.currentDisplay || '—'
                  }}</ng-template>
                  <ng-template appDataTableCell="proposed" let-row>
                    @if (mode() === 'view' || !row.editable) {
                      <span [title]="row.lockedReason ?? ''">{{ row.display || '—' }}</span>
                    } @else {
                      <app-import-field-input
                        [hideLabel]="true"
                        [field]="row"
                        [value]="valueOf(row)"
                        [choices]="loaded.options"
                        [managers]="managers()"
                        [department]="departmentValue()"
                        (valueChange)="set(row, $event)"
                        (managerSearch)="searchManagers($event)"
                      />
                    }
                  </ng-template>
                </app-data-table>
              } @else if (mode() === 'view') {
                <dl class="facts">
                  @for (field of shown(); track field.key) {
                    <div>
                      <dt>{{ field.label }}</dt>
                      <dd>{{ field.display || '—' }}</dd>
                    </div>
                  }
                </dl>
              } @else {
                <div [class.grid-2]="shown().length > 1">
                  @for (field of shown(); track field.key) {
                    <app-import-field-input
                      [field]="field"
                      [value]="valueOf(field)"
                      [choices]="loaded.options"
                      [managers]="managers()"
                      [department]="departmentValue()"
                      [error]="issueFor(field)"
                      (valueChange)="set(field, $event)"
                      (managerSearch)="searchManagers($event)"
                    />
                  } @empty {
                    <p class="small span-2">There is nothing to fill in here.</p>
                  }
                </div>
              }

              @if (mode() === 'resolve') {
                <p class="small">
                  The employee can stay unresolved until the missing information is available.
                </p>
              }
              @if (error()) {
                <app-import-notice tone="danger">{{ error() }}</app-import-notice>
              }
              <div class="dialog__foot">
                @if (mode() === 'view') {
                  <span class="spacer"></span>
                  <app-button variant="secondary" (pressed)="closed.emit()">Close</app-button>
                } @else {
                  <button type="button" class="link-btn" (click)="closed.emit()">
                    {{ mode() === 'resolve' ? 'Leave unresolved' : 'Cancel' }}
                  </button>
                  <span class="spacer"></span>
                  @if (hasDecisions() && !dirty()) {
                    <app-button (pressed)="startReview()">Review changes</app-button>
                  } @else {
                    <app-button
                      data-testid="record-save"
                      [disabled]="!dirty()"
                      [loading]="store.busy()"
                      (pressed)="save()"
                    >
                      {{
                        isExisting()
                          ? 'Save & review changes'
                          : mode() === 'resolve'
                            ? 'Save & revalidate'
                            : 'Save changes'
                      }}
                    </app-button>
                  }
                }
              </div>
            }
          }
        </div>
      } @else if (resource.error()) {
        <app-error-state [message]="loadError()" [retryable]="true" (retry)="resource.reload()" />
      } @else {
        <app-loader label="Loading employee" />
      }
    </app-modal>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .issues {
      margin: 0.25rem 0 0;
      padding-left: 1.1rem;
      list-style: disc;
    }
    .link {
      display: flex;
      align-items: flex-end;
      gap: 0.6rem;
    }
    .link app-select {
      min-width: 0;
      flex: 1;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.85rem 1.25rem;
      margin: 0;
    }
    .facts dt {
      color: var(--color-text-secondary);
      font-size: 0.75rem;
    }
    .facts dd {
      margin: 0.1rem 0 0;
      overflow-wrap: anywhere;
      color: var(--color-text-primary);
      font-size: 0.8125rem;
      font-weight: 500;
    }
  `,
})
export class RecordDialogComponent {
  private readonly api = inject(BulkImportApiService);
  protected readonly store = inject(BulkImportRunStore);

  readonly recordId = input.required<string>();
  readonly mode = input<RecordDialogMode>('resolve');
  readonly closed = output<void>();

  protected readonly resource = loadResource({
    params: () => {
      const runId = this.store.run()?.id;
      return runId ? { runId, recordId: this.recordId(), change: this.store.changes() } : undefined;
    },
    stream: ({ params }) =>
      forkJoin({
        detail: this.api.record(params.runId, params.recordId),
        options: this.api.options(params.runId),
      }),
  });
  private readonly latest = signal<Loaded | null>(null);
  protected readonly data = this.latest.asReadonly();

  protected readonly plural = plural;
  protected readonly screen = signal<Screen>('fields');
  protected readonly tab = signal('personal');
  protected readonly changes = signal<Readonly<Record<string, string | null | undefined>>>({});
  protected readonly choices = signal<DifferenceChoices>({});
  protected readonly managers = signal<readonly ImportOption[]>([]);
  protected readonly linkTo = signal('');
  protected readonly error = signal('');
  private managerTimer: ReturnType<typeof setTimeout> | undefined;
  private managerSearchId = 0;

  protected readonly detail = computed(() => this.data()?.detail ?? null);
  protected readonly dirty = computed(() => Object.keys(this.changes()).length > 0);
  protected readonly isExisting = computed(() => {
    const status = this.detail()?.record.status;
    return status === 'existing' || status === 'onboarded';
  });
  /** Current values are worth showing only for somebody who has any. */
  protected readonly compares = computed(() => this.isExisting() && this.mode() !== 'resolve');
  protected readonly wide = computed(() => this.compares() || this.screen() === 'review');
  protected readonly hasDecisions = computed(
    () => !!this.detail()?.differences.some((d) => d.canApply),
  );
  protected readonly blocking = computed(
    () => this.detail()?.record.issues.filter((i) => i.blocking) ?? [],
  );
  protected readonly positionIssue = computed(() =>
    this.blocking().some((i) => POSITION_ISSUES.has(i.code)),
  );
  protected readonly chip = computed(() => recordChip(this.detail()!.record));
  protected readonly subtitle = computed(() => recordSubtitle(this.detail()!.record));
  protected readonly loadError = computed(
    () => toApiError(this.resource.error(), 'This employee could not be loaded.').message,
  );
  protected readonly title = computed(() => {
    if (this.screen() === 'position') return 'Resolve position';
    if (this.screen() === 'review') return 'Review edited changes';
    if (this.mode() === 'view') return 'Employee details';
    if (this.mode() === 'resolve') return 'Resolve employee';
    return this.isExisting() ? 'Edit proposed employee changes' : 'Edit employee';
  });

  protected readonly tabs = computed(() =>
    [
      { value: 'personal', label: 'Personal information' },
      { value: 'employment', label: 'Employment & organization' },
      { value: 'other', label: 'Other mapped fields' },
    ].filter((tab) => this.fieldsOf(tab.value).length > 0),
  );

  protected readonly shown = computed<readonly ImportFieldValue[]>(() => {
    if (this.mode() !== 'resolve') return this.fieldsOf(this.tab());
    const wrong = new Set(this.blocking().map((issue) => issue.fieldKey));
    // A position is chosen within its department.
    if (wrong.has('position')) wrong.add('department');
    return (this.detail()?.fields ?? []).filter((field) => wrong.has(field.key));
  });

  /** Issues without a field on screen to show them at. */
  protected readonly elsewhere = computed(() => {
    const keys = new Set(this.shown().map((field) => field.key));
    return this.blocking().filter((issue) => !issue.fieldKey || !keys.has(issue.fieldKey));
  });

  protected readonly departmentValue = computed(() => {
    const field = this.detail()?.fields.find((f) => f.key === 'department');
    const value = field ? this.valueOf(field) : null;
    return this.data()?.options.departments.some((d) => d.value === value) ? value : null;
  });

  protected readonly linkOptions = computed(() => [
    { value: 'new', label: 'No, this is somebody new' },
    ...(this.detail()?.linkCandidates ?? []).map((c) => ({
      value: c.recordId,
      label: `Yes, ${c.name || c.workEmail || 'the employee'} from row ${c.rowNumber}`,
    })),
  ]);

  protected readonly summary = computed(() =>
    choiceSummary(this.detail()?.differences ?? [], this.choices()),
  );
  protected readonly allDecided = computed(() =>
    (this.detail()?.differences ?? []).every((d) => !d.canApply || this.choices()[d.fieldKey]),
  );

  protected readonly compareColumns: readonly DataTableColumn[] = [
    { key: 'field', label: 'Field', width: '26%' },
    { key: 'current', label: 'Current Crownus value', width: '30%', wrap: true },
    { key: 'proposed', label: 'Proposed value', interactive: true, wrap: true },
  ];
  protected readonly trackByKey = (row: ImportFieldValue): string => row.key;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.managerTimer));
    let first = true;
    effect(() => {
      if (!this.resource.hasValue()) return;
      const value = this.resource.value();
      const before = untracked(this.detail)?.differences ?? [];
      const chosen = untracked(this.choices);
      this.choices.set(carriedChoices(before, value.detail.differences, chosen));
      this.latest.set(value);
      if (!first) return;
      first = false;
      untracked(() => {
        // A position problem on its own opens where it is solved.
        const blocking = value.detail.record.issues.filter((i) => i.blocking);
        if (
          this.mode() === 'resolve' &&
          blocking.length > 0 &&
          blocking.every((i) => POSITION_ISSUES.has(i.code))
        )
          this.screen.set('position');
      });
      this.searchManagers('');
    });
  }

  protected valueOf(field: ImportFieldValue): string | null {
    const changed = this.changes()[field.key];
    return changed === undefined ? field.value : changed;
  }

  protected set(field: ImportFieldValue, value: string | null): void {
    this.changes.update((changes) => {
      const next = { ...changes, [field.key]: value };
      if (value === (field.value ?? null)) delete next[field.key];
      // The position of another department no longer applies.
      if (field.key === 'department') {
        const position = this.detail()?.fields.find((f) => f.key === 'position');
        const chosen = position ? (next['position'] ?? position.value) : null;
        const option = this.data()?.options.positions.find((p) => p.value === chosen);
        if (value && option && option.parentValue !== value) next['position'] = null;
      }
      return next;
    });
  }

  protected issueFor(field: ImportFieldValue): string {
    if (this.changes()[field.key] !== undefined) return '';
    return this.blocking().find((issue) => issue.fieldKey === field.key)?.message ?? '';
  }

  protected searchManagers(text: string): void {
    clearTimeout(this.managerTimer);
    this.managerTimer = setTimeout(() => void this.loadManagers(text), text ? 250 : 0);
  }

  protected choose(fieldKey: string, choice: ImportChoice): void {
    this.choices.update((choices) => ({ ...choices, [fieldKey]: choice }));
  }

  protected startReview(): void {
    this.choices.set(savedChoices(this.detail()?.differences ?? []));
    this.screen.set('review');
  }

  protected async save(): Promise<void> {
    if (!this.dirty() || this.store.busy()) return;
    this.error.set('');
    const changes = Object.fromEntries(
      Object.entries(this.changes()).filter(
        (entry): entry is [string, string | null] => entry[1] !== undefined,
      ),
    );
    const outcome = await this.store.attempt((id, version) =>
      this.api.editRecords(id, [this.recordId()], changes, version),
    );
    if (outcome.ok) await this.afterSave();
    else this.error.set(outcome.error);
  }

  /** Closes when the person is done; otherwise shows what is still open. */
  protected async afterSave(): Promise<void> {
    this.changes.set({});
    const runId = this.store.run()?.id;
    if (!runId) return;
    try {
      const detail = await firstValueFrom(this.api.record(runId, this.recordId()));
      const open = detail.record.issues.some((i) => i.blocking);
      const undecided = detail.differences.some((d) => d.canApply);
      if (this.isExisting() && undecided) {
        this.latest.update((data) => data && { ...data, detail });
        this.startReview();
      } else if (this.mode() === 'resolve' && open) {
        this.latest.update((data) => data && { ...data, detail });
        this.screen.set('fields');
      } else {
        this.closed.emit();
      }
    } catch {
      // The change is saved; the list behind this dialog shows where the person stands.
      this.closed.emit();
    }
  }

  protected async saveDecisions(): Promise<void> {
    if (!this.allDecided() || this.store.busy()) return;
    this.error.set('');
    const decisions = (this.detail()?.differences ?? []).flatMap((d): ImportDecision[] => {
      const choice = this.choices()[d.fieldKey];
      return d.canApply && choice
        ? [{ recordId: this.recordId(), fieldKey: d.fieldKey, choice }]
        : [];
    });
    const outcome = await this.store.attempt((id, version) =>
      this.api.decide(id, decisions, version),
    );
    if (outcome.ok) this.closed.emit();
    else this.error.set(outcome.error);
  }

  protected async link(): Promise<void> {
    const target = this.linkTo();
    if (!target || this.store.busy()) return;
    this.error.set('');
    const outcome = await this.store.attempt((id, version) =>
      this.api.linkRecord(id, this.recordId(), target === 'new' ? null : target, version),
    );
    // Linking folds this row into the earlier person, so there is nothing left to show here.
    if (outcome.ok) this.closed.emit();
    else this.error.set(outcome.error);
  }

  private async loadManagers(text: string): Promise<void> {
    const runId = this.store.run()?.id;
    if (!runId) return;
    const id = ++this.managerSearchId;
    try {
      const found = await firstValueFrom(this.api.managers(runId, text));
      if (id === this.managerSearchId) this.managers.set(found);
    } catch {
      if (id === this.managerSearchId) this.managers.set([]);
    }
  }

  private fieldsOf(tab: string): readonly ImportFieldValue[] {
    const personal = (f: ImportFieldValue): boolean =>
      ['firstName', 'lastName', 'workEmail', 'phone', 'dateOfBirth', 'gender'].includes(f.key);
    const employment = (f: ImportFieldValue): boolean =>
      f.category === 'Employment and organization';
    return (this.detail()?.fields ?? []).filter((field) => {
      if (tab === 'personal') return personal(field);
      if (tab === 'employment') return employment(field);
      return (
        !personal(field) &&
        !employment(field) &&
        (field.mapped || field.value !== null || field.display !== null)
      );
    });
  }
}
