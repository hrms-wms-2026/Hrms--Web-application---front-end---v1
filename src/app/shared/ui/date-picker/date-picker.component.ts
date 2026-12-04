import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { ConnectionPositionPair, OverlayModule } from '@angular/cdk/overlay';
import { nextUniqueId } from '../../utils/unique-id';
import { getTaskDueDateInfo } from '../../utils/date-format.util';
import { StopClickPropagationDirective } from '../../directives/stop-click-propagation.directive';

export interface CalendarDay {
  year: number;
  month: number;
  date: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  isDisabled: boolean;
  formattedDate: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const POSITIONS_DOWN: ConnectionPositionPair[] = [
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 }
];

const POSITIONS_UP: ConnectionPositionPair[] = [
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 }
];

function formatYYYYMMDD(year: number, monthZeroBased: number, date: number): string {
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(date).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Earliest year the birthdate picker offers. */
const BIRTHDATE_MIN = '1900-01-01';

export type DatePickerStep = 'year' | 'month' | 'day';

export interface CalendarYear {
  year: number;
  isSelected: boolean;
  isCurrent: boolean;
}

export interface CalendarMonth {
  month: number;
  label: string;
  isSelected: boolean;
  isDisabled: boolean;
}

/**
 * Typed text as `yyyy-MM-dd`: keeps the digits that can still make a real date and puts the dashes in.
 * A digit that cannot fit is dropped: the year must fall within `minYear`..`maxYear`, the month within 01-12 and the
 * day within that month's length (leap years included). A month digit above 1 (or day digit above what the month
 * allows as a tens digit) is taken as a single digit and padded, so typing 5 gives 05.
 */
export function formatTypedDate(text: string, minYear = 1000, maxYear = 9999): string {
  let year = '';
  let month = '';
  let day = '';
  for (const ch of text.replace(/\D/g, '')) {
    const digit = Number(ch);
    if (year.length < 4) {
      if (yearPrefixFits(year + ch, minYear, maxYear)) year += ch;
    } else if (month.length < 2) {
      if (month === '') {
        month = digit > 1 ? `0${ch}` : ch;
      } else {
        const m = Number(month + ch);
        if (m >= 1 && m <= 12) month += ch;
      }
    } else if (day.length < 2) {
      const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
      if (day === '') {
        day = digit > Math.floor(daysInMonth / 10) ? `0${ch}` : ch;
      } else {
        const d = Number(day + ch);
        if (d >= 1 && d <= daysInMonth) day += ch;
      }
    }
  }
  if (month === '') return year;
  if (day === '') return `${year}-${month}`;
  return `${year}-${month}-${day}`;
}

/** Some year in `min`..`max` starts with these digits. */
function yearPrefixFits(prefix: string, min: number, max: number): boolean {
  const scale = 10 ** (4 - prefix.length);
  const lo = Number(prefix) * scale;
  const hi = lo + scale - 1;
  return hi >= min && lo <= max;
}

function parseYYYYMMDD(str: string): { year: number; month: number; date: number } | null {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str.trim())) return null;
  const [y, m, d] = str.trim().split('-').map(Number);
  if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m - 1, date: d };
}

@Component({
  selector: 'app-date-picker',
  standalone: true,
  imports: [StopClickPropagationDirective, OverlayModule],
  templateUrl: './date-picker.component.html',
  styleUrl: './date-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DatePickerComponent {
  label = input<string>('');
  /** Shows a red asterisk after the label. */
  required = input(false);
  /** 'sm' is the compact field for dense panels and toolbars. */
  size = input<'md' | 'sm'>('md');
  placeholder = input<string>('YYYY-MM-DD');
  disabled = input(false);
  value = input<string>('');
  readonlyInput = input(true);
  error = input<string>('');
  hint = input<string>('');
  /** 'custom': the host projects its own trigger (any button) and the calendar opens from it, with no input box. */
  variant = input<'input' | 'chip' | 'custom'>('input');
  isCompleted = input(false);
  chipClass = input<string>('');
  btnTestId = input<string>('task-card-due-date-btn');
  inputTestId = input<string>('');
  ariaLabel = input<string>('');
  name = input<string>('');
  minDate = input<string>('');
  /** Latest day that can be picked (YYYY-MM-DD). In 'birthdate' mode it defaults to today. */
  maxDate = input<string>('');
  /**
   * 'birthdate': for a date far in the past. The calendar steps year -> month -> day, the text box takes a typed
   * date (YYYY-MM-DD, dashes added while typing), days after today cannot be picked and the Today/Tomorrow presets
   * are hidden. The host validates what is typed (AppValidators.pastDate) and passes the message to [error].
   */
  mode = input<'standard' | 'birthdate'>('standard');
  emptyLabel = input<string>('');
  showQuickPresets = input(true);
  showClear = input(true);
  /** The open calendar's accessible name. */
  panelLabel = input('Change due date');
  /** Days to highlight in the calendar (YYYY-MM-DD -> why, shown as the day's tooltip), e.g. company blackout days.
   *  Marking never disables a day. */
  markedDates = input<Readonly<Record<string, string | undefined>>>({});

  valueChange = output<string>();
  blurred = output<void>();
  /** Fires when the calendar opens or closes, so a custom trigger can reflect it (aria-expanded). */
  openChange = output<boolean>();

  readonly openUpward = signal(false);
  readonly popoverPositions = computed(() => (this.openUpward() ? POSITIONS_UP : POSITIONS_DOWN));
  readonly dueDateInfo = computed(() => getTaskDueDateInfo(this.value(), this.isCompleted()));

  readonly inputId = nextUniqueId('app-date-picker');
  readonly errorId = computed(() => `${this.inputId}-error`);
  readonly hintId = computed(() => `${this.inputId}-hint`);

  readonly isOpen = signal(false);

  readonly isBirthdate = computed(() => this.mode() === 'birthdate');
  /** The text box takes typing (birthdate mode, or readonlyInput=false); the calendar icon then opens the calendar. */
  readonly typeable = computed(() => this.isBirthdate() || !this.readonlyInput());
  readonly showPresets = computed(() => this.showQuickPresets() && !this.isBirthdate());
  readonly effectiveMin = computed(() => this.minDate() || (this.isBirthdate() ? BIRTHDATE_MIN : ''));
  readonly effectiveMax = computed(() => this.maxDate() || (this.isBirthdate() ? this.todayFormatted : ''));

  /** Which grid the open calendar shows. Standard mode always stays on 'day'. */
  readonly step = signal<DatePickerStep>('day');
  private readonly yearList = viewChild<ElementRef<HTMLElement>>('yearList');

  private readonly today = new Date();
  readonly todayFormatted = formatYYYYMMDD(this.today.getFullYear(), this.today.getMonth(), this.today.getDate());

  readonly viewYear = signal<number>(this.today.getFullYear());
  readonly viewMonth = signal<number>(this.today.getMonth()); // 0-11

  readonly weekdayNames = WEEKDAY_NAMES;

  readonly currentMonthLabel = computed(() => {
    return `${MONTH_NAMES[this.viewMonth()]} ${this.viewYear()}`;
  });

  readonly parsedSelected = computed(() => parseYYYYMMDD(this.value()));

  /** Newest first, so recent years are at the top of the list. */
  readonly calendarYears = computed<CalendarYear[]>(() => {
    const min = Number((this.effectiveMin() || BIRTHDATE_MIN).slice(0, 4));
    const max = this.effectiveMax() ? Number(this.effectiveMax().slice(0, 4)) : this.today.getFullYear() + 50;
    const selectedYear = this.parsedSelected()?.year;
    const years: CalendarYear[] = [];
    for (let y = max; y >= min; y--) {
      years.push({ year: y, isSelected: y === selectedYear, isCurrent: y === this.viewYear() });
    }
    return years;
  });

  readonly calendarMonths = computed<CalendarMonth[]>(() => {
    const year = this.viewYear();
    const selected = this.parsedSelected();
    const min = this.effectiveMin();
    const max = this.effectiveMax();
    return MONTH_SHORT_NAMES.map((label, month) => {
      const first = formatYYYYMMDD(year, month, 1);
      const last = formatYYYYMMDD(year, month, new Date(year, month + 1, 0).getDate());
      return {
        month,
        label,
        isSelected: !!selected && selected.year === year && selected.month === month,
        isDisabled: (!!max && first > max) || (!!min && last < min)
      };
    });
  });

  readonly canGoPrev = computed(() => {
    // Standard pickers keep paging into past months even with a minDate (their days just show disabled).
    const min = this.isBirthdate() ? this.effectiveMin() : '';
    return !min || formatYYYYMMDD(this.viewYear(), this.viewMonth(), 1) > min;
  });

  readonly canGoNext = computed(() => {
    const max = this.effectiveMax();
    if (!max) return true;
    const y = this.viewYear();
    const m = this.viewMonth();
    const lastDay = new Date(y, m + 1, 0).getDate();
    return formatYYYYMMDD(y, m, lastDay) < max;
  });

  readonly stepTitle = computed(() => {
    switch (this.step()) {
      case 'year':
        return 'Select a year';
      case 'month':
        return 'Select a month';
      default:
        return 'Select a day';
    }
  });

  readonly calendarDays = computed<CalendarDay[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const min = this.effectiveMin();
    const max = this.effectiveMax();
    const selectedStr = this.parsedSelected()
      ? formatYYYYMMDD(this.parsedSelected()!.year, this.parsedSelected()!.month, this.parsedSelected()!.date)
      : '';

    const firstDate = new Date(year, month, 1);
    const startDayOfWeek = firstDate.getDay(); // 0 (Sun) - 6 (Sat)
    const daysInCurrentMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const days: CalendarDay[] = [];

    // Previous month trailing days
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const prevDate = daysInPrevMonth - i;
      const prevMonth = month === 0 ? 11 : month - 1;
      const prevYear = month === 0 ? year - 1 : year;
      const formatted = formatYYYYMMDD(prevYear, prevMonth, prevDate);
      days.push({
        year: prevYear,
        month: prevMonth,
        date: prevDate,
        isCurrentMonth: false,
        isToday: formatted === this.todayFormatted,
        isSelected: formatted === selectedStr,
        isDisabled: (!!min && formatted < min) || (!!max && formatted > max),
        formattedDate: formatted
      });
    }

    // Current month days
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      const formatted = formatYYYYMMDD(year, month, d);
      days.push({
        year,
        month,
        date: d,
        isCurrentMonth: true,
        isToday: formatted === this.todayFormatted,
        isSelected: formatted === selectedStr,
        isDisabled: (!!min && formatted < min) || (!!max && formatted > max),
        formattedDate: formatted
      });
    }

    // Next month leading days (to complete 42 cells - 6 rows)
    const remainingCells = 42 - days.length;
    for (let d = 1; d <= remainingCells; d++) {
      const nextMonth = month === 11 ? 0 : month + 1;
      const nextYear = month === 11 ? year + 1 : year;
      const formatted = formatYYYYMMDD(nextYear, nextMonth, d);
      days.push({
        year: nextYear,
        month: nextMonth,
        date: d,
        isCurrentMonth: false,
        isToday: formatted === this.todayFormatted,
        isSelected: formatted === selectedStr,
        isDisabled: (!!min && formatted < min) || (!!max && formatted > max),
        formattedDate: formatted
      });
    }

    return days;
  });

  private readonly elementRef = inject(ElementRef<HTMLElement>);

  constructor() {
    effect(() => {
      const parsed = this.parsedSelected();
      if (parsed) {
        untracked(() => {
          this.viewYear.set(parsed.year);
          this.viewMonth.set(parsed.month);
        });
      }
    });
  }

  private lastWheelTime = 0;
  private readonly WHEEL_THROTTLE_MS = 200;

  /** Keyboard way in to the calendar: Enter, Space or Down on the read-only input. */
  onInputKeydown(event: KeyboardEvent): void {
    if (this.isOpen()) return;
    if (this.typeable()) {
      // Typing stays in the box; Alt+Down (the usual combobox key) or Down opens the calendar.
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.togglePopover();
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.togglePopover();
    }
  }

  togglePopover(event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    if (this.disabled()) return;
    const nextState = !this.isOpen();
    if (nextState) {
      this.syncViewToSelectedOrToday();
      if (this.isBirthdate()) {
        this.setStep(this.parsedSelected() ? 'day' : 'year');
      } else {
        this.step.set('day');
      }

      // Check available space below vs above to decide whether to open upward
      if (typeof window !== 'undefined') {
        const rect = this.elementRef.nativeElement.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        // Calendar popover is ~340px tall. If space below is not enough and space above is greater, open upward!
        this.openUpward.set(spaceBelow < 350 && spaceAbove > spaceBelow);
      }
    }
    this.isOpen.set(nextState);
    this.openChange.emit(nextState);
    if (!nextState) {
      this.blurred.emit();
    }
  }



  onWheel(event: WheelEvent): void {
    // The year list scrolls natively; the wheel only flips months on the day grid.
    if (this.step() !== 'day') return;
    event.preventDefault();
    event.stopPropagation();

    const now = Date.now();
    if (now - this.lastWheelTime < this.WHEEL_THROTTLE_MS) {
      return;
    }

    if (Math.abs(event.deltaY) < 5) {
      return;
    }

    this.lastWheelTime = now;
    if (event.deltaY > 0) {
      this.nextMonth();
    } else if (event.deltaY < 0) {
      this.prevMonth();
    }
  }

  closePopover(): void {
    if (this.isOpen()) {
      this.isOpen.set(false);
      this.openChange.emit(false);
      this.blurred.emit();
    }
  }

  /** Birthdate mode: switch the open calendar between the year list, the month grid and the day grid. */
  setStep(step: DatePickerStep): void {
    this.step.set(step);
    if (step === 'year') {
      // After the list renders, bring the selected (or viewed) year into view instead of starting at the top.
      setTimeout(() => {
        const list = this.yearList()?.nativeElement;
        const target = list?.querySelector<HTMLElement>('.dp-year-btn--selected, .dp-year-btn--current');
        if (list && target) {
          list.scrollTop = target.offsetTop - list.clientHeight / 2 + target.offsetHeight / 2;
        }
      });
    }
  }

  selectYear(year: number): void {
    this.viewYear.set(year);
    this.setStep('month');
  }

  selectMonth(month: CalendarMonth): void {
    if (month.isDisabled) return;
    this.viewMonth.set(month.month);
    this.setStep('day');
  }

  prevYear(): void {
    this.viewYear.update((y) => y - 1);
  }

  nextYear(): void {
    this.viewYear.update((y) => y + 1);
  }

  readonly canGoPrevYear = computed(() => {
    const min = this.effectiveMin();
    return !min || this.viewYear() - 1 >= Number(min.slice(0, 4));
  });

  readonly canGoNextYear = computed(() => {
    const max = this.effectiveMax();
    return !max || this.viewYear() + 1 <= Number(max.slice(0, 4));
  });

  prevMonth(): void {
    if (!this.canGoPrev()) return;
    if (this.viewMonth() === 0) {
      this.viewMonth.set(11);
      this.viewYear.update((y) => y - 1);
    } else {
      this.viewMonth.update((m) => m - 1);
    }
  }

  nextMonth(): void {
    if (!this.canGoNext()) return;
    if (this.viewMonth() === 11) {
      this.viewMonth.set(0);
      this.viewYear.update((y) => y + 1);
    } else {
      this.viewMonth.update((m) => m + 1);
    }
  }

  setQuickDate(preset: 'today' | 'tomorrow' | 'nextWeek'): void {
    const d = new Date();
    if (preset === 'tomorrow') {
      d.setDate(d.getDate() + 1);
    } else if (preset === 'nextWeek') {
      d.setDate(d.getDate() + 7);
    }
    const val = formatYYYYMMDD(d.getFullYear(), d.getMonth(), d.getDate());
    this.valueChange.emit(val);
    this.closePopover();
  }

  goToToday(): void {
    this.setQuickDate('today');
  }

  clearDate(): void {
    this.valueChange.emit('');
    this.closePopover();
  }

  selectDay(day: CalendarDay): void {
    if (day.isDisabled) return;
    this.valueChange.emit(day.formattedDate);
    this.closePopover();
  }

  onInputText(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const minYear = this.effectiveMin() ? Number(this.effectiveMin().slice(0, 4)) : undefined;
    const maxYear = this.effectiveMax() ? Number(this.effectiveMax().slice(0, 4)) : undefined;
    const val = formatTypedDate(inputEl.value, minYear, maxYear);
    if (inputEl.value !== val) inputEl.value = val;
    // Every keystroke reaches the host so its validator can block saving half-typed text.
    this.valueChange.emit(val);
    const parsed = parseYYYYMMDD(val);
    if (parsed) {
      this.viewYear.set(parsed.year);
      this.viewMonth.set(parsed.month);
    }
  }

  /** Typed text was left: let the host mark the field touched so a bad date shows its message. */
  onInputBlur(): void {
    if (this.typeable() && !this.isOpen()) this.blurred.emit();
  }

  private syncViewToSelectedOrToday(): void {
    const parsed = this.parsedSelected();
    if (parsed) {
      this.viewYear.set(parsed.year);
      this.viewMonth.set(parsed.month);
    } else {
      this.viewYear.set(this.today.getFullYear());
      this.viewMonth.set(this.today.getMonth());
    }
  }
}
