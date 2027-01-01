import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { SelectComponent } from '../../../../../shared/ui/select/select.component';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportColumn,
  ImportDateFormat,
  ImportField,
  ImportOption,
  ImportOptions,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportNoticeComponent } from '../../../ui/bulk-import/import-parts.component';
import { DATE_FORMAT_OPTIONS, readDateAs } from '../../../utils/bulk-import-dates';

/** How this import reads dates, and what new employees get when the file says nothing. */
@Component({
  selector: 'app-import-options-modal',
  standalone: true,
  imports: [ButtonComponent, ImportNoticeComponent, ModalComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="true"
      title="Import options"
      icon="settings"
      size="lg"
      (closed)="closed.emit()"
    >
      <div class="dialog">
        <app-import-notice
          >These options apply to this import only. Uploaded employee values take
          priority.</app-import-notice
        >
        @if (dates().length) {
          <h2 class="section-title">Date interpretation</h2>
          @for (date of dates(); track date.key) {
            <div class="date">
              <app-select
                [label]="date.label"
                placeholder="Choose a format"
                [searchable]="false"
                [options]="formats"
                [value]="date.format"
                (valueChange)="setFormat(date.key, $event)"
              />
              <p class="small">
                <span
                  class="tag"
                  [class.tag--accent]="date.detected"
                  [class.tag--warning]="!date.detected"
                  >{{ date.detected ? 'Detected' : 'Check this' }}</span
                >
                {{ date.note }}
              </p>
            </div>
          }
        }
        <div>
          <h2 class="section-title">Defaults for missing values</h2>
          <p class="small">Only applied when a new employee has no value for the field.</p>
        </div>
        <div class="grid-2">
          <app-select
            label="Employment type"
            placeholder="No default"
            [options]="employmentTypes()"
            [value]="draft().defaultEmploymentType ?? ''"
            (valueChange)="set({ defaultEmploymentType: $event || null })"
          />
          <app-select
            label="Work mode"
            placeholder="No default"
            [options]="workModes()"
            [value]="draft().defaultWorkModeId ?? ''"
            (valueChange)="set({ defaultWorkModeId: $event || null })"
          />
          <app-select
            class="span-2"
            label="Onboarding checklist"
            placeholder="No default"
            [options]="checklists()"
            [value]="draft().defaultChecklistTemplateId ?? ''"
            (valueChange)="set({ defaultChecklistTemplateId: $event || null })"
          />
        </div>
        <p class="small">
          Defaults never replace values in the file and never change existing employees.
        </p>
        <div class="dialog__foot">
          <button type="button" class="link-btn" (click)="reset()">Reset defaults</button>
          <span class="spacer"></span>
          <app-button variant="secondary" (pressed)="closed.emit()">Cancel</app-button>
          <app-button data-testid="apply-options" (pressed)="applied.emit(draft())"
            >Apply options</app-button
          >
        </div>
      </div>
    </app-modal>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .date {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }
  `,
})
export class ImportOptionsModalComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly store = inject(BulkImportRunStore);

  /** The file's date columns with the field each is connected to. */
  readonly columns =
    input.required<readonly { readonly column: ImportColumn; readonly field: ImportField }[]>();
  readonly options = input.required<ImportOptions>();
  readonly closed = output<void>();
  readonly applied = output<ImportOptions>();

  protected readonly formats = DATE_FORMAT_OPTIONS;
  protected readonly draft = linkedSignal(() => this.options());
  private readonly choices = loadResource({
    params: () => this.store.run()?.id,
    stream: ({ params }) => this.api.options(params),
  });

  protected readonly dates = computed(() =>
    this.columns().map(({ column, field }) => {
      const detected = DATE_FORMAT_OPTIONS.find((f) => f.value === column.detectedDateFormat);
      const format = this.draft().dateFormats[field.key] ?? detected?.value ?? '';
      const read =
        column.dateExample && format
          ? readDateAs(column.dateExample, format as ImportDateFormat)
          : null;
      const example = read
        ? `${column.header}: ${column.dateExample} → ${read}`
        : column.dateExample && format
          ? `${column.dateExample} is not a date in this format`
          : `The dates in ${column.header} can be read in more than one way`;
      return {
        key: field.key,
        label: `${field.label} format`,
        format,
        detected: !!detected,
        note: example,
      };
    }),
  );
  protected readonly employmentTypes = computed(() => withNone(this.known()?.employmentTypes));
  protected readonly workModes = computed(() => withNone(this.known()?.workModes));
  protected readonly checklists = computed(() => withNone(this.known()?.checklists));
  private readonly known = computed(() => (this.choices.hasValue() ? this.choices.value() : null));

  protected set(change: Partial<ImportOptions>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected setFormat(key: string, format: string): void {
    this.set({ dateFormats: { ...this.draft().dateFormats, [key]: format } });
  }

  protected reset(): void {
    this.draft.set({
      dateFormats: {},
      defaultEmploymentType: null,
      defaultWorkModeId: null,
      defaultChecklistTemplateId: null,
    });
  }
}

function withNone(options: readonly ImportOption[] | undefined) {
  return [
    { value: '', label: 'No default' },
    ...(options ?? []).map((o) => ({ value: o.value, label: o.label })),
  ];
}
