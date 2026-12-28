import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../../core/services/error-handler.service';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../../shared/ui/data-table/data-table.component';
import { InboxApiService } from '../../../../inbox/data-access/inbox-api.service';
import { InboxItemDto } from '../../../../inbox/models/inbox.dto';
import { AttendanceEmptyStateComponent } from '../../../ui/attendance-empty-state/attendance-empty-state.component';
import { AttendanceErrorBannerComponent } from '../../../ui/attendance-error-banner/attendance-error-banner.component';
import { AttendanceListPagerComponent } from '../../../ui/attendance-list-pager/attendance-list-pager.component';

const PAGE_SIZE = 5;
const TYPE_LABELS: Record<string, string | undefined> = {
  correction: 'Attendance correction',
  work_mode_change: 'Work mode change',
  location_change: 'Work location change',
  device_change: 'Device change',
};

/** Team view: the attendance requests waiting for the viewer, longest waiting first. Each opens in the Inbox, where it is decided. */
@Component({
  selector: 'app-attendance-review-queue',
  imports: [
    AttendanceEmptyStateComponent,
    AttendanceErrorBannerComponent,
    AttendanceListPagerComponent,
    DataTableCellDirective,
    DataTableComponent,
    DatePipe,
    RouterLink,
  ],
  templateUrl: './review-queue.component.html',
  styleUrl: './review-queue.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceReviewQueueComponent {
  private readonly inbox = inject(InboxApiService);
  private readonly router = inject(Router);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly items = signal<readonly InboxItemDto[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'employee', label: 'Employee' },
    { key: 'type', label: 'Request' },
    { key: 'details', label: 'Details' },
    { key: 'requested', label: 'Requested' },
    { key: 'actions', label: 'Actions', hideLabel: true, interactive: true, align: 'end' },
  ];
  protected readonly emptyIconPaths = ['M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z'];
  protected readonly trackItem = (item: InboxItemDto): string => item.id;
  protected readonly rowTestId = (item: InboxItemDto): string => `review-request-${item.id}`;

  constructor() {
    void this.load(1);
  }

  protected async load(page: number): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(
        this.inbox.list({
          category: ['request'],
          source: ['attendance'],
          status: ['pending'],
          direction: ['received'],
          sort: 'oldest',
          page,
          pageSize: PAGE_SIZE,
        }),
      );
      this.items.set(result.items);
      this.total.set(result.total);
      this.page.set(page);
    } catch (error) {
      this.error.set(toSafeErrorMessage(error, 'Could not load the requests.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected typeLabel(item: InboxItemDto): string {
    return TYPE_LABELS[item.kind] ?? 'Attendance request';
  }

  protected link(item: InboxItemDto): string[] {
    return ['/inbox', item.source, item.kind, item.id];
  }

  protected open(item: InboxItemDto): void {
    void this.router.navigate(this.link(item));
  }
}
