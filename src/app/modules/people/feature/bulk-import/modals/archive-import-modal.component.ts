import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { KpiTile, KpiTilesComponent } from '../../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import { ImportRunListItem, plural } from '../../../models/bulk-import.model';
import {
  ImportFileComponent,
  ImportNoticeComponent,
} from '../../../ui/bulk-import/import-parts.component';

/** Hides an import from normal work. Nothing is deleted, and it can be restored. */
@Component({
  selector: 'app-archive-import-modal',
  standalone: true,
  imports: [
    ButtonComponent,
    IconComponent,
    ImportFileComponent,
    ImportNoticeComponent,
    KpiTilesComponent,
    ModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="true"
      title="Archive import"
      icon="archive"
      size="lg"
      (closed)="closed.emit()"
    >
      <div class="dialog">
        <app-import-file [run]="run()" />
        <app-kpi-tiles ariaLabel="Import totals" [tiles]="tiles()" />
        @if (run().unresolvedCount > 0) {
          <app-import-notice tone="warning">
            {{ plural(run().unresolvedCount, 'employee record is', 'employee records are') }} still
            unresolved. Archiving pauses work on this import until it is restored.
          </app-import-notice>
        }
        <ul class="kept">
          <li>
            <app-icon name="check" [size]="16" />
            <div>
              <strong>Keep all records and revisions</strong>
              <p class="small">Uploaded files, results, issues and corrections stay available.</p>
            </div>
          </li>
          <li>
            <app-icon name="check" [size]="16" />
            <div>
              <strong>Keep existing employees unchanged</strong>
              <p class="small">
                {{
                  plural(
                    run().onboardedCount,
                    'onboarded employee stays',
                    'onboarded employees stay'
                  )
                }}
                active in Crownus.
              </p>
            </div>
          </li>
        </ul>
        @if (run().unresolvedCount > 0) {
          <label class="check">
            <input
              type="checkbox"
              data-testid="archive-acknowledge"
              [checked]="acknowledged()"
              (change)="acknowledged.set($any($event.target).checked)"
            />
            I understand that I must restore this import before resolving
            {{ run().unresolvedCount === 1 ? 'this record' : 'these records' }}.
          </label>
        }
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
        <div class="dialog__foot">
          <button type="button" class="link-btn" (click)="closed.emit()">Cancel</button>
          <span class="spacer"></span>
          <app-button
            data-testid="archive-confirm"
            [disabled]="!ready()"
            [loading]="saving()"
            (pressed)="archive()"
          >
            <span class="with-icon"><app-icon name="archive" [size]="15" />Archive import</span>
          </app-button>
        </div>
      </div>
    </app-modal>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .kept {
      margin: 0;
      padding: 0 0.9rem;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      list-style: none;
    }
    .kept li {
      display: flex;
      gap: 0.65rem;
      padding: 0.7rem 0;
      font-size: 0.8125rem;
    }
    .kept li + li {
      border-top: 1px solid var(--color-border);
    }
    .kept app-icon {
      padding-top: 2px;
      color: var(--color-success-text);
    }
  `,
})
export class ArchiveImportModalComponent {
  private readonly api = inject(BulkImportApiService);

  readonly run =
    input.required<
      Pick<
        ImportRunListItem,
        | 'id'
        | 'runNumber'
        | 'fileName'
        | 'createdAt'
        | 'totalRecords'
        | 'onboardedCount'
        | 'unresolvedCount'
      >
    >();
  readonly closed = output<void>();
  readonly archived = output<void>();

  protected readonly plural = plural;
  protected readonly acknowledged = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly ready = computed(
    () => this.acknowledged() || this.run().unresolvedCount === 0,
  );
  protected readonly tiles = computed<readonly KpiTile[]>(() => [
    { label: 'Total records', value: this.run().totalRecords },
    { label: 'Onboarded', value: this.run().onboardedCount, tone: 'success' },
    {
      label: 'Unresolved',
      value: this.run().unresolvedCount,
      tone: this.run().unresolvedCount ? 'warning' : 'neutral',
    },
  ]);

  protected async archive(): Promise<void> {
    if (!this.ready() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.archive(this.run().id, this.acknowledged()));
      this.archived.emit();
    } catch (error) {
      this.error.set(toApiError(error, 'The import could not be archived.').message);
    } finally {
      this.saving.set(false);
    }
  }
}
