import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { catchError, map, of } from 'rxjs';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { AvatarComponent } from '../../../../shared/ui/avatar/avatar.component';
import { ObjectiveMemberItemDto } from '../../models/dto/objective-invitation.dto';
import { FileApiService } from '../../../../shared/data-access/file-api.service';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { EmployeeListItemResponse } from '../../../people/models/employee.model';
import { ProjectApiService } from '../../data-access/project-api.service';
import {
  MemberSearchComponent,
  MemberSearchOption,
  MemberSearchSource,
} from './member-search.component';

export interface ProjectMemberPopupItem {
  id: string;
  name: string;
  avatarFileId: string | null;
}

/** One row of the left-hand list, the same shape for project and module members. */
interface MemberRow {
  id: string;
  name: string;
  avatarFileId: string | null;
  isHead: boolean;
  pending: boolean;
  inviteType: 'member' | 'leader' | null;
  invitationId: string | null;
  since: string | null;
}

type Confirming =
  | { kind: 'remove'; id: string; name: string }
  | { kind: 'transfer'; id: string; name: string }
  | null;

/**
 * The one members popup: the member list on the left (module owner first, selected by default), the selected
 * member's details and actions on the right, and a "+" that opens a search with a few suggestions to invite
 * people. Everything happens inside this single popup. The rules (direct for the parent's owner, an approval
 * request otherwise, invitations to the invitee's Inbox) live in the backend: this only emits the requests.
 */
@Component({
  selector: 'app-member-management-popup',
  standalone: true,
  imports: [ModalComponent, AvatarComponent, MemberSearchComponent, DatePipe],
  templateUrl: './member-management-popup.component.html',
  styleUrl: './member-management-popup.component.css',
})
export class MemberManagementPopupComponent {
  protected readonly fileApi = inject(FileApiService);
  private readonly people = inject(PeopleApiService);
  private readonly projectApi = inject(ProjectApiService);
  /**
   * Inviting (to a project or a milestone) and choosing a module's new owner offer everyone who can join a
   * project - including people above the caller - not the caller's own (relationship-scoped, capped) directory page.
   */
  protected readonly projectMemberSearch: MemberSearchSource = (text) =>
    this.projectApi.searchMemberCandidates(text).pipe(
      map((people) =>
        people.map((p) => ({
          id: p.id,
          name: p.name,
          avatarFileId: p.avatarFileId ?? null,
          detail: p.detail ?? '',
        })),
      ),
    );

  scope = input<'project' | 'objective'>('project');
  open = input(false);
  objectiveName = input<string | null>(null);
  currentEmployeeId = input<string | null>(null);
  projectMembers = input<readonly ProjectMemberPopupItem[]>([]);
  /** Project scope: the project lead's employee id, marked Owner and selected first. */
  ownerId = input<string | null>(null);
  objectiveMembers = input<readonly ObjectiveMemberItemDto[]>([]);
  loading = input(false);
  canManage = input(false);

  addRequested = output<string>();
  removeRequested = output<string>();
  transferRequested = output<string>();
  invitationAcceptRequested = output<string>();
  invitationDeclineRequested = output<string>();
  closed = output<void>();

  /** The "+" search box at the top of the list. */
  protected readonly inviteOpen = signal(false);
  /** Owner's "transfer to someone else" search in the details pane. */
  protected readonly transferSearchOpen = signal(false);
  protected readonly confirming = signal<Confirming>(null);
  /** Invites sent from this popup while it is open (until the list reloads with them as pending). */
  protected readonly invitedIds = signal<readonly string[]>([]);
  private readonly selectedId = signal<string | null>(null);
  /** Directory details per employee id; null = not visible to the caller (only the list's own data is shown). */
  private readonly details = signal<Record<string, EmployeeListItemResponse | null | undefined>>(
    {},
  );

  protected readonly modalTitle = computed(() => {
    const name = this.objectiveName();
    return name ? `Members — ${name}` : 'Members';
  });

  protected readonly rows = computed<MemberRow[]>(() => {
    if (this.scope() === 'project') {
      const ownerId = this.ownerId();
      return this.projectMembers()
        .map((m) => ({
          id: m.id,
          name: m.name,
          avatarFileId: m.avatarFileId,
          isHead: m.id === ownerId,
          pending: false,
          inviteType: null,
          invitationId: null,
          since: null,
        }))
        .sort((a, b) => Number(b.isHead) - Number(a.isHead) || a.name.localeCompare(b.name));
    }
    const rank = (m: ObjectiveMemberItemDto) => (m.isHead ? 0 : m.pending ? 2 : 1);
    return [...this.objectiveMembers()]
      .sort((a, b) => rank(a) - rank(b) || (a.name ?? '').localeCompare(b.name ?? ''))
      .map((m) => ({
        id: m.employeeId,
        name: m.name ?? 'Unknown employee',
        avatarFileId: m.avatarFileId ?? null,
        isHead: m.isHead,
        pending: m.pending,
        inviteType: m.inviteType ?? null,
        invitationId: m.invitationId ?? null,
        since: m.sinceOrInvitedAt ?? null,
      }));
  });

  protected readonly activeCount = computed(() => this.rows().filter((r) => !r.pending).length);
  protected readonly pendingCount = computed(() => this.rows().filter((r) => r.pending).length);
  protected readonly subtitle = computed(() => {
    const active = this.activeCount();
    const pending = this.pendingCount();
    const base = `${active} ${active === 1 ? 'member' : 'members'}`;
    return pending ? `${base} · ${pending} pending` : base;
  });

  /** Everyone already in or invited: still listed in the invite search, with their status instead of Invite. */
  protected readonly memberStatus = computed<Record<string, string>>(() =>
    Object.fromEntries(
      this.rows().map((r) => [r.id, r.pending ? 'Pending' : r.isHead ? 'Owner' : 'Member']),
    ),
  );

  protected readonly selected = computed<MemberRow | null>(() => {
    const rows = this.rows();
    return (
      rows.find((r) => r.id === this.selectedId()) ?? rows.find((r) => r.isHead) ?? rows[0] ?? null
    );
  });

  protected readonly selectedDetail = computed(() => {
    const member = this.selected();
    return member ? (this.details()[member.id] ?? null) : null;
  });

  constructor() {
    // Every open starts clean: owner selected, search closed, nothing half-confirmed.
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.selectedId.set(null);
        this.inviteOpen.set(false);
        this.transferSearchOpen.set(false);
        this.confirming.set(null);
        this.invitedIds.set([]);
      });
    });

    // Load the selected member's job / department / email once (best effort: hidden people just show less).
    effect(() => {
      const member = this.selected();
      if (!this.open() || !member) return;
      if (untracked(() => member.id in this.details())) return;
      this.details.update((d) => ({ ...d, [member.id]: null }));
      this.people
        .getEmployeeIfVisible(member.id)
        .pipe(catchError(() => of(null)))
        .subscribe((employee) => {
          this.details.update((d) => ({ ...d, [member.id]: employee }));
        });
    });
  }

  protected select(id: string): void {
    this.selectedId.set(id);
    this.confirming.set(null);
    this.transferSearchOpen.set(false);
  }

  protected toggleInvite(): void {
    this.inviteOpen.update((v) => !v);
  }

  protected onInvite(person: MemberSearchOption): void {
    this.invitedIds.update((ids) => [...ids, person.id]);
    this.addRequested.emit(person.id);
  }

  protected askRemove(member: MemberRow): void {
    this.confirming.set({ kind: 'remove', id: member.id, name: member.name });
  }

  protected askTransfer(id: string, name: string): void {
    this.transferSearchOpen.set(false);
    this.confirming.set({ kind: 'transfer', id, name });
  }

  protected confirm(): void {
    const action = this.confirming();
    this.confirming.set(null);
    if (!action) return;
    if (action.kind === 'remove') this.removeRequested.emit(action.id);
    else this.transferRequested.emit(action.id);
  }

  protected isMe(member: MemberRow): boolean {
    return member.id === this.currentEmployeeId();
  }

  protected roleLabel(member: MemberRow): string {
    if (member.pending)
      return member.inviteType === 'leader' ? 'Invited as owner' : 'Invitation pending';
    if (member.isHead) return this.scope() === 'objective' ? 'Module owner' : 'Owner';
    return 'Member';
  }

  protected avatarUrl(fileId: string | null): string | null {
    return fileId ? this.fileApi.getFileUrl(fileId) : null;
  }
}
