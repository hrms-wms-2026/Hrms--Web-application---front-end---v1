import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MemberManagementPopupComponent } from './member-management-popup.component';
import { of } from 'rxjs';
import { FileApiService } from '../../../../shared/data-access/file-api.service';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { By } from '@angular/platform-browser';
import { ProjectApiService } from '../../data-access/project-api.service';
import { PersonPickerDialogComponent } from '../../../../shared/ui/person-picker-dialog/person-picker-dialog.component';

describe('MemberManagementPopupComponent', () => {
  let fixture: ComponentFixture<MemberManagementPopupComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MemberManagementPopupComponent],
      providers: [
        { provide: FileApiService, useValue: { getFileUrl: (id: string) => `https://api.test/files/${id}` } },
        { provide: PeopleApiService, useValue: { listEmployees: vi.fn(() => of({ items: [], totalCount: 0, page: 1, pageSize: 50 })) } },
        { provide: ProjectApiService, useValue: projectApi }
      ]
    });
    fixture = TestBed.createComponent(MemberManagementPopupComponent);
    fixture.componentRef.setInput('open', true);
  });

  const projectApi = { searchMemberCandidates: vi.fn((_text: string) => of([{ id: 'e9', name: 'Anyone', avatarFileId: null }])) };
  const pickerSearch = () =>
    (fixture.debugElement.query(By.directive(PersonPickerDialogComponent)).componentInstance as PersonPickerDialogComponent).search();

  it('adding to a project lists everyone who can join, not the caller\'s own directory page', () => {
    fixture.componentRef.setInput('scope', 'project');
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();
    (fixture.componentInstance as any).pickerOpen.set('member');
    fixture.detectChanges();

    let people: unknown;
    pickerSearch()!('').subscribe((res) => (people = res));
    expect(projectApi.searchMemberCandidates).toHaveBeenCalledWith('');
    expect(people).toEqual([{ id: 'e9', name: 'Anyone', avatarFileId: null }]);
  });

  it('keeps the default people source for milestone members', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();
    (fixture.componentInstance as any).pickerOpen.set('member');
    fixture.detectChanges();

    expect((fixture.componentInstance as any).pickerOpen()).toBe('member');
    expect(pickerSearch()).toBeNull();
  });

  it('renders project members and routes the add picker selection', () => {
    fixture.componentRef.setInput('scope', 'project');
    fixture.componentRef.setInput('projectMembers', [{ id: 'u1', name: 'Project Member', avatarFileId: null }]);
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-testid="member-row"]').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Project Member');
    expect(fixture.nativeElement.querySelector('[data-testid="add-member-button"]')).not.toBeNull();

    const addRequested = vi.fn();
    fixture.componentInstance.addRequested.subscribe(addRequested);
    (fixture.componentInstance as any).pickerOpen.set('member');
    fixture.componentInstance.onPeoplePicked(['u2']);

    expect(addRequested).toHaveBeenCalledWith('u2');
  });

  it('adding members swaps the list for the shared picker - one popup at a time, never stacked', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', []);
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();

    (fixture.componentInstance as any).pickerOpen.set('member');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="person-picker-search"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="add-member-button"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Add members');
  });

  it('reopening the popup lands back on the member list, not wherever the add/transfer picker was left open', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', []);
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();
    (fixture.componentInstance as any).pickerOpen.set('member');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="person-picker-search"]')).not.toBeNull();

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="person-picker-search"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="add-member-button"]')).not.toBeNull();
  });

  it('renders objective badges and routes remove and transfer actions', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', [
      { employeeId: 'e1', name: 'Employee One', avatarFileId: null, isHead: true, pending: false },
      { employeeId: 'e2', name: 'Employee Two', avatarFileId: null, isHead: false, pending: true }
    ]);
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="leader-badge"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="pending-tag"]')).not.toBeNull();

    const removeRequested = vi.fn();
    const transferRequested = vi.fn();
    fixture.componentInstance.removeRequested.subscribe(removeRequested);
    fixture.componentInstance.transferRequested.subscribe(transferRequested);
    (fixture.componentInstance as any).removeRequested.emit('e2');
    (fixture.componentInstance as any).pickerOpen.set('leader');
    fixture.componentInstance.onPeoplePicked(['e3']);

    expect(removeRequested).toHaveBeenCalledWith('e2');
    expect(transferRequested).toHaveBeenCalledWith('e3');
  });

  it('renders the member avatar image when an objective member has an avatarFileId', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', [
      { employeeId: 'e1', name: 'Employee One', avatarFileId: 'file-e1', isHead: false, pending: false }
    ]);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.avatar__image') as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.src).toBe('https://api.test/files/file-e1');
  });

  it('renders each objective member\'s name straight from the DTO, not a coverage-scoped directory lookup', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', [
      { employeeId: 'e1', name: 'Arun Kumar', isHead: true, pending: false },
      { employeeId: 'e2', name: null, isHead: false, pending: false }
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Arun Kumar');
    expect(fixture.nativeElement.textContent).toContain('Unknown employee');
  });

  it('shows the objective name in the modal title when provided, and falls back to "Members" otherwise', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', []);
    fixture.componentRef.setInput('objectiveName', 'Backend Revamp');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Members — Backend Revamp');

    fixture.componentRef.setInput('objectiveName', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h2')?.textContent?.trim()).toBe('Members');
  });

  it('shows Accept/Decline for my own pending invitation instead of the manager Cancel button', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', [
      { employeeId: 'e1', isHead: true, pending: false },
      { employeeId: 'me', isHead: false, pending: true, invitationId: 'inv-1' }
    ]);
    fixture.componentRef.setInput('currentEmployeeId', 'me');
    fixture.componentRef.setInput('canManage', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="accept-invitation-button"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="decline-invitation-button"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="remove-button"]')).toBeNull();

    const acceptRequested = vi.fn();
    const declineRequested = vi.fn();
    fixture.componentInstance.invitationAcceptRequested.subscribe(acceptRequested);
    fixture.componentInstance.invitationDeclineRequested.subscribe(declineRequested);

    fixture.nativeElement.querySelector('[data-testid="accept-invitation-button"]').click();
    fixture.nativeElement.querySelector('[data-testid="decline-invitation-button"]').click();

    expect(acceptRequested).toHaveBeenCalledWith('inv-1');
    expect(declineRequested).toHaveBeenCalledWith('inv-1');
  });

  it('still shows Cancel (not Accept/Decline) for a pending invitation you sent to someone else', () => {
    fixture.componentRef.setInput('scope', 'objective');
    fixture.componentRef.setInput('objectiveMembers', [
      { employeeId: 'e2', isHead: false, pending: true, invitationId: 'inv-2' }
    ]);
    fixture.componentRef.setInput('currentEmployeeId', 'me');
    fixture.componentRef.setInput('canManage', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="remove-button"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="accept-invitation-button"]')).toBeNull();
  });
});
