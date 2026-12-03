/** Settings → Time Off → Blackout days (MTG-12): company days that warn, never block, a leave request. */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DataTableCellDirective, DataTableColumn, DataTableComponent } from '../../../../shared/ui/data-table/data-table.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { KpiTile, KpiTilesComponent } from '../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { LoaderComponent } from '../../../../shared/ui/loader/loader.component';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { DepartmentApiService } from '../../../organization/data-access/department-api.service';
import { LegalEntityApiService } from '../../../organization/data-access/legal-entity-api.service';
import { LeaveBlackoutImpactResponse, LeaveBlackoutResponse, LeaveBlackoutStatusFilter, SaveLeaveBlackoutRequest } from '../../models/leave-blackout.model';
import { LeaveBlackoutStore } from '../../state/leave-blackout.store';
import { LeaveTypeStore } from '../../state/leave-type.store';
import { BlackoutScopeOption, LeaveBlackoutFormModalComponent } from '../../ui/leave-blackout-form-modal/leave-blackout-form-modal.component';
import { TimeOffSettingsTabsComponent } from '../../ui/time-off-settings-tabs/time-off-settings-tabs.component';

const PAGE_SIZE = 100;

async function loadAll<T>(page: (n: number) => Promise<{ readonly items: readonly T[] }>): Promise<T[]> {
  const all: T[] = [];
  for (let n = 1; n <= 20; n++) {
    const { items } = await page(n);
    all.push(...items);
    if (items.length < PAGE_SIZE) break;
  }
  return all;
}

@Component({
  selector: 'app-blackout-days-management',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent, ButtonComponent, DataTableComponent, DataTableCellDirective, EmptyStateComponent, ErrorStateComponent, KpiTilesComponent,
    LoaderComponent, ModalComponent, SelectComponent, LeaveBlackoutFormModalComponent, TimeOffSettingsTabsComponent
  ],
  templateUrl: './blackout-days-management.component.html',
  styleUrls: ['../../ui/time-off-chrome.css', './blackout-days-management.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlackoutDaysManagementComponent {
  readonly store = inject(LeaveBlackoutStore);
  private readonly leaveTypeStore = inject(LeaveTypeStore);
  private readonly permissions = inject(PermissionService);
  private readonly notifications = inject(NotificationService);
  private readonly legalEntityApi = inject(LegalEntityApiService);
  private readonly departmentApi = inject(DepartmentApiService);

  readonly canManage = computed(() => this.permissions.hasPermission('leave:manage'));
  /** Same shared table as All Requests; the actions column only for people who can manage. */
  readonly columns = computed<readonly DataTableColumn[]>(() => [
    { key: 'name', label: 'Name', wrap: true },
    { key: 'dates', label: 'Dates', wrap: true },
    { key: 'scope', label: 'Applies to' },
    { key: 'status', label: 'Status' },
    ...(this.canManage() ? [{ key: 'actions', label: 'Actions', hideLabel: true, interactive: true, shrink: true, align: 'end' as const }] : [])
  ]);
  readonly trackById = (b: LeaveBlackoutResponse): string => b.id;
  readonly rowTestId = (): string => 'blackout-row';

  readonly statusOptions: SelectOption[] = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'all', label: 'All' }
  ];

  readonly companies = signal<readonly BlackoutScopeOption[]>([]);
  readonly departments = signal<readonly BlackoutScopeOption[]>([]);
  readonly leaveTypes = computed<readonly BlackoutScopeOption[]>(() =>
    this.leaveTypeStore.items().map((t) => ({ id: t.id, label: t.name }))
  );

  readonly formOpen = signal(false);
  readonly editing = signal<LeaveBlackoutResponse | null>(null);
  readonly impact = signal<LeaveBlackoutImpactResponse | null>(null);
  readonly pendingDeactivate = signal<LeaveBlackoutResponse | null>(null);

  readonly kpiTiles = computed<readonly KpiTile[]>(() => [
    { label: 'Blackouts', value: this.store.items().length, icon: 'calendar' },
    { label: 'Active', value: this.store.activeCount(), icon: 'check-circle', tone: 'success' },
    { label: 'Upcoming', value: this.store.upcomingCount(), icon: 'calendar-clock', tone: 'warning', testId: 'blackout-upcoming-count' }
  ]);

  private readonly names = computed(() => {
    const map: Record<string, string | undefined> = {};
    for (const option of [...this.companies(), ...this.departments(), ...this.leaveTypes()]) map[option.id] = option.label;
    return map;
  });

  constructor() {
    void this.store.load('active');
    if (this.canManage()) {
      void this.leaveTypeStore.load();
      void this.loadOrg();
    }
  }

  onStatusChange(value: string): void {
    void this.store.load(value as LeaveBlackoutStatusFilter);
  }

  scopeLabel(b: LeaveBlackoutResponse): string {
    const parts: string[] = [];
    const describe = (ids: readonly string[], noun: string) => {
      if (ids.length === 0) return;
      const named = ids.map((id) => this.names()[id]).filter((n): n is string => !!n);
      parts.push(named.length === ids.length && ids.length <= 2 ? named.join(', ') : `${ids.length} ${noun}`);
    };
    describe(b.legalEntityIds, 'companies');
    describe(b.departmentIds, 'departments');
    describe(b.leaveTypeIds, 'leave types');
    return parts.length ? parts.join(' · ') : 'Everyone';
  }

  dayCount(b: LeaveBlackoutResponse): number {
    const [sy, sm, sd] = b.startDate.split('-').map(Number);
    const [ey, em, ed] = b.endDate.split('-').map(Number);
    return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000) + 1;
  }

  openCreate(): void {
    this.store.clearSaveError();
    this.editing.set(null);
    this.impact.set(null);
    this.formOpen.set(true);
  }

  openEdit(b: LeaveBlackoutResponse): void {
    this.store.clearSaveError();
    this.editing.set(b);
    this.impact.set(null);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
    this.impact.set(null);
    this.store.clearSaveError();
  }

  /** DEC-131: check which requests overlap first; show them when there are any, otherwise save straight away. */
  async onSaveRequested(value: SaveLeaveBlackoutRequest): Promise<void> {
    const impact = await this.store.checkImpact(value);
    if (!impact) return;
    if (impact.approvedCount + impact.pendingCount > 0) {
      this.impact.set(impact);
      return;
    }
    await this.save(value);
  }

  async save(value: SaveLeaveBlackoutRequest): Promise<void> {
    const editing = this.editing();
    const ok = await this.store.save(editing?.id ?? null, value);
    if (ok) {
      this.notifications.success(`Blackout '${value.name}' ${editing ? 'updated' : 'created'}.`);
      this.closeForm();
    } else {
      this.impact.set(null);
    }
  }

  async onConfirmDeactivate(): Promise<void> {
    const b = this.pendingDeactivate();
    if (!b) return;
    const ok = await this.store.deactivate(b.id);
    this.pendingDeactivate.set(null);
    if (ok) this.notifications.success(`Blackout '${b.name}' deactivated. It no longer warns anyone.`);
    else this.notifications.error(this.store.actionError() ?? 'Failed to deactivate the blackout.');
  }

  private async loadOrg(): Promise<void> {
    try {
      const entities = await firstValueFrom(this.legalEntityApi.getLegalEntities(false));
      this.companies.set(entities.map((e) => ({ id: e.id, label: e.name })));
      const several = entities.length > 1;
      const perEntity = await Promise.all(entities.map(async (e) => {
        const items = await loadAll((page) => firstValueFrom(this.departmentApi.listFlat(e.id, { page, pageSize: PAGE_SIZE })));
        return items.map((d) => ({ id: d.id, label: several ? `${d.name} · ${e.name}` : d.name }));
      }));
      this.departments.set(perEntity.flat());
    } catch {
      // Scope pickers stay empty; a blackout still saves for everyone.
      this.notifications.error('Failed to load companies and departments.');
    }
  }
}
