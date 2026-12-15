import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DateRangePickerComponent } from '../../../../shared/ui/date-range-picker/date-range-picker.component';
import {
  PersonPickerDialogComponent,
  PersonPickerOption,
  PersonSearch,
} from '../../../../shared/ui/person-picker-dialog/person-picker-dialog.component';
import { ProjectApiService } from '../../data-access/project-api.service';
import {
  AssetUploadListComponent,
  AssetRowView,
} from '../asset-upload-list/asset-upload-list.component';
import { ProjectDetailStore } from '../../state/project-detail.store';
import { EmployeeDirectoryStore } from '../../state/employee-directory.store';
import { ObjectiveDetail } from '../../models/milestone.model';
import { CreateObjectiveRequestDto, EditObjectiveRequestDto } from '../../models/dto/milestone.dto';
import { MonitorWarningDto } from '../../models/dto/monitor.dto';
import { ProjectMonitorApiService } from '../../data-access/project-monitor-api.service';
import { MonitorWarningCalloutComponent } from '../monitor-warning-callout/monitor-warning-callout.component';
import { TEXT_LIMITS } from '../../../../shared/constants/text-limits';
import { FieldIconComponent } from '../../../../shared/ui/field-icon/field-icon.component';

function formatLimitDate(value: string): string {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

/** How long the form waits after the last change before asking the monitor for warnings. */
export const MONITOR_CHECK_DEBOUNCE_MS = 400;

interface SelectedMember {
  employeeId: string;
  isOwner: boolean;
}

@Component({
  selector: 'app-sub-module-form',
  standalone: true,
  imports: [
    ModalComponent,
    InputComponent,
    ButtonComponent,
    DateRangePickerComponent,
    PersonPickerDialogComponent,
    AssetUploadListComponent,
    MonitorWarningCalloutComponent,
    FieldIconComponent,
  ],
  template: `
    <app-modal
      [open]="open()"
      [title]="mode() === 'edit' ? 'Milestone settings' : 'Create sub Milestone'"
      [subtitle]="
        mode() === 'edit'
          ? 'Update the details, dates and assets of this milestone.'
          : 'Add a sub milestone under the selected milestone.'
      "
      icon="flag"
      size="lg"
      panelClass="sub-module-form-panel"
      (closed)="closed.emit()"
    >
      <div class="flex flex-col gap-3">
        <span data-testid="title-field">
          <app-input
            label="Title"
            [required]="true"
            placeholder="Enter milestone title"
            [value]="title()"
            [error]="errors()['title']"
            (valueChange)="title.set($event)"
          />
        </span>
        <span data-testid="description-field">
          <app-input
            label="Description"
            [multiline]="true"
            [rows]="2"
            placeholder="Enter a brief description (optional)"
            [maxlength]="limits.subModuleDescription"
            [value]="description()"
            (valueChange)="description.set($event)"
          />
        </span>
        <div class="sub-module-form__row grid grid-cols-1 gap-3">
          <span data-testid="date-range-field" class="flex min-w-0 flex-col gap-1.5">
            <label class="ui-field-label" for="sub-module-date-range"
              >Date range<span class="ui-field-required" aria-hidden="true">*</span></label
            >
            <app-date-range-picker
              appearance="field"
              triggerId="sub-module-date-range"
              [from]="startDate()"
              [to]="endDate()"
              [minDate]="minDate()"
              [maxDate]="maxDate()"
              (rangeChange)="onRangeChange($event)"
            />
            @if (errors()['startDate'] || errors()['endDate']) {
              <p class="ui-field-error">{{ errors()['startDate'] || errors()['endDate'] }}</p>
            } @else if (allowedRangeLabel()) {
              <p class="ui-field-hint" data-testid="date-range-limit">
                Within {{ allowedRangeLabel() }}
              </p>
            }
          </span>
          <span data-testid="allocated-hours-field">
            <app-input
              label="Allocated hours"
              type="number"
              icon="clock"
              [value]="allocatedHoursDisplay()"
              [error]="errors()['allocatedHours']"
              (valueChange)="onAllocatedHoursChange($event)"
            />
          </span>
        </div>

        @if (mode() === 'edit') {
          <span data-testid="achieved-field" class="flex items-center gap-2">
            <input
              type="checkbox"
              id="sub-module-achieved-toggle"
              [checked]="achieved()"
              [disabled]="isDefault()"
              (change)="onAchievedChange($event)"
            />
            <label for="sub-module-achieved-toggle" class="text-sm text-[var(--color-text-primary)]"
              >Achieved</label
            >
            @if (isDefault()) {
              <span class="text-xs text-[var(--color-text-secondary)]"
                >(Achieve the project instead — the Default Milestone follows the project's own
                achieved state)</span
              >
            }
          </span>
        }

        @if (mode() === 'create') {
          <div data-testid="members-section" class="flex flex-col gap-1.5">
            <label class="ui-field-label" for="sub-module-add-members">Members</label>
            <span data-testid="add-member-button">
              <button
                id="sub-module-add-members"
                type="button"
                class="ui-field sub-module-form__picker"
                (click)="memberPickerOpen.set(true)"
              >
                <span class="ui-field__addon" aria-hidden="true"
                  ><app-field-icon name="users"
                /></span>
                <span class="sub-module-form__picker-label">{{
                  members().length
                    ? members().length +
                      (members().length === 1 ? ' member added' : ' members added') +
                      ' · Add more'
                    : 'Add members'
                }}</span>
                <svg
                  class="sub-module-form__picker-chevron"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </span>
            @for (member of members(); track member.employeeId) {
              <div
                data-testid="member-row"
                [attr.data-employee-id]="member.employeeId"
                class="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] px-2.5 py-2"
              >
                <span class="text-xs font-medium text-[var(--color-text-primary)]">{{
                  directory.get(member.employeeId)?.name ?? 'Unknown employee'
                }}</span>
                <div class="flex items-center gap-1">
                  @if (member.isOwner) {
                    <span
                      data-testid="owner-badge"
                      class="rounded-full bg-[var(--color-accent)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]"
                      >Owner invite pending</span
                    >
                  } @else {
                    <span
                      role="presentation"
                      data-testid="make-owner-button"
                      (click)="onSetOwner(member.employeeId)"
                    >
                      <app-button variant="secondary" size="sm">Invite as owner</app-button>
                    </span>
                  }
                  <span
                    role="presentation"
                    data-testid="remove-member-button"
                    (click)="onMemberRemove(member.employeeId)"
                  >
                    <app-button variant="secondary" size="sm">Remove</app-button>
                  </span>
                </div>
              </div>
            }
          </div>
          <!-- class="contents": the closed picker and an empty warning list take no gap in the form column. -->
          <app-person-picker-dialog
            class="contents"
            [open]="memberPickerOpen()"
            title="Add members"
            [search]="memberSearch"
            [disabledPeople]="pickedMembers()"
            (confirmed)="onMembersPicked($event)"
            (closed)="memberPickerOpen.set(false)"
          />
        }

        <div data-testid="assets-section" class="flex flex-col gap-1.5">
          <span class="ui-field-label">Assets</span>
          <app-asset-upload-list
            [rows]="assetRows()"
            [disabled]="submitting()"
            (filesPicked)="onAssetFilesPicked($event)"
            (removeRequested)="onAssetRemove($event)"
            (retryRequested)="onAssetRetry($event)"
          />
        </div>

        <app-monitor-warning-callout class="contents" [warnings]="capacityWarnings()" />

        @if (errorMessage()) {
          <p class="text-sm text-[var(--color-danger-text)]" role="alert">{{ errorMessage() }}</p>
        }

        <div class="sub-module-form__actions mt-1 flex justify-end gap-2">
          <span data-testid="cancel-button">
            <app-button variant="secondary" [disabled]="submitting()" (pressed)="closed.emit()"
              >Cancel</app-button
            >
          </span>
          <span data-testid="submit-button">
            <app-button variant="primary" [loading]="submitting()" (pressed)="submit()">
              <svg
                class="sub-module-form__check"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
              {{ mode() === 'edit' ? 'Save changes' : 'Create' }}
            </app-button>
          </span>
        </div>
      </div>
    </app-modal>
  `,
  styles: [
    `
      /* Scoped rather than Tailwind arbitrary values, which would grow the global stylesheet. */
      /* Taller than the modal's 85vh default so the whole form shows without scrolling. */
      ::ng-deep .sub-module-form-panel.sub-module-form-panel.modal-dialog--constrained {
        max-height: calc(100vh - 2rem);
      }
      @media (min-width: 640px) {
        .sub-module-form__row {
          grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
        }
      }
      .sub-module-form__actions ::ng-deep app-button > button {
        width: auto;
        height: 36px;
        min-width: 96px;
        padding: 0 16px;
        gap: 6px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 600;
      }
      /* Two-line description box (the field default is 5.5rem) so the whole form fits without scrolling. */
      [data-testid='description-field'] ::ng-deep .ui-field--multiline {
        min-height: 4.25rem;
      }
      .sub-module-form__picker {
        display: flex;
        align-items: center;
        gap: 0.625rem;
        padding-right: 0.75rem;
        text-align: left;
        cursor: pointer;
      }
      .sub-module-form__picker-label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--color-text-secondary);
      }
      .sub-module-form__picker-chevron {
        flex-shrink: 0;
        color: var(--color-text-secondary);
      }
    `,
  ],
})
export class SubModuleFormComponent {
  readonly limits = TEXT_LIMITS;
  private readonly store = inject(ProjectDetailStore);
  private readonly monitorApi = inject(ProjectMonitorApiService);
  private readonly projectApi = inject(ProjectApiService);
  /** Everyone in the company (as for projects), not the caller's relationship-scoped directory page. */
  protected readonly memberSearch: PersonSearch = (text) =>
    this.projectApi.searchMemberCandidates(text);
  protected readonly directory = inject(EmployeeDirectoryStore);

  mode = input<'create' | 'edit'>('create');
  open = input(false);
  parentObjectiveId = input('');
  /** The parent milestone's dates (the project root's for a top-level milestone): the range must stay inside them. */
  minDate = input('');
  maxDate = input('');

  /** "Feb 9, 2026 – Mar 23, 2027", or '' when there is no parent limit. */
  protected readonly allowedRangeLabel = computed(() => {
    const min = this.minDate();
    const max = this.maxDate();
    if (!min && !max) return '';
    if (min && max) return `${formatLimitDate(min)} – ${formatLimitDate(max)}`;
    return min ? `from ${formatLimitDate(min)}` : `until ${formatLimitDate(max)}`;
  });
  /** Enables the live capacity check (advisory only - it never blocks saving). */
  projectId = input('');
  initialValue = input<ObjectiveDetail | null>(null);
  submitting = input(false);
  errorMessage = input('');

  created = output<{ payload: CreateObjectiveRequestDto; assetFiles: readonly File[] }>();
  saved = output<{
    fields: EditObjectiveRequestDto;
    achievedChanged: boolean;
    achieved: boolean;
  }>();
  closed = output<void>();

  title = signal('');
  description = signal('');
  startDate = signal('');
  endDate = signal('');
  allocatedHours = signal(0);
  achieved = signal(false);
  isDefault = signal(false);
  errors = signal<Record<string, string>>({});

  members = signal<SelectedMember[]>([]);
  memberPickerOpen = signal(false);

  assetRows = signal<AssetRowView[]>([]);
  private pendingFiles = new Map<string, File>();
  private nextLocalId = 0;
  // Ids of already-uploaded assets whose delete call failed server-side and is
  // now showing as an error row. Tracked separately from pendingFiles (which
  // only ever holds local upload files) so onAssetRemove/onAssetRetry can tell
  // a failed-delete row apart from a failed-upload row and dispatch the right
  // retry action instead of silently dropping the row.
  private failedDeleteIds = new Set<string>();

  /** Project monitor warnings for the current dates/hours/members, e.g. "more hours than the team can produce". */
  readonly capacityWarnings = signal<readonly MonitorWarningDto[]>([]);
  private capacityCheckTimer: ReturnType<typeof setTimeout> | null = null;
  private capacityCheckVersion = 0;

  constructor() {
    effect(() => {
      this.open();
      const value = this.initialValue();
      if (this.mode() === 'edit' && value) {
        this.title.set(value.title);
        this.description.set(value.description ?? '');
        this.startDate.set(value.startDate);
        this.endDate.set(value.endDate);
        this.allocatedHours.set(value.allocatedHours);
        this.achieved.set(value.isAchieved ?? false);
        this.isDefault.set(value.isDefault);
        this.assetRows.set(
          (value.assets ?? []).map((a) => ({
            id: a.id,
            fileName: a.fileName,
            sizeBytes: a.sizeBytes,
            status: 'uploaded' as const,
          })),
        );
      } else if (this.mode() === 'create') {
        this.title.set('');
        this.description.set('');
        this.startDate.set('');
        this.endDate.set('');
        this.allocatedHours.set(0);
        this.achieved.set(false);
        this.isDefault.set(false);
        this.assetRows.set([]);
        this.members.set([]);
      }
      this.pendingFiles.clear();
      this.failedDeleteIds.clear();
      this.errors.set({});
    });

    // Live capacity check: re-run (debounced) whenever the planning inputs change.
    effect(() => {
      const projectId = this.projectId();
      const request = {
        moduleId: this.mode() === 'edit' ? (this.initialValue()?.id ?? null) : null,
        startDate: this.startDate(),
        endDate: this.endDate(),
        allocatedHours: this.allocatedHours(),
        memberEmployeeIds: this.members().map((member) => member.employeeId),
      };
      const open = this.open();
      untracked(() => this.scheduleCapacityCheck(open ? projectId : '', request));
    });
    inject(DestroyRef).onDestroy(() => this.clearCapacityTimer());
  }

  private scheduleCapacityCheck(
    projectId: string,
    request: {
      moduleId: string | null;
      startDate: string;
      endDate: string;
      allocatedHours: number;
      memberEmployeeIds: string[];
    },
  ): void {
    this.clearCapacityTimer();
    const version = ++this.capacityCheckVersion;
    if (
      !projectId ||
      !request.startDate ||
      !request.endDate ||
      request.endDate < request.startDate ||
      !(request.allocatedHours > 0)
    ) {
      this.capacityWarnings.set([]);
      return;
    }
    this.capacityCheckTimer = setTimeout(async () => {
      try {
        const result = await firstValueFrom(this.monitorApi.checkModule(projectId, request));
        if (version === this.capacityCheckVersion) this.capacityWarnings.set(result.warnings ?? []);
      } catch {
        // Advisory only: if the check fails, just show no warning.
        if (version === this.capacityCheckVersion) this.capacityWarnings.set([]);
      }
    }, MONITOR_CHECK_DEBOUNCE_MS);
  }

  private clearCapacityTimer(): void {
    if (this.capacityCheckTimer !== null) clearTimeout(this.capacityCheckTimer);
    this.capacityCheckTimer = null;
  }

  allocatedHoursDisplay(): string {
    return String(this.allocatedHours());
  }

  onAllocatedHoursChange(value: string): void {
    this.allocatedHours.set(value === '' ? 0 : Number(value));
  }

  onAchievedChange(event: Event): void {
    this.achieved.set((event.target as HTMLInputElement).checked);
  }

  onRangeChange(range: { from: string; to: string }): void {
    this.startDate.set(range.from);
    this.endDate.set(range.to);
  }

  /** Members already picked: listed as added in the picker. */
  protected readonly pickedMembers = computed<PersonPickerOption[]>(() =>
    this.members().map((m) => ({
      id: m.employeeId,
      name: this.directory.get(m.employeeId)?.name ?? 'Employee',
    })),
  );

  onMembersPicked(employeeIds: string[]): void {
    this.memberPickerOpen.set(false);
    const fresh = employeeIds.filter((id) => !this.members().some((m) => m.employeeId === id));
    if (fresh.length === 0) return;
    this.members.update((list) => [
      ...list,
      ...fresh.map((employeeId) => ({ employeeId, isOwner: false })),
    ]);
    void this.directory.ensureLoaded(fresh);
  }

  onMemberRemove(employeeId: string): void {
    this.members.update((list) => list.filter((m) => m.employeeId !== employeeId));
  }

  onSetOwner(employeeId: string): void {
    // Sets headEmployeeId on submit, which the backend treats as a pending leader
    // invitation, not immediate headship (CreateObjectiveCommandHandler) — the
    // creator stays head until that invite is accepted.
    this.members.update((list) =>
      list.map((m) => ({ ...m, isOwner: m.employeeId === employeeId })),
    );
  }

  onAssetFilesPicked(files: File[]): void {
    for (const file of files) {
      const id = `local-${this.nextLocalId++}`;
      this.pendingFiles.set(id, file);
      if (this.mode() === 'edit') {
        this.assetRows.update((rows) => [
          ...rows,
          { id, fileName: file.name, sizeBytes: file.size, status: 'uploading' },
        ]);
        void this.uploadEditModeAsset(id, file);
      } else {
        this.assetRows.update((rows) => [
          ...rows,
          { id, fileName: file.name, sizeBytes: file.size, status: 'staged' },
        ]);
      }
    }
  }

  onAssetRetry(id: string): void {
    if (this.failedDeleteIds.has(id)) {
      // This error row came from a failed delete, not a failed upload - the
      // shared Retry button (rendered by AssetUploadListComponent for any
      // status === 'error' row) needs to re-attempt the delete, not an upload
      // pendingFiles has no entry for.
      this.onAssetRemove(id);
      return;
    }
    const file = this.pendingFiles.get(id);
    if (!file) return;
    this.assetRows.update((rows) =>
      rows.map((row) =>
        row.id === id ? { ...row, status: 'uploading' as const, errorMessage: undefined } : row,
      ),
    );
    void this.uploadEditModeAsset(id, file);
  }

  onAssetRemove(id: string): void {
    const objectiveId = this.initialValue()?.id;
    const row = this.assetRows().find((r) => r.id === id);
    const isDeleteRetry = this.failedDeleteIds.has(id);

    if (
      this.mode() === 'edit' &&
      objectiveId &&
      row &&
      (row.status === 'uploaded' || isDeleteRetry)
    ) {
      this.failedDeleteIds.delete(id);
      this.pendingFiles.delete(id);
      this.assetRows.update((rows) => rows.filter((r) => r.id !== id));
      void this.deleteEditModeAsset(objectiveId, id, row);
      return;
    }

    this.failedDeleteIds.delete(id);
    this.pendingFiles.delete(id);
    this.assetRows.update((rows) => rows.filter((r) => r.id !== id));
  }

  private async deleteEditModeAsset(
    objectiveId: string,
    id: string,
    row: AssetRowView,
  ): Promise<void> {
    const result = await this.store.deleteMilestoneAsset(objectiveId, id);
    if (!result.success) {
      // Deletion failed server-side — put the row back and mark it as a
      // pending delete-retry (rather than a pending upload-retry) so the
      // next Remove or Retry click on this row re-attempts the delete
      // instead of just filtering the row out of the local list while it
      // stays attached server-side. The store already ran extractError, so
      // its milestoneActionError carries the real server detail.
      const message =
        this.store.milestoneActionError() ?? 'Failed to remove file. Click Remove to try again.';
      this.failedDeleteIds.add(id);
      this.assetRows.update((rows) => [
        ...rows,
        { ...row, status: 'error' as const, errorMessage: message },
      ]);
    }
  }

  private async uploadEditModeAsset(localId: string, file: File): Promise<void> {
    const objectiveId = this.initialValue()?.id;
    if (!objectiveId) return;
    const result = await this.store.uploadMilestoneAsset(objectiveId, file);
    if (result.success && result.asset) {
      this.pendingFiles.delete(localId);
      const asset = result.asset;
      this.assetRows.update((rows) =>
        rows.map((row) =>
          row.id === localId
            ? {
                id: asset.id,
                fileName: asset.fileName,
                sizeBytes: asset.sizeBytes,
                status: 'uploaded' as const,
              }
            : row,
        ),
      );
    } else {
      const message = this.store.milestoneActionError() ?? 'Upload failed.';
      this.assetRows.update((rows) =>
        rows.map((row) =>
          row.id === localId ? { ...row, status: 'error' as const, errorMessage: message } : row,
        ),
      );
    }
  }

  submit(): void {
    const errors: Record<string, string> = {};
    if (!this.title().trim()) errors['title'] = 'Title is required.';
    if (!this.startDate()) errors['startDate'] = 'Start date is required.';
    if (!this.endDate()) errors['endDate'] = 'End date is required.';
    else if (this.startDate() && this.endDate() < this.startDate())
      errors['endDate'] = 'End date cannot be before the start date.';
    const outsideParent =
      (this.minDate() && this.startDate() && this.startDate() < this.minDate()) ||
      (this.maxDate() && this.endDate() && this.endDate() > this.maxDate());
    if (outsideParent && !errors['startDate'] && !errors['endDate'])
      errors['startDate'] =
        `Dates must be within the parent milestone (${this.allowedRangeLabel()}).`;
    if (this.allocatedHours() < 0) errors['allocatedHours'] = 'Allocated hours cannot be negative.';

    this.errors.set(errors);
    if (Object.keys(errors).length > 0) return;

    if (this.mode() === 'create') {
      const owner = this.members().find((m) => m.isOwner);
      const others = this.members().filter((m) => !m.isOwner);
      const assetFiles = this.assetRows()
        .filter((row) => row.status === 'staged')
        .map((row) => this.pendingFiles.get(row.id))
        .filter((file): file is File => file !== undefined);

      this.created.emit({
        payload: {
          parentObjectiveId: this.parentObjectiveId(),
          title: this.title(),
          description: this.description() || null,
          startDate: this.startDate(),
          endDate: this.endDate(),
          allocatedHours: this.allocatedHours(),
          headEmployeeId: owner ? owner.employeeId : null,
          memberInvitations: others.map((m) => ({
            employeeId: m.employeeId,
            type: 'member' as const,
          })),
        },
        assetFiles,
      });
      return;
    }

    const initial = this.initialValue();
    this.saved.emit({
      fields: {
        title: this.title(),
        description: this.description(),
        startDate: this.startDate(),
        endDate: this.endDate(),
        allocatedHours: this.allocatedHours(),
      },
      achievedChanged: initial !== null && this.achieved() !== (initial?.isAchieved ?? false),
      achieved: this.achieved(),
    });
  }
}
