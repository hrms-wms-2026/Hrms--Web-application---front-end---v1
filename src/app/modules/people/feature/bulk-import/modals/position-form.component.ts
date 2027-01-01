import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { InputComponent } from '../../../../../shared/ui/input/input.component';
import { SelectComponent } from '../../../../../shared/ui/select/select.component';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportFieldOptions,
  ImportOption,
  ImportOrgChange,
  ImportRecordDetail,
  plural,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportNoticeComponent } from '../../../ui/bulk-import/import-parts.component';

type Way = 'capacity' | 'match' | 'create';

/** Settles where somebody will work: more places in a position, another position, or a new one.
 *  Nothing changes in the organization until the import is confirmed. */
@Component({
  selector: 'app-position-form',
  standalone: true,
  imports: [ButtonComponent, ImportNoticeComponent, InputComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dialog">
      <app-import-notice tone="warning">{{ problem() }}</app-import-notice>
      <div class="grid-2">
        <app-select
          label="Department"
          placeholder="Select department"
          [searchable]="true"
          [options]="departments()"
          [value]="department()"
          (valueChange)="chooseDepartment($event)"
        />
        <app-select
          label="Position"
          placeholder="Select position"
          [searchable]="true"
          [options]="positions()"
          [value]="position()"
          (valueChange)="position.set($event)"
        />
      </div>

      <div role="radiogroup" aria-label="How to resolve this" class="ways">
        @if (options().canManageOrganization) {
          <div class="way" [class.way--on]="way() === 'capacity'">
            <label class="check">
              <input
                type="radio"
                name="way"
                value="capacity"
                [disabled]="!canGrow()"
                [checked]="way() === 'capacity'"
                (change)="way.set('capacity')"
              />
              <span><strong>Increase existing position capacity</strong></span>
            </label>
            @if (way() === 'capacity' && selected(); as chosen) {
              <div class="grid-2 way__body">
                <app-input label="Available places" [disabled]="true" [value]="'' + free(chosen)" />
                <app-input
                  label="Additional places"
                  type="number"
                  [required]="true"
                  [value]="extra()"
                  (valueChange)="extra.set($event)"
                />
                <p class="small span-2">
                  {{ chosen.label }} would have {{ (chosen.capacity ?? 0) + extraPlaces() }} places
                  in total. This stays staged until you confirm the import.
                </p>
              </div>
            }
          </div>
        }
        <div class="way" [class.way--on]="way() === 'match'">
          <label class="check">
            <input
              type="radio"
              name="way"
              value="match"
              data-testid="way-match"
              [checked]="way() === 'match'"
              (change)="way.set('match')"
            />
            <span
              ><strong>Match another position</strong><br /><span class="muted"
                >Use the department and position selected above.</span
              ></span
            >
          </label>
        </div>
        @if (options().canManageOrganization) {
          <div class="way" [class.way--on]="way() === 'create'">
            <label class="check">
              <input
                type="radio"
                name="way"
                value="create"
                data-testid="way-create"
                [checked]="way() === 'create'"
                (change)="way.set('create')"
              />
              <span
                ><strong>Propose a new position or department</strong><br /><span class="muted"
                  >It is created when you confirm the import.</span
                ></span
              >
            </label>
            @if (way() === 'create') {
              <div class="grid-2 way__body">
                <app-select
                  label="What to create"
                  [searchable]="false"
                  [options]="createKinds"
                  [value]="createKind()"
                  (valueChange)="createKind.set($event)"
                />
                <app-input
                  label="Name"
                  [required]="true"
                  [maxlength]="150"
                  [value]="name()"
                  (valueChange)="name.set($event)"
                />
                <app-input
                  label="Code"
                  [required]="createKind() === 'create_position'"
                  [maxlength]="50"
                  [value]="code()"
                  (valueChange)="code.set($event)"
                />
                @if (createKind() === 'create_position') {
                  <app-input
                    label="Number of places"
                    type="number"
                    [required]="true"
                    [value]="places()"
                    (valueChange)="places.set($event)"
                  />
                  <app-select
                    class="span-2"
                    label="Reports to position"
                    placeholder="None"
                    [searchable]="true"
                    [options]="livePositions()"
                    [value]="reportsTo()"
                    (valueChange)="reportsTo.set($event)"
                  />
                  <p class="small span-2">
                    The new position belongs to the department selected above.
                  </p>
                }
              </div>
            }
          </div>
        }
      </div>
      @if (!options().canManageOrganization) {
        <p class="small">
          Only people who manage the organization can add places, positions or departments.
        </p>
      }
      @if (error()) {
        <app-import-notice tone="danger">{{ error() }}</app-import-notice>
      }
      <div class="dialog__foot">
        <button type="button" class="link-btn" (click)="closed.emit()">Leave unresolved</button>
        <button type="button" class="link-btn" (click)="showFields.emit()">
          Edit other fields
        </button>
        <span class="spacer"></span>
        <app-button
          data-testid="position-save"
          [disabled]="!ready()"
          [loading]="store.busy()"
          (pressed)="save()"
        >
          {{ way() === 'match' ? 'Save & revalidate' : 'Stage change' }}
        </app-button>
      </div>
    </div>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .ways {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .way {
      padding: 0.75rem 0.85rem;
      border: 1px solid var(--color-border);
      border-radius: 8px;
    }
    .way--on {
      border-color: var(--color-accent);
    }
    .way__body {
      padding: 0.85rem 0 0 1.55rem;
    }
  `,
})
export class PositionFormComponent {
  private readonly api = inject(BulkImportApiService);
  protected readonly store = inject(BulkImportRunStore);

  readonly detail = input.required<ImportRecordDetail>();
  readonly options = input.required<ImportFieldOptions>();
  readonly closed = output<void>();
  readonly saved = output<void>();
  readonly showFields = output<void>();

  private readonly crowded = loadResource({
    params: () => this.store.run()?.id,
    stream: ({ params }) =>
      this.api.records(params, { issueGroup: 'organization_setup', page: 1, pageSize: 200 }),
  });

  protected readonly createKinds = [
    { value: 'create_position', label: 'Position' },
    { value: 'create_department', label: 'Department' },
  ];

  protected readonly department = linkedSignal(() =>
    this.valueOf('department', this.options().departments),
  );
  protected readonly position = linkedSignal(() =>
    this.valueOf('position', this.options().positions),
  );
  protected readonly extra = linkedSignal(() => String(Math.max(1, this.shortBy())));
  protected readonly createKind = signal('create_position');
  protected readonly name = linkedSignal(() => this.unknownText('position'));
  protected readonly code = signal('');
  protected readonly places = signal('1');
  protected readonly reportsTo = signal('');
  protected readonly error = signal('');

  protected readonly selected = computed(() =>
    this.options().positions.find((p) => p.value === this.position()),
  );
  /** A position that is itself only proposed gets its places when it is created. */
  protected readonly canGrow = computed(
    () => !!this.selected() && !this.selected()!.staged && this.selected()!.capacity !== null,
  );
  protected readonly way = linkedSignal<Way>(() =>
    this.options().canManageOrganization && this.hasIssue('POSITION_CAPACITY')
      ? 'capacity'
      : 'match',
  );

  protected readonly problem = computed(
    () =>
      this.detail()
        .record.issues.filter((i) => i.group === 'organization_setup')
        .map((i) => i.message)
        .join(' ') || 'Choose where this person will work.',
  );

  protected readonly departments = computed(() =>
    this.options().departments.map((d) => ({
      value: d.value,
      label: d.label,
      detail: d.staged ? 'New' : undefined,
    })),
  );
  protected readonly positions = computed(() =>
    this.options()
      .positions.filter((p) => !this.department() || p.parentValue === this.department())
      .map((p) => ({
        value: p.value,
        label: p.label,
        detail: p.available === null ? undefined : plural(this.free(p), 'free place'),
      })),
  );
  protected readonly livePositions = computed(() => [
    { value: '', label: 'None' },
    ...this.options()
      .positions.filter((p) => !p.staged)
      .map((p) => ({ value: p.value, label: p.label })),
  ]);

  protected readonly extraPlaces = computed(() => wholeNumber(this.extra()));
  protected readonly ready = computed(() => {
    switch (this.way()) {
      case 'capacity':
        return this.canGrow() && this.extraPlaces() >= 1;
      case 'match':
        return !!this.position();
      case 'create':
        return this.createKind() === 'create_department'
          ? !!this.name().trim()
          : !!this.name().trim() &&
              !!this.code().trim() &&
              !!this.department() &&
              wholeNumber(this.places()) >= 1;
    }
  });

  protected free(position: ImportOption): number {
    return Math.max(0, position.available ?? 0);
  }

  protected chooseDepartment(value: string): void {
    this.department.set(value);
    if (this.selected() && this.selected()!.parentValue !== value) this.position.set('');
  }

  protected async save(): Promise<void> {
    if (!this.ready() || this.store.busy()) return;
    this.error.set('');
    const recordId = this.detail().record.id;
    const outcome =
      this.way() === 'match'
        ? await this.store.attempt((id, version) =>
            this.api.editRecords(id, [recordId], this.matchChanges(), version),
          )
        : await this.store.attempt((id, version) =>
            this.api.stageOrgChange(id, this.orgChange(recordId), version),
          );
    if (outcome.ok) this.saved.emit();
    else this.error.set(outcome.error);
  }

  private matchChanges(): Record<string, string | null> {
    const department = this.selected()?.parentValue ?? this.department();
    return { ...(department ? { department } : {}), position: this.position() };
  }

  private orgChange(recordId: string): ImportOrgChange {
    if (this.way() === 'capacity') {
      const position = this.selected()!;
      return {
        type: 'increase_capacity',
        positionId: position.value,
        capacity: (position.capacity ?? 0) + this.extraPlaces(),
      };
    }
    const named = {
      name: this.name().trim(),
      code: this.code().trim() || null,
      applyToRecordIds: [recordId],
    };
    return this.createKind() === 'create_department'
      ? { type: 'create_department', ...named }
      : {
          type: 'create_position',
          ...named,
          departmentRef: this.department(),
          reportsToPositionId: this.reportsTo() || null,
          capacity: wholeNumber(this.places()),
        };
  }

  private hasIssue(code: string): boolean {
    return this.detail().record.issues.some((issue) => issue.code === code);
  }

  /** Places missing for everybody: the people of the import who do not fit, and holders beyond today's capacity. */
  private shortBy(): number {
    if (!this.crowded.hasValue()) return 1;
    const overfull = Math.max(0, -(this.selected()?.available ?? 0));
    const waiting = this.crowded
      .value()
      .items.filter((record) =>
        record.issues.some(
          (i) => i.code === 'POSITION_CAPACITY' && i.relatedId === this.position(),
        ),
      ).length;
    return waiting + overfull;
  }

  private field(key: string) {
    return this.detail().fields.find((f) => f.key === key);
  }

  private valueOf(key: string, known: ImportFieldOptions['positions']): string {
    const value = this.field(key)?.value;
    return known.some((option) => option.value === value) ? value! : '';
  }

  /** A name from the file that matches nothing is most likely the one to create. */
  private unknownText(key: string): string {
    const field = this.field(key);
    return field?.value && !this.options().positions.some((p) => p.value === field.value)
      ? field.value
      : '';
  }
}

function wholeNumber(text: string): number {
  const value = Number(text);
  return Number.isInteger(value) && value > 0 ? value : 0;
}
