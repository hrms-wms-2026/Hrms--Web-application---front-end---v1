import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { toApiError } from '../../../../../core/errors/api-error';
import { NotificationService } from '../../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../../shared/ui/data-table/data-table.component';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { ListPagerComponent } from '../../../../../shared/ui/list-pager/list-pager.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { SelectComponent, SelectOption } from '../../../../../shared/ui/select/select.component';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportColumn,
  ImportColumnMapping,
  ImportField,
  ImportMapping,
  ImportOptions,
  plural,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportPageComponent } from '../../../ui/bulk-import/import-page.component';
import { ImportNoticeComponent } from '../../../ui/bulk-import/import-parts.component';
import { ImportOptionsModalComponent } from '../modals/import-options-modal.component';
import { SaveMappingModalComponent } from '../modals/save-mapping-modal.component';

const PAGE_SIZE = 8;
const TYPE_LABELS: Readonly<Record<string, string | undefined>> = {
  text: 'Text',
  email: 'Email',
  phone: 'Phone',
  date: 'Date',
  identifier: 'Text',
  option: 'Option',
  work_mode: 'Option',
  checklist: 'Option',
  department: 'Name',
  position: 'Name',
  manager: 'Email or number',
};

/** Step 2: connects the file's columns to employee fields. Every choice is saved as it is made. */
@Component({
  selector: 'app-map-step',
  standalone: true,
  imports: [
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DropdownMenuComponent,
    ErrorStateComponent,
    IconComponent,
    ImportNoticeComponent,
    ImportOptionsModalComponent,
    ImportPageComponent,
    ListPagerComponent,
    LoaderComponent,
    SaveMappingModalComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="columns"
      heading="Map employee fields"
      step="map"
      [subtitle]="subtitle()"
      [run]="store.run()"
      [footer]="true"
    >
      <ng-container importActions>
        @if (file(); as loaded) {
          @if (!loaded.frozen) {
            <app-button
              variant="secondary"
              data-testid="import-options"
              (pressed)="showOptions.set(true)"
            >
              <span class="with-icon"><app-icon name="settings" [size]="15" />Import options</span>
            </app-button>
            @if (templateItems().length) {
              <app-dropdown-menu
                ariaLabel="Load mapping"
                [items]="templateItems()"
                (selected)="loadTemplate($event)"
              >
                <span menu-trigger class="link-btn"
                  ><app-icon name="download" [size]="15" />Load mapping</span
                >
              </app-dropdown-menu>
            }
            <app-button variant="secondary" (pressed)="showSave.set(true)">
              <span class="with-icon"><app-icon name="save" [size]="15" />Save mapping</span>
            </app-button>
          }
        }
      </ng-container>

      @if (file(); as loaded) {
        <div class="toolbar">
          <span class="tag tag--accent">{{ mappedCount() }} mapped</span>
          <span class="tag">{{ ignoredCount() }} ignored</span>
          <span class="hint">{{ requirements() }}</span>
        </div>
        @if (loaded.frozen) {
          <app-import-notice
            >People from this file were already confirmed, so its mapping can no longer
            change.</app-import-notice
          >
        }
        <div>
          <app-data-table
            caption="Column mapping"
            minWidth="860px"
            [columns]="columns"
            [rows]="pageRows()"
            [trackBy]="trackById"
          >
            <ng-template appDataTableCell="header" let-row
              ><strong class="header">{{ row.header }}</strong></ng-template
            >
            <ng-template appDataTableCell="sample" let-row>{{
              row.samples[0] || 'Empty'
            }}</ng-template>
            <ng-template appDataTableCell="field" let-row>
              @if (row.isMetadata) {
                <span class="muted">Used to recognise employees</span>
              } @else {
                <app-select
                  size="sm"
                  placeholder="Do not import"
                  [ariaLabel]="'Employee field for ' + row.header"
                  [searchable]="true"
                  [disabled]="loaded.frozen"
                  [options]="optionsFor(row.index)"
                  [value]="mapping()[row.index] ?? ''"
                  (valueChange)="connect(row.index, $event)"
                />
              }
            </ng-template>
            <ng-template appDataTableCell="requirement" let-row>
              @if (fieldOf(row); as field) {
                <span class="tag" [class.tag--accent]="field.required">{{
                  field.required ? 'Required' : 'Optional'
                }}</span>
              } @else {
                <span class="muted">—</span>
              }
            </ng-template>
            <ng-template appDataTableCell="state" let-row>
              @if (row.isMetadata || fieldOf(row)) {
                <span class="with-icon ok"><app-icon name="check" [size]="14" />Mapped</span>
              } @else {
                <span class="muted">Ignored</span>
              }
            </ng-template>
          </app-data-table>
          <app-list-pager
            noun="columns"
            [page]="page()"
            [pageSize]="pageSize"
            [total]="loaded.columns.length"
            (pageChanged)="page.set($event)"
          />
        </div>
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
      } @else if (source.error()) {
        <app-error-state [message]="loadError()" [retryable]="true" (retry)="source.reload()" />
      } @else {
        <app-loader label="Loading columns" />
      }

      <ng-container importFooter>
        <button type="button" class="link-btn" (click)="go('upload')">
          <app-icon name="chevron-left" [size]="15" />Back
        </button>
        @if (missing().length) {
          <span class="hint" data-testid="missing-fields"
            >Still needed: {{ missing().join(', ') }}</span
          >
        } @else if (saving()) {
          <span class="hint">Saving…</span>
        } @else if (!unsaved()) {
          <span class="hint ok"><app-icon name="check" [size]="14" />All changes saved</span>
        }
        <span class="spacer"></span>
        @if (file()?.frozen) {
          <app-button (pressed)="go('validate')">Continue</app-button>
        } @else {
          <app-button
            data-testid="validate-records"
            [disabled]="!file() || missing().length > 0"
            [loading]="validating()"
            (pressed)="validate()"
          >
            <span class="with-icon"
              >Validate records<app-icon name="arrow-right" [size]="15"
            /></span>
          </app-button>
        }
      </ng-container>
    </app-import-page>

    @if (showOptions() && file(); as loaded) {
      <app-import-options-modal
        [columns]="dateColumns()"
        [options]="options()"
        (closed)="showOptions.set(false)"
        (applied)="applyOptions($event)"
      />
    }
    @if (showSave()) {
      <app-save-mapping-modal
        [mapping]="asList()"
        [options]="options()"
        [templates]="templates.value() ?? []"
        (closed)="showSave.set(false)"
        (changed)="templates.reload()"
      />
    }
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .header {
      color: var(--color-text-primary);
      font-weight: 600;
    }
  `,
})
export class MapStepComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  protected readonly store = inject(BulkImportRunStore);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(1);
  protected readonly showOptions = signal(false);
  protected readonly showSave = signal(false);
  protected readonly validating = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly source = loadResource({
    // Not reloaded after each save: what is on screen is what was saved.
    params: () => {
      const run = this.store.run();
      return run ? `${run.id}/${run.revisionNumber}` : undefined;
    },
    stream: ({ params }) => this.api.mapping(params.split('/')[0]),
  });
  protected readonly templates = loadResource({
    params: () => this.store.run()?.legalEntityId,
    stream: ({ params }) => this.api.mappingTemplates(params),
  });
  protected readonly file = signal<ImportMapping | null>(null);
  /** Field key by column index. */
  protected readonly mapping = signal<Readonly<Record<number, string | null | undefined>>>({});
  protected readonly options = signal<ImportOptions>({
    dateFormats: {},
    defaultEmploymentType: null,
    defaultWorkModeId: null,
    defaultChecklistTemplateId: null,
  });
  private readonly savedState = signal('');
  /** Somebody else changed the mapping: nothing is saved until their version is on screen. */
  private outdated = false;
  private saves: Promise<void> = Promise.resolve();

  private readonly fields = computed(
    () => new Map((this.file()?.fields ?? []).map((f) => [f.key, f])),
  );
  protected readonly asList = computed<readonly ImportColumnMapping[]>(() =>
    (this.file()?.columns ?? []).map((c) => ({
      index: c.index,
      fieldKey: this.mapping()[c.index] ?? null,
    })),
  );
  private readonly state = computed(() => JSON.stringify([this.asList(), this.options()]));
  protected readonly unsaved = computed(() => this.state() !== this.savedState());

  protected readonly subtitle = computed(() => {
    const file = this.file();
    return file
      ? `${file.fileName} · ${plural(file.rowCount, 'row')}, ${plural(file.columns.length, 'column')}`
      : '';
  });
  protected readonly loadError = computed(
    () => toApiError(this.source.error(), 'The columns could not be loaded.').message,
  );
  private readonly used = computed(
    () => new Set(this.asList().flatMap((m) => (m.fieldKey ? [m.fieldKey] : []))),
  );
  protected readonly mappedCount = computed(() => this.used().size);
  protected readonly ignoredCount = computed(
    () =>
      (this.file()?.columns ?? []).filter((c) => !c.isMetadata && !this.mapping()[c.index]).length,
  );
  /** A corrected file may leave out what the import already knows. */
  protected readonly missing = computed(() => {
    if (this.store.corrected())
      return this.used().size || !this.file() ? [] : ['at least one field'];
    const options = this.options();
    const defaults: Readonly<Record<string, string | null | undefined>> = {
      employmentType: options.defaultEmploymentType,
      workMode: options.defaultWorkModeId,
    };
    return (this.file()?.fields ?? [])
      .filter((f) => f.required && !this.used().has(f.key) && !defaults[f.key])
      .map((f) => (f.key in defaults ? `${f.label} (a column or a default)` : f.label));
  });
  protected readonly requirements = computed(() => {
    const required = (this.file()?.fields ?? []).filter(
      (f) => f.required && this.used().has(f.key),
    ).length;
    const options = this.options();
    const defaults = [
      options.defaultEmploymentType,
      options.defaultWorkModeId,
      options.defaultChecklistTemplateId,
    ].filter(Boolean).length;
    return `${plural(required, 'required field')} connected · ${plural(defaults, 'default')} set`;
  });
  protected readonly pageRows = computed(
    () => this.file()?.columns.slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE) ?? [],
  );
  protected readonly dateColumns = computed(() =>
    (this.file()?.columns ?? []).flatMap((column) => {
      const field = this.fieldOf(column);
      return field?.dataType === 'date' ? [{ column, field }] : [];
    }),
  );
  protected readonly templateItems = computed<MenuItem[]>(() =>
    (this.templates.value() ?? []).map((t) => ({ id: t.id, label: t.name })),
  );

  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'header', label: 'Uploaded column', width: '20%' },
    { key: 'sample', label: 'Sample value', width: '20%' },
    { key: 'field', label: 'Crownus employee field', width: '32%', interactive: true },
    { key: 'requirement', label: 'Requirement' },
    { key: 'state', label: 'Mapping' },
  ];
  protected readonly trackById = (row: ImportColumn): string => String(row.index);

  constructor() {
    effect(() => {
      if (!this.source.hasValue()) return;
      const file = this.source.value();
      untracked(() => this.show(file));
    });
  }

  protected fieldOf(column: ImportColumn): ImportField | undefined {
    const key = this.mapping()[column.index];
    return key ? this.fields().get(key) : undefined;
  }

  protected optionsFor(index: number): readonly SelectOption[] {
    const own = this.mapping()[index];
    return [
      { value: '', label: 'Do not import' },
      ...(this.file()?.fields ?? []).map((field) => {
        const taken = field.key !== own && this.used().has(field.key);
        return {
          value: field.key,
          label: field.label,
          group: field.category,
          detail: taken ? 'In use' : TYPE_LABELS[field.dataType],
          disabled: taken,
        };
      }),
    ];
  }

  protected connect(index: number, fieldKey: string): void {
    this.mapping.update((mapping) => ({ ...mapping, [index]: fieldKey || null }));
    this.save();
  }

  protected applyOptions(options: ImportOptions): void {
    this.options.set(options);
    this.showOptions.set(false);
    this.save();
  }

  protected loadTemplate(id: string): void {
    const template = this.templates.value()?.find((t) => t.id === id);
    const file = this.file();
    if (!template || !file) return;
    const byHeader = new Map(
      Object.entries(template.mapping).map(([header, key]) => [header.trim().toLowerCase(), key]),
    );
    const taken = new Set<string>();
    let matched = 0;
    this.mapping.set(
      Object.fromEntries(
        file.columns.map((column) => {
          const key = byHeader.get(column.header.trim().toLowerCase());
          if (!key || taken.has(key) || !this.fields().has(key) || column.isMetadata)
            return [column.index, null];
          taken.add(key);
          matched++;
          return [column.index, key];
        }),
      ),
    );
    this.options.set(template.options);
    this.notifications.success(
      `${template.name}: ${plural(matched, 'column')} of ${file.columns.length} connected.`,
    );
    this.save();
  }

  protected go(step: string): void {
    const run = this.store.run();
    if (run) void this.router.navigate(['/settings/bulk-onboarding', run.id, step]);
  }

  protected async validate(): Promise<void> {
    if (this.validating()) return;
    this.validating.set(true);
    this.error.set('');
    await this.saves;
    if (this.outdated) {
      this.validating.set(false);
      this.showNewest();
      return;
    }
    const outcome = await this.store.attempt((id, version) =>
      this.api.saveMapping(id, this.asList(), this.options(), true, version),
    );
    this.validating.set(false);
    if (outcome.ok) this.go('validate');
    else {
      this.error.set(outcome.error);
      if (outcome.conflict) this.showNewest();
    }
  }

  private showNewest(): void {
    this.outdated = true;
    this.source.reload();
    this.error.set('Someone else changed this mapping. Check the newest version below.');
  }

  private show(file: ImportMapping): void {
    this.outdated = false;
    this.file.set(file);
    this.page.set(1);
    this.options.set(file.options);
    this.mapping.set(
      Object.fromEntries(
        file.columns.map((c) => [
          c.index,
          file.saved ? c.fieldKey : (c.fieldKey ?? c.suggestedFieldKey),
        ]),
      ),
    );
    if (file.saved || file.frozen) this.savedState.set(this.state());
    else this.save();
  }

  /** One save at a time, each with the newest choices; a save that brings nothing new is skipped. */
  private save(): void {
    this.saves = this.saves.then(async () => {
      const state = this.state();
      if (this.outdated || state === this.savedState()) return;
      this.saving.set(true);
      const outcome = await this.store.attempt((id, version) =>
        this.api.saveMapping(id, this.asList(), this.options(), false, version),
      );
      this.saving.set(false);
      this.error.set(outcome.ok ? '' : outcome.error);
      if (outcome.ok) this.savedState.set(state);
      else if (outcome.conflict) this.showNewest();
    });
  }
}
