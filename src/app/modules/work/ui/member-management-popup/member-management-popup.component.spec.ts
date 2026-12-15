import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { MemberManagementPopupComponent } from './member-management-popup.component';
import { FileApiService } from '../../../../shared/data-access/file-api.service';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { ProjectApiService } from '../../data-access/project-api.service';

const directory = [
  {
    id: 'e1',
    fullName: 'Employee One',
    email: 'one@test',
    positionName: 'Lead',
    departmentName: 'Eng',
    avatarFileId: null,
  },
  {
    id: 'e5',
    fullName: 'Fresh Person',
    email: 'fresh@test',
    positionName: 'Engineer',
    departmentName: 'Eng',
    avatarFileId: null,
  },
  {
    id: 'e6',
    fullName: 'Other Person',
    email: 'other@test',
    positionName: null,
    departmentName: null,
    avatarFileId: null,
  },
];

describe('MemberManagementPopupComponent', () => {
  let fixture: ComponentFixture<MemberManagementPopupComponent>;
  let people: {
    listEmployees: ReturnType<typeof vi.fn>;
    getEmployeeIfVisible: ReturnType<typeof vi.fn>;
  };
  let projectApi: { searchMemberCandidates: ReturnType<typeof vi.fn> };
  const el = () => fixture.nativeElement as HTMLElement;
  const q = (id: string) => el().querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const click = (id: string) => {
    q(id)!.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    people = {
      listEmployees: vi.fn(() =>
        of({ items: directory, totalCount: directory.length, page: 1, pageSize: 20 }),
      ),
      getEmployeeIfVisible: vi.fn((id: string) => {
        const e = directory.find((d) => d.id === id);
        return e ? of(e) : throwError(() => new Error('403'));
      }),
    };
    // Project scope invites from every employee who can join a project (not the caller's directory page).
    projectApi = {
      searchMemberCandidates: vi.fn((_text: string) =>
        of([
          { id: 'e1', name: 'Employee One', avatarFileId: null },
          { id: 'e5', name: 'Fresh Person', avatarFileId: null },
          { id: 'e9', name: 'Anyone', avatarFileId: null },
        ]),
      ),
    };
    TestBed.configureTestingModule({
      imports: [MemberManagementPopupComponent],
      providers: [
        {
          provide: FileApiService,
          useValue: { getFileUrl: (id: string) => `https://api.test/files/${id}` },
        },
        { provide: PeopleApiService, useValue: people },
        { provide: ProjectApiService, useValue: projectApi },
      ],
    });
    fixture = TestBed.createComponent(MemberManagementPopupComponent);
    fixture.componentRef.setInput('open', true);
  });

  afterEach(() => vi.useRealTimers());

  const objectiveMembers = [
    {
      employeeId: 'e2',
      name: 'Bravo Member',
      avatarFileId: null,
      isHead: false,
      pending: false,
      inviteType: null,
      invitationId: null,
      sinceOrInvitedAt: '2026-01-05T00:00:00Z',
    },
    {
      employeeId: 'e3',
      name: 'Charlie Pending',
      avatarFileId: null,
      isHead: false,
      pending: true,
      inviteType: 'member',
      invitationId: 'inv-3',
      sinceOrInvitedAt: '2026-02-01T00:00:00Z',
    },
    {
      employeeId: 'e1',
      name: 'Employee One',
      avatarFileId: null,
      isHead: true,
      pending: false,
      inviteType: null,
      invitationId: null,
      sinceOrInvitedAt: '2026-01-01T00:00:00Z',
    },
  ];

  function renderObjective(canManage = true, currentEmployeeId: string | null = 'e1'): void {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', objectiveMembers);
    fixture.componentRef.setInput('objectiveName', 'Hull Design');
    fixture.componentRef.setInput('canManage', canManage);
    fixture.componentRef.setInput('currentEmployeeId', currentEmployeeId);
    fixture.detectChanges();
  }

  it('is one popup: list on the left with the owner first and selected by default, details on the right', () => {
    renderObjective();

    const rows = [...el().querySelectorAll('[data-testid="member-row"]')];
    expect(rows.map((r) => r.getAttribute('data-employee-id'))).toEqual(['e1', 'e2', 'e3']);
    expect(rows[0].getAttribute('aria-pressed')).toBe('true');
    expect(q('member-detail-name')?.textContent).toContain('Employee One');
    expect(q('member-detail')?.textContent).toContain('Module owner');
    // Directory details of the selected member are shown.
    expect(q('member-detail')?.textContent).toContain('one@test');
    expect(q('leader-badge')).not.toBeNull();
    expect(q('pending-tag')).not.toBeNull();
    expect(el().textContent).toContain('Members — Hull Design');
    expect(el().textContent).toContain('2 members · 1 pending');
  });

  it('selecting a member shows their details; a hidden directory profile just shows less', () => {
    renderObjective();
    (el().querySelectorAll('[data-testid="member-row"]')[1] as HTMLElement).click();
    fixture.detectChanges();

    expect(q('member-detail-name')?.textContent).toContain('Bravo Member');
    expect(q('member-detail')?.textContent).toContain('Member since');
    expect(people.getEmployeeIfVisible).toHaveBeenCalledWith('e2');
  });

  it('the + opens a search where people already in or invited show their status, and Invite emits addRequested', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', objectiveMembers);
    fixture.componentRef.setInput('canManage', true);
    projectApi.searchMemberCandidates.mockReturnValue(
      of([
        { id: 'e1', name: 'Employee One', avatarFileId: null },
        { id: 'e2', name: 'Bravo Member', avatarFileId: null },
        { id: 'e3', name: 'Charlie Pending', avatarFileId: null },
        { id: 'e5', name: 'Fresh Person', avatarFileId: null },
      ]),
    );
    fixture.detectChanges();
    expect(q('member-search')).toBeNull();

    click('add-member-button');
    expect(q('member-search')).not.toBeNull();
    // Already in or invited: listed with a status, no Invite button.
    expect(q('member-search-status-e1')?.textContent).toContain('Owner');
    expect(q('member-search-status-e2')?.textContent).toContain('Member');
    expect(q('member-search-status-e3')?.textContent).toContain('Pending');
    expect(q('member-search-action-e3')).toBeNull();
    expect(q('member-search-action-e5')).not.toBeNull();

    const addRequested = vi.fn();
    fixture.componentInstance.addRequested.subscribe(addRequested);
    click('member-search-action-e5');

    expect(addRequested).toHaveBeenCalledWith('e5');
    expect(q('member-search-row-e5')?.textContent).toContain('Invited');
  });

  it('milestone invites search everyone who can join (people above me too), not my directory page', () => {
    renderObjective();
    click('add-member-button');
    const input = q('member-search-input') as HTMLInputElement;
    input.value = 'fresh';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    expect(projectApi.searchMemberCandidates).toHaveBeenLastCalledWith('fresh');
    expect(people.listEmployees).not.toHaveBeenCalled();
  });

  it('remove and make-owner ask for confirmation before emitting', () => {
    renderObjective();
    (el().querySelectorAll('[data-testid="member-row"]')[1] as HTMLElement).click();
    fixture.detectChanges();

    const removeRequested = vi.fn();
    const transferRequested = vi.fn();
    fixture.componentInstance.removeRequested.subscribe(removeRequested);
    fixture.componentInstance.transferRequested.subscribe(transferRequested);

    click('remove-button');
    expect(removeRequested).not.toHaveBeenCalled();
    click('member-confirm-button');
    expect(removeRequested).toHaveBeenCalledWith('e2');

    click('transfer-button');
    expect(q('member-confirm')?.textContent).toContain('Bravo Member');
    click('member-confirm-button');
    expect(transferRequested).toHaveBeenCalledWith('e2');
  });

  it('the owner can transfer to anyone who can join a project, not just the people in their own directory', () => {
    renderObjective();
    const transferRequested = vi.fn();
    fixture.componentInstance.transferRequested.subscribe(transferRequested);

    click('transfer-other-button');
    expect(projectApi.searchMemberCandidates).toHaveBeenCalledWith('');
    expect(people.listEmployees).not.toHaveBeenCalled();
    click('member-search-action-e9');
    expect(q('member-confirm')?.textContent).toContain('Anyone');
    click('member-confirm-button');

    expect(transferRequested).toHaveBeenCalledWith('e9');
  });

  it('a pending invitation sent to someone else can be cancelled by the manager', () => {
    renderObjective();
    (el().querySelectorAll('[data-testid="member-row"]')[2] as HTMLElement).click();
    fixture.detectChanges();
    const removeRequested = vi.fn();
    fixture.componentInstance.removeRequested.subscribe(removeRequested);

    expect(q('accept-invitation-button')).toBeNull();
    click('remove-button');
    click('member-confirm-button');
    expect(removeRequested).toHaveBeenCalledWith('e3');
  });

  it('shows Accept/Decline for my own pending invitation, and no manage actions', () => {
    renderObjective(false, 'e3');
    (el().querySelectorAll('[data-testid="member-row"]')[2] as HTMLElement).click();
    fixture.detectChanges();

    const accept = vi.fn();
    const decline = vi.fn();
    fixture.componentInstance.invitationAcceptRequested.subscribe(accept);
    fixture.componentInstance.invitationDeclineRequested.subscribe(decline);
    expect(q('remove-button')).toBeNull();
    click('accept-invitation-button');
    click('decline-invitation-button');

    expect(accept).toHaveBeenCalledWith('inv-3');
    expect(decline).toHaveBeenCalledWith('inv-3');
  });

  it('without manage rights there is no + and no actions', () => {
    renderObjective(false, 'e2');

    expect(q('add-member-button')).toBeNull();
    expect(q('remove-button')).toBeNull();
    expect(q('transfer-other-button')).toBeNull();
    expect(el().textContent).toContain('Only the module owner can change');
  });

  it('reopening lands back on the owner with the search closed', () => {
    renderObjective();
    (el().querySelectorAll('[data-testid="member-row"]')[1] as HTMLElement).click();
    click('add-member-button');

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(q('member-search')).toBeNull();
    expect(q('member-detail-name')?.textContent).toContain('Employee One');
  });

  it('renders project members, invites through the + and falls back to "Members" without a name', () => {
    fixture.componentRef.setInput('scope', 'project');
    fixture.componentRef.setInput('projectMembers', [
      { id: 'e1', name: 'Project Member', avatarFileId: 'file-e1' },
    ]);
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();

    expect(el().querySelectorAll('[data-testid="member-row"]').length).toBe(1);
    expect(el().querySelector('h2')?.textContent?.trim()).toBe('Members');
    const img = el().querySelector('.avatar__image') as HTMLImageElement;
    expect(img.src).toBe('https://api.test/files/file-e1');

    const addRequested = vi.fn();
    fixture.componentInstance.addRequested.subscribe(addRequested);
    click('add-member-button');
    click('member-search-action-e5');
    expect(addRequested).toHaveBeenCalledWith('e5');
  });

  it("project scope: + lists everyone who can join a project, not the caller's own directory page", () => {
    fixture.componentRef.setInput('scope', 'project');
    fixture.componentRef.setInput('projectMembers', [
      { id: 'e1', name: 'Project Member', avatarFileId: null },
    ]);
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();
    people.listEmployees.mockClear();

    click('add-member-button');

    expect(projectApi.searchMemberCandidates).toHaveBeenCalledWith('');
    expect(people.listEmployees).not.toHaveBeenCalled();
    expect(q('member-search-status-e1')?.textContent).toContain('Member');
    expect(q('member-search-action-e9')).not.toBeNull();
  });

  it('project scope: the lead is marked Owner, listed first and selected, and their details load by employee id', () => {
    fixture.componentRef.setInput('scope', 'project');
    fixture.componentRef.setInput('projectMembers', [
      { id: 'e5', name: 'Fresh Person', avatarFileId: null },
      { id: 'e1', name: 'Employee One', avatarFileId: null },
    ]);
    fixture.componentRef.setInput('ownerId', 'e1');
    fixture.detectChanges();

    const rows = [...el().querySelectorAll('[data-testid="member-row"]')];
    expect(rows.map((r) => r.getAttribute('data-employee-id'))).toEqual(['e1', 'e5']);
    expect(q('leader-badge')).not.toBeNull();
    expect(q('member-detail-name')?.textContent).toContain('Employee One');
    expect(people.getEmployeeIfVisible).toHaveBeenCalledWith('e1');
    expect(q('member-detail')?.textContent).toContain('one@test');
  });

  it('shows a member without a name as "Unknown employee"', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', [
      { employeeId: 'e9', name: null, isHead: false, pending: false },
    ]);
    fixture.detectChanges();

    expect(el().textContent).toContain('Unknown employee');
  });
});
