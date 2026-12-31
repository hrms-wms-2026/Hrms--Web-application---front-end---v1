import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { LeaveRequestApiService } from '../../data-access/leave-request-api.service';
import {
  TaskCoverPickerComponent,
  TaskCoverSelection,
} from '../task-cover-picker/task-cover-picker.component';

/** "Pick cover" on your own request, once sent: after someone said no, or when it was sent for you. */
@Component({
  selector: 'app-choose-cover-dialog',
  standalone: true,
  imports: [ButtonComponent, ModalComponent, TaskCoverPickerComponent],
  template: `
    @if (requestId(); as id) {
      <app-modal
        [open]="true"
        title="Pick cover"
        subtitle="For tasks nobody covers yet"
        icon="users"
        size="md"
        (closed)="closed.emit()"
      >
        <div class="ccd" data-testid="choose-cover-dialog">
          <app-task-cover-picker [requestId]="id" (changed)="selection.set($event)" />
          @if (error()) {
            <p class="ccd__error" role="alert">{{ error() }}</p>
          }
          <div class="ccd__actions">
            <app-button variant="secondary" [disabled]="busy()" (pressed)="closed.emit()"
              >Cancel</app-button
            >
            <app-button
              data-testid="choose-cover-send"
              [disabled]="!selection().choice || !selection().ready"
              [loading]="busy()"
              (pressed)="send()"
              >Ask them</app-button
            >
          </div>
        </div>
      </app-modal>
    }
  `,
  styles: `
    .ccd {
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
    }
    .ccd__error {
      margin: 0;
      color: var(--color-danger-text);
      font-size: 0.8rem;
    }
    .ccd__actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChooseCoverDialogComponent {
  private readonly api = inject(LeaveRequestApiService);
  private readonly notifications = inject(NotificationService);

  /** The caller's own request; null closes the popup. */
  readonly requestId = input<string | null>(null);
  readonly sent = output<void>();
  readonly closed = output<void>();

  protected readonly selection = signal<TaskCoverSelection>({ choice: null, ready: false });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.requestId();
      untracked(() => {
        this.selection.set({ choice: null, ready: false });
        this.error.set(null);
      });
    });
  }

  protected async send(): Promise<void> {
    const id = this.requestId();
    const { choice, ready } = this.selection();
    if (!id || !choice || !ready || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.chooseCover(id, {
          picks: choice.picks ?? [],
          replacements: choice.replacements ?? [],
        }),
      );
      this.notifications.success('They have been asked to cover.');
      this.sent.emit();
      this.closed.emit();
    } catch (err) {
      this.error.set(toSafeErrorMessage(err, 'They could not be asked. Please try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
