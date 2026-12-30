/** Quiet Operations Desk: Screen 6's HR-wide filterable ledger, counts + status filter chips. */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { LoaderComponent } from '../../../../shared/ui/loader/loader.component';
import { CommonModule } from '@angular/common';
import { onInboxChanged } from '../../../../core/realtime/on-inbox-changed';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { DateRangePickerComponent } from '../../../../shared/ui/date-range-picker/date-range-picker.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { SelectOption } from '../../../../shared/ui/select/select.component';
import {
  FilterBarComponent,
  FilterFieldConfig,
} from '../../../../shared/ui/filter-bar/filter-bar.component';
import {
  DataTableColumnFilters,
  DataTableFilterValues,
} from '../../../../shared/ui/data-table/data-table.component';
import { LeaveApprovalStore } from '../../state/leave-approval.store';
import { LeaveTypeStore } from '../../state/leave-type.store';
import { CancelLeaveRequestRequest } from '../../models/leave-request.model';
import { LeaveRequestAllListItemResponse } from '../../models/leave-approval.model';
import { LeaveCancelConfirmDialogComponent } from '../../../../shared/ui/leave-cancel-confirm-dialog/leave-cancel-confirm-dialog.component';
import { LeaveRequestAllTableComponent } from '../../ui/leave-request-all-table/leave-request-all-table.component';
import {
  decisionMessage,
  LeaveApprovalDecisionRequest,
  LeaveApprovalDetailSheetComponent,
} from '../../ui/leave-approval-detail-sheet/leave-approval-detail-sheet.component';

import { InformOthersDialogComponent } from '../../ui/inform-others-dialog/inform-others-dialog.component';
import { TimeOffSettingsTabsComponent } from '../../ui/time-off-settings-tabs/time-off-settings-tabs.component';
@Component({
  selector: 'app-requests-list',
  standalone: true,
  imports: [
    CommonModule,
    TimeOffSettingsTabsComponent,
    BreadcrumbHeaderComponent,
    LoaderComponent,
    DateRangePickerComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LeaveCancelConfirmDialogComponent,
    LeaveRequestAllTableComponent,
    LeaveApprovalDetailSheetComponent,
    InformOthersDialogComponent,
  ],
  templateUrl: './requests-list.component.html',
  styleUrls: ['../../ui/time-off-chrome.css', './requests-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestsListComponent {
  private readonly permissionService = inject(PermissionService);
  private readonly notificationService = inject(NotificationService);
  readonly store = inject(LeaveApprovalStore);
  readonly leaveTypeStore = inject(LeaveTypeStore);
  /** The ledger is org-wide, so the viewer is often not this request's approver: only offer
   *  Approve/Reject when the backend says it is the viewer's turn. */
  readonly canDecide = computed(
    () =>
      this.store.detail()?.canDecide === true &&
      this.permissionService.hasPermission('leave:approve'),
  );
  readonly detailOpen = signal(false);
  readonly cancelTarget = signal<LeaveRequestAllListItemResponse | null>(null);
  readonly leaveTypeOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'All time off types' },
    ...this.leaveTypeStore.items().map((type) => ({ value: type.id, label: type.name })),
  ]);

  private readonly statusOptions: SelectOption[] = [
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
  ];
  /** Leave type and status live in the shared Filters panel; the "All" option is each field's default. */
  readonly filterFields = computed<readonly FilterFieldConfig[]>(() => [
    {
      key: 'type',
      label: 'Time off type',
      icon: 'type',
      kind: 'single',
      options: this.leaveTypeOptions(),
      defaultValues: [''],
    },
    {
      key: 'status',
      label: 'Status',
      icon: 'status',
      kind: 'single',
      options: [{ value: '', label: 'All statuses' }, ...this.statusOptions],
      defaultValues: [''],
    },
  ]);
  readonly filterValues = computed<Record<string, readonly string[]>>(() => {
    const f = this.store.allFilter();
    return { type: [f.leaveTypeId ?? ''], status: [f.status ?? ''] };
  });

  constructor() {
    void this.store.loadAll();
    void this.leaveTypeStore.load();
    onInboxChanged(() => void this.store.refreshAfterChange(), 'leave');
  }

  /** The Type and Status column headers offer the same leave-type and status filters as the Filters panel. */
  readonly headerFilters = computed<DataTableColumnFilters>(() => ({
    type: { kind: 'single', options: this.leaveTypeOptions().filter((o) => o.value !== '') },
    status: { kind: 'single', options: this.statusOptions },
  }));
  readonly headerFilterValues = computed<DataTableFilterValues>(() => {
    const f = this.store.allFilter();
    return { type: f.leaveTypeId ? [f.leaveTypeId] : [], status: f.status ? [f.status] : [] };
  });
  /** A header filter that leaves no rows keeps the table (and its header) so it can be cleared there. */
  readonly hasHeaderFilter = computed(() =>
    Object.values(this.headerFilterValues()).some((v) => !!v?.length),
  );

  onHeaderFilterChanged(change: { key: string; values: string[] }): void {
    if (change.key === 'type') this.onLeaveTypeFilterChange(change.values[0] ?? '');
    if (change.key === 'status') this.setStatusFilter(change.values[0]);
  }

  setStatusFilter(status: string | undefined): void {
    this.store.setAllFilter({ ...this.store.allFilter(), status: status || undefined });
  }

  onLeaveTypeFilterChange(leaveTypeId: string): void {
    this.store.setAllFilter({ ...this.store.allFilter(), leaveTypeId: leaveTypeId || undefined });
  }

  onDateRangeChange(range: { from: string; to: string }): void {
    this.store.setAllFilter({
      ...this.store.allFilter(),
      fromDate: range.from || undefined,
      toDate: range.to || undefined,
    });
  }

  /** The approved request to tell others about, and whether the popup came by itself after approving it. */
  readonly informTarget = signal<{ requestId: string; afterApproval: boolean } | null>(null);

  onInformRequested(requestId: string): void {
    this.closeDetail();
    this.informTarget.set({ requestId, afterApproval: false });
  }

  onRowClicked(requestId: string): void {
    this.detailOpen.set(true);
    void this.store.loadDetail(requestId, 'ledger');
  }

  closeDetail(): void {
    this.detailOpen.set(false);
    this.store.clearDetail();
  }

  async onDecision(event: LeaveApprovalDecisionRequest): Promise<void> {
    const requestId = this.store.detail()?.requestId;
    if (!requestId) return;

    let result;
    if (event.kind === 'approve')
      result = await this.store.approve(requestId, { comment: event.comment });
    else if (event.kind === 'reject')
      result = await this.store.reject(requestId, { reason: event.reason });
    else if (event.kind === 'change-to-reject')
      result = await this.store.changeDecision(requestId, {
        decision: 'reject',
        comment: event.reason,
      });
    else
      result = await this.store.changeDecision(requestId, {
        decision: 'approve',
        comment: event.comment,
      });

    if (result) {
      this.notificationService.success(decisionMessage(event));
      this.closeDetail();
      if (result.canInformOthers) this.informTarget.set({ requestId, afterApproval: true });
    } else {
      this.notificationService.error(this.store.decideError() ?? 'Failed to record your decision.');
    }
  }

  onCancelRequested(row: LeaveRequestAllListItemResponse): void {
    this.cancelTarget.set(row);
  }

  closeCancelDialog(): void {
    this.cancelTarget.set(null);
  }

  async onConfirmCancel(payload: CancelLeaveRequestRequest): Promise<void> {
    const target = this.cancelTarget();
    if (!target) return;
    const result = await this.store.cancel(target.requestId, payload);
    if (result) {
      this.notificationService.success('Time off request cancelled.');
      this.closeCancelDialog();
    } else {
      this.notificationService.error(
        this.store.cancelDialogError() ?? 'Failed to cancel this request.',
      );
    }
  }
}
