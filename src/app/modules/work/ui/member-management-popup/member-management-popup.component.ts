import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { AvatarComponent } from '../../../../shared/ui/avatar/avatar.component';
import { PersonPickerDialogComponent, PersonPickerOption, PersonSearch } from '../../../../shared/ui/person-picker-dialog/person-picker-dialog.component';
import { ObjectiveMemberItemDto } from '../../models/dto/objective-invitation.dto';
import { FileApiService } from '../../../../shared/data-access/file-api.service';
import { ProjectApiService } from '../../data-access/project-api.service';

export interface ProjectMemberPopupItem {
  id: string;
  name: string;
  avatarFileId: string | null;
}

@Component({
  selector: 'app-member-management-popup',
  standalone: true,
  imports: [ModalComponent, ButtonComponent, AvatarComponent, PersonPickerDialogComponent],
  template: `
    <!-- One popup at a time: while picking people the shared picker takes this popup's place, then the list comes back. -->
    <app-modal [open]="open() && pickerOpen() === null" [title]="modalTitle()" (closed)="closed.emit()">
      @if (scope() === 'project') {
        <div class="flex flex-col gap-2">
          @if (canManage()) {
            <span data-testid="add-member-button">
              <app-button variant="secondary" size="sm" (pressed)="pickerOpen.set('member')">+ Add member</app-button>
            </span>
          }
          @for (member of projectMembers(); track member.id) {
            <div data-testid="member-row" class="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-2.5 py-2">
              <app-avatar [avatarUrl]="member.avatarFileId ? fileApi.getFileUrl(member.avatarFileId) : null" [userName]="member.name" size="sm" />
              <span class="text-xs font-medium text-[var(--color-text-primary)]">{{ member.name }}</span>
            </div>
          }
        </div>
      } @else {
        <div class="flex flex-col gap-2">
          @if (loading()) {
            <p data-testid="members-loading">Loading members…</p>
          }
          @if (canManage()) {
            <span role="presentation" data-testid="add-member-button" (click)="pickerOpen.set('member')">
              <app-button variant="secondary" size="sm">+ Add member</app-button>
            </span>
          }
          @for (member of objectiveMembers(); track member.employeeId) {
            <div
              data-testid="member-row"
              [attr.data-employee-id]="member.employeeId"
              class="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] px-2.5 py-2"
            >
              <div class="flex items-center gap-2">
                <app-avatar [avatarUrl]="member.avatarFileId ? fileApi.getFileUrl(member.avatarFileId) : null" [userName]="member.name" size="sm" />
                <span class="text-xs font-medium text-[var(--color-text-primary)]">{{ member.name ?? 'Unknown employee' }}</span>
                @if (member.isHead) {
                  <span data-testid="leader-badge" class="rounded-full bg-[var(--color-accent)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]">Leader</span>
                }
                @if (member.pending) {
                  <span data-testid="pending-tag" class="rounded-full bg-[var(--color-warning-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-warning-text)] dark:bg-[var(--color-warning)]/40 dark:text-[var(--color-warning-text)]">Request pending</span>
                }
              </div>
              @if (canManage() && !member.pending && !member.isHead) {
                <div class="flex items-center gap-1">
                  <span role="presentation" data-testid="remove-button" (click)="removeRequested.emit(member.employeeId)">
                    <app-button variant="secondary" size="sm">Remove</app-button>
                  </span>
                  <span role="presentation" data-testid="transfer-button" (click)="pickerOpen.set('leader')">
                    <app-button variant="secondary" size="sm">Make leader</app-button>
                  </span>
                </div>
              }
              @if (member.pending && member.employeeId === currentEmployeeId()) {
                <div class="flex items-center gap-1">
                  <span role="presentation" data-testid="accept-invitation-button" (click)="invitationAcceptRequested.emit(member.invitationId!)">
                    <app-button variant="primary" size="sm">Accept</app-button>
                  </span>
                  <span role="presentation" data-testid="decline-invitation-button" (click)="invitationDeclineRequested.emit(member.invitationId!)">
                    <app-button variant="secondary" size="sm">Decline</app-button>
                  </span>
                </div>
              } @else if (canManage() && member.pending) {
                <span role="presentation" data-testid="remove-button" (click)="removeRequested.emit(member.employeeId)">
                  <app-button variant="secondary" size="sm">Cancel</app-button>
                </span>
              }
            </div>
          }
        </div>
      }
    </app-modal>

    <!-- Adding members (several at once) or choosing a new leader (one): the app's shared picker. -->
    <app-person-picker-dialog
      [open]="open() && pickerOpen() !== null"
      [title]="pickerOpen() === 'leader' ? 'Choose a new leader' : 'Add members'"
      [icon]="pickerOpen() === 'leader' ? 'user' : 'user-plus'"
      [multiple]="pickerOpen() === 'member'"
      [search]="scope() === 'project' && pickerOpen() === 'member' ? projectMemberSearch : null"
      [disabledPeople]="pickerOpen() === 'member' ? currentMembers() : []"
      (confirmed)="onPeoplePicked($event)"
      (closed)="pickerOpen.set(null)"
    />
  `
})
export class MemberManagementPopupComponent {
  protected readonly fileApi = inject(FileApiService);
  private readonly projectApi = inject(ProjectApiService);
  /** Adding to a project offers everyone who can join one, not the caller's own (relationship-scoped, 50-person) directory page. */
  protected readonly projectMemberSearch: PersonSearch = (text) => this.projectApi.searchMemberCandidates(text);

  scope = input<'project' | 'objective'>('project');
  open = input(false);
  objectiveName = input<string | null>(null);
  currentEmployeeId = input<string | null>(null);
  projectMembers = input<readonly ProjectMemberPopupItem[]>([]);
  objectiveMembers = input<readonly ObjectiveMemberItemDto[]>([]);
  loading = input(false);
  canManage = input(false);

  addRequested = output<string>();
  removeRequested = output<string>();
  transferRequested = output<string>();
  invitationAcceptRequested = output<string>();
  invitationDeclineRequested = output<string>();
  closed = output<void>();

  protected readonly pickerOpen = signal<'member' | 'leader' | null>(null);
  protected readonly modalTitle = computed(() => {
    const name = this.objectiveName();
    return name ? `Members — ${name}` : 'Members';
  });

  constructor() {
    // Always land back on the member list, not wherever the picker was left when last closed.
    effect(() => {
      if (this.open()) this.pickerOpen.set(null);
    });
  }

  /** Who is in already: listed as added when adding members. */
  protected readonly currentMembers = computed<PersonPickerOption[]>(() => this.scope() === 'project'
    ? this.projectMembers().map((m) => ({ id: m.id, name: m.name, avatarFileId: m.avatarFileId }))
    : this.objectiveMembers().map((m) => ({ id: m.employeeId, name: m.name ?? 'Unknown employee', avatarFileId: m.avatarFileId })));

  onPeoplePicked(employeeIds: string[]): void {
    const mode = this.pickerOpen();
    this.pickerOpen.set(null);
    if (mode === 'member') employeeIds.forEach((id) => this.addRequested.emit(id));
    else if (mode === 'leader' && employeeIds[0]) this.transferRequested.emit(employeeIds[0]);
  }
}
