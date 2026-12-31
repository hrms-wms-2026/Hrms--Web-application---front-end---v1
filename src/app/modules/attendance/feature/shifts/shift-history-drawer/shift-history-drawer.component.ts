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
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../../core/services/error-handler.service';
import { buildFileUrl } from '../../../../../shared/data-access/file-api.service';
import { AvatarComponent } from '../../../../../shared/ui/avatar/avatar.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { ShiftHistory, ShiftHistoryEntry } from '../../../models/shift.model';
import { ShiftDrawerComponent } from '../../../ui/shift-drawer/shift-drawer.component';
import { dateRangeWithYear, longDate } from '../../../utils/shift.util';

const KIND_TITLES: Readonly<Record<ShiftHistoryEntry['kind'], string>> = {
  regular: 'Regular assignment',
  temporary: 'Temporary assignment',
  day: 'One-day change',
  times: 'Shift times changed',
};

/** Who changed this person's shift, when, and from what to what. */
@Component({
  selector: 'app-shift-history-drawer',
  standalone: true,
  imports: [
    AvatarComponent,
    ButtonComponent,
    DatePipe,
    ErrorStateComponent,
    LoaderComponent,
    ShiftDrawerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-shift-drawer title="Shift history" width="43rem" (closed)="closed.emit()">
      @if (history(); as h) {
        <div class="history-person">
          <app-avatar size="sm" [avatarUrl]="avatarUrl()" [userName]="h.name" />
          <div>
            <strong>{{ h.name }}</strong>
            <span>{{ h.department }}</span>
          </div>
          <span class="history-lock">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            Read-only
          </span>
        </div>
        @for (entry of h.entries; track entry.id) {
          <article class="history-entry" data-testid="history-entry">
            <header>
              <h3>{{ titles[entry.kind] }}</h3>
              <time [attr.datetime]="entry.changedAt">{{
                entry.changedAt | date: 'd MMM y, HH:mm'
              }}</time>
            </header>
            <div class="history-change">
              <div>
                <span>Before</span><strong>{{ entry.before }}</strong>
              </div>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              <div>
                <span>After</span><strong>{{ entry.after }}</strong>
              </div>
            </div>
            <p>{{ when(entry) }}</p>
            <p class="history-by">Changed by {{ entry.changedBy }}</p>
          </article>
        } @empty {
          <p class="history-by" data-testid="history-empty">No shift changes yet.</p>
        }
      } @else if (error()) {
        <app-error-state [message]="error()" [retryable]="true" (retry)="load()" />
      } @else {
        <app-loader label="Loading history…" />
      }
      <app-button drawerFooter variant="secondary" (pressed)="closed.emit()">Close</app-button>
    </app-shift-drawer>
  `,
  styleUrl: './shift-history-drawer.component.css',
})
export class ShiftHistoryDrawerComponent {
  private readonly api = inject(ShiftsApiService);

  readonly companyId = input.required<string>();
  readonly employeeId = input.required<string>();
  readonly closed = output<void>();

  protected readonly history = signal<ShiftHistory | null>(null);
  protected readonly error = signal('');
  protected readonly titles = KIND_TITLES;
  protected readonly avatarUrl = computed(() => {
    const fileId = this.history()?.avatarFileId;
    return fileId ? buildFileUrl(fileId) : null;
  });

  constructor() {
    effect(() => {
      this.companyId();
      this.employeeId();
      untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    const employeeId = this.employeeId();
    this.history.set(null);
    this.error.set('');
    try {
      const history = await firstValueFrom(this.api.history(this.companyId(), employeeId));
      if (employeeId === this.employeeId()) this.history.set(history);
    } catch (error) {
      if (employeeId === this.employeeId())
        this.error.set(toSafeErrorMessage(error, 'Could not load the shift history.'));
    }
  }

  /** "18–22 Jan 2027 · Mon–Fri · Returns to Morning", "6 Jan 2027 · Only this day", "From 14 Dec 2026 · …" */
  protected when(entry: ShiftHistoryEntry): string {
    const dates =
      entry.kind === 'day'
        ? `${longDate(entry.startsOn)} · Only this day`
        : entry.endsOn
          ? dateRangeWithYear(entry.startsOn, entry.endsOn)
          : `From ${longDate(entry.startsOn)}`;
    return entry.details ? `${dates} · ${entry.details}` : dates;
  }
}
