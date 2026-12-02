/** Settings → Time Off → Holidays: company holidays for a year. They do not count as leave. */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal/confirm-modal.component';
import { DataTableCellDirective, DataTableColumn, DataTableComponent } from '../../../../shared/ui/data-table/data-table.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { KpiTile, KpiTilesComponent } from '../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { NotificationService } from '../../../../core/services/notification.service';
import { LeaveHolidayResponse } from '../../models/leave-calendar.model';
import { LeaveCalendarStore } from '../../state/leave-calendar.store';
import { TimeOffSettingsTabsComponent } from '../../ui/time-off-settings-tabs/time-off-settings-tabs.component';
import { yearOptions } from '../../utils/leave-year-options';

type HolidayTiming = 'past' | 'today' | 'upcoming';

interface HolidayRow extends LeaveHolidayResponse {
  readonly days: number;
  readonly timing: HolidayTiming;
}

const DAY_MS = 86_400_000;

/** Holiday dates are calendar dates (yyyy-MM-dd); parse them as UTC so the weekday never shifts with the viewer's zone. */
function parseDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

@Component({
  selector: 'app-holidays-management',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent, ButtonComponent, ConfirmModalComponent, DataTableComponent, DataTableCellDirective, DatePickerComponent,
    EmptyStateComponent, ErrorStateComponent, InputComponent, KpiTilesComponent, ModalComponent, SelectComponent, TimeOffSettingsTabsComponent
  ],
  template: `
    <!-- Same sticky header bar and frameless table as People > Employees. -->
    <header class="hm-page-header">
      <div class="hm-header-row">
        <app-breadcrumb-header class="hm-header-breadcrumb" parentLabel="Settings" middleLabel="Time Off" currentLabel="Holidays" icon="settings" />
        <h1 class="to-sr-only">Holidays</h1>
        <div class="hm-controls">
          <app-select [options]="yearOptions" [value]="year()" (valueChange)="onYearChange($event)" />
          <app-button data-testid="open-add-holiday" (click)="openAdd()">+ Add holiday</app-button>
        </div>
      </div>
    </header>

    <section class="hm-section">
      <app-time-off-settings-tabs />

      @if (store.holidaysError() && !addOpen() && !removeTarget()) {
        <app-error-state [message]="store.holidaysError()!" [retryable]="true" (retry)="reload()" />
      } @else if (rows().length === 0) {
        <div class="hm-empty">
          <app-empty-state [title]="'No holidays for ' + year()" description="Add the days your company is closed. They don't count as leave and show on the team availability calendar.">
            <app-button (click)="openAdd()">+ Add holiday</app-button>
          </app-empty-state>
        </div>
      } @else {
        <app-kpi-tiles ariaLabel="Holiday totals" [tiles]="tiles()" />
        <app-data-table
          [columns]="columns"
          [rows]="rows()"
          [trackBy]="trackById"
          [rowMuted]="isPast"
          caption="Company holidays"
          emptyMessage="No holidays"
        >
          <ng-template appDataTableCell="name" let-row>
            <div class="hm-name">
              <span class="hm-date-badge" aria-hidden="true">
                <span class="hm-date-badge__month">{{ monthOf(row.date) }}</span>
                <span class="hm-date-badge__day">{{ dayOf(row.date) }}</span>
              </span>
              <span class="hm-name__text">{{ row.name }}</span>
            </div>
          </ng-template>
          <ng-template appDataTableCell="date" let-row>{{ dateLabel(row) }}</ng-template>
          <ng-template appDataTableCell="days" let-row>{{ row.days }} {{ row.days === 1 ? 'day' : 'days' }}</ng-template>
          <ng-template appDataTableCell="status" let-row>
            <span class="hm-chip" [class]="'hm-chip hm-chip--' + row.timing">{{ timingLabel(row.timing) }}</span>
          </ng-template>
          <ng-template appDataTableCell="actions" let-row>
            <button type="button" class="hm-remove" [attr.aria-label]="'Remove ' + row.name" [attr.data-testid]="'remove-holiday-' + row.id" (click)="removeTarget.set(row)">Remove</button>
          </ng-template>
        </app-data-table>
      }
    </section>

    <app-modal [open]="addOpen()" title="Add a holiday" subtitle="Company-wide day off. It won't count against anyone's leave." (closed)="closeAdd()">
      <div class="hm-form">
        <app-input label="Name *" placeholder="e.g. Christmas Day" [value]="name()" (valueChange)="name.set($event)" />
        <div class="hm-form__dates">
          <app-date-picker label="Date *" [value]="date()" (valueChange)="date.set($event)" />
          <app-date-picker label="End date (optional)" [minDate]="date()" [value]="endDate()" (valueChange)="endDate.set($event)" />
        </div>
        <p class="hm-form__hint">Leave the end date empty for a single-day holiday.</p>
        @if (store.holidaysError()) { <p class="hm-error" role="alert">{{ store.holidaysError() }}</p> }
      </div>
      <div class="to-modal-actions">
        <app-button variant="secondary" (click)="closeAdd()">Cancel</app-button>
        <app-button data-testid="save-holiday" [disabled]="saving() || !name().trim() || !date()" [loading]="saving()" (click)="onSave()">Add holiday</app-button>
      </div>
    </app-modal>

    <app-confirm-modal
      [open]="removeTarget() !== null"
      [title]="'Remove ' + (removeTarget()?.name ?? '') + '?'"
      message="It will no longer show as a company holiday on the calendar."
      confirmLabel="Remove"
      [loading]="removing()"
      [errorMessage]="removeTarget() ? (store.holidaysError() ?? '') : ''"
      (confirmed)="onConfirmRemove()"
      (cancelled)="removeTarget.set(null)"
    />
  `,
  styleUrls: ['../../ui/time-off-chrome.css'],
  styles: [`
    :host { display: block; min-height: 100%; background: var(--color-content-bg); }
    .hm-page-header {
      position: sticky; top: -1.75rem; z-index: 100;
      margin: -1.75rem -2rem 1rem; padding: 0.5rem 2rem;
      background: var(--color-surface); border-bottom: 1px solid var(--color-border);
    }
    .hm-header-row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; width: 100%; min-height: 36px; }
    .hm-header-breadcrumb { display: inline-flex; align-items: center; flex-shrink: 0; }
    .hm-header-row ::ng-deep .bh-header-bar { display: flex !important; align-items: center !important; margin-bottom: 0 !important; padding-bottom: 0 !important; border-bottom: none !important; }
    .hm-controls { display: flex; align-items: center; justify-content: flex-end; gap: 0.75rem; margin-left: auto; }
    .hm-section { display: flex; flex-direction: column; gap: 1rem; min-width: 0; max-width: 100%; }
    .hm-section app-time-off-settings-tabs { align-self: flex-start; }
    .hm-empty { padding: 2.5rem 0; }

    .hm-name { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
    .hm-name__text { font-weight: 600; color: var(--color-text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hm-date-badge {
      display: inline-flex; flex-direction: column; align-items: center; justify-content: center; flex-shrink: 0;
      width: 2.4rem; height: 2.4rem; border-radius: 8px; border: 1px solid var(--color-border); background: var(--color-surface); line-height: 1;
    }
    .hm-date-badge__month { font-size: 0.58rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--color-accent); }
    .hm-date-badge__day { margin-top: 2px; font-size: 0.95rem; font-weight: 700; color: var(--color-text-primary); }

    .hm-chip { display: inline-block; padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 650; }
    .hm-chip--upcoming { background: var(--color-accent-subtle); color: var(--color-accent); }
    .hm-chip--today { background: color-mix(in srgb, var(--color-success) 16%, var(--color-surface)); color: var(--color-success); }
    .hm-chip--past { background: var(--color-surface-secondary); color: var(--color-text-secondary); }

    .hm-remove {
      border: 1px solid var(--color-border); border-radius: 6px; background: var(--color-surface);
      padding: 0.28rem 0.55rem; color: var(--color-danger); font: inherit; font-size: 0.72rem; font-weight: 650; cursor: pointer;
    }
    .hm-remove:hover { border-color: var(--color-danger); background: var(--color-danger-subtle); }

    .hm-form { display: flex; flex-direction: column; gap: 0.9rem; }
    .hm-form__dates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
    .hm-form__dates app-date-picker { display: block; min-width: 0; }
    .hm-form__hint { margin: -0.4rem 0 0; color: var(--color-text-secondary); font-size: 0.78rem; }
    .hm-error { margin: 0; color: var(--color-danger); font-size: 0.8rem; }

    @media (max-width: 768px) {
      .hm-page-header { top: -1rem; margin: -1rem -1rem 0.75rem; padding-left: 1rem; padding-right: 1rem; }
      .hm-header-row { flex-wrap: wrap; }
      .hm-controls { width: 100%; margin-left: 0; }
      .hm-form__dates { grid-template-columns: 1fr; }
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HolidaysManagementComponent {
  readonly store = inject(LeaveCalendarStore);
  private readonly notificationService = inject(NotificationService);
  readonly yearOptions: SelectOption[] = yearOptions();
  readonly year = signal(String(new Date().getFullYear()));
  readonly addOpen = signal(false);
  readonly name = signal('');
  readonly date = signal('');
  readonly endDate = signal('');
  readonly saving = signal(false);
  readonly removeTarget = signal<HolidayRow | null>(null);
  readonly removing = signal(false);
  private readonly today = todayIso();

  readonly columns: readonly DataTableColumn[] = [
    { key: 'name', label: 'Holiday' },
    { key: 'date', label: 'Date' },
    { key: 'days', label: 'Length' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: '', interactive: true }
  ];

  readonly rows = computed<readonly HolidayRow[]>(() =>
    [...this.store.holidays()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((h) => ({
        ...h,
        days: Math.round((parseDate(h.endDate || h.date).getTime() - parseDate(h.date).getTime()) / DAY_MS) + 1,
        timing: (h.endDate || h.date) < this.today ? 'past' : h.date <= this.today ? 'today' : 'upcoming'
      }))
  );

  readonly tiles = computed<readonly KpiTile[]>(() => {
    const rows = this.rows();
    const next = rows.find((r) => r.timing !== 'past');
    return [
      { label: 'Holidays', value: rows.length, icon: 'calendar' },
      { label: 'Days off', value: rows.reduce((sum, r) => sum + r.days, 0), icon: 'calendar-check', tone: 'success' },
      { label: 'Upcoming', value: rows.filter((r) => r.timing !== 'past').length, icon: 'calendar-clock' },
      { label: 'Next holiday', value: next ? next.name : '—', hint: next ? this.dateLabel(next) : 'None left this year', icon: 'clock' }
    ];
  });

  readonly trackById = (row: HolidayRow): string => row.id;
  readonly isPast = (row: HolidayRow): boolean => row.timing === 'past';

  constructor() {
    void this.store.loadHolidaysForYear(Number(this.year()));
  }

  reload(): void {
    void this.store.loadHolidaysForYear(Number(this.year()));
  }

  onYearChange(year: string): void {
    this.year.set(year);
    this.reload();
  }

  monthOf(value: string): string {
    return shortFormat.formatToParts(parseDate(value)).find((p) => p.type === 'month')?.value ?? '';
  }

  dayOf(value: string): string {
    return String(parseDate(value).getUTCDate());
  }

  dateLabel(row: LeaveHolidayResponse): string {
    const start = dateFormat.format(parseDate(row.date));
    return row.endDate && row.endDate !== row.date ? `${start} – ${dateFormat.format(parseDate(row.endDate))}` : start;
  }

  timingLabel(timing: HolidayTiming): string {
    return timing === 'past' ? 'Past' : timing === 'today' ? 'Today' : 'Upcoming';
  }

  openAdd(): void {
    this.name.set('');
    this.date.set('');
    this.endDate.set('');
    this.addOpen.set(true);
  }

  closeAdd(): void {
    this.addOpen.set(false);
  }

  async onSave(): Promise<void> {
    if (!this.name().trim() || !this.date()) return;
    this.saving.set(true);
    const created = await this.store.createHoliday({ name: this.name().trim(), date: this.date(), endDate: this.endDate() || null });
    this.saving.set(false);
    if (!created) return;
    this.notificationService.success('Holiday added.');
    this.addOpen.set(false);
  }

  async onConfirmRemove(): Promise<void> {
    const target = this.removeTarget();
    if (!target) return;
    this.removing.set(true);
    const ok = await this.store.deleteHoliday(target.id);
    this.removing.set(false);
    if (!ok) return;
    this.notificationService.success('Holiday removed.');
    this.removeTarget.set(null);
  }
}
