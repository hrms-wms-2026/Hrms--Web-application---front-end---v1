import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { SELECTABLE_EMPLOYMENT_TYPE_OPTIONS } from '../../models/employment-type-options';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { LegalEntityStore } from '../../../organization/state/legal-entity.store';
import { BulkOnboardingApiService } from '../../data-access/bulk-onboarding-api.service';
import { PeopleApiService } from '../../data-access/people-api.service';
import {
  BULK_ONBOARDING_ISSUE_TYPE_LABELS,
  BULK_ONBOARDING_SYSTEM_FIELD_LABELS,
  BulkOnboardingGroupedIssue,
  BulkOnboardingIssueAction,
  BulkOnboardingRowStatus,
  BulkOnboardingSystemField,
  ResolveBulkOnboardingIssuesPayload,
  RowValidationResultItem
} from '../../models/bulk-onboarding.model';
import { DRAFT_STATUS_LABELS } from '../../models/onboarding-draft.model';
import { BulkOnboardingStore } from '../../state/bulk-onboarding.store';
import {
  BulkIssueResolverAction,
  BulkIssueResolverComponent
} from '../../ui/bulk-issue-resolver/bulk-issue-resolver.component';
import { DataTableCellDirective, DataTableColumn, DataTableComponent } from '../../../../shared/ui/data-table/data-table.component';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal/confirm-modal.component';
import { StepperComponent, StepperStep } from '../../../../shared/ui/stepper/stepper.component';
import { IconComponent, IconName } from '../../../../shared/ui/icon/icon.component';

export type BulkOnboardingStep = 'upload' | 'map-columns' | 'validate' | 'review' | 'finalize';

const BULK_STEPS: readonly { readonly id: BulkOnboardingStep; readonly label: string }[] = [
  { id: 'upload', label: 'Upload roster' },
  { id: 'map-columns', label: 'Map columns' },
  { id: 'validate', label: 'Validate' },
  { id: 'review', label: 'Review drafts' },
  { id: 'finalize', label: 'Finalize' }
];

const stepIndexOf = (step: BulkOnboardingStep): number => BULK_STEPS.findIndex((s) => s.id === step);

/** Field an issue is about → the icon shown beside it in the fix list. */
const ISSUE_FIELD_ICONS: Record<string, IconName | undefined> = {
  department: 'building',
  position: 'layers',
  workMode: 'monitor',
  employmentType: 'clipboard-list',
  checklistTemplate: 'list-checks',
  workEmail: 'arrows-diff',
  employeeNumber: 'arrows-diff',
  startDate: 'calendar',
  firstName: 'user-x',
  lastName: 'user-x',
  reportingManager: 'users'
};

export type IssueActionId =
  | 'use_suggestion'
  | 'create_department'
  | 'create_position'
  | 'increase_capacity'
  | 'map_existing'
  | 'edit_imported_value'
  | 'set_default';

export interface IssueActionButton {
  readonly id: IssueActionId;
  readonly label: string;
}

/** Row statuses a finalize run ends in; anything else in the batch was not part of it. */
const FINALIZE_OUTCOME_STATUSES = new Set<BulkOnboardingRowStatus>([
  'finalized',
  'waiting_for_seat',
  'waiting_for_position_approval',
  'finalize_failed'
]);

const EMPLOYMENT_TYPE_OPTIONS: readonly SelectOption[] = SELECTABLE_EMPLOYMENT_TYPE_OPTIONS;

/** Every row is rejected by the backend row validator without these, so they must be mapped. */
const REQUIRED_MAPPING_FIELDS = new Set<BulkOnboardingSystemField>(['firstName', 'lastName', 'workEmail', 'startDate']);

const BULK_ROW_STATUS_LABELS: Record<BulkOnboardingRowStatus, string> = {
  pending_mapping: 'Pending mapping',
  valid: 'Valid',
  invalid: 'Invalid',
  draft_created: DRAFT_STATUS_LABELS.draft,
  draft_failed: 'Draft failed',
  finalized: DRAFT_STATUS_LABELS.finalized,
  waiting_for_seat: DRAFT_STATUS_LABELS.waiting_for_seat,
  waiting_for_position_approval: DRAFT_STATUS_LABELS.waiting_for_position_approval,
  finalize_failed: 'Finalize failed'
};

@Component({
  selector: 'app-bulk-onboarding',
  standalone: true,
  imports: [
    DataTableComponent,
    DataTableCellDirective,
    BreadcrumbHeaderComponent,
    ButtonComponent,
    EmptyStateComponent,
    SelectComponent,
    RouterLink,
    BulkIssueResolverComponent,
    ConfirmModalComponent,
    StepperComponent,
    IconComponent
  ],
  templateUrl: './bulk-onboarding.component.html',
  styleUrl: './bulk-onboarding.component.css'
})
export class BulkOnboardingComponent implements OnInit, OnDestroy {
  store = inject(BulkOnboardingStore);
  private readonly legalEntityStore = inject(LegalEntityStore);
  private readonly peopleApi = inject(PeopleApiService);
  private readonly bulkOnboardingApi = inject(BulkOnboardingApiService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);

  readonly fieldLabels = BULK_ONBOARDING_SYSTEM_FIELD_LABELS;
  readonly fieldIds = Object.keys(BULK_ONBOARDING_SYSTEM_FIELD_LABELS) as BulkOnboardingSystemField[];
  readonly employmentTypeOptions = EMPLOYMENT_TYPE_OPTIONS;
  readonly requiredMappingFields = REQUIRED_MAPPING_FIELDS;

  protected readonly issueColumns: readonly DataTableColumn[] = [
    { key: 'row', label: 'Row' },
    { key: 'issue', label: 'What to fix', wrap: true }
  ];
  protected readonly draftColumns: readonly DataTableColumn[] = [
    { key: 'row', label: 'Row' },
    { key: 'status', label: 'Status', filterValue: (r: { status: BulkOnboardingRowStatus }) => this.rowStatusLabel(r.status) },
    { key: 'detail', label: 'Detail', wrap: true }
  ];
  protected readonly outcomeColumns: readonly DataTableColumn[] = [
    { key: 'row', label: 'Row' },
    { key: 'outcome', label: 'Outcome', filterValue: (r: { status: BulkOnboardingRowStatus }) => this.rowStatusLabel(r.status) },
    { key: 'detail', label: 'Detail', wrap: true }
  ];
  protected readonly invalidRows = computed(() => (this.store.validationResult()?.rows ?? []).filter((row) => row.status === 'invalid'));
  protected readonly failedDraftColumns: readonly DataTableColumn[] = [
    { key: 'row', label: 'Row' },
    { key: 'reason', label: 'Why it failed', wrap: true }
  ];
  protected readonly draftRows = computed(() => (this.store.detail()?.rows ?? []).filter((row) => !!row.onboardingDraftId));
  /** Ready rows the draft job couldn't turn into a draft. They have no draft to select, so they get their own list. */
  readonly failedDraftRows = computed(() => (this.store.detail()?.rows ?? []).filter((row) => row.status === 'draft_failed'));
  readonly draftSummary = computed(() => {
    const created = this.draftRows().length;
    const failed = this.failedDraftRows().length;
    const createdText = `${created} ${created === 1 ? 'draft' : 'drafts'} created`;
    return failed > 0 ? `${createdText}, ${failed} ${failed === 1 ? 'row' : 'rows'} failed.` : `${createdText}.`;
  });
  protected readonly selectedDraftIdSet = computed<ReadonlySet<string>>(() => new Set(this.store.selectedDraftIds()));
  protected readonly trackByRowNumber = (row: { rowNumber: number }): string => String(row.rowNumber);
  protected readonly trackByDraftId = (row: { onboardingDraftId?: string | null }): string => row.onboardingDraftId ?? '';
  protected readonly draftSelectAriaLabel = (row: { rowNumber: number }): string => 'Select row ' + row.rowNumber;

  readonly defaultWorkModeId = signal<string | null>(null);
  readonly defaultEmploymentType = signal<string | null>(null);
  readonly selectedFileName = signal<string | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly expandedIssueKey = signal<string | null>(null);

  readonly resolverOpen = signal(false);
  readonly resolverIssue = signal<BulkOnboardingGroupedIssue | null>(null);
  readonly resolverAction = signal<BulkIssueResolverAction | null>(null);
  readonly resolverSubmitting = signal(false);

  readonly selectedLegalEntityId = computed(() => this.legalEntityStore.selectedLegalEntity()?.id ?? '');
  readonly hasCompany = computed(() => !!this.selectedLegalEntityId());
  readonly workModeSelectValue = computed(() => this.defaultWorkModeId() ?? '');
  readonly workModeOptions = signal<readonly SelectOption[]>([]);
  readonly unresolvedIssueCount = computed(() => this.store.validationResult()?.issues?.length ?? 0);
  readonly showBlockedRows = signal(false);

  /** One tile per roster row, in file order, for the readiness picture on the validate step. */
  readonly rosterTiles = computed(() =>
    [...(this.store.validationResult()?.rows ?? [])]
      .sort((a, b) => a.rowNumber - b.rowNumber)
      .map((row, index) => ({ rowNumber: row.rowNumber, ready: row.status === 'valid', index }))
  );
  readonly readyRowCount = computed(() => this.rosterTiles().filter((tile) => tile.ready).length);
  readonly totalRowCount = computed(() => this.store.validationResult()?.totalRows ?? this.rosterTiles().length);
  readonly blockedRowCount = computed(() => this.rosterTiles().length - this.readyRowCount());
  readonly canManageOrg = computed(() => this.permissionService.hasPermission('org:manage'));
  readonly unmappedRequiredFields = computed(() => {
    const mapping = this.store.mapping();
    return this.fieldIds.filter((field) => REQUIRED_MAPPING_FIELDS.has(field) && !mapping[field]);
  });
  readonly unmappedRequiredLabels = computed(() =>
    this.unmappedRequiredFields()
      .map((field) => this.fieldLabels[field])
      .join(', ')
  );

  private readonly manualStep = signal<BulkOnboardingStep | null>(null);
  /** Furthest step visited, so Validate stays reachable after going back to Map columns. */
  private readonly furthestStepIndex = signal(0);

  readonly startOverConfirmOpen = signal(false);

  currentStep = computed<BulkOnboardingStep>(() => {
    if (this.manualStep()) return this.manualStep()!;
    if (!this.store.batch()) return 'upload';
    return 'map-columns';
  });

  readonly activeStepIndex = computed(() => stepIndexOf(this.currentStep()));
  /** Once drafts are requested the server has moved on, so mapping and validation can't be revisited. */
  private readonly pastDraftCreation = computed(() => this.activeStepIndex() >= stepIndexOf('review'));

  readonly stepperSteps = computed<readonly StepperStep[]>(() => {
    const pastDrafts = this.pastDraftCreation();
    const onFinalize = this.currentStep() === 'finalize';
    return BULK_STEPS.map((step) => ({
      ...step,
      // Going back to Upload would discard the batch, so that is "Start over" with a confirmation instead.
      locked:
        step.id === 'upload' ||
        (pastDrafts && (step.id === 'map-columns' || step.id === 'validate')) ||
        (onFinalize && step.id === 'review')
    }));
  });

  readonly stepperReachableIndex = computed(() =>
    this.pastDraftCreation() ? this.activeStepIndex() : Math.max(this.furthestStepIndex(), this.activeStepIndex())
  );

  readonly outcomeRows = computed(() =>
    (this.store.detail()?.rows ?? []).filter((row) => FINALIZE_OUTCOME_STATUSES.has(row.status))
  );

  readonly outcomeCounts = computed(() => {
    const counts = { finalized: 0, waitingForSeat: 0, waitingForApproval: 0, failed: 0 };
    for (const row of this.outcomeRows()) {
      if (row.status === 'finalized') counts.finalized++;
      else if (row.status === 'waiting_for_seat') counts.waitingForSeat++;
      else if (row.status === 'waiting_for_position_approval') counts.waitingForApproval++;
      else counts.failed++;
    }
    return counts;
  });

  async ngOnInit(): Promise<void> {
    await this.legalEntityStore.loadCompanies();

    const legalEntityId = this.selectedLegalEntityId();
    if (!legalEntityId) {
      this.workModeOptions.set([]);
      return;
    }

    try {
      const modes = await firstValueFrom(this.peopleApi.getWorkModes(legalEntityId));
      this.workModeOptions.set(modes.map((mode) => ({ value: mode.id, label: mode.label })));
    } catch {
      this.workModeOptions.set([]);
    }
  }

  ngOnDestroy(): void {
    this.store.reset();
  }

  onWorkModeChange(value: string): void {
    this.defaultWorkModeId.set(value || null);
  }

  onEmploymentTypeChange(value: string): void {
    this.defaultEmploymentType.set(value || null);
  }

  async onFileSelected(
    event: Event,
    legalEntityId: string,
    defaultWorkModeId: string | null,
    defaultEmploymentType: string | null
  ): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const isSupported =
      file.name.toLowerCase().endsWith('.csv') ||
      file.name.toLowerCase().endsWith('.xlsx');
    if (!isSupported) {
      this.fileError.set('Upload a CSV or Excel (.xlsx) file.');
      input.value = '';
      this.selectedFileName.set(null);
      return;
    }

    if (!legalEntityId) {
      this.fileError.set('Select a company from the top navigation before uploading.');
      return;
    }

    this.fileError.set(null);
    this.selectedFileName.set(file.name);
    await this.store.upload({
      file,
      legalEntityId,
      defaultWorkModeId,
      defaultEmploymentType,
      defaultChecklistTemplateId: null
    });
  }

  onDownloadTemplate(format: 'csv' | 'xlsx'): void {
    this.bulkOnboardingApi.downloadTemplate(format).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = format === 'csv' ? 'bulk-onboarding-template.csv' : 'bulk-onboarding-template.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    });
  }

  onCsvInput(event: Event): void {
    void this.onFileSelected(
      event,
      this.selectedLegalEntityId(),
      this.defaultWorkModeId(),
      this.defaultEmploymentType()
    );
  }

  onMappingFieldChange(field: BulkOnboardingSystemField, csvColumn: string | null): void {
    this.store.updateMapping(field, csvColumn);
  }

  onMappingSelectChange(field: BulkOnboardingSystemField, csvColumn: string): void {
    this.onMappingFieldChange(field, csvColumn || null);
  }

  goToStep(step: BulkOnboardingStep): void {
    this.manualStep.set(step);
    this.furthestStepIndex.update((furthest) => Math.max(furthest, stepIndexOf(step)));
  }

  onStepSelected(stepId: string): void {
    if (stepId === 'map-columns') {
      this.goToStep('map-columns');
    } else if (stepId === 'validate') {
      // The mapping may have changed since the last run, so going forward re-validates.
      void this.onValidate();
    }
  }

  requestStartOver(): void {
    this.startOverConfirmOpen.set(true);
  }

  cancelStartOver(): void {
    this.startOverConfirmOpen.set(false);
  }

  /** Discards the batch in this page and returns to Upload. Roster defaults are kept. */
  startOver(): void {
    this.startOverConfirmOpen.set(false);
    this.closeResolver();
    this.store.reset();
    this.manualStep.set(null);
    this.furthestStepIndex.set(0);
    this.selectedFileName.set(null);
    this.fileError.set(null);
    this.expandedIssueKey.set(null);
  }

  goToEmployees(): void {
    void this.router.navigate(['/people/employees']);
  }

  onToggleRow(onboardingDraftId: string): void {
    this.store.toggleRowSelection(onboardingDraftId);
  }

  rowStatusLabel(status: BulkOnboardingRowStatus): string {
    return BULK_ROW_STATUS_LABELS[status];
  }

  onSelectAllDrafts(selected: boolean): void {
    for (const row of this.draftRows()) {
      const id = row.onboardingDraftId!;
      if (this.store.selectedDraftIds().includes(id) !== selected) this.store.toggleRowSelection(id);
    }
  }

  async onValidate(): Promise<void> {
    if (this.unmappedRequiredFields().length > 0) return;
    await this.store.validate();
    if (this.store.validationResult()) this.goToStep('validate');
  }

  async onCreateDrafts(): Promise<void> {
    if (await this.store.createDrafts()) this.goToStep('review');
  }

  async onFinalizeSelected(): Promise<void> {
    if (await this.store.finalizeSelected()) this.goToStep('finalize');
  }

  mappingColumnOptions(): readonly SelectOption[] {
    const columns = this.store.batch()?.detectedColumns ?? [];
    return [{ value: '', label: 'Not mapped' }, ...columns.map((column) => ({ value: column, label: column }))];
  }

  issueTypeLabel(issueType: string): string {
    return BULK_ONBOARDING_ISSUE_TYPE_LABELS[issueType] ?? 'Import issue';
  }

  canAction(issue: BulkOnboardingGroupedIssue, action: BulkOnboardingIssueAction): boolean {
    return issue.allowedActions.includes(action);
  }

  issueIcon(issue: BulkOnboardingGroupedIssue): IconName {
    return ISSUE_FIELD_ICONS[issue.field] ?? 'alert-circle';
  }

  /** The issue as one plain sentence about the imported value, e.g. “"Sales" isn't a department yet”. */
  issueHeadline(issue: BulkOnboardingGroupedIssue): string {
    const v = issue.importedValue ? `“${issue.importedValue}”` : null;
    switch (issue.issueType) {
      case 'department_not_found':
        return v ? `${v} isn't a department yet` : 'Department not found';
      case 'position_not_found':
        return v ? `${v} isn't a position yet` : 'Position not found';
      case 'position_capacity_exceeded':
        return v ? `Not enough seats in ${v}` : 'Not enough seats';
      case 'work_mode_not_found':
        return v ? `${v} isn't a work mode` : 'Work mode not found';
      case 'employment_type_not_found':
        return v ? `${v} isn't an employment type` : 'Employment type not found';
      case 'checklist_template_not_found':
        return v ? `There's no checklist called ${v}` : 'Checklist template not found';
      case 'duplicate_work_email':
        return v ? `${v} is used more than once` : 'Duplicate work email';
      case 'duplicate_employee_number':
        return v ? `Employee number ${v} is used more than once` : 'Duplicate employee number';
      case 'invalid_start_date':
        return v ? `${v} isn't a valid start date` : 'Start date is missing';
      case 'reporting_manager_not_found':
        return v ? `There's no employee called ${v}` : 'Reporting manager not found';
      default:
        return this.issueTypeLabel(issue.issueType);
    }
  }

  /** Every fix this issue allows, the most likely one first: it is the one drawn as the main button. */
  issueActions(issue: BulkOnboardingGroupedIssue): readonly IssueActionButton[] {
    const can = (action: BulkOnboardingIssueAction) => this.canAction(issue, action);
    const isCapacity = issue.issueType === 'position_capacity_exceeded';
    const isManager = issue.issueType === 'reporting_manager_required' || issue.issueType === 'reporting_manager_not_found';
    const suggestion = issue.suggestions[0];
    const actions: IssueActionButton[] = [];

    if (suggestion && can('map_existing') && !isCapacity) actions.push({ id: 'use_suggestion', label: `Use ${suggestion.label}` });
    if (can('increase_capacity')) actions.push({ id: 'increase_capacity', label: 'Increase capacity' });
    // With no close match the value is most likely new, so creating it comes before picking another.
    if (!suggestion && can('create_department')) actions.push({ id: 'create_department', label: 'Create department' });
    if (!suggestion && can('create_position')) actions.push({ id: 'create_position', label: 'Create position' });
    if (can('map_existing')) actions.push({ id: 'map_existing', label: isCapacity ? 'Resolve capacity' : 'Choose existing' });
    if (can('edit_imported_value')) {
      const fieldLabel = this.fieldLabels[issue.field as BulkOnboardingSystemField] as string | undefined;
      const editLabel = isManager
        ? 'Choose manager'
        : issue.importedValue || !fieldLabel
          ? 'Correct spelling'
          : `Add ${fieldLabel.toLowerCase()}`;
      actions.push({ id: 'edit_imported_value', label: editLabel });
    }
    if (can('set_default')) {
      actions.push({ id: 'set_default', label: issue.field === 'employmentType' ? 'Set employment type' : 'Set work mode' });
    }
    if (suggestion && can('create_department')) actions.push({ id: 'create_department', label: 'Create department' });
    if (suggestion && can('create_position')) actions.push({ id: 'create_position', label: 'Create position' });
    return actions;
  }

  runIssueAction(issue: BulkOnboardingGroupedIssue, action: IssueActionId): void {
    switch (action) {
      case 'use_suggestion':
        void this.onUseSuggestedMatch(issue);
        return;
      case 'map_existing':
        this.onChooseExisting(issue);
        return;
      case 'edit_imported_value':
        this.onEditImportedValue(issue);
        return;
      case 'set_default':
        this.onSetDefault(issue);
        return;
      case 'create_department':
        this.onCreateDepartment(issue);
        return;
      case 'create_position':
        this.onCreatePosition(issue);
        return;
      case 'increase_capacity':
        this.onIncreaseCapacity(issue);
        return;
    }
  }

  issueCapacityLabel(issue: BulkOnboardingGroupedIssue): string | null {
    const ctx = issue.context;
    if (ctx?.availableSeats == null || ctx.requiredSeatsInBatch == null) return null;
    return `${ctx.availableSeats} seat${ctx.availableSeats === 1 ? '' : 's'} available · ${ctx.requiredSeatsInBatch} needed`;
  }

  toggleIssueRows(issueKey: string): void {
    this.expandedIssueKey.set(this.expandedIssueKey() === issueKey ? null : issueKey);
  }

  friendlyRowMessage(row: RowValidationResultItem): string {
    const code = row.errors?.[0]?.code;
    switch (code) {
      case 'department_not_found':
        return 'This department could not be matched. Choose an existing department or create a new one.';
      case 'position_not_found':
        return 'This position could not be matched. Choose an existing position or create a new one.';
      case 'position_capacity_exceeded':
        return 'This position does not have enough open seats for everyone assigned to it in this import.';
      case 'work_mode_missing':
        return 'Work mode is required.';
      case 'duplicate_work_email':
        return 'This email is already used by another employee.';
      case 'missing_first_name':
        return 'First name is required.';
      case 'missing_last_name':
        return 'Last name is required.';
      case 'reporting_manager_required':
      case 'reporting_manager_not_found':
        return 'Choose which employee should be the reporting manager.';
      default:
        return row.errorMessage ?? 'This row needs attention.';
    }
  }

  openResolver(issue: BulkOnboardingGroupedIssue, action: BulkIssueResolverAction): void {
    this.resolverIssue.set(issue);
    this.resolverAction.set(action);
    this.resolverOpen.set(true);
  }

  closeResolver(): void {
    this.resolverOpen.set(false);
    this.resolverIssue.set(null);
    this.resolverAction.set(null);
    this.resolverSubmitting.set(false);
  }

  async onUseSuggestedMatch(issue: BulkOnboardingGroupedIssue): Promise<void> {
    const suggestion = issue.suggestions[0];
    if (!suggestion) return;
    await this.store.resolveIssue({
      issueKey: issue.issueKey,
      action: 'map_existing',
      targetId: suggestion.id,
      applyToRowNumbers: issue.affectedRowNumbers
    });
  }

  async onResolverApply(payload: ResolveBulkOnboardingIssuesPayload): Promise<void> {
    this.resolverSubmitting.set(true);
    const ok = await this.store.resolveIssue(payload);
    this.resolverSubmitting.set(false);
    if (ok) this.closeResolver();
  }

  onChooseExisting(issue: BulkOnboardingGroupedIssue): void {
    this.openResolver(issue, 'map_existing');
  }

  onEditImportedValue(issue: BulkOnboardingGroupedIssue): void {
    if (
      issue.issueType === 'reporting_manager_required' ||
      issue.issueType === 'reporting_manager_not_found'
    ) {
      this.openResolver(issue, 'choose_manager');
      return;
    }
    this.openResolver(issue, 'edit_imported_value');
  }

  onSetDefault(issue: BulkOnboardingGroupedIssue): void {
    this.openResolver(issue, 'set_default');
  }

  onCreateDepartment(issue: BulkOnboardingGroupedIssue): void {
    this.openResolver(issue, 'create_department');
  }

  onCreatePosition(issue: BulkOnboardingGroupedIssue): void {
    this.openResolver(issue, 'create_position');
  }

  onIncreaseCapacity(issue: BulkOnboardingGroupedIssue): void {
    this.openResolver(issue, 'increase_capacity');
  }
}
