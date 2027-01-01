import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { SelectComponent } from '../../../../../shared/ui/select/select.component';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportDateFormat,
  ImportRunRef,
  fileSizeLabel,
  runLabel,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportDropzoneComponent } from '../../../ui/bulk-import/import-dropzone.component';
import {
  ImportIdentityComponent,
  ImportNoticeComponent,
} from '../../../ui/bulk-import/import-parts.component';
import { DATE_FORMAT_OPTIONS } from '../../../utils/bulk-import-dates';

/** Adds a corrected file to an import as its next revision. */
@Component({
  selector: 'app-corrected-file-modal',
  standalone: true,
  imports: [
    ButtonComponent,
    IconComponent,
    ImportDropzoneComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    ModalComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="true"
      title="Upload corrected file"
      icon="save"
      size="lg"
      (closed)="closed.emit()"
    >
      <div class="dialog">
        <app-import-notice>
          This upload becomes Revision {{ next() }} of {{ label() }}. It does not start a separate
          import.
        </app-import-notice>
        @if (file(); as chosen) {
          <div class="card file">
            <app-import-identity icon="file-sheet" [name]="chosen.name" [detail]="size()" />
            <span class="spacer"></span>
            <app-button variant="secondary" size="sm" (pressed)="file.set(null)">
              <span class="with-icon"><app-icon name="refresh" [size]="14" />Replace</span>
            </app-button>
          </div>
        } @else {
          <app-import-dropzone [compact]="true" (chosen)="file.set($event)" />
        }
        <app-select
          label="Mapping configuration"
          [searchable]="false"
          [options]="mappingOptions()"
          [value]="mapping()"
          (valueChange)="mapping.set($event)"
        />
        <app-select
          label="Source date format"
          [searchable]="false"
          [options]="dateOptions"
          [value]="dateFormat()"
          (valueChange)="dateFormat.set($event)"
        />
        <label class="check">
          <input
            type="checkbox"
            [checked]="detect()"
            (change)="detect.set($any($event.target).checked)"
          />
          Detect existing employee differences for review
        </label>
        <p class="small">
          Full roster or unresolved-only files are accepted. People who were already onboarded are
          matched, not created again.
        </p>
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
        <div class="dialog__foot">
          <button type="button" class="link-btn" (click)="closed.emit()">Cancel</button>
          <span class="spacer"></span>
          <app-button
            data-testid="corrected-submit"
            [disabled]="!file()"
            [loading]="store.busy()"
            (pressed)="upload()"
          >
            <span class="with-icon"
              ><app-icon name="arrow-right" [size]="15" />Validate Revision {{ next() }}</span
            >
          </app-button>
        </div>
      </div>
    </app-modal>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .file {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
  `,
})
export class CorrectedFileModalComponent {
  private readonly api = inject(BulkImportApiService);
  protected readonly store = inject(BulkImportRunStore);

  readonly closed = output<void>();
  readonly uploaded = output<ImportRunRef>();

  protected readonly file = signal<File | null>(null);
  protected readonly mapping = signal('reuse');
  protected readonly dateFormat = signal('same');
  protected readonly detect = signal(true);
  protected readonly error = signal('');

  protected readonly label = computed(() => runLabel(this.store.run() ?? { runNumber: null }));
  protected readonly next = computed(() => (this.store.run()?.revisionNumber ?? 0) + 1);
  protected readonly size = computed(() => fileSizeLabel(this.file()?.size ?? 0));
  protected readonly mappingOptions = computed(() => [
    { value: 'reuse', label: `Reuse Revision ${this.next() - 1} mapping` },
    { value: 'new', label: 'Map the columns again' },
  ]);
  protected readonly dateOptions = [
    { value: 'same', label: 'Same as the previous file' },
    ...DATE_FORMAT_OPTIONS,
  ];

  protected async upload(): Promise<void> {
    const file = this.file();
    if (!file || this.store.busy()) return;
    this.error.set('');
    const format = this.dateFormat();
    const outcome = await this.store.attempt((id, version) =>
      this.api.uploadRevision(
        id,
        file,
        {
          reuseMapping: this.mapping() === 'reuse',
          dateFormat: format === 'same' ? '' : (format as ImportDateFormat),
          detectDifferences: this.detect(),
        },
        version,
      ),
    );
    if (outcome.ok) this.uploaded.emit(outcome.value);
    else this.error.set(outcome.error);
  }
}
