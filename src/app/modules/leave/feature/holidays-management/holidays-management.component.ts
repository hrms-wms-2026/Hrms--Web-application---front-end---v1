/** Settings → Time Off → Holidays: company holidays for a year. They do not count as leave. */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal/confirm-modal.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../shared/ui/data-table/data-table.component';
import { DatePickerComponent } from '../../../../shared/ui/date-picker/date-picker.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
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

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

@Component({
  selector: 'app-holidays-management',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent,
    ButtonComponent,
    ConfirmModalComponent,
    DataTableComponent,
    DataTableCellDirective,
    DatePickerComponent,
    ErrorStateComponent,
    IconComponent,
    InputComponent,
    KpiTilesComponent,
    ModalComponent,
    SelectComponent,
    TimeOffSettingsTabsComponent,
  ],
  template: `
    <!-- Same sticky header bar and frameless table as People > Employees. -->
    <header class="hm-page-header">
      <div class="hm-header-row">
        <app-breadcrumb-header
          class="hm-header-breadcrumb"
          parentLabel="Settings"
          middleLabel="Time Off"
          currentLabel="Holidays"
          icon="settings"
        />
        <h1 class="to-sr-only">Holidays</h1>
        <div class="hm-controls">
          <app-select
            size="sm"
            ariaLabel="Year"
            [searchable]="false"
            [options]="yearOptions"
            [value]="year()"
            (valueChange)="onYearChange($event)"
          />
          <app-button data-testid="open-add-holiday" (click)="openAdd()">+ Add holiday</app-button>
        </div>
      </div>
    </header>

    <section class="hm-section">
      <app-time-off-settings-tabs />

      @if (store.holidaysError() && !addOpen() && !removeTarget()) {
        <app-error-state [message]="store.holidaysError()!" [retryable]="true" (retry)="reload()" />
      } @else {
        <app-kpi-tiles ariaLabel="Holiday totals" [tiles]="tiles()" />
        @if (rows().length === 0) {
          <div class="hm-banner" role="status" data-testid="holidays-missing-banner">
            <app-icon class="hm-banner__icon" name="alert-triangle" />
            <div>
              <p class="hm-banner__title">No {{ year() }} holidays have been added</p>
              <p class="hm-banner__text">
                Holiday dates currently count toward time off hours. Add your company holidays to
                exclude them from time off calculations.
              </p>
            </div>
          </div>
          <div class="hm-empty-card">
            <svg class="hm-empty-art" viewBox="0 0 220 140" aria-hidden="true">
              <path d="M20 118c10-26 34-36 52-30-6 14-22 28-52 30z" class="hm-art-leaf" />
              <path
                d="M36 122c4-22 22-34 40-34-2 16-18 30-40 34z"
                class="hm-art-leaf hm-art-leaf--light"
              />
              <ellipse cx="118" cy="126" rx="70" ry="6" class="hm-art-shadow" />
              <g transform="rotate(-6 118 74)">
                <rect x="62" y="30" width="112" height="92" rx="12" class="hm-art-body" />
                <rect x="62" y="30" width="112" height="24" rx="12" class="hm-art-head" />
                <rect x="62" y="44" width="112" height="10" class="hm-art-head" />
                <g class="hm-art-cell">
                  <rect x="76" y="64" width="20" height="13" rx="3" />
                  <rect x="104" y="64" width="20" height="13" rx="3" />
                  <rect x="132" y="64" width="20" height="13" rx="3" />
                  <rect x="76" y="84" width="20" height="13" rx="3" />
                  <rect x="104" y="84" width="20" height="13" rx="3" />
                  <rect x="132" y="84" width="20" height="13" rx="3" />
                  <rect x="76" y="104" width="20" height="10" rx="3" />
                  <rect x="104" y="104" width="20" height="10" rx="3" />
                  <rect x="132" y="104" width="20" height="10" rx="3" />
                </g>
                <g class="hm-art-ring">
                  <path d="M88 22v16" />
                  <path d="M118 22v16" />
                  <path d="M148 22v16" />
                </g>
              </g>
              <g class="hm-art-spark">
                <path d="M186 14l4 14" />
                <path d="M200 30l-12 8" />
                <path d="M204 48h-14" />
              </g>
            </svg>
            <h2 class="hm-empty-card__title">No holidays yet</h2>
            <p class="hm-empty-card__text">
              Add your company holidays (e.g., Poya, Thai Pongal, Christmas).<br />These dates do
              not reduce employee time off hours and will be shown on the team availability
              calendar.
            </p>
            <app-button data-testid="empty-add-holiday" (click)="openAdd()"
              >+ Add holiday</app-button
            >
          </div>
        } @else {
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
            <ng-template appDataTableCell="days" let-row
              >{{ row.days }} {{ row.days === 1 ? 'day' : 'days' }}</ng-template
            >
            <ng-template appDataTableCell="status" let-row>
              <span class="hm-chip" [class]="'hm-chip hm-chip--' + row.timing">{{
                timingLabel(row.timing)
              }}</span>
            </ng-template>
            <ng-template appDataTableCell="actions" let-row>
              <button
                type="button"
                class="hm-remove"
                [attr.aria-label]="'Remove ' + row.name"
                [attr.data-testid]="'remove-holiday-' + row.id"
                (click)="removeTarget.set(row)"
              >
                Remove
              </button>
            </ng-template>
          </app-data-table>
        }
      }
    </section>

    <app-modal
      [open]="addOpen()"
      title="Add a holiday"
      subtitle="Company-wide day off. It won't count against anyone's time off."
      (closed)="closeAdd()"
    >
      <div class="hm-form">
        <app-input
          label="Name *"
          placeholder="e.g. Christmas Day"
          [value]="name()"
          (valueChange)="name.set($event)"
        />
        <div class="hm-form__dates">
          <app-date-picker label="Date *" [value]="date()" (valueChange)="date.set($event)" />
          <app-date-picker
            label="End date (optional)"
            [minDate]="date()"
            [value]="endDate()"
            (valueChange)="endDate.set($event)"
          />
        </div>
        <p class="hm-form__hint">Leave the end date empty for a single-day holiday.</p>
        @if (store.holidaysError()) {
          <p class="hm-error" role="alert">{{ store.holidaysError() }}</p>
        }
      </div>
      <div class="to-modal-actions">
        <app-button variant="secondary" (click)="closeAdd()">Cancel</app-button>
        <app-button
          data-testid="save-holiday"
          [disabled]="saving() || !name().trim() || !date()"
          [loading]="saving()"
          (click)="onSave()"
          >Add holiday</app-button
        >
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
  styles: [
    `
      :host {
        display: block;
        min-height: 100%;
        background: var(--color-content-bg);
      }
      .hm-page-header {
        position: sticky;
        top: -1.75rem;
        z-index: 100;
        margin: -1.75rem -2rem 1rem;
        padding: 0.5rem 2rem;
        background: var(--color-content-bg);
        border-bottom: 1px solid var(--color-border);
      }
      .hm-header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        width: 100%;
        min-height: 36px;
      }
      .hm-header-breadcrumb {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
      }
      .hm-header-row ::ng-deep .bh-header-bar {
        display: flex !important;
        align-items: center !important;
        margin-bottom: 0 !important;
        padding-bottom: 0 !important;
        border-bottom: none !important;
      }
      .hm-controls {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 0.75rem;
        margin-left: auto;
      }
      .hm-section {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        min-width: 0;
        max-width: 100%;
      }
      .hm-section app-time-off-settings-tabs {
        align-self: flex-start;
      }
      .hm-banner {
        display: flex;
        align-items: flex-start;
        gap: 0.85rem;
        padding: 0.9rem 1.1rem;
        border: 1px solid color-mix(in srgb, var(--color-warning) 35%, transparent);
        border-radius: var(--radius-content);
        background: var(--color-warning-subtle);
      }
      .hm-banner__icon {
        flex-shrink: 0;
        width: 22px;
        height: 22px;
        margin-top: 2px;
        color: var(--color-warning-text);
      }
      .hm-banner__title {
        margin: 0;
        font-size: 0.875rem;
        font-weight: 700;
        color: var(--color-text-primary);
      }
      .hm-banner__text {
        margin: 0.15rem 0 0;
        font-size: 0.82rem;
        color: var(--color-text-primary);
      }

      .hm-empty-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.6rem;
        padding: 2rem 1.5rem 2.25rem;
        border: 1px solid var(--color-border);
        border-radius: var(--radius-content);
        background: var(--color-surface);
        text-align: center;
      }
      .hm-empty-art {
        width: 220px;
        height: 140px;
        margin-bottom: 0.25rem;
      }
      .hm-art-leaf {
        fill: color-mix(in srgb, var(--color-text-secondary) 28%, transparent);
      }
      .hm-art-leaf--light {
        fill: color-mix(in srgb, var(--color-text-secondary) 16%, transparent);
      }
      .hm-art-shadow {
        fill: color-mix(in srgb, var(--color-text-primary) 8%, transparent);
      }
      .hm-art-body {
        fill: var(--color-surface);
        stroke: var(--color-border);
        stroke-width: 2;
      }
      .hm-art-head {
        fill: color-mix(in srgb, var(--color-text-secondary) 22%, var(--color-surface));
      }
      .hm-art-cell rect {
        fill: color-mix(in srgb, var(--color-text-secondary) 18%, var(--color-surface));
      }
      .hm-art-ring path,
      .hm-art-spark path {
        fill: none;
        stroke: var(--color-text-secondary);
        stroke-width: 4;
        stroke-linecap: round;
      }
      .hm-art-spark path {
        stroke-width: 3.5;
        opacity: 0.7;
      }
      .hm-empty-card__title {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        color: var(--color-text-primary);
      }
      .hm-empty-card__text {
        margin: 0 0 0.6rem;
        max-width: 46rem;
        font-size: 0.875rem;
        line-height: 1.6;
        color: var(--color-text-secondary);
      }

      .hm-name {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: 0;
      }
      .hm-name__text {
        color: var(--color-text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .hm-date-badge {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 2.4rem;
        height: 2.4rem;
        border-radius: 8px;
        border: 1px solid var(--color-border);
        background: var(--color-surface);
        line-height: 1;
      }
      .hm-date-badge__month {
        font-size: 0.58rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--color-accent);
      }
      .hm-date-badge__day {
        margin-top: 2px;
        font-size: 0.95rem;
        font-weight: 700;
        color: var(--color-text-primary);
      }

      .hm-chip {
        display: inline-block;
        padding: 0.15rem 0.55rem;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 650;
      }
      .hm-chip--upcoming {
        background: var(--color-accent-subtle);
        color: var(--color-accent);
      }
      .hm-chip--today {
        background: color-mix(in srgb, var(--color-success) 16%, var(--color-surface));
        color: var(--color-success-text);
      }
      .hm-chip--past {
        background: var(--color-surface-secondary);
        color: var(--color-text-secondary);
      }

      .hm-remove {
        border: 1px solid var(--color-border);
        border-radius: 6px;
        background: var(--color-surface);
        padding: 0.28rem 0.55rem;
        color: var(--color-danger-text);
        font: inherit;
        font-size: 0.72rem;
        font-weight: 650;
        cursor: pointer;
      }
      .hm-remove:hover {
        border-color: var(--color-danger);
        background: var(--color-danger-subtle);
      }

      .hm-form {
        display: flex;
        flex-direction: column;
        gap: 0.9rem;
      }
      .hm-form__dates {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
      }
      .hm-form__dates app-date-picker {
        display: block;
        min-width: 0;
      }
      .hm-form__hint {
        margin: -0.4rem 0 0;
        color: var(--color-text-secondary);
        font-size: 0.78rem;
      }
      .hm-error {
        margin: 0;
        color: var(--color-danger-text);
        font-size: 0.8rem;
      }

      @media (max-width: 768px) {
        .hm-page-header {
          top: -1rem;
          margin: -1rem -1rem 0.75rem;
          padding-left: 1rem;
          padding-right: 1rem;
        }
        .hm-header-row {
          flex-wrap: wrap;
        }
        .hm-controls {
          width: 100%;
          margin-left: 0;
        }
        .hm-form__dates {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
    { key: 'actions', label: '', interactive: true },
  ];

  readonly rows = computed<readonly HolidayRow[]>(() =>
    [...this.store.holidays()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((h) => ({
        ...h,
        days:
          Math.round(
            (parseDate(h.endDate || h.date).getTime() - parseDate(h.date).getTime()) / DAY_MS,
          ) + 1,
        timing:
          (h.endDate || h.date) < this.today ? 'past' : h.date <= this.today ? 'today' : 'upcoming',
      })),
  );

  /** Active = today or still to come this year; inactive = already passed. */
  readonly tiles = computed<readonly KpiTile[]>(() => {
    const rows = this.rows();
    const active = rows.filter((r) => r.timing !== 'past').length;
    return [
      { label: 'Total holidays', value: rows.length, icon: 'calendar', testId: 'holidays-total' },
      {
        label: 'Active',
        value: active,
        icon: 'check-circle',
        tone: 'success',
        testId: 'holidays-active',
      },
      {
        label: 'Inactive',
        value: rows.length - active,
        icon: 'layers',
        testId: 'holidays-inactive',
      },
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
    return row.endDate && row.endDate !== row.date
      ? `${start} – ${dateFormat.format(parseDate(row.endDate))}`
      : start;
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
    const created = await this.store.createHoliday({
      name: this.name().trim(),
      date: this.date(),
      endDate: this.endDate() || null,
    });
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
