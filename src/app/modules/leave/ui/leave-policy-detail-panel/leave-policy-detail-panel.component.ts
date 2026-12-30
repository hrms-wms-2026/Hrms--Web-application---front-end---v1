/** Read-only policy view: overview tiles, the rules in force grouped and explained in plain words, who it applies to, and its versions. */
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  LEAVE_ELIGIBILITY_OPTIONS,
  LEAVE_POLICY_SOURCE_LABELS,
  LeavePolicyDetail,
  LeavePolicyVersion,
} from '../../models/leave-policy.model';
import { formatAmount, formatHours } from '../../utils/leave-amount';
import { KpiTile, KpiTilesComponent } from '../../../../shared/ui/kpi-tiles/kpi-tiles.component';

export interface PolicyFact {
  readonly label: string;
  readonly value: string;
}
const USUAL_APPROVER = 'Their usual approver';

/** Short approval wording that fits a KPI tile; the full sentence is in the Approval card. */
const APPROVAL_SHORT: Readonly<Record<string, string | undefined>> = {
  any_one: 'Any one',
  all_must_approve: 'Everyone',
  in_order: 'In order',
  none: 'Automatic',
};

export interface PolicyRule extends PolicyFact {
  readonly note: string;
  /** Something the policy's owner should fix. */
  readonly warning?: string;
}
export interface PolicyRuleGroup {
  readonly id: string;
  readonly title: string;
  readonly rules: readonly PolicyRule[];
}

@Component({
  selector: 'app-leave-policy-detail-panel',
  standalone: true,
  imports: [CommonModule, KpiTilesComponent],
  templateUrl: './leave-policy-detail-panel.component.html',
  styleUrl: './leave-policy-detail-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeavePolicyDetailPanelComponent {
  @Input({ required: true }) policy: LeavePolicyDetail | null = null;
  @Input() canManage = false;
  @Output() edit = new EventEmitter<void>();
  @Output() deleteVersion = new EventEmitter<string>();
  @Output() setActive = new EventEmitter<boolean>();

  /** The four numbers people ask about first. */
  tiles(version: LeavePolicyVersion): readonly KpiTile[] {
    return [
      {
        label: 'Allowance',
        value: formatAmount(version.amountHours, version.amountPeriod),
        icon: 'calendar',
      },
      {
        label: 'Carry over',
        value:
          version.carryForwardCapHours == null
            ? 'All hours'
            : `Up to ${formatHours(version.carryForwardCapHours)}`,
        icon: 'layers',
      },
      {
        label: 'Notice',
        value: version.minimumNoticeDays === 0 ? 'None' : `${version.minimumNoticeDays} days`,
        icon: 'clock',
      },
      {
        label: 'Approval',
        value: this.approvalShort(version),
        icon: 'check-circle',
        tone: 'success',
      },
    ];
  }

  /** The rules in force, grouped, each with its value and one plain sentence explaining it. */
  groups(version: LeavePolicyVersion): readonly PolicyRuleGroup[] {
    const eligibility =
      version.eligibleFrom === 'after_months'
        ? `After ${version.eligibleAfterMonths} months`
        : (LEAVE_ELIGIBILITY_OPTIONS.find((o) => o.value === version.eligibleFrom)?.label ??
          version.eligibleFrom);
    const cap = version.carryForwardCapHours;
    const expiry = version.carryForwardExpiryMonths;
    const maxReq = version.maxRequestHours;
    const team = version.maxTeamAbsencePercent;
    const notice = version.minimumNoticeDays;
    const groups: PolicyRuleGroup[] = [
      {
        id: 'earning',
        title: 'Earning and carry over',
        rules: [
          {
            label: 'Allowance',
            value: formatAmount(version.amountHours, version.amountPeriod),
            note: `Each employee gets ${formatHours(version.amountHours)} of time off every ${version.amountPeriod}.`,
          },
          {
            label: 'Unused hours',
            value: cap == null ? 'All unused hours' : `Up to ${formatHours(cap)}`,
            note:
              cap == null
                ? 'Everything not taken moves to next year.'
                : `At most ${formatHours(cap)} moves to next year; the rest is lost.`,
          },
          {
            label: 'Carried hours',
            value: expiry == null ? 'Never expire' : `Expire after ${expiry} months`,
            note:
              expiry == null
                ? 'Hours carried over can be used at any time.'
                : `Hours carried over must be used within ${expiry} months.`,
          },
          {
            label: 'New joiners',
            value: eligibility,
            note:
              version.eligibleFrom === 'immediately'
                ? 'New starters can book this time off from day one.'
                : `New starters can book this time off ${eligibility.toLowerCase()}.`,
          },
        ],
      },
      {
        id: 'requests',
        title: 'Booking a request',
        rules: [
          {
            label: 'Notice',
            value: notice === 0 ? 'None' : `${notice} days`,
            note:
              notice === 0
                ? 'Can be booked for the same day.'
                : `Must be booked at least ${notice} days ahead.`,
          },
          {
            label: 'Shortest request',
            value: formatHours(version.minRequestHours),
            note: `Each request must be at least ${formatHours(version.minRequestHours)}.`,
          },
          {
            label: 'Longest request',
            value: maxReq == null ? 'No limit' : formatHours(maxReq),
            note:
              maxReq == null
                ? 'One request can be as long as the balance allows.'
                : `One request can be at most ${formatHours(maxReq)}.`,
          },
          {
            label: 'Team absence',
            value: team == null ? 'No limit' : `${team}%`,
            note:
              team == null
                ? 'Any number of teammates can be off together.'
                : `No more than ${team}% of a team can be off at once.`,
          },
        ],
      },
      {
        id: 'approval',
        title: 'Approval',
        rules: [
          {
            label: 'Who approves',
            value: this.approvalLabel(version),
            note: this.approvalNote(version),
            warning: this.approverWarning(version),
          },
        ],
      },
    ];
    if (version.blackouts.length) {
      groups.push({
        id: 'blackouts',
        title: 'Blackout dates',
        rules: version.blackouts.map((b) => ({
          label: `${this.date(b.startDate)} – ${this.date(b.endDate)}`,
          value: 'No time off',
          note: b.reason || 'Requests that touch these dates are blocked.',
        })),
      });
    }
    return groups;
  }

  /** Only one approver: there is nothing to say about how several decide together. */
  private approvalShort(version: LeavePolicyVersion): string {
    if (version.approvalMode !== 'none' && version.approvers.length < 2) return 'One approver';
    return APPROVAL_SHORT[version.approvalMode] ?? version.approvalMode;
  }

  private approvalLabel(version: LeavePolicyVersion): string {
    if (version.approvalMode === 'none') return 'No approval needed';
    if (!version.approvers.length) return USUAL_APPROVER;
    return version.approvers
      .map((a) => (a.kind === 'usual' ? USUAL_APPROVER : (a.name ?? 'Unknown person')))
      .join(version.approvalMode === 'in_order' ? ', then ' : ', ');
  }

  private approverWarning(version: LeavePolicyVersion): string {
    const lapsed = version.approvers.filter((a) => !a.canApprove).map((a) => a.name ?? 'A person');
    return lapsed.length
      ? `${lapsed.join(' and ')} can no longer approve time off, so HR approves instead. Edit the policy to choose someone else.`
      : '';
  }

  private approvalNote(version: LeavePolicyVersion): string {
    if (version.approvalMode !== 'none' && version.approvers.length < 2)
      return version.approvers[0]?.kind === 'person'
        ? 'Every request under this policy goes to this person.'
        : "The employee's manager, or their department head or HR when there is no manager.";
    switch (version.approvalMode) {
      case 'any_one':
        return 'One approval from any of them is enough.';
      case 'all_must_approve':
        return 'All of them have to approve before the time off is confirmed.';
      case 'in_order':
        return 'They approve one after another, in this order.';
      case 'none':
        return 'Requests are approved automatically.';
      default:
        return '';
    }
  }

  assignmentLabel(kind: keyof typeof LEAVE_POLICY_SOURCE_LABELS, name: string): string {
    return `${LEAVE_POLICY_SOURCE_LABELS[kind]}: ${name}`;
  }

  date(iso: string): string {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
}
