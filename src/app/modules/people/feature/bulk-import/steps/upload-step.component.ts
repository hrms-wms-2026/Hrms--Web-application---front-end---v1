import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../../../core/errors/api-error';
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
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { SelectComponent } from '../../../../../shared/ui/select/select.component';
import { saveBlob } from '../../../../../shared/utils/save-blob.util';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { LegalEntityStore } from '../../../../organization/state/legal-entity.store';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportColumn,
  ImportFileFormat,
  ImportMapping,
  fileSizeLabel,
  plural,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportDropzoneComponent } from '../../../ui/bulk-import/import-dropzone.component';
import { ImportPageComponent } from '../../../ui/bulk-import/import-page.component';
import {
  ImportChipComponent,
  ImportIdentityComponent,
  ImportNoticeComponent,
} from '../../../ui/bulk-import/import-parts.component';

interface PreviewRow {
  readonly id: string;
  readonly cells: readonly string[];
}

const PREVIEW_COLUMNS = 6;

/** Step 1. Choosing a file creates the import, so everything after it survives a refresh. */
@Component({
  selector: 'app-upload-step',
  standalone: true,
  imports: [
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DropdownMenuComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    ImportChipComponent,
    ImportDropzoneComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    ImportPageComponent,
    LoaderComponent,
    ModalComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="upload"
      heading="Upload employee file"
      subtitle="Choose an Excel or CSV file to start onboarding employees."
      currentLabel="New import"
      step="upload"
      [run]="run()"
      [footer]="true"
    >
      <ng-container importActions>
        @if (run()) {
          <app-button variant="secondary" (pressed)="leave()">
            <span class="with-icon"><app-icon name="save" [size]="15" />Save draft</span>
          </app-button>
        }
      </ng-container>

      @if (!run() && !legalEntityId()) {
        <app-empty-state
          title="No company selected"
          description="Select a company from the top navigation to import employees."
        />
      } @else if (!run() || replacing()) {
        <div class="toolbar">
          <h2 class="section-title">Employee roster</h2>
          <span class="spacer"></span>
          <app-dropdown-menu
            ariaLabel="Download example template"
            [items]="templateItems"
            (selected)="downloadTemplate($event)"
          >
            <span menu-trigger class="link-btn"
              ><app-icon name="download" [size]="15" />Download example template</span
            >
          </app-dropdown-menu>
        </div>
        <app-import-dropzone [busy]="uploading()" (chosen)="upload($event)" />
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
        <app-import-notice>
          Use your own column headers. You will connect them to Crownus employee fields in the next
          step.
        </app-import-notice>
      } @else if (mapping(); as file) {
        <div class="card">
          <div class="toolbar">
            <app-import-identity icon="file-sheet" [name]="file.fileName" [detail]="fileDetail()" />
            <app-import-chip
              [chip]="{
                label: ready() ? 'File ready' : 'Choose a worksheet',
                tone: ready() ? 'success' : 'warning',
              }"
            />
            <span class="spacer"></span>
            @if (!file.frozen) {
              <app-button variant="secondary" size="sm" (pressed)="replacing.set(true)">
                <span class="with-icon"><app-icon name="refresh" [size]="14" />Replace file</span>
              </app-button>
            }
          </div>
          <div class="facts">
            <app-select
              label="Worksheet"
              [searchable]="false"
              [disabled]="file.frozen || uploading() || file.sheetNames.length < 2"
              [options]="sheetOptions()"
              [value]="file.sheetName ?? ''"
              (valueChange)="readAgain($event, file.headerRow)"
            />
            <app-select
              label="Header row"
              [searchable]="false"
              [disabled]="file.frozen || uploading()"
              [options]="headerRows"
              [value]="'' + file.headerRow"
              (valueChange)="readAgain(file.sheetName ?? '', +$event)"
            />
            <div>
              <span>Employee rows</span><strong data-testid="row-count">{{ file.rowCount }}</strong>
            </div>
            <div>
              <span>Column headers</span><strong>{{ file.columns.length }}</strong>
            </div>
          </div>
        </div>
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
        @if (file.frozen) {
          <app-import-notice>
            People from this file were already confirmed. To change them, upload a corrected file
            from the import.
          </app-import-notice>
        }
        @if (ready()) {
          <div>
            <div class="toolbar preview-head">
              <h2 class="section-title">File preview</h2>
              <span class="hint">{{ previewHint() }}</span>
              <span class="spacer"></span>
              <button type="button" class="link-btn" (click)="showColumns.set(true)">
                <app-icon name="columns" [size]="15" />View columns
              </button>
            </div>
            <app-data-table
              caption="File preview"
              minWidth="760px"
              [columns]="previewColumns()"
              [rows]="previewRows()"
              [trackBy]="trackRow"
            >
              @for (column of previewSource(); track column.index) {
                <ng-template [appDataTableCell]="'c' + column.index" let-row>{{
                  row.cells[column.index] || '—'
                }}</ng-template>
              }
            </app-data-table>
          </div>
          <app-import-notice>
            {{ plural(file.rowCount, 'employee row') }} detected. Column mapping and validation
            happen in the next steps.
          </app-import-notice>
        }
      } @else if (source.error()) {
        <app-error-state [message]="sourceError()" [retryable]="true" (retry)="source.reload()" />
      } @else {
        <app-loader label="Reading file" />
      }

      <ng-container importFooter>
        <button
          type="button"
          class="link-btn"
          (click)="replacing() ? replacing.set(false) : leave()"
        >
          <app-icon name="chevron-left" [size]="15" />{{
            replacing() ? 'Keep current file' : run() ? 'Back to imports' : 'Cancel'
          }}
        </button>
        @if (ready() && !replacing()) {
          <span class="hint ok"><app-icon name="check" [size]="14" />File saved</span>
        } @else {
          <span class="hint">Choose a file to continue</span>
        }
        <span class="spacer"></span>
        <app-button
          data-testid="to-mapping"
          [disabled]="!ready() || replacing() || uploading()"
          (pressed)="next()"
        >
          <span class="with-icon">Map fields<app-icon name="arrow-right" [size]="15" /></span>
        </app-button>
      </ng-container>
    </app-import-page>

    @if (showColumns() && mapping(); as file) {
      <app-modal
        [open]="true"
        title="File columns"
        icon="layers"
        size="lg"
        [subtitle]="file.fileName"
        (closed)="showColumns.set(false)"
      >
        <app-data-table
          caption="File columns"
          [columns]="columnColumns"
          [rows]="file.columns"
          [trackBy]="trackColumn"
        >
          <ng-template appDataTableCell="header" let-row>{{ row.header }}</ng-template>
          <ng-template appDataTableCell="samples" let-row>{{
            row.samples.join(', ') || 'Empty'
          }}</ng-template>
        </app-data-table>
      </app-modal>
    }
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: 1rem;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--color-border);
    }
    .facts > div {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
    }
    .facts > div span {
      color: var(--color-text-secondary);
      font-size: 0.75rem;
    }
    .facts > div strong {
      color: var(--color-text-primary);
      font-size: 1.125rem;
    }
    .preview-head {
      margin-bottom: 0.6rem;
    }
  `,
})
export class UploadStepComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Absent on "New import", where there is no import yet. */
  private readonly store = inject(BulkImportRunStore, { optional: true });
  protected readonly legalEntityId = inject(LegalEntityStore).selectedLegalEntityId;

  protected readonly plural = plural;
  protected readonly run = computed(() => this.store?.run() ?? null);
  protected readonly replacing = signal(false);
  protected readonly uploading = signal(false);
  protected readonly showColumns = signal(false);
  protected readonly error = signal('');
  protected readonly mapping = signal<ImportMapping | null>(null);
  protected readonly source = loadResource({
    params: () => {
      const run = this.run();
      return run ? { id: run.id, change: this.store?.changes() } : undefined;
    },
    stream: ({ params }) => this.api.mapping(params.id),
  });

  protected readonly templateItems: MenuItem[] = [
    { id: 'xlsx', label: 'Excel (.xlsx)' },
    { id: 'csv', label: 'CSV (.csv)' },
  ];
  protected readonly headerRows = Array.from({ length: 10 }, (_, i) => ({
    value: String(i + 1),
    label: `Row ${i + 1}`,
  }));
  protected readonly columnColumns: readonly DataTableColumn[] = [
    { key: 'header', label: 'Column header', width: '40%' },
    { key: 'samples', label: 'First values', wrap: true },
  ];

  protected readonly ready = computed(
    () => (this.mapping()?.rowCount ?? 0) > 0 && !this.mapping()!.frozen,
  );
  protected readonly sourceError = computed(
    () => toApiError(this.source.error(), 'The file could not be read.').message,
  );
  protected readonly fileDetail = computed(() => {
    const file = this.mapping()!;
    const kind = /\.csv$/i.test(file.fileName) ? 'CSV file' : 'Excel workbook';
    return `${kind} · ${fileSizeLabel(file.fileSizeBytes)}`;
  });
  protected readonly sheetOptions = computed(() => {
    const names = this.mapping()?.sheetNames ?? [];
    return names.length
      ? names.map((name) => ({ value: name, label: name }))
      : [{ value: '', label: 'Not used in CSV files' }];
  });
  protected readonly previewSource = computed<readonly ImportColumn[]>(
    () =>
      this.mapping()
        ?.columns.filter((c) => !c.isMetadata)
        .slice(0, PREVIEW_COLUMNS) ?? [],
  );
  protected readonly previewColumns = computed<readonly DataTableColumn[]>(() =>
    this.previewSource().map((c) => ({ key: `c${c.index}`, label: c.header })),
  );
  protected readonly previewRows = computed<readonly PreviewRow[]>(
    () => this.mapping()?.previewRows.map((cells, i) => ({ id: String(i), cells })) ?? [],
  );
  protected readonly previewHint = computed(
    () =>
      `First ${plural(this.previewRows().length, 'employee record')} · ${this.previewSource().length} of ${plural(this.mapping()?.columns.length ?? 0, 'column')}`,
  );
  protected readonly trackRow = (row: PreviewRow): string => row.id;
  protected readonly trackColumn = (row: ImportColumn): string => String(row.index);

  constructor() {
    effect(() => {
      if (this.source.hasValue()) this.mapping.set(this.source.value());
    });
  }

  protected async upload(file: File): Promise<void> {
    if (this.uploading()) return;
    this.error.set('');
    this.uploading.set(true);
    try {
      if (this.store) {
        const outcome = await this.store.attempt((id, version) =>
          this.api.replaceSource(id, { file }, version),
        );
        if (outcome.ok) this.replacing.set(false);
        else this.error.set(outcome.error);
        return;
      }
      const legalEntityId = this.legalEntityId();
      if (!legalEntityId) return;
      const run = await firstValueFrom(this.api.upload(legalEntityId, file));
      await this.router.navigate(['..', run.id, 'upload'], {
        relativeTo: this.route,
        replaceUrl: true,
      });
    } catch (error) {
      this.error.set(toApiError(error, 'The file could not be uploaded. Try again.').message);
    } finally {
      this.uploading.set(false);
    }
  }

  protected async readAgain(sheetName: string, headerRow: number): Promise<void> {
    if (!this.store || this.uploading()) return;
    const current = this.mapping();
    if (sheetName === (current?.sheetName ?? '') && headerRow === current?.headerRow) return;
    this.error.set('');
    this.uploading.set(true);
    const outcome = await this.store.attempt((id, version) =>
      this.api.replaceSource(id, { sheetName: sheetName || undefined, headerRow }, version),
    );
    if (!outcome.ok) this.error.set(outcome.error);
    this.uploading.set(false);
  }

  protected async downloadTemplate(format: string): Promise<void> {
    try {
      saveBlob(
        await firstValueFrom(this.api.template(format as ImportFileFormat)),
        `onboarding-template.${format}`,
      );
    } catch {
      // The global handler has already said what went wrong.
    }
  }

  protected next(): void {
    const run = this.run();
    if (run) void this.router.navigate(['/settings/bulk-onboarding', run.id, 'map']);
  }

  protected leave(): void {
    void this.router.navigate(['/settings/bulk-onboarding']);
  }
}
