import { OverlayModule } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../../core/services/error-handler.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { buildFileUrl } from '../../../../../shared/data-access/file-api.service';
import { AvatarComponent } from '../../../../../shared/ui/avatar/avatar.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableRowAfterDirective,
} from '../../../../../shared/ui/data-table/data-table.component';
import { DatePickerComponent } from '../../../../../shared/ui/date-picker/date-picker.component';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { SelectComponent, SelectOption } from '../../../../../shared/ui/select/select.component';
import { WEEKDAY_OPTIONS } from '../../../../organization/utils/general-settings-options';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import {
  Shift,
  ShiftAssignmentResult,
  ShiftAssignmentTarget,
  ShiftCell,
  ShiftDayEdit,
  ShiftPeople,
  ShiftPreviewRow,
} from '../../../models/shift.model';
import { ShiftChipComponent } from '../../../ui/shift-chip/shift-chip.component';
import { ShiftDayOptionsComponent } from '../../../ui/shift-day-options/shift-day-options.component';
import { ShiftDrawerComponent } from '../../../ui/shift-drawer/shift-drawer.component';
import {
  ShiftPeopleFieldComponent,
  ShiftPeoplePickerComponent,
} from '../../../ui/shift-people-field/shift-people-field.component';
import {
  SHIFT_TONE_STYLES,
  addDays,
  cellTitle,
  cellTone,
  countText,
  dateRange,
  dateRangeWithYear,
  daysText,
  hoursText,
  longDate,
  shiftHoursOn,
  shortDate,
  summaryLine,
  weekdayShort,
} from '../../../utils/shift.util';

export const COMPANY_HOURS = 'company';
export const MAX_PEOPLE = 500;
const PREVIEW_DELAY_MS = 250;

type RowAction = '' | 'change' | 'keep';

interface OpenDay {
  readonly row: ShiftPreviewRow;
  readonly cell: ShiftCell;
  readonly origin: HTMLElement;
}

/**
 * Gives people a shift. Before anything is saved HR sees what each person has now and will have, decides person by
 * person where a schedule would be replaced, and can adjust single days. Everything is saved together or not at all.
 */
@Component({
  selector: 'app-assign-shift-drawer',
  standalone: true,
  imports: [
    AvatarComponent,
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DataTableRowAfterDirective,
    DatePickerComponent,
    DropdownMenuComponent,
    OverlayModule,
    SelectComponent,
    ShiftChipComponent,
    ShiftDayOptionsComponent,
    ShiftDrawerComponent,
    ShiftPeopleFieldComponent,
    ShiftPeoplePickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './assign-shift-drawer.component.html',
  styleUrl: './assign-shift-drawer.component.css',
})
export class AssignShiftDrawerComponent {
  private readonly api = inject(ShiftsApiService);
  private readonly notifications = inject(NotificationService);

  readonly companyId = input.required<string>();
  readonly shifts = input.required<readonly Shift[]>();
  /** Who is chosen when the panel opens. */
  readonly employeeIds = input<readonly string[]>([]);
  /** The Monday being looked at behind the panel: the first suggestion for the start date. */
  readonly weekStart = input('');
  readonly assigned = output<void>();
  readonly closed = output<void>();

  protected readonly people = signal<ShiftPeople | null>(null);
  protected readonly loadError = signal('');
  protected readonly selected = linkedSignal<ReadonlySet<string>>(
    () => new Set(this.employeeIds()),
  );
  protected readonly pickerOpen = linkedSignal(() => this.employeeIds().length === 0);

  /** '' = not chosen yet, COMPANY_HOURS, or a shift's id. */
  protected readonly shiftChoice = signal('');
  protected readonly workingDays = signal<readonly number[]>([1, 2, 3, 4, 5]);
  protected readonly startsOn = signal('');
  protected readonly hasEnd = signal(false);
  protected readonly endsOn = signal('');

  protected readonly today = computed(() => this.people()?.today ?? '');
  protected readonly isCompanyHours = computed(() => this.shiftChoice() === COMPANY_HOURS);
  protected readonly shift = computed(
    () => this.shifts().find((shift) => shift.id === this.shiftChoice()) ?? null,
  );
  protected readonly shiftOptions = computed<readonly SelectOption[]>(() => [
    ...this.shifts()
      .filter((shift) => shift.isActive)
      .map((shift) => ({ value: shift.id, label: `${shift.name} · ${this.hoursOf(shift)}` })),
    { value: COMPANY_HOURS, label: 'Company hours (no shift)' },
  ]);
  protected readonly chosenHours = computed(() => {
    const shift = this.shift();
    return shift ? this.hoursOf(shift) : '';
  });

  protected readonly startError = computed(() =>
    this.startsOn() && this.startsOn() < this.today() ? 'Choose today or a later date.' : '',
  );
  protected readonly endError = computed(() =>
    this.hasEnd() && this.endsOn() && this.endsOn() < this.startsOn()
      ? 'The end date must be on or after the start date.'
      : '',
  );
  protected readonly tooMany = computed(() => this.selected().size > MAX_PEOPLE);

  /** What would be assigned, or null while something is still missing. Compared by value: it triggers the review. */
  private readonly target = computed<ShiftAssignmentTarget | null>(
    () => {
      const temporary = this.hasEnd() && !this.isCompanyHours();
      if (!this.shiftChoice() || !this.startsOn() || !this.today() || this.startError())
        return null;
      if (!this.isCompanyHours() && this.workingDays().length === 0) return null;
      if (temporary && (!this.endsOn() || this.endError())) return null;
      return {
        shiftId: this.shift()?.id ?? null,
        workingDays: this.isCompanyHours() ? [] : this.workingDays(),
        startsOn: this.startsOn(),
        endsOn: temporary ? this.endsOn() : null,
      };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  protected readonly rows = signal<readonly ShiftPreviewRow[]>([]);
  protected readonly previewing = signal(false);
  protected readonly previewError = signal('');
  /** The target the rows on screen were made for; saving waits until it is the current one. */
  private readonly reviewed = signal<ShiftAssignmentTarget | null>(null);
  private readonly actions = signal<Readonly<Record<string, RowAction | undefined>>>({});
  private readonly edits = signal<Readonly<Record<string, readonly ShiftDayEdit[] | undefined>>>(
    {},
  );
  /** People whose schedule someone else changed while this panel was open. */
  protected readonly stale = signal<ReadonlySet<string>>(new Set());
  protected readonly conflict = signal(false);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly openDay = signal<OpenDay | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  private previewSeq = 0;

  protected readonly counts = computed(() => {
    const counts = { change: 0, already: 0, keep: 0, choose: 0 };
    for (const row of this.rows()) {
      const action = this.actionOf(row);
      counts[this.isAlready(row) ? 'already' : action === '' ? 'choose' : action]++;
    }
    return counts;
  });
  protected readonly canSave = computed(
    () =>
      this.counts().change > 0 &&
      this.counts().choose === 0 &&
      this.reviewed() === this.target() &&
      this.rows().length === this.selected().size &&
      !this.previewing() &&
      !this.saving(),
  );
  protected readonly footer = computed(() => {
    const { change, already, keep, choose } = this.counts();
    const stays = `${already} ${already === 1 ? 'stays' : 'stay'} the same`;
    return choose
      ? [
          `${change} will change`,
          ...(already ? [stays] : []),
          countText(choose, 'choice') + ' needed',
        ].join(' · ')
      : `${change} will change · ${stays} · ${keep} skipped`;
  });
  /** "2 people will work Evening, Mon–Fri, from 4 Jan 2027 until you change it." */
  protected readonly banner = computed(() => {
    const target = this.reviewed();
    if (!target || this.rows().length === 0) return null;
    const { change, already, choose } = this.counts();
    const who = change === 1 ? '1 person' : `${change} people`;
    const name = this.shifts().find((shift) => shift.id === target.shiftId)?.name;
    const what = name ? `work ${name}, ${daysText(target.workingDays)},` : 'follow company hours';
    const when = target.endsOn
      ? `from ${dateRangeWithYear(target.startsOn, target.endsOn)}.`
      : `from ${longDate(target.startsOn)} until you change it.`;
    const details = [
      ...(choose ? [`${countText(choose, 'choice')} still required.`] : []),
      ...(target.endsOn
        ? [
            `From ${shortDate(addDays(target.endsOn, 1))}, each person returns to their regular schedule or company hours.`,
          ]
        : []),
      ...(already
        ? [
            `${countText(already, 'employee')} already on ${target.shiftId ? 'this shift' : 'company hours'}.`,
          ]
        : []),
    ];
    return { text: `${who} will ${what} ${when}`, details: details.join(' ') };
  });

  protected readonly weekdays = WEEKDAY_OPTIONS;
  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'employee', label: 'Employee', width: '23%', interactive: true },
    { key: 'now', label: 'Has now', width: '28%', wrap: true },
    { key: 'will', label: 'Will have', width: '27%', wrap: true },
    { key: 'action', label: 'Action', width: '22%', interactive: true },
  ];
  protected readonly actionOptions: readonly SelectOption[] = [
    { value: 'change', label: 'Change' },
    { value: 'keep', label: 'Keep current' },
  ];
  protected readonly allActions: MenuItem[] = [
    { id: 'change', label: 'Change' },
    { id: 'keep', label: 'Keep current' },
    { id: 'note', label: 'No-change rows stay unchanged.', disabled: true, dividerBefore: true },
  ];
  protected readonly trackRow = (row: ShiftPreviewRow): string => row.employeeId;
  protected readonly maxPeople = MAX_PEOPLE;
  protected readonly tones = SHIFT_TONE_STYLES;
  protected readonly cellTitle = cellTitle;
  protected readonly cellTone = cellTone;
  protected readonly days = daysText;
  protected readonly range = dateRange;
  protected readonly shortDay = shortDate;
  protected readonly weekday = weekdayShort;

  constructor() {
    effect(() => {
      this.companyId();
      untracked(() => void this.loadPeople());
    });
    // One review per pause in clicking, for the newest people and target only.
    effect((onCleanup) => {
      const target = this.target();
      const ids = [...this.selected()];
      untracked(() => {
        this.previewSeq++;
        this.previewError.set('');
        if (!target || ids.length === 0 || ids.length > MAX_PEOPLE) {
          this.previewing.set(false);
          this.rows.set([]);
          return;
        }
        this.previewing.set(true);
        const timer = setTimeout(() => void this.preview(target, ids), PREVIEW_DELAY_MS);
        onCleanup(() => clearTimeout(timer));
      });
    });
    inject(DestroyRef).onDestroy(() => this.previewSeq++);
  }

  protected async loadPeople(): Promise<void> {
    this.loadError.set('');
    try {
      const people = await firstValueFrom(this.api.people(this.companyId()));
      this.people.set(people);
      if (!this.startsOn())
        this.startsOn.set(this.weekStart() > people.today ? this.weekStart() : people.today);
    } catch (error) {
      this.loadError.set(toSafeErrorMessage(error, 'Could not load the people.'));
    }
  }

  protected toggleDay(day: number): void {
    const days = this.workingDays();
    this.workingDays.set(
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b),
    );
  }

  protected chooseShift(value: string): void {
    this.shiftChoice.set(value);
    if (value === COMPANY_HOURS) this.hasEnd.set(false);
  }

  protected removePerson(id: string): void {
    this.selected.set(new Set([...this.selected()].filter((other) => other !== id)));
  }

  protected avatar(row: ShiftPreviewRow): string | null {
    return row.avatarFileId ? buildFileUrl(row.avatarFileId) : null;
  }

  protected isAlready(row: ShiftPreviewRow): boolean {
    return row.suggestedAction === 'already';
  }

  protected actionOf(row: ShiftPreviewRow): RowAction {
    return this.actions()[row.employeeId] ?? (row.suggestedAction === 'change' ? 'change' : '');
  }

  protected setAction(row: ShiftPreviewRow, action: string): void {
    this.actions.update((all) => ({ ...all, [row.employeeId]: action as RowAction }));
  }

  protected setAllActions(action: string): void {
    this.actions.update((all) => ({
      ...all,
      ...Object.fromEntries(
        this.rows()
          .filter((row) => !this.isAlready(row))
          .map((row) => [row.employeeId, action as RowAction]),
      ),
    }));
  }

  /** "1 day change · planned shift · leave 12 Jan" */
  protected nowNotes(row: ShiftPreviewRow): string {
    return [
      ...(row.oneDayChanges ? [countText(row.oneDayChanges, 'day change')] : []),
      ...(row.hasPlannedShift ? ['planned shift'] : []),
    ].join(' · ');
  }

  protected leaveNote(row: ShiftPreviewRow): string {
    return row.leave.map((leave) => dateRange(leave.from, leave.to)).join(', ');
  }

  protected readonly nowLine = summaryLine;

  /** "Mon–Fri · from 4 Jan · ongoing" or "Mon–Fri · 4–15 Jan" */
  protected readonly willLine = computed(() => {
    const target = this.reviewed();
    if (!target) return '';
    const from = `from ${shortDate(target.startsOn)} · ongoing`;
    if (!target.shiftId) return from;
    return `${daysText(target.workingDays)} · ${target.endsOn ? dateRange(target.startsOn, target.endsOn) : from}`;
  });

  protected toggleExpanded(row: ShiftPreviewRow): void {
    const next = new Set(this.expanded());
    if (!next.delete(row.employeeId)) next.add(row.employeeId);
    this.expanded.set(next);
  }

  /** The two preview weeks: what the person has and, unless they are kept, what they will have. */
  protected weeksOf(
    row: ShiftPreviewRow,
  ): readonly { label: string; now: readonly ShiftCell[]; will: readonly ShiftCell[] }[] {
    const changes = this.actionOf(row) !== 'keep' && !this.isAlready(row);
    const will = changes ? row.willDays.map((cell) => this.edited(row, cell)) : row.nowDays;
    return [0, 7].map((from) => ({
      label: dateRange(row.nowDays[from].date, row.nowDays[from + 6].date),
      now: row.nowDays.slice(from, from + 7),
      will: will.slice(from, from + 7),
    }));
  }

  /** "6 Jan · Evening one-day change" and "Removed" */
  protected replacedParts(line: string): readonly [string, string] {
    const [what, outcome = ''] = line.split(' — ');
    return [what, outcome];
  }

  /** "From 16 Jan · returns to Morning; 18–22 Jan planned temporary shift remains" */
  protected afterwards(row: ShiftPreviewRow): string {
    const end = this.reviewed()?.endsOn;
    const returns =
      end && row.returnsTo
        ? [`From ${shortDate(addDays(end, 1))} · returns to ${row.returnsTo}`]
        : [];
    return [...returns, ...row.kept].join('; ');
  }

  protected canEditDay(row: ShiftPreviewRow, cell: ShiftCell): boolean {
    const target = this.reviewed();
    return (
      !!target &&
      this.actionOf(row) === 'change' &&
      !this.isAlready(row) &&
      cell.date >= target.startsOn &&
      (!target.endsOn || cell.date <= target.endsOn) &&
      cell.state !== 'leave' &&
      cell.state !== 'none'
    );
  }

  protected openDayOptions(row: ShiftPreviewRow, cell: ShiftCell, event: Event): void {
    this.openDay.set({ row, cell, origin: event.currentTarget as HTMLElement });
  }

  protected closeDay(): void {
    this.openDay.set(null);
  }

  protected currentShift(cell: ShiftCell): string | null | undefined {
    if (cell.state === 'shift') return cell.shiftId;
    return cell.state === 'off' ? null : undefined;
  }

  protected isEdited(row: ShiftPreviewRow, date: string): boolean {
    return (this.edits()[row.employeeId] ?? []).some((edit) => edit.date === date);
  }

  /** Changes one proposed day; undefined, or picking what the assignment gives anyway, undoes the change. */
  protected editDay(shiftId: string | null | undefined): void {
    const day = this.openDay();
    if (!day) return;
    const { row, cell } = day;
    const proposed = row.willDays.find((d) => d.date === cell.date);
    const others = (this.edits()[row.employeeId] ?? []).filter((edit) => edit.date !== cell.date);
    const same = proposed && this.currentShift(proposed) === shiftId;
    this.edits.update((all) => ({
      ...all,
      [row.employeeId]:
        shiftId === undefined || same ? others : [...others, { date: cell.date, shiftId }],
    }));
    this.closeDay();
  }

  protected async save(): Promise<void> {
    const target = this.reviewed();
    if (!this.canSave() || !target) return;
    this.saving.set(true);
    this.saveError.set('');
    this.conflict.set(false);
    try {
      const result = await firstValueFrom(
        this.api.assign(this.companyId(), {
          ...target,
          employees: this.rows().map((row) => {
            const change = !this.isAlready(row) && this.actionOf(row) === 'change';
            return {
              employeeId: row.employeeId,
              version: row.version,
              change,
              days: change ? (this.edits()[row.employeeId] ?? []) : [],
            };
          }),
        }),
      );
      this.notifications.success(
        `Shifts assigned — ${result.changed} changed · ${result.unchanged} unchanged · ${result.skipped} skipped`,
      );
      this.assigned.emit();
    } catch (error) {
      const staleIds = this.staleIds(error);
      if (staleIds) await this.reviewAgain(target, staleIds);
      else this.saveError.set(toSafeErrorMessage(error, 'Could not assign the shift.'));
    } finally {
      this.saving.set(false);
    }
  }

  private hoursOf(shift: Shift): string {
    const hours = shiftHoursOn(shift, this.startsOn() || this.today());
    return hoursText(hours.start, hours.end).replace('–', ' – ');
  }

  private edited(row: ShiftPreviewRow, cell: ShiftCell): ShiftCell {
    const edit = (this.edits()[row.employeeId] ?? []).find((e) => e.date === cell.date);
    if (!edit) return cell;
    const shift = this.shifts().find((s) => s.id === edit.shiftId);
    const hours = shift ? shiftHoursOn(shift, cell.date) : null;
    return {
      ...cell,
      state: shift ? 'shift' : 'off',
      name: shift?.name ?? null,
      colour: shift?.colour ?? null,
      start: hours?.start ?? null,
      end: hours?.end ?? null,
      shiftId: shift?.id ?? null,
      isOneDayChange: true,
    };
  }

  /** The people to look at again when the server refused a save because schedules had changed. */
  private staleIds(error: unknown): readonly string[] | null {
    if (!(error instanceof HttpErrorResponse) || error.status !== 409) return null;
    const body = error.error as Partial<ShiftAssignmentResult> | null;
    return Array.isArray(body?.staleEmployeeIds) ? body.staleEmployeeIds : null;
  }

  private async reviewAgain(
    target: ShiftAssignmentTarget,
    staleIds: readonly string[],
  ): Promise<void> {
    this.conflict.set(true);
    this.forget(staleIds);
    this.previewing.set(true);
    this.previewSeq++;
    await this.preview(target, [...this.selected()]);
    this.stale.set(new Set(staleIds));
  }

  private forget(ids: readonly string[]): void {
    const without = <T>(all: Readonly<Record<string, T | undefined>>) =>
      Object.fromEntries(Object.entries(all).filter(([id]) => !ids.includes(id)));
    this.actions.update(without);
    this.edits.update(without);
  }

  private async preview(target: ShiftAssignmentTarget, ids: readonly string[]): Promise<void> {
    const seq = this.previewSeq;
    try {
      const { rows } = await firstValueFrom(this.api.preview(this.companyId(), target, ids));
      if (seq !== this.previewSeq) return;
      if (this.reviewed() !== target) {
        // Choices were made for another shift, days or dates: they must be made again.
        this.actions.set({});
        this.edits.set({});
        this.stale.set(new Set());
        this.conflict.set(false);
      }
      // A schedule that changed in the meantime needs a new decision as well.
      const versions = new Map(this.rows().map((row) => [row.employeeId, row.version]));
      this.forget(
        rows
          .filter((row) => (versions.get(row.employeeId) ?? row.version) !== row.version)
          .map((row) => row.employeeId),
      );
      this.reviewed.set(target);
      this.rows.set(rows);
    } catch (error) {
      if (seq !== this.previewSeq) return;
      this.rows.set([]);
      this.previewError.set(toSafeErrorMessage(error, 'Could not load the current schedules.'));
    } finally {
      if (seq === this.previewSeq) this.previewing.set(false);
    }
  }
}
