import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../../../core/errors/api-error';
import { NotificationService } from '../../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { InputComponent } from '../../../../../shared/ui/input/input.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportColumnMapping,
  ImportMappingTemplate,
  ImportOptions,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportNoticeComponent } from '../../../ui/bulk-import/import-parts.component';

/** Keeps the current mapping under a name, for the next file with the same columns. */
@Component({
  selector: 'app-save-mapping-modal',
  standalone: true,
  imports: [ButtonComponent, ImportNoticeComponent, InputComponent, ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal [open]="true" title="Save mapping" icon="save" size="md" (closed)="closed.emit()">
      <div class="dialog">
        <app-input
          label="Name"
          placeholder="Payroll export"
          [required]="true"
          [maxlength]="100"
          [value]="name()"
          (valueChange)="rename($event)"
        />
        @if (taken()) {
          <app-import-notice tone="warning"
            >A mapping with this name exists. Save again to replace it.</app-import-notice
          >
        } @else if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
        @if (templates().length) {
          <div>
            <h2 class="section-title">Saved mappings</h2>
            <ul>
              @for (template of templates(); track template.id) {
                <li>
                  <span>{{ template.name }}</span>
                  <button
                    type="button"
                    class="link-btn"
                    [attr.aria-label]="'Delete ' + template.name"
                    [disabled]="busy()"
                    (click)="remove(template)"
                  >
                    Delete
                  </button>
                </li>
              }
            </ul>
          </div>
        }
        <div class="dialog__foot">
          <button type="button" class="link-btn" (click)="closed.emit()">Cancel</button>
          <span class="spacer"></span>
          <app-button
            data-testid="save-mapping"
            [disabled]="!name().trim()"
            [loading]="busy()"
            (pressed)="save()"
          >
            {{ taken() ? 'Replace mapping' : 'Save mapping' }}
          </app-button>
        </div>
      </div>
    </app-modal>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    ul {
      margin: 0.4rem 0 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.8125rem;
    }
  `,
})
export class SaveMappingModalComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly store = inject(BulkImportRunStore);
  private readonly notifications = inject(NotificationService);

  readonly mapping = input.required<readonly ImportColumnMapping[]>();
  readonly options = input.required<ImportOptions>();
  readonly templates = input<readonly ImportMappingTemplate[]>([]);
  readonly closed = output<void>();
  /** The saved mappings are different now. */
  readonly changed = output<void>();

  protected readonly name = signal('');
  protected readonly taken = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected rename(name: string): void {
    this.name.set(name);
    this.taken.set(false);
    this.error.set('');
  }

  protected async save(): Promise<void> {
    const run = this.store.run();
    if (!run || !this.name().trim() || this.busy()) return;
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.api.saveMappingTemplate(
          run.id,
          this.name().trim(),
          this.mapping(),
          this.options(),
          this.taken(),
        ),
      );
      this.notifications.success('Mapping saved.');
      this.changed.emit();
      this.closed.emit();
    } catch (error) {
      const problem = toApiError(error, 'The mapping could not be saved.');
      this.taken.set(problem.kind === 'conflict');
      this.error.set(problem.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(template: ImportMappingTemplate): Promise<void> {
    const run = this.store.run();
    if (!run) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.deleteMappingTemplate(template.id, run.legalEntityId));
      this.changed.emit();
    } catch {
      // The global handler has already said what went wrong.
    } finally {
      this.busy.set(false);
    }
  }
}
