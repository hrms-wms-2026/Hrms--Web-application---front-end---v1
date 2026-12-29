import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  FieldIcon,
  FieldIconComponent,
} from '../../../../shared/ui/field-icon/field-icon.component';
import { ReportDefinition, ReportId } from '../../models/report.model';

/** The area a report belongs to, in the order the picker lists them. */
const REPORT_GROUPS: readonly { label: string; ids: readonly ReportId[] }[] = [
  {
    label: 'Attendance',
    ids: [
      'attendance-summary',
      'daily-register',
      'overtime',
      'attendance-alerts',
      'attendance-corrections',
      'meeting-attendance',
    ],
  },
  { label: 'Time off', ids: ['leave-balance', 'leave-taken', 'leave-approvals'] },
  { label: 'People', ids: ['employee-directory', 'joiners-leavers', 'checklist-progress'] },
  {
    label: 'Work & time',
    ids: ['timesheet', 'productivity', 'task-delivery', 'project-hours', 'milestone-progress'],
  },
];

/** Icon per report; unlisted reports are about attendance days, so they get the calendar. */
const REPORT_ICONS: Partial<Record<ReportId, FieldIcon>> = {
  timesheet: 'clock',
  overtime: 'clock',
  productivity: 'layers',
  'leave-balance': 'tag',
  'leave-taken': 'tag',
  'leave-approvals': 'tag',
  'employee-directory': 'users',
  'joiners-leavers': 'users',
  'checklist-progress': 'status',
  'task-delivery': 'flag',
  'project-hours': 'folder',
  'milestone-progress': 'flag',
  'meeting-attendance': 'video',
  'attendance-alerts': 'filter',
};

export function reportIcon(id: ReportId): FieldIcon {
  return REPORT_ICONS[id] ?? 'calendar';
}

const PANEL_GAP = 8;
/** Space kept between the panel and the window's edges. */
const PANEL_MARGIN = 16;
const PANEL_MIN_HEIGHT = 220;

interface PickerGroup {
  label: string;
  reports: readonly ReportDefinition[];
}

/**
 * The Reports page title: the open report's name with a chevron. Clicking it opens a panel with a search box and
 * every report the user can open, grouped by area. While the panel is open the page behind it does not scroll.
 */
@Component({
  selector: 'app-report-picker',
  standalone: true,
  imports: [FieldIconComponent],
  templateUrl: './report-picker.component.html',
  styleUrl: './report-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportPickerComponent {
  readonly reports = input.required<readonly ReportDefinition[]>();
  readonly activeId = input.required<ReportId>();
  readonly selected = output<ReportId>();

  readonly open = signal(false);
  readonly query = signal('');

  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');

  /** Where the panel sits: fixed under the title, and only as tall as the window has room for, so the page's
   * rounded content card never cuts its bottom off. */
  readonly panelBox = signal<{ top: number; left: number; maxHeight: number } | null>(null);

  readonly active = computed(() => this.reports().find((r) => r.id === this.activeId()));

  readonly groups = computed<readonly PickerGroup[]>(() => {
    const q = this.query().trim().toLowerCase();
    const matches = (r: ReportDefinition): boolean =>
      !q || r.label.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
    const grouped = new Set<ReportId>(REPORT_GROUPS.flatMap((g) => g.ids));
    const groups: PickerGroup[] = REPORT_GROUPS.map((g) => ({
      label: g.label,
      reports: g.ids
        .map((id) => this.reports().find((r) => r.id === id))
        .filter((r): r is ReportDefinition => r !== undefined && matches(r)),
    }));
    // A report added later without a group still shows up.
    groups.push({
      label: 'Other',
      reports: this.reports().filter((r) => !grouped.has(r.id) && matches(r)),
    });
    return groups.filter((g) => g.reports.length > 0);
  });

  constructor() {
    effect(() => {
      if (this.open()) queueMicrotask(() => this.searchBox()?.nativeElement.focus());
    });
  }

  protected iconFor(id: ReportId): FieldIcon {
    return reportIcon(id);
  }

  toggle(): void {
    this.query.set('');
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.place();
    this.open.set(true);
  }

  @HostListener('window:resize')
  onResize(): void {
    if (this.open()) this.place();
  }

  private place(): void {
    const rect = this.trigger()?.nativeElement.getBoundingClientRect();
    if (!rect) return;
    const top = rect.bottom + PANEL_GAP;
    this.panelBox.set({
      top,
      left: Math.max(PANEL_MARGIN, rect.left - 6),
      maxHeight: Math.max(PANEL_MIN_HEIGHT, window.innerHeight - top - PANEL_MARGIN),
    });
  }

  close(): void {
    this.open.set(false);
  }

  choose(id: ReportId): void {
    this.open.set(false);
    if (id !== this.activeId()) this.selected.emit(id);
  }

  /** Enter in the search box opens the first match. */
  chooseFirst(): void {
    const first = this.groups()[0]?.reports[0];
    if (first) this.choose(first.id);
  }

  /** Inside the panel only the report list scrolls; the search row and the list's ends don't move the page. */
  protected onPanelWheel(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.rp-list')) event.preventDefault();
  }

  /** Wheel and touch over the page while the panel is open: the page stays put. */
  protected blockScroll(event: Event): void {
    event.preventDefault();
  }
}
