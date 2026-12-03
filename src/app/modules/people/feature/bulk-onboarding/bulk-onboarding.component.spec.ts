import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { DepartmentApiService } from '../../../organization/data-access/department-api.service';
import { PositionApiService } from '../../../organization/data-access/position-api.service';
import { LegalEntityStore } from '../../../organization/state/legal-entity.store';
import { ChecklistApiService } from '../../data-access/checklist-api.service';
import { PeopleApiService } from '../../data-access/people-api.service';
import { BulkOnboardingStore } from '../../state/bulk-onboarding.store';
import { BulkOnboardingComponent } from './bulk-onboarding.component';

describe('BulkOnboardingComponent', () => {
  let fixture: ComponentFixture<BulkOnboardingComponent>;
  let storeMock: Partial<InstanceType<typeof BulkOnboardingStore>>;
  let permissionHas: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    permissionHas = vi.fn().mockReturnValue(true);
    storeMock = {
      batch: vi.fn().mockReturnValue(null) as any,
      mapping: vi.fn().mockReturnValue({}) as any,
      preview: vi.fn().mockReturnValue(null) as any,
      loading: vi.fn().mockReturnValue(false) as any,
      error: vi.fn().mockReturnValue(null) as any,
      upload: vi.fn(),
      updateMapping: vi.fn(),
      reset: vi.fn(),
      toggleRowSelection: vi.fn(),
      finalizeSelected: vi.fn(),
      createDrafts: vi.fn(),
      validate: vi.fn(),
      validationResult: vi.fn().mockReturnValue(null) as any,
      detail: vi.fn().mockReturnValue(null) as any,
      selectedDraftIds: vi.fn().mockReturnValue([]) as any,
      polling: vi.fn().mockReturnValue(false) as any,
      resolveIssue: vi.fn().mockResolvedValue(true)
    };

    await TestBed.configureTestingModule({
      imports: [BulkOnboardingComponent],
      providers: [
        provideRouter([]),
        { provide: BulkOnboardingStore, useValue: storeMock },
        {
          provide: LegalEntityStore,
          useValue: {
            companies: () => [],
            selectedLegalEntity: () => ({ id: 'le-1', name: 'Acme Co' }),
            loadCompanies: vi.fn().mockResolvedValue(undefined)
          }
        },
        {
          provide: PeopleApiService,
          useValue: {
            getWorkModes: () => of([{ id: '1', label: 'Hybrid' }]),
            getActiveHolders: () => of([])
          }
        },
        {
          provide: PermissionService,
          useValue: { hasPermission: permissionHas, hasAnyPermission: () => true }
        },
        {
          provide: DepartmentApiService,
          useValue: {
            listFlat: () => of({ items: [{ id: 'dept-1', name: 'HR', code: 'HR' }], totalCount: 1, page: 1, pageSize: 100 })
          }
        },
        {
          provide: PositionApiService,
          useValue: {
            listFlat: () =>
              of({
                items: [
                  {
                    id: 'pos-1',
                    name: 'Project Manager',
                    code: 'PM',
                    maxOccupancy: 1,
                    assignedCount: 1,
                    departmentName: 'Engineering',
                    legalEntityId: 'le-1',
                    departmentId: 'dept-1',
                    positionType: 'unique',
                    reportsToPositionId: null,
                    isActive: true,
                    createdAt: '',
                    updatedAt: null
                  }
                ],
                totalCount: 1,
                page: 1,
                pageSize: 100,
                totalPages: 1
              })
          }
        },
        {
          provide: ChecklistApiService,
          useValue: { getOnboardingMatches: () => of([{ id: 'tmpl-1', name: 'Default onboarding' }]) }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BulkOnboardingComponent);
  });

  function goToValidateWithIssues(issues: unknown[], rows: unknown[] = []): void {
    (storeMock.validationResult as any) = vi.fn().mockReturnValue({
      validRows: 0,
      invalidRows: rows.length || 1,
      totalRows: rows.length || 1,
      issues,
      rows:
        rows.length > 0
          ? rows
          : [{ rowNumber: 1, status: 'invalid', errorMessage: 'x', errors: [] }]
    });
    (storeMock.batch as any).mockReturnValue({
      id: 'batch-1',
      status: 'validated',
      totalRows: 1,
      validRows: 0,
      invalidRows: 1,
      detectedColumns: [],
      suggestedMapping: {}
    });
    fixture.componentInstance.goToStep('validate');
    fixture.detectChanges();
  }

  it('starts on the upload step', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.currentStep()).toBe('upload');
  });

  it('does not call window.prompt or window.alert for issue actions', async () => {
    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue('x');
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const issue = {
      issueKey: 'department_not_found:Sales',
      issueType: 'department_not_found',
      field: 'department',
      importedValue: 'Sales',
      affectedRowNumbers: [1],
      affectedRowCount: 1,
      suggestions: [],
      allowedActions: ['map_existing', 'edit_imported_value', 'create_department']
    };
    goToValidateWithIssues([issue]);

    fixture.componentInstance.onChooseExisting(issue as any);
    fixture.componentInstance.onEditImportedValue(issue as any);
    fixture.componentInstance.onCreateDepartment(issue as any);
    fixture.componentInstance.onSetDefault({
      ...issue,
      issueType: 'work_mode_missing',
      field: 'workMode',
      allowedActions: ['set_default']
    } as any);

    expect(promptSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(fixture.componentInstance.resolverOpen()).toBe(true);
    promptSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it('department choose existing opens in-app resolver', () => {
    const issue = {
      issueKey: 'department_not_found:Sales',
      issueType: 'department_not_found',
      field: 'department',
      importedValue: 'Sales',
      affectedRowNumbers: [1, 2],
      affectedRowCount: 2,
      suggestions: [],
      allowedActions: ['map_existing', 'edit_imported_value', 'create_department']
    };
    goToValidateWithIssues([issue]);
    fixture.componentInstance.onChooseExisting(issue as any);
    expect(fixture.componentInstance.resolverAction()).toBe('map_existing');
    expect(fixture.componentInstance.resolverOpen()).toBe(true);
  });

  it('department correct spelling opens in-app input action', () => {
    const issue = {
      issueKey: 'department_not_found:Sales',
      issueType: 'department_not_found',
      field: 'department',
      importedValue: 'Sales',
      affectedRowNumbers: [1],
      affectedRowCount: 1,
      suggestions: [],
      allowedActions: ['edit_imported_value']
    };
    goToValidateWithIssues([issue]);
    fixture.componentInstance.onEditImportedValue(issue as any);
    expect(fixture.componentInstance.resolverAction()).toBe('edit_imported_value');
  });

  it('create department respects org:manage via allowedActions', () => {
    goToValidateWithIssues([
      {
        issueKey: 'department_not_found:Sales',
        issueType: 'department_not_found',
        field: 'department',
        importedValue: 'Sales',
        affectedRowNumbers: [1],
        affectedRowCount: 1,
        suggestions: [],
        allowedActions: ['map_existing', 'edit_imported_value']
      }
    ]);
    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Create department');
  });

  it('work mode selector options use labels not numeric ids in the UI actions', async () => {
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
    const options = fixture.componentInstance.workModeOptions();
    expect(options.length).toBeGreaterThan(0);
    expect(options[0].label).toBe('Hybrid');
    expect(options[0].label).not.toMatch(/^[0-9]+$/);
    expect(options[0].value).toBe('1');
  });

  it('capacity conflict issue displays available and needed seat counts', () => {
    goToValidateWithIssues([
      {
        issueKey: 'position_capacity_exceeded:Project Manager',
        issueType: 'position_capacity_exceeded',
        field: 'position',
        importedValue: 'Project Manager',
        affectedRowNumbers: [1, 2, 3, 4],
        affectedRowCount: 4,
        suggestions: [],
        allowedActions: ['map_existing', 'create_position', 'increase_capacity'],
        context: {
          positionId: 'pos-1',
          positionName: 'Project Manager',
          departmentId: 'dept-1',
          departmentName: 'Engineering',
          maxOccupancy: 2,
          currentPrimaryAssignments: 1,
          availableSeats: 1,
          requiredSeatsInBatch: 4,
          canIncreaseCapacity: true
        }
      }
    ]);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Not enough seats');
    expect(text).toContain('1 seat available');
    expect(text).toContain('4 needed');
    expect(text).toContain('Resolve capacity');
    expect(text).toContain('Increase capacity');
  });

  it('reporting manager issue opens employee selector action', () => {
    const issue = {
      issueKey: 'reporting_manager_required',
      issueType: 'reporting_manager_required',
      field: 'reportingManager',
      importedValue: null,
      affectedRowNumbers: [2],
      affectedRowCount: 1,
      suggestions: [],
      allowedActions: ['edit_imported_value'],
      context: { positionId: 'mgr-pos', positionName: null, departmentId: null, departmentName: null, maxOccupancy: null, currentPrimaryAssignments: null, availableSeats: null, requiredSeatsInBatch: null, canIncreaseCapacity: false }
    };
    goToValidateWithIssues([issue]);
    fixture.componentInstance.onEditImportedValue(issue as any);
    expect(fixture.componentInstance.resolverAction()).toBe('choose_manager');
  });

  it('resolve issue calls backend with correct payload and refreshes validation', async () => {
    const resolveIssue = vi.fn().mockResolvedValue(true);
    (storeMock as any).resolveIssue = resolveIssue;
    goToValidateWithIssues([]);
    await fixture.componentInstance.onResolverApply({
      issueKey: 'department_not_found:Sales',
      action: 'map_existing',
      targetId: 'dept-1',
      applyToRowNumbers: [1, 2]
    });
    expect(resolveIssue).toHaveBeenCalledWith({
      issueKey: 'department_not_found:Sales',
      action: 'map_existing',
      targetId: 'dept-1',
      applyToRowNumbers: [1, 2]
    });
    expect(fixture.componentInstance.resolverOpen()).toBe(false);
  });

  it('validate step shows grouped issues and friendly row messages', () => {
    goToValidateWithIssues(
      [
        {
          issueKey: 'department_not_found:Human Resorces',
          issueType: 'department_not_found',
          field: 'department',
          importedValue: 'Human Resorces',
          affectedRowNumbers: [2],
          affectedRowCount: 1,
          suggestions: [{ id: 'dept-1', label: 'Human Resources', confidence: 'high' }],
          allowedActions: ['map_existing', 'edit_imported_value', 'create_department']
        }
      ],
      [
        { rowNumber: 1, status: 'valid', errorMessage: null, errors: [] },
        {
          rowNumber: 2,
          status: 'invalid',
          errorMessage: "Department 'Human Resorces' was not found.",
          errors: [{ code: 'department_not_found', field: 'department', message: 'x', importedValue: 'Human Resorces' }]
        }
      ]
    );

    let text = fixture.nativeElement.textContent as string;
    expect(text).toContain('1 of 2 employees ready to import');
    expect(text).toContain('“Human Resorces” isn\'t a department yet');
    expect(text).toContain('Used in 1 row.');
    expect(text).toContain('Closest match: Human Resources');
    expect(text).toContain('Create department');
    expect(text).not.toContain('department_not_found');

    // The suggested match is the main (first) action.
    const fixButtons = fixture.nativeElement.querySelectorAll('.bo-fix__actions app-button');
    expect(fixButtons[0].textContent.trim()).toBe('Use Human Resources');

    // Per-row messages sit behind a toggle so the fixes stay the focus.
    expect(text).not.toContain('This department could not be matched');
    fixture.componentInstance.showBlockedRows.set(true);
    fixture.detectChanges();
    text = fixture.nativeElement.textContent as string;
    expect(text).toContain('This department could not be matched');
  });

  it('draws one roster tile per row, green when ready', () => {
    goToValidateWithIssues(
      [],
      [
        { rowNumber: 2, status: 'invalid', errorMessage: 'x', errors: [] },
        { rowNumber: 1, status: 'valid', errorMessage: null, errors: [] },
        { rowNumber: 3, status: 'valid', errorMessage: null, errors: [] }
      ]
    );
    const tiles = Array.from(fixture.nativeElement.querySelectorAll('.bo-roster__tile')) as HTMLElement[];
    expect(tiles.map((t) => t.classList.contains('bo-roster__tile--ready'))).toEqual([true, false, true]);
    expect(fixture.nativeElement.textContent).toContain('Import 2 ready employees');
  });

  it('puts "create" first when there is no close match', () => {
    const actions = fixture.componentInstance.issueActions({
      issueKey: 'k',
      issueType: 'department_not_found',
      field: 'department',
      importedValue: 'Sales',
      affectedRowNumbers: [1],
      affectedRowCount: 1,
      suggestions: [],
      allowedActions: ['map_existing', 'edit_imported_value', 'create_department']
    });
    expect(actions.map((a) => a.id)).toEqual(['create_department', 'map_existing', 'edit_imported_value']);
  });

  it('use suggested match calls store.resolveIssue', async () => {
    const resolveIssue = vi.fn().mockResolvedValue(true);
    (storeMock as any).resolveIssue = resolveIssue;
    const issue = {
      issueKey: 'department_not_found:Human Resorces',
      issueType: 'department_not_found',
      field: 'department',
      importedValue: 'Human Resorces',
      affectedRowNumbers: [2, 5],
      affectedRowCount: 2,
      suggestions: [{ id: 'dept-1', label: 'Human Resources', confidence: 'high' }],
      allowedActions: ['map_existing'] as const
    };
    await fixture.componentInstance.onUseSuggestedMatch(issue as any);
    expect(resolveIssue).toHaveBeenCalledWith({
      issueKey: 'department_not_found:Human Resorces',
      action: 'map_existing',
      targetId: 'dept-1',
      applyToRowNumbers: [2, 5]
    });
  });

  it('shows the roster defaults on the upload step and sends them with the file', async () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Optional roster defaults');

    fixture.componentInstance.onWorkModeChange('1');
    fixture.componentInstance.onEmploymentTypeChange('full_time');
    const file = new File(['a'], 'roster.csv');
    await fixture.componentInstance.onFileSelected({ target: { files: [file], value: '' } } as any, 'le-1', '1', 'full_time');

    expect(storeMock.upload).toHaveBeenCalledWith(
      expect.objectContaining({ defaultWorkModeId: '1', defaultEmploymentType: 'full_time' })
    );
  });

  describe('map columns step', () => {
    beforeEach(() => {
      (storeMock.batch as any).mockReturnValue({
        id: 'batch-1',
        status: 'mapping_pending',
        totalRows: 1,
        validRows: null,
        invalidRows: null,
        detectedColumns: ['First', 'Last', 'Email', 'Start'],
        suggestedMapping: {}
      });
    });

    it('marks first name, last name, work email and start date as required', () => {
      fixture.detectChanges();
      const required = fixture.nativeElement.querySelectorAll('.bo-required');
      expect(required.length).toBe(4);
    });

    it('blocks validation until every required field is mapped', async () => {
      (storeMock.mapping as any).mockReturnValue({ workEmail: 'Email', startDate: 'Start' });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('Map the required fields to continue: First Name, Last Name.');
      await fixture.componentInstance.onValidate();
      expect(storeMock.validate).not.toHaveBeenCalled();
    });

    it('moves to validate only when validation returned a result', async () => {
      (storeMock.mapping as any).mockReturnValue({ firstName: 'First', lastName: 'Last', workEmail: 'Email', startDate: 'Start' });
      (storeMock.validate as any).mockResolvedValue(undefined);

      await fixture.componentInstance.onValidate();
      expect(fixture.componentInstance.currentStep()).toBe('map-columns');

      (storeMock.validationResult as any) = vi.fn().mockReturnValue({ validRows: 1, invalidRows: 0, totalRows: 1, issues: [], rows: [] });
      await fixture.componentInstance.onValidate();
      expect(fixture.componentInstance.currentStep()).toBe('validate');
    });
  });

  describe('stepper navigation', () => {
    const batch = { id: 'batch-1', status: 'validated', detectedColumns: [], suggestedMapping: {} };

    function stepButtons(): HTMLButtonElement[] {
      return Array.from(fixture.nativeElement.querySelectorAll('app-stepper button')) as HTMLButtonElement[];
    }

    beforeEach(() => {
      (storeMock.batch as any).mockReturnValue(batch);
    });

    it('lets the user go back from Validate to Map columns, but never to Upload', () => {
      goToValidateWithIssues([]);
      const buttons = stepButtons();

      expect(buttons.map((b) => b.disabled)).toEqual([true, false, true, true, true]);
      buttons[1].click();
      expect(fixture.componentInstance.currentStep()).toBe('map-columns');
    });

    it('re-validates when going forward to Validate after going back', async () => {
      (storeMock.mapping as any).mockReturnValue({ firstName: 'F', lastName: 'L', workEmail: 'E', startDate: 'S' });
      goToValidateWithIssues([]);
      fixture.componentInstance.goToStep('map-columns');
      fixture.detectChanges();

      const buttons = stepButtons();
      expect(buttons[2].disabled).toBe(false);
      buttons[2].click();
      await fixture.whenStable();

      expect(storeMock.validate).toHaveBeenCalled();
      expect(fixture.componentInstance.currentStep()).toBe('validate');
    });

    it('locks mapping and validation once drafts are being created', () => {
      fixture.componentInstance.goToStep('review');
      fixture.detectChanges();
      expect(stepButtons().map((b) => b.disabled)).toEqual([true, true, true, true, true]);
    });

    it('start over asks first, then resets the store and returns to Upload', () => {
      goToValidateWithIssues([]);
      fixture.componentInstance.requestStartOver();
      expect(fixture.componentInstance.startOverConfirmOpen()).toBe(true);
      expect(storeMock.reset).not.toHaveBeenCalled();

      (storeMock.batch as any).mockReturnValue(null);
      fixture.componentInstance.startOver();

      expect(storeMock.reset).toHaveBeenCalled();
      expect(fixture.componentInstance.startOverConfirmOpen()).toBe(false);
      expect(fixture.componentInstance.currentStep()).toBe('upload');
    });

    it('review lists rows whose draft failed, with the reason, beside the created drafts', () => {
      (storeMock.detail as any).mockReturnValue({
        status: 'drafts_created',
        rows: [
          { rowNumber: 1, status: 'draft_created', onboardingDraftId: 'd-1', errorMessage: null },
          { rowNumber: 2, status: 'draft_failed', onboardingDraftId: null, errorMessage: 'The selected department does not exist.' },
          { rowNumber: 3, status: 'invalid', onboardingDraftId: null, errorMessage: 'not imported' }
        ]
      });
      fixture.componentInstance.goToStep('review');
      fixture.detectChanges();

      expect(fixture.componentInstance.failedDraftRows().map((r) => r.rowNumber)).toEqual([2]);
      expect(fixture.componentInstance.draftSummary()).toBe('1 draft created, 1 row failed.');
      const text: string = fixture.nativeElement.textContent;
      expect(text).toContain("Rows that didn't become drafts");
      expect(text).toContain('The selected department does not exist.');
      expect(text).not.toContain('not imported');
      expect(text).toContain('Finalize 0 selected');
    });

    it('review explains an empty result and offers start over when every draft failed', () => {
      (storeMock.detail as any).mockReturnValue({
        status: 'drafts_created',
        rows: [
          { rowNumber: 1, status: 'draft_failed', onboardingDraftId: null, errorMessage: 'Employee number format is invalid.' },
          { rowNumber: 2, status: 'draft_failed', onboardingDraftId: null, errorMessage: null }
        ]
      });
      fixture.componentInstance.goToStep('review');
      fixture.detectChanges();

      expect(fixture.componentInstance.draftSummary()).toBe('0 drafts created, 2 rows failed.');
      const text: string = fixture.nativeElement.textContent;
      expect(text).toContain('Employee number format is invalid.');
      expect(text).toContain('No reason was recorded.');
      expect(text).toContain('No drafts to finalize.');
      expect(text).not.toContain('Finalize 0 selected');

      const startOver = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
        (b) => b.textContent?.trim() === 'Start over'
      );
      startOver!.click();
      expect(fixture.componentInstance.startOverConfirmOpen()).toBe(true);
    });

    it('finalize shows only finalize outcomes with counts and finishing actions', () => {
      (storeMock.detail as any).mockReturnValue({
        rows: [
          { rowNumber: 1, status: 'finalized', errorMessage: null },
          { rowNumber: 2, status: 'waiting_for_seat', errorMessage: null },
          { rowNumber: 3, status: 'finalize_failed', errorMessage: 'boom' },
          { rowNumber: 4, status: 'invalid', errorMessage: 'not imported' },
          { rowNumber: 5, status: 'draft_created', errorMessage: null }
        ]
      });
      fixture.componentInstance.goToStep('finalize');
      fixture.detectChanges();

      expect(fixture.componentInstance.outcomeRows().map((r) => r.rowNumber)).toEqual([1, 2, 3]);
      expect(fixture.componentInstance.outcomeCounts()).toEqual({ finalized: 1, waitingForSeat: 1, waitingForApproval: 0, failed: 1 });
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('Go to employees');
      expect(text).toContain('Import another file');
    });
  });

  it('moves to review only when draft creation was accepted', async () => {
    (storeMock.batch as any).mockReturnValue({ id: 'batch-1', status: 'validated', detectedColumns: [], suggestedMapping: {} });
    (storeMock.createDrafts as any).mockResolvedValue(false);
    await fixture.componentInstance.onCreateDrafts();
    expect(fixture.componentInstance.currentStep()).toBe('map-columns');

    (storeMock.createDrafts as any).mockResolvedValue(true);
    await fixture.componentInstance.onCreateDrafts();
    expect(fixture.componentInstance.currentStep()).toBe('review');
  });
});
