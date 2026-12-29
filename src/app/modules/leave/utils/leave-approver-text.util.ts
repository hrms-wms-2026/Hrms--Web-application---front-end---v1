import type { LeavePolicyApprovalMode } from '../models/leave-policy.model';

interface NamedApprover {
  readonly approverName: string;
  readonly sequenceOrder: number;
}

function names(approvers: readonly NamedApprover[]): string[] {
  return [...approvers]
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
    .map((a) => a.approverName || `approver ${a.sequenceOrder}`);
}

function list(items: readonly string[], word: 'and' | 'or'): string {
  return items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;
}

/** Who a pending request waits for: "Maya or Priya" when one is enough, only the first when they go in order. */
export function waitingForText(
  pending: readonly NamedApprover[],
  mode: LeavePolicyApprovalMode | null | undefined,
): string {
  const people = names(pending);
  if (!people.length) return '';
  if (mode === 'any_one') return `Waiting for ${list(people, 'or')}`;
  if (mode === 'all_must_approve') return `Waiting for ${list(people, 'and')}`;
  return `Waiting for ${people[0]}`;
}

/** Tells the person asking who decides, before they send the request. */
export function requestGoesToText(
  approvers: readonly NamedApprover[],
  mode: LeavePolicyApprovalMode | null | undefined,
): string {
  if (mode === 'none') return 'This request does not need approval.';
  const people = names(approvers);
  if (!people.length) return 'This request will be sent to your manager for approval.';
  if (people.length === 1) return `This request will be sent to ${people[0]} for approval.`;
  if (mode === 'in_order')
    return `This request will be sent to ${people[0]} first, then to ${list(people.slice(1), 'and')}.`;
  const sentTo = `This request will be sent to ${list(people, 'and')} for approval.`;
  if (mode === 'any_one') return `${sentTo} One approval is enough.`;
  return mode === 'all_must_approve' ? `${sentTo} All of them have to approve.` : sentTo;
}
