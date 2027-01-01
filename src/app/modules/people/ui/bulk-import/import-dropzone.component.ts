import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { IMPORT_MAX_FILE_BYTES } from '../../models/bulk-import.model';

/** Takes one roster file, dropped or picked. Refuses what the server would refuse before sending it. */
@Component({
  selector: 'app-import-dropzone',
  standalone: true,
  imports: [ButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="zone"
      role="group"
      aria-label="Employee file"
      [class.zone--over]="over()"
      [class.zone--compact]="compact()"
      (dragover)="onDragOver($event)"
      (dragleave)="over.set(false)"
      (drop)="onDrop($event)"
    >
      <span class="zone__icon"><app-icon name="upload" [size]="22" /></span>
      <strong>Drag and drop your employee file here</strong>
      <span class="zone__limits">Excel (.xlsx) or CSV (.csv) · Up to 200 rows · 5 MB</span>
      <app-button [loading]="busy()" (pressed)="browse()">
        <span class="zone__button"><app-icon name="plus" [size]="15" />Browse files</span>
      </app-button>
      @if (error()) {
        <span class="zone__error" role="alert">{{ error() }}</span>
      }
      <input
        #picker
        type="file"
        hidden
        accept=".xlsx,.csv"
        data-testid="import-file"
        aria-label="Employee file"
        (change)="onPicked($event)"
      />
    </div>
  `,
  styles: `
    .zone {
      display: flex;
      min-height: 20rem;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.6rem;
      padding: 1.5rem;
      border: 1.5px dashed var(--color-border-strong);
      border-radius: var(--radius-content);
      background: var(--color-content-bg);
      color: var(--color-text-primary);
      font-size: 1rem;
      text-align: center;
    }
    .zone--compact {
      min-height: 11rem;
      font-size: 0.875rem;
    }
    .zone--over {
      border-color: var(--color-accent);
      background: color-mix(in srgb, var(--color-accent) 6%, var(--color-content-bg));
    }
    .zone__icon {
      display: inline-flex;
      width: 3rem;
      height: 3rem;
      align-items: center;
      justify-content: center;
      border-radius: 12px;
      background: var(--color-accent-subtle);
      color: var(--color-accent);
    }
    .zone__limits {
      color: var(--color-text-secondary);
      font-size: 0.8125rem;
    }
    .zone__button {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .zone__error {
      color: var(--color-danger-text);
      font-size: 0.8125rem;
    }
  `,
})
export class ImportDropzoneComponent {
  readonly compact = input(false);
  readonly busy = input(false);
  readonly chosen = output<File>();

  protected readonly over = signal(false);
  protected readonly error = signal('');
  private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');

  browse(): void {
    this.picker().nativeElement.click();
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.over.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    const files = event.dataTransfer?.files;
    if (files && files.length > 1) this.error.set('Drop one file at a time.');
    else this.take(files?.[0]);
  }

  protected onPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.take(input.files?.[0]);
    // The same file can be picked again after it was corrected.
    input.value = '';
  }

  private take(file: File | undefined): void {
    if (!file || this.busy()) return;
    const problem = rosterFileProblem(file);
    this.error.set(problem ?? '');
    if (!problem) this.chosen.emit(file);
  }
}

export function rosterFileProblem(file: File): string | null {
  if (!/\.(xlsx|csv)$/i.test(file.name)) return 'Choose an Excel (.xlsx) or CSV (.csv) file.';
  if (file.size === 0) return 'This file is empty.';
  if (file.size > IMPORT_MAX_FILE_BYTES) return 'This file is larger than 5 MB.';
  return null;
}
