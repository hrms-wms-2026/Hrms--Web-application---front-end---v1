import { Component, input, output } from '@angular/core';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';

export interface AssetRowView {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: 'staged' | 'uploading' | 'uploaded' | 'error';
  errorMessage?: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

@Component({
  selector: 'app-asset-upload-list',
  standalone: true,
  imports: [ButtonComponent],
  template: `
    <div class="flex flex-col gap-2">
      <div class="asset-dropzone relative flex flex-col items-center justify-center text-center">
        <svg
          class="h-6 w-6 text-[var(--color-text-secondary)]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M16 16.5h1.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.6 3.5 3.5 0 0 0 6.5 16.5H8" />
          <path d="M12 20v-8.5" />
          <path d="m8.75 14.75 3.25-3.25 3.25 3.25" />
        </svg>
        <span class="text-sm font-semibold text-[var(--color-text-primary)]"
          >Drop files here or click to browse</span
        >
        <span class="text-xs text-[var(--color-text-secondary)]"
          >Supports PDF, DOCX, XLSX, PNG, JPG, GIF, ZIP (Max 25 MB)</span
        >
        <input
          data-testid="asset-file-input"
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.zip"
          [disabled]="disabled()"
          class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          (change)="onFileInputChange($event)"
        />
      </div>

      @for (row of rows(); track row.id) {
        <div
          data-testid="asset-row"
          class="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] px-2.5 py-2"
        >
          <div class="flex flex-col">
            <span class="text-xs font-medium text-[var(--color-text-primary)]">{{
              row.fileName
            }}</span>
            <span class="text-[10px] text-[var(--color-text-secondary)]">
              {{ formatSize(row.sizeBytes) }}
              @if (row.status === 'staged') {
                · Pending upload
              }
              @if (row.status === 'uploading') {
                · Uploading…
              }
              @if (row.status === 'error') {
                · {{ row.errorMessage ?? 'Upload failed.' }}
              }
            </span>
          </div>
          <div class="flex items-center gap-1">
            @if (row.status === 'error') {
              <span
                role="presentation"
                data-testid="asset-retry-button"
                (click)="retryRequested.emit(row.id)"
              >
                <app-button variant="secondary" size="sm">Retry</app-button>
              </span>
            }
            <span
              role="presentation"
              data-testid="asset-remove-button"
              (click)="removeRequested.emit(row.id)"
            >
              <app-button variant="secondary" size="sm">Remove</app-button>
            </span>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      /* Scoped rather than Tailwind arbitrary values, which would grow the global stylesheet. */
      .asset-dropzone {
        gap: 0.125rem;
        padding: 0.875rem 1rem;
        border: 1.5px dashed;
        border-radius: 10px;
        border-color: color-mix(in srgb, var(--color-text-secondary) 40%, transparent);
        background: color-mix(in srgb, var(--color-accent) 3%, var(--color-field-bg));
        transition:
          border-color 140ms ease,
          background-color 140ms ease;
      }
      .asset-dropzone > svg {
        margin-bottom: 0.125rem;
      }
      .asset-dropzone:hover {
        border-color: var(--color-accent);
        background: color-mix(in srgb, var(--color-accent) 6%, var(--color-field-bg));
      }
    `,
  ],
})
export class AssetUploadListComponent {
  rows = input<readonly AssetRowView[]>([]);
  disabled = input(false);

  filesPicked = output<File[]>();
  removeRequested = output<string>();
  retryRequested = output<string>();

  protected readonly formatSize = formatSize;

  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    if (files.length > 0) {
      this.filesPicked.emit(files);
    }
    input.value = '';
  }
}
