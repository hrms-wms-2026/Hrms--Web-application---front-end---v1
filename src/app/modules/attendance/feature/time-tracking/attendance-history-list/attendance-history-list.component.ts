import { buildFileUrl } from '../../../../../shared/data-access/file-api.service';
import { AvatarComponent } from '../../../../../shared/ui/avatar/avatar.component';
import { DateRangePickerComponent } from '../../../../../shared/ui/date-range-picker/date-range-picker.component';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableHeaderDirective,
} from '../../../../../shared/ui/data-table/data-table.component';
import { AttendanceEmptyStateComponent } from '../../../ui/attendance-empty-state/attendance-empty-state.component';
import { AttendanceErrorBannerComponent } from '../../../ui/attendance-error-banner/attendance-error-banner.component';
import { AttendanceListPagerComponent } from '../../../ui/attendance-list-pager/attendance-list-pager.component';
import { AttendanceHistoryRow } from '../../../models/time-tracking.model';
import {
  formatDate,
  formatDateTime,
  formatMinutes,
  statusLabel,
} from '../../../utils/attendance-formatters';

@Component({
  selector: 'app-attendance-history-list',
  standalone: true,
  imports: [
    AvatarComponent,
    DataTableHeaderDirective,
    DateRangePickerComponent,
    AttendanceEmptyStateComponent,
    AttendanceErrorBannerComponent,
    AttendanceListPagerComponent,
    DataTableComponent,
    DataTableCellDirective,
  ],
  templateUrl: './attendance-history-list.component.html',
  styleUrl: './attendance-history-list.component.css',
  host: { '[class.is-team]': 'team()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceHistoryListComponent {
  readonly rows = input<readonly AttendanceHistoryRow[]>([]);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly page = input(1);
  readonly pageSize = input(20);
  readonly totalCount = input(0);
  readonly displayTimezone = input<string>('UTC');
  readonly emptyMessage = input('No attendance records for this date range.');
  /** Team view: the people table of the Shifts page - each person with photo and department, and a ⊕ for the dates. */
  readonly team = input(false);
  /** The record open in the detail panel. */
  readonly activeRecordId = input<string | null>(null);
  /** Team view only: the dates shown, picked with the ⊕. */
  readonly rangeFrom = input('');
  readonly rangeTo = input('');
  readonly rangeMax = input('');
  readonly showStatusNotes = input(false);
  readonly retryDisabledMessage = input<string | null>(null);

  readonly pageChange = output<number>();
  readonly retryRequested = output<void>();
  readonly rangeChange = output<{ from: string; to: string }>();
  readonly rowSelected = output<AttendanceHistoryRow>();

  readonly emptyIconPaths = ['M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z'];

  protected readonly columns = computed<DataTableColumn[]>(() => [
    ...(this.team() ? [{ key: 'employee', label: 'Employee', width: '240px' }] : []),
    { key: 'date', label: 'Date' },
    { key: 'clockIn', label: 'Clock in' },
    { key: 'clockOut', label: 'Clock out' },
    { key: 'break', label: 'Break' },
    { key: 'status', label: 'Status' },
    ...(this.team()
      ? [
          {
            key: 'dates',
            label: 'Choose dates',
            width: '58px',
            interactive: true,
            align: 'end' as const,
          },
        ]
      : []),
  ]);
  protected readonly trackByRecord = (row: AttendanceHistoryRow): string => row.attendanceRecordId;
  /** Only rows with viewable details get the shared table's clickable (pointer + hover) styling. */
  protected readonly rowClass = (row: AttendanceHistoryRow): string =>
    row.canViewDetails ? 'data-table__row--clickable' : '';

  readonly formatDate = formatDate;
  readonly formatDateTime = formatDateTime;
  readonly formatMinutes = formatMinutes;
  readonly statusLabel = statusLabel;

  protected avatar(row: AttendanceHistoryRow): string | null {
    return row.employee?.avatarFileId ? buildFileUrl(row.employee.avatarFileId) : null;
  }

  employeeLabel(row: AttendanceHistoryRow): string {
    return row.employee?.displayName ?? 'Current employee';
  }

  scheduledLabel(row: AttendanceHistoryRow): string {
    if (row.scheduledStartTime && row.scheduledEndTime)
      return `${row.scheduledStartTime} – ${row.scheduledEndTime}`;
    if (row.scheduledStartTime) return row.scheduledStartTime;
    if (row.scheduledEndTime) return row.scheduledEndTime;
    return 'Not scheduled';
  }

  hasBreakOverage(value: number | null | undefined, isOverBreakAllowance = false): boolean {
    return isOverBreakAllowance || (value ?? 0) > 0;
  }

  breakOverageHistoryLabel(value: number | null | undefined): string {
    return `Break exceeded by ${Math.max(0, value ?? 0)} min`;
  }

  selectRow(row: AttendanceHistoryRow): void {
    if (row.canViewDetails) {
      this.rowSelected.emit(row);
    }
  }
}
