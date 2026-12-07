import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ProjectFormModalComponent } from './project-form-modal.component';
import { ProjectCategoryStore } from '../../state/project-category.store';
import { EmployeeDirectoryStore } from '../../state/employee-directory.store';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { By } from '@angular/platform-browser';
import { ProjectApiService } from '../../data-access/project-api.service';
import { ProjectMonitorApiService } from '../../data-access/project-monitor-api.service';
import { ProjectCapacityCheckDto } from '../../models/dto/monitor.dto';
import { PersonPickerDialogComponent } from '../../../../shared/ui/person-picker-dialog/person-picker-dialog.component';

describe('ProjectFormModalComponent', () => {
  let fixture: ComponentFixture<ProjectFormModalComponent>;

  beforeEach(() => {
    // Other specs here call vi.restoreAllMocks(), which drops a vi.fn's implementation: set it per test.
    monitorApi.checkProjectCapacity.mockReset();
    monitorApi.checkProjectCapacity.mockImplementation((body: { memberEmployeeIds: string[] }) =>
      of(capacityOf(body.memberEmployeeIds.length + 1)),
    );
    TestBed.configureTestingModule({
      imports: [ProjectFormModalComponent],
      providers: [
        {
          provide: ProjectCategoryStore,
          useValue: {
            categories: () => [{ id: 'cat1', name: 'Backend' }],
            loadCategories: () => Promise.resolve(),
          },
        },
        {
          provide: EmployeeDirectoryStore,
          useValue: { get: () => undefined, ensureLoaded: vi.fn().mockResolvedValue(undefined) },
        },
        {
          provide: PeopleApiService,
          useValue: {
            listEmployees: () => of({ items: [], totalCount: 0, page: 1, pageSize: 20 }),
          },
        },
        { provide: ProjectApiService, useValue: projectApi },
        { provide: ProjectMonitorApiService, useValue: monitorApi },
      ],
    });
    fixture = TestBed.createComponent(ProjectFormModalComponent);
    fixture.componentRef.setInput('open', true);
  });

  const capacityOf = (memberCount: number): ProjectCapacityCheckDto => ({
    dailyHours: 8,
    workingDays: 10,
    memberCount,
    maxAllocatedHours: memberCount * 80,
  });
  const monitorApi = { checkProjectCapacity: vi.fn() };

  const projectApi = {
    searchMemberCandidates: vi.fn((_text: string) =>
      of([{ id: 'e1', name: 'Arun Kumar', avatarFileId: null }]),
    ),
  };

  it('step 2 "Add member" lists everyone who can join a project, not the caller\'s own directory page', () => {
    fixture.detectChanges();
    const picker = fixture.debugElement.query(By.directive(PersonPickerDialogComponent))
      .componentInstance as PersonPickerDialogComponent;
    const search = picker.search();
    expect(search).not.toBeNull();

    let people: unknown;
    search!('').subscribe((res) => (people = res));
    expect(projectApi.searchMemberCandidates).toHaveBeenCalledWith('');
    expect(people).toEqual([{ id: 'e1', name: 'Arun Kumar', avatarFileId: null }]);
  });

  function setField(testId: string, value: string): void {
    const el: HTMLInputElement | HTMLSelectElement = fixture.nativeElement.querySelector(
      `[data-testid="${testId}"] input, [data-testid="${testId}"] select`,
    );
    el.value = value;
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'));
    fixture.detectChanges();
  }

  function clickNext(): void {
    (
      fixture.nativeElement.querySelector('[data-testid="next-button"] button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
  }

  /** Category, then Members (skipped or with the given people), then Details. */
  function chooseCategoryAndGoToDetails(memberIds: string[] = []): void {
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector('[data-testid="category-pill"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    clickNext();
    expect(
      fixture.nativeElement.querySelector('[data-testid="wizard-step-members"]'),
    ).not.toBeNull();
    if (memberIds.length > 0) {
      fixture.componentInstance.onMembersPicked(memberIds);
      fixture.detectChanges();
    }
    clickNext();
    expect(
      fixture.nativeElement.querySelector('[data-testid="wizard-step-details"]'),
    ).not.toBeNull();
  }

  function pickDates(): void {
    setField('start-date-field', '2026-08-03');
    setField('target-date-field', '2026-08-14');
  }

  function fillDetails(): void {
    setField('name-field', 'Website Revamp');
    setField('identifier-field', 'WEB');
    setField('start-date-field', '2026-08-01');
    setField('target-date-field', '2026-12-01');
    setField('allocated-hours-field', '40');
  }

  it('shows category pills and no release date field', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="category-pill"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="release-date-field"]')).toBeNull();
  });

  it('blocks Next on step 1 without a category', () => {
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector('[data-testid="next-button"] button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Category is required.');
    expect(fixture.componentInstance.step()).toBe(1);
  });

  it('shows identifier, icon, logo, and banner fields and no colour swatches on the details step', () => {
    chooseCategoryAndGoToDetails();
    expect(fixture.nativeElement.querySelector('[data-testid="identifier-field"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="icon-field"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="logo-field"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="banner-field"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="color-field"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-color-swatch-picker')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="release-date-field"]')).toBeNull();
  });

  describe('project picture', () => {
    const logo = new File(['fake'], 'logo.png', { type: 'image/png' });

    beforeEach(() => {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:logo');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    });

    afterEach(() => vi.restoreAllMocks());

    function uploadLogo(): void {
      const input: HTMLInputElement = fixture.nativeElement.querySelector(
        '[data-testid="logo-field"] input[type="file"]',
      );
      Object.defineProperty(input, 'files', { value: [logo], configurable: true });
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    it('replaces a picked icon when a logo is uploaded', () => {
      chooseCategoryAndGoToDetails();
      fixture.componentInstance.onIconChange('lucide:rocket');
      fixture.detectChanges();

      uploadLogo();

      expect(fixture.componentInstance.icon()).toBeNull();
      expect(fixture.componentInstance.logoFile()).toBe(logo);
      expect(
        fixture.nativeElement.querySelector('[data-testid="logo-preview"]').getAttribute('src'),
      ).toBe('blob:logo');
      expect(fixture.nativeElement.querySelector('[data-testid="icon-preview"]')).toBeNull();
    });

    it('replaces an uploaded logo when an icon or emoji is picked, and frees its preview', () => {
      chooseCategoryAndGoToDetails();
      uploadLogo();

      fixture.componentInstance.onIconChange('emoji:🚀');
      fixture.detectChanges();

      expect(fixture.componentInstance.logoFile()).toBeNull();
      expect(fixture.componentInstance.icon()).toBe('emoji:🚀');
      expect(fixture.nativeElement.querySelector('[data-testid="logo-preview"]')).toBeNull();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo');
    });

    it('clears the picture with Remove', () => {
      chooseCategoryAndGoToDetails();
      expect(fixture.nativeElement.querySelector('[data-testid="remove-picture"]')).toBeNull();
      uploadLogo();

      (
        fixture.nativeElement.querySelector('[data-testid="remove-picture"]') as HTMLButtonElement
      ).click();
      fixture.detectChanges();

      expect(fixture.componentInstance.logoFile()).toBeNull();
      expect(fixture.componentInstance.icon()).toBeNull();
    });

    it('clears the icon when the modal reopens', () => {
      chooseCategoryAndGoToDetails();
      fixture.componentInstance.onIconChange('lucide:rocket');

      fixture.componentRef.setInput('open', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();

      expect(fixture.componentInstance.icon()).toBeNull();
    });
  });

  it('resets fields and step every time the modal opens', () => {
    chooseCategoryAndGoToDetails();
    setField('name-field', 'Website Revamp');

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(fixture.componentInstance.step()).toBe(1);
    expect(fixture.componentInstance.name()).toBe('');
  });

  it('blocks Next on details when required fields are missing', () => {
    chooseCategoryAndGoToDetails();
    (
      fixture.nativeElement.querySelector('[data-testid="next-button"] button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Name is required.');
    expect(fixture.componentInstance.step()).toBe(3);
  });

  it('orders the steps Category, Members, Details, Preview', () => {
    fixture.detectChanges();
    const labels = [...fixture.nativeElement.querySelectorAll('.proj-step-title')].map(
      (el: Element) => el.textContent?.trim(),
    );
    expect(labels).toEqual(['Category', 'Members', 'Details', 'Preview']);
  });

  describe('allocated hours ceiling', () => {
    it("suggests the team's max hours for the picked members and dates", () => {
      chooseCategoryAndGoToDetails(['e1', 'e2', 'e3']);
      pickDates();

      expect(monitorApi.checkProjectCapacity).toHaveBeenLastCalledWith({
        startDate: '2026-08-03',
        endDate: '2026-08-14',
        memberEmployeeIds: ['e1', 'e2', 'e3'],
      });
      // 3 members + the creator = 4 people x 10 days x 8h.
      expect(fixture.componentInstance.allocatedHours()).toBe(320);
      expect(fixture.nativeElement.textContent).toContain(
        'Max 320h: 4 people x 10 working days x 8h/day',
      );
    });

    it('blocks Continue when allocated hours exceed the max, and allows the max itself', () => {
      chooseCategoryAndGoToDetails(['e1']);
      setField('name-field', 'Website Revamp');
      setField('identifier-field', 'WEB');
      pickDates();
      setField('allocated-hours-field', '161');

      clickNext();
      expect(fixture.componentInstance.step()).toBe(3);
      expect(fixture.nativeElement.textContent).toContain(
        "Allocated hours cannot exceed the team's max of 160h.",
      );

      (
        fixture.nativeElement.querySelector('[data-testid="use-max-hours"]') as HTMLButtonElement
      ).click();
      fixture.detectChanges();
      expect(fixture.componentInstance.allocatedHours()).toBe(160);

      clickNext();
      expect(fixture.componentInstance.step()).toBe(4);
      expect(
        fixture.nativeElement.querySelector('[data-testid="review-allocated-hours"]').textContent,
      ).toContain('160h');
    });

    it('keeps a typed amount when the team changes, and checks it against the new max', () => {
      chooseCategoryAndGoToDetails(['e1', 'e2']);
      setField('name-field', 'Website Revamp');
      setField('identifier-field', 'WEB');
      pickDates();
      setField('allocated-hours-field', '200');

      fixture.componentInstance.removeMember('e2');
      fixture.detectChanges();

      expect(fixture.componentInstance.allocatedHours()).toBe(200);
      expect(fixture.nativeElement.textContent).toContain(
        "Allocated hours cannot exceed the team's max of 160h.",
      );
    });
  });

  it('emits createSubmitted from preview with null releaseDate and the selected banner', () => {
    let emitted: any;
    fixture.componentInstance.createSubmitted.subscribe((v: any) => (emitted = v));
    chooseCategoryAndGoToDetails();
    fillDetails();

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:banner');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const bannerFile = new File(['fake'], 'banner.png', { type: 'image/png' });
    const bannerInput: HTMLInputElement = fixture.nativeElement.querySelector(
      '[data-testid="banner-field"] input[type="file"]',
    );
    Object.defineProperty(bannerInput, 'files', { value: [bannerFile] });
    bannerInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="banner-preview"]').getAttribute('src'),
    ).toBe('blob:banner');

    clickNext();
    expect(fixture.componentInstance.step()).toBe(4);
    (
      fixture.nativeElement.querySelector(
        '[data-testid="submit-button"] button',
      ) as HTMLButtonElement
    ).click();

    expect(emitted.name).toBe('Website Revamp');
    expect(emitted.releaseDate).toBeNull();
    expect(emitted.bannerFile).toBe(bannerFile);
    expect(emitted.memberEmployeeIds).toEqual([]);
    vi.restoreAllMocks();
  });

  it('clears a chosen banner with Remove', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:banner');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    chooseCategoryAndGoToDetails();

    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      '[data-testid="banner-field"] input[type="file"]',
    );
    Object.defineProperty(input, 'files', {
      value: [new File(['fake'], 'banner.png', { type: 'image/png' })],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('[data-testid="remove-banner"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.bannerFile()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="banner-preview"]')).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:banner');
    vi.restoreAllMocks();
  });

  it('emits closed when cancelled', () => {
    fixture.detectChanges();
    let closed = false;
    fixture.componentInstance.closed.subscribe(() => (closed = true));
    (
      fixture.nativeElement.querySelector(
        '[data-testid="cancel-button"] button',
      ) as HTMLButtonElement
    ).click();
    expect(closed).toBe(true);
  });
});
