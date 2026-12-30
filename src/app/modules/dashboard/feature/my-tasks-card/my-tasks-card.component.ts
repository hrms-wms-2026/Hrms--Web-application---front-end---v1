import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TaskFormModalComponent } from '../../../work/ui/task-form-modal/task-form-modal.component';
import { MyTasksApiService } from '../../data-access/my-tasks-api.service';
import { MyTaskItem, MyTasksResponse } from '../../models/my-tasks.model';
import { injectWidgetDataFeed } from '../../widgets/widget-data-feed';

/** "Show only the most relevant tasks, not the full task list" (dashboard spec) - the card
 * shows at most this many rows total, overdue first, then upcoming filling the rest. */
const MAX_VISIBLE_TASKS = 4;

@Component({
  selector: 'app-my-tasks-card',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, TaskFormModalComponent],
  templateUrl: './my-tasks-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyTasksCardComponent implements OnInit {
  private readonly api = inject(MyTasksApiService);

  protected readonly tasks = signal<MyTaskItem[]>([]);
  protected readonly loading = signal(true);
  /** A covered task opens here: the cover person may not be in its project, so the board could turn them away. */
  protected readonly openedCover = signal<MyTaskItem | null>(null);

  private readonly allOverdueTasks = computed(() => this.tasks().filter((t) => t.isOverdue));
  private readonly allUpcomingTasks = computed(() => this.tasks().filter((t) => !t.isOverdue));

  protected readonly overdueTasks = computed(() =>
    this.allOverdueTasks().slice(0, MAX_VISIBLE_TASKS),
  );
  protected readonly upcomingTasks = computed(() =>
    this.allUpcomingTasks().slice(0, Math.max(0, MAX_VISIBLE_TASKS - this.overdueTasks().length)),
  );

  protected readonly hasMoreTasks = computed(() => this.tasks().length > MAX_VISIBLE_TASKS);
  protected readonly hiddenTaskCount = computed(() =>
    Math.max(0, this.tasks().length - MAX_VISIBLE_TASKS),
  );

  // No dedicated cross-project "all tasks" page exists yet - "View all tasks" links to
  // the most urgent task's project board instead, since that's the closest thing to a
  // full list (the standalone task-detail page and its "My Task" tab were both removed
  // in favor of editing tasks in a modal on the board).
  protected readonly viewAllTasksLink = computed<string[] | null>(() => {
    const first = this.tasks().find((t) => !t.isCovering);
    return first ? ['/work', first.projectId, 'board'] : null;
  });

  /** Inside a dashboard frame the first payload comes from the bootstrap; otherwise (or when it isn't
   * available) the card fetches its own tasks as before. The card never reloads. */
  private readonly feed = injectWidgetDataFeed<MyTasksResponse>({
    apply: (response) => this.applyResponse(response),
    fetch: () => this.fetchTasks(),
  });

  ngOnInit(): void {
    this.feed.start();
  }

  protected refresh(): void {
    this.fetchTasks();
  }

  private fetchTasks(): void {
    this.api.getMyTasks().subscribe({
      next: (response) => this.applyResponse(response),
      error: () => {
        this.tasks.set([]);
        this.loading.set(false);
      },
    });
  }

  private applyResponse(response: MyTasksResponse): void {
    this.tasks.set(response.tasks);
    this.loading.set(false);
  }

  // Task details live in the board modal, so taskId navigates to the board and opens
  // the selected task rather than only scrolling to its card.
  protected taskLink(task: MyTaskItem): string[] {
    return ['/work', task.projectId, 'board'];
  }

  protected taskQueryParams(task: MyTaskItem): { taskId: string } {
    return { taskId: task.taskId };
  }

  protected dueDateLabel(dueDate: string): string {
    const date = new Date(`${dueDate}T00:00:00Z`);
    return Number.isNaN(date.getTime())
      ? dueDate
      : new Intl.DateTimeFormat(undefined, {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }).format(date);
  }
}
