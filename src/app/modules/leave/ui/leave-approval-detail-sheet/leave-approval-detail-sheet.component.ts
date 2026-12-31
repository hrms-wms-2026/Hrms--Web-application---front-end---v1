/** Screen 8: employee info, dates, balance impact, conflicts, and the three decision actions. */
import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import {
  LeaveApprovalDetailResponse,
  parseSubmissionConflictSnapshot,
} from '../../models/leave-approval.model';
import { isTaskCoverWarning } from '../../utils/task-cover-facts.util';
import { waitingForText } from '../../utils/leave-approver-text.util';
import { COMPANY_BLACKOUT_WARNING } from '../../models/leave-blackout.model';

export type LeaveApprovalDecisionRequest =
  | { kind: 'approve'; comment: string | null }
  | { kind: 'reject'; reason: string }
  | { kind: 'change-to-reject'; reason: string }
  | { kind: 'change-to-approve'; comment: string | null };

/** Success toast text for a decision, shared by every page that hosts the sheet. */
export function decisionMessage(event: LeaveApprovalDecisionRequest): string {
  switch (event.kind) {
    case 'approve':
      return 'Request approved.';
    case 'reject':
      return 'Request rejected.';
    case 'change-to-reject':
      return 'Decision changed to rejected.';
    case 'change-to-approve':
      return 'Decision changed to approved.';
  }
}

type ActionPanel = 'approve' | 'reject' | 'change' | null;

@Component({
  selector: 'app-leave-approval-detail-sheet',
  standalone: true,
  imports: [CommonModule, ModalComponent],
  templateUrl: './leave-approval-detail-sheet.component.html',
  styleUrl: './leave-approval-detail-sheet.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveApprovalDetailSheetComponent {
  /** MTG-12: the company blackout warning gets its own tag. */
  readonly blackoutWarning = COMPANY_BLACKOUT_WARNING;
  readonly isCoverWarning = isTaskCoverWarning;
  @Input({ required: true }) open = false;
  @Input({ required: true }) detail: LeaveApprovalDetailResponse | null = null;
  @Input({ required: true }) canApprove = false;
  @Input() deciding = false;
  @Input() decideError: string | null = null;
  @Input() loading = false;
  @Input() loadError: string | null = null;
  @Output() decisionRequested = new EventEmitter<LeaveApprovalDecisionRequest>();
  @Output() informRequested = new EventEmitter<string>();
  @Output() closed = new EventEmitter<void>();

  readonly activeAction = signal<ActionPanel>(null);
  readonly approveComment = signal('');
  readonly rejectReason = signal('');
  readonly changeComment = signal('');

  // Plain methods, not computed(): `detail` is a plain @Input, so a computed() would cache the
  // first (empty) value and never see the loaded request.
  submissionSnapshot() {
    return this.detail
      ? parseSubmissionConflictSnapshot(this.detail.submissionConflictSnapshotJson)
      : null;
  }

  currentApproverState(): string {
    const detail = this.detail;
    if (!detail) return '';
    const waiting = waitingForText(
      detail.approvers.filter((a) => a.status === 'pending'),
      detail.approvalMode,
    );
    if (waiting) return waiting;
    if (detail.status === 'approved') return 'Approved';
    if (detail.status === 'rejected') return 'Rejected';
    if (detail.status === 'cancelled') return 'Cancelled';
    return 'No pending approver';
  }

  statusLabel(status: string): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /** "2026-10-08 (Wed)" in the viewer's local time, matching the app's yyyy-MM-dd tables. */
  dayLabel(iso: string): string {
    const date = new Date(iso);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} (${date.toLocaleDateString('en-US', { weekday: 'short' })})`;
  }

  isSameDay(): boolean {
    if (!this.detail) return false;
    return (
      new Date(this.detail.startAt).toDateString() === new Date(this.detail.endAt).toDateString()
    );
  }

  hasNoChecks(): boolean {
    const snapshot = this.submissionSnapshot();
    const submitted = (snapshot?.warnings.length ?? 0) + (snapshot?.calendarConflicts.length ?? 0);
    return submitted === 0 && (this.detail?.currentWarnings.length ?? 0) === 0;
  }

  teamCoverageLabel(): string | null {
    const percent = this.submissionSnapshot()?.teamAbsencePercent;
    if (percent === null || percent === undefined) return null;
    return `${percent}% of the team is off in this range`;
  }

  isNewWarning(code: string): boolean {
    const submitted = this.submissionSnapshot()?.warnings ?? [];
    return !submitted.some((warning) => warning.code === code);
  }

  openAction(action: Exclude<ActionPanel, null>): void {
    this.activeAction.set(action);
  }

  closeAction(): void {
    this.activeAction.set(null);
    this.approveComment.set('');
    this.rejectReason.set('');
    this.changeComment.set('');
  }

  onSubmitApprove(): void {
    this.decisionRequested.emit({ kind: 'approve', comment: this.approveComment().trim() || null });
  }

  onSubmitReject(): void {
    const reason = this.rejectReason().trim();
    if (!reason) return;
    this.decisionRequested.emit({ kind: 'reject', reason });
  }

  onSubmitChange(): void {
    const comment = this.changeComment().trim();
    if (this.detail?.status === 'approved') {
      if (!comment) return;
      this.decisionRequested.emit({ kind: 'change-to-reject', reason: comment });
    } else {
      this.decisionRequested.emit({ kind: 'change-to-approve', comment: comment || null });
    }
  }

  approverStatusLabel(status: string): string {
    switch (status) {
      case 'pending':
        return 'Waiting';
      case 'skipped':
        return 'Not needed';
      default:
        return status.charAt(0).toUpperCase() + status.slice(1);
    }
  }

  onClose(): void {
    this.closeAction();
    this.closed.emit();
  }
}
