/** Employment tab card: the hours this employee works today (their own or the company default), and upcoming
 * changes. Anyone with employees:write who covers the employee can add, edit or delete a change that hasn't started
 * (the API's canEdit says so; it also refuses self-edits without company-wide access). */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { NotificationService } from '../../../../core/services/notification.service';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal/confirm-modal.component';
import { EmployeeWorkScheduleApiService } from '../../data-access/employee-work-schedule-api.service';
import {
  EmployeeWorkScheduleResponse,
  EmployeeWorkScheduleVersion,
} from '../../models/employee-work-schedule.model';
import { addDays } from '../../../attendance/utils/shift.util';
import { ShiftChipComponent } from '../../../attendance/ui/shift-chip/shift-chip.component';
import {
  EmployeeWorkScheduleEditModalComponent,
  WorkScheduleEditTarget,
} from './employee-work-schedule-edit-modal.component';
import {
  formatBreak,
  formatHours,
  formatScheduleDate,
  formatWorkingDays,
} from './employee-work-schedule.utils';

@Component({
  selector: 'app-employee-work-schedule',
  standalone: true,
  imports: [ConfirmModalComponent, EmployeeWorkScheduleEditModalComponent, ShiftChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      data-testid="work-schedule-card"
      class="flex h-full flex-col rounded-xl border border-[var(--color-border)]/80 bg-[var(--color-surface)] p-4 shadow-xs"
    >
      <header class="mb-3 flex items-center gap-2.5">
        <span
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
          aria-hidden="true"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </span>
        <div class="min-w-0 flex-1">
          <h3 class="text-sm font-semibold text-[var(--color-text-primary)]">Work schedule</h3>
          <p class="text-xs text-[var(--color-text-secondary)]">
            The hours and days this employee is expected to work.
          </p>
        </div>
        @if (data()?.canEdit) {
          <button
            type="button"
            data-testid="add-work-schedule"
            class="text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
            (click)="openAdd()"
          >
            New change
          </button>
        }
      </header>

      @if (loading() && !data()) {
        <p class="text-sm text-[var(--color-text-secondary)]">Loading…</p>
      } @else if (loadError()) {
        <p class="text-sm text-[var(--color-danger-text)]">{{ loadError() }}</p>
      } @else if (data(); as d) {
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          @if (d.current.shiftName; as shift) {
            <app-shift-chip
              data-testid="current-shift"
              [name]="shift"
              [colour]="d.current.shiftColour ?? null"
            />
          }
          <span class="font-medium text-[var(--color-text-primary)]">{{
            hours(d.current.start, d.current.end)
          }}</span>
          <span class="text-[var(--color-text-secondary)]">{{
            breakLabel(d.current.breakMinutes)
          }}</span>
          <span class="text-[var(--color-text-secondary)]">{{
            daysLabel(d.current.workingDays)
          }}</span>
          <span
            class="rounded-full bg-[var(--color-surface-secondary)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-text-secondary)]"
          >
            {{ sourceLabel() }}
          </span>
        </div>

        @if (upcoming().length) {
          <h4 class="mt-4 mb-1 text-xs font-semibold text-[var(--color-text-secondary)]">
            Upcoming changes
          </h4>
          <ul class="divide-y divide-[var(--color-border)]">
            @for (v of upcoming(); track v.id) {
              <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span class="min-w-[7rem] font-medium text-[var(--color-text-primary)]">{{
                  date(startsShowing(v))
                }}</span>
                @if (v.usesCompanyDefault) {
                  <span class="text-[var(--color-text-secondary)]">Back to company default</span>
                } @else {
                  @if (v.shiftName; as shift) {
                    <app-shift-chip [name]="shift" [colour]="v.shiftColour ?? null" />
                  }
                  <span class="text-[var(--color-text-primary)]">{{ hours(v.start, v.end) }}</span>
                  <span class="text-[var(--color-text-secondary)]">{{
                    breakLabel(v.breakMinutes)
                  }}</span>
                  <span class="text-[var(--color-text-secondary)]">{{
                    daysLabel(v.workingDays)
                  }}</span>
                }
                @if (d.canEdit) {
                  <span class="ml-auto flex items-center gap-3">
                    <button
                      type="button"
                      data-testid="delete-work-schedule"
                      class="text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      (click)="askDelete(v)"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      data-testid="edit-work-schedule"
                      class="text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
                      (click)="openEdit(v)"
                    >
                      Edit
                    </button>
                  </span>
                }
              </li>
            }
          </ul>
        }

        <app-employee-work-schedule-edit-modal
          [employeeId]="employeeId()"
          [target]="editTarget()"
          [minDate]="d.today"
          [companyDefault]="d.companyDefault"
          (saved)="onSaved()"
          (closed)="editTarget.set(null)"
        />
      }
    </section>

    <app-confirm-modal
      [open]="deleteTarget() !== null"
      title="Delete this change?"
      [message]="'The change starting ' + date(deleteStart()) + ' will not happen.'"
      confirmLabel="Delete"
      [loading]="deleting()"
      (confirmed)="confirmDelete()"
      (cancelled)="deleteTarget.set(null)"
    />
  `,
})
export class EmployeeWorkScheduleComponent {
  private readonly api = inject(EmployeeWorkScheduleApiService);
  private readonly notifications = inject(NotificationService);

  readonly employeeId = input.required<string>();

  readonly data = signal<EmployeeWorkScheduleResponse | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly editTarget = signal<WorkScheduleEditTarget | null>(null);
  readonly deleteTarget = signal<EmployeeWorkScheduleVersion | null>(null);
  readonly deleting = signal(false);
  /** Only the newest load may write, so a slow answer for a previous employee is dropped. */
  private loadSeq = 0;

  readonly upcoming = computed(() => (this.data()?.versions ?? []).filter((v) => v.isEditable));
  /** The regular schedule that takes over when today's temporary shift ends, with the day it does. */
  private readonly afterTemporary = computed(() => {
    const endsOn = this.data()?.current.endsOn;
    if (!endsOn) return null;
    const id = this.data()
      ?.versions.filter((v) => v.effectiveFrom <= endsOn)
      .at(-1)?.id;
    return { id, from: addDays(endsOn, 1) };
  });

  readonly sourceLabel = computed(() => {
    const current = this.data()?.current;
    if (current?.shiftName) {
      const until = current.endsOn ? `Until ${formatScheduleDate(current.endsOn)}` : 'Ongoing';
      return current.effectiveFrom
        ? `From ${formatScheduleDate(current.effectiveFrom)} · ${until}`
        : until;
    }
    return current?.source === 'employee'
      ? `Custom from ${formatScheduleDate(current.effectiveFrom)}`
      : 'Company default';
  });

  readonly hours = formatHours;
  readonly breakLabel = formatBreak;
  readonly daysLabel = formatWorkingDays;
  readonly date = formatScheduleDate;

  protected readonly deleteStart = computed(() => {
    const target = this.deleteTarget();
    return target ? this.startsShowing(target) : null;
  });

  /** A change made under a temporary shift is only worked once that shift ends. */
  protected startsShowing(version: EmployeeWorkScheduleVersion): string {
    const after = this.afterTemporary();
    return after && after.id === version.id ? after.from : version.effectiveFrom;
  }

  constructor() {
    // Keyed on the employee id only, so re-renders never trigger a reload.
    effect(() => {
      const id = this.employeeId();
      void this.load(id);
    });
  }

  async load(id = this.employeeId()): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const data = await firstValueFrom(this.api.get(id));
      if (seq === this.loadSeq) this.data.set(data);
    } catch (err) {
      if (seq === this.loadSeq)
        this.loadError.set(toSafeErrorMessage(err, 'Could not load the work schedule.'));
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }

  openAdd(): void {
    this.editTarget.set({ version: null });
  }

  openEdit(version: EmployeeWorkScheduleVersion): void {
    this.editTarget.set({ version });
  }

  async onSaved(): Promise<void> {
    this.editTarget.set(null);
    await this.load();
  }

  askDelete(version: EmployeeWorkScheduleVersion): void {
    this.deleteTarget.set(version);
  }

  async confirmDelete(): Promise<void> {
    const version = this.deleteTarget();
    if (!version) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.remove(this.employeeId(), version.id));
      this.deleteTarget.set(null);
      this.notifications.success('Change deleted.');
      await this.load();
    } catch (err) {
      this.notifications.error(toSafeErrorMessage(err, 'Could not delete the change.'));
    } finally {
      this.deleting.set(false);
    }
  }
}
