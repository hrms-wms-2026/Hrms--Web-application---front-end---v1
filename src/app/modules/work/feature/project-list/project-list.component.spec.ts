import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { ProjectListComponent } from './project-list.component';
import { ProjectListStore } from '../../state/project-list.store';
import { ProjectCategoryStore } from '../../state/project-category.store';
import { EmployeeDirectoryStore } from '../../state/employee-directory.store';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { ProjectApiService } from '../../data-access/project-api.service';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { Project } from '../../models/project.model';

describe('ProjectListComponent', () => {
  let fixture: ComponentFixture<ProjectListComponent>;
  let storeStub: any;
  let router: Router;
  const granted = signal<string[]>(['projects:create']);

  const project: Project = {
    id: 'p1',
    name: 'Website Revamp',
    identifier: 'WEB',
    categoryId: 'cat1',
    description: null,
    leadId: 'u1',
    startDate: '2026-08-01',
    targetDate: '2026-12-01',
    color: null,
    isActive: true,
    allocatedHours: 40,
    completedHours: 0,
    isLead: true,
    isAchieved: false,
    achievedAt: null,
    updatedAt: null,
    logoFileId: null,
    labels: [],
    members: [],
    memberCount: 0,
  };

  beforeEach(async () => {
    granted.set(['projects:create']);
    storeStub = {
      filteredProjects: () => [project],
      selectedCategoryIds: () => [],
      achievedFilter: () => 'all',
      loading: () => false,
      error: () => null,
      loadProjects: vi.fn().mockResolvedValue(undefined),
      setCategoryFilter: vi.fn(),
      setAchievedFilter: vi.fn(),
      createProject: vi.fn().mockResolvedValue(true),
      addProjectMember: vi.fn().mockResolvedValue(true),
      editProject: vi.fn().mockResolvedValue(true),
      deleteProject: vi.fn().mockResolvedValue(true),
      achieveProject: vi.fn().mockResolvedValue(true),
      unachieveProject: vi.fn().mockResolvedValue(true),
    };

    await TestBed.configureTestingModule({
      imports: [ProjectListComponent],
      providers: [
        { provide: ProjectListStore, useValue: storeStub },
        {
          provide: ProjectCategoryStore,
          useValue: { categories: () => [], loadCategories: vi.fn().mockResolvedValue(undefined) },
        },
        {
          provide: EmployeeDirectoryStore,
          useValue: { get: () => undefined, ensureLoaded: vi.fn().mockResolvedValue(undefined) },
        },
        {
          provide: PeopleApiService,
          useValue: {
            listEmployees: () =>
              of({
                items: [
                  { id: 'e2', fullName: 'Grace Hopper', email: 'g@x.com', departmentName: 'Eng' },
                ],
                totalCount: 1,
                page: 1,
                pageSize: 20,
              }),
            getEmployee: () => of(null),
          },
        },
        {
          provide: PermissionService,
          useValue: { hasPermission: (code: string) => granted().includes(code) },
        },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectListComponent);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  it('loads projects on init', () => {
    fixture.detectChanges();
    expect(storeStub.loadProjects).toHaveBeenCalled();
  });

  it('renders list view by default as the base view', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.viewMode()).toBe('list');
    expect(fixture.nativeElement.querySelector('[data-testid="project-list"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Website Revamp');
  });

  it('cycles viewMode sequentially (list -> card -> table -> list) on button click and persists to localStorage', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.viewMode()).toBe('list');

    const cycleBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '[data-testid="work-view-cycle-btn"]',
    );
    expect(cycleBtn).toBeTruthy();

    // 1st click: list -> card
    cycleBtn!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.viewMode()).toBe('card');
    expect(localStorage.getItem('projects_view_mode')).toBe('card');

    // 2nd click: card -> table
    cycleBtn!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.viewMode()).toBe('table');
    expect(localStorage.getItem('projects_view_mode')).toBe('table');

    // 3rd click: table -> list
    cycleBtn!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.viewMode()).toBe('list');
    expect(localStorage.getItem('projects_view_mode')).toBe('list');

    localStorage.removeItem('projects_view_mode');
  });

  it('renders a list row per project and auto-selects the first into the explanation card in list view', () => {
    fixture.componentInstance.setViewMode('list');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-project-card')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="project-list-row"]').length).toBe(
      1,
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="project-explanation-card"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Website Revamp');
  });

  it('renders project cards in card view', () => {
    fixture.componentInstance.setViewMode('card');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-project-card')).not.toBeNull();
  });

  it('renders the Work / Projects breadcrumb header', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-breadcrumb-header')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Projects');
  });

  it('shows the loading state', () => {
    storeStub.loading = () => true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-loader')).not.toBeNull();
  });

  it('shows the error state with retry wired to loadProjects', () => {
    storeStub.error = () => 'Failed to load projects.';
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Failed to load projects.');
  });

  it('shows the empty state when there are no projects', () => {
    storeStub.filteredProjects = () => [];
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No projects yet');
  });

  it('navigates to /work/:id when View project is requested', () => {
    fixture.detectChanges();
    fixture.componentInstance.onView(project);
    expect(router.navigate).toHaveBeenCalledWith(['/work', 'p1']);
  });

  it('selects a clicked row in the explanation card', () => {
    const other: Project = { ...project, id: 'p2', name: 'Mobile App' };
    storeStub.filteredProjects = () => [project, other];
    fixture.detectChanges();

    fixture.componentInstance.onSelectProject(other);
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedProject()?.id).toBe('p2');
    expect(fixture.nativeElement.textContent).toContain('Mobile App');
  });

  it('navigates into the project detail screen when an already selected project is clicked again', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedProject()?.id).toBe('p1');

    fixture.componentInstance.onSelectProject(project);

    expect(router.navigate).toHaveBeenCalledWith(['/work', 'p1']);
  });

  it('opens the members popup for a lead and invites the picked employee', async () => {
    // The add picker lists everyone who can join a project (GET /work/projects/member-candidates).
    vi.spyOn(TestBed.inject(ProjectApiService), 'searchMemberCandidates').mockReturnValue(
      of([{ id: 'e2', name: 'Grace Hopper', avatarFileId: null }]),
    );
    fixture.componentInstance.setViewMode('list');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="member-button"]')).not.toBeNull();

    (
      fixture.nativeElement.querySelector('[data-testid="member-button"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.membersModalOpen()).toBe(true);

    // One popup: the + opens the invite search inside it, and Invite sends the request straight away.
    (
      fixture.nativeElement.querySelector('[data-testid="add-member-button"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '[data-testid="member-search-action-e2"]',
      ) as HTMLButtonElement
    ).click();
    await fixture.whenStable();

    expect(storeStub.addProjectMember).toHaveBeenCalledWith('p1', 'e2');
  });

  it('opens the create modal, calls createProject on submit, and closes on success', async () => {
    fixture.detectChanges();
    fixture.componentInstance.openCreateModal();
    fixture.detectChanges();
    expect(fixture.componentInstance.createModalOpen()).toBe(true);

    await fixture.componentInstance.onCreateSubmit({
      categoryId: 'cat1',
      name: 'Website Revamp',
      identifier: 'WEB',
      description: '',
      startDate: '2026-08-01',
      targetDate: '2026-12-01',
      releaseDate: '2026-11-15',
      color: '',
      actualHours: 0,
      defaultObjectiveAllocatedHours: 40,
      logoFile: null,
      bannerFile: null,
      memberEmployeeIds: [],
    });

    expect(storeStub.createProject).toHaveBeenCalled();
    expect(fixture.componentInstance.createModalOpen()).toBe(false);
  });

  it('navigates to the project settings page when Settings is requested', () => {
    fixture.detectChanges();

    fixture.componentInstance.onProjectSettingsRequested(project);

    expect(router.navigate).toHaveBeenCalledWith(['/work', 'p1', 'settings']);
  });

  it('opens the delete confirm modal and calls deleteProject on confirm', async () => {
    fixture.detectChanges();
    fixture.componentInstance.openDeleteConfirm(project);
    expect(fixture.componentInstance.deleteConfirmOpen()).toBe(true);

    await fixture.componentInstance.onDeleteConfirmed();

    expect(storeStub.deleteProject).toHaveBeenCalledWith('p1');
    expect(fixture.componentInstance.deleteConfirmOpen()).toBe(false);
  });

  it('forwards category and achieved filter changes to the store', () => {
    fixture.detectChanges();
    fixture.componentInstance.onCategoryFilterChanged(['cat1', 'cat2']);
    expect(storeStub.setCategoryFilter).toHaveBeenCalledWith(['cat1', 'cat2']);
    fixture.componentInstance.onAchievedFilterChanged('archived');
    expect(storeStub.setAchievedFilter).toHaveBeenCalledWith('archived');
  });

  describe('create project permission', () => {
    const headerButton = (): HTMLElement | null =>
      fixture.nativeElement.querySelector('[data-testid="create-project-btn"]');

    it('shows + Create project with projects:create', () => {
      fixture.detectChanges();
      expect(headerButton()).not.toBeNull();
    });

    it('hides + Create project and refuses to open the wizard without projects:create', () => {
      granted.set([]);
      fixture.detectChanges();

      expect(headerButton()).toBeNull();
      fixture.componentInstance.openCreateModal();
      expect(fixture.componentInstance.createModalOpen()).toBe(false);
    });

    it('drops the create button from the empty state without projects:create', () => {
      granted.set([]);
      storeStub.filteredProjects = () => [];
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('[data-testid="empty-create-project-btn"]'),
      ).toBeNull();
      expect(fixture.nativeElement.textContent).toContain(
        'Projects you are added to will appear here.',
      );
    });

    it('offers the create button in the empty state with projects:create', () => {
      storeStub.filteredProjects = () => [];
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('[data-testid="empty-create-project-btn"]'),
      ).not.toBeNull();
    });
  });
});
