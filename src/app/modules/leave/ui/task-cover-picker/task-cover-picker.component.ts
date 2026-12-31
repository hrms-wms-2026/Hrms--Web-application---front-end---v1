import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { firstValueFrom, map, tap } from 'rxjs';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import {
  PersonPickerDialogComponent,
  PersonPickerOption,
  PersonSearch,
} from '../../../../shared/ui/person-picker-dialog/person-picker-dialog.component';
import { LeaveApprovalApiService } from '../../data-access/leave-approval-api.service';
import { LeaveRequestApiService } from '../../data-access/leave-request-api.service';
import {
  CoveringForResponse,
  TaskCoverChoice,
  TaskCoverOptionsResponse,
} from '../../models/leave-request.model';

interface Person {
  id: string;
  name: string;
}

/** What the picker currently holds. `ready` is false while something still has to be picked or explained. */
export interface TaskCoverSelection {
  choice: TaskCoverChoice | null;
  ready: boolean;
}

/** Which row the person popup is picking for: every task, one task, or a cover to hand over. */
type Target = { kind: 'all' } | { kind: 'task'; id: string } | { kind: 'replace'; id: string };

/**
 * Who looks after your tasks while you are away. Shows nothing when no task is due in those days and you cover for
 * nobody. In the time off form (no `requestId`) you pick someone for every task or say why not; on a request already
 * sent you pick for what is still open.
 */
@Component({
  selector: 'app-task-cover-picker',
  standalone: true,
  imports: [DatePipe, InputComponent, PersonPickerDialogComponent],
  templateUrl: './task-cover-picker.component.html',
  styleUrl: './task-cover-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskCoverPickerComponent {
  private readonly api = inject(LeaveRequestApiService);
  private readonly people = inject(LeaveApprovalApiService);

  /** The period as ISO instants; null until the dates are valid. Not needed with `requestId`. */
  readonly startAt = input<string | null>(null);
  readonly endAt = input<string | null>(null);
  /** A request already sent: pick for what nobody covers yet. */
  readonly requestId = input<string | null>(null);
  readonly changed = output<TaskCoverSelection>();

  /** Same limit as the backend's TaskCoverChoice.MaxReasonLength. */
  protected readonly reasonMax = 300;
  protected readonly options = signal<TaskCoverOptionsResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly perTask = signal(false);
  protected readonly everyone = signal<Person | null>(null);
  protected readonly byTask = signal<Readonly<Record<string, Person>>>({});
  protected readonly byCover = signal<Readonly<Record<string, Person>>>({});
  protected readonly without = signal(false);
  protected readonly reason = signal('');
  protected readonly target = signal<Target | null>(null);
  /** The person popup only hands back ids. */
  private readonly names = new Map<string, string>();
  private loadRun = 0;

  protected readonly tasks = computed(() => this.options()?.tasks ?? []);
  /** Covers you agreed to: someone has to take over. */
  protected readonly accepted = computed(() =>
    (this.options()?.covering ?? []).filter((c) => c.accepted),
  );
  /** Asks you have not answered: requesting these days answers them with no. */
  protected readonly unanswered = computed(() =>
    (this.options()?.covering ?? []).filter((c) => !c.accepted),
  );
  /** Who can't be picked for the open row: taking over a cover only needs the days of that cover. */
  protected readonly away = computed<PersonPickerOption[]>(() => {
    const target = this.target();
    const options = this.options();
    const away =
      target?.kind === 'replace'
        ? options?.covering.find((c) => c.coverId === target.id)?.away
        : options?.away;
    return (away ?? []).map((p) => ({ id: p.employeeId, name: p.name }));
  });
  protected readonly hidden = computed(() => this.options()?.hiddenEmployeeIds ?? []);

  private readonly selection = computed<TaskCoverSelection>(() => {
    if (!this.options()) return { choice: null, ready: !this.loading() };
    const tasks = this.tasks();
    const accepted = this.accepted();
    if (tasks.length === 0 && accepted.length === 0) return { choice: null, ready: true };

    const sent = this.requestId() !== null;
    if (this.without() && !sent) {
      const why = this.reason().trim();
      return {
        choice: { picks: [], replacements: [], withoutCoverReason: why || null },
        ready: why.length > 0,
      };
    }
    const tasksOf = new Map<string, string[]>();
    for (const task of tasks) {
      const person = this.personFor(task.taskId);
      if (person) tasksOf.set(person.id, [...(tasksOf.get(person.id) ?? []), task.taskId]);
    }
    const picks = [...tasksOf].map(([coverEmployeeId, taskIds]) => ({ coverEmployeeId, taskIds }));
    const replacements = accepted.flatMap((c) => {
      const person = this.byCover()[c.coverId];
      return person ? [{ coverId: c.coverId, employeeId: person.id }] : [];
    });
    const picked = picks.reduce((count, p) => count + p.taskIds.length, 0);
    return {
      choice: { picks, replacements, withoutCoverReason: null },
      ready: sent
        ? picked + replacements.length > 0
        : picked === tasks.length && replacements.length === accepted.length,
    };
  });

  /** Everyone in the company, the same search "Inform others" uses. */
  protected readonly search: PersonSearch = (text) =>
    this.people.searchPeople(text).pipe(
      map((found) => found.map((p) => ({ id: p.employeeId, name: p.name }))),
      tap((found) => found.forEach((p) => this.names.set(p.id, p.name))),
    );

  constructor() {
    effect(() => {
      const [requestId, startAt, endAt] = [this.requestId(), this.startAt(), this.endAt()];
      untracked(() => void this.load(requestId, startAt, endAt));
    });
    effect(() => {
      const selection = this.selection();
      untracked(() => this.changed.emit(selection));
    });
  }

  protected personFor(taskId: string): Person | null {
    return this.perTask() ? (this.byTask()[taskId] ?? null) : this.everyone();
  }

  protected retry(): void {
    void this.load(this.requestId(), this.startAt(), this.endAt());
  }

  protected setPerTask(on: boolean): void {
    // Start from the person already picked for everything.
    const person = this.everyone();
    if (on && person)
      this.byTask.set(Object.fromEntries(this.tasks().map((t) => [t.taskId, person])));
    this.perTask.set(on);
  }

  protected onPicked(id: string | undefined): void {
    const target = this.target();
    this.target.set(null);
    if (!target || !id) return;
    const person = { id, name: this.names.get(id) ?? 'Selected person' };
    if (target.kind === 'all') this.everyone.set(person);
    else if (target.kind === 'task') this.byTask.update((m) => ({ ...m, [target.id]: person }));
    else this.byCover.update((m) => ({ ...m, [target.id]: person }));
  }

  protected taskCount(cover: CoveringForResponse): string {
    return `${cover.taskCount} ${cover.taskCount === 1 ? 'task' : 'tasks'}`;
  }

  private async load(
    requestId: string | null,
    startAt: string | null,
    endAt: string | null,
  ): Promise<void> {
    const run = ++this.loadRun;
    this.failed.set(false);
    if (!requestId && (!startAt || !endAt)) {
      this.options.set(null);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    try {
      const options = await firstValueFrom(
        this.api.coverOptions(requestId ? { requestId } : { startAt: startAt!, endAt: endAt! }),
      );
      if (run !== this.loadRun) return;
      this.dropUnavailable(options);
      this.options.set(options);
    } catch {
      if (run !== this.loadRun) return;
      this.options.set(null);
      this.failed.set(true);
    } finally {
      if (run === this.loadRun) this.loading.set(false);
    }
  }

  /** New dates can make someone picked earlier unavailable. */
  private dropUnavailable(options: TaskCoverOptionsResponse): void {
    const hidden = new Set(options.hiddenEmployeeIds);
    const isGone = (person: Person, away: { employeeId: string }[]) =>
      hidden.has(person.id) || away.some((p) => p.employeeId === person.id);
    this.everyone.update((person) => (person && isGone(person, options.away) ? null : person));
    this.byTask.update((picked) =>
      Object.fromEntries(
        Object.entries(picked).filter(([, person]) => !isGone(person, options.away)),
      ),
    );
    this.byCover.update((picked) =>
      Object.fromEntries(
        Object.entries(picked).filter(([coverId, person]) => {
          const cover = options.covering.find((c) => c.coverId === coverId);
          return !!cover && !isGone(person, cover.away);
        }),
      ),
    );
  }
}
