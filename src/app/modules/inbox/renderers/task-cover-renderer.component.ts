import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TaskFormModalComponent } from '../../work/ui/task-form-modal/task-form-modal.component';
import { InboxItemDetailDto } from '../models/inbox.dto';
import { pick } from './renderer.util';

interface CoveredTaskView {
  id: string;
  label: string;
  dueDate: string | null;
  projectId: string;
  /** The cover is on today, so this person may work on the task. */
  canOpen: boolean;
}

/** "task-cover": the days and the tasks someone is asked to look after. Never the kind of time off or its reason. */
@Component({
  selector: 'app-task-cover-renderer',
  standalone: true,
  imports: [DatePipe, TaskFormModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rnd">
      <div class="rnd__row">
        <span class="rnd__key">Days</span>
        <span class="rnd__value" data-testid="cover-days"
          >{{ from() | date: 'd MMM' }} – {{ to() | date: 'd MMM' }}</span
        >
      </div>
      <div class="rnd__label">Tasks</div>
      @for (task of tasks(); track task.id) {
        <div class="rnd__box" data-testid="cover-task">
          <div class="rnd__row">
            <span class="rnd__key">{{ task.label }}</span>
            <span class="rnd__value">
              due {{ task.dueDate | date: 'd MMM' }}
              @if (task.canOpen) {
                ·
                <button
                  type="button"
                  class="font-semibold text-[var(--color-accent)] cursor-pointer hover:underline"
                  data-testid="cover-open-task"
                  [attr.aria-label]="'Open ' + task.label"
                  (click)="opened.set(task)"
                >
                  Open
                </button>
              }
            </span>
          </div>
        </div>
      }
      <p class="rnd__row">
        Once this is accepted and the time off is approved, the tasks can be opened here on those
        days. They stay assigned to the same person.
      </p>
    </div>
    @if (opened(); as task) {
      @defer {
        <app-task-form-modal
          [open]="true"
          mode="edit"
          [coverOnly]="true"
          [projectId]="task.projectId"
          [taskId]="task.id"
          (closed)="opened.set(null)"
        />
      }
    }
  `,
  styleUrl: './renderers.css',
})
export class TaskCoverRendererComponent {
  extra = input<Record<string, unknown> | null>(null);
  detail = input<InboxItemDetailDto | null>(null);

  /** Opens here: the cover person may not be in the project, so its board could turn them away. */
  protected readonly opened = signal<CoveredTaskView | null>(null);
  protected readonly from = computed(() => pick<string>(this.extra(), 'fromDate'));
  protected readonly to = computed(() => pick<string>(this.extra(), 'toDate'));
  protected readonly tasks = computed<CoveredTaskView[]>(() =>
    (pick<Record<string, unknown>[]>(this.extra(), 'tasks') ?? []).map((task) => ({
      id: String(pick(task, 'taskId')),
      label: `${pick(task, 'title')} · ${pick(task, 'projectName')}`,
      dueDate: pick<string>(task, 'dueDate'),
      projectId: String(pick(task, 'projectId')),
      canOpen: pick<boolean>(task, 'canOpen') === true,
    })),
  );
}
