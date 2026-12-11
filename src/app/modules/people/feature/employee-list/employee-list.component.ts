import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import {
  BulkAction,
  BulkActionBarComponent,
} from '../../../../shared/ui/bulk-action-bar/bulk-action-bar.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { MenuItem } from '../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { ColumnPickerComponent } from '../../../../shared/ui/column-picker/column-picker.component';
import { LoaderComponent } from '../../../../shared/ui/loader/loader.component';
import { SelectionModel } from '../../../../shared/utils/selection-model';
import { LegalEntityStore } from '../../../organization/state/legal-entity.store';
import { DataTableColumnFilter } from '../../../../shared/ui/data-table/data-table.component';
import { EmployeeFilterOptionsStore } from '../../data-access/employee-filter-options.store';
import { EMPLOYMENT_TYPE_OPTIONS } from '../../models/employment-type-options';
import {
  DEFAULT_EMPLOYEE_COLUMNS,
  EMPLOYEE_COLUMNS,
  EmployeeColumnKey,
  loadEmployeeColumns,
  saveEmployeeColumns,
} from '../../models/employee-columns';
import {
  BulkEmployeeActionResponse,
  EmployeeListItemResponse,
  EmployeeSortKey,
  SortDirection,
  toEmployeeBulkSummary,
} from '../../models/employee.model';
import { PeopleStore } from '../../state/people.store';
import { BulkActionResultModalComponent } from '../../../../shared/ui/bulk-action-result-modal/bulk-action-result-modal.component';
import { BulkEmploymentTypeModalComponent } from '../../ui/bulk-employee-actions/bulk-employment-type-modal.component';
import { BulkStartOffboardingModalComponent } from '../../ui/bulk-employee-actions/bulk-start-offboarding-modal.component';
import { StartOffboardingModalComponent } from '../../ui/start-offboarding-modal/start-offboarding-modal.component';
import { ChangePositionModalComponent } from '../../ui/change-position-modal/change-position-modal.component';
import { EmployeeDirectoryTableComponent } from '../../ui/employee-directory-table/employee-directory-table.component';
import { EmployeeFilterPopoverComponent } from '../../ui/employee-filter-popover/employee-filter-popover.component';
import { downloadCsv, toEmployeeCsv } from '../../utils/employee-csv';
import {
  EmployeeListFilters,
  EmployeeListUrlState,
  filtersToQueryParams,
  parseEmployeeListState,
  selectionScopeKey,
  toEmployeeListParams,
} from '../../utils/employee-list-url-state';
import { AddEmployeeWizardComponent } from '../add-employee-wizard/add-employee-wizard.component';
import { DraftsStore } from '../../../../shared/state/drafts.store';

const SEARCH_DEBOUNCE_MS = 300;
const TERMINAL_STATUSES = ['resigned', 'terminated'];

@Component({
  selector: 'app-employee-list',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent,
    ButtonComponent,
    ErrorStateComponent,
    LoaderComponent,
    EmployeeDirectoryTableComponent,
    ColumnPickerComponent,
    EmployeeFilterPopoverComponent,
    ChangePositionModalComponent,
    BulkEmploymentTypeModalComponent,
    BulkStartOffboardingModalComponent,
    StartOffboardingModalComponent,
    BulkActionResultModalComponent,
    BulkActionBarComponent,
    AddEmployeeWizardComponent,
  ],
  providers: [EmployeeFilterOptionsStore],
  templateUrl: './employee-list.component.html',
  styleUrl: './employee-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeListComponent {
  readonly toEmployeeBulkSummary = toEmployeeBulkSummary;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissionService = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly legalEntityStore = inject(LegalEntityStore);
  private readonly authStore = inject(AuthStore);

  readonly store = inject(PeopleStore);
  private readonly draftsStore = inject(DraftsStore);
  readonly canAddEmployee = computed(() => this.permissionService.hasPermission('employees:write'));
  readonly canWrite = computed(() => this.permissionService.hasPermission('employees:write'));
  readonly canOffboard = computed(() => this.permissionService.hasPermission('employees:offboard'));
  readonly legalEntityId = this.legalEntityStore.selectedLegalEntityId;
  readonly searchTerm = signal('');
  readonly searchExpanded = signal(false);

  readonly listState = signal<EmployeeListUrlState>(
    parseEmployeeListState(this.route.snapshot.queryParamMap),
  );
  readonly visibleColumnKeys = signal<EmployeeColumnKey[]>(loadEmployeeColumns());
  /** Department / position / manager options, shared by the Filter popover and the header menus. */
  readonly filterOptions = inject(EmployeeFilterOptionsStore);

  /** Header-menu filters: each table column mirrors one field of the Filter popover (same URL state). */
  readonly headerFilters = computed<Partial<Record<EmployeeColumnKey, DataTableColumnFilter>>>(
    () => {
      const hasCompany = !!this.legalEntityId();
      const companyHint = hasCompany ? null : 'Select a company to filter by this field.';
      const listHint = (options: readonly unknown[]): string | null =>
        companyHint ??
        (options.length === 0 && this.filterOptions.loading()
          ? 'Loading…'
          : this.filterOptions.error());
      return {
        department: {
          kind: 'multi',
          options: this.filterOptions.departments(),
          hint: listHint(this.filterOptions.departments()),
        },
        position: {
          kind: 'multi',
          options: this.filterOptions.positions(),
          hint: listHint(this.filterOptions.positions()),
        },
        employmentType: {
          kind: 'multi',
          options: EMPLOYMENT_TYPE_OPTIONS.map((t) => ({ value: t.value, label: t.label })),
        },
        reportingManager: {
          kind: 'multi',
          options: this.filterOptions.managers(),
          hint: listHint(this.filterOptions.managers()),
        },
      };
    },
  );

  readonly headerFilterValues = computed<Record<string, readonly string[]>>(() => {
    const f = this.listState().filters;
    return {
      department: f.departmentIds,
      position: f.positionIds,
      employmentType: f.employmentTypes,
      reportingManager: f.managerIds,
    };
  });

  /**
   * True once this page's first employee load has finished. After that, filter / sort / page changes
   * reload in place - the table stays (slightly faded) instead of being swapped for the loader, so an
   * open header menu survives and several filter values can be picked in a row.
   */
  readonly hasLoadedOnce = signal(false);
  private sawLoading = false;
  private readonly trackFirstLoad = effect(() => {
    const loading = this.store.employeesLoading();
    untracked(() => {
      if (loading) this.sawLoading = true;
      else if (this.sawLoading) this.hasLoadedOnce.set(true);
    });
  });

  /** The docked Employee fields panel (opened from the ⊕ in the table header). */
  protected readonly employeeColumns = EMPLOYEE_COLUMNS;
  protected readonly defaultEmployeeColumns = DEFAULT_EMPLOYEE_COLUMNS;
  readonly visibleColumns = computed(() =>
    EMPLOYEE_COLUMNS.filter((c) => this.visibleColumnKeys().includes(c.key)),
  );

  readonly selection = new SelectionModel<string>();
  /** Every row seen while this selection was built, so selections survive paging. */
  private readonly rowCache = signal<ReadonlyMap<string, EmployeeListItemResponse>>(new Map());
  readonly selectedRows = computed(() =>
    [...this.selection.selected()]
      .map((id) => this.rowCache().get(id))
      .filter((r): r is EmployeeListItemResponse => !!r),
  );
  readonly selectedIdList = computed(() => [...this.selection.selected()]);
  private lastSelectionScope = selectionScopeKey(this.listState());

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.store.employeesTotalCount() / this.listState().pageSize)),
  );
  readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = Math.min(this.listState().page, total);
    const start = Math.max(1, Math.min(current - 2, total - 4));
    return Array.from({ length: Math.min(5, total) }, (_, i) => start + i);
  });
  readonly rangeStart = computed(() =>
    this.store.employeesTotalCount() === 0
      ? 0
      : (this.listState().page - 1) * this.listState().pageSize + 1,
  );
  readonly rangeEnd = computed(() =>
    Math.min(this.listState().page * this.listState().pageSize, this.store.employeesTotalCount()),
  );

  readonly positionChangeBlockedReason = computed(() => {
    const companies = new Set(this.selectedRows().map((r) => r.legalEntityId ?? null));
    if (companies.has(null)) return 'Some selected employees have no company assigned.';
    if (companies.size > 1)
      return 'Select employees from a single company to change their position together.';
    return null;
  });
  readonly bulkLegalEntityId = computed(() => this.selectedRows()[0]?.legalEntityId ?? '');

  readonly bulkActions = computed<BulkAction[]>(() => {
    const actions: BulkAction[] = [];
    if (this.canWrite()) {
      const blocked = this.positionChangeBlockedReason();
      actions.push(
        {
          id: 'promote',
          label: 'Promote',
          placement: 'primary',
          disabled: !!blocked,
          disabledReason: blocked ?? undefined,
        },
        {
          id: 'transfer',
          label: 'Transfer',
          placement: 'primary',
          disabled: !!blocked,
          disabledReason: blocked ?? undefined,
        },
        { id: 'employment-type', label: 'Change Employment Type', placement: 'more' },
      );
    }
    actions.push({ id: 'export', label: 'Export Selected', placement: 'more' });
    if (this.canOffboard()) {
      actions.push({ id: 'offboard', label: 'Bulk Offboard', placement: 'more', danger: true });
    }
    return actions;
  });

  readonly bulkPositionReason = signal<'Promotion' | 'Transfer' | null>(null);
  readonly bulkEmploymentTypeOpen = signal(false);
  readonly bulkOffboardOpen = signal(false);
  readonly rowOffboard = signal<EmployeeListItemResponse | null>(null);
  readonly bulkResult = signal<{ title: string; result: BulkEmployeeActionResponse } | null>(null);
  readonly resultNames = computed(
    () => new Map([...this.rowCache().values()].map((r) => [r.id, r.fullName] as const)),
  );
  readonly rowPositionChange = signal<{
    employee: EmployeeListItemResponse;
    reason: 'Promotion' | 'Transfer';
  } | null>(null);

  readonly rowMenuItems = (employee: EmployeeListItemResponse): MenuItem[] => {
    const own = employee.id === this.authStore.employeeId();
    const terminal = TERMINAL_STATUSES.includes(employee.status.toLowerCase());
    const invitationBlocked =
      employee.invitationStatus === 'pending' || employee.invitationStatus === 'expired';
    const items: MenuItem[] = [];
    if (this.canWrite() && !own && !terminal && !invitationBlocked && employee.legalEntityId) {
      items.push({ id: 'promote', label: 'Promote' }, { id: 'transfer', label: 'Transfer' });
    }
    if (this.canOffboard() && !own && !terminal) {
      items.push({
        id: 'offboard',
        label: 'Offboard',
        danger: true,
        dividerBefore: items.length > 0,
      });
    }
    return items;
  };

  toggleSearch(): void {
    this.searchExpanded.update((v) => !v);
    if (!this.searchExpanded()) {
      this.onSearchInput('');
    }
  }

  private searchDebounceHandle: ReturnType<typeof setTimeout> | null = null;

  readonly isAddEmployeeModalOpen = signal(false);
  private lastLoadedListKey: string | null = null;
  readonly activeDraftId = signal<string | null>(null);

  constructor() {
    const initialParams = this.route.snapshot.queryParamMap;
    this.searchTerm.set(initialParams.get('search') ?? '');

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const state = parseEmployeeListState(params);
      const scope = selectionScopeKey(state);
      if (scope !== this.lastSelectionScope) {
        this.selection.clear();
        this.lastSelectionScope = scope;
      }
      this.listState.set(state);
      // Opening/closing Add Employee only toggles ?addEmployee / ?draftId - that must not re-fetch the
      // list; re-load only when the filters, search, sort or page actually change.
      const listParams = toEmployeeListParams(state);
      const listKey = JSON.stringify(listParams);
      if (listKey !== this.lastLoadedListKey) {
        this.lastLoadedListKey = listKey;
        this.store.loadEmployees(listParams);
      }
      if (
        (params.get('addEmployee') === 'true' || params.has('draftId')) &&
        this.canAddEmployee()
      ) {
        this.activeDraftId.set(params.get('draftId'));
        this.isAddEmployeeModalOpen.set(true);
      }
    });

    effect(() => {
      const rows = this.store.employees();
      untracked(() =>
        this.rowCache.update((cache) => {
          const next = new Map(cache);
          for (const row of rows) next.set(row.id, row);
          return next;
        }),
      );
    });
  }

  /** Plain click opens the modal in place; Ctrl/Cmd/Shift/middle-click keeps the link's open-in-new-tab behaviour. */
  onAddEmployeeClick(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    this.openAddEmployeeModal();
  }

  openAddEmployeeModal(draftId?: string): void {
    this.activeDraftId.set(draftId ?? null);
    this.isAddEmployeeModalOpen.set(true);
  }

  closeAddEmployeeModal(): void {
    this.isAddEmployeeModalOpen.set(false);
    this.activeDraftId.set(null);
    if (
      this.route.snapshot.queryParamMap.has('addEmployee') ||
      this.route.snapshot.queryParamMap.has('draftId')
    ) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { addEmployee: null, draftId: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  onEmployeeSaved(_result: { finalized: boolean; draftId?: string }): void {
    this.closeAddEmployeeModal();
    this.loadEmployees();
    void this.draftsStore.load();
  }

  onSearchInput(value: string): void {
    this.searchTerm.set(value);
    if (this.searchDebounceHandle) {
      clearTimeout(this.searchDebounceHandle);
    }
    this.searchDebounceHandle = setTimeout(() => {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { search: value || null, page: 1 },
        queryParamsHandling: 'merge',
      });
    }, SEARCH_DEBOUNCE_MS);
  }

  goToEmployeesPage(page: number): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }

  loadEmployees(): void {
    this.store.loadEmployees(toEmployeeListParams(this.listState()));
  }

  private navigate(queryParams: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  onSortChanged(event: { sortBy: EmployeeSortKey; sortDir: SortDirection }): void {
    this.navigate({ sortBy: event.sortBy, sortDir: event.sortDir, page: 1 });
  }

  onHeaderFilterChanged(change: { key: string; values: string[] }): void {
    const current = this.listState().filters;
    switch (change.key) {
      case 'department':
        this.onFiltersApplied({ ...current, departmentIds: change.values });
        break;
      case 'position':
        this.onFiltersApplied({ ...current, positionIds: change.values });
        break;
      case 'employmentType':
        this.onFiltersApplied({ ...current, employmentTypes: change.values });
        break;
      case 'reportingManager':
        this.onFiltersApplied({ ...current, managerIds: change.values });
        break;
    }
  }

  onFiltersApplied(filters: EmployeeListFilters): void {
    this.navigate({ ...filtersToQueryParams(filters), page: 1 });
  }

  onColumnsApplied(keys: string[]): void {
    // The picker only emits keys of EMPLOYEE_COLUMNS.
    const columns = keys as EmployeeColumnKey[];
    this.visibleColumnKeys.set(columns);
    saveEmployeeColumns(columns);
  }

  onBulkAction(actionId: string): void {
    switch (actionId) {
      case 'promote':
        this.bulkPositionReason.set('Promotion');
        break;
      case 'transfer':
        this.bulkPositionReason.set('Transfer');
        break;
      case 'employment-type':
        this.bulkEmploymentTypeOpen.set(true);
        break;
      case 'offboard':
        this.bulkOffboardOpen.set(true);
        break;
      case 'export':
        this.exportSelected();
        break;
    }
  }

  onBulkCompleted(title: string, result: BulkEmployeeActionResponse): void {
    this.bulkResult.set({ title, result });
    this.selection.clear();
    this.loadEmployees();
  }

  onRowAction(event: { employee: EmployeeListItemResponse; actionId: string }): void {
    if (event.actionId === 'offboard') {
      this.rowOffboard.set(event.employee);
      return;
    }
    this.rowPositionChange.set({
      employee: event.employee,
      reason: event.actionId === 'promote' ? 'Promotion' : 'Transfer',
    });
  }

  openOffboarding(employeeId: string): void {
    void this.router.navigate(['/people/offboarding', employeeId]);
  }

  private exportSelected(): void {
    const csv = toEmployeeCsv(this.selectedRows(), this.visibleColumns());
    downloadCsv(`employees-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }
}
