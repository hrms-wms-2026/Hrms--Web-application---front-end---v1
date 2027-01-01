import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { KpiTile, KpiTilesComponent } from '../../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import { ImportPreflight, plural } from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportNoticeComponent } from '../../../ui/bulk-import/import-parts.component';

/** The last look before anything is created. The numbers come from a fresh check on the server. */
@Component({
  selector: 'app-confirm-import-modal',
  standalone: true,
  imports: [
    ButtonComponent,
    IconComponent,
    ImportNoticeComponent,
    KpiTilesComponent,
    LoaderComponent,
    ModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      icon="checklist"
      size="lg"
      [open]="true"
      [title]="
        store.corrected() ? 'Confirm Revision ' + store.run()!.revisionNumber : 'Confirm onboarding'
      "
      [closeOnBackdropClick]="!submitting()"
      (closed)="closed.emit()"
    >
      <div class="dialog">
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
        @if (plan(); as check) {
          <app-import-notice>
            Only validated employees are onboarded. The remaining records stay in this import.
          </app-import-notice>
          <app-kpi-tiles ariaLabel="What will happen" [tiles]="tiles()" [maxColumns]="3" />
          @if (check.blockedReason) {
            <app-import-notice tone="danger">{{ check.blockedReason }}</app-import-notice>
          } @else {
            <ul class="checks">
              <li><app-icon class="ok" name="check" [size]="16" /><span>Pre-check passed</span></li>
              @if (check.createCount) {
                <li>
                  <app-icon class="ok" name="check" [size]="16" /><span
                    >Invitation emails are sent after each employee is created</span
                  >
                </li>
              }
              @for (change of check.orgChanges; track change.id) {
                <li>
                  <app-icon class="ok" name="check" [size]="16" />
                  <span>
                    @switch (change.type) {
                      @case ('create_department') {
                        New department: {{ change.name }}
                      }
                      @case ('create_position') {
                        New position: {{ change.name }}, {{ plural(change.capacity ?? 0, 'place') }}
                      }
                      @default {
                        {{ change.name }}: from {{ change.baselineCapacity }} to
                        {{ plural(change.capacity ?? 0, 'place') }}
                      }
                    }
                  </span>
                </li>
              }
            </ul>
            @for (warning of check.warnings; track warning) {
              <app-import-notice tone="warning">{{ warning }}</app-import-notice>
            }
            @if (check.createCount) {
              <label class="check">
                <input
                  type="checkbox"
                  data-testid="acknowledge-creates"
                  [checked]="creates()"
                  [disabled]="submitting()"
                  (change)="creates.set($any($event.target).checked)"
                />
                Onboard {{ plural(check.createCount, 'new employee') }}
              </label>
            }
            @if (check.updateEmployeeCount) {
              <label class="check">
                <input
                  type="checkbox"
                  data-testid="acknowledge-updates"
                  [checked]="updates()"
                  [disabled]="submitting()"
                  (change)="updates.set($any($event.target).checked)"
                />
                Apply approved changes to
                {{ plural(check.updateEmployeeCount, 'existing employee') }}
              </label>
            }
            <p class="small">{{ remainder() }}</p>
          }
        } @else if (!error()) {
          <app-loader label="Checking" />
        }
        <div class="dialog__foot">
          <button type="button" class="link-btn" [disabled]="submitting()" (click)="closed.emit()">
            Back to review
          </button>
          <span class="spacer"></span>
          @if (!plan() && error()) {
            <app-button (pressed)="check()">Check again</app-button>
          } @else {
            <app-button
              data-testid="confirm-import"
              [disabled]="!ready()"
              [loading]="submitting()"
              (pressed)="confirm()"
              >{{ action() }}</app-button
            >
          }
        </div>
      </div>
    </app-modal>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .checks {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      margin: 0;
      padding: 0.8rem 0.9rem;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      font-size: 0.8125rem;
      list-style: none;
    }
    .checks li {
      display: flex;
      gap: 0.55rem;
    }
  `,
})
export class ConfirmImportModalComponent {
  private readonly api = inject(BulkImportApiService);
  protected readonly store = inject(BulkImportRunStore);

  readonly closed = output<void>();
  readonly confirmed = output<void>();

  protected readonly plural = plural;
  protected readonly plan = signal<ImportPreflight | null>(null);
  protected readonly creates = signal(false);
  protected readonly updates = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal('');

  protected readonly tiles = computed<readonly KpiTile[]>(() => {
    const plan = this.plan()!;
    return [
      { label: 'New employees', value: plan.createCount, tone: 'success' },
      {
        label: 'Employee updates',
        value: plan.updateEmployeeCount,
        tone: plan.updateEmployeeCount ? 'accent' : 'neutral',
      },
      {
        label: 'Kept unresolved',
        value: plan.unresolvedCount,
        tone: plan.unresolvedCount ? 'warning' : 'neutral',
      },
    ];
  });
  protected readonly ready = computed(() => {
    const plan = this.plan();
    if (!plan?.planId || this.submitting()) return false;
    const onlyOrganization = plan.createCount + plan.updateEmployeeCount === 0;
    return onlyOrganization ? plan.orgChanges.length > 0 : this.creates() || this.updates();
  });
  protected readonly action = computed(() => {
    const plan = this.plan();
    if (!plan || plan.updateEmployeeCount > 0) return 'Confirm selected actions';
    return plan.createCount ? `Onboard ${plural(plan.createCount, 'employee')}` : 'Confirm changes';
  });
  protected readonly remainder = computed(() => {
    const plan = this.plan()!;
    return [
      ...(plan.unchangedCount + plan.keptCount
        ? [
            `${plural(plan.unchangedCount + plan.keptCount, 'matched record stays', 'matched records stay')} unchanged.`,
          ]
        : []),
      ...(plan.unresolvedCount
        ? [
            `${plural(plan.unresolvedCount, 'unresolved record stays', 'unresolved records stay')} in this import.`,
          ]
        : []),
    ].join(' ');
  });

  constructor() {
    void this.check();
  }

  protected async check(): Promise<void> {
    const run = this.store.run();
    if (!run) return;
    this.plan.set(null);
    try {
      this.plan.set(await firstValueFrom(this.api.preflight(run.id, run.editVersion)));
      this.error.set('');
    } catch (error) {
      await this.fail(error);
    }
  }

  protected async confirm(): Promise<void> {
    const run = this.store.run();
    const planId = this.plan()?.planId;
    if (!run || !planId || !this.ready()) return;
    this.submitting.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.finalize(run.id, planId, this.creates(), this.updates()));
      this.confirmed.emit();
    } catch (error) {
      this.creates.set(false);
      this.updates.set(false);
      await this.fail(error);
      this.plan.set(null);
    } finally {
      this.submitting.set(false);
    }
  }

  /** The import may have moved on: show the newest version behind this dialog and let the person check again. */
  private async fail(error: unknown): Promise<void> {
    const problem = toApiError(error, 'The import could not be checked. Try again.');
    if (problem.kind === 'conflict') await this.store.reload();
    this.error.set(problem.message);
  }
}
