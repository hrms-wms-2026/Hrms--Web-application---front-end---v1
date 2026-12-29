import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, firstValueFrom, of } from 'rxjs';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { CharCounterComponent } from '../../../../shared/ui/char-counter/char-counter.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import {
  PeoplePickerComponent,
  PeoplePickerOption,
} from '../../../../shared/ui/people-picker/people-picker.component';
import { LeaveApprovalApiService } from '../../data-access/leave-approval-api.service';
import {
  InformPersonResponse,
  TimeOffInformOptionsResponse,
} from '../../models/leave-approval.model';

type GroupKey = 'manager' | 'team' | 'department';

interface InformGroup {
  key: GroupKey;
  label: string;
  names: string;
  ids: string[];
}

/**
 * "Let others know?" - tells the picked people that someone is away and when, never why. Opens once it knows who can be
 * told: right after the final approval (with Skip), or later from the approved request.
 */
@Component({
  selector: 'app-inform-others-dialog',
  standalone: true,
  imports: [ButtonComponent, CharCounterComponent, ModalComponent, PeoplePickerComponent],
  templateUrl: './inform-others-dialog.component.html',
  styleUrl: './inform-others-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InformOthersDialogComponent {
  private readonly api = inject(LeaveApprovalApiService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /** The approved request; null closes the popup. */
  readonly requestId = input<string | null>(null);
  /** Shown by itself after an approval, so leaving it reads "Skip". */
  readonly afterApproval = input(false);
  readonly sent = output<void>();
  readonly closed = output<void>();

  /** Same limit as the backend's InformOthersAboutTimeOffCommandValidator. */
  protected readonly noteMax = 300;
  protected readonly options = signal<TimeOffInformOptionsResponse | null>(null);
  protected readonly chosenGroups = signal<GroupKey[]>([]);
  protected readonly chosenPeople = signal<string[]>([]);
  protected readonly people = signal<PeoplePickerOption[]>([]);
  protected readonly note = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private known = new Map<string, PeoplePickerOption>();
  private searchRun = 0;

  protected readonly groups = computed<InformGroup[]>(() => {
    const o = this.options();
    if (!o) return [];
    const group = (key: GroupKey, label: string, members: InformPersonResponse[]): InformGroup => ({
      key,
      label: key === 'manager' ? label : `${label} (${members.length})`,
      names: members.map((m) => m.name).join(', '),
      ids: members.map((m) => m.employeeId),
    });
    return [
      group('manager', 'Their manager', o.manager ? [o.manager] : []),
      group('team', 'Their team', o.team),
      group('department', 'Their department', o.department),
    ].filter((g) => g.ids.length > 0);
  });

  /** Everyone picked, each once, whichever way they were picked. */
  protected readonly recipients = computed(() => [
    ...new Set([
      ...this.groups()
        .filter((g) => this.chosenGroups().includes(g.key))
        .flatMap((g) => g.ids),
      ...this.chosenPeople(),
    ]),
  ]);

  protected readonly subtitle = computed(() => {
    const name = this.options()?.employeeName;
    return name ? `Tell people that ${name} is away` : '';
  });
  protected readonly sendLabel = computed(() => {
    const count = this.recipients().length;
    return count === 0 ? 'Inform others' : `Inform ${count} ${count === 1 ? 'person' : 'people'}`;
  });
  protected readonly toldNames = computed(() =>
    (this.options()?.alreadyTold ?? []).map((p) => p.name).join(', '),
  );

  constructor() {
    effect(() => {
      const id = this.requestId();
      untracked(() => void this.load(id));
    });
  }

  protected toggleGroup(key: GroupKey): void {
    this.chosenGroups.update((keys) => toggled(keys, key));
  }

  protected togglePerson(id: string): void {
    this.chosenPeople.update((ids) => toggled(ids, id));
  }

  protected search(text: string): void {
    const run = ++this.searchRun;
    this.api
      .searchPeople(text)
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((found) => {
        if (run !== this.searchRun) return;
        const o = this.options();
        // The person who is away and whoever was told already are not offered.
        const told = new Set(o?.alreadyTold.map((p) => p.employeeId));
        const offered = found
          .filter((p) => !told.has(p.employeeId) && p.employeeId !== o?.employeeId)
          .map((p) => ({ id: p.employeeId, name: p.name }));
        for (const p of offered) this.known.set(p.id, p);
        // Picked people stay listed while searching for others.
        const picked = this.chosenPeople()
          .filter((id) => !offered.some((p) => p.id === id))
          .flatMap((id) => this.known.get(id) ?? []);
        this.people.set([...picked, ...offered]);
      });
  }

  protected async send(): Promise<void> {
    const id = this.requestId();
    if (!id || this.busy() || this.recipients().length === 0) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const { toldCount } = await firstValueFrom(
        this.api.informOthers(id, {
          employeeIds: this.recipients(),
          note: this.note().trim() || null,
        }),
      );
      this.notifications.success(`${toldCount} ${toldCount === 1 ? 'person' : 'people'} informed.`);
      this.sent.emit();
      this.close();
    } catch (err) {
      this.error.set(toSafeErrorMessage(err, 'They could not be informed. Please try again.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected close(): void {
    this.options.set(null);
    this.closed.emit();
  }

  private async load(id: string | null): Promise<void> {
    this.options.set(null);
    if (!id) return;
    this.chosenGroups.set([]);
    this.chosenPeople.set([]);
    this.people.set([]);
    this.known = new Map();
    this.note.set('');
    this.error.set(null);
    try {
      const options = await firstValueFrom(this.api.getInformOptions(id));
      if (this.requestId() !== id) return;
      this.options.set(options);
      this.search('');
    } catch {
      // The error handler already said why; there is nothing to show.
      if (this.requestId() === id) this.closed.emit();
    }
  }
}

function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}
