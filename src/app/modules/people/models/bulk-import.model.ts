import type { KpiTileTone } from '../../../shared/ui/kpi-tiles/kpi-tiles.component';

/** Mirrors HRMS-Backend-v1 BulkImportResponses.cs (api/v1/onboarding/bulk-batches). */

export type ImportTab = 'all' | 'in_progress' | 'needs_attention' | 'completed' | 'archived';
export type ImportStep = 'upload' | 'map' | 'validate' | 'hierarchy' | 'finalize';
export type ImportRunStatus =
  'draft' | 'in_review' | 'processing' | 'completed' | 'partially_completed' | 'failed';
export type ImportRecordStatus =
  | 'unresolved'
  | 'ready'
  | 'existing'
  | 'queued'
  | 'processing'
  | 'onboarded'
  | 'waiting_for_seat'
  | 'waiting_for_position_approval'
  | 'waiting_for_dependency'
  | 'failed';
export type ImportUpdateStatus =
  | 'none'
  | 'identical'
  | 'needs_review'
  | 'approved'
  | 'kept'
  | 'queued'
  | 'processing'
  | 'updated'
  | 'failed';
export type ImportRecordFilter =
  | 'all'
  | 'ready'
  | 'unresolved'
  | 'onboarded'
  | 'existing'
  | 'updated'
  | 'needs_review'
  | 'identical'
  | 'differences';
export type ImportIssueGroup =
  'missing_details' | 'unknown_manager' | 'organization_setup' | 'invalid_data';
export type ImportChoice = 'keep_current' | 'apply_proposal';
export type ImportDownload = 'original' | 'full' | 'unresolved';
export type ImportFileFormat = 'csv' | 'xlsx';
export type ImportDateFormat = 'dmy' | 'mdy' | 'ymd';

export interface ImportTabCounts {
  readonly all: number;
  readonly inProgress: number;
  readonly needsAttention: number;
  readonly completed: number;
  readonly archived: number;
}

export interface ImportRunListItem {
  readonly id: string;
  readonly runNumber: number | null;
  readonly fileName: string;
  readonly createdByName: string;
  readonly createdAt: string;
  readonly totalRecords: number;
  readonly onboardedCount: number;
  readonly unresolvedCount: number;
  readonly status: ImportRunStatus;
  readonly currentStep: ImportStep;
  readonly lastActivityAt: string;
  readonly archivedAt: string | null;
  readonly archivedByName: string | null;
}

export interface ImportRunList {
  readonly items: readonly ImportRunListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: ImportTabCounts;
}

export interface ImportRunRef {
  readonly id: string;
  readonly runNumber: number | null;
  readonly revisionNumber: number;
  readonly editVersion: number;
  readonly currentStep: ImportStep;
  readonly status: ImportRunStatus;
}

export interface ImportRevision {
  readonly revisionNumber: number;
  readonly uploadMode: 'initial' | 'full_roster' | 'unresolved_only' | 'other';
  readonly status: 'uploaded' | 'mapped' | 'validated' | 'frozen';
  readonly fileName: string;
  readonly fileSizeBytes: number;
  readonly fileFormat: string;
  readonly fileRowCount: number;
  readonly readyNewCount: number;
  readonly identicalCount: number;
  readonly differenceCount: number;
  readonly unresolvedCount: number;
  readonly createdEmployeeCount: number;
  readonly updatedEmployeeCount: number;
  readonly originalAvailable: boolean;
  readonly uploadedByName: string;
  readonly uploadedAt: string;
}

export interface ImportCounts {
  readonly total: number;
  readonly ready: number;
  readonly unresolved: number;
  readonly existing: number;
  readonly onboarded: number;
  readonly waiting: number;
  readonly failed: number;
  readonly processing: number;
  readonly needsReview: number;
  readonly approved: number;
  readonly updated: number;
}

export interface ImportOrgProposal {
  readonly id: string;
  readonly type: 'create_department' | 'create_position' | 'increase_capacity';
  readonly status: 'staged' | 'published' | 'failed' | 'removed';
  readonly name: string;
  readonly code: string | null;
  readonly departmentRef: string | null;
  readonly departmentName: string | null;
  readonly positionId: string | null;
  readonly capacity: number | null;
  readonly baselineCapacity: number | null;
  readonly errorMessage: string | null;
  readonly peopleCount: number;
}

export type ImportIssueGroupCounts = Readonly<Partial<Record<ImportIssueGroup, number>>>;

export interface ImportRun {
  readonly id: string;
  readonly runNumber: number | null;
  readonly legalEntityId: string;
  readonly fileName: string;
  readonly status: ImportRunStatus;
  readonly currentStep: ImportStep;
  readonly revisionNumber: number;
  readonly editVersion: number;
  readonly counts: ImportCounts;
  readonly createdByName: string;
  readonly createdAt: string;
  readonly lastActivityAt: string;
  readonly completedAt: string | null;
  readonly archivedAt: string | null;
  readonly archivedByName: string | null;
  readonly revisions: readonly ImportRevision[];
  readonly orgProposals: readonly ImportOrgProposal[];
  readonly issueGroups: ImportIssueGroupCounts;
}

export interface ImportField {
  readonly key: string;
  readonly label: string;
  readonly category: string;
  readonly dataType: string;
  readonly required: boolean;
  readonly sensitive: boolean;
}

export interface ImportColumn {
  readonly index: number;
  readonly header: string;
  readonly samples: readonly string[];
  readonly fieldKey: string | null;
  readonly suggestedFieldKey: string | null;
  /** A column our own downloads add to recognise people; it is never mapped by hand. */
  readonly isMetadata: boolean;
  readonly detectedDateFormat: ImportDateFormat | 'ambiguous' | 'mixed' | 'none';
  readonly dateExample: string | null;
}

export interface ImportOptions {
  /** Date format per field key. */
  readonly dateFormats: Readonly<Record<string, string | undefined>>;
  readonly defaultEmploymentType: string | null;
  readonly defaultWorkModeId: string | null;
  readonly defaultChecklistTemplateId: string | null;
}

export interface ImportColumnMapping {
  readonly index: number;
  readonly fieldKey: string | null;
}

export interface ImportMapping {
  readonly revisionNumber: number;
  readonly editVersion: number;
  readonly fileName: string;
  readonly fileSizeBytes: number;
  readonly sheetNames: readonly string[];
  readonly sheetName: string | null;
  readonly headerRow: number;
  readonly rowCount: number;
  readonly columns: readonly ImportColumn[];
  readonly previewRows: readonly (readonly string[])[];
  readonly options: ImportOptions;
  readonly fields: readonly ImportField[];
  readonly saved: boolean;
  readonly frozen: boolean;
  readonly detectDifferences: boolean;
}

export interface ImportMappingTemplate {
  readonly id: string;
  readonly name: string;
  /** Column header → field key. */
  readonly mapping: Readonly<Record<string, string | null | undefined>>;
  readonly options: ImportOptions;
  readonly createdAt: string;
}

export interface ImportIssue {
  readonly code: string;
  readonly group: ImportIssueGroup;
  readonly fieldKey: string | null;
  readonly fieldLabel: string | null;
  readonly message: string;
  readonly blocking: boolean;
  readonly relatedId: string | null;
}

export interface ImportRecord {
  readonly id: string;
  readonly rowNumber: number;
  readonly name: string | null;
  readonly workEmail: string | null;
  readonly employeeNumber: string | null;
  readonly status: ImportRecordStatus;
  readonly updateStatus: ImportUpdateStatus;
  readonly department: string | null;
  readonly position: string | null;
  readonly manager: string | null;
  readonly issues: readonly ImportIssue[];
  readonly errorMessage: string | null;
  readonly employeeId: string | null;
  readonly revisionNumber: number;
  readonly differenceCount: number;
  readonly onboardedAt: string | null;
  readonly employeeUpdatedAt: string | null;
  readonly lastActivityAt: string | null;
}

export interface ImportRecordList {
  readonly items: readonly ImportRecord[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: ImportCounts;
  readonly issueGroups: ImportIssueGroupCounts;
  readonly editVersion: number;
}

export interface ImportFieldValue {
  readonly key: string;
  readonly label: string;
  readonly category: string;
  readonly dataType: string;
  readonly required: boolean;
  readonly value: string | null;
  readonly display: string | null;
  readonly source: string | null;
  readonly original: string | null;
  readonly editable: boolean;
  readonly lockedReason: string | null;
  readonly currentDisplay: string | null;
  readonly mapped: boolean;
}

export interface ImportDifference {
  readonly fieldKey: string;
  readonly fieldLabel: string;
  readonly currentDisplay: string | null;
  readonly proposedDisplay: string | null;
  /** 'edit' when somebody typed it here, otherwise it comes from the file. */
  readonly source: string;
  readonly canApply: boolean;
  readonly reason: string | null;
  /** 'changed': somebody decided, but one of the two values is different since. 'locked': cannot be changed here. */
  readonly decision: ImportChoice | 'undecided' | 'changed' | 'locked';
}

export interface ImportLinkCandidate {
  readonly recordId: string;
  readonly rowNumber: number;
  readonly name: string | null;
  readonly workEmail: string | null;
}

export interface ImportRecordDetail {
  readonly record: ImportRecord;
  readonly fields: readonly ImportFieldValue[];
  readonly differences: readonly ImportDifference[];
  readonly linkCandidates: readonly ImportLinkCandidate[];
  readonly editVersion: number;
}

export interface ImportDifferencePerson {
  readonly record: ImportRecord;
  readonly differences: readonly ImportDifference[];
}

export interface ImportOption {
  readonly value: string;
  readonly label: string;
  readonly detail: string | null;
  readonly parentValue: string | null;
  readonly staged: boolean;
  readonly available: number | null;
  readonly capacity: number | null;
}

export interface ImportFieldOptions {
  readonly departments: readonly ImportOption[];
  readonly positions: readonly ImportOption[];
  readonly workModes: readonly ImportOption[];
  readonly employmentTypes: readonly ImportOption[];
  readonly checklists: readonly ImportOption[];
  readonly genders: readonly ImportOption[];
  readonly canManageOrganization: boolean;
}

export interface ImportHierarchyNode {
  readonly id: string;
  readonly parentId: string | null;
  readonly kind: 'existing' | 'new' | 'updated';
  readonly recordId: string | null;
  readonly employeeId: string | null;
  readonly name: string;
  readonly position: string | null;
  readonly department: string | null;
  readonly workEmail: string | null;
  readonly managerName: string | null;
  readonly differenceCount: number;
  readonly needsReview: boolean;
}

export interface ImportHierarchy {
  readonly nodes: readonly ImportHierarchyNode[];
  readonly newCount: number;
  readonly updateCount: number;
  readonly unresolvedCount: number;
  readonly needsReviewCount: number;
  readonly editVersion: number;
}

export interface ImportPreflight {
  readonly planId: string | null;
  readonly expiresAt: string | null;
  readonly createCount: number;
  readonly updateEmployeeCount: number;
  readonly updateFieldCount: number;
  readonly unchangedCount: number;
  readonly keptCount: number;
  readonly unresolvedCount: number;
  readonly needsReviewCount: number;
  readonly needsApprovalCount: number;
  readonly seats: {
    readonly status: string;
    readonly available: number | null;
    readonly needed: number;
  };
  readonly orgChanges: readonly ImportOrgProposal[];
  readonly warnings: readonly string[];
  readonly blockedReason: string | null;
}

export interface ImportJobAction {
  readonly id: string;
  readonly type: 'publish_org_change' | 'create_employee' | 'update_employee';
  readonly status: string;
  readonly recordId: string | null;
  readonly employeeId: string | null;
  readonly name: string;
  readonly detail: string | null;
  readonly message: string | null;
  readonly completedAt: string | null;
}

export interface ImportJob {
  readonly id: string;
  readonly status: 'queued' | 'processing' | 'completed';
  readonly revisionNumber: number;
  readonly total: number;
  readonly finished: number;
  readonly createsTotal: number;
  readonly created: number;
  readonly updatesTotal: number;
  readonly updated: number;
  readonly orgChangesTotal: number;
  readonly orgChangesDone: number;
  readonly failed: number;
  readonly waiting: number;
  readonly retained: number;
  readonly createdAt: string;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly actions: readonly ImportJobAction[];
}

export interface ImportEvent {
  readonly id: string;
  readonly eventType: string;
  readonly summary: string;
  readonly revisionNumber: number | null;
  readonly recordId: string | null;
  readonly actorName: string | null;
  readonly createdAt: string;
}

export interface ImportOrgChange {
  readonly type: ImportOrgProposal['type'];
  readonly name?: string | null;
  readonly code?: string | null;
  readonly departmentRef?: string | null;
  readonly parentDepartmentId?: string | null;
  readonly reportsToPositionId?: string | null;
  readonly positionId?: string | null;
  readonly capacity?: number | null;
  readonly applyToRecordIds?: readonly string[];
}

export interface ImportDecision {
  readonly recordId: string;
  readonly fieldKey: string;
  readonly choice: ImportChoice;
}

// ── What the screens call things ─────────────────────────────────────────

export interface ImportChip {
  readonly label: string;
  readonly tone: KpiTileTone;
}

export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

export const RUN_STATUS_CHIPS: Record<ImportRunStatus, ImportChip> = {
  draft: { label: 'Draft', tone: 'neutral' },
  in_review: { label: 'In review', tone: 'accent' },
  processing: { label: 'Processing', tone: 'accent' },
  completed: { label: 'Completed', tone: 'success' },
  partially_completed: { label: 'Partially completed', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
};

const RECORD_STATUS_CHIPS: Record<ImportRecordStatus, ImportChip> = {
  unresolved: { label: 'Unresolved', tone: 'warning' },
  ready: { label: 'Ready to onboard', tone: 'accent' },
  existing: { label: 'Existing employee', tone: 'neutral' },
  queued: { label: 'Queued', tone: 'neutral' },
  processing: { label: 'Processing', tone: 'accent' },
  onboarded: { label: 'Onboarded', tone: 'success' },
  waiting_for_seat: { label: 'Waiting for a seat', tone: 'warning' },
  waiting_for_position_approval: { label: 'Waiting for approval', tone: 'warning' },
  waiting_for_dependency: { label: 'Waiting for manager', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
};

const UPDATE_STATUS_CHIPS: Partial<Record<ImportUpdateStatus, ImportChip>> = {
  identical: { label: 'Unchanged', tone: 'success' },
  needs_review: { label: 'Changes detected', tone: 'warning' },
  approved: { label: 'Approved update', tone: 'accent' },
  kept: { label: 'Kept as is', tone: 'neutral' },
  queued: { label: 'Queued', tone: 'neutral' },
  processing: { label: 'Updating', tone: 'accent' },
  updated: { label: 'Updated', tone: 'success' },
  failed: { label: 'Update failed', tone: 'danger' },
};

/** One chip per person: what happens to an existing employee matters more than that they exist. */
export function recordChip(record: ImportRecord, comparing = false): ImportChip {
  // Outside a comparison "Unchanged" says nothing about somebody this import onboarded: they stay "Onboarded".
  const existing =
    record.status === 'existing' ||
    (record.status === 'onboarded' && (comparing || record.updateStatus !== 'identical'));
  return (
    (existing ? UPDATE_STATUS_CHIPS[record.updateStatus] : undefined) ??
    RECORD_STATUS_CHIPS[record.status]
  );
}

/** The chip for the person's onboarding alone, whatever a later file proposed for them. */
export function onboardingChip(record: ImportRecord): ImportChip {
  return RECORD_STATUS_CHIPS[record.status];
}

/** Everything that keeps the person from being onboarded, in one line. */
export function recordReason(record: ImportRecord): string {
  if (record.errorMessage) return record.errorMessage;
  return record.issues
    .filter((issue) => issue.blocking)
    .map((issue) => issue.message)
    .join(' ');
}

export function runLabel(run: { readonly runNumber: number | null }): string {
  return run.runNumber === null ? 'Import' : `BI-${String(run.runNumber).padStart(4, '0')}`;
}

export function recordSubtitle(record: ImportRecord): string {
  return `Row ${record.rowNumber} · ${record.employeeNumber || 'No employee number'}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function fileSizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Where "View import" leads: work that is not confirmed yet resumes at its step, anything else opens the run. */
export function importLink(run: {
  readonly id: string;
  readonly status: ImportRunStatus;
  readonly currentStep: ImportStep;
  readonly archivedAt: string | null;
}): readonly string[] {
  const base = ['/settings/bulk-onboarding', run.id];
  if (run.archivedAt) return base;
  if (run.status === 'processing') return [...base, 'progress'];
  if (run.status !== 'draft' && run.status !== 'in_review') return base;
  return [...base, run.currentStep === 'finalize' ? 'hierarchy' : run.currentStep];
}
