import { OverlayModule } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../../core/services/error-handler.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { buildFileUrl } from '../../../../../shared/data-access/file-api.service';
import { AvatarComponent } from '../../../../../shared/ui/avatar/avatar.component';
import { BreadcrumbHeaderComponent } from '../../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableHeaderDirective,
} from '../../../../../shared/ui/data-table/data-table.component';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { DateRangePickerComponent } from '../../../../../shared/ui/date-range-picker/date-range-picker.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterFieldConfig,
} from '../../../../../shared/ui/filter-bar/filter-bar.component';
import { LegalEntityStore } from '../../../../organization/state/legal-entity.store';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import {
  Shift,
  ShiftCell,
  ShiftColour,
  ShiftScheduleSummary,
  ShiftWeek,
  ShiftWeekFilter,
  ShiftWeekRow,
} from '../../../models/shift.model';
import { AttendanceListPagerComponent } from '../../../ui/attendance-list-pager/attendance-list-pager.component';
import { ShiftDayOptionsComponent } from '../../../ui/shift-day-options/shift-day-options.component';
import {
  SHIFT_TONE_STYLES,
  addDays,
  cellDetail,
  cellTitle,
  cellTone,
  countText,
  dateRange,
  daysText,
  longDayDate,
  shortDate,
  weekdayShort,
} from '../../../utils/shift.util';
import { AssignShiftDrawerComponent } from '../assign-shift-drawer/assign-shift-drawer.component';
import { ShiftHistoryDrawerComponent } from '../shift-history-drawer/shift-history-drawer.component';
import { openFromLink } from '../../../../../shared/utils/open-from-link';

const PAGE_SIZE = 25;
const SEARCH_DELAY_MS = 300;
const MAX_DAYS = 31;
const COMPANY_HOURS = 'company';
const DAY_WIDTH = 109;
const OTHER_COLUMNS_WIDTH = 390;

interface OpenDay {
  readonly row: ShiftWeekRow;
  readonly cell: ShiftCell;
  readonly origin: HTMLElement;
}

/** Who works which shift, day by day: this week, or the dates picked with the table's ⊕. HR changes shifts here; managers see their own people, read-only. */
@Component({
  selector: 'app-shifts-page',
  standalone: true,
  imports: [
    AssignShiftDrawerComponent,
    AttendanceListPagerComponent,
    AvatarComponent,
    BreadcrumbHeaderComponent,
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DataTableHeaderDirective,
    DateRangePickerComponent,
    DropdownMenuComponent,
    ErrorStateComponent,
    FilterBarComponent,
    NgTemplateOutlet,
    OverlayModule,
    RouterLink,
    ShiftDayOptionsComponent,
    ShiftHistoryDrawerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shifts-page.component.html',
  styleUrls: ['../shifts-layout.css', './shifts-page.component.css'],
})
export class ShiftsPageComponent {
  private readonly api = inject(ShiftsApiService);
  private readonly companies = inject(LegalEntityStore);
  private readonly notifications = inject(NotificationService);

  protected readonly companyId = computed(() => this.companies.selectedLegalEntity()?.id ?? null);

  /** The dates picked; null is this week. */
  protected readonly range = signal<{ readonly from: string; readonly to: string } | null>(null);
  protected readonly searchOpen = signal(false);
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  protected readonly searchText = signal('');
  private readonly search = signal('');
  protected readonly departmentId = linkedSignal({
    source: this.companyId,
    computation: () => '',
  });
  /** A shift id, COMPANY_HOURS, or '' for everyone. */
  protected readonly shiftFilter = linkedSignal({
    source: this.companyId,
    computation: () => '',
  });
  protected readonly page = linkedSignal({
    source: () =>
      `${this.companyId()}|${this.search()}|${this.departmentId()}|${this.shiftFilter()}`,
    computation: () => 1,
  });
  private readonly filter = computed<ShiftWeekFilter>(() => ({
    from: this.range()?.from ?? null,
    to: this.range()?.to ?? null,
    search: this.search(),
    departmentId: this.departmentId(),
    ...(this.shiftFilter() === COMPANY_HOURS
      ? { companyHours: true as const }
      : { shiftId: this.shiftFilter() }),
    page: this.page(),
    pageSize: PAGE_SIZE,
  }));

  protected readonly week = signal<ShiftWeek | null>(null);
  protected readonly shifts = signal<readonly Shift[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  private loadSeq = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly openDay = signal<OpenDay | null>(null);
  protected readonly savingDay = signal(false);
  /** The people the Assign panel starts with; null while it is closed. */
  protected readonly assigning = signal<readonly string[] | null>(null);
  protected readonly historyOf = signal<string | null>(null);

  protected readonly canManage = computed(() => this.week()?.canManage ?? false);
  protected readonly hasNoShifts = computed(() => this.canManage() && this.shifts()?.length === 0);
  protected readonly shown = computed(() => this.range() ?? this.week());
  protected readonly isPast = computed(() => {
    const week = this.week();
    return !!week && week.to < week.today;
  });
  protected readonly dates = computed(() => {
    const week = this.week();
    const dates: string[] = [];
    for (let day = week?.from; week && day && day <= week.to; day = addDays(day, 1))
      dates.push(day);
    return dates;
  });

  protected readonly columns = computed<readonly DataTableColumn[]>(() => [
    { key: 'employee', label: 'Employee', width: '200px' },
    { key: 'regular', label: 'Regular shift', width: '132px', wrap: true },
    ...this.dates().map((date) => ({
      key: date,
      label: `${weekdayShort(date)} ${shortDate(date)}`,
      interactive: true,
    })),
    { key: 'menu', label: 'Actions', width: '58px', interactive: true, align: 'end' as const },
  ]);
  protected readonly tableWidth = computed(
    () => `${OTHER_COLUMNS_WIDTH + this.dates().length * DAY_WIDTH - 13}px`,
  );
  protected readonly trackRow = (row: ShiftWeekRow): string => row.employeeId;

  protected readonly filterFields = computed<readonly FilterFieldConfig[]>(() => [
    {
      key: 'department',
      label: 'Department',
      icon: 'department',
      kind: 'single',
      options: (this.week()?.departments ?? []).map((d) => ({ value: d.id, label: d.name })),
    },
    {
      key: 'shift',
      label: 'Shift',
      icon: 'calendar',
      kind: 'single',
      options: [
        ...(this.shifts() ?? []).map((shift) => ({
          value: shift.id,
          label: shift.isActive ? shift.name : `${shift.name} (inactive)`,
        })),
        { value: COMPANY_HOURS, label: 'Company hours' },
      ],
    },
  ]);
  protected readonly filterValues = computed<Record<string, readonly string[]>>(() => ({
    department: this.departmentId() ? [this.departmentId()] : [],
    shift: this.shiftFilter() ? [this.shiftFilter()] : [],
  }));
  protected readonly rowMenu = computed<MenuItem[]>(() => [
    ...(this.canManage() ? [{ id: 'assign', label: 'Assign shift' }] : []),
    { id: 'history', label: 'Shift history' },
  ]);
  protected readonly tones = SHIFT_TONE_STYLES;
  protected readonly cellTone = cellTone;
  protected readonly cellTitle = cellTitle;
  protected readonly cellDetail = cellDetail;
  protected readonly count = countText;
  protected readonly days = daysText;
  protected readonly longDay = longDayDate;
  protected readonly shortDay = shortDate;
  protected readonly weekday = weekdayShort;

  constructor() {
    openFromLink({
      param: 'create',
      ready: computed(() => this.week() !== null && this.shifts() !== null),
      open: () => {
        // Without a shift the page itself says to create one first.
        if (!this.canManage())
          this.notifications.info(
            'Only HR admins who cover everyone in the company can manage shifts.',
          );
        else if (this.shifts()?.length) this.assigning.set([]);
      },
    });
    effect(() => this.searchBox()?.nativeElement.focus());
    effect(() => {
      const companyId = this.companyId();
      const filter = this.filter();
      if (companyId) untracked(() => void this.load(companyId, filter));
    });
    effect(() => {
      const companyId = this.companyId();
      untracked(() => {
        this.week.set(null);
        this.shifts.set(null);
        this.assigning.set(null);
        this.historyOf.set(null);
        this.openDay.set(null);
        if (companyId) void this.loadShifts(companyId);
      });
    });
  }

  protected tone(colour: ShiftColour | null): Readonly<Record<string, string>> {
    return SHIFT_TONE_STYLES[colour ?? 'slate'];
  }

  protected avatar(row: ShiftWeekRow): string | null {
    return row.avatarFileId ? buildFileUrl(row.avatarFileId) : null;
  }

  protected regularLine(regular: ShiftScheduleSummary): string {
    const days = daysText(regular.workingDays);
    if (regular.kind === 'company') return days;
    return `${regular.endsOn ? `Until ${shortDate(regular.endsOn)}` : 'Ongoing'} · ${days}`;
  }

  /** "Temp: Evening until 30 Jan", or "Planned: Evening 4–30 Jan" when it starts after the dates shown. */
  protected temporaryLine(temporary: ShiftScheduleSummary): string {
    const { startsOn, endsOn, name } = temporary;
    const week = this.week();
    if (!startsOn || !endsOn || !week) return `Temp: ${name}`;
    return startsOn > week.to
      ? `Planned: ${name} ${dateRange(startsOn, endsOn)}`
      : `Temp: ${name} until ${shortDate(endsOn)}`;
  }

  protected canEdit(cell: ShiftCell): boolean {
    const week = this.week();
    return (
      !!week?.canManage &&
      cell.date >= week.today &&
      cell.state !== 'leave' &&
      cell.state !== 'none'
    );
  }

  protected cellLabel(row: ShiftWeekRow, cell: ShiftCell): string {
    const change = cell.isOneDayChange ? ', changed for this day only' : '';
    const detail = cellDetail(cell);
    return `${row.name}, ${longDayDate(cell.date)}: ${cellTitle(cell)}${detail ? ` ${detail}` : ''}${change}. Change this day`;
  }

  /** What the day popover ticks: the shift, null for a day off, undefined for company hours or a holiday. */
  protected currentShift(cell: ShiftCell): string | null | undefined {
    if (cell.state === 'shift') return cell.shiftId;
    return cell.state === 'off' ? null : undefined;
  }

  protected onRange(range: { from: string; to: string }): void {
    if (range.to > addDays(range.from, MAX_DAYS - 1)) {
      this.notifications.error(`Choose up to ${MAX_DAYS} days.`);
      return;
    }
    this.range.set(range);
  }

  protected onFilter(change: { key: string; values: string[] }): void {
    const filter = change.key === 'shift' ? this.shiftFilter : this.departmentId;
    filter.set(change.values[0] ?? '');
  }

  protected toggleSearch(): void {
    this.searchOpen.update((open) => !open);
    if (!this.searchOpen()) this.onSearch('');
  }

  protected onSearch(text: string): void {
    this.searchText.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search.set(text.trim()), SEARCH_DELAY_MS);
  }

  protected onRowAction(action: string, row: ShiftWeekRow): void {
    if (action === 'assign') this.assigning.set([row.employeeId]);
    else this.historyOf.set(row.employeeId);
  }

  protected openDayOptions(row: ShiftWeekRow, cell: ShiftCell, event: Event): void {
    this.openDay.set({ row, cell, origin: event.currentTarget as HTMLElement });
  }

  protected closeDay(): void {
    const origin = this.openDay()?.origin;
    this.openDay.set(null);
    origin?.focus();
  }

  protected setDay(shiftId: string | null): Promise<void> {
    const day = this.openDay();
    // Picking what the day already has changes nothing.
    if (day && this.currentShift(day.cell) === shiftId) {
      this.closeDay();
      return Promise.resolve();
    }
    return this.saveDay('Day changed', (companyId, employeeId, date) =>
      this.api.setDay(companyId, employeeId, date, shiftId),
    );
  }

  protected clearDay(): Promise<void> {
    return this.saveDay('Day change removed', (companyId, employeeId, date) =>
      this.api.clearDay(companyId, employeeId, date),
    );
  }

  private async saveDay(
    done: string,
    save: (companyId: string, employeeId: string, date: string) => Observable<void>,
  ): Promise<void> {
    const day = this.openDay();
    const companyId = this.companyId();
    if (!day || !companyId || this.savingDay()) return;
    this.savingDay.set(true);
    try {
      await firstValueFrom(save(companyId, day.row.employeeId, day.cell.date), {
        defaultValue: undefined,
      });
      this.notifications.success(`${done} — ${day.row.name}, ${longDayDate(day.cell.date)}`);
      this.closeDay();
      await this.reload();
    } catch (error) {
      this.notifications.error(toSafeErrorMessage(error, 'Could not change this day.'));
    } finally {
      this.savingDay.set(false);
    }
  }

  protected onAssigned(): void {
    this.assigning.set(null);
    void this.reload();
  }

  protected async reload(): Promise<void> {
    const companyId = this.companyId();
    if (!companyId) return;
    await Promise.all([
      this.load(companyId, this.filter()),
      this.shifts() === null ? this.loadShifts(companyId) : undefined,
    ]);
  }

  /** Only the newest answer counts, so fast changing of dates never shows an older one. */
  private async load(companyId: string, filter: ShiftWeekFilter): Promise<void> {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const week = await firstValueFrom(this.api.week(companyId, filter));
      if (seq === this.loadSeq) this.week.set(week);
    } catch (error) {
      if (seq === this.loadSeq)
        this.loadError.set(toSafeErrorMessage(error, 'Could not load the shifts.'));
    } finally {
      if (seq === this.loadSeq) this.loading.set(false);
    }
  }

  private async loadShifts(companyId: string): Promise<void> {
    try {
      const shifts = await firstValueFrom(this.api.list(companyId));
      if (companyId === this.companyId()) this.shifts.set(shifts);
    } catch (error) {
      if (companyId === this.companyId())
        this.loadError.set(toSafeErrorMessage(error, 'Could not load the shifts.'));
    }
  }
}
