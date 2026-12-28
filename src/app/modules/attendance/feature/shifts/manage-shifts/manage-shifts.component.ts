import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { toSafeErrorMessage } from '../../../../../core/services/error-handler.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { BreadcrumbHeaderComponent } from '../../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../../shared/ui/data-table/data-table.component';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { SelectComponent, SelectOption } from '../../../../../shared/ui/select/select.component';
import { LegalEntityStore } from '../../../../organization/state/legal-entity.store';
import { ShiftsApiService } from '../../../data-access/shifts-api.service';
import { Shift, ShiftColour } from '../../../models/shift.model';
import { ShiftChipComponent } from '../../../ui/shift-chip/shift-chip.component';
import {
  SHIFT_COLOURS,
  SHIFT_TONE_STYLES,
  countText,
  hoursText,
  shortDate,
} from '../../../utils/shift.util';
import { ShiftFormDrawerComponent } from '../shift-form-drawer/shift-form-drawer.component';
import { openFromLink } from '../../../../../shared/utils/open-from-link';

/** The company's shifts: names, hours and colours. */
@Component({
  selector: 'app-manage-shifts',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent,
    ButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DropdownMenuComponent,
    ErrorStateComponent,
    ModalComponent,
    RouterLink,
    SelectComponent,
    ShiftChipComponent,
    ShiftFormDrawerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manage-shifts.component.html',
  styleUrls: ['../shifts-layout.css', './manage-shifts.component.css'],
})
export class ManageShiftsComponent {
  private readonly api = inject(ShiftsApiService);
  private readonly companies = inject(LegalEntityStore);
  private readonly notifications = inject(NotificationService);

  protected readonly companyId = computed(() => this.companies.selectedLegalEntity()?.id ?? null);
  protected readonly shifts = signal<readonly Shift[] | null>(null);
  protected readonly today = signal('');
  protected readonly canManage = signal(false);
  protected readonly loadError = signal('');
  protected readonly search = signal('');
  protected readonly status = signal('');

  /** null = closed, 'new' = create, else the shift being edited. */
  protected readonly editing = signal<Shift | 'new' | null>(null);
  protected readonly deactivating = signal<Shift | null>(null);
  protected readonly savingId = signal<string | null>(null);

  protected readonly visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.status();
    return (this.shifts() ?? []).filter(
      (shift) =>
        shift.name.toLowerCase().includes(term) &&
        (!status || shift.isActive === (status === 'active')),
    );
  });

  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'name', label: 'Name', width: '22%' },
    { key: 'start', label: 'Start' },
    { key: 'end', label: 'End' },
    { key: 'break', label: 'Break' },
    { key: 'colour', label: 'Colour' },
    { key: 'active', label: 'Active', interactive: true },
    { key: 'use', label: 'In use' },
    { key: 'actions', label: 'Actions', hideLabel: true, interactive: true, align: 'end' },
  ];
  protected readonly statusOptions: readonly SelectOption[] = [
    { value: '', label: 'Status: All' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
  ];
  private readonly activeMenu: MenuItem[] = [
    { id: 'edit', label: 'Edit' },
    { id: 'toggle', label: 'Deactivate' },
  ];
  private readonly inactiveMenu: MenuItem[] = [
    { id: 'edit', label: 'Edit' },
    { id: 'toggle', label: 'Activate' },
  ];
  protected readonly trackShift = (shift: Shift): string => shift.id;
  protected readonly count = countText;

  constructor() {
    openFromLink({
      param: 'create',
      ready: computed(() => this.shifts() !== null),
      open: () => {
        if (this.canManage()) this.editing.set('new');
        else
          this.notifications.info(
            'Only HR admins who cover everyone in the company can manage shifts.',
          );
      },
    });
    effect(() => {
      const companyId = this.companyId();
      untracked(() => {
        this.shifts.set(null);
        this.editing.set(null);
        this.deactivating.set(null);
        if (companyId) void this.load();
      });
    });
  }

  protected async load(): Promise<void> {
    const companyId = this.companyId();
    if (!companyId) return;
    this.loadError.set('');
    try {
      // One row of the week tells who may manage and what day it is for the company.
      const filter = { from: null, to: null, search: '', departmentId: '', page: 1, pageSize: 1 };
      const { shifts, week } = await firstValueFrom(
        forkJoin({ shifts: this.api.list(companyId), week: this.api.week(companyId, filter) }),
      );
      if (companyId !== this.companyId()) return;
      this.shifts.set(shifts);
      this.today.set(week.today);
      this.canManage.set(week.canManage);
    } catch (error) {
      if (companyId === this.companyId())
        this.loadError.set(toSafeErrorMessage(error, 'Could not load the shifts.'));
    }
  }

  protected tone(colour: ShiftColour | null): Readonly<Record<string, string>> {
    return SHIFT_TONE_STYLES[colour ?? 'slate'];
  }

  protected menu(shift: Shift): MenuItem[] {
    return shift.isActive ? this.activeMenu : this.inactiveMenu;
  }

  protected colourLabel(colour: ShiftColour): string {
    return SHIFT_COLOURS.find((c) => c.value === colour)?.label ?? colour;
  }

  /** "From 4 Jan: 07:00–15:00", when a change of hours is planned. */
  protected upcoming(shift: Shift): string {
    if (shift.upcomingTimes.length === 0) return '';
    const next = shift.upcomingTimes[0];
    return `From ${shortDate(next.from)}: ${hoursText(next.start, next.end)}`;
  }

  protected onMenu(action: string, shift: Shift): void {
    if (action === 'edit') this.editing.set(shift);
    else this.toggle(shift);
  }

  protected toggle(shift: Shift): void {
    if (shift.isActive) this.deactivating.set(shift);
    else void this.setActive(shift, true);
  }

  protected async setActive(shift: Shift, active: boolean): Promise<void> {
    const companyId = this.companyId();
    if (!companyId || this.savingId()) return;
    this.savingId.set(shift.id);
    try {
      await firstValueFrom(this.api.setActive(companyId, shift.id, active));
      this.deactivating.set(null);
      this.notifications.success(`${shift.name} is now ${active ? 'active' : 'inactive'}.`);
      await this.load();
    } catch (error) {
      this.notifications.error(toSafeErrorMessage(error, 'Could not change this shift.'));
    } finally {
      this.savingId.set(null);
    }
  }

  protected onSaved(): void {
    this.editing.set(null);
    void this.load();
  }
}
